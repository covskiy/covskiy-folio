import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createContext, Script, runInContext } from "node:vm";
import { beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";
import { BUNDLE_FILES, checkGasBundle } from "../check-bundle";
import type { UrlFetchParams } from "../fetch";

// Тест пучка (tasks/07, шаг 3.5): собранный Code.js исполняется в пустом
// контексте vm — только встроенные объекты JavaScript и фейковые глобалы Apps
// Script, как в настоящем рантайме: нет ни Node, ни браузера, ни таймеров.
// Так проверяется то, чего юнит-тесты модулей не видят: шимов реально хватает
// коду bot/, пониженный async реально выполняется синхронно и ответ готов к
// возврату из doPost. Сеть — фейки REST Realtime Database, Bot API и LLM.

const CONFIG = fileURLToPath(new URL("../build.config.ts", import.meta.url));
const MANIFEST = readFileSync(new URL("../appsscript.json", import.meta.url), "utf8");
const EXEC = "https://script.google.com/macros/s/deploy/exec";
const SECRET = "test-secret";
const TOKEN = "123456:test-token";
const RTDB_URL = "https://test-default-rtdb.europe-west1.firebasedatabase.app";
const LLM_URL = "https://llm.test/v1";
const TG_API = "https://api.telegram.org";

/** Script Properties рабочего деплоя; часовой порог понижен — порог проверяется, а не 20 запросов. */
const PROPERTIES: Record<string, string> = {
  TELEGRAM_BOT_TOKEN: TOKEN,
  TELEGRAM_WEBHOOK_SECRET: SECRET,
  RTDB_URL,
  LLM_1_BASE_URL: LLM_URL,
  LLM_1_MODEL: "test-model",
  LLM_1_API_KEY: "test-llm-key",
  WEB_LLM_LIMIT_PER_HOUR: "2",
  LOG_LEVEL: "debug",
};

/** Вопрос без попадания в справку: нейросеть зовётся (dumb-путь не срабатывает). */
const QUESTION = "qzx wvj kqp";
const LLM_ANSWER = "Ответ нейросети";

// ── Типы контекста ─────────────────────────────────────────────────

interface GasEvent {
  queryString?: string;
  parameter?: Record<string, string>;
  postData?: { contents: string; type: string };
}

interface TextOutput {
  body: string;
  mime: string | null;
  setMimeType(mime: string): TextOutput;
}

interface App {
  doGet(event: GasEvent): TextOutput;
  doPost(event: GasEvent): TextOutput | undefined;
  cleanup(): void;
  installTriggers(): string;
}

interface HttpCall {
  method: string;
  url: string;
  headers: Record<string, string>;
  payload?: string;
}

interface HttpReply {
  status: number;
  headers: Record<string, string>;
  body: string;
}

interface World {
  app: App;
  context: ReturnType<typeof createContext>;
  /** Все запросы через UrlFetchApp, по порядку. */
  calls: HttpCall[];
  consoleLines: string[];
  fakeConsole: Record<string, unknown>;
  rtdb: ReturnType<typeof createFakeRtdb>;
  telegram: ReturnType<typeof createFakeTelegram>;
  llm: ReturnType<typeof createFakeLlm>;
}

// ── Фейки сервисов ─────────────────────────────────────────────────

const reply = (status: number, body: string, headers: Record<string, string> = {}): HttpReply => ({
  status,
  headers,
  body,
});

const json = (status: number, data: unknown, headers: Record<string, string> = {}): HttpReply =>
  reply(status, JSON.stringify(data), headers);

/** Realtime Database: узлы `bot/{key}` с ETag и условными записями (формы — bot/rtdb.ts). */
function createFakeRtdb(baseUrl: string) {
  const nodes = new Map<string, { etag: string; body: string }>();
  let seq = 0;
  // У отсутствующего значения тоже есть ETag: условная запись «по прочтённому»
  // (incr) идёт с if-match и на пустой ключ — и проходит, пока состояние то же.
  const NULL_ETAG = "etag-null";
  const nextEtag = (): string => `etag-${++seq}`;

  function handle(method: string, call: HttpCall): HttpReply | null {
    if (!call.url.startsWith(`${baseUrl}/`)) return null;
    const path = new URL(call.url).pathname;
    if (path === "/bot.json") {
      // shallow=true: имена детей корня без значений (имена — раскодированные).
      return json(
        200,
        nodes.size === 0 ? null : Object.fromEntries([...nodes.keys()].map((k) => [k, true])),
      );
    }
    const key = decodeURIComponent(path.replace(/^\/bot\//, "").replace(/\.json$/, ""));
    const node = nodes.get(key);
    const current = node?.etag ?? NULL_ETAG;
    const { headers } = call;
    if (method === "GET") {
      return node
        ? reply(200, node.body, { ETag: node.etag })
        : json(200, null, { ETag: NULL_ETAG });
    }
    if (method === "PUT") {
      if (headers["if-match"] && headers["if-match"] !== current)
        return json(412, { error: "data mismatch" });
      if (headers["if-none-match"] === "*" && node)
        return json(412, { error: "resource already exists" });
      const etag = nextEtag();
      nodes.set(key, { etag, body: call.payload ?? "null" });
      return reply(200, call.payload ?? "null", { ETag: etag });
    }
    if (headers["if-match"] && headers["if-match"] !== current)
      return json(412, { error: "data mismatch" });
    nodes.delete(key);
    return json(200, null);
  }

  /** Ключ напрямую, в обход порта: так в базу попадают протухшие конверты. */
  function plant(key: string, envelope: unknown): void {
    nodes.set(key, { etag: nextEtag(), body: JSON.stringify(envelope) });
  }

  function read(key: string): unknown {
    const node = nodes.get(key);
    return node ? JSON.parse(node.body) : null;
  }

  return { handle, plant, read, keys: () => [...nodes.keys()].sort() };
}

/** Bot API: `${apiRoot}/bot<token>/<method>`; вызывает — записывает. */
function createFakeTelegram(apiRoot: string, token: string) {
  const calls: Array<{ method: string; payload: Record<string, unknown> }> = [];
  let messageId = 0;

  function handle(call: HttpCall): HttpReply | null {
    const prefix = `${apiRoot}/bot${token}/`;
    if (!call.url.startsWith(prefix)) return null;
    const method = call.url.slice(prefix.length);
    const payload = (call.payload ? JSON.parse(call.payload) : {}) as Record<string, unknown>;
    calls.push({ method, payload });
    switch (method) {
      case "sendMessage":
        return json(200, {
          ok: true,
          result: { message_id: ++messageId, chat: { id: payload.chat_id }, text: payload.text },
        });
      case "sendChatAction":
        return json(200, { ok: true, result: true });
      case "getWebhookInfo":
        return json(200, {
          ok: true,
          result: { url: `${EXEC}?route=telegram&key=***`, pending_update_count: 0 },
        });
      case "setWebhook":
        return json(200, { ok: true, result: true, description: "Webhook was set" });
      default:
        return json(404, { ok: false, description: `Not Found: ${method}` });
    }
  }

  return { handle, calls };
}

/** OpenAI-совместимый endpoint; health зовёт минимальный chat/completions с одним сообщением «ping». */
function createFakeLlm(baseUrl: string) {
  const calls: Array<{
    path: string;
    authorization: string | undefined;
    body: Record<string, unknown> | null;
  }> = [];

  function handle(call: HttpCall): HttpReply | null {
    if (!call.url.startsWith(`${baseUrl}/`)) return null;
    const path = call.url.slice(baseUrl.length);
    const body = (call.payload ? JSON.parse(call.payload) : null) as Record<string, unknown> | null;
    calls.push({ path, authorization: call.headers["authorization"], body });
    if (path === "/models") return json(200, { data: [{ id: "test-model" }] });
    if (path === "/chat/completions") {
      return json(200, { choices: [{ message: { role: "assistant", content: LLM_ANSWER } }] });
    }
    return json(404, { error: "not found" });
  }

  /** Вопросы посетителей: chat/completions с диалогом (проба health шлёт одно сообщение «ping»). */
  const chats = () =>
    calls.filter((call) => {
      if (call.path !== "/chat/completions") return false;
      const messages = call.body?.messages as Array<{ content: string }> | undefined;
      return messages?.at(-1)?.content !== "ping";
    });

  return { handle, calls, chats };
}

// ── Мир: контекст vm с глобалами Apps Script ───────────────────────

function event(query: string, body?: string): GasEvent {
  const params = new URLSearchParams(query);
  return {
    queryString: query,
    parameter: Object.fromEntries(params),
    ...(body === undefined ? {} : { postData: { contents: body, type: "text/plain" } }),
  };
}

const askWeb = (text: string): string => JSON.stringify({ text, history: [] });

const update = (updateId: number, chatId: number, text: string): string =>
  JSON.stringify({ update_id: updateId, message: { chat: { id: chatId }, text } });

function parse(output: TextOutput | undefined): Record<string, unknown> {
  expect(output?.mime).toBe("JSON");
  return JSON.parse(output?.body ?? "null") as Record<string, unknown>;
}

function createWorld(code: string, properties: Record<string, string> = PROPERTIES): World {
  const calls: HttpCall[] = [];
  const consoleLines: string[] = [];
  const rtdb = createFakeRtdb(RTDB_URL);
  const telegram = createFakeTelegram(TG_API, TOKEN);
  const llm = createFakeLlm(LLM_URL);
  const triggers: string[] = [];

  // console как в Apps Script: без debug (шим направляет debug в log).
  const line = (message: string) => consoleLines.push(String(message));
  const fakeConsole = { log: line, info: line, warn: line, error: line };

  const UrlFetchApp = {
    fetch(url: string, params: UrlFetchParams) {
      const call: HttpCall = {
        method: params.method,
        url,
        headers: params.headers ?? {},
        payload: params.payload,
      };
      calls.push(call);
      const response = rtdb.handle(call.method, call) ?? telegram.handle(call) ?? llm.handle(call);
      if (!response) throw new Error(`нет фейка для ${call.method} ${url}`);
      return {
        getResponseCode: () => response.status,
        getAllHeaders: () => response.headers,
        getContentText: () => response.body,
      };
    },
  };

  const ContentService = {
    MimeType: { JSON: "JSON" },
    createTextOutput(body: string): TextOutput {
      const output: TextOutput = {
        body,
        mime: null,
        setMimeType(mime) {
          output.mime = mime;
          return output;
        },
      };
      return output;
    },
  };

  const ScriptApp = {
    getOAuthToken: () => "oauth-token",
    getService: () => ({ getUrl: () => EXEC }),
    getProjectTriggers: () => triggers.map((handler) => ({ getHandlerFunction: () => handler })),
    newTrigger: (handler: string) => ({
      timeBased: () => ({ everyDays: () => ({ create: () => triggers.push(handler) }) }),
    }),
  };

  const PropertiesService = {
    getScriptProperties: () => ({ getProperties: () => ({ ...properties }) }),
  };

  const context = createContext({
    UrlFetchApp,
    ContentService,
    ScriptApp,
    PropertiesService,
    console: fakeConsole,
  });
  new Script(code, { filename: "Code.js" }).runInContext(context);
  return {
    app: context as unknown as App,
    context,
    calls,
    consoleLines,
    fakeConsole,
    rtdb,
    telegram,
    llm,
  };
}

// ── Тесты ──────────────────────────────────────────────────────────

let code = "";

beforeAll(async () => {
  // Та же сборка, что и `npm run bot:build`, но в память: тест проверяет
  // текущие исходники, а не лежащий на диске пучок.
  // Vite 8 возвращает массив результатов — по одному на выход.
  const result = (await build({
    configFile: CONFIG,
    logLevel: "silent",
    build: { write: false, emptyOutDir: false },
  })) as unknown as
    | { output: Array<{ fileName: string; code?: string }> }
    | Array<{ output: Array<{ fileName: string; code?: string }> }>;
  const chunk = (Array.isArray(result) ? result : [result])
    .flatMap((item) => item.output)
    .find((item) => item.fileName === "Code.js");
  if (!chunk?.code) throw new Error("Code.js не собрался");
  code = chunk.code;
}, 60_000);

describe("пучок в пустом контексте vm", () => {
  it("проходит проверку gas/check-bundle.ts", () => {
    expect(
      checkGasBundle({
        code,
        files: [...BUNDLE_FILES],
        manifest: MANIFEST,
        expectedManifest: MANIFEST,
      }),
    ).toEqual([]);
  });

  it("шимы стоят: URL, fetch, console.debug — без Node и браузера", () => {
    const world = createWorld(code);

    expect(runInContext("typeof setTimeout", world.context)).toBe("undefined");
    expect(runInContext("typeof document", world.context)).toBe("undefined");
    expect(runInContext("URL.name", world.context)).toBe("URLShim");
    expect(runInContext("typeof fetch", world.context)).toBe("function");
    expect(typeof world.fakeConsole.debug).toBe("function");
  });

  it("отсутствующие свойства — предупреждение в логе, загрузка не падает", () => {
    const world = createWorld(code, {});

    expect(
      world.consoleLines.some((line) =>
        line.includes("не заданы свойства скрипта: TELEGRAM_BOT_TOKEN"),
      ),
    ).toBe(true);
    expect(parse(world.app.doGet(event(""))).ok).toBe(true);
  });

  it("глобал Promise восстановлен после запроса", () => {
    const world = createWorld(code);
    const native = runInContext("Promise", world.context);

    world.app.doPost(event("", askWeb(QUESTION)));

    expect(runInContext("Promise", world.context)).toBe(native);
  });
});

describe("веб-справка", () => {
  it("GET — бутстрап: чипсы из справки бандла, текст помощи, без сети", () => {
    const world = createWorld(code);

    const body = parse(world.app.doGet(event("")));

    expect(body.ok).toBe(true);
    expect(body.service).toBe("webchat");
    expect(body.chips).toHaveLength(3);
    expect(typeof body.help).toBe("string");
    expect(world.calls).toEqual([]);
  });

  it("POST — вопрос через нейросеть: ответ готов синхронно, промт собран из бандла", () => {
    const world = createWorld(code);

    const body = parse(world.app.doPost(event("", askWeb(QUESTION))));

    expect(body).toMatchObject({ ok: true, text: LLM_ANSWER, mode: "llm" });
    const chat = world.llm.chats();
    expect(chat).toHaveLength(1);
    expect(chat[0]?.authorization).toBe("Bearer test-llm-key");
    const messages = chat[0]?.body?.messages as Array<{ role: string; content: string }>;
    expect(messages.at(-1)).toEqual({ role: "user", content: QUESTION });
    // Справка и промты — из gas/content.ts, а не из пустого читателя.
    expect(messages[0]?.content).toContain(
      "нейро-ассистент портфолио разработчика Константина Ковского",
    );
    expect(messages[0]?.content).toContain("Услуги");
    // Общий счётчик веб-справки — в Realtime Database под OAuth-токеном скрипта.
    expect(world.rtdb.read("rate:web:hour")).toMatchObject({ value: 1 });
    const rtdbCall = world.calls.find((call) => call.url.startsWith(RTDB_URL));
    expect(rtdbCall?.headers["authorization"]).toBe("Bearer oauth-token");
  });

  it("часовой порог (WEB_LLM_LIMIT_PER_HOUR) — нейросеть не зовётся, ответ по справке", () => {
    const world = createWorld(code);

    parse(world.app.doPost(event("", askWeb(QUESTION))));
    parse(world.app.doPost(event("", askWeb(QUESTION))));
    const third = parse(world.app.doPost(event("", askWeb(QUESTION))));

    expect(third.mode).toBe("dumb");
    expect(world.llm.chats()).toHaveLength(2);
  });

  it("битый JSON — 400 в теле (код платформа не передаёт)", () => {
    const world = createWorld(code);

    expect(parse(world.app.doPost(event("", "{не json")))).toEqual({
      ok: false,
      error: "Invalid JSON",
    });
  });

  it("GET не-веб-маршрута — 404 JSON", () => {
    const world = createWorld(code);

    expect(parse(world.app.doGet(event("route=telegram&key=x")))).toEqual({
      ok: false,
      error: "Not Found",
    });
  });
});

describe("Telegram", () => {
  const telegramEvent = (updateId: number, key = SECRET): GasEvent =>
    event(`route=telegram&key=${encodeURIComponent(key)}`, update(updateId, 42, QUESTION));

  it("апдейт → ответ в чат, история и маркер в базе; doPost ничего не возвращает", () => {
    const world = createWorld(code);

    expect(world.app.doPost(telegramEvent(1))).toBeUndefined();

    expect(world.llm.chats()).toHaveLength(1);
    const methods = world.telegram.calls.map((call) => call.method);
    expect(methods).toEqual(["sendChatAction", "sendMessage"]);
    expect(world.telegram.calls[1]?.payload).toMatchObject({ chat_id: 42, text: LLM_ANSWER });
    // Без таймеров — один индикатор «печатает…»; PUT с if-none-match * — дедупликация.
    expect(methods.filter((method) => method === "sendChatAction")).toHaveLength(1);
    expect(world.rtdb.read("tg:seen:1")).toMatchObject({ value: "1" });
    const history = world.rtdb.read("chat:tg:42") as { value: string };
    expect(JSON.parse(history.value)).toEqual([
      { role: "user", content: QUESTION },
      { role: "assistant", content: LLM_ANSWER },
    ]);
    expect(world.calls.some((call) => call.headers["if-none-match"] === "*")).toBe(true);
  });

  it("повтор того же апдейта — дубль по маркеру, без второго ответа", () => {
    const world = createWorld(code);
    world.app.doPost(telegramEvent(7));

    world.app.doPost(telegramEvent(7));

    expect(world.llm.chats()).toHaveLength(1);
    expect(world.telegram.calls.filter((call) => call.method === "sendMessage")).toHaveLength(1);
  });

  it("неверный ключ — 401 обработчика: ни Telegram, ни нейросети", () => {
    const world = createWorld(code);

    expect(world.app.doPost(telegramEvent(1, "alien"))).toBeUndefined();

    expect(world.telegram.calls).toEqual([]);
    expect(world.llm.calls).toEqual([]);
  });
});

describe("админ-маршрут", () => {
  const admin = (action: string, key: unknown = SECRET): GasEvent =>
    event("route=admin", JSON.stringify({ key, action }));

  it("health — нейросеть, база и Telegram под одним секретом", () => {
    const world = createWorld(code);

    const body = parse(world.app.doPost(admin("health")));

    expect(body.ok).toBe(true);
    expect(body.llm).toMatchObject({ ok: true });
    expect(body.redis).toMatchObject({ ok: true });
    expect(body.telegram).toMatchObject({ ok: true, webhook: { pending_update_count: 0 } });
  });

  it("webhook-set — адрес приложения с ключом в URL; в логе ключ закрыт", () => {
    const world = createWorld(code);

    const body = parse(world.app.doPost(admin("webhook-set")));

    expect(body.ok).toBe(true);
    expect(world.telegram.calls[0]?.payload).toMatchObject({
      url: `${EXEC}?route=telegram&key=${encodeURIComponent(SECRET)}`,
      secret_token: SECRET,
      allowed_updates: ["message", "callback_query", "my_chat_member"],
    });
    expect(
      world.consoleLines.some(
        (line) => line.includes("вебхук установлен") && line.includes("key=***"),
      ),
    ).toBe(true);
    expect(world.consoleLines.join("\n")).not.toContain(`key=${SECRET}`);
  });

  it("webhook-get — диагностика вебхука", () => {
    const world = createWorld(code);

    const body = parse(world.app.doPost(admin("webhook-get")));

    expect(body).toMatchObject({ ok: true, webhook: { pending_update_count: 0 } });
    expect(world.telegram.calls.map((call) => call.method)).toEqual(["getWebhookInfo"]);
  });

  it("неверный секрет — 404: маршрут себя не подтверждает", () => {
    const world = createWorld(code);

    expect(parse(world.app.doPost(admin("health", "alien")))).toEqual({
      ok: false,
      error: "Not Found",
    });
    expect(world.telegram.calls).toEqual([]);
  });
});

describe("триггеры", () => {
  it("уборка удаляет протухшие ключи бота и только их", () => {
    const world = createWorld(code);
    const past = Date.now() - 1_000;
    world.rtdb.plant("rate:web:hour", { value: 3, expiresAt: past });
    world.rtdb.plant("tg:seen:999", { value: "1", expiresAt: past });
    world.rtdb.plant("chat:tg:777", { value: "[]", expiresAt: past });
    world.rtdb.plant("rate:tg:5", { value: 1, expiresAt: Date.now() + 60_000 });
    world.rtdb.plant("other:key", { value: "1", expiresAt: past });

    world.app.cleanup();

    expect(world.rtdb.keys()).toEqual(["other:key", "rate:tg:5"]);
    expect(world.consoleLines).toContainEqual(
      expect.stringContaining("уборка: удалено протухших ключей — 3"),
    );
  });

  it("installTriggers — ставит суточный триггер один раз", () => {
    const world = createWorld(code);

    expect(world.app.installTriggers()).toBe("created");
    expect(world.app.installTriggers()).toBe("already");
  });
});
