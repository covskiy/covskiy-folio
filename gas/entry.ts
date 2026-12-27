/**
 * Точка входа веб-приложения Apps Script (tasks/07, §4): doGet/doPost по
 * `?route=`, суточная уборка и установка триггера.
 *
 * Порядок импортов значим: первым — шимы и полифилы, чтобы модули bot/ при
 * загрузке уже видели глобалы (prompt.ts строит new URL(...) на уровне модуля).
 *
 * Сборка платформы — на уровне модуля, один раз на исполнение: конфиг из Script
 * Properties, хранилище — Realtime Database, нейросеть и Telegram — через шим
 * fetch, лимитер — общий счётчик веб-справки (заголовков запроса здесь нет),
 * индикатор «печатает…» — один вызов (таймеров нет).
 *
 * Обработчики async, а ответ должен быть готов синхронно: точки входа —
 * обычные функции, цепочка выполняется через runSync (gas/sync-promise.ts).
 * Ответ браузеру — TextOutput (302 на script.googleusercontent.com, затем 200 с
 * JSON — проба 2.4); маршрут telegram ничего не возвращает — Telegram получает
 * прямой 200 (проба 2.3). Код ответа обработчика платформа не передаёт:
 * браузер всегда видит 200, признак ошибки — поле ok в JSON.
 */
import "./shims.js";
import { RequestShim } from "./shims.js";
import { createBot, type BotHandler } from "../bot/assembly.js";
import { createTypingOnce } from "../bot/http/telegram-webhook.js";
import { createLlm } from "../bot/llm/index.js";
import { createLogger } from "../bot/log.js";
import { createRateLimiter } from "../bot/rate-limit.js";
import { createRtdbPort } from "../bot/rtdb.js";
import { createStore } from "../bot/store.js";
import { createTelegramApi } from "../bot/telegram-api.js";
import { bundledPrompt, createBundledKnowledge } from "./content.js";
import { configFromProperties, missingProperties } from "./env.js";
import { installFetch } from "./fetch.js";
import {
  planGet,
  planPost,
  type GasEvent,
  type PlannedRequest,
  type Plan,
  type Route,
} from "./router.js";
import { runSync } from "./sync-promise.js";

// ── Сборка платформы ──────────────────────────────────────────────
// fetch — шим над UrlFetchApp: транспорта bot/ берут его с globalThis.
installFetch(globalThis, UrlFetchApp);

const properties = PropertiesService.getScriptProperties().getProperties() as {
  [key: string]: string;
};
const config = configFromProperties(() => properties);
const log = createLogger({ config });

// Отсутствующее свойство деградирует так же, как на Vercel, но владелец должен
// видеть причину в логе, а не угадывать её по поведению.
const missing = missingProperties(properties);
if (missing.length > 0) {
  log.warnThrottled("gas", "no-props", `не заданы свойства скрипта: ${missing.join(", ")}`);
}

const knowledge = createBundledKnowledge(log);
const port = createRtdbPort({
  databaseUrl: () => properties.RTDB_URL,
  // Токен со скоупом firebase.database (appsscript.json); берётся заново на
  // каждый вызов — живёт около часа.
  authToken: () => ScriptApp.getOAuthToken(),
  log,
});
const store = createStore({ port, config });
const tg = createTelegramApi({ config });

/** Адрес веб-приложения (`/exec` деплоя); вне деплоя — заглушка для адресов. */
function webAppUrl(): string {
  return ScriptApp.getService().getUrl() ?? "https://script.google.com/macros/s/exec";
}

const bot = createBot({
  store,
  llm: createLlm({ config, log }),
  tg,
  // Ни Origin, ни IP в doPost нет: общий счётчик, деградация вместо отказа (§7).
  limit: createRateLimiter({ incr: store.incrCounter, config, log, webGlobalCounter: true }),
  typing: createTypingOnce(tg),
  knowledge,
  prompt: bundledPrompt,
  config,
  log,
  // Ключ вебхука — в адресе: заголовков запроса платформа не показывает.
  webhookUrl: (secret) => `${webAppUrl()}?route=telegram&key=${encodeURIComponent(secret)}`,
});

