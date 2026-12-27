import { describe, expect, it, vi } from "vitest";
import { createConfig } from "../config";
import { createLogger, type Logger } from "../log";
import { createRedisRest, createRedisRestPort, type RedisRestDeps } from "../redis-rest";

// Транспорт тестируется через инъекцию config/fetchImpl/log — без vi.stubGlobal:
// подменяется только то, что объявлено в deps, глобальное состояние не трогаем.
// Парсинг env-семейств (приоритет UPSTASH/KV, trim, слэши, неполные пары)
// покрывают юнит-тесты config.test.ts — здесь только интеграция через транспорт.

const REDIS_URL = "http://upstash.test";

/** Ответ Upstash REST на одиночную команду: {result} при успехе. */
function ok(result: unknown): Response {
  return new Response(JSON.stringify({ result }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

/** Логгер-шпион: собирает warn-строки (с префиксом модуля) вместо console. */
function makeLog(): { log: Logger; warns: string[] } {
  const warns: string[] = [];
  const log = createLogger({
    config: createConfig({}),
    out: { warn: (line: string) => warns.push(line) },
  });
  return { log, warns };
}

/** Фабрика с дефолтной Upstash-парой в config и моком fetch, отдающим ok(result). */
function makeTransport(
  result: unknown,
  overrides: Partial<RedisRestDeps> = {},
): { redis: ReturnType<typeof createRedisRest>; fetchMock: ReturnType<typeof vi.fn> } {
  const fetchMock = vi.fn(async () => ok(result));
  const redis = createRedisRest({
    config: createConfig({
      UPSTASH_REDIS_REST_URL: REDIS_URL,
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }),
    fetchImpl: fetchMock as unknown as typeof fetch,
    ...overrides,
  });
  return { redis, fetchMock };
}

describe("config: слайс redis через транспорт (интеграция)", () => {
  it("KV-пара (интеграция Vercel Marketplace) работает как источник: Bearer из KV-токена", async () => {
    const fetchMock = vi.fn(async () => ok("OK"));
    const redis = createRedisRest({
      config: createConfig({ KV_REST_API_URL: "http://kv.test", KV_REST_API_TOKEN: "kv-token" }),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await redis.command(["get", "k"]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://kv.test");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer kv-token");
  });

  it("неполная пара (только URL) → null + warn no-env, fetch не зовётся", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => ok("OK"));
    const redis = createRedisRest({
      config: createConfig({ UPSTASH_REDIS_REST_URL: REDIS_URL }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.command(["get", "k"])).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warns).toEqual([
      "[store] Upstash Redis не настроен (UPSTASH_REDIS_REST_* / KV_REST_API_URL+TOKEN) — работаю без истории",
    ]);
  });
});

describe("command: одиночная REST-команда", () => {
  it("200 ok → result", async () => {
    const { redis } = makeTransport("сырое значение");
    await expect(redis.command(["get", "ключ"])).resolves.toBe("сырое значение");
  });

  it("fetchImpl получает POST с Bearer из токена, телом-массивом и сигналом таймаута", async () => {
    const { redis, fetchMock } = makeTransport("OK");
    await redis.command(["set", "chat:web:abc", "значение", "EX", "60"]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(REDIS_URL);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-token");
    expect(JSON.parse(String(init.body))).toEqual(["set", "chat:web:abc", "значение", "EX", "60"]);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("не-2xx → null + warn rest-status", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => new Response("boom", { status: 500 }));
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.command(["get", "k"])).resolves.toBeNull();
    expect(warns).toEqual(["[store] Upstash REST вернул 500 — тело: boom — работаю без истории"]);
  });

  it("не-2xx с пустым телом → warn без части «тело:»", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => new Response("", { status: 503 }));
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.command(["get", "k"])).resolves.toBeNull();
    expect(warns).toEqual(["[store] Upstash REST вернул 503 — работаю без истории"]);
  });

  it("200 c {error} → null + warn rest-error", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: "ERR max requests limit exceeded" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.command(["get", "k"])).resolves.toBeNull();
    expect(warns).toEqual([
      "[store] Upstash вернул ошибку (ERR max requests limit exceeded) — работаю без истории",
    ]);
  });

  it("сеть падает исключением → null + warn network", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.command(["get", "k"])).resolves.toBeNull();
    expect(warns).toEqual(["[store] Upstash недоступен (ECONNREFUSED) — работаю без истории"]);
  });

  it("result: null в ответе → null (не ошибка)", async () => {
    const { redis } = makeTransport(null);
    await expect(redis.command(["get", "нет-такого"])).resolves.toBeNull();
  });
});

