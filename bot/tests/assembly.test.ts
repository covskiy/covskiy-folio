import { describe, expect, it, vi } from "vitest";
import { createBot } from "../assembly";
import { createConfig } from "../config";
import type { KnowledgeItem } from "../brain/knowledge";
import type { Logger } from "../log";

// Сборка — чистая проводка: проверяется, что каждый обработчик получил именно
// те инстансы, что принесла платформа (фейки с записью вызовов), и что
// «мозг» один на оба канала. Поведение самих обработчиков — их тесты.

// Секрет — латиницей: значения заголовков HTTP должны быть ByteString.
const SECRET = "test-secret";
const WEBHOOK_URL = "https://gas.example/macros/s/deploy/exec";

function makeBot() {
  const config = createConfig({ TELEGRAM_WEBHOOK_SECRET: SECRET, TELEGRAM_BOT_TOKEN: "token" });
  const chat = vi.fn(async (): Promise<string> => {
    throw new Error("LLM недоступен");
  });
  const pingLlm = vi.fn(async () => ({ ok: false, providers: [], issues: [] }));
  const sent = { message_id: 1, chat: { id: 0 } };
  const tg = {
    sendMessage: vi.fn(async () => sent),
    sendChatAction: vi.fn(async () => true),
    answerCallbackQuery: vi.fn(async () => true),
    editMessageText: vi.fn(async () => sent),
    setWebhook: vi.fn(async () => true),
    getWebhookInfo: vi.fn(async () => ({ url: "https://old.example/webhook" })),
  };
  const limit = vi.fn(async () => ({ ok: true, llm: true }));
  const typing = vi.fn((chatId: number) => {
    const stop = vi.fn();
    typed.push({ chatId, stop });
    return stop;
  });
  const typed: Array<{ chatId: number; stop: ReturnType<typeof vi.fn> }> = [];
  const store = {
    getHistory: vi.fn(async (): Promise<[]> => []),
    appendHistory: vi.fn(async () => undefined),
    clearHistory: vi.fn(async () => undefined),
    isSeen: vi.fn(async () => false),
    markSeen: vi.fn(async () => undefined),
    ping: vi.fn(async () => ({ ok: true, latencyMs: 1 })),
  };
  const entries: KnowledgeItem[] = [
    { id: "topic", title: "Тема справки", text: "Текст справки", chip: true },
  ];
  const knowledge = { load: () => entries };
  const log: Logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    warnThrottled: vi.fn(),
  };
  const webhookUrl = vi.fn((secret: string) => `${WEBHOOK_URL}?route=telegram&key=${secret}`);
  const prompt = vi.fn(() => "system-промт из сборки");

  const bot = createBot({
    store,
    llm: { chat, ping: pingLlm },
    tg,
    limit,
    typing,
    knowledge,
    prompt,
    config,
    log,
    webhookUrl,
  });

  return { bot, chat, pingLlm, tg, limit, typing, typed, store, webhookUrl, prompt, log };
}

const adminRequest = (method: string, key = SECRET): Request =>
  new Request("https://gas.example/macros/s/deploy/exec?route=admin", {
    method,
    headers: { "x-telegram-bot-api-secret-token": key },
  });

describe("createBot: веб-справка", () => {
  it("GET — бутстрап из справки платформы", async () => {
    const { bot } = makeBot();

    const response = await bot.webchat(new Request("https://gas.example/macros/s/deploy/exec"));

    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      chips: [{ title: "Тема справки" }],
    });
  });

  it("POST — лимитер платформы до нейросети платформы; промт — из инъекции", async () => {
    const { bot, limit, chat, prompt } = makeBot();

    const response = await bot.webchat(
      new Request("https://gas.example/macros/s/deploy/exec", {
        method: "POST",
        body: JSON.stringify({ text: "вопрос" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(limit).toHaveBeenCalledWith("web:unknown");
    expect(limit.mock.invocationCallOrder[0]).toBeLessThan(chat.mock.invocationCallOrder[0]);
    expect(prompt).toHaveBeenCalledTimes(1);
  });
});

describe("createBot: Telegram", () => {
  const update = (text = "вопрос"): Request =>
    new Request(`${WEBHOOK_URL}?route=telegram`, {
      method: "POST",
      headers: { "x-telegram-bot-api-secret-token": SECRET },
      body: JSON.stringify({
        update_id: 7,
        message: { message_id: 5, chat: { id: 42 }, text },
      }),
    });

  it("секрет сверяется с config платформы: чужой → 401, ничего не вызывается", async () => {
    const { bot, tg, limit } = makeBot();

    const response = await bot.telegramWebhook(
      new Request(`${WEBHOOK_URL}?route=telegram`, {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": "alien" },
        body: JSON.stringify({ update_id: 7 }),
      }),
    );

    expect(response.status).toBe(401);
    expect(limit).not.toHaveBeenCalled();
    expect(tg.sendMessage).not.toHaveBeenCalled();
  });

  it("сообщение — store, лимитер и индикатор платформы; ответ до записи истории", async () => {
    const { bot, limit, typed, store, tg } = makeBot();

    const response = await bot.telegramWebhook(update());

    expect(response.status).toBe(200);
    // Дедупликация читает store до лимитера, маркер ставится после ответа.
    expect(store.isSeen).toHaveBeenCalledWith("tg:seen:7");
    expect(limit).toHaveBeenCalledWith("tg:42");
    expect(typed).toEqual([{ chatId: 42, stop: expect.any(Function) }]);
    expect(store.getHistory).toHaveBeenCalledWith("chat:tg:42");
    expect(tg.sendMessage.mock.calls[0].slice(0, 2)).toEqual([42, expect.any(String)]);
    expect(store.appendHistory).toHaveBeenCalledWith("chat:tg:42", [
      { role: "user", content: "вопрос" },
      { role: "assistant", content: expect.any(String) },
    ]);
    expect(store.markSeen).toHaveBeenCalledWith("tg:seen:7", 3600);
    expect(typed[0].stop).toHaveBeenCalledTimes(1);
    expect(tg.sendMessage.mock.invocationCallOrder[0]).toBeLessThan(
      store.appendHistory.mock.invocationCallOrder[0],
    );
  });
});

describe("createBot: админ-маршрут", () => {
  it("секрет — из config платформы: чужой ключ → 404", async () => {
    const { bot, tg } = makeBot();

    const response = await bot.telegramAdmin(adminRequest("GET", "alien"));

    expect(response.status).toBe(404);
    expect(tg.getWebhookInfo).not.toHaveBeenCalled();
  });

  it("webhook-set: адрес от платформы, Transport и LLM для health — инстансы платформы", async () => {
    const { bot, tg, webhookUrl, pingLlm } = makeBot();

    const set = await bot.telegramAdmin(adminRequest("POST"));
    const health = await bot.telegramAdmin(
      new Request("https://gas.example/macros/s/deploy/exec?route=admin&section=health", {
        headers: { "x-telegram-bot-api-secret-token": SECRET },
      }),
    );

    expect(set.status).toBe(200);
    expect(webhookUrl).toHaveBeenCalledWith(SECRET);
    expect(tg.setWebhook).toHaveBeenCalledWith(
      expect.objectContaining({ url: `${WEBHOOK_URL}?route=telegram&key=${SECRET}` }),
    );
    expect(health.status).toBe(200);
    expect(pingLlm).toHaveBeenCalledTimes(1);
  });
});
