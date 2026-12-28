// Тип инстанса логгера — структурная подмена в тестах без контрактов-файлов.
import { createLogger, type Logger } from "./log.js";
// Таймаут рядом с signal: нативный fetch читает сигнал, шим fetch в Apps
// Script — поле timeoutMs (tasks/07, §5).
import { withTimeout } from "./fetch-timeout.js";
// Порт — контракт домена (store.ts); импорт только типа: транспорт не зависит
// от домена в рантайме, ребро store → rtdb прокладывает сборка платформы.
import type { StoragePing, StoragePort } from "./store.js";

/**
 * Транспорт Realtime Database (Firebase, тариф Spark) — StoragePort поверх
 * REST API базы: `GET/PUT/DELETE {databaseUrl}/bot/{key}.json` под Bearer-токеном
 * со скоупом firebase.database (Apps Script: ScriptApp.getOAuthToken()).
 * Никакой доменной логики: ключи приходят готовыми, история и лимитер живут в
 * store.ts. Разделение то же, что у redis-rest: store.ts читается как «как
 * устроена история», а не «как устроена база».
 *
 * Чего нет в базе и как это закрыто здесь:
 * - TTL. Срок лежит в значении — конверт {value, expiresAt}; протухшее
 *   удаляется при первом чтении (get), в счётчике перезаписывается с новым
 *   окном (incr), остальное чистит суточный триггер (gas/).
 * - Атомарный INCR. Условная запись по ETag: чтение с X-Firebase-ETag → запись
 *   с if-match; при 412 (кто-то записал раньше) — повтор, до трёх попыток,
 *   дальше fail-open.
 * - SET NX. PUT с if-none-match: *: 200 — записано, 412 — ключ занят.
 * Формы запросов проверены пробой tasks/07, Этап 2.5. Уборка протухшего, к
 * которому никто не обратится, — sweep (его зовёт суточный триггер gas/).
 *
 * Fail-open, как у redis-rest: любая проблема даёт null / false / no-op и warn
 * через log, бот отвечает и без хранилища.
 *
 * Транспорт не читает env: адрес базы и токен приходят резолверами (deps) и
 * берутся заново на каждый вызов — Apps Script подкладывает Script Properties
 * и свежий ScriptApp.getOAuthToken(), тесты — свои значения.
 */

/** Зависимости транспорта — точки инъекции для тестов и сборки Apps Script. */
export interface RtdbPortDeps {
  /** Адрес базы (`https://<проект>-default-rtdb.<регион>.firebasedatabase.app`);
   *  без него порт не настроен (fail-open). Резолв на каждый вызов. */
  databaseUrl?: () => string | undefined;
  /** OAuth-токен для `Authorization: Bearer`; без него порт не настроен.
   *  Резолв на каждый вызов — токен живёт около часа. */
  authToken?: () => string | undefined;
  /** Подмена сети; по умолчанию глобальный fetch (в Apps Script — шим над UrlFetchApp). */
  fetchImpl?: typeof fetch;
  /** Логгер деградаций; по умолчанию createLogger() — один инстанс на фабрику. */
  log?: Logger;
  /** Таймаут одного запроса, мс; по умолчанию 5000. */
  timeoutMs?: number;
  /** Часы для срока конверта и latencyMs; по умолчанию Date.now. */
  now?: () => number;
}

// Деградация хранилища — это деградация store целиком (история, лимитер,
// дедупликация), поэтому модуль в логах остаётся «store»: таблицы диагностики
// в docs/bot/manual.md и runbook завязаны на этот префикс.
const LOG_MODULE = "store";

// Дефолт таймаута одного запроса — как у redis-rest.
const DEFAULT_TIMEOUT_MS = 5_000;

// Попытки записи счётчика: каждая — чтение с ETag и запись по нему. Три
// хватает при короткой гонке; дольше — шторм, и там честнее fail-open.
const INCR_ATTEMPTS = 3;

// Ключей за один проход уборки: два запроса на протухший ключ (~0,3 с) —
// 500 укладываются в лимит исполнения с запасом.
const SWEEP_LIMIT = 500;

// Пространство ключей бота в базе: `/bot/{key}.json`, ключи — прежние
// (`chat:tg:{id}`, `tg:seen:{id}`, `rate:{bucket}`), плоские (tasks/07, §6).
const ROOT = "bot";

/**
 * Конверт — значение плюс срок: у базы нет TTL, срок лежит в самом значении.
 */
