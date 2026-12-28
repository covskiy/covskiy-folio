/**
 * Полифилы Web-API для Apps Script — то, чему обработчики bot/ доверяют как
 * данности браузера и Node: URL, URLSearchParams, Headers, Request, Response,
 * AbortController/AbortSignal, console.debug. В рантайме Apps Script их нет
 * (tasks/07, §3). fetch ставит отдельный модуль gas/fetch.ts — ему нужен
 * UrlFetchApp.
 *
 * Объём — минимум, которого требует код bot/, без запаса «на всякий случай»:
 * - URL: origin, pathname, search, hash, searchParams.get (sameOrigin в
 *   webchat, ветвление по section в админ-маршруте), относительный адрес с
 *   точечными сегментами (new URL("./файл", import.meta.url) в bot/brain);
 * - Headers: get без учёта регистра;
 * - Request: method, url, headers, text/json;
 * - Response: status, ok, headers, text/json и статический Response.json().
 * Полноценного парсера URL здесь нет — сознательно: адреса в обработчики
 * строит адаптер, они всегда абсолютные.
 *
 * Ставятся только там, где их ещё нет: в Apps Script и в пустом контексте vm
 * тестов ставятся полифилы, в vitest (Node) остаются нативные.
 *
 * Модуль с побочным эффектом на globalThis: gas/entry.ts импортирует его
 * первым, чтобы модули bot/ при загрузке уже видели глобалы (prompt.ts
 * вычисляет new URL(...) на уровне модуля).
 */

/** Заголовки в любом виде, каким их принимает RequestInit (или getAllHeaders). */
export type HeadersInitLike =
  | HeadersShim
  | Record<string, string | readonly string[]>
  | ReadonlyArray<readonly [string, string]>
  | Iterable<readonly [string, string]>
  | undefined;

/** Инициализация запроса — поля, которые выставляет адаптер. */
export interface RequestInitLike {
  method?: string;
  headers?: HeadersInitLike;
  body?: string | null;
}

/** Инициализация ответа — статус и заголовки. */
export interface ResponseInitLike {
  status?: number;
  statusText?: string;
  headers?: HeadersInitLike;
}

// scheme://host:port/path?query#hash — по группам; всё, кроме пути, может
// отсутствовать (у data: нет authority, у относительного адреса нет scheme).
const URL_PATTERN = /^([a-zA-Z][a-zA-Z0-9+.-]*:)?(\/\/[^/?#]*)?([^?#]*)(\?[^#]*)?(#.*)?$/;

// Схемы, у которых есть origin; у остальных (data:, mailto:) он «null».
const ORIGIN_SCHEMES = new Set(["http:", "https:", "ws:", "wss:", "ftp:"]);

// Проценты и «+» в query: как у нативного URLSearchParams; битую
// последовательность отдаём как есть, а не роняем запрос.
function decodeForm(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return value;
  }
}

// Точечные сегменты пути — как у нативного URL: «.» пропускается, «..» снимает
// каталог, выше корня не подняться. Нужно при разрешении относительного адреса:
// new URL("./файл", база) иначе давал бы «каталог/./файл», и читатель сборки
// Apps Script не опознал бы файл по pathname.
function normalizePath(path: string): string {
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === ".") continue;
    if (segment === "..") {
      if (segments.length > 1) segments.pop();
      continue;
    }
    segments.push(segment);
  }
  const normalized = segments.join("/");
  // Точечный сегмент последним сохраняет следящий слэш: «a/.» → «a/».
  return /\/\.{1,2}$/.test(path) && !normalized.endsWith("/") ? `${normalized}/` : normalized;
}

/**
 * Параметры запроса: то, что читает код bot/ — get, и запас на разбор
 * queryString веб-приложения.
 */
export class URLSearchParamsShim {
  private pairs: Array<[string, string]> = [];

  constructor(init?: string | URLSearchParamsShim | Iterable<readonly [string, string]>) {
    if (!init) return;
    if (typeof init === "string") {
      const query = init.startsWith("?") ? init.slice(1) : init;
      for (const pair of query.split("&")) {
        if (!pair) continue;
        const eq = pair.indexOf("=");
        this.pairs.push(
          eq === -1
            ? [decodeForm(pair), ""]
            : [decodeForm(pair.slice(0, eq)), decodeForm(pair.slice(eq + 1))],
        );
      }
      return;
    }
    for (const [name, value] of init) this.pairs.push([name, value]);
  }

  /** Первое значение параметра; null — параметра нет. */
  get(name: string): string | null {
    return this.pairs.find(([key]) => key === name)?.[1] ?? null;
  }