const handlers: Record<Route, BotHandler> = {
  web: bot.webchat,
  telegram: bot.telegramWebhook,
  admin: bot.telegramAdmin,
};

// ── Вызов обработчика и ответ ─────────────────────────────────────

/** Тело ответа обработчика: код платформа не передаёт, он нужен только для лога. */
interface Handled {
  status: number;
  body: string;
}

function dispatch(planned: PlannedRequest): Handled {
  const handler = handlers[planned.route];
  try {
    return runSync(async () => {
      const request = new RequestShim(planned.url, {
        method: planned.method,
        headers: planned.headers,
        body: planned.body,
      });
      const response = await handler(request as unknown as Request);
      return { status: response.status, body: await response.text() };
    });
  } catch (error) {
    // Последняя линия обороны, как в api/bot.ts: непредвиденный бросок — JSON
    // {ok:false}, а не страница ошибки платформы. Причина — в логе.
    const reason = error instanceof Error ? error.message : String(error);
    log.error("router", `${planned.route}: ${reason}`);
    return { status: 500, body: JSON.stringify({ ok: false, error: "Internal Error" }) };
  }
}

function respond(plan: Plan): GoogleAppsScript.Content.TextOutput {
  const handled: Handled =
    plan.kind === "reject"
      ? { status: plan.status, body: JSON.stringify({ ok: false, error: plan.error }) }
      : dispatch(plan.request);
  log.debug("router", `${plan.kind === "handle" ? plan.request.route : "—"} → ${handled.status}`);
  return ContentService.createTextOutput(handled.body).setMimeType(ContentService.MimeType.JSON);
}

// ── Точки входа ───────────────────────────────────────────────────

/**
 * GET — бутстрап веб-справки (чипсы и текст помощи); прочие маршруты — 404 JSON.
 * @param {GasEvent} event - Событие веб-приложения.
 * @returns {GoogleAppsScript.Content.TextOutput} JSON ответа.
 */
export function doGet(event: GasEvent): GoogleAppsScript.Content.TextOutput {
  return respond(planGet(event, webAppUrl()));
}

/**
 * POST — вопрос веб-справки (JSON), апдейт Telegram или действие админа.
 * @param {GasEvent} event - Событие веб-приложения.
 * @returns {GoogleAppsScript.Content.TextOutput|undefined} JSON для браузера;
 *   для Telegram — ничего: прямой 200 без тела.
 */
export function doPost(event: GasEvent): GoogleAppsScript.Content.TextOutput | undefined {
  const plan = planPost(event, webAppUrl());
  if (plan.kind === "handle" && plan.request.route === "telegram") {
    // Telegram ждёт только 2xx и не читает тело: обработчик уже ответил в чат.
    dispatch(plan.request);
    return undefined;
  }
  return respond(plan);
}

/** Что чистит суточный триггер: счётчики прошедших окон, маркеры старых апдейтов, брошенные чаты. */
const SWEEP_PREFIXES = ["rate:", "tg:seen:", "chat:tg:"];

/**
 * Суточная уборка хранилища (time-based триггер): удаляет протухшие ключи.
 * @returns {void}
 */
export function cleanup(): void {
  try {
    const removed = runSync(() => port.sweep(SWEEP_PREFIXES));
    log.info("gas", `уборка: удалено протухших ключей — ${removed}`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    log.error("gas", `уборка не выполнена: ${reason}`);
  }
}

/**
 * Поставить суточный триггер уборки, если его ещё нет. Запускается один раз
 * из редактора (или `clasp run`).
 * @returns {string} «created» или «already».
 */
export function installTriggers(): string {
  const exists = ScriptApp.getProjectTriggers().some(
    (trigger) => trigger.getHandlerFunction() === "cleanup",
  );
  if (exists) return "already";
  ScriptApp.newTrigger("cleanup").timeBased().everyDays(1).create();
  return "created";
}
