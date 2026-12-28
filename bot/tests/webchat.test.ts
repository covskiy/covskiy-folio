import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebChatHandler } from "../http/webchat";
import { HELP_TEXT_WEBCHAT } from "../brain/help";
import type { KnowledgeItem } from "../brain/knowledge";
import type { LimitVerdict } from "../rate-limit";
import type { ChatMessage } from "../store";

const URL = "http://localhost/api/faq";

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

interface HarnessOptions {
  /** Ответ fakeBrain. */
  llmText?: string;
  /** Режим ответа fakeBrain (по умолчанию llm). */
  mode?: "llm" | "dumb";
  /** Подсказки dumb-fallback от fakeBrain; не заданы — поля в ответе нет. */
  suggestions?: Array<{ id: string; title: string }>;
  /** Порог фейкового лимитера на один бакет (по умолчанию — без лимита). */
  rateLimitMax?: number;
  /** Решение лимитера про нейросеть (по умолчанию true); false — как часовой
   *  порог общего счётчика: brain получает { llm: false }. */
  llmAllowed?: boolean;
  /** Записи справки для GET-чипсов (по умолчанию — фикстура из 5 записей). */
  entries?: KnowledgeItem[];
  /** Справка недоступна (load() → null). */
  noKnowledge?: boolean;
}

interface Harness {
  handle: (request: Request) => Promise<Response>;
  brain: { answer: ReturnType<typeof vi.fn> };
  limit: ReturnType<typeof vi.fn>;
  knowledge: { load: ReturnType<typeof vi.fn> };
}

/**
 * Собирает обработчик на явных фейках: brain — управляемый ответ, limit —
 * счётчик на бакет, knowledge — фикстура справки. Сеть не подменяется — её нет
 * ни в одном пути обработчика; store в веб-канале не участвует вовсе.
 */
function makeHarness(options: HarnessOptions = {}): Harness {
  const brain = {
    answer: vi.fn(
      async (
        _question: string,
        _history: ChatMessage[] = [],
        _options?: { llm?: boolean },
      ): Promise<{
        text: string;
        mode: "llm" | "dumb";
        suggestions?: Array<{ id: string; title: string }>;
      }> => ({
        text: options.llmText ?? "Ответ",
        mode: options.mode ?? "llm",
        ...(options.suggestions ? { suggestions: options.suggestions } : {}),
      }),
    ),
  };

  const counters = new Map<string, number>();
  const limit = vi.fn(async (bucket: string): Promise<LimitVerdict> => {
    const next = (counters.get(bucket) ?? 0) + 1;
    counters.set(bucket, next);
    return {
      ok: next <= (options.rateLimitMax ?? Number.POSITIVE_INFINITY),
      llm: options.llmAllowed ?? true,
    };
  });

  // Дефолтная фикстура: первая запись без пометки chip — позиция в массиве
  // не управляет чипсами; четвёртая пометка проверяет лимит срезом.
  const DEFAULT_ENTRIES: KnowledgeItem[] = [
    { id: "intro", title: "Не чипс", text: "первая запись без пометки" },
    { id: "topic-1", title: "Тема 1", text: "текст 1", chip: true },
    { id: "topic-2", title: "Тема 2", text: "текст 2", chip: true },
    { id: "topic-3", title: "Тема 3", text: "текст 3", chip: true },
    { id: "topic-4", title: "Тема 4", text: "текст 4", chip: true },
  ];

  const knowledge = {
    load: vi.fn(() => (options.noKnowledge ? null : (options.entries ?? DEFAULT_ENTRIES))),
  };

  const handle = createWebChatHandler({ brain, limit, knowledge });
  return { handle, brain, limit, knowledge };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("handleWebChat: GET", () => {
  it("возвращает чипсы из помеченных chip записей и текст помощи: позиция в массиве не важна, лимит 3", async () => {
    const { handle } = makeHarness();
    const res = await handle(new Request(URL));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      service: "webchat",
      chips: [{ title: "Тема 1" }, { title: "Тема 2" }, { title: "Тема 3" }],
      // help — статическая константа brain/help.ts: кнопка «?» не зависит от справки
      help: HELP_TEXT_WEBCHAT,
    });
  });

  it("справка недоступна → 200: чипсы пустые, а help остаётся (не 500)", async () => {
    const { handle } = makeHarness({ noKnowledge: true });

    const res = await handle(new Request(URL));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      service: "webchat",
      chips: [],
      help: HELP_TEXT_WEBCHAT,
    });
  });
});

