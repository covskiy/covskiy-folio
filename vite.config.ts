import { readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = dirname(fileURLToPath(import.meta.url));

// MPA: корень = URL-структура, каждый *.html — отдельный вход сборки.
// Входы собираем из файловой системы рекурсивно: dev-сервер отдаёт любой
// .html, а без входа в rollupOptions vite молча не кладёт страницу в dist
// (та же грабля, что чинили в эталоне: только корня мало — страницы
// кейсов лежат в works/). Каталоги без сборочных страниц и служебные — мимо.
const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "reference",
  "dev",
  "public",
  "scripts",
  "src",
  // эталон заставки — отдельный репозиторий, только чтение (AGENTS.md):
  // его страницы и инструменты не собираются в наш dist
  "intro",
]);

const pages: Record<string, string> = {};
const collect = (dir: string, base: string): void => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) collect(join(dir, entry.name), `${base}${entry.name}/`);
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
  },
});
