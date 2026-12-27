import { describe, expect, it, vi } from "vitest";
import { createLogger, type Logger } from "../log";
import { createRtdbPort, type RtdbPortDeps } from "../rtdb";

// Транспорт тестируется через инъекцию databaseUrl/authToken/fetchImpl/now —
// без vi.stubGlobal и сети. Формы запросов (метод, путь, заголовки условия,
// конверт) сверяются с пробой tasks/07, Этап 2.5.

const DB_URL = "https://covskiy-folio-default-rtdb.europe-west1.firebasedatabase.app";
const TOKEN = "ya29.token-1";

// Стартовые часы стенда.
const NOW = 1_700_000_000_000;

/** URL ключа в базе: /bot/{key}.json, ключ закодирован в путь. */
function keyUrl(key: string): string {
  return `${DB_URL}/bot/${encodeURIComponent(key)}.json`;
}

/** Ответ REST: код, тело (JSON; undefined — пустое) и ETag. */
function rest(status: number, body: unknown = null, etag?: string): Response {
  return new Response(body === undefined ? "" : JSON.stringify(body), {
    status,
    headers: etag ? { ETag: etag } : {},
  });
}

/** Ответ без тела — как прокси/CDN без текста ошибки. */
function restEmpty(status: number): Response {
  return new Response("", { status });
}

/** Конверт, как его пишет транспорт. */
function envelope(value: string | number, expiresAt: number) {
  return { value, expiresAt };
}

/** Один запрос к fetch-моку — как его видит транспорт. */
interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  /** Тело запроса (JSON) или undefined — чтение/удаление. */
  body: unknown;
  timeoutMs?: number;
  signal: AbortSignal | null | undefined;
}

type Responder = (call: Call, index: number) => Response | Promise<Response>;

/** Логгер-шпион: собирает warn-строки (с префиксом модуля) вместо console. */
function makeLog(): { log: Logger; warns: string[] } {
  const warns: string[] = [];
  const log = createLogger({ out: { warn: (line: string) => warns.push(line) } });
  return { log, warns };
}

/** Порт над fetch-моком: каждый запрос пишется в calls, ответ даёт responder. */
function makePort(responder: Responder = () => rest(200), overrides: Partial<RtdbPortDeps> = {}) {
  let clock = NOW;
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const call: Call = {
      method: String(init?.method),
      url: String(url),
      headers: init?.headers as Record<string, string>,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      timeoutMs: (init as (RequestInit & { timeoutMs?: number }) | undefined)?.timeoutMs,
      signal: init?.signal,
    };
    calls.push(call);
    return responder(call, calls.length - 1);
  });
  const { log, warns } = makeLog();
  const port = createRtdbPort({
    databaseUrl: () => DB_URL,
    authToken: () => TOKEN,
    fetchImpl: fetchMock as unknown as typeof fetch,
    log,
    now: () => clock,
    ...overrides,
  });
  return {
    port,
    calls,
    warns,
    tick: (ms: number): void => {
      clock += ms;
    },
  };
}

describe("rtdb: адресация и авторизация", () => {
  it("get: GET /bot/{key}.json с Bearer-токеном и X-Firebase-ETag, без тела", async () => {
    const { port, calls } = makePort(() => rest(200, envelope("история", NOW + 10_000), "etag-1"));

    await expect(port.get("chat:tg:42")).resolves.toBe("история");

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "GET",
      url: keyUrl("chat:tg:42"),
      headers: { Authorization: `Bearer ${TOKEN}`, "X-Firebase-ETag": "true" },
    });
    expect(calls[0].body).toBeUndefined();
  });

  it("ключ кодируется в путь: двоеточия → %3A", async () => {
    const { port, calls } = makePort();

    await port.get("tg:seen:987654");

    expect(calls[0].url).toBe(`${DB_URL}/bot/tg%3Aseen%3A987654.json`);
  });

  it("адрес и токен берутся на каждый вызов (резолверы); хвостовые слэши адреса срезаются", async () => {
    let token = "t1";
    const { port, calls } = makePort(() => rest(200), {
      databaseUrl: () => `${DB_URL}/`,
      authToken: () => token,
    });

    await port.get("k");
    token = "t2";
    await port.get("k");

    expect(calls.map((call) => call.headers.Authorization)).toEqual(["Bearer t1", "Bearer t2"]);
    expect(calls[0].url).toBe(keyUrl("k"));
  });

  it("timeoutMs из deps идёт рядом с signal: шим берёт таймаут из поля, нативный fetch — из сигнала", async () => {
    const { port, calls } = makePort(() => rest(200), { timeoutMs: 1200 });

    await port.get("k");

    expect(calls[0].timeoutMs).toBe(1200);
    expect(calls[0].signal).toBeInstanceOf(AbortSignal);
  });
});

