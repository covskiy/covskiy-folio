/**
 * Шим fetch поверх UrlFetchApp — единственное место, где код встречается с
 * сетевым API Apps Script. Транспортам bot/ (LLM, Telegram, Realtime Database)
 * нужен привычный fetch(input, init) → Response; UrlFetchApp делает то же
 * синхронно и под другими именами:
 * - init.method → params.method (GET по умолчанию);
 * - init.body (строка) → params.payload, Content-Type — из init.headers;
 * - init.timeoutMs → params.timeoutSeconds: таймаут из AbortSignal шим прочесть
 *   не может, поэтому транспорты передают его рядом с signal
 *   (bot/fetch-timeout.ts); без него — 60 с, чтобы один запрос не съедал
 *   шестиминутное исполнение;
 * - muteHttpExceptions: не-2xx приходит ответом, а не броском — как у fetch.
 *
 * Сеть недоступна (DNS, таймаут) — UrlFetchApp бросает, и шим не глотит:
 * нативный fetch в том же случае отклоняется, transports ждут именно этого.
 */

import { HeadersShim, ResponseShim, type HeadersInitLike } from "./shims.js";

/** Ответ UrlFetchApp — подмножество, нужное шиму. */
export interface UrlFetchResponse {
  getResponseCode(): number;
  /** Имена — как прислал сервер; повторные заголовки приходят массивом.
   *  Тип — object, как у API: форму проверяет HeadersShim. */
  getAllHeaders(): object;
  getContentText(): string;
}

/** Параметры, которые шим выставляет на UrlFetchApp.fetch. */
export interface UrlFetchParams {
  method: string;
  headers?: Record<string, string>;
  payload?: string;
  muteHttpExceptions: true;
  timeoutSeconds: number;
}

/** UrlFetchApp — подмножество, нужное шиму; в тестах подменяется фейком. */
export interface UrlFetchAppLike {
  fetch(url: string, params: UrlFetchParams): UrlFetchResponse;
}

/** init запроса с полем таймаута рядом с signal (bot/fetch-timeout.ts). */
export type FetchInit = RequestInit & { timeoutMs?: number };

/** Адрес запроса: строка или объект с href/url (URL, Request). */
export type FetchInput = string | { href: string } | { url: string };

/** Сигнатура шима: тот же Response, init с таймаутом рядом с signal. */
export type FetchShim = (input: FetchInput, init?: FetchInit) => Promise<ResponseShim>;

// Запасной таймаут, когда поле timeoutMs не передано: меньше лимита исполнения
// (6 мин) на порядок, больше любого ожидаемого ответа нейросети.
const DEFAULT_TIMEOUT_SECONDS = 60;
const MAX_TIMEOUT_SECONDS = 36_000;

// Секунды из миллисекунд: вверх до целой — не короче запрошенного.
function toSeconds(timeoutMs: number | undefined): number {
  if (timeoutMs === undefined) return DEFAULT_TIMEOUT_SECONDS;
  return Math.min(MAX_TIMEOUT_SECONDS, Math.max(1, Math.ceil(timeoutMs / 1000)));
}

// Заголовки в плоский рекорд строк — форма, которую принимает UrlFetchApp.
function toRecord(init: HeadersInit | undefined): Record<string, string> {
  const flat: Record<string, string> = {};
  new HeadersShim(init as HeadersInitLike).forEach((value, name) => {
    flat[name] = value;
  });
  return flat;
}

/**
 * Фабрика шима: fetch-функция над переданным UrlFetchApp.
 * @param {UrlFetchAppLike} app - UrlFetchApp рантайма или фейк.
 * @returns {FetchShim} Функция с сигнатурой fetch: тот же Response, те же
 *   ошибки (бросок при недоступной сети).
 */
export function createFetch(app: UrlFetchAppLike): FetchShim {
  const fetchShim: FetchShim = (input, init) => {
    const url = typeof input === "string" ? input : "href" in input ? input.href : input.url;
    const body = init?.body == null ? undefined : String(init.body);
    const headers = toRecord(init?.headers);
    const response = app.fetch(url, {
      method: (init?.method ?? "GET").toUpperCase(),
      ...(body === undefined ? {} : { payload: body }),
      ...(Object.keys(headers).length === 0 ? {} : { headers }),
      muteHttpExceptions: true,
      timeoutSeconds: toSeconds(init?.timeoutMs),
    });
    return Promise.resolve(
      new ResponseShim(response.getContentText(), {
        status: response.getResponseCode(),
        headers: response.getAllHeaders() as Record<string, string | string[]>,
      }),
    );
  };
  return fetchShim;
}

/**
 * Поставить шим на глобал, если fetch там ещё нет.
 * @param {object} target - globalThis в рантайме, объект контекста vm в тестах.
 * @param {UrlFetchAppLike} app - UrlFetchApp этого же рантайма.
 */
export function installFetch(target: object, app: UrlFetchAppLike): void {
  const globals = target as Record<string, unknown>;
  if ("fetch" in globals) return;
  Object.defineProperty(globals, "fetch", {
    value: createFetch(app) as unknown as typeof fetch,
    writable: true,
    configurable: true,
  });
}
