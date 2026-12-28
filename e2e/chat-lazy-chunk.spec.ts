/** E2E: окно справки — ленивый чанк (tasks/07, шаг 3.8).

    Уровень сборки: во всех JS и CSS сборки, кроме ленивого чанка `chat-window-*`,
    нет ни адреса бота, ни кода окна, ни стилей его компонентов — что страница ни
    грузила до клика, сканер не находит в этом окно справки. Уровень браузера:
    до клика — ни одного запроса к чанку; по клику приходят его JS и CSS, и окно
    появляется уже оформленным (Vite грузит CSS чанка до исполнения его кода).
    Формат кейсов — Given-When-Then через test.step (docs/shared/testing.md §4);
    /api/faq подменён, консоль чистая. */
import { readdirSync, readFileSync } from "node:fs";
import process from "node:process";
import { join, relative } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { assertConsoleClean, captureConsole, dockFaqInvite, gotoHome } from "./helpers";

const DIST = join(process.cwd(), "dist");
const BOOTSTRAP = { ok: true, service: "faq", chips: [{ title: "Услуги" }], help: "Текст помощи" };

// Признаки кода окна: адрес бота по умолчанию и имя его переменной (chat-api.ts),
// разметка окна (chat-window.ts). Всё это живёт только в ленивом чанке.
const WINDOW_MARKERS = ["api/faq", "VITE_BOT_ENDPOINT", "data-faq-window"];
// Селекторы компонентов окна (chat-window.css); общий токен причала
// `.faq-invite,.faq-window{--faq-dock-right}` остаётся в основном CSS.
const WINDOW_CSS = /\.faq-window-(?:head|action|input|log|msg|chip|send|composer)/;

const ASSETS = join(DIST, "assets");
const isLazy = (name: string): boolean => name.startsWith("chat-window-");
const read = (name: string): string => readFileSync(join(ASSETS, name), "utf8");

/** JS и CSS сборки, кроме ленивого чанка окна. */
function otherAssets(): string[] {
  return readdirSync(ASSETS)
    .filter((name) => /\.(js|css)$/.test(name) && !isLazy(name))
    .sort();
}

const isChunkRequest = (url: string): boolean => /\/assets\/chat-window-/.test(url);

/** Given: главная без заставки, /api/faq подменён, слушатель запросов с начала. */
const givenHome = async (page: Page): Promise<string[]> => {
  captureConsole(page);
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  await page.route("**/api/faq", (route) =>
    route.request().method() !== "POST"
      ? route.fulfill({ json: BOOTSTRAP })
      : route.fulfill({ json: { ok: true, text: "Ответ справки", mode: "llm" } }),
  );
  await gotoHome(page);
  await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });
  return urls;
};

test("Когда сборка разложена — адрес бота, код и стили окна живут только в ленивом чанке", async () => {
  await test.step("Given: собранный dist", () => {
    expect(readdirSync(DIST)).toContain("index.html");
    expect(otherAssets().length).toBeGreaterThan(0);
  });

  await test.step("Then: во всех прочих JS и CSS нет адреса бота, разметки и стилей окна", () => {
    for (const name of otherAssets()) {
      const code = read(name);
      if (name.endsWith(".js")) {
        for (const marker of WINDOW_MARKERS) expect(code, name).not.toContain(marker);
      } else {
        expect(code, name).not.toMatch(WINDOW_CSS);
      }
    }
  });

  await test.step("Then: ленивый чанк существует и несёт адрес бота, код и стили окна", () => {
    const lazy = readdirSync(ASSETS).filter(isLazy);
    const lazyJs = lazy.find((name) => name.endsWith(".js")) ?? "";
    const lazyCss = lazy.find((name) => name.endsWith(".css")) ?? "";
    expect(lazyJs, "нет ленивого JS-чанка окна").not.toBe("");
    expect(lazyCss, "нет CSS ленивого чанка окна").not.toBe("");

    const js = read(lazyJs);
    for (const marker of WINDOW_MARKERS) expect(js).toContain(marker);
    expect(read(lazyCss)).toMatch(WINDOW_CSS);
  });
});

test("Когда нажали на приглашение — чанк окна приходит по клику и окно сразу оформлено", async ({
  page,
}) => {
  let urls: string[] = [];

  await test.step("Given: главная загружена, приглашение на причале", async () => {
    urls = await givenHome(page);
    await dockFaqInvite(page);
  });

  await test.step("Then: до клика ни одного запроса к чанку окна — ни JS, ни CSS", () => {
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.filter(isChunkRequest)).toEqual([]);
  });

  await test.step("When: клик по приглашению", async () => {
    await page.locator("[data-faq-invite-button]").click();
    await expect(page.locator("[data-faq-window]")).toHaveCount(1);
  });

  await test.step("Then: запрошены JS и CSS чанка окна", () => {
    const chunk = urls
      .filter(isChunkRequest)
      .map((url) => relative("/assets", new URL(url).pathname));
    expect(chunk).toEqual(expect.arrayContaining([expect.stringMatching(/^chat-window-.*\.js$/)]));
    expect(chunk).toEqual(expect.arrayContaining([expect.stringMatching(/^chat-window-.*\.css$/)]));
  });

  await test.step("Then: окно оформлено с первого кадра — стили чанка применены", async () => {
    // CSS чанка приходят раньше кода чанка (preload-хелпер Vite ждёт загрузку
    // <link>), поэтому в момент, когда окно появилось, его таблица уже в документе.
    const styled = await page.evaluate(() => {
      const link = document.querySelector<HTMLLinkElement>(
        'link[rel="stylesheet"][href*="chat-window-"]',
      );
      const windowEl = document.querySelector<HTMLElement>("[data-faq-window]");
      return (
        Boolean(link?.sheet) && windowEl !== null && getComputedStyle(windowEl).position === "fixed"
      );
    });
    expect(styled).toBe(true);
  });

  await assertConsoleClean(page);
});