interface Envelope {
  /** Строка домена (история, маркер) или число (счётчик лимитера). */
  value: string | number;
  /** Unix-время в мс, до которого значение живо. */
  expiresAt: number;
}

/**
 * Прочитанное значение вместе с его ETag — условие следующей записи.
 */
interface Tagged {
  /** ETag прочитанного; null только у пустого ключа. */
  etag: string | null;
  /** null — ключа нет (или значение не конверт). */
  envelope: Envelope | null;
}

// Тело ошибки базы диагностически ценно («Permission denied», «quota exceeded»)
// и секретов не содержит — в warn идёт сжатый сниппет, как в redis-rest.
function errorBody(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat ? ` — тело: ${flat.length > 200 ? `${flat.slice(0, 200)}…` : flat}` : "";
}

/** Порт RTDB: операции StoragePort плюс уборка — её зовёт суточный триггер gas/. */
export type RtdbPort = StoragePort & {
  /** Удалить протухшие ключи с указанными префиксами; число удалённых. */
  sweep(prefixes: readonly string[]): Promise<number>;
};

/**
 * Фабрика порта над Realtime Database: операции порта — в замыкании этого
 * инстанса; адрес, токен и fetch резолвятся на каждый вызов.
 * @param {RtdbPortDeps} deps - Инъекции databaseUrl/authToken/fetchImpl/log/timeoutMs/now.
 * @returns {RtdbPort} Порт: get/set/setNx/del/incr/ping/sweep; fail-open, не бросает.
 */
