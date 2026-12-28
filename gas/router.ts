/**
 * Маршрутизация веб-приложения Apps Script по `?route=` (tasks/07, §4): одно
 * приложение, один адрес `/exec`. Здесь только решение «какой обработчик и с
 * каким запросом» — без обработчиков и без рантайма, поэтому проверяется
 * юнит-тестами; сам вызов — в entry.ts.
 *
 * Секреты приходят там, где их принимает платформа: заголовков запроса в
 * doPost нет, поэтому Telegram шлёт ключ в URL, админ — в теле. Адаптер
 * переносит ключ в заголовок синтетического Request: сверка с
 * TELEGRAM_WEBHOOK_SECRET остаётся в обработчиках, в одном месте.
 *
 * | Запрос                                   | Маршрут  | Запрос обработчику                       |
 * | ---------------------------------------- | -------- | ---------------------------------------- |
 * | GET `/exec`                              | web      | GET — бутстрап                           |
 * | POST `/exec` (text/plain, {text,history})| web      | POST — вопрос                            |
 * | POST `/exec?route=telegram&key=<ключ>`   | telegram | POST апдейт, ключ → заголовок секрета    |
 * | POST `/exec?route=admin`, `{key,action}` | admin    | GET/POST по действию, ключ → заголовок   |
 * | прочее                                   | —        | 404 JSON                                 |
 */

import { URLSearchParamsShim } from "./shims.js";

/** Заголовок секрета — тот, что сверяют обработчики bot/http. */
export const SECRET_HEADER = "x-telegram-bot-api-secret-token";

/** Маршруты веб-приложения. */
export type Route = "web" | "telegram" | "admin";

/**
 * Событие веб-приложения — поля, которые реально приходят в doGet/doPost
 * (структурно совместимо с GoogleAppsScript.Events.DoGet / DoPost).
 */
export interface GasEvent {
  queryString?: string;
  parameter?: Record<string, string>;
  parameters?: Record<string, string[]>;
  postData?: { contents?: string; type?: string };
  contentLength?: number;
}

/** Синтетический запрос к обработчику: адрес, метод, заголовки, тело. */
export interface PlannedRequest {
  route: Route;
  /** Абсолютный адрес: обработчики читают из него origin и query. */
  url: string;
  method: "GET" | "POST";
  headers: Record<string, string>;
  body?: string;
}

/** Решение роутера: вызвать обработчик или ответить отказом. */
export type Plan =
  | { kind: "handle"; request: PlannedRequest }
  | { kind: "reject"; status: number; error: string };

/** Действие админ-маршрута → метод и section прежнего /api/telegram-setup. */
const ADMIN_ACTIONS = new Map<string, { method: "GET" | "POST"; section?: string }>([
  ["health", { method: "GET", section: "health" }],
  ["prompt", { method: "GET", section: "prompt" }],
  ["webhook-get", { method: "GET" }],
  ["webhook-set", { method: "POST" }],
]);

const reject = (status: number, error: string): Plan => ({ kind: "reject", status, error });

// Параметр из разобранного Apps Script объекта; если его нет — из queryString.
function param(event: GasEvent, name: string): string | undefined {
  const direct = event.parameter?.[name];
  if (direct !== undefined) return direct;
  return new URLSearchParamsShim(event.queryString ?? "").get(name) ?? undefined;
}

function webAppRoute(event: GasEvent): Route | undefined {
  const route = param(event, "route") ?? "web";
  return route === "" || route === "web" ? "web" : undefined;
}

/**
 * GET: только бутстрап веб-справки. Любой другой маршрут на GET — 404:
 * Telegram и админ работают через POST.
 * @param {GasEvent} event - Событие doGet.
 * @param {string} webAppUrl - Адрес веб-приложения (`/exec`).
 * @returns {Plan} Запрос к webchat или отказ 404.
 */
export function planGet(event: GasEvent, webAppUrl: string): Plan {
  const route = webAppRoute(event);
  if (!route) return reject(404, "Not Found");
  return {
    kind: "handle",
    request: { route: "web", url: webAppUrl, method: "GET", headers: {} },
  };
}

/**
 * POST: маршрут по `?route=`. Тело веб-справки и Telegram — как пришло
 * (`postData.contents`); админу нужен JSON `{key, action}`.
 * @param {GasEvent} event - Событие doPost.
 * @param {string} webAppUrl - Адрес веб-приложения (`/exec`).
 * @returns {Plan} Запрос к обработчику или отказ 400/404.
 */
export function planPost(event: GasEvent, webAppUrl: string): Plan {
  const route = param(event, "route") ?? "web";
  const body = event.postData?.contents ?? "";

  if (route === "" || route === "web") {
    return {
      kind: "handle",
      request: { route: "web", url: webAppUrl, method: "POST", headers: {}, body },
    };
  }

  if (route === "telegram") {
    // Ключ из URL — в заголовок секрета; отсутствие ключа обработчик ответит 401.
    const key = param(event, "key") ?? "";
    return {
      kind: "handle",
      request: {
        route: "telegram",
        url: `${webAppUrl}?route=telegram`,
        method: "POST",
        headers: key ? { [SECRET_HEADER]: key } : {},
        body,
      },
    };
  }

  if (route === "admin") {
    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch {
      return reject(400, "Invalid JSON");
    }
    const { key, action } = (payload ?? {}) as { key?: unknown; action?: unknown };
    const target = typeof action === "string" ? ADMIN_ACTIONS.get(action) : undefined;
    if (!target) return reject(400, `Неизвестное действие: ${String(action)}`);
    const query = target.section ? `?section=${target.section}` : "";
    return {
      kind: "handle",
      request: {
        route: "admin",
        url: `${webAppUrl}${query}`,
        method: target.method,
        headers: typeof key === "string" && key ? { [SECRET_HEADER]: key } : {},
        body: target.method === "POST" ? "{}" : undefined,
      },
    };
  }

  return reject(404, "Not Found");
}
