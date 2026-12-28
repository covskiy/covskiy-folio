import { afterEach, describe, expect, it, vi } from "vitest";
import { createConfig } from "../config";
import { createStore, type StoragePing, type StoragePort, type StoreDeps } from "../store";

// Домен тестируется через фейковый порт — без vi.stubGlobal и без сети:
// контракт порта (fail-open → null / false вместо throw) воспроизводится
// возвращаемым значением фейка, как у реального транспорта.

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Хендлеры фейкового порта (синхронные: значение без await); без хендлера — ответ отказавшего транспорта. */
type PortHandlers = {
  [K in keyof StoragePort]?: (
    ...args: Parameters<StoragePort[K]>
  ) => Awaited<ReturnType<StoragePort[K]>>;
};

/**
 * Фейковый порт: опциональные хендлеры отвечают на операции, без хендлера —
 * fail-open по контракту (get/incr → null, setNx → false, остальные — no-op).
 */
function fakePort(handlers: PortHandlers = {}) {
  const get = vi.fn(async (key: string): Promise<string | null> => handlers.get?.(key) ?? null);
  const set = vi.fn(async (key: string, value: string, ttl: number): Promise<void> => {
    handlers.set?.(key, value, ttl);
  });
  const setNx = vi.fn(
    async (key: string, value: string, ttl: number): Promise<boolean> =>
      handlers.setNx?.(key, value, ttl) ?? false,
  );
  const del = vi.fn(async (key: string): Promise<void> => {
    handlers.del?.(key);
  });
  const incr = vi.fn(
    async (key: string, ttl: number): Promise<number | null> => handlers.incr?.(key, ttl) ?? null,
  );
  const ping = vi.fn(
    async (): Promise<StoragePing> => handlers.ping?.() ?? { ok: false, reason: "нет ответа" },
  );
  return {
    port: { get, set, setNx, del, incr, ping } satisfies StoragePort,
    get,
    set,
    setNx,
    del,
    incr,
    ping,
  };
}

/** createStore с фейковым портом (config не нужен: его читает только TTL истории). */
function makeStore(handlers: PortHandlers = {}, deps: Omit<StoreDeps, "port"> = {}) {
  const fake = fakePort(handlers);
  return { store: createStore({ ...deps, port: fake.port }), ...fake };
}

