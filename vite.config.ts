import { readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = dirname(fileURLToPath(import.meta.url));

// MPA: корень = URL-структура, каждый *.html — отдельный вход сборки.
// Входы собираем из файловой системы рекурсивно: dev-сервер отдаёт любой
// .html, а без входа в rollupOptions vite молча не кладёт страницу в dist
// (только корня мало — страницы кейсов лежат в works/). Каталоги без
// сборочных страниц и служебные — мимо.
const SKIP_DIRS = new Set([
  ".firebase",
  ".gas-dist",
  ".git",
  ".github",
  ".husky",
  ".tmp",
  ".vscode",
  ".zcode",
  ".agents",
  "dist",
  "dev",
  "public",
  "scripts",
  "src",
  "api",
  "bot",
  "docs",
  "e2e",
  "openpencil",
  "tasks",
  "test-results",
  "playwright-report",
]);

const pages: Record<string, string> = {};
const collect = (dir: string, base: string): void => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      // Построенные зависимости (node_modules) сканировать нельзя: в
      // выкачанных пакетах есть свои html-страницы (например, dashboard
      // playwright-core) без наших ассетов — rollup не разрулит вход.
      // Префикс, а не точное имя: платформенные копии каталога хранятся
      // рядом (node_modules_win, паттерн .gitignore node_modules_*).
      if (entry.name.startsWith("node_modules") || SKIP_DIRS.has(entry.name)) continue;
      collect(join(dir, entry.name), `${base}${entry.name}/`);
    } else if (entry.name.endsWith(".html")) {
      pages[`${base}${entry.name.replace(/\.html$/, "")}`] = resolve(dir, entry.name);
    }
  }
};
collect(root, "");

export default defineConfig({
  build: {
    rollupOptions: { input: pages },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    // /api → dev-адаптер (npm run dev:function, порт 3000). Прокси включён
    // всегда: vercel dev не используется (петля /api → vite → vercel), так что
    // детектор PORT из-под него не нужен (tasks/07, шаг 3.6).
    //
    // Форма объекта с changeOrigin: false обязательна: шорткат-форма
    // (строка-таргет) молча форсирует changeOrigin: true (vite proxyMiddleware),
    // и Host запроса переписывается на 127.0.0.1:3000. А sameOrigin-стена
    // вебчата сравнивает Origin с origin request.url, который dev-адаптер
    // собирает из Host: с переписанным Host любой браузерный POST локально
    // получал 403 «Запрос с чужого источника» (curl без Origin не ловился).
    proxy: { "/api": { target: "http://127.0.0.1:3000", changeOrigin: false } },
  },
});
