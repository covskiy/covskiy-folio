// Историю веб-справки держит клиент в sessionStorage (faq-history.ts); сервер
// ничего не сохраняет. Клиент шлёт только текущий вопрос и предыдущие реплики
// в теле POST — ни sessionId, ни localStorage в проекте нет.
//
// Адрес бота — VITE_BOT_ENDPOINT (время сборки): по умолчанию путь same-origin
// /api/faq (dev-прокси и e2e работают без переменной), для Firebase Hosting —
// https-адрес веб-приложения Apps Script, тогда запросы уходят кросс-origin.
// Тело всегда уходит как text/plain: с типом application/json кросс-origin POST
// потребовал бы предзапрос OPTIONS, а Apps Script принимает только простые
// запросы; сервер читает тело независимо от типа.

import type { FaqMessage } from "./faq-history";

/** Адрес бота same-origin — умолчание: dev-прокси и e2e работают без переменной. */
const DEFAULT_ENDPOINT = "/api/faq";

// Допустимы путь от корня (same-origin) и https-адрес (веб-приложение Apps
// Script). Иное значение — опечатка: с предупреждением в консоли работаем по
// умолчанию, окно справки не должно молча ходить неизвестно куда.
function resolveEndpoint(raw: string | undefined): string {
  const value = raw?.trim();
  if (!value) return DEFAULT_ENDPOINT;
  if (value.startsWith("/") || value.startsWith("https://")) return value;
  console.warn(
    `[chat-api] VITE_BOT_ENDPOINT не путь и не https-адрес — работаю с ${DEFAULT_ENDPOINT}`,
  );
  return DEFAULT_ENDPOINT;
}

/** Адрес бота веб-справки: GET — бутстрап, POST — вопрос. */
export const CHAT_ENDPOINT = resolveEndpoint(import.meta.env.VITE_BOT_ENDPOINT);

/**
 * Чип-подсказка окна справки — тема из справки сайта.
 */
export interface ChatChip {
  /** Текст чипа; при клике отправляется как готовый вопрос. */
  title: string;
}

/**
 * Бутстрап окна справки из GET адреса бота: чипсы-темы и текст помощи (кнопка «?»).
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

// Тело ответа до валидации: ответ сервера — недоверенные данные.
interface ApiAnswer {
  ok?: unknown;
  error?: unknown;
  text?: unknown;
  mode?: unknown;
  suggestions?: unknown;
}

// Причина отказа для диагностики: текст сервера («Слишком много запросов…»)
// информативнее кода; платформенный ответ без тела остаётся как был.
function apiError(response: Response, data: ApiAnswer | null): Error {
  const detail = typeof data?.error === "string" ? data.error : "";
  if (!detail) return new Error(`API ответил ${response.status}`);
  return new Error(response.ok ? detail : `API ответил ${response.status}: ${detail}`);
}

/**
 * Загрузить бутстрап окна справки с GET адреса бота: чипсы-подсказки и текст помощи.
 * @returns {Promise<ChatBootstrap>} Валидированные чипы и строка help; ошибка
 *   сети, не-2xx или битый ответ → { chips: [], help: "" } — не бросает.
 */
export async function fetchChatBootstrap(): Promise<ChatBootstrap> {
  try {
    const response = await fetch(CHAT_ENDPOINT);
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
 * Отправить вопрос в справку: POST адреса бота {text, history}.
 * @param {string} text - Текст текущего вопроса (клиент ограничен 2000 символами —
 *   maxlength поля окна справки).
 * @param {readonly FaqMessage[]} history - Предыдущие реплики из sessionStorage.
 * @returns {Promise<AskChatResult>} Текст ответа, режим ('dumb' — офлайн-справка
 *   без нейросети) и suggestions для dumb-fallback: валидированные чипы, максимум
 *   3; поля нет, если сервер подсказок не вернул.
 * @throws {Error} Не-2xx ответ API, отказ сервера (ok:false в теле — на Apps
 *   Script код ответа всегда 200, редирект на текст ответа) или пустой text.
 */
export async function askChat(
  text: string,
  history: readonly FaqMessage[],
): Promise<AskChatResult> {
  const response = await fetch(CHAT_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ text, history }),
  });
  // Тело читаем до проверки кода: отказ может приехать и с 200 (см. выше).
  // Не-JSON (страница ошибки прокси) → null, дальше решает код ответа.
  const data = (await response.json().catch(() => null)) as ApiAnswer | null;
  if (!response.ok || data?.ok === false) throw apiError(response, data);
  if (data === null || typeof data.text !== "string" || !data.text) {
    throw new Error("Пустой ответ API");
  }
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
