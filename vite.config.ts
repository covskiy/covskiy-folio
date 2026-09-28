import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = dirname(fileURLToPath(import.meta.url));

// MPA: корень = URL-структура, каждый *.html — отдельный вход сборки.
// Входы собираем из файловой системы: dev-сервер отдаёт любой .html, а без
// входа в rollupOptions vite молча не кладёт страницу в dist.
const pages = Object.fromEntries(
  readdirSync(root)
    .filter((file) => file.endsWith(".html"))
    .map((file) => [file.replace(/\.html$/, ""), resolve(root, file)]),
);

export default defineConfig({
  build: {
    rollupOptions: { input: pages },
  },
});
