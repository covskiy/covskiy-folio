import { defineConfig } from "vitest/config";

// Автономный конфиг тестов: vitest.config.ts имеет приоритет над
// vite.config.ts, сборочный конфиг проекта (MPA-входы) тестам не нужен.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
