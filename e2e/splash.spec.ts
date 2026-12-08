/** E2E вступительной заставки home — docs/shared/testing.md §4 (управление
    только URL-параметрами ?splash=0 / ?splash=1) и сценарий повторного
    визита §5. Каждый тест — свежая страница: sessionStorage у неё свой.
    «Скрыт с первого кадра» проверяется probe'ом с document_start:
    addInitScript на каждом rAF фиксирует в window флаг «оверлей
    когда-либо был видим» (display !== "none" && opacity > 0) — после
    загрузки флаг читается. Пробовать атрибут html[data-splash="skip"]
    нельзя: он транзиентный (~6 мс, снимается boot'ом) — ассертуем
    только видимость оверлея. */
import { test, expect, type Page } from "@playwright/test";
import { assertConsoleClean, captureConsole } from "./helpers";

/** Probe первого кадра: ставится до любого скрипта страницы. */
const installSplashProbe = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__splashEverVisible = false;
    const tick = (): void => {
      const el = document.querySelector<HTMLElement>("[data-intro-splash]");
      if (el) {
        const cs = getComputedStyle(el);
        if (cs.display !== "none" && parseFloat(cs.opacity) > 0) {
          w.__splashEverVisible = true;
          return;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
};

/** Флаг probe'а: оверлей когда-либо был видим (в этом документе). */
const splashEverVisible = (page: Page): Promise<boolean> =>
  page.evaluate(() => (window as unknown as Record<string, unknown>).__splashEverVisible === true);

test.describe("Вступительная заставка (home)", () => {
  test("Когда ?splash=0 — оверлей скрыт с первого кадра, бургер снимается по интро", async ({
    page,
  }) => {
    captureConsole(page);
    const toggle = page.locator("[data-menu-toggle]");

    await test.step("Given: home с принудительным пропуском заставки, probe с document_start", async () => {
      await installSplashProbe(page);
      await page.goto("/?splash=0");
    });

    await test.step("Then: оверлей ни в одном кадре не был видим", async () => {
      expect(await splashEverVisible(page)).toBe(false);
    });

    await test.step("Then: бургер disabled снят в пределах 5 с, меню открывается", async () => {
      await expect(toggle).toBeEnabled({ timeout: 5_000 });
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
    });

    await assertConsoleClean(page);
  });

  test("Когда ?splash=1 — оверлей играет и снят в пределах watchdog-бюджета", async ({ page }) => {
    captureConsole(page);
    const overlay = page.locator("[data-intro-splash]");
    const toggle = page.locator("[data-menu-toggle]");

    await test.step("Given: home с принудительным показом заставки, probe с document_start", async () => {
      await installSplashProbe(page);
      await page.goto("/?splash=1");
    });

    await test.step("Then: оверлей виден с начала", async () => {
      await expect(overlay).toBeVisible();
      expect(await splashEverVisible(page)).toBe(true);
    });

    await test.step("Then: оверлей снят к ~9 с (бюджет WATCHDOG_MS)", async () => {
      await expect
        .poll(async () => overlay.evaluate((el) => getComputedStyle(el).display), {
          timeout: 9_000,
        })
        .toBe("none");
    });

    await test.step("Then: бургер enabled", async () => {
      await expect(toggle).toBeEnabled({ timeout: 10_000 });
    });

    await assertConsoleClean(page);
  });

  test("Когда повторный визит — reload на / без параметра, заставки нет", async ({ page }) => {
    captureConsole(page);
    const toggle = page.locator("[data-menu-toggle]");

    await test.step("Given: home с ?splash=0 — флаг сессии проставлен", async () => {
      await installSplashProbe(page);
      await page.goto("/?splash=0");
      await expect(toggle).toBeEnabled({ timeout: 5_000 });
    });

    await test.step("When: переход на / и reload (probe перезапускается в новом документе)", async () => {
      await page.goto("/");
      await page.reload();
    });

    await test.step("Then: оверлей ни в одном кадре не был видим, бургер enabled в пределах 5 с", async () => {
      // атрибут data-splash="skip" транзиентный (~6 мс) — не ассертуем его,
      // только факт «оверлей не показывался»
      expect(await splashEverVisible(page)).toBe(false);
      await expect(toggle).toBeEnabled({ timeout: 5_000 });
    });

    await assertConsoleClean(page);
  });
});
