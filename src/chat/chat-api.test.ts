// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { askChat, fetchChatBootstrap } from "./chat-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: unknown, status = 200): ReturnType<typeof vi.fn> {
  const fn = vi.fn(async () => Response.json(response, { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("fetchChatBootstrap — GET /api/faq", () => {
  it("возвращает валидированные чипсы и help", async () => {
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
});

describe("askChat — POST /api/faq {text, history}", () => {
  it("шлёт текущий вопрос и предыдущие реплики, без sessionId", async () => {
    const fetch = stubFetch({ ok: true, text: "Ответ", mode: "llm" });
    const history = [
      { role: "user" as const, content: "первый" },
      { role: "assistant" as const, content: "Ответ 1" },
    ];

    await expect(askChat("второй", history)).resolves.toEqual({ text: "Ответ", mode: "llm" });
    expect(fetch).toHaveBeenCalledWith("/api/faq", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "второй", history }),
    });
    expect(fetch.mock.calls[0]?.[1]?.body).not.toContain("sessionId");
  });

  it("suggestions валидируются и режутся до 3", async () => {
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

  it("не-2xx и пустой text → Error", async () => {
    stubFetch({ ok: false, error: "err" }, 429);
    await expect(askChat("вопрос", [])).rejects.toThrow("API ответил 429");

    stubFetch({ ok: true, text: "" });
    await expect(askChat("вопрос", [])).rejects.toThrow("Пустой ответ API");
  });
});
