// Историю веб-справки держит клиент в sessionStorage (faq-history.ts); сервер
// ничего не сохраняет. Клиент шлёт только текущий вопрос и предыдущие реплики
// в теле POST /api/faq — ни sessionId, ни localStorage в проекте нет.

import type { FaqMessage } from "./faq-history";

/**
 * Чип-подсказка окна справки — тема из справки сайта.
 */
export interface ChatChip {
  /** Текст чипа; при клике отправляется как готовый вопрос. */
  title: string;
}

/**
 * Бутстрап окна справки из GET /api/faq: чипсы-темы и текст помощи (кнопка «?»).
 * Запрашивается только после первого клика по приглашению.
 */
export interface ChatBootstrap {
  chips: ChatChip[];
  help: string;
}

/**
 * Результат POST /api/faq: text и mode всегда; suggestions прилагает сервер
 * только к dumb-fallback (подсказки следующего вопроса).
 */
export interface AskChatResult {
  text: string;
  mode: "llm" | "dumb";
  suggestions?: ChatChip[];
}

// Валидатор чипа: ответ сервера — недоверенные данные, форма {title: string}
// проверяется до использования (рендер и так через textContent).
function isChatChip(chip: unknown): chip is ChatChip {
  return typeof chip === "object" && chip !== null && typeof (chip as ChatChip).title === "string";
}

// Чипсы и подсказки dumb-fallback рендерятся одним рядом — лимит один и тот же,
// зеркалит DUMB_SUGGESTIONS_LIMIT на сервере (bot/brain/brain.ts).
const MAX_SUGGESTIONS = 3;

/**
 * Загрузить бутстрап окна справки с GET /api/faq: чипсы-подсказки и текст помощи.
 * @returns {Promise<ChatBootstrap>} Валидированные чипы и строка help; ошибка
 *   сети, не-2xx или битый ответ → { chips: [], help: "" } — не бросает.
 */
export async function fetchChatBootstrap(): Promise<ChatBootstrap> {
  try {
    const response = await fetch("/api/faq");
    if (!response.ok) return { chips: [], help: "" };
    const data = (await response.json()) as { chips?: unknown; help?: unknown };
    return {
      chips: Array.isArray(data.chips) ? data.chips.filter(isChatChip) : [],
      // help — статический текст сервера; пустой/нестроковый → "" : окно справки
      // подставит свой запасной текст (HELP_TEXT_WEBCHAT_FALLBACK).
      help: typeof data.help === "string" ? data.help : "",
    };
  } catch {
    return { chips: [], help: "" };
  }
}

/**
 * Отправить вопрос в справку: POST /api/faq {text, history}.
 * @param {string} text - Текст текущего вопроса (клиент ограничен 2000 символами —
 *   maxlength поля окна справки).
 * @param {readonly FaqMessage[]} history - Предыдущие реплики из sessionStorage.
 * @returns {Promise<AskChatResult>} Текст ответа, режим ('dumb' — офлайн-справка
 *   без нейросети) и suggestions для dumb-fallback: валидированные чипы, максимум
 *   3; поля нет, если сервер подсказок не вернул.
 * @throws {Error} Не-2xx ответ API или пустой text в ответе.
 */
export async function askChat(
  text: string,
  history: readonly FaqMessage[],
): Promise<AskChatResult> {
  const response = await fetch("/api/faq", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, history }),
  });
  if (!response.ok) throw new Error(`API ответил ${response.status}`);

  const data = (await response.json()) as {
    text?: unknown;
    mode?: unknown;
    suggestions?: unknown;
  };
  if (typeof data.text !== "string" || !data.text) throw new Error("Пустой ответ API");
  // Поле отсутствует / не массив → подсказок нет: пустой массив из сервера
  // тоже не рисуем, чтобы окно не показывало пустой ряд.
  const suggestions = Array.isArray(data.suggestions)
    ? data.suggestions.filter(isChatChip).slice(0, MAX_SUGGESTIONS)
    : undefined;
  return {
    text: data.text,
    mode: data.mode === "dumb" ? "dumb" : "llm",
    ...(suggestions && suggestions.length > 0 ? { suggestions } : {}),
  };
}
