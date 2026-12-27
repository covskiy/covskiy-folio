/**
 * Локальный dev-адаптер — поднимает бота без `vercel dev`: на этой машине тот
 * падает EPERM на symlink в кэше билдеров (Windows), а с уходом на Firebase
 * Hosting функции Vercel больше нет.
 *
 * Что делает: компилирует bot/dev/entry.ts (сборка бота через createBot) +
 * bot/ в .tmp/dev-function нативным tsc — нативный Node-лоадер, как у функции
 * Vercel, ловит забытые .js-расширения; копирует туда контент
 * (bot/brain/knowledge.json, bot/brain/prompts/ — tsc за импортами json/md не
 * идёт, без копии prompt.ts упадёт ENOENT); поднимает node:http на порту 3000
 * (vite proxy смотрит туда) и на каждый запрос зовёт default.fetch.
 * Не деплоится: живёт в bot/dev/, вне api/.
 *
 * Хранилище — порт в памяти (история и счётчики до рестарта адаптера); реальный
 * Upstash подключается адресом в env, см. bot/dev/entry.ts.
 *
 * Порт: 3000 (под vite proxy), переопределяется env DEV_FUNCTION_PORT.
 * Env: опционально читает .env.local (уже выставленные переменные не
 * перекрывает); нет файла — работает без env, тогда сработает dumb-режим brain.
 *
 * Запуск: npm run dev:function.
 *
 * @module
 */

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

// bot/dev/dev-function.mjs → bot/ → ROOT: вверх на два каталога.
const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const OUT_DIR = join(ROOT, ".tmp", "dev-function");
const PORT = Number(process.env.DEV_FUNCTION_PORT) || 3000; // 3000 — под vite proxy

// ── env: .env.local опционален; нет файла — просто пустые env,
// тогда сработает dumb-режим brain.
function loadEnvFile() {
  const envPath = join(ROOT, ".env.local");
  if (!existsSync(envPath)) {
    console.warn("[dev-function] .env.local не найден — работаю без env (dumb-режим)");
    return;
  }
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    // Кавычки vercel env pull / ручных правок снимаем.
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    // Уже выставленные переменные не перекрываем — явный env приоритетнее.
    // Значения не печатаем: в .env.local живут секреты (токены/ключи), а их
    // вывод в логи запрещён правилами репозитория.
    process.env[key] ??= value;
  }
  console.warn("[dev-function] env загружен из .env.local");
  // Адрес старой заглушки Upstash (профиль 3 прежнего .env.example): с портом
  // в памяти (bot/dev/entry.ts) переменные для этого не нужны, а адрес теперь
  // мешает — адаптер ходит в несуществующий Redis и остаётся без истории и
  // лимитера. Значение не секрет (литерал из документации), файл не правим.
  if (process.env.UPSTASH_REDIS_REST_URL?.startsWith("http://upstash.fake")) {
    console.warn(
      "[dev-function] UPSTASH_REDIS_REST_URL=http://upstash.fake — заглушка убрана: " +
        "история и лимитер держатся в памяти и без переменных; убери пару " +
        "UPSTASH_REDIS_REST_* из .env.local",
    );
  }
}

// ── Компиляция: вход один — bot/dev/entry.ts, импорты в bot/ tsc подтягивает
// сам (каталог «bot» как root file tsc 7 не резолвит). --ignoreConfig обязателен:
// иначе tsc 7 ошибкой TS5112 требует его при файлах на CLI. --rootDir фиксирует
// раскладку: bot/ → корень артефакта (dev/entry.js, brain/prompt.js).
function compile() {
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(dirname(OUT_DIR), { recursive: true });
  // Команда строкой (не массив + shell): иначе Node ругается DEP0190.
  // Аргументы — константы и пути этого репо, инъекции не из чего собрать.
  const command = [
    "npx tsc",
    "--ignoreConfig",
    "bot/dev/entry.ts",
    "--outDir",
    OUT_DIR,
    "--rootDir",
    "bot",
    "--module",
    "nodenext",
    "--moduleResolution",
    "nodenext",
    "--target",
    "es2022",
    "--lib",
    "es2022,dom,dom.iterable",
    "--types",
    "node",
    "--skipLibCheck",
    "--sourceMap",
  ].join(" ");
  const result = spawnSync(command, { cwd: ROOT, shell: true, stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`tsc завершился с кодом ${result.status}`);
  }
  // .tmp наследует "type": "module" от корня, но делаем каталог
  // самодостаточным — меньше сюрпризов при переносе.
  writeFileSync(join(OUT_DIR, "package.json"), '{"type":"module"}\n');
  // Контент промта: tsc трясёт только .ts-импорты; json/md в артефакт
  // попадают только явным копированием — кладём рядом со скомпилированным
  // brain/prompt.js, откуда он читается литеральным new URL.
  mkdirSync(join(OUT_DIR, "brain"), { recursive: true });
  cpSync(join(ROOT, "bot", "brain", "knowledge.json"), join(OUT_DIR, "brain", "knowledge.json"));
  cpSync(join(ROOT, "bot", "brain", "prompts"), join(OUT_DIR, "brain", "prompts"), {
    recursive: true,
  });
}

// ── Конвертация node req ↔ Request / Response ↔ node res ───────────

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function callHandler(handler, req) {
  // URL собирается из Host-заголовка, а не захардкоженного адреса: sameOrigin
  // в webchat сравнивает Origin запроса с origin request.url. Браузерный POST
  // идёт через vite-прокси с Origin http://localhost:5173, и прокси Host не
  // переписывает (changeOrigin не включён) — только URL с этим Host даёт
  // совпадение. Хардкод 127.0.0.1:3000 делал любой браузерный POST локально
  // «чужим источником» (403), при этом curl без Origin проходил — потому
  // и не ловилось. Фолбэк на прямой адрес — на случай запроса без Host.
  const host = req.headers.host ?? `127.0.0.1:${PORT}`;
  const url = `http://${host}${req.url}`;
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(name, value);
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const request = new Request(url, {
    method: req.method,
    headers,
    body: hasBody ? await readBody(req) : undefined,
  });
  return handler.default.fetch(request);
}

function main() {
  loadEnvFile();
  compile();

  import(pathToFileURL(join(OUT_DIR, "dev", "entry.js")).href).then((handler) => {
    const server = createServer(async (req, res) => {
      try {
        const response = await callHandler(handler, req);
        const body = Buffer.from(await response.arrayBuffer());
        res.writeHead(response.status, [...response.headers]);
        res.end(body);
      } catch (error) {
        // Ошибка обработчика не должна убивать сервер: 500 и лог.
        console.error("[dev-function] ошибка обработчика:", error);
        if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Internal Server Error");
      }
    });
    server.listen(PORT, "127.0.0.1", () => {
      console.warn(`[dev-function] слушаю http://127.0.0.1:${PORT} (vite proxy /api → сюда)`);
    });
  });
}

main();