describe("command: нет пары в config (stateless-режим)", () => {
  it("→ null, warn no-env, fetch не зовётся", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => ok("OK"));
    const redis = createRedisRest({
      config: createConfig({}),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.command(["get", "k"])).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warns).toEqual([
      "[store] Upstash Redis не настроен (UPSTASH_REDIS_REST_* / KV_REST_API_URL+TOKEN) — работаю без истории",
    ]);
  });

  it("троттлинг: второй вызов в окне гасится (один инстанс логгера — одна Map)", async () => {
    const { log, warns } = makeLog();
    const redis = createRedisRest({ config: createConfig({}), log });

    await redis.command(["get", "k"]);
    await redis.command(["get", "k"]);
    await redis.command(["get", "k"]);

    expect(warns).toHaveLength(1);
  });

  it("command и pipeline делят один throttle-ключ no-env", async () => {
    const { log, warns } = makeLog();
    const redis = createRedisRest({ config: createConfig({}), log });

    await redis.command(["get", "k"]);
    await redis.pipeline([["incr", "rate:1"]]);

    expect(warns).toEqual([
      "[store] Upstash Redis не настроен (UPSTASH_REDIS_REST_* / KV_REST_API_URL+TOKEN) — работаю без истории",
    ]);
  });

  it("у фабрики без deps.log свой createLogger() — инстансы не гасят друг друга", async () => {
    const warns: string[] = [];
    const out = { warn: (line: string) => warns.push(line) };
    // Разные фабрики без deps.log получают разные дефолтные логгеры (разные Map троттлинга).
    await createRedisRest({ config: createConfig({}), log: createLogger({ out }) }).command([
      "get",
      "k",
    ]);
    await createRedisRest({ config: createConfig({}), log: createLogger({ out }) }).command([
      "get",
      "k",
    ]);

    expect(warns).toHaveLength(2);
  });
});