describe("rtdb: не настроен — fail-open без сети", () => {
  it("нет адреса базы → get/incr null, setNx false, set/del не бросают; один warn, fetch не зовётся", async () => {
    const { port, calls, warns } = makePort(() => rest(200), { databaseUrl: () => undefined });

    await expect(port.get("k")).resolves.toBeNull();
    await expect(port.incr("rate:tg:1", 60)).resolves.toBeNull();
    await expect(port.setNx("k", "1", 60)).resolves.toBe(false);
    await expect(port.set("k", "v", 60)).resolves.toBeUndefined();
    await expect(port.del("k")).resolves.toBeUndefined();

    expect(calls).toHaveLength(0);
    // Троттлинг: пять операций — одно предупреждение.
    expect(warns).toEqual([
      "[store] Realtime Database не настроен (нет адреса базы или токена) — работаю без истории",
    ]);
  });

  it("нет токена → ping честно отвечает «не настроен», без сети и без warn", async () => {
    const { port, calls, warns } = makePort(() => rest(200), { authToken: () => undefined });

    await expect(port.ping()).resolves.toEqual({
      ok: false,
      reason: "не настроен: нет адреса базы Realtime Database или токена",
    });

    expect(calls).toHaveLength(0);
    expect(warns).toEqual([]);
  });
});

describe("rtdb: get", () => {
  it("число конверта (счётчик) отдаётся строкой", async () => {
    const { port } = makePort(() => rest(200, envelope(3, NOW + 1000), "e"));
    await expect(port.get("rate:web:hour")).resolves.toBe("3");
  });

  it("ключа нет (null) → null, без удаления", async () => {
    const { port, calls } = makePort(() => rest(200, null));

    await expect(port.get("k")).resolves.toBeNull();

    expect(calls).toHaveLength(1);
  });

  it("протух → null и DELETE по if-match прочитанного ETag (уборка при обращении)", async () => {
    const { port, calls, tick } = makePort((call) =>
      call.method === "GET" ? rest(200, envelope("x", NOW + 1000), "etag-1") : rest(200),
    );

    tick(2000);
    await expect(port.get("chat:tg:1")).resolves.toBeNull();

    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({
      method: "DELETE",
      url: keyUrl("chat:tg:1"),
      headers: { "if-match": "etag-1" },
    });
  });

  it("протух, а ключ уже переписали → 412 на DELETE не ошибка (warn нет)", async () => {
    const { port, warns } = makePort((call) =>
      call.method === "GET"
        ? rest(200, envelope("x", NOW - 1), "e")
        : rest(412, { error: "Unable to satisfy the request conditions." }),
    );

    await expect(port.get("k")).resolves.toBeNull();

    expect(warns).toEqual([]);
  });

  it("не конверт (чужой объект, строка, число, кривые поля) → null + warn corrupt, без удаления", async () => {
    const foreign = [{ foo: 1 }, "строка", 42, { value: "v" }, { value: "v", expiresAt: "123" }];
    for (const raw of foreign) {
      const { port, calls, warns } = makePort(() => rest(200, raw, "e"));

      await expect(port.get("k")).resolves.toBeNull();

      expect(calls).toHaveLength(1);
      expect(warns).toEqual([
        "[store] Realtime Database: значение не в формате конверта — считаю пустым",
      ]);
    }
  });

  it("живое значение без ETag → null + warn no-etag (условная запись невозможна)", async () => {
    const { port, warns } = makePort(() => rest(200, envelope("x", NOW + 1000)));

    await expect(port.get("k")).resolves.toBeNull();

    expect(warns).toEqual([
      "[store] Realtime Database: ответ без ETag на чтение значения — работаю без истории",
    ]);
  });

  it("не-2xx → null + warn rest-status с телом", async () => {
    const { port, warns } = makePort(() => rest(401, { error: "Permission denied" }));

    await expect(port.get("k")).resolves.toBeNull();

    expect(warns).toEqual([
      '[store] Realtime Database вернула 401 (get) — тело: {"error":"Permission denied"} — работаю без истории',
    ]);
  });

  it("сеть бросила → null + warn network", async () => {
    const { port, warns } = makePort(() => {
      throw new Error("ETIMEDOUT");
    });

    await expect(port.get("k")).resolves.toBeNull();

    expect(warns).toEqual([
      "[store] Realtime Database недоступна (ETIMEDOUT) — работаю без истории",
    ]);
  });

  it("200 с телом не-JSON → null без warn (аномалия ответа, не деградация)", async () => {
    const { port, warns } = makePort(() => new Response("<html>", { status: 200 }));

    await expect(port.get("k")).resolves.toBeNull();

    expect(warns).toEqual([]);
  });
});

