// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

// Адрес бота читается из import.meta.env при загрузке модуля, поэтому каждый
// сценарий загружает модуль заново с нужным VITE_BOT_ENDPOINT.

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadChatApi(endpoint = ""): Promise<typeof import("./chat-api")> {
  vi.resetModules();
  vi.stubEnv("VITE_BOT_ENDPOINT", endpoint);
  return import("./chat-api");
}

function stubFetch(response: unknown, status = 200): ReturnType<typeof vi.fn> {
  const fn = vi.fn(async () => Response.json(response, { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const EXEC = "https://script.google.com/macros/s/deploy/exec";

describe("адрес бота (VITE_BOT_ENDPOINT)", () => {
  it("без переменной — same-origin /api/faq: dev и e2e работают как раньше", async () => {
    const { CHAT_ENDPOINT } = await loadChatApi();
    expect(CHAT_ENDPOINT).toBe("/api/faq");

    const { CHAT_ENDPOINT: blank } = await loadChatApi("   ");
    expect(blank).toBe("/api/faq");
  });

  it("адрес веб-приложения Apps Script — кросс-origin режим", async () => {
    const { CHAT_ENDPOINT } = await loadChatApi(` ${EXEC} `);

    expect(CHAT_ENDPOINT).toBe(EXEC);
  });

  it("опечатка (не путь и не https) — умолчание и предупреждение в консоли", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { CHAT_ENDPOINT } = await loadChatApi("http://example.com/api/faq");

    expect(CHAT_ENDPOINT).toBe("/api/faq");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("fetchChatBootstrap — GET адреса бота", () => {
  it("возвращает валидированные чипсы и help", async () => {
    const { fetchChatBootstrap } = await loadChatApi();
    const fetch = stubFetch({
      ok: true,
      chips: [{ title: "Услуги" }, { title: 42 }, null, { title: "Контакты" }],
      help: "Текст помощи",
    });

    await expect(fetchChatBootstrap()).resolves.toEqual({
      chips: [{ title: "Услуги" }, { title: "Контакты" }],
      help: "Текст помощи",
    });
    expect(fetch).toHaveBeenCalledWith("/api/faq");
  });

  it("ошибка сети / не-2xx / битые данные → пустой бутстрап, не бросает", async () => {
    const { fetchChatBootstrap } = await loadChatApi();
    stubFetch({ ok: false }, 500);
    await expect(fetchChatBootstrap()).resolves.toEqual({ chips: [], help: "" });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    await expect(fetchChatBootstrap()).resolves.toEqual({ chips: [], help: "" });
  });

  it("кросс-origin: запрос уходит на адрес Apps Script", async () => {
    const { fetchChatBootstrap } = await loadChatApi(EXEC);
    const fetch = stubFetch({ ok: true, chips: [{ title: "Услуги" }], help: "Помощь" });

    await expect(fetchChatBootstrap()).resolves.toEqual({
      chips: [{ title: "Услуги" }],
      help: "Помощь",
    });
    expect(fetch).toHaveBeenCalledWith(EXEC);
  });
});

describe("askChat — POST адреса бота {text, history}", () => {
  it("шлёт текущий вопрос и предыдущие реплики как text/plain, без sessionId", async () => {
    const { askChat } = await loadChatApi();
    const fetch = stubFetch({ ok: true, text: "Ответ", mode: "llm" });
    const history = [
      { role: "user" as const, content: "первый" },
      { role: "assistant" as const, content: "Ответ 1" },
    ];

    await expect(askChat("второй", history)).resolves.toEqual({ text: "Ответ", mode: "llm" });
    expect(fetch).toHaveBeenCalledWith("/api/faq", {
      method: "POST",
      // Простой запрос: тип text/plain не вызывает предзапрос OPTIONS кросс-origin,
      // а тело сервер читает независимо от типа.
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ text: "второй", history }),
    });
    expect(fetch.mock.calls[0]?.[1]?.body).not.toContain("sessionId");
  });

  it("кросс-origin: тот же POST уходит на адрес Apps Script", async () => {
    const { askChat } = await loadChatApi(EXEC);
    const fetch = stubFetch({ ok: true, text: "Ответ", mode: "llm" });

    await expect(askChat("вопрос", [])).resolves.toEqual({ text: "Ответ", mode: "llm" });
    expect(fetch).toHaveBeenCalledWith(
      EXEC,
      expect.objectContaining({ method: "POST", headers: { "Content-Type": "text/plain" } }),
    );
  });

  it("suggestions валидируются и режутся до 3", async () => {
    const { askChat } = await loadChatApi();
    stubFetch({
      ok: true,
      text: "Не нашёл",
      mode: "dumb",
      suggestions: [{ title: "A" }, { title: "B" }, { title: "C" }, { title: "D" }, { title: 7 }],
    });

    await expect(askChat("вопрос", [])).resolves.toEqual({
      text: "Не нашёл",
      mode: "dumb",
      suggestions: [{ title: "A" }, { title: "B" }, { title: "C" }],
    });
  });

  it("отказ сервера с кодом 200 (Apps Script код не передаёт) → Error с текстом сервера", async () => {
    const { askChat } = await loadChatApi(EXEC);
    stubFetch({ ok: false, error: "Слишком много запросов — попробуй позже" });

    await expect(askChat("вопрос", [])).rejects.toThrow("Слишком много запросов — попробуй позже");
  });

  it("не-2xx → Error с кодом и текстом сервера; без тела — только код", async () => {
    const { askChat } = await loadChatApi();
    stubFetch({ ok: false, error: "err" }, 429);
    await expect(askChat("вопрос", [])).rejects.toThrow("API ответил 429: err");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>Bad Gateway</html>", { status: 502 })),
    );
    await expect(askChat("вопрос", [])).rejects.toThrow("API ответил 502");
  });

  it("пустой text и не-JSON с кодом 200 → Error", async () => {
    const { askChat } = await loadChatApi();
    stubFetch({ ok: true, text: "" });
    await expect(askChat("вопрос", [])).rejects.toThrow("Пустой ответ API");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("не json")),
    );
    await expect(askChat("вопрос", [])).rejects.toThrow("Пустой ответ API");
  });
});
