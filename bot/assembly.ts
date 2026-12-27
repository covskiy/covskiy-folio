/**
 * Сборка бота платформой — единственное место, где обработчики знакомятся
 * друг с другом. Платформа приносит готовые инстансы (порт хранилища, LLM и
 * Telegram-транспорт, лимитер, стратегию «печатает…», справку, конфиг, логгер),
 * здесь из них собираются «мозг» и три обработчика с общими зависимостями.
 *
 * Кто собирает: Apps Script (gas/entry.ts) и локальный dev (bot/dev/).
 * Дефолтные сборки модулей (process.env, глобальный fetch, Upstash) остаются
 * для Vercel (api/bot.ts) до Этапа 4 (tasks/07): обработчики одни, меняется
 * только то, что им инжектируют, — следующая смена хостинга — новая сборка.
 */
import { createBrain } from "./brain/brain.js";
import type { KnowledgeStore } from "./brain/knowledge.js";
import { systemPrompt } from "./brain/prompt.js";
import type { AppConfig } from "./config.js";
import { createTelegramAdminHandler } from "./http/telegram-admin.js";
import { createTelegramWebhookHandler, type TypingStrategy } from "./http/telegram-webhook.js";
import { createWebChatHandler } from "./http/webchat.js";
import type { Llm } from "./llm/index.js";
import type { Logger } from "./log.js";
import type { Limiter } from "./rate-limit.js";
import type { Store } from "./store.js";
import type { TelegramApi } from "./telegram-api.js";

/** HTTP-обработчик — сигнатура всех трёх маршрутов. */
export type BotHandler = (request: Request) => Promise<Response>;

/**
 * Зависимости сборки — всё, что платформа решает за бота.
 */
export interface BotDeps {
  /** Хранилище: история, дедупликация и health (порт уже выбран платформой;
   *  счётчик лимитера приходит внутри limit). */
  store: Pick<
    Store,
    "getHistory" | "appendHistory" | "clearHistory" | "isSeen" | "markSeen" | "ping"
  >;
  /** Транспорт LLM (fetch и конфиг — платформенные). */
  llm: Llm;
  /** Транспорт Bot API. */
  tg: TelegramApi;
  /** Лимитер: бакеты или общий счётчик — решает платформа. */
  limit: Limiter;
  /** Стратегия индикатора «печатает…»: цикл на таймерах или один вызов. */
  typing: TypingStrategy;
  /** Источник справки: с диска или из сборки. */
  knowledge: KnowledgeStore;
  /** Сборщик промта; по умолчанию systemPrompt (читает md с диска) — сборка
   *  Apps Script передаёт свой, из бандла. */
  prompt?: typeof systemPrompt;
  /** Конфиг платформы: process.env или Script Properties. */
  config: AppConfig;
  /** Логгер. */
  log: Logger;
  /** Адрес вебхука для админ-действия «установить»: платформа знает URL,
   *  по которому она принимает апдейты; по умолчанию — origin запроса. */
  webhookUrl?: (secret: string) => string;
}

/**
 * Собранный бот — три обработчика над общими зависимостями.
 */
export interface Bot {
  /** Веб-справка: GET — бутстрап, POST — ответ на вопрос. */
  webchat: BotHandler;
  /** Вебхук Telegram. */
  telegramWebhook: BotHandler;
  /** Админ-маршрут: health, промт, диагностика и установка вебхука. */
  telegramAdmin: BotHandler;
}

/**
 * Фабрика бота: «мозг» собирается здесь же — один на оба канала (та же
 * нейросеть, тот же промт, та же справка).
 * @param {BotDeps} deps - Инстансы платформы.
 * @returns {Bot} Обработчики webchat / telegramWebhook / telegramAdmin.
 */
export function createBot(deps: BotDeps): Bot {
  const brain = createBrain({
    llm: deps.llm,
    log: deps.log,
    knowledge: deps.knowledge,
    prompt: deps.prompt ?? systemPrompt,
    config: deps.config,
  });

  return {
    webchat: createWebChatHandler({
      brain,
      limit: deps.limit,
      knowledge: deps.knowledge,
    }),
    telegramWebhook: createTelegramWebhookHandler({
      store: deps.store,
      brain,
      tg: deps.tg,
      log: deps.log,
      limit: deps.limit,
      knowledge: deps.knowledge,
      config: deps.config,
      typing: deps.typing,
    }),
    telegramAdmin: createTelegramAdminHandler({
      config: deps.config,
      llm: deps.llm,
      tg: deps.tg,
      store: deps.store,
      log: deps.log,
      knowledge: deps.knowledge,
      webhookUrl: deps.webhookUrl,
    }),
  };
}
