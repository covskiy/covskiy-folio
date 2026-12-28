/**
 * Сборка бота для Apps Script: один `.gas-dist/Code.js` без import/export и
 * node:-модулей плюс копия манифеста. Конфиг отдельный от vite.config.ts: у сайта
 * свои входы и своя цель.
 *
 * Что здесь решается и почему:
 * - Цель es2016: async/await (ES2017) понижается до генератора с помощником,
 *   который берёт Promise из глобала, — на этом держится синхронный запуск
 *   (gas/sync-promise.ts). Синтаксис новее (?. и ??) понижается тоже, встроенные
 *   методы — нет (replace/replaceAll в bot/ не старше ES2016 — проверяется
 *   скриптом scripts/check-gas-bundle.mjs и тестом пучка).
 * - Формат iife с именем `covskiyBot`: веб-приложение и триггеры ищут функции по
 *   имени среди объявлений верхнего уровня, поэтому после сборки дописывается
 *   футер с doGet/doPost/cleanup/installTriggers, делегирующими в covskiyBot.
 * - Стабы node:fs и node:process: импорты в bot/ литеральные (нужны Vercel'у),
 *   в Apps Script их нет.
 * - import.meta.url в bot/brain заменяется фиктивной базой с путём от корня
 *   репозитория: иначе Vite вклеивает файлы base64-блобами, и имя файла из
 *   адреса не достать (читатель gas/content.ts опознаёт файлы по pathname).
 * - publicDir выключен: иначе в выход попадает `public/` сайта (favicon, images),
 *   а clasp загрузил бы лишние файлы в проект скрипта. Выход — ровно Code.js и
 *   манифест.
 * - Без минификации и карт: строки логов и трассировки читаемы в Executions.
 */
import { copyFileSync } from "node:fs";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const gas = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const ROOT = gas("../");
const OUT_DIR = gas("../.gas-dist");
const ENTRY = gas("./entry.ts");
const MANIFEST = gas("./appsscript.json");

// Фиктивная база литералов new URL("./файл", import.meta.url) в bot/brain.
const CONTENT_BASE = "https://gas.invalid";

/** import.meta.url → фиктивная база с путём от корня репозитория (см. шапку). */
function gasContentUrls(): Plugin {
  return {
    name: "covskiy:gas-content-urls",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0].split(sep).join("/");
      if (!file.includes("/bot/brain/") || !code.includes("import.meta.url")) return null;
      const base = `${CONTENT_BASE}/${relative(ROOT, file).split(sep).join("/")}`;
      return { code: code.replaceAll("import.meta.url", JSON.stringify(base)), map: null };
    },
  };
}

// Точки входа — объявления верхнего уровня: так их находят веб-приложение и
// триггеры. Логика — в сборке, здесь только делегирование.
const FOOTER = `
// ── Точки входа Apps Script ─────────────────────────────────────────────────
// Веб-приложение и триггеры ищут функции по имени среди объявлений скрипта.
// Сами функции — в сборке выше, у объекта covskiyBot.

function doGet(event) {
  return covskiyBot.doGet(event);
}

function doPost(event) {
  return covskiyBot.doPost(event);
}

function cleanup() {
  return covskiyBot.cleanup();
}

function installTriggers() {
  return covskiyBot.installTriggers();
}
`;

/** Футер точек входа и копия манифеста рядом с Code.js — так загружает clasp. */
function gasEntryPoints(): Plugin {
  return {
    name: "covskiy:gas-entry-points",
    enforce: "post",
    generateBundle(_options, bundle) {
      const chunk = bundle["Code.js"];
      if (!chunk || chunk.type !== "chunk") this.error("Code.js не собрался");
      chunk.code += FOOTER;
    },
    writeBundle() {
      copyFileSync(MANIFEST, `${OUT_DIR}/appsscript.json`);
    },
  };
}

export default defineConfig({
  plugins: [gasContentUrls(), gasEntryPoints()],
  publicDir: false,
  resolve: {
    alias: {
      "node:fs": gas("./stubs/node-fs.ts"),
      "node:process": gas("./stubs/node-process.ts"),
    },
  },
  build: {
    outDir: OUT_DIR,
    emptyOutDir: true,
    target: "es2016",
    minify: false,
    sourcemap: false,
    reportCompressedSize: false,
    lib: {
      entry: ENTRY,
      formats: ["iife"],
      name: "covskiyBot",
      fileName: () => "Code.js",
    },
  },
});