describe("rtdb: set", () => {
  it("PUT конверта {value, expiresAt: now + ttl} с Content-Type json, без условия", async () => {
    const { port, calls } = makePort();

    await port.set("chat:tg:1", '[{"role":"user"}]', 86_400);

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "PUT",
      url: keyUrl("chat:tg:1"),
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
      },
      body: envelope('[{"role":"user"}]', NOW + 86_400_000),
    });
    expect(calls[0].headers).not.toHaveProperty("if-match");
    expect(calls[0].headers).not.toHaveProperty("if-none-match");
  });

  it("не-2xx → warn rest-status, не бросает; сеть → warn network, не бросает", async () => {
    const failing = makePort(() => rest(500, { error: "internal" }));
    await expect(failing.port.set("k", "v", 60)).resolves.toBeUndefined();
    expect(failing.warns).toEqual([
      '[store] Realtime Database вернула 500 (set) — тело: {"error":"internal"} — работаю без истории',
    ]);

    const down = makePort(() => {
      throw new Error("ECONNREFUSED");
    });
    await expect(down.port.set("k", "v", 60)).resolves.toBeUndefined();
    expect(down.warns).toEqual([
      "[store] Realtime Database недоступна (ECONNREFUSED) — работаю без истории",
    ]);
  });
});

describe("rtdb: setNx", () => {
  it("200 → true; PUT с if-none-match: * и конвертом со сроком", async () => {
    const { port, calls } = makePort();

    await expect(port.setNx("tg:seen:1", "1", 3600)).resolves.toBe(true);

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "PUT",
      url: keyUrl("tg:seen:1"),
      headers: { "if-none-match": "*" },
      body: envelope("1", NOW + 3_600_000),
    });
  });

  it("412 (ключ занят) → false без warn — штатный исход условия", async () => {
    const { port, warns } = makePort(() =>
      rest(412, { error: "Unable to satisfy the request conditions." }),
    );

    await expect(port.setNx("k", "1", 60)).resolves.toBe(false);

    expect(warns).toEqual([]);
  });

  it("500 → false + warn rest-status; сеть → false + warn network", async () => {
    const failing = makePort(() => rest(500, { error: "internal" }));
    await expect(failing.port.setNx("k", "1", 60)).resolves.toBe(false);
    expect(failing.warns).toEqual([
      '[store] Realtime Database вернула 500 (setNx) — тело: {"error":"internal"} — работаю без истории',
    ]);

    const down = makePort(() => {
      throw new Error("ECONNREFUSED");
    });
    await expect(down.port.setNx("k", "1", 60)).resolves.toBe(false);
    expect(down.warns).toEqual([
      "[store] Realtime Database недоступна (ECONNREFUSED) — работаю без истории",
    ]);
  });
});

