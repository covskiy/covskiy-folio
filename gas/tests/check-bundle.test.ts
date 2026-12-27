import { describe, expect, it } from "vitest";
import { BUNDLE_FILES, checkGasBundle, stripCommentsAndStrings } from "../check-bundle";

// Проверка пучка Apps Script — чистые функции над текстом Code.js: лексер
// (код без комментариев и строк) и инварианты сборки.

/** Минимальный годный Code.js: всё, что требует проверка, и ничего лишнего. */
function validBundle(): string {
  return [
    "// gas/entry.ts",
    'const knowledge = "https://gas.invalid/bot/brain/knowledge.ts";',
    'const prompt = "https://gas.invalid/bot/brain/prompt.ts";',
    "var covskiyBot = (function(exports) {",
    "\tvar SyncPromise = class SyncPromise {};",
    "\tfunction runSync(run) {}",
    "\tfunction _asyncToGenerator(fn) {}",
    "\tfunction* ask() {",
    "\t\tyield 1;",
    "\t}",
    "\tfunction respond(route) {",
    "\t\tlog.info(`→ ${route}`);",
    "\t}",
    "\texports.doGet = respond;",
    "})();",
    "function doGet(event) {",
    "  return covskiyBot.doGet(event);",
    "}",
    "function doPost(event) {",
    "  return covskiyBot.doPost(event);",
    "}",
    "function cleanup() {",
    "  return covskiyBot.cleanup();",
    "}",
    "function installTriggers() {",
    "  return covskiyBot.installTriggers();",
    "}",
  ].join("\n");
}

const MANIFEST = '{ "runtimeVersion": "V8" }';

function check(code: string) {
  return checkGasBundle({
    code,
    files: [...BUNDLE_FILES],
    manifest: MANIFEST,
    expectedManifest: MANIFEST,
  });
}

/** Пучок с дополнительной строкой перед `var covskiyBot`: она получает номер 4. */
function withLine(line: string): string {
  return validBundle().replace("var covskiyBot", `${line}\nvar covskiyBot`);
}

describe("stripCommentsAndStrings: комментарии и строки — не код", () => {
  it("строки пустеют, комментарии исчезают, переносы сохраняются", () => {
    const code = ['const a = "import";', "// export", "/* require( */ const b = 1;", "await c;"];
    const expected = ['const a = "";', "", " const b = 1;", "await c;"];

    expect(stripCommentsAndStrings(code.join("\n"))).toBe(expected.join("\n"));
  });

  it("код внутри ${…} остаётся кодом, в том числе во вложенных шаблонах", () => {
    const code = "const u = `${origin}/${id}?q=${`${a}${b}`}`;";
    // Текст шаблона между интерполяциями — строка; сами выражения — код.
    const expected = "const u = `${origin}${id}${`${a}${b}`}`;";

    expect(stripCommentsAndStrings(code)).toBe(expected);
  });

  it("regexp-литерал с кавычками и обратными кавычками не сбивает состояние", () => {
    // CODE_RE из bot/brain/plain-text.ts: без учёта regexp вторая обратная
    // кавычка открыла бы «шаблон», и код до следующей кавычки пропал бы.
    const code = 'const CODE_RE = /`([^`]+)`/g;\nconst s = "x";\nconst y = await z;';
    const stripped = stripCommentsAndStrings(code);

    expect(stripped).toContain('const s = "";');
    expect(stripped).toContain("await z;");
  });

  it("деление — не regexp: после идентификатора, числа и закрывающей скобки", () => {
    const code = "const a = ms / 1000 / 60;\nconst b = (x + y) / 4;\nawait q;";

    expect(stripCommentsAndStrings(code)).toBe(code);
  });

  it("regexp после return и после условия if (…) / while (…)", () => {
    const code = [
      "function f(x) {",
      '  return /a"b/.test(x);',
      "}",
      "if (x) /c'd/.test(y);",
      "while (x) /e`f/.test(z);",
      "await w;",
    ].join("\n");
    const stripped = stripCommentsAndStrings(code);

    expect(stripped).toContain("return .test(x);");
    expect(stripped).toContain("if (x) .test(y);");
    expect(stripped).toContain("while (x) .test(z);");
    expect(stripped).toContain("await w;");
  });

  it("номера строк не сдвигаются: многострочные комментарии и шаблоны", () => {
    const code = "const a = 1;\n/*\n * import\n */\nconst b = `x\ny`;\nawait c;";
    const lines = stripCommentsAndStrings(code).split("\n");

    expect(lines).toHaveLength(7);
    expect(lines[0]).toBe("const a = 1;");
    // Текст шаблона — строка (убирается), скобки и переносы остаются.
    expect(lines[4]).toBe("const b = `");
    expect(lines[5]).toBe("`;");
    expect(lines.at(-1)).toBe("await c;");
  });

  it("// и /* внутри строки — не комментарий", () => {
    const code = 'const u = "https://x/y";\nconst v = "/* not */";\nawait c;';
    const stripped = stripCommentsAndStrings(code);

    expect(stripped).toBe('const u = "";\nconst v = "";\nawait c;');
  });
});