describe("handleWebChat: POST", () => {
  it("чужой HTTP-метод → 405", async () => {
    const { handle } = makeHarness();
    const res = await handle(new Request(URL, { method: "PUT" }));
    expect(res.status).toBe(405);
  });

  it("битый JSON → 400", async () => {
    const { handle } = makeHarness();
    const res = await handle(post("{oops"));
    expect(res.status).toBe(400);
  });

  it("пустой или слишком длинный text → 400", async () => {
    const { handle } = makeHarness();
    for (const bad of ["", "   \n", "x".repeat(2001), 42]) {
      const res = await handle(post({ text: bad }));
      expect(res.status).toBe(400);
    }
  });

  it("валидный вопрос без истории → brain получает пустую историю", async () => {
    const { handle, brain } = makeHarness({ llmText: "Ответ ассистента" });
    const res = await handle(post({ text: "  вопрос  " }));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      text: "Ответ ассистента",
      mode: "llm",
    });
    expect(brain.answer).toHaveBeenCalledWith("вопрос", [], { llm: true });
  });

  it("история из запроса уходит в brain; сервер её не сохраняет", async () => {
    const { handle, brain } = makeHarness({ llmText: "Ответ" });
    const history: ChatMessage[] = [
      { role: "user", content: "первый вопрос" },
      { role: "assistant", content: "Ответ" },
    ];
    await handle(post({ text: "второй вопрос", history }));
    expect(brain.answer).toHaveBeenCalledWith("второй вопрос", history, { llm: true });
  });

  it("лимитер сказал «без нейросети» → brain получает { llm: false }, отказом не отвечает", async () => {
    // Деградация вместо отказа (tasks/07, §7): часовой порог общего счётчика.
    const { handle, brain, limit } = makeHarness({ llmAllowed: false, mode: "dumb" });

    const res = await handle(post({ text: "вопрос" }));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ ok: true, mode: "dumb" });
    expect(limit).toHaveBeenCalledWith("web:unknown");
    expect(brain.answer).toHaveBeenCalledWith("вопрос", [], { llm: false });
  });

  it("history валидируется: только role/content, кап 20 сообщений и 4000 символов", async () => {
    const { handle, brain } = makeHarness();
    const valid: ChatMessage = { role: "assistant", content: "ок" };
    const dirty = [
      { role: "user", content: "вопрос", extra: "отбросить" },
      { role: "system", content: "не роль" },
      { role: "assistant", content: 42 },
      { role: "assistant", content: "x".repeat(4001) },
      valid,
    ];
    await handle(
      post({ text: "вопрос", history: [...Array.from({ length: 25 }, () => valid), ...dirty] }),
    );
    const passed = brain.answer.mock.calls[0]?.[1] as ChatMessage[];
    expect(passed).toHaveLength(20);
    expect(
      passed.every(
        (m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
      ),
    ).toBe(true);
    expect(passed).not.toContainEqual({ role: "user", content: "вопрос", extra: "отбросить" });
  });

  it("битая history (не массив) → пустая история, запрос не падает", async () => {
    const { handle, brain } = makeHarness();
    for (const bad of [42, "строка", {}, null]) {
      const res = await handle(post({ text: "вопрос", history: bad }));
      expect(res.status).toBe(200);
    }
    expect(brain.answer).toHaveBeenCalledTimes(4);
    expect(brain.answer).toHaveBeenLastCalledWith("вопрос", [], { llm: true });
  });

  it("dumb-fallback с подсказками → suggestions только {title} (без id)", async () => {
    const { handle } = makeHarness({
      mode: "dumb",
      llmText: "Не нашёл точного ответа в справке. 🤔",
      suggestions: [
        { id: "contacts", title: "Контакты" },
        { id: "services", title: "Услуги" },
        { id: "pricing", title: "Стоимость" },
      ],
    });

    const res = await handle(post({ text: "ракета на марс" }));

    expect(res.status).toBe(200);
    // toEqual: id клиенту не нужен и в JSON не попадает
    await expect(res.json()).resolves.toEqual({
      ok: true,
      text: "Не нашёл точного ответа в справке. 🤔",
      mode: "dumb",
      suggestions: [{ title: "Контакты" }, { title: "Услуги" }, { title: "Стоимость" }],
    });
  });

  it("fallback без подсказок → поля suggestions в JSON нет", async () => {
    const { handle } = makeHarness({ mode: "dumb", llmText: "Не нашёл…" });

    const res = await handle(post({ text: "ракета на марс" }));

    const data = (await res.json()) as Record<string, unknown>;
    expect(data).toEqual({ ok: true, text: "Не нашёл…", mode: "dumb" });
    expect("suggestions" in data).toBe(false);
  });

  it("LLM-ответ и уверенный dumb-ответ → suggestions нет", async () => {
    const { handle } = makeHarness({ llmText: "Ответ ассистента" });
    const llmRes = await handle(post({ text: "вопрос" }));
    const llmData = (await llmRes.json()) as Record<string, unknown>;
    expect("suggestions" in llmData).toBe(false);

    // Уверенный dumb-ответ: brain нашёл запись, но подсказки при нём не прилагает
    const { handle: dumbHandle } = makeHarness({ mode: "dumb", llmText: "Стоимость\n\n…" });
    const dumbRes = await dumbHandle(post({ text: "вопрос" }));
    const dumbData = (await dumbRes.json()) as Record<string, unknown>;
    expect("suggestions" in dumbData).toBe(false);
  });

  it("text ровно 2000 символов (граница лимита) проходит", async () => {
    const { handle } = makeHarness();
    const res = await handle(post({ text: "x".repeat(2_000) }));
    expect(res.status).toBe(200);
  });
});