describe("store: история (getHistory / appendHistory / clearHistory)", () => {
  it("getHistory парсит JSON-историю из port.get", async () => {
    const { store, get } = makeStore({
      get: () => JSON.stringify([{ role: "user", content: "вопрос" }]),
    });

    await expect(store.getHistory("chat:tg:42")).resolves.toEqual([
      { role: "user", content: "вопрос" },
    ]);
    expect(get).toHaveBeenCalledWith("chat:tg:42");
  });

  it("история — битый JSON → пустой массив (ключи из данных клиента, не повод ронять)", async () => {
    const { store } = makeStore({ get: () => "{oops" });
    await expect(store.getHistory("chat:web:abc")).resolves.toEqual([]);
  });

  it("история — не массив (объект/строка) → пустой массив", async () => {
    const { store } = makeStore({ get: () => JSON.stringify({ role: "user" }) });
    await expect(store.getHistory("chat:web:abc")).resolves.toEqual([]);

    const second = makeStore({ get: () => JSON.stringify("строка") });
    await expect(second.store.getHistory("chat:web:abc")).resolves.toEqual([]);
  });

  it("элементы с неверным role/content (и не-объекты) отфильтровываются, валидные остаются", async () => {
    const raw = [
      { role: "user", content: "валидный" },
      { role: "system", content: "чужая роль" },
      { role: "user", content: 42 },
      { role: "user" },
      null,
      "строка",
      { role: "assistant", content: "валидный ответ" },
    ];
    const { store } = makeStore({ get: () => JSON.stringify(raw) });
    await expect(store.getHistory("chat:web:abc")).resolves.toEqual([
      { role: "user", content: "валидный" },
      { role: "assistant", content: "валидный ответ" },
    ]);
  });

  it("appendHistory дописывает пару к существующей истории одним set с обновлением TTL", async () => {
    const existing = [{ role: "user", content: "старый вопрос" }];
    const { store, set } = makeStore({ get: () => JSON.stringify(existing) });

    await store.appendHistory("chat:web:abc", [{ role: "assistant", content: "ответ" }]);

    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(
      "chat:web:abc",
      JSON.stringify([
        { role: "user", content: "старый вопрос" },
        { role: "assistant", content: "ответ" },
      ]),
      86400,
    );
  });

  it("appendHistory: истории ещё нет (get → null) → пишет только новые сообщения", async () => {
    const { store, set } = makeStore();

    await store.appendHistory("chat:web:abc", [{ role: "user", content: "вопрос" }]);

    expect(set).toHaveBeenCalledWith(
      "chat:web:abc",
      JSON.stringify([{ role: "user", content: "вопрос" }]),
      86400,
    );
  });

  it("appendHistory: TTL из env HISTORY_TTL_SECONDS доходит до set", async () => {
    vi.stubEnv("HISTORY_TTL_SECONDS", "120");
    const { store, set } = makeStore();

    await store.appendHistory("chat:web:abc", [{ role: "user", content: "вопрос" }]);

    expect(set).toHaveBeenCalledWith(
      "chat:web:abc",
      JSON.stringify([{ role: "user", content: "вопрос" }]),
      120,
    );
  });

  it("appendHistory с пустым списком — no-op без обращения к порту", async () => {
    const { store, get, set } = makeStore();

    await store.appendHistory("chat:web:abc", []);

    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it("appendHistory обрезает историю до последних 20 сообщений", async () => {
    const existing = Array.from({ length: 19 }, (_, i) => ({
      role: "user" as const,
      content: `старое ${i}`,
    }));
    let saved: Array<{ role: string; content: string }> = [];
    const { store } = makeStore({
      get: () => JSON.stringify(existing),
      set: (_key, value) => {
        saved = JSON.parse(value) as Array<{ role: string; content: string }>;
      },
    });

    await store.appendHistory("chat:web:abc", [
      { role: "assistant", content: "ответ 19" },
      { role: "assistant", content: "ответ 20" },
    ]);

    expect(saved).toHaveLength(20);
    expect(saved[0]).toEqual({ role: "user", content: "старое 1" });
    expect(saved.at(-1)).toEqual({ role: "assistant", content: "ответ 20" });
  });

  it("appendHistory обрезает реплику длиннее 4000 символов", async () => {
    let saved: Array<{ role: string; content: string }> = [];
    const { store } = makeStore({
      set: (_key, value) => {
        saved = JSON.parse(value) as Array<{ role: string; content: string }>;
      },
    });

    await store.appendHistory("chat:web:abc", [{ role: "user", content: "x".repeat(4_500) }]);

    expect(saved).toHaveLength(1);
    expect(saved[0].content).toHaveLength(4_000);
  });

  it("appendHistory fail-open: чтение и запись отказали — не бросает, пишет только новое", async () => {
    const { store, set } = makeStore();

    await expect(
      store.appendHistory("chat:web:abc", [{ role: "user", content: "в" }]),
    ).resolves.toBeUndefined();
    // get → null читается как пустая история: запись всё равно уходит (транспорт
    // её проглотит), броска нет.
    expect(set).toHaveBeenCalledWith(
      "chat:web:abc",
      JSON.stringify([{ role: "user", content: "в" }]),
      86400,
    );
  });

  it("clearHistory шлёт del ключа", async () => {
    const { store, del } = makeStore();

    await store.clearHistory("chat:tg:42");

    expect(del).toHaveBeenCalledWith("chat:tg:42");
  });
});

describe("store: примитивы getValue / setValue", () => {
  it("getValue возвращает строку порта; null порта → null", async () => {
    const { store } = makeStore({ get: () => "сырое значение" });
    await expect(store.getValue("ключ")).resolves.toBe("сырое значение");

    const down = makeStore();
    await expect(down.store.getValue("ключ")).resolves.toBeNull();
  });

  it("setValue шлёт set(key, value, ttl)", async () => {
    const { store, set } = makeStore();

    await store.setValue("chat:web:abc", '[{"role":"user"}]', 60);

    expect(set).toHaveBeenCalledWith("chat:web:abc", '[{"role":"user"}]', 60);
  });
});

describe("store: дедупликация Telegram-апдейтов (isSeen / markSeen)", () => {
  it("isSeen: без маркера (get → null) false; с маркером true; пустая строка — false", async () => {
    let marker: string | null = null;
    const { store } = makeStore({
      get: () => marker,
      setNx: (_key, value) => {
        marker = value;
        return true;
      },
    });

    await expect(store.isSeen("tg:seen:987654")).resolves.toBe(false);

    await store.markSeen("tg:seen:987654", 3600);
    await expect(store.isSeen("tg:seen:987654")).resolves.toBe(true);

    marker = "";
    await expect(store.isSeen("tg:seen:987654")).resolves.toBe(false);
  });

  it("markSeen шлёт setNx(key, «1», ttl): запись только если маркера нет", async () => {
    const { store, setNx } = makeStore({ setNx: () => true });

    await store.markSeen("tg:seen:987654", 3600);

    expect(setNx).toHaveBeenCalledWith("tg:seen:987654", "1", 3600);
  });

  it("fail-open: транспорт отказал → isSeen false, markSeen no-op без throw", async () => {
    const { store } = makeStore();

    // Дедупликация — улучшение, а не условие работы: любая проблема хранилища
    // означает «не видели» и «не запомнили», обработка продолжается.
    await expect(store.isSeen("tg:seen:987654")).resolves.toBe(false);
    await expect(store.markSeen("tg:seen:987654", 3600)).resolves.toBeUndefined();
  });
});

describe("store: incrCounter (лимитер)", () => {
  it("пробрасывает port.incr(key, ttl) и возвращает значение счётчика", async () => {
    const { store, incr } = makeStore({ incr: () => 3 });

    await expect(store.incrCounter("rate:web:1", 3600)).resolves.toBe(3);
    expect(incr).toHaveBeenCalledWith("rate:web:1", 3600);
  });

  it("incr → null (хранилище недоступно) → null (fail-open)", async () => {
    const { store } = makeStore();
    await expect(store.incrCounter("rate:web:1", 3600)).resolves.toBeNull();
  });
});

describe("store: ping (health-check)", () => {
  it("возвращает результат порта как есть: успех с задержкой", async () => {
    const { store, ping } = makeStore({ ping: () => ({ ok: true, latencyMs: 12 }) });

    await expect(store.ping()).resolves.toEqual({ ok: true, latencyMs: 12 });
    expect(ping).toHaveBeenCalledTimes(1);
  });

  it("возвращает результат порта как есть: отказ с причиной", async () => {
    const { store } = makeStore({ ping: () => ({ ok: false, reason: "нет ответа" }) });

    await expect(store.ping()).resolves.toEqual({ ok: false, reason: "нет ответа" });
  });

  it("без port в deps — дефолтный порт над Upstash: без пары в env «не настроен», без сети", async () => {
    const store = createStore({ config: createConfig({}) });

    const result = await store.ping();

    expect(result).toEqual({
      ok: false,
      reason: "не настроен: UPSTASH_REDIS_REST_* / KV_REST_API_* отсутствуют",
    });
  });
});

describe("store: фабрика и дефолтный инстанс", () => {
  it("два инстанса с разными портами не мешают друг другу (запись уходит только в свой порт)", async () => {
    const first = makeStore();
    const second = makeStore();

    await first.store.setValue("chat:web:abc", "x", 60);
    await second.store.getValue("chat:web:abc");

    expect(first.set).toHaveBeenCalledTimes(1);
    expect(first.set).toHaveBeenCalledWith("chat:web:abc", "x", 60);
    expect(first.get).not.toHaveBeenCalled();
    expect(second.set).not.toHaveBeenCalled();
    expect(second.get).toHaveBeenCalledTimes(1);
    expect(second.get).toHaveBeenCalledWith("chat:web:abc");
  });

  it("помощники ключей формируют префиксы chat:tg / tg:seen", () => {
    const store = createStore();
    expect(store.tgKey(42)).toBe("chat:tg:42");
    expect(store.tgSeenKey(987654)).toBe("tg:seen:987654");
  });

  it("дефолтные экспорты — те же доменные операции (поимённый переэкспорт)", async () => {
    const store = await import("../store");
    // Чистые помощники доступны без сети и env — этого достаточно, чтобы
    // убедиться, что переэкспорт жив; сетевые ветки дефолтного инстанса
    // покрывают тесты webchat/telegram-webhook/telegram-admin.
    expect(typeof store.appendHistory).toBe("function");
    expect(typeof store.incrCounter).toBe("function");
    expect(typeof store.ping).toBe("function");
  });
});
