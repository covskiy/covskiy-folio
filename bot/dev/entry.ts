/**
 * Сборка бота для локального dev-адаптера (tasks/07, шаг 3.6): та же фабрика
 * createBot, что у Apps Script, с инъекциями этой платформы:
 * - хранилище — порт в памяти (bot/dev/memory-port.ts): ручные тесты не тратят
 *   запросы Upstash и не зависят от сети; задан UPSTASH_REDIS_REST_URL или
 *   KV_REST_API_URL — реальный Redis REST, как на Vercel (дефолт store);
 * - лимитер бакетный по IP (x-real-ip через vite-прокси не теряется),
 *   индикатор «печатает…» — цикл на таймерах, адрес вебхука для webhook-set —
 *   origin запроса (дефолты обработчиков и лимитера);
 * - env — process.env: адаптер подкладывает .env.local до загрузки модулей.
 *
 * Вход компиляции dev-function.mjs: tsc тянет отсюда bot/, результат грузит
 * нативный Node-лоадер — как функция Vercel, ловит забытые .js-расширения.
 * В сборку Apps Script не попадает (её вход — gas/entry.ts).
 */
import process from "node:process";
import { createBot } from "../assembly.js";
import { createKnowledge } from "../brain/knowledge.js";
import { config } from "../config.js";
import { createTypingLoop } from "../http/telegram-webhook.js";
import { createLlm } from "../llm/index.js";
import { log } from "../log.js";
import { createRateLimiter } from "../rate-limit.js";
import { createStore } from "../store.js";
import { createTelegramApi } from "../telegram-api.js";
import { createMemoryPort } from "./memory-port.js";
import { createRouter } from "./router.js";

// Адрес Upstash в env — реальная база; иначе — память процесса (история
// живёт до рестарта адаптера).
const realRedis = Boolean(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);

const store = createStore({
  port: realRedis ? undefined : createMemoryPort(),
  config,
});
const tg = createTelegramApi();

const bot = createBot({
  store,
  llm: createLlm(),
  tg,
  limit: createRateLimiter({ incr: store.incrCounter, config, log }),
  typing: createTypingLoop(tg),
  knowledge: createKnowledge(),
  config,
  log,
});

export default { fetch: createRouter(bot) };