describe("handleWebChat: стены против злоупотреблений (Origin, rate-limit)", () => {
  it("чужой Origin → 403, без походов в brain и лимитер", async () => {
    const { handle, brain, limit } = makeHarness();
    const res = await handle(post({ text: "вопрос" }, { Origin: "https://evil.example" }));
    expect(res.status).toBe(403);
    expect(limit).not.toHaveBeenCalled();
    expect(brain.answer).not.toHaveBeenCalled();
  });

  it("свой Origin (совпал с origin запроса) → 200", async () => {
    const { handle } = makeHarness();
    const res = await handle(post({ text: "вопрос" }, { Origin: "http://localhost" }));
    expect(res.status).toBe(200);
  });

  it("без Origin (curl, скрипт) пропускается — скриптовый шторм ловит rate-limit", async () => {
    const { handle } = makeHarness();
    const res = await handle(post({ text: "вопрос" }));
    expect(res.status).toBe(200);
  });

  it("превышен лимит (fakeLimit → false) → 429, brain вызван только на первый вопрос", async () => {
    const { handle, brain } = makeHarness({ rateLimitMax: 1 });
    const first = await handle(post({ text: "первый" }));
    expect(first.status).toBe(200);
    const second = await handle(post({ text: "второй" }));
    expect(second.status).toBe(429);
    expect(brain.answer).toHaveBeenCalledTimes(1);
  });

  it("бакет лимита — web:{ip}: запросы с разных IP не делят одно окно", async () => {
    const { handle, limit } = makeHarness({ rateLimitMax: 1 });
    const first = await handle(post({ text: "первый" }, { "x-real-ip": "203.0.113.1" }));
    const second = await handle(post({ text: "второй" }, { "x-real-ip": "203.0.113.2" }));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(limit.mock.calls).toEqual([["web:203.0.113.1"], ["web:203.0.113.2"]]);
  });
});