describe("rtdb: del", () => {
  it("DELETE ключа, без тела и условия; 200 — без warn", async () => {
    const { port, calls, warns } = makePort();

    await port.del("chat:tg:42");

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "DELETE", url: keyUrl("chat:tg:42") });
    expect(calls[0].body).toBeUndefined();
    expect(warns).toEqual([]);
  });

  it("500 → warn rest-status, не бросает", async () => {
    const { port, warns } = makePort(() => restEmpty(500));

    await expect(port.del("k")).resolves.toBeUndefined();

    expect(warns).toEqual(["[store] Realtime Database вернула 500 (delete) — работаю без истории"]);
  });
});

describe("rtdb: incr — счётчик по ETag", () => {
  it("пустой ключ → 1: чтение с ETag, запись {1, now + ttl} с if-none-match: *", async () => {
    const { port, calls, warns } = makePort((call) =>
      call.method === "GET" ? rest(200, null) : rest(200),
    );

    await expect(port.incr("rate:web:hour", 3600)).resolves.toBe(1);

    expect(calls.map((call) => call.method)).toEqual(["GET", "PUT"]);
    expect(calls[0].headers["X-Firebase-ETag"]).toBe("true");
    expect(calls[1]).toMatchObject({
      url: keyUrl("rate:web:hour"),
      headers: { "if-none-match": "*" },
      body: envelope(1, NOW + 3_600_000),
    });
    expect(warns).toEqual([]);
  });

  it("живой счётчик → +1 в том же окне (expiresAt сохранён), запись с if-match", async () => {
    const { port, calls, tick } = makePort((call) =>
      call.method === "GET" ? rest(200, envelope(7, NOW + 3_600_000), "etag-7") : rest(200),
    );

    tick(60_000);
    await expect(port.incr("rate:web:hour", 3600)).resolves.toBe(8);

    expect(calls[1]).toMatchObject({
      headers: { "if-match": "etag-7" },
      body: envelope(8, NOW + 3_600_000),
    });
  });

  it("протухший счётчик → 1 с новым окном, по if-match старого значения", async () => {
    const { port, calls, tick } = makePort((call) =>
      call.method === "GET" ? rest(200, envelope(1500, NOW + 1000), "etag-old") : rest(200),
    );

    tick(5000);
    await expect(port.incr("rate:web:day", 86_400)).resolves.toBe(1);

    expect(calls[1]).toMatchObject({
      headers: { "if-match": "etag-old" },
      body: envelope(1, NOW + 5000 + 86_400_000),
    });
  });

  it("412 → повтор: вторая пара «чтение → запись» с новым ETag и значением оттуда", async () => {
    const reads = [envelope(1, NOW + 60_000), envelope(5, NOW + 60_000)];
    const { port, calls, warns } = makePort((call, index) => {
      if (call.method === "GET") return rest(200, reads.shift(), `etag-${index}`);
      return calls.filter((sent) => sent.method === "PUT").length === 1
        ? rest(412, { error: "Unable to satisfy the request conditions." })
        : rest(200);
    });

    await expect(port.incr("rate:web:hour", 3600)).resolves.toBe(6);

    expect(calls.map((call) => call.method)).toEqual(["GET", "PUT", "GET", "PUT"]);
    expect(calls[1]).toMatchObject({
      headers: { "if-match": "etag-0" },
      body: envelope(2, NOW + 60_000),
    });
    expect(calls[3]).toMatchObject({
      headers: { "if-match": "etag-2" },
      body: envelope(6, NOW + 60_000),
    });
    expect(warns).toEqual([]);
  });

  it("три 412 подряд → null + warn conflict; ровно три пары запросов", async () => {
    const { port, calls, warns } = makePort((call, index) =>
      call.method === "GET" ? rest(200, envelope(1, NOW + 60_000), `etag-${index}`) : rest(412),
    );

    await expect(port.incr("rate:web:hour", 3600)).resolves.toBeNull();

    expect(calls.map((call) => call.method)).toEqual(["GET", "PUT", "GET", "PUT", "GET", "PUT"]);
    expect(warns).toEqual([
      "[store] Realtime Database: счётчик не записан за 3 попытки (гонка записей) — работаю без лимита",
    ]);
  });

  it("чтение упало (401) → null, записи нет", async () => {
    const { port, calls } = makePort(() => rest(401, { error: "Permission denied" }));

    await expect(port.incr("rate:web:hour", 3600)).resolves.toBeNull();

    expect(calls.map((call) => call.method)).toEqual(["GET"]);
  });

  it("запись упала не-412 → null + warn rest-status", async () => {
    const { port, warns } = makePort((call) =>
      call.method === "GET" ? rest(200, null) : rest(500, { error: "internal" }),
    );

    await expect(port.incr("rate:web:hour", 3600)).resolves.toBeNull();

    expect(warns).toEqual([
      '[store] Realtime Database вернула 500 (incr) — тело: {"error":"internal"} — работаю без истории',
    ]);
  });

  it("в счётчике строка → 1: число восстанавливается перезаписью по ETag", async () => {
    const { port, calls, warns } = makePort((call) =>
      call.method === "GET" ? rest(200, envelope("семь", NOW + 60_000), "e") : rest(200),
    );

    await expect(port.incr("rate:web:hour", 3600)).resolves.toBe(1);

    expect(calls[1]).toMatchObject({
      headers: { "if-match": "e" },
      body: envelope(1, NOW + 60_000),
    });
    expect(warns).toEqual([]);
  });

  it("не-конверт в счётчике → warn corrupt и перезапись значением 1 по ETag", async () => {
    const { port, calls, warns } = makePort((call) =>
      call.method === "GET" ? rest(200, { foo: 1 }, "e") : rest(200),
    );

    await expect(port.incr("rate:web:hour", 3600)).resolves.toBe(1);

    expect(calls[1]).toMatchObject({
      headers: { "if-match": "e" },
      body: envelope(1, NOW + 3_600_000),
    });
    expect(warns).toEqual([
      "[store] Realtime Database: значение не в формате конверта — считаю пустым",
    ]);
  });
});

