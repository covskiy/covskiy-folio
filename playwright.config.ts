import { defineConfig } from "@playwright/test";

// E2E-конвенции — docs/shared/testing.md §4. Прогон против прод-сборки:
// `npm run test:e2e` собирает dist и поднимает preview (webServer ниже);
// браузер — системный Chrome (channel), каталог playwright-браузеров
// не скачивается (`npx playwright install` не запускать).
export default defineConfig({
  testDir: "e2e",
  testMatch: /\.spec\.ts$/,
  workers: 1,
  fullyParallel: false,
  reporter: "list",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: "npm run preview -- --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true,
    timeout: 60_000,
  },
  outputDir: "test-results",
});
