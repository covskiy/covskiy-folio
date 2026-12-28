// Rate-limit «мозга» против выжигания квот (Ollama free / Upstash free / Vercel
// Hobby / Apps Script): каждый вопрос — расход LLM-токенов и команд хранилища,
// без лимита цикл curl сжигает недельную квоту за часы. Фиксированное окно в
// хранилище: дёшево (один инкремент на бакет) и без состояния в рантайме.
// Парсинг и дефолты порогов (RATE_LIMIT_MAX / RATE_LIMIT_WINDOW_SECONDS,
// WEB_LLM_LIMIT_PER_HOUR / WEB_LIMIT_PER_DAY) живут в config.ts — здесь
// готовые типизированные слайсы config.rateLimit и config.webLimit.
//
// Фабрика createRateLimiter — шов между платформами: счётчик и пороги
// приходят инъекцией, обработчики знают только сигнатуру (bucket → решение).

import { config, type AppConfig } from "./config.js";
import { log, type Logger } from "./log.js";
import { incrCounter } from "./store.js";

/**
 * Решение лимитера по одному запросу.
 */
export interface LimitVerdict {
  /** false — запрос за жёстким порогом: обработчик отвечает отказом
   *  (429 вебчату, «слишком много вопросов» боту). */
  ok: boolean;
  /** false — нейросеть для этого вопроса не зовётся, ответ по справке
   *  (деградация вместо отказа: часовой порог общего счётчика). */
  llm: boolean;
}

/**
 * Лимитер: отметить запрос в бакете и сказать, пропускать ли его.
 * Бакет `web:{ip}` для вебчата, `tg:{chatId}` для Telegram (префикс `rate:`
 * добавляет лимитер).
 */
export type Limiter = (bucket: string) => Promise<LimitVerdict>;

/**
 * Зависимости лимитера — точки инъекции для тестов и сборок платформ.
 */
export interface RateLimiterDeps {
  /** Атомарный счётчик с TTL (store.incrCounter); null — хранилище недоступно. */
  incr: (key: string, ttlSeconds: number) => Promise<number | null>;
  /** Готовый конфиг; по умолчанию дефолтный config из config.ts (process.env). */
  config?: AppConfig;
  /** Логгер; по умолчанию общий log из bot/log.ts. */
  log?: Logger;
  /** true — веб-справка считает вопросы общим счётчиком без идентификаторов
   *  (Apps Script не видит ни IP, ни Origin): часовой порог отключает
   *  нейросеть, суточный — отказ. По умолчанию false: бакет `web:{ip}` с общим
   *  порогом rateLimit (Vercel, dev). */
  webGlobalCounter?: boolean;
}

// Окна общего счётчика: час и сутки. Константы, не env: пороги названы
// «часовой» и «суточный» (tasks/07, §7), настраивать длину окон незачем.
const WEB_HOUR_SECONDS = 3_600;
const WEB_DAY_SECONDS = 86_400;
const WEB_HOUR_KEY = `rate:web:hour`;
const WEB_DAY_KEY = `rate:web:day`;

/**
 * Фабрика лимитера. Fail-open по хранилищу (та же философия, что у истории):
 * счётчик недоступен — пропускаем и нейросеть не отключаем, бот обязан
 * отвечать и без лимитера.
 *
 * Два режима для веб-справки, остальное одинаково:
 * - бакетный (по умолчанию): `rate:{bucket}` с порогом rateLimit, как раньше;
 * - общий счётчик (`webGlobalCounter`): каждый вопрос инкрементирует часовой и
 *   суточный счётчики; часовой выше порога — `llm: false` (справка отвечает
 *   без нейросети), суточный выше порога — `ok: false` (отказ). Бакеты
 *   Telegram и в этом режиме остаются пороговыми на чат.
 * @param {RateLimiterDeps} deps - Инъекции incr/config/log и режим веб-справки.
 * @returns {Limiter} Функция (bucket) → решение {ok, llm}.
 */
export function createRateLimiter(deps: RateLimiterDeps): Limiter {
  const { incr } = deps;

  // Ключи троттлинга константные, а не бакеты: уникальный IP/чат в ключе
  // разрастал бы Map троттлинга логгера навсегда (тёплый инстанс живёт долго,
  // бакетов неограниченно, а веб-бакет выводится из заголовков IP — атакующий
  // дёшево генерирует уникальные ключи). Цена: троттлинг общий на все бакеты
  // в течение интервала; источник шторма и так виден в тексте сообщения.
  return async function hit(bucket: string): Promise<LimitVerdict> {
    // Один доступ к слайсам на вызов: env перечитывается на каждый слайс, а
    // пороги внутри одного вызова должны быть из одного «снимка».
    const cfg = deps.config ?? config;
    const logger = deps.log ?? log;

    if (deps.webGlobalCounter && bucket.startsWith("web:")) {
      // Последовательно, не Promise.all: в Apps Script шим fetch синхронный, а
      // порядок «час, затем сутки» делает поведение одинаковым в обоих мирах.
      const hour = await incr(WEB_HOUR_KEY, WEB_HOUR_SECONDS);
      const day = await incr(WEB_DAY_KEY, WEB_DAY_SECONDS);
      const llm = hour === null || hour <= cfg.webLimit.llmPerHour;
      const ok = day === null || day <= cfg.webLimit.perDay;
      if (!ok) {
        logger.warnThrottled("rate-limit", "web-day", "суточный порог веб-справки исчерпан");
      } else if (!llm) {
        logger.warnThrottled(
          "rate-limit",
          "web-hour",
          "часовой порог нейросети исчерпан — отвечаю по справке",
        );
      }
      return { ok, llm };
    }

    const { max, windowSeconds } = cfg.rateLimit;
    const counter = await incr(`rate:${bucket}`, windowSeconds);
    const ok = counter === null || counter <= max;
    if (!ok) {
      logger.warnThrottled("rate-limit", "exceeded", `лимит исчерпан: ${bucket}`);
    }
    return { ok, llm: true };
  };
}

/** Дефолтный инстанс: счётчик из store, бакетный режим (Vercel, dev). */
export const hitRateLimit: Limiter = createRateLimiter({ incr: incrCounter });