export function createRtdbPort(deps: RtdbPortDeps = {}): RtdbPort {
  const log = deps.log ?? createLogger();
  const now = deps.now ?? Date.now;

  // Резолв на вызов: адрес и токен берутся заново — Apps Script подкладывает
  // Script Properties и свежий ScriptApp.getOAuthToken() после создания фабрики.
  function target(): { url: string; token: string } | null {
    const url = deps.databaseUrl?.()?.replace(/\/+$/, "");
    const token = deps.authToken?.();
    return url && token ? { url, token } : null;
  }

  /**
   * Один запрос к REST. Ответ — сырой Response: коды разбирает вызывающий
   * (412 — штатный исход условной записи). null — нет настроек или сеть.
   * @param {string} method - GET / PUT / DELETE.
   * @param {string} path - Путь от корня базы (`bot/{key}.json`).
   * @param {string} [body] - Тело (JSON-строка); без него — чтение или удаление.
   * @param {Record<string,string>} [headers] - Условия записи и X-Firebase-ETag.
   * @returns {Promise<Response|null>} Ответ базы; null при отказе (fail-open, не бросает).
   */
  async function request(
    method: "GET" | "PUT" | "DELETE",
    path: string,
    body?: string,
    headers: Record<string, string> = {},
  ): Promise<Response | null> {
    const site = target();
    if (!site) {
      // Warn с троттлингом: отсутствие настроек — нормальный stateless-режим,
      // без троттлинга текст повторялся бы на каждый вопрос.
      log.warnThrottled(
        LOG_MODULE,
        "no-env",
        "Realtime Database не настроен (нет адреса базы или токена) — работаю без истории",
      );
      return null;
    }
    try {
      return await (deps.fetchImpl ?? fetch)(
        `${site.url}/${path}`,
        withTimeout(
          {
            method,
            headers: {
              Authorization: `Bearer ${site.token}`,
              ...(body === undefined ? {} : { "Content-Type": "application/json" }),
              ...headers,
            },
            ...(body === undefined ? {} : { body }),
          },
          deps.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        ),
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      log.warnThrottled(
        LOG_MODULE,
        "network",
        `Realtime Database недоступна (${reason}) — работаю без истории`,
      );
      return null;
    }
  }

  /**
   * Не-2xx как отказ операции: warn с кодом и сниппетом тела.
   * @param {Response} response - Ответ базы с кодом ошибки.
   * @param {string} op - Имя операции для строки лога.
   */
  async function warnStatus(response: Response, op: string): Promise<void> {
    const body = await response.text().catch(() => "");
    log.warnThrottled(
      LOG_MODULE,
      "rest-status",
      `Realtime Database вернула ${response.status} (${op})${errorBody(body)} — работаю без истории`,
    );
  }

  // Тело ответа как JSON; undefined — тело не JSON (аномалия ответа, не
  // деградация транспорта), null — ключа нет.
  async function readJson(response: Response): Promise<unknown> {
    try {
      return JSON.parse(await response.text()) as unknown;
    } catch {
      return undefined;
    }
  }

  // Конверт из тела ответа: null — ключа нет, undefined — не конверт.
  function parseEnvelope(raw: unknown): Envelope | null | undefined {
    if (raw === null) return null;
    if (typeof raw !== "object") return undefined;
    const { value, expiresAt } = raw as { value?: unknown; expiresAt?: unknown };
    if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) return undefined;
    if (typeof value !== "string" && typeof value !== "number") return undefined;
    return { value, expiresAt };
  }

  function isAlive(envelope: Envelope): boolean {
    return now() < envelope.expiresAt;
  }

  function keyPath(key: string): string {
    return `${ROOT}/${encodeURIComponent(key)}.json`;
  }

  /**
   * Запись конверта; headers — условие записи (if-match / if-none-match).
   * Коды разбирает вызывающий.
   */
  function put(
    key: string,
    envelope: Envelope,
    headers: Record<string, string> = {},
  ): Promise<Response | null> {
    return request("PUT", keyPath(key), JSON.stringify(envelope), headers);
  }

  /**
   * Чтение с ETag — основа условных записей. null — транспорт отказал.
   * Не-конверт читается как пустой ключ (с warn): для get это пусто, для incr —
   * причина перезаписать значение по его ETag.
   */
  async function readTagged(key: string): Promise<Tagged | null> {
    const response = await request("GET", keyPath(key), undefined, { "X-Firebase-ETag": "true" });
    if (!response) return null;
    if (!response.ok) {
      await warnStatus(response, "get");
      return null;
    }
    const raw = await readJson(response);
    if (raw === undefined) return null;
    const etag = response.headers.get("etag");
    const envelope = parseEnvelope(raw);
    if (envelope === undefined) {
      log.warnThrottled(
        LOG_MODULE,
        "corrupt",
        "Realtime Database: значение не в формате конверта — считаю пустым",
      );
      return { etag, envelope: null };
    }
    // Живое значение без ETag: условная запись невозможна, честнее отказ (fail-open).
    if (envelope !== null && !etag) {
      log.warnThrottled(
        LOG_MODULE,
        "no-etag",
        "Realtime Database: ответ без ETag на чтение значения — работаю без истории",
      );
      return null;
    }
    return { etag, envelope };
  }

  /**
   * Удалить ключ (DELETE); отказ — warn, не бросает.
   */
  async function del(key: string): Promise<void> {
    const response = await request("DELETE", keyPath(key));
    if (response && !response.ok) await warnStatus(response, "delete");
  }

  /**
   * Значение ключа. Уборка при обращении: протухшее читается как пустое и
   * удаляется — по ETag прочитанного, чтобы не снять свежую запись той же гонкой.
   * @returns {Promise<string|null>} Строка; null — ключа нет, протух или транспорт отказал.
   */
  async function get(key: string): Promise<string | null> {
    const tagged = await readTagged(key);
    if (!tagged?.envelope) return null;
    if (isAlive(tagged.envelope)) return String(tagged.envelope.value);
    const response = await request(
      "DELETE",
      keyPath(key),
      undefined,
      tagged.etag ? { "if-match": tagged.etag } : {},
    );
    // 412 — ключ уже переписали: удалять нечего, это не ошибка.
    if (response && !response.ok && response.status !== 412) await warnStatus(response, "delete");
    return null;
  }

  /**
   * Записать строку со сроком жизни — конверт с expiresAt = now + ttl.
   */
  async function set(key: string, value: string, ttlSeconds: number): Promise<void> {
    const response = await put(key, { value, expiresAt: now() + ttlSeconds * 1000 });
    if (response && !response.ok) await warnStatus(response, "set");
  }

  /**
   * Записать, только если ключа нет: PUT с if-none-match: * — 200 записано,
   * 412 ключ занят. Протухший маркер сюда не попадает: дедупликация всегда
   * читает ключ перед записью, а чтение протухшее удаляет.
   * @returns {Promise<boolean>} true — записано; false — ключ занят или транспорт отказал.
   */
  async function setNx(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    const response = await put(
      key,
      { value, expiresAt: now() + ttlSeconds * 1000 },
      { "if-none-match": "*" },
    );
    if (!response) return false;
    if (response.ok) return true;
    if (response.status !== 412) await warnStatus(response, "setNx");
    return false;
  }

  /**
   * Атомарный счётчик: чтение с ETag → запись n+1 с if-match. Окно не скользит:
   * у живого счётчика expiresAt сохраняется, новое окно (и значение 1) — только
   * у пустого или протухшего ключа. 412 — гонка: чтение и запись повторяются,
   * до трёх попыток, дальше fail-open (null — лимит пропускает).
   * @returns {Promise<number|null>} Значение после инкремента; null при отказе.
   */
  async function incr(key: string, ttlSeconds: number): Promise<number | null> {
    for (let attempt = 1; attempt <= INCR_ATTEMPTS; attempt++) {
      const tagged = await readTagged(key);
      if (!tagged) return null;

      const current = tagged.envelope;
      let next: number;
      let expiresAt: number;
      if (current !== null && isAlive(current)) {
        next = typeof current.value === "number" ? current.value + 1 : 1;
        expiresAt = current.expiresAt;
      } else {
        next = 1;
        expiresAt = now() + ttlSeconds * 1000;
      }

      // Условие записи: по ETag прочитанного; пустому ключу ETag не дали —
      // «только если пусто».
      const condition: Record<string, string> = tagged.etag
        ? { "if-match": tagged.etag }
        : { "if-none-match": "*" };
      const response = await put(key, { value: next, expiresAt }, condition);
      if (!response) return null;
      if (response.ok) return next;
      if (response.status !== 412) {
        await warnStatus(response, "incr");
        return null;
      }
    }
    log.warnThrottled(
      LOG_MODULE,
      "conflict",
      `Realtime Database: счётчик не записан за ${INCR_ATTEMPTS} попытки (гонка записей) — работаю без лимита`,
    );
    return null;
  }

  /**
   * Доступность базы для health: список ключей верхнего уровня (shallow=true,
   * без значений). Отсутствие адреса или токена — честный «не настроен», не сбой.
   * @returns {Promise<StoragePing>} ok/latencyMs при успехе, ok:false + reason при отказе.
   */
  async function ping(): Promise<StoragePing> {
    if (!target()) {
      return { ok: false, reason: "не настроен: нет адреса базы Realtime Database или токена" };
    }
    const startedAt = now();
    const response = await request("GET", `${ROOT}.json?shallow=true`);
    if (response?.ok) return { ok: true, latencyMs: now() - startedAt };
    if (response) await warnStatus(response, "ping");
    return { ok: false, reason: "нет ответа Realtime Database (детали — в warn-логах store)" };
  }

  /**
   * Уборка: удалить протухшие ключи с указанными префиксами. К протухшему база
   * возвращается при первом обращении (get), но к счётчикам прошедших окон и
   * маркерам старых апдейтов никто не обратится — их чистит суточный триггер
   * (gas/). Один список корня (shallow, без значений), затем чтение и удаление
   * по ETag прочитанного — свежую запись той же гонкой не снять. Ключей за проход
   * не больше SWEEP_LIMIT, чтобы триггер не упёрся в лимит исполнения; остаток
   * дождётся следующего.
   * @param {readonly string[]} prefixes - Префиксы ключей (например `rate:`).
   * @returns {Promise<number>} Число удалённых ключей; 0 при отказе транспорта.
   */
  async function sweep(prefixes: readonly string[]): Promise<number> {
    const response = await request("GET", `${ROOT}.json?shallow=true`);
    if (!response) return 0;
    if (!response.ok) {
      await warnStatus(response, "sweep");
      return 0;
    }
    const listing = await readJson(response);
    if (listing === null) return 0;
    if (typeof listing !== "object") {
      log.warnThrottled(
        LOG_MODULE,
        "corrupt",
        "Realtime Database: список корня не объект — уборка пропущена",
      );
      return 0;
    }
    const keys = Object.keys(listing)
      .filter((key) => prefixes.some((prefix) => key.startsWith(prefix)))
      .slice(0, SWEEP_LIMIT);

    let removed = 0;
    for (const key of keys) {
      const tagged = await readTagged(key);
      if (!tagged?.envelope || !tagged.etag || isAlive(tagged.envelope)) continue;
      const deletion = await request("DELETE", keyPath(key), undefined, {
        "if-match": tagged.etag,
      });
      // 412 — ключ уже переписали (счётчик нового окна): живое не трогаем.
      if (deletion?.ok) removed += 1;
      else if (deletion && deletion.status !== 412) await warnStatus(deletion, "sweep-delete");
    }
    return removed;
  }

  return { get, set, setNx, del, incr, ping, sweep };
}