describe("checkGasBundle: годный пучок", () => {
  it("проходит без ошибок", () => {
    expect(check(validBundle())).toEqual([]);
  });
});

describe("checkGasBundle: состав выхода", () => {
  it("лишний файл в .gas-dist — ошибка с именем файла", () => {
    const errors = checkGasBundle({
      code: validBundle(),
      files: [...BUNDLE_FILES, "robots.txt"],
      manifest: MANIFEST,
      expectedManifest: MANIFEST,
    });

    expect(errors).toEqual(["в .gas-dist лишний файл robots.txt"]);
  });

  it("нет манифеста и манифест отличается от gas/appsscript.json", () => {
    const errors = checkGasBundle({
      code: validBundle(),
      files: ["Code.js"],
      manifest: '{ "runtimeVersion": "V8", "webapp": {} }',
      expectedManifest: MANIFEST,
    });

    expect(errors).toEqual([
      "в .gas-dist нет appsscript.json",
      "appsscript.json в .gas-dist отличается от gas/appsscript.json",
    ]);
  });
});

describe("checkGasBundle: запреты в коде — с номером строки", () => {
  it("нативный async: не выполнится синхронно в doPost", () => {
    const errors = check(withLine("async function broken() {}"));

    expect(errors).toEqual([
      "Code.js:4: нативный async/await (не выполнится синхронно в doPost) — «async»",
    ]);
  });

  it("динамический import и require( — синтаксически валидны, ловятся шаблоном", () => {
    expect(check(withLine("const lazy = import('./x.js');"))).toEqual([
      "Code.js:4: модульный import — «import»",
    ]);
    expect(check(withLine('const fs = require("fs");'))).toEqual([
      "Code.js:4: require( — CommonJS — «require(»",
    ]);
  });

  it("?. и catch без привязки — новее цели es2016", () => {
    expect(check(withLine("const a = b?.c;"))).toEqual([
      "Code.js:4: ?. или ?? — новее цели es2016 — «?.»",
    ]);
    expect(check(withLine("try {} catch { next(); }"))).toEqual([
      "Code.js:4: catch без привязки — новее цели es2016 — «catch {»",
    ]);
  });

  it("глобал браузера или Node", () => {
    expect(check(withLine("document.title;"))).toEqual([
      "Code.js:4: глобал браузера или Node (document, window, Buffer) — «document»",
    ]);
  });

  it("метод новее ES2020", () => {
    expect(check(withLine("const last = list.at(-1);"))).toEqual([
      "Code.js:4: метод новее ES2020 — в V8 Apps Script его нет — «.at(»",
    ]);
  });

  it("файл вклеен data: URL — контент мимо gas/content.ts", () => {
    const errors = check(withLine('const md = "data:text/markdown;base64,QUJD";'));

    expect(errors).toEqual(["Code.js:4: файл вклеен как data: URL — контент мимо gas/content.ts"]);
  });

  it("в комментариях и строках запреты не считаются", () => {
    const code = withLine("// import export await document");
    const ok = code.replace(
      "const knowledge = ",
      'const note = "await import";\nconst knowledge = ',
    );

    expect(check(ok)).toEqual([]);
  });
});

describe("checkGasBundle: обязательные части", () => {
  it("точка входа с отступом — не объявление верхнего уровня", () => {
    const code = validBundle().replace(
      "\nfunction doPost(event) {",
      "\n  function doPost(event) {",
    );

    expect(check(code)).toEqual([
      "Code.js: нет функции doPost — объявление верхнего уровня с делегированием в covskiyBot",
    ]);
  });

  it("нет базы bot/brain — содержимое не из репозитория", () => {
    const code = validBundle().replace(
      'const knowledge = "https://gas.invalid/bot/brain/knowledge.ts";',
      "const knowledge = {}.url;",
    );

    expect(check(code)).toEqual([
      'Code.js: нет строки "https://gas.invalid/bot/brain/knowledge.ts" — содержимое не из репозитория',
    ]);
  });

  it("нет понижения async: цель сборки новее es2016", () => {
    const code = validBundle()
      .replace("\tfunction _asyncToGenerator(fn) {}", "")
      .replace("\t\tyield 1;", "\t\treturn 1;")
      .replace("\tfunction* ask() {", "\tfunction ask() {");

    expect(check(code)).toEqual([
      "Code.js: нет понижения async до генераторов: помощник",
      "Code.js: нет понижения async до генераторов: yield",
    ]);
  });

  it("синтаксическая ошибка — одна ошибка, остальные проверки не нужны", () => {
    expect(check("var (")).toEqual([expect.stringContaining("Code.js не парсится")]);
  });
});
