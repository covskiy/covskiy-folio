import { defineConfig } from "vitest/config";

// Автономный конфиг тестов: vitest.config.ts имеет приоритет над
// vite.config.ts, сборочный конфиг проекта (MPA-входы) тестам не нужен.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "bot/tests/**/*.test.ts", "gas/tests/**/*.test.ts"],
    environment: "node",
    // jsdom не умеет window.matchMedia, а gsap при registerPlugin(ScrollTrigger)
    // читает его через gsap.matchMedia() — регистрация плагина падала в
    // тестах на модулях, тянущих ScrollTrigger. Стаб отвечает «не сматчено»:
    // тестам, зависящим от брейкпоинтов, устраивают свои моки.
    setupFiles: ["src/test/window-match-media.ts"],
  },
});