  /** Все значения параметра, в порядке появления. */
  getAll(name: string): string[] {
    return this.pairs.filter(([key]) => key === name).map(([, value]) => value);
  }

  has(name: string): boolean {
    return this.pairs.some(([key]) => key === name);
  }

  /** Заменить все значения параметра одним. */
  set(name: string, value: string): void {
    this.delete(name);
    this.pairs.push([name, value]);
  }

  append(name: string, value: string): void {
    this.pairs.push([name, value]);
  }

  delete(name: string): void {
    this.pairs = this.pairs.filter(([key]) => key !== name);
  }

  /** Строка без ведущего «?», как у нативного. */
  toString(): string {
    return this.pairs
      .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
      .join("&");
  }

  *[Symbol.iterator](): Iterator<[string, string]> {
    for (const [name, value] of this.pairs) yield [name, value];
  }
}

/**
 * URL — разбор абсолютного адреса; относительный приписывается к базе с
 * нормализацией точечных сегментов. Абсолютный адрес не требует базы:
 * сборщик подставляет в new URL("./файл", import.meta.url) фиктивную базу с
 * путём файла, и это выражение на уровне модуля не должно ронять загрузку.
 */
export class URLShim {
  readonly protocol: string;
  readonly host: string;
  readonly hostname: string;
  readonly port: string;
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
  readonly href: string;
  readonly searchParams: URLSearchParamsShim;

  constructor(input: string | URLShim, base?: string | URLShim) {
    const source = String(input);
    const match = URL_PATTERN.exec(source);
    if (!match) throw new TypeError(`Invalid URL: ${source}`);
    let [, scheme, authority, pathname, search, hash] = match;

    if (!scheme) {
      // Относительный адрес: схему и, при отсутствии своей, authority берём у базы.
      if (!base) throw new TypeError(`Invalid URL: ${source}`);
      const root = new URLShim(base);
      scheme = root.protocol;
      authority ??= root.host ? `//${root.host}` : "";
      if (!pathname.startsWith("/")) {
        const directory = root.pathname.slice(0, root.pathname.lastIndexOf("/") + 1);
        pathname = directory + pathname;
      }
      pathname = normalizePath(pathname);
    }
    const authorityText = authority?.slice(2) ?? "";
    const at = authorityText.lastIndexOf("@");
    const hostPort = at === -1 ? authorityText : authorityText.slice(at + 1);
    const colon = hostPort.lastIndexOf(":");

    this.protocol = scheme;
    this.host = hostPort;
    this.hostname = colon === -1 ? hostPort : hostPort.slice(0, colon);
    this.port = colon === -1 ? "" : hostPort.slice(colon + 1);
    this.pathname = authority && pathname === "" ? "/" : pathname;
    this.search = search ?? "";
    this.hash = hash ?? "";
    this.href = `${this.protocol}${authority ?? ""}${this.pathname}${this.search}${this.hash}`;
    this.searchParams = new URLSearchParamsShim(this.search);
  }

  /** origin для веб-схем; «null» для остальных — как у нативного. */
  get origin(): string {
    return ORIGIN_SCHEMES.has(this.protocol) ? `${this.protocol}//${this.host}` : "null";
  }

  toString(): string {
    return this.href;
  }

  toJSON(): string {
    return this.href;
  }
}

/**
 * Заголовки без учёта регистра; повторные значения склеиваются через «, ».
 */
export class HeadersShim {
  private values = new Map<string, string[]>();

  constructor(init?: HeadersInitLike) {
    if (!init) return;
    if (init instanceof HeadersShim) {
      for (const [name, value] of init) this.append(name, value);
      return;
    }
    if (typeof (init as Iterable<unknown>)[Symbol.iterator] === "function") {
      for (const [name, value] of init as Iterable<readonly [string, string]>)
        this.append(name, value);
      return;
    }
    for (const [name, value] of Object.entries(
      init as Record<string, string | readonly string[]>,
    )) {
      this.append(name, value);
    }
  }

  /** Значения заголовка (в нижнем регистре ключ). */
  private bucket(name: string): string[] | undefined {
    return this.values.get(name.toLowerCase());
  }

  append(name: string, value: string | readonly string[]): void {
    const key = name.toLowerCase();
    const bucket = this.values.get(key) ?? [];
    for (const item of typeof value === "string" ? [value] : value) bucket.push(item);
    this.values.set(key, bucket);
  }

  /** Значение (повторные склеены) или null. */
  get(name: string): string | null {
    return this.bucket(name)?.join(", ") ?? null;
  }

  has(name: string): boolean {
    return this.values.has(name.toLowerCase());
  }

