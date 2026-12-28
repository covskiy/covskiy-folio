// Транспорт — за портом StoragePort: Upstash REST (redis-rest.ts; Vercel и
// локальный dev до Этапа 4) или Realtime Database (rtdb.ts; Apps Script). Здесь
// остаётся только домен — история, дедупликация, лимитер, ключи: порт не знает
// про диалоги, домен — про протокол. Следующий хостинг — новый порт, а store.ts
// без правок (tasks/07, §6).
import { createRedisRestPort } from "./redis-rest.js";
// Тип инстанса логгера — структурная подмена в тестах без контрактов-файлов.
import type { Logger } from "./log.js";
// config — слайс history (TTL) и источник env для дефолтного транспорта.
import { config } from "./config.js";
import type { AppConfig } from "./config.js";

/**
 * Хранилище истории диалогов Telegram поверх порта StoragePort (веб-справка
 * держит историю на клиенте и на сервер её не пишет): доменные операции над
 * ключами (TTL, капы, парсинг) без протокола транспорта.
 * Фабрика createStore — шов для тестов (фейковый порт вместо сети); дефолтный
 * инстанс с поимённым переэкспортом — точка прямых импортов доменных операций.
 */

/**
 * Сообщение диалога — единый формат истории для вебчата и Telegram.
 */
export interface ChatMessage {
  /** Автор сообщения; LLM-протокол различает только эти две роли. */
  role: "user" | "assistant";
  /** Текст сообщения. */
  content: string;
}

// Решение владельца: история живёт 24 часа (env HISTORY_TTL_SECONDS, слайс
// history в config.ts), TTL обновляется при каждой записи, так что
// «скользящее окно» активности чата.

/**
 * Порт хранилища состояния — контракт домена к транспорту. Ключи — плоские
 * строки домена (`chat:tg:{id}`, `tg:seen:{id}`, `rate:{bucket}`), срок —
 * секундами; как хранить TTL и как сделать инкремент атомарным, решает транспорт.
 *
 * Fail-open — часть контракта и обязанность транспорта: любая проблема (нет
 * настроек, сеть, не-2xx, битый ответ) даёт null / false / no-op и warn в лог,
 * но не бросок. Домен интерпретирует null как «пусто» — бот обязан отвечать и
 * без хранилища.
 */