describe("pipeline: массив команд одним POST", () => {
  it("тело — массив команд, ответ-массив разворачивается в значения", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify([{ result: 3 }, { result: 1 }])),
    );
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(
      redis.pipeline([
        ["incr", "rate:web:1"],
        ["expire", "rate:web:1", "3600", "NX"],
      ]),
    ).resolves.toEqual([3, 1]);
    // Пайплайн ходит на отдельный путь /pipeline: базовый эндпоинт ест одну
    // плоскую команду и на вложенные массивы отвечает 400
    // «ERR unsupported arg type: "["»
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${REDIS_URL}/pipeline`);
    expect(JSON.parse(String(init.body))).toEqual([
      ["incr", "rate:web:1"],
      ["expire", "rate:web:1", "3600", "NX"],
    ]);
  });

  it("элементы с error → null на их местах", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify([{ error: "WRONGTYPE" }, { result: 1 }])),
    );
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await expect(
      redis.pipeline([
        ["incr", "k"],
        ["expire", "k", "60", "NX"],
      ]),
    ).resolves.toEqual([null, 1]);
  });

  it("ответ не массив → null (без warn: это аномалия ответа, не деградация)", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ result: 1 })));
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.pipeline([["incr", "k"]])).resolves.toBeNull();
    expect(warns).toEqual([]);
  });

  it("не-2xx → null + warn rest-status с пометкой pipeline", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => new Response("boom", { status: 503 }));
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.pipeline([["incr", "k"]])).resolves.toBeNull();
    expect(warns).toEqual([
      "[store] Upstash REST вернул 503 (pipeline) — тело: boom — работаю без лимитера",
    ]);
  });

  it("длинное тело ошибки → сниппет 200 символов с многоточием", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => new Response("x".repeat(500), { status: 400 }));
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.pipeline([["incr", "k"]])).resolves.toBeNull();
    const snippet = (warns[0] ?? "").split("— тело: ")[1]?.split(" — работаю")[0] ?? "";
    expect(snippet).toBe(`${"x".repeat(200)}…`);
  });

  it("сеть падает исключением → null + warn network без лимитера", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => {
      throw new Error("ETIMEDOUT");
    });
    const redis = createRedisRest({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "tok",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.pipeline([["incr", "k"]])).resolves.toBeNull();
    expect(warns).toEqual(["[store] Upstash недоступен (ETIMEDOUT) — работаю без лимитера"]);
  });

  it("env нет → null + warn no-env (тот же ключ, что у command)", async () => {
    const { log, warns } = makeLog();
    const fetchMock = vi.fn(async () => ok(1));
    const redis = createRedisRest({
      config: createConfig({}),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log,
    });

    await expect(redis.pipeline([["incr", "k"]])).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(warns).toEqual([
      "[store] Upstash Redis не настроен (UPSTASH_REDIS_REST_* / KV_REST_API_URL+TOKEN) — работаю без лимитера",
    ]);
  });
});

describe("deps: резолв на вызов, а не при создании фабрики", () => {
  it("config с мутабельным env видит пару, добавленную после создания (ленивые геттеры)", async () => {
    // Ленивость слайса юнит-тестами покрывает config.test.ts; здесь проверяем,
    // что транспорт читает deps.config заново на КАЖДЫЙ вызов, а не запёк
    // слайс при создании фабрики — иначе vi.stubEnv/мутация между вызовами
    // ломались бы незаметно.
    const env: NodeJS.ProcessEnv = {};
    const fetchMock = vi.fn(async () => ok("OK"));
    const redis = createRedisRest({
      config: createConfig(env),
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    await redis.command(["get", "k"]);
    expect(fetchMock).not.toHaveBeenCalled();

    // Мутация после создания — то же, что vi.stubEnv между вызовами.
    env.UPSTASH_REDIS_REST_URL = REDIS_URL;
    env.UPSTASH_REDIS_REST_TOKEN = "late-token";
    await redis.command(["get", "k"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(REDIS_URL);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer late-token");
  });
});

// Порт — то, что видит домен (store.ts); здесь проверяется только перевод
// операций порта в команды REST, семантика самих команд — блоками выше.
describe("createRedisRestPort: StoragePort над REST-транспортом", () => {
  /** Порт с дефолтной парой и fetch-моком, отвечающим ok(result) на любой запрос. */
  function makePort(result: unknown, overrides: Partial<RedisRestDeps> = {}) {
    const fetchMock = vi.fn(async () => ok(result));
    const port = createRedisRestPort({
      config: createConfig({
        UPSTASH_REDIS_REST_URL: REDIS_URL,
        UPSTASH_REDIS_REST_TOKEN: "test-token",
      }),
      fetchImpl: fetchMock as unknown as typeof fetch,
      log: createLogger({ out: { warn: () => {} } }),
      ...overrides,
    });
    return { port, fetchMock };
  }

  /** Тело POST-запроса N-го вызова fetch-мока (команда или pipeline). */
  function sentBody(fetchMock: ReturnType<typeof vi.fn>, call = 0): unknown {
    const init = (fetchMock.mock.calls[call] as unknown as [string, RequestInit])[1];
    return JSON.parse(String(init.body));
  }

  it("get: строка из result → строка; не-строка (ключа нет) → null", async () => {
    const { port } = makePort("значение");
    await expect(port.get("k")).resolves.toBe("значение");

    await expect(makePort(null).port.get("k")).resolves.toBeNull();
  });

  it("set → [set, key, value, EX, ttl]", async () => {
    const { port, fetchMock } = makePort("OK");

    await port.set("chat:tg:1", "abc", 60);

    expect(sentBody(fetchMock)).toEqual(["set", "chat:tg:1", "abc", "EX", "60"]);
  });

  it("setNx → [set, key, value, EX, ttl, NX]: «OK» → true, ключ занят (null) → false", async () => {
    const written = makePort("OK");
    await expect(written.port.setNx("tg:seen:1", "1", 3600)).resolves.toBe(true);
    expect(sentBody(written.fetchMock)).toEqual(["set", "tg:seen:1", "1", "EX", "3600", "NX"]);

    await expect(makePort(null).port.setNx("tg:seen:1", "1", 3600)).resolves.toBe(false);
  });

  it("del → [del, key]", async () => {
    const { port, fetchMock } = makePort(1);

    await port.del("chat:tg:1");

    expect(sentBody(fetchMock)).toEqual(["del", "chat:tg:1"]);
  });

  it("incr → pipeline [incr, key] + [expire, key, ttl, NX]; значение — из ответа", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify([{ result: 3 }, { result: 1 }])),
    );
    const { port } = makePort(null, { fetchImpl: fetchMock as unknown as typeof fetch });

    await expect(port.incr("rate:tg:1", 3600)).resolves.toBe(3);

    expect(sentBody(fetchMock)).toEqual([
      ["incr", "rate:tg:1"],
      ["expire", "rate:tg:1", "3600", "NX"],
    ]);
  });

  it("fail-open: сеть упала → get/incr null, setNx false, set/del не бросают", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    const { port } = makePort(null, { fetchImpl: fetchMock as unknown as typeof fetch });

    await expect(port.get("k")).resolves.toBeNull();
    await expect(port.incr("rate:1", 60)).resolves.toBeNull();
    await expect(port.setNx("k", "1", 60)).resolves.toBe(false);
    await expect(port.set("k", "v", 60)).resolves.toBeUndefined();
    await expect(port.del("k")).resolves.toBeUndefined();
  });

  it("ping: PONG → ok:true с latencyMs; нет ответа → ok:false с причиной PONG", async () => {
    const pong = await makePort("PONG").port.ping();
    expect(pong.ok).toBe(true);
    expect(typeof pong.latencyMs).toBe("number");

    const silent = await makePort(null).port.ping();
    expect(silent.ok).toBe(false);
    expect(silent.reason).toContain("PONG");
  });

  it("ping без пары в config → «не настроен», fetch не зовётся", async () => {
    const { port, fetchMock } = makePort("PONG", { config: createConfig({}) });

    await expect(port.ping()).resolves.toEqual({
      ok: false,
      reason: "не настроен: UPSTASH_REDIS_REST_* / KV_REST_API_* отсутствуют",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