  /** Заменить все значения заголовка одним. */
  set(name: string, value: string): void {
    this.values.set(name.toLowerCase(), [value]);
  }

  delete(name: string): void {
    this.values.delete(name.toLowerCase());
  }

  forEach(callback: (value: string, name: string) => void): void {
    for (const [name, items] of this.values) callback(items.join(", "), name);
  }

  *[Symbol.iterator](): Iterator<[string, string]> {
    for (const [name, items] of this.values) for (const item of items) yield [name, item];
  }
}

/**
 * Входящий запрос — то, что видят обработчики: method, url, headers, тело.
 */
export class RequestShim {
  readonly url: string;
  readonly method: string;
  readonly headers: HeadersShim;
  private readonly body: string | null;

  constructor(input: string | { url: string }, init: RequestInitLike = {}) {
    this.url = typeof input === "string" ? input : input.url;
    this.method = (init.method ?? "GET").toUpperCase();
    this.headers = new HeadersShim(init.headers);
    this.body = init.body ?? null;
  }

  text(): Promise<string> {
    return Promise.resolve(this.body ?? "");
  }

  json(): Promise<unknown> {
    return this.text().then((text) => JSON.parse(text) as unknown);
  }
}

/**
 * Исходящий ответ обработчика: статус, заголовки, тело-строка.
 */
export class ResponseShim {
  readonly status: number;
  readonly statusText: string;
  readonly headers: HeadersShim;
  private readonly body: string;

  constructor(body?: string | null, init: ResponseInitLike = {}) {
    const status = init.status ?? 200;
    if (status < 200 || status > 599) {
      throw new RangeError(`Invalid response status: ${status}`);
    }
    this.status = status;
    this.statusText = init.statusText ?? "";
    this.headers = new HeadersShim(init.headers);
    this.body = body ?? "";
  }

  /** true для 2xx. */
  get ok(): boolean {
    return this.status >= 200 && this.status <= 299;
  }

  static json(data: unknown, init: ResponseInitLike = {}): ResponseShim {
    const headers = new HeadersShim(init.headers);
    // Свой Content-Type из init выигрывает — как у нативного Response.json().
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    return new ResponseShim(JSON.stringify(data), { ...init, headers });
  }

  text(): Promise<string> {
    return Promise.resolve(this.body);
  }

  json(): Promise<unknown> {
    return this.text().then((text) => JSON.parse(text) as unknown);
  }
}

/**
 * Сигнал, который никогда не прерывается: в синхронном мире таймеров нет, а
 * реальный предел запроса ставит UrlFetchApp (timeoutSeconds), поле timeoutMs
 * идёт рядом с signal (bot/fetch-timeout.ts).
 */
export class AbortSignalShim {
  readonly aborted = false;
  readonly reason: unknown = undefined;
  onabort: (() => void) | null = null;

  static timeout(_ms: number): AbortSignalShim {
    return new AbortSignalShim();
  }

  addEventListener(_type: string, _listener?: unknown): void {}

  removeEventListener(_type: string, _listener?: unknown): void {}

  dispatchEvent(_event?: unknown): boolean {
    return false;
  }

  throwIfAborted(): void {}
}

/**
 * Контроллер сигнала: abort() ничего не будит — некому. В сборке Apps Script
 * цикл «печатает…» на таймерах не запускается (createTypingOnce), контроллер
 * здесь затем, чтобы случайный new AbortController() не ронял модуль.
 */
export class AbortControllerShim {
  readonly signal = new AbortSignalShim();

  abort(): void {}
}

/** Что ставится на target при отсутствии. */
const SHIMS = {
  URL: URLShim,
  URLSearchParams: URLSearchParamsShim,
  Headers: HeadersShim,
  Request: RequestShim,
  Response: ResponseShim,
  AbortController: AbortControllerShim,
  AbortSignal: AbortSignalShim,
} as const;

/**
 * Поставить полифилы туда, где их нет. console.debug (уровень debug логгера)
 * в Apps Script отсутствует — направляется в console.log.
 * @param {object} [target=globalThis] - Объект-глобал: globalThis в рантайме,
 *   пустой объект контекста vm в тестах.
 */
export function installShims(target: object = globalThis): void {
  const globals = target as Record<string, unknown>;
  for (const [name, value] of Object.entries(SHIMS)) {
    if (name in globals) continue;
    Object.defineProperty(globals, name, { value, writable: true, configurable: true });
  }

  const targetConsole = globals.console as Partial<Console> | undefined;
  if (targetConsole && typeof targetConsole.debug !== "function") {
    targetConsole.debug =
      typeof targetConsole.log === "function" ? targetConsole.log.bind(targetConsole) : () => {};
  }
}

installShims();