export interface StoragePort {
  /** Значение ключа; null — ключа нет, он протух или транспорт отказал. */
  get(key: string): Promise<string | null>;
  /** Записать строку со сроком жизни; отказ транспорта — no-op. */
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  /** Записать, только если ключа нет: true — записано; false — ключ занят или
   *  транспорт отказал. */
  setNx(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  /** Удалить ключ; отказ транспорта — no-op. */
  del(key: string): Promise<void>;
  /** Атомарный счётчик со сроком жизни окна: значение после инкремента; null —
   *  транспорт отказал. */
  incr(key: string, ttlSeconds: number): Promise<number | null>;
  /** Доступность хранилища для health: ok/latencyMs при успехе, ok:false +
   *  reason при отказе (в том числе «не настроен»). Не бросает. */
  ping(): Promise<StoragePing>;
}

/**
 * Результат health-check хранилища для админ-маршрута (?section=health).
 */
export interface StoragePing {
  /** true — хранилище ответило. */
  ok: boolean;
  /** Задержка запроса health, мс. */
  latencyMs?: number;
  /** Причина отказа: «не настроен» (нет env/свойств) либо «нет ответа» (детали в warn-логах). */
  reason?: string;
}

/**
 * Зависимости хранилища — точки инъекции для тестов и сборок платформ; в
 * рантайме Vercel createStore() без аргументов.
 */
export interface StoreDeps {
  /** Транспорт; по умолчанию порт над Upstash REST (createRedisRestPort) —
   *  сборка Vercel и dev, пока Upstash не снят (tasks/07, Этап 4). Apps Script
   *  приходит со своим портом (rtdb.ts), локальный dev — с in-memory. */
  port?: StoragePort;
  /** Логгер деградаций дефолтного транспорта; по умолчанию createLogger() внутри redis-rest. */
  log?: Logger;
  /** Готовый конфиг; по умолчанию дефолтный config из config.ts (process.env):
   *  слайс history (TTL) и env дефолтного транспорта. */
  config?: AppConfig;
}

// ── История диалога: одна JSON-строка на ключ ───────────────────────
// Массив целиком в одном значении: запись одним set вместо нескольких;
// гонки concurrent-запросов одного чата для визитки не критичны
// (last-write-wins).

// Капы на запись: ответ LLM без max_tokens мог быть простынёй, и она легла бы
// в хранилище и в промт каждого следующего запроса (HISTORY_WINDOW режет число
// сообщений, но не их размер) — так атаки сжигали квоту ускоряясь. Число
// сообщений с запасом перекрывает HISTORY_WINDOW (10) из brain.ts.
const HISTORY_MAX_MESSAGES = 20;
const HISTORY_MAX_CONTENT_LENGTH = 4_000;

/**
 * Фабрика хранилища: доменные функции живут в замыкании над портом (как
 * answer в createBrain). Fail-open: ни одна функция не бросает — гарантия
 * fail-open лежит в транспорте (порт возвращает null / false вместо throw),
 * домен лишь интерпретирует null как «пусто».
 * @param {StoreDeps} deps - Инъекции port/log/config; без аргументов — дефолтный
 *   Upstash-порт и config.
 * @returns Доменные операции над хранилищем (история, дедупликация, лимитер, ping, ключи).
 */
export function createStore(deps: StoreDeps = {}) {
  // Единый источник TTL истории и env дефолтного транспорта: инжектированный
  // config в тестах виден и домену, и порту одинаково.
  const cfg = deps.config ?? config;
  // Дефолт — сборка Vercel/dev; тесты и Apps Script приходят со своим портом.
  const port = deps.port ?? createRedisRestPort({ config: deps.config, log: deps.log });

  /**
   * Атомарный счётчик для rate-limit'а: инкремент с TTL окна. TTL ставится
   * только при первом попадании в окно и не «скользит» за каждым запросом
   * (иначе постоянный трафик никогда не выходил бы из окна). Fail-open:
   * проблема хранилища → null (лимит пропускает).
   * @param {string} key - Ключ счётчика (prefix `rate:` даёт вызывающий модуль).
   * @param {number} ttlSeconds - Длина окна в секундах.
   * @returns {Promise<number|null>} Значение счётчика после инкремента; null при недоступности.
   */
  async function incrCounter(key: string, ttlSeconds: number): Promise<number | null> {
    return port.incr(key, ttlSeconds);
  }

  // ── Примитивы над ключами ───────────────────────────────────────

  /**
   * Значение ключа.
   * @param {string} key - Ключ хранилища.
   * @returns {Promise<string|null>} Значение или null: ключа нет / протух / store недоступен (fail-open, не бросает).
   */
  async function getValue(key: string): Promise<string | null> {
    return port.get(key);
  }

  /**
   * Записать значение с TTL — TTL отсчитывается заново при каждой записи.
   * @param {string} key - Ключ хранилища.
   * @param {string} value - Строковое значение (для истории — JSON-строка).
   * @param {number} ttlSeconds - Время жизни ключа в секундах.
   * @returns {Promise<void>} Ничего; при недоступности хранилища — no-op (fail-open, не бросает).
   */
  async function setValue(key: string, value: string, ttlSeconds: number): Promise<void> {
    await port.set(key, value, ttlSeconds);
  }

  // Дедупликация Telegram-апдейтов: Telegram — at-least-once, при не-2xx или
  // потерянном ответе он повторяет ТОТ ЖЕ JSON с тем же update_id. Повтор
  // неотличим от нового вопроса: второй вызов LLM, вторая пара в истории.
  /**
   * Видели ли уже этот апдейт (чтение маркера дедупликации).
   * Fail-open: любая проблема хранилища → false («не видели») — дедупликация
   * улучшение, а не условие работы: бот обязан отвечать и без хранилища.
   * @param {string} key - Ключ маркера (см. tgSeenKey).
   * @returns {Promise<boolean>} true, если маркер стоит (непустая строка — «1»).
   */
  async function isSeen(key: string): Promise<boolean> {
    const marker = await port.get(key);
    return marker !== null && marker.length > 0;
  }

  /**
   * Поставить маркер «апдейт обработан» — только если его ещё нет (setNx):
   * при гипотетической гонке (Telegram один апдейт параллельно не шлёт, но
   * страховка дешёвая) не затирает существующий маркер.
   * @param {string} key - Ключ маркера (см. tgSeenKey).
   * @param {number} ttlSeconds - Время жизни маркера в секундах.
   * @returns {Promise<void>} Ничего; при недоступности хранилища — no-op (fail-open, не бросает).
   */
  async function markSeen(key: string, ttlSeconds: number): Promise<void> {
    await port.setNx(key, "1", ttlSeconds);
  }

  /**
   * Удалить ключ.
   * @param {string} key - Ключ хранилища.
   * @returns {Promise<void>} Ничего; при недоступности хранилища — no-op (fail-open, не бросает).
   */
  async function delKey(key: string): Promise<void> {
    await port.del(key);
  }

  // ── Health-check для админ-маршрута ─────────────────────────────

  // В отличие от рабочих операций (fail-open, null и warn), здесь отсутствие
  // настроек — честный диагностируемый результат «не настроен», а не сбой;
  // различает их транспорт.
  /**
   * Проверка доступности хранилища.
   * Не бросает: отсутствие настроек — не сбой, а честный результат ok:false.
   * @returns {Promise<StoragePing>} ok/latencyMs при успехе, ok:false + reason при отказе.
   */
  async function ping(): Promise<StoragePing> {
    return port.ping();
  }

  // Ключи формируются из данных клиента, поэтому битое значение в хранилище —
  // не повод ронять запрос: отдаём пустую историю.
  function parseHistory(raw: string | null): ChatMessage[] {
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is ChatMessage =>
          typeof item === "object" &&
          item !== null &&
          ((item as ChatMessage).role === "user" || (item as ChatMessage).role === "assistant") &&
          typeof (item as ChatMessage).content === "string",
      );
    } catch {
      return [];
    }
  }

  /**
   * История диалога по ключу. Битое значение (не JSON, чужие элементы) молча
   * превращается в пустую историю: ключи формируются из данных клиента, и битое
   * значение в хранилище — не повод ронять запрос.
   * @param {string} key - Ключ хранилища (см. tgKey).
   * @returns {Promise<ChatMessage[]>} Валидные сообщения в порядке добавления; [] при пусто/ошибке (fail-open).
   */
  async function getHistory(key: string): Promise<ChatMessage[]> {
    return parseHistory(await getValue(key));
  }

  /**
   * Дописать сообщения в конец истории: достать → дополнить → записать одним set
   * с обновлением TTL (env HISTORY_TTL_SECONDS, дефолт 24 ч). Пустой список —
   * no-op без обращения к хранилищу.
   * Запись ограничена капами: последние 20 сообщений, каждая реплика не длиннее
   * 4000 символов — раздутая история не забивает базу и контекст промта.
   * @param {string} key - Ключ хранилища.
   * @param {ChatMessage[]} messages - Сообщения для добавления в конец.
   * @returns {Promise<void>} Ничего; при недоступности хранилища — no-op (fail-open, не бросает).
   */
  async function appendHistory(key: string, messages: ChatMessage[]): Promise<void> {
    if (messages.length === 0) return;
    // Достать → дополнить → обрезать по капам → записать одним set с обновлением TTL.
    const history = await getHistory(key);
    const capped = [...history, ...messages]
      .map(({ role, content }) => ({ role, content: content.slice(0, HISTORY_MAX_CONTENT_LENGTH) }))
      .slice(-HISTORY_MAX_MESSAGES);
    await setValue(key, JSON.stringify(capped), cfg.history.ttlSeconds);
  }

  /**
   * Очистить историю диалога (удалить ключ).
   * @param {string} key - Ключ хранилища.
   * @returns {Promise<void>} Ничего; при недоступности хранилища — no-op (fail-open, не бросает).
   */
  async function clearHistory(key: string): Promise<void> {
    await delKey(key);
  }

  // ── Помощники ключей ────────────────────────────────────────────

  /**
   * Ключ истории Telegram-диалога.
   * @param {number|string} chatId - Идентификатор чата Telegram.
   * @returns {string} Ключ вида `chat:tg:{chatId}`.
   */
  function tgKey(chatId: number | string): string {
    return `chat:tg:${chatId}`;
  }

  /**
   * Ключ маркера дедупликации Telegram-апдейта (см. isSeen/markSeen).
   * @param {number|string} updateId - Идентификатор апдейта Telegram.
   * @returns {string} Ключ вида `tg:seen:{updateId}`.
   */
  function tgSeenKey(updateId: number | string): string {
    return `tg:seen:${updateId}`;
  }

  return {
    incrCounter,
    getValue,
    setValue,
    isSeen,
    markSeen,
    delKey,
    ping,
    getHistory,
    appendHistory,
    clearHistory,
    tgKey,
    tgSeenKey,
  };
}

/** Тип инстанса хранилища — структурная подмена в тестах. */
export type Store = ReturnType<typeof createStore>;

// Дефолтный инстанс с поимённым переэкспортом: потребители (telegram-*,
// rate-limit) импортируют доменные операции напрямую из store.js.
const defaultStore = createStore();
export const incrCounter = defaultStore.incrCounter;
export const getValue = defaultStore.getValue;
export const setValue = defaultStore.setValue;
export const isSeen = defaultStore.isSeen;
export const markSeen = defaultStore.markSeen;
export const delKey = defaultStore.delKey;
export const ping = defaultStore.ping;
export const getHistory = defaultStore.getHistory;
export const appendHistory = defaultStore.appendHistory;
export const clearHistory = defaultStore.clearHistory;
export const tgKey = defaultStore.tgKey;
export const tgSeenKey = defaultStore.tgSeenKey;
