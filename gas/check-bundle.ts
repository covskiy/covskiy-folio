/**
 * Проверка собранного Code.js для Apps Script (tasks/07, шаг 3.4): то, чего
 * юнит-тесты исходников не видят. Сборка в один файл снимает модульный синтаксис
 * и нативный async (цель es2016 → генераторы), а точки входа doGet/doPost
 * обязаны остаться объявлениями верхнего уровня — иначе веб-приложение их не
 * найдёт. CLI — scripts/check-gas-bundle.mjs; здесь чистые функции, чтобы
 * проверять их тестами (gas/tests/check-bundle.test.ts) и запускать из теста
 * пучка.
 */
import { Script } from "node:vm";

/** Глобал сборки (build.lib.name в gas/build.config.ts). */
const BUNDLE_GLOBAL = "covskiyBot";

/** Файлы выхода `.gas-dist/`: ничего больше туда попасть не должно. */
export const BUNDLE_FILES = ["Code.js", "appsscript.json"];

/** Точки входа: объявления верхнего уровня, делегирующие в глобал сборки. */
const ENTRY_POINTS = ["doGet", "doPost", "cleanup", "installTriggers"];

/** Чего в коде пучка быть не должно — Apps Script этого не исполнит. */
const FORBIDDEN_CODE: Array<[string, RegExp]> = [
  ["модульный import", /\bimport\b/],
  ["модульный export", /\bexport\b/],
  ["require( — CommonJS", /\brequire\s*\(/],
  ["нативный async/await (не выполнится синхронно в doPost)", /\b(?:async|await)\b/],
  ["?. или ?? — новее цели es2016", /\?\.|\?\?/],
  ["catch без привязки — новее цели es2016", /\bcatch\s*\{/],
  ["глобал браузера или Node (document, window, Buffer)", /\b(?:document|window|Buffer)\b/],
  [
    "метод новее ES2020 — в V8 Apps Script его нет",
    /\breplaceAll\s*\(|\.\s*at\s*\(|\bObject\.hasOwn\s*\(|\bstructuredClone\s*\(|\.\s*findLast(?:Index)?\s*\(|\.\s*to(?:Sorted|Reversed|Spliced)\s*\(|\bPromise\.withResolvers\s*\(|\bObject\.groupBy\s*\(/,
  ],
];

/** Что в коде пучка обязано быть (в родительном падеже: «Code.js: нет …»). */
const REQUIRED_CODE: Array<[string, RegExp]> = [
  [`глобала сборки var ${BUNDLE_GLOBAL}`, new RegExp(`^var ${BUNDLE_GLOBAL}\\s*=`, "m")],
  ["понижения async до генераторов: помощник", /\b_asyncToGenerator\s*\(/],
  ["понижения async до генераторов: yield", /\byield\b/],
  ["класса SyncPromise (gas/sync-promise.ts)", /\bclass SyncPromise\b/],
  ["runSync (gas/sync-promise.ts)", /\brunSync\s*\(/],
  ...ENTRY_POINTS.map((name): [string, RegExp] => [
    `функции ${name} — объявление верхнего уровня с делегированием в ${BUNDLE_GLOBAL}`,
    new RegExp(
      `^function ${name}\\s*\\([^)]*\\)\\s*\\{\\s*return ${BUNDLE_GLOBAL}\\.${name}\\(`,
      "m",
    ),
  ]),
];

/**
 * Строки, которые обязаны быть в коде: базы из gas/build.config.ts
 * (CONTENT_BASE) — доказательство, что import.meta.url в bot/brain заменён и
 * содержимое читается из репозитория (gas/content.ts), а не вклеено base64.
 */
const REQUIRED_STRINGS = [
  '"https://gas.invalid/bot/brain/knowledge.ts"',
  '"https://gas.invalid/bot/brain/prompt.ts"',
];

/** Вклейка файла как data: URL — контент мимо gas/content.ts. */
const FORBIDDEN_DATA_URL = /data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,/gi;

// ── Код без комментариев и строк ───────────────────────────────────

type LexerState = "code" | "line" | "block" | "single" | "double" | "template";

/** После этих символов кода `/` начинает regexp-литерал, а не деление. */
const REGEXP_BEFORE = new Set([
  "(",
  ",",
  "=",
  ":",
  "[",
  "!",
  "&",
  "|",
  "?",
  "{",
  "}",
  ";",
  "+",
  "-",
  "*",
  "%",
  "^",
  "~",
  "<",
  ">",
]);

/** После этих ключевых слов `/` тоже начинает regexp-литерал. */
const REGEXP_AFTER_KEYWORD = new Set([
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "case",
  "do",
  "else",
  "yield",
  "await",
]);

/** Условная скобка: после её закрытия может начинаться выражение — и regexp. */
const CONDITIONAL_HEADS = new Set(["if", "while", "for", "with"]);

const isWordChar = (ch: string): boolean => /[A-Za-z0-9_$]/.test(ch);

/**
 * Код без комментариев и без содержимого строковых литералов; переносы строк
 * сохранены, чтобы номера строк совпадали с исходником. Код внутри `${…}`
 * шаблонных строк остаётся кодом.
 *
 * Это не парсер, а лексер: regexp-литерал опознаётся по предыдущему значащему
 * символу (после идентификатора, числа или `)` — деление). Для пучка этого
 * достаточно: он собран из кода bot/ и gas/ без точек с запятой-ловушек.
 * @param {string} source - Код JavaScript.
 * @returns {string} Код с пустыми строками и без комментариев.
 */
export function stripCommentsAndStrings(source: string): string {
  let out = "";
  let state: LexerState = "code";
  // Последний значащий символ кода и последнее слово — для различения regexp
  // и деления.
  let last = "";
  let word = "";
  // Глубина `{` в коде и глубина, на которой открыто `${` каждой вложенности.
  let depth = 0;
  const interpolations: number[] = [];
  // Для каждой `(`: условная ли она (if/while/for/with) — после `if (x)` может
  // идти regexp-литерал.
  const conditionalParens: boolean[] = [];

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === "code") {
      if (ch === "/" && next === "/") {
        state = "line";
        i++;
        continue;
      }
      if (ch === "/" && next === "*") {
        state = "block";
        i++;
        continue;
      }
      if (ch === "'" || ch === '"') {
        state = ch === "'" ? "single" : "double";
        last = ch;
        word = "";
        continue;
      }
      if (ch === "`") {
        state = "template";
        out += "`";
        last = "`";
        word = "";
        continue;
      }
      if (
        ch === "/" &&
        (last === "" || REGEXP_BEFORE.has(last) || REGEXP_AFTER_KEYWORD.has(word))
      ) {
        const end = regexpEnd(source, i);
        if (end !== null) {
          i = end - 1;
          last = "/";
          word = "";
          continue;
        }
      }

      out += ch;
      if (ch === "\n" || /\s/.test(ch)) continue;
      if (isWordChar(ch)) {
        word += ch;
        last = ch;
        continue;
      }
      if (ch === "(") {
        conditionalParens.push(CONDITIONAL_HEADS.has(word));
      } else if (ch === ")") {
        if (conditionalParens.pop()) {
          last = "(";
          word = "";
          continue;
        }
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}") {
        depth--;
        // `}` уже выведена общим кодом выше; здесь только возврат в шаблон.
        if (interpolations.at(-1) === depth) {
          interpolations.pop();
          state = "template";
          last = "}";
          word = "";
          continue;
        }
      }
      word = "";
      last = ch;
    } else if (state === "line") {
      if (ch === "\n") {
        state = "code";
        out += ch;
      }
    } else if (state === "block") {
      if (ch === "\n") out += ch;
      else if (ch === "*" && next === "/") {
        state = "code";
        i++;
      }
    } else if (state === "single" || state === "double") {
      if (ch === "\\") {
        if (next === "\n") out += "\n";
        i++;
      } else if ((state === "single" && ch === "'") || (state === "double" && ch === '"')) {
        state = "code";
        out += '""';
      }
    } else {
      if (ch === "\n") out += ch;
      else if (ch === "\\") {
        if (next === "\n") out += "\n";
        i++;
      } else if (ch === "`") {
        state = "code";
        out += "`";
        last = "`";
        word = "";
      } else if (ch === "$" && next === "{") {
        state = "code";
        interpolations.push(depth);
        depth++;
        out += "${";
        last = "{";
        word = "";
        i++;
      }
    }
  }
  return out;
}

/** Позиция после regexp-литерала с флагами, начинающегося на `start`; null — это деление. */
function regexpEnd(source: string, start: number): number | null {
  let inClass = false;
  for (let i = start + 1; i < source.length; i++) {
    const ch = source[i];
    if (ch === "\\") {
      i++;
    } else if (ch === "\n") {
      return null;
    } else if (ch === "[") {
      inClass = true;
    } else if (ch === "]") {
      inClass = false;
    } else if (ch === "/" && !inClass) {
      let end = i + 1;
      while (/[a-z]/.test(source[end] ?? "")) end++;
      return end;
    }
  }
  return null;
}

/** Номер строки (с единицы) для позиции в коде. */
function lineOf(code: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) if (code[i] === "\n") line++;
  return line;
}

/** Все срабатывания шаблона в коде: [строка, что найдено]. */
function findInCode(code: string, pattern: RegExp): Array<[number, string]> {
  const found: Array<[number, string]> = [];
  const global = pattern.flags.includes("g")
    ? pattern
    : new RegExp(pattern.source, `${pattern.flags}g`);
  for (const match of code.matchAll(global)) {
    found.push([lineOf(code, match.index ?? 0), match[0]]);
  }
  return found;
}

// ── Проверка ───────────────────────────────────────────────────────

/** Что проверяется: содержимое выхода `npm run bot:build` и эталон манифеста. */
export interface GasBundleInput {
  /** Содержимое Code.js. */
  code: string;
  /** Имена файлов в каталоге выхода. */
  files: string[];
  /** Манифест в каталоге выхода. */
  manifest: string;
  /** Ожидаемый манифест — gas/appsscript.json. */
  expectedManifest: string;
}

/**
 * Проверить сборку Apps Script.
 * @param {GasBundleInput} input - Содержимое `.gas-dist/`.
 * @returns {string[]} Ошибки с номерами строк; пусто — сборка годится.
 */
export function checkGasBundle(input: GasBundleInput): string[] {
  const { code, files, manifest, expectedManifest } = input;
  const errors: string[] = [];

  for (const name of BUNDLE_FILES) {
    if (!files.includes(name)) errors.push(`в .gas-dist нет ${name}`);
  }
  for (const name of files) {
    if (!BUNDLE_FILES.includes(name)) errors.push(`в .gas-dist лишний файл ${name}`);
  }
  if (manifest !== expectedManifest) {
    errors.push("appsscript.json в .gas-dist отличается от gas/appsscript.json");
  }

  try {
    new Script(code, { filename: "Code.js" });
  } catch (error) {
    errors.push(`Code.js не парсится: ${error instanceof Error ? error.message : String(error)}`);
    return errors;
  }

  for (const match of code.matchAll(FORBIDDEN_DATA_URL)) {
    errors.push(
      `Code.js:${lineOf(code, match.index ?? 0)}: файл вклеен как data: URL — контент мимо gas/content.ts`,
    );
  }

  const stripped = stripCommentsAndStrings(code);
  for (const [what, pattern] of FORBIDDEN_CODE) {
    for (const [line, found] of findInCode(stripped, pattern)) {
      errors.push(`Code.js:${line}: ${what} — «${found}»`);
    }
  }
  for (const text of REQUIRED_STRINGS) {
    if (!code.includes(text))
      errors.push(`Code.js: нет строки ${text} — содержимое не из репозитория`);
  }
  for (const [what, pattern] of REQUIRED_CODE) {
    if (!pattern.test(stripped)) errors.push(`Code.js: нет ${what}`);
  }
  return errors;
}
