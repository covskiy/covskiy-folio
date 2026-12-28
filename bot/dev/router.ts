/**
 * Роутер локального dev-адаптера: пути прежней единственной функции Vercel →
 * обработчики собранного бота (tasks/07, шаг 3.6). Контракт тот же, что у
 * api/bot.ts, — сайт в dev ведёт себя как на проде: неизвестный путь — 404
 * JSON {ok:false}, непредвиденный бросок обработчика — 500 JSON, причина — в
 * логе. Чистая функция над Bot: тестам не нужны моки модулей.
 */

import type { Bot } from "../assembly.js";
import { log, type Logger } from "../log.js";

/** Путь → обработчик бота. */
const ROUTES = new Map<string, keyof Bot>([
  ["/api/faq", "webchat"],
  ["/api/telegram", "telegramWebhook"],
  ["/api/telegram-setup", "telegramAdmin"],
]);

/** Fetch-обработчик: тот же контракт, что у функции Vercel. */
export type Router = (request: Request) => Promise<Response>;

/**
 * Фабрика роутера.
 * @param {Bot} bot - Собранный бот (createBot).
 * @param {Logger} [logger=log] - Логгер ошибок роутера.
 * @returns {Router} (request) → Response обработчика, 404 или 500 JSON.
 */
export function createRouter(bot: Bot, logger: Logger = log): Router {
  return async function handleRequest(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    const route = ROUTES.get(pathname);
    try {
      // await обязателен: return промиса без await уходит мимо catch — реджекция
      // не попадёт в этот try, и вместо контрактного 500 будет платформенная
      // ошибка без тела.
      if (!route) return Response.json({ ok: false, error: "Not Found" }, { status: 404 });
      return await bot[route](request);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      logger.error("router", `${request.method} ${pathname}: ${reason}`);
      return Response.json({ ok: false, error: "Internal Error" }, { status: 500 });
    }
  };
}