describe("rtdb: ping", () => {
  it("200 → ok:true с latencyMs по часам; GET /bot.json?shallow=true", async () => {
    const { port, calls, tick } = makePort(() => rest(200, { "chat:tg:1": true }));

    const pending = port.ping();
    tick(140);
    const result = await pending;

    expect(result).toEqual({ ok: true, latencyMs: 140 });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "GET", url: `${DB_URL}/bot.json?shallow=true` });
  });

  it("500 → ok:false «нет ответа» + warn rest-status", async () => {
    const { port, warns } = makePort(() => restEmpty(500));

    const result = await port.ping();

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("нет ответа");
    expect(warns).toEqual(["[store] Realtime Database вернула 500 (ping) — работаю без истории"]);
  });

  it("сеть упала → ok:false «нет ответа», ping не бросает", async () => {
    const { port } = makePort(() => {
      throw new Error("ETIMEDOUT");
    });

    const result = await port.ping();

    expect(result.ok).toBe(false);
    expect(result.reason).toContain("нет ответа");
  });
});

describe("rtdb: sweep — уборка протухшего, к которому никто не обратится", () => {
  const listing = {
    "rate:web:hour": true,
    "tg:seen:1": true,
    "chat:tg:5": true,
    "chat:tg:6": true,
    "other:1": true,
  };
  const values: Record<string, unknown> = {
    "rate:web:hour": envelope(21, NOW - 1000),
    "tg:seen:1": envelope("1", NOW + 1000),
    "chat:tg:5": envelope("история", NOW - 1),
    "chat:tg:6": envelope("история", NOW + 1000),
  };
  const PREFIXES = ["rate:", "tg:seen:", "chat:tg:"];

  /** Стенд: список корня — listing, значения — values, ETag по ключу. */
  function makeSweep(onDelete: () => Response = () => rest(200)) {
    return makePort((call) => {
      if (call.method === "GET" && call.url.endsWith("/bot.json?shallow=true")) {
        return rest(200, listing);
      }
      if (call.method === "GET") {
        const key = decodeURIComponent(call.url.split("/").pop() ?? "").replace(/\.json$/, "");
        return rest(200, values[key], `etag-${key}`);
      }
      if (call.method === "DELETE") return onDelete();
      return rest(200);
    });
  }

  it("протухшие ключи заданных префиксов удаляются по if-match, живые не трогаются", async () => {
    const { port, calls, warns } = makeSweep();

    await expect(port.sweep(PREFIXES)).resolves.toBe(2);

    const deletes = calls.filter((call) => call.method === "DELETE");
    expect(deletes.map((call) => call.url)).toEqual([keyUrl("rate:web:hour"), keyUrl("chat:tg:5")]);
    expect(deletes.map((call) => call.headers["if-match"])).toEqual([
      "etag-rate:web:hour",
      "etag-chat:tg:5",
    ]);
    expect(warns).toEqual([]);
  });

  it("ключи вне префиксов не читаются: один список корня + чтения только своих", async () => {
    const { port, calls } = makeSweep();

    await port.sweep(PREFIXES);

    const reads = calls.filter((call) => call.method === "GET").map((call) => call.url);
    expect(reads).toHaveLength(5);
    expect(reads[0]).toBe(`${DB_URL}/bot.json?shallow=true`);
    expect(reads.some((url) => url.includes("other"))).toBe(false);
  });

  it("412 на удалении — ключ переписали (счётчик нового окна): не ошибка, не считается", async () => {
    const { port, warns } = makeSweep(() =>
      rest(412, { error: "Unable to satisfy the request conditions." }),
    );

    await expect(port.sweep(PREFIXES)).resolves.toBe(0);

    expect(warns).toEqual([]);
  });

  it("пустой корень (null) → 0 без чтений", async () => {
    const { port, calls } = makePort((call) =>
      call.url.endsWith("/bot.json?shallow=true") ? rest(200, null) : rest(200),
    );

    await expect(port.sweep(PREFIXES)).resolves.toBe(0);

    expect(calls).toHaveLength(1);
  });

  it("список корня не объект → 0 + warn corrupt", async () => {
    const { port, warns } = makePort(() => rest(200, "строка"));

    await expect(port.sweep(PREFIXES)).resolves.toBe(0);

    expect(warns).toEqual(["[store] Realtime Database: список корня не объект — уборка пропущена"]);
  });

  it("не настроен → 0 без сети", async () => {
    const { port, calls } = makePort(() => rest(200), { databaseUrl: () => undefined });

    await expect(port.sweep(PREFIXES)).resolves.toBe(0);

    expect(calls).toHaveLength(0);
  });

  it("не больше 500 ключей за проход: остаток ждёт следующего", async () => {
    const many: Record<string, true> = {};
    for (let index = 0; index < 600; index++) many[`rate:k${index}`] = true;
    const { port, calls } = makePort((call) => {
      if (call.url.endsWith("/bot.json?shallow=true")) return rest(200, many);
      if (call.method === "GET") return rest(200, envelope(1, NOW - 1), "e");
      return rest(200);
    });

    await expect(port.sweep(["rate:"])).resolves.toBe(500);

    expect(calls.filter((call) => call.method === "GET")).toHaveLength(501);
    expect(calls.filter((call) => call.method === "DELETE")).toHaveLength(500);
  });
});
