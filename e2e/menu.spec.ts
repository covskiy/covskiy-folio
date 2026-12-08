/** E2E каталога «Меню» — docs/shared/testing.md §5 (таблица «Меню»).
    Базовая страница сценариев — /works.html (гейт открыт сразу,
    маршрут /works → шторка rgb(237, 234, 230)).
    Формат кейсов — Given-When-Then через test.step; ожидания —
    auto-waiting/expect.poll; waitForTimeout — только для позиционирования
    ввода во времени (клик «на N мс раскрытия»), такие места помечены. */
import { test, expect, type Page } from "@playwright/test";
import {
  ROUTE_COLORS,
  assertArrival,
  assertConsoleClean,
  captureConsole,
  clickNavItem,
  gotoHome,
  navItem,
  openMenu,
  pathOf,
} from "./helpers";

const BASE = "/works.html";

/** Метка «страница не перезагружалась» в window: навигация (reload или
    assign) создаёт новый документ и метку теряет. */
const setNoReloadFlag = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as Record<string, unknown>).__e2eSameDoc = true;
  });

const expectNoReload = (page: Page) =>
  page.evaluate(() => (window as unknown as Record<string, unknown>).__e2eSameDoc === true);

test.describe("Полноэкранное меню", () => {
  test("Когда клик по пункту после конца анимации раскрытия — шторка маршрута ведёт на /about", async ({
    page,
  }) => {
    captureConsole(page);

    await test.step("Given: страница /works, меню открыто и доиграло раскрытие", async () => {
      await page.goto(BASE);
      await openMenu(page);
      // позиционирование ввода, не ожидание: клик ПОСЛЕ конца анимации
      // раскрытия (0.88 s) — берём с запасом
      await page.waitForTimeout(1500);
    });

    await test.step("When: клик по пункту «Обо мне»", async () => {
      await clickNavItem(page, "/about.html");
    });

    await test.step("Then: шторка цвета /about набирает opacity 0→1, переход случается", async () => {
      const curtain = page.locator("[data-page-transition]");
      await expect
        .poll(async () => curtain.evaluate((el) => getComputedStyle(el).backgroundColor))
        .toBe(ROUTE_COLORS["/about"]);
      // шторка в движении: opacity уже больше 0 (доедает до 1 к переходу)
      await expect
        .poll(async () => curtain.evaluate((el) => parseFloat(getComputedStyle(el).opacity)))
        .toBeGreaterThan(0);
      await assertArrival(page, "/about");
    });

    await assertConsoleClean(page);
  });

  for (const openMs of [100, 300, 800]) {
    test(`Когда клик по пункту на ${openMs} мс раскрытия — поток перехода тот же`, async ({
      page,
    }) => {
      captureConsole(page);

      await test.step("Given: страница /works, меню раскрыто", async () => {
        await page.goto(BASE);
        await openMenu(page);
      });

      await test.step(`When: клик по «Обо мне» на ${openMs} мс раскрытия`, async () => {
        // позиционирование ввода во времени: поймать момент анимации
        // (точно 100 мс не проверяем — это не ассерт, а настройка клика)
        await page.waitForTimeout(openMs);
        await clickNavItem(page, "/about.html");
      });

      await test.step("Then: переход на /about, прибытие чистое", async () => {
        await assertArrival(page, "/about");
      });

      await assertConsoleClean(page);
    });
  }

  test("Когда клик бургером под набирающей шторкой — pendingNav игнорирует ввод, переход случается", async ({
    page,
  }) => {
    captureConsole(page);

    await test.step("Given: страница /works, меню раскрыто", async () => {
      await page.goto(BASE);
      await openMenu(page);
    });

    await test.step("When: клик по «Обо мне» на ~200 мс, ещё через ~300 мс — клик по бургеру", async () => {
      // позиционирование ввода: клик в начале раскрытия и ввод меню
      // ПОД шторкой (pendingNav уже зафиксирован)
      await page.waitForTimeout(200);
      await clickNavItem(page, "/about.html");
      await page.waitForTimeout(300);
      await page.click("[data-menu-toggle]");
    });

    await test.step("Then: переход всё равно случается, шторка не зависает", async () => {
      await assertArrival(page, "/about");
    });

    await assertConsoleClean(page);
  });

  test("Когда клик по активному пункту («Работы») во время раскрытия — меню закрывается, без перехода", async ({
    page,
  }) => {
    captureConsole(page);

    await test.step("Given: страница /works, меню раскрыто", async () => {
      await page.goto(BASE);
      await openMenu(page);
      // позиционирование ввода: клик посреди раскрытия
      await page.waitForTimeout(300);
    });

    await test.step("When: клик по пункту текущей страницы", async () => {
      await setNoReloadFlag(page);
      await clickNavItem(page, "/works.html");
    });

    await test.step("Then: меню закрылось, pathname не менялся, reload не случился", async () => {
      const toggle = page.locator("[data-menu-toggle]");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("[data-menu]")).not.toHaveAttribute("open", "");
      expect(pathOf(page)).toBe("/works");
      expect(await expectNoReload(page)).toBe(true);
    });

    await assertConsoleClean(page);
  });

  test("Когда Escape во время раскрытия — меню закрывается, без перехода", async ({ page }) => {
    captureConsole(page);

    await test.step("Given: страница /works, меню раскрыто", async () => {
      await page.goto(BASE);
      await openMenu(page);
      // позиционирование ввода: Escape посреди раскрытия
      await page.waitForTimeout(300);
    });

    await test.step("When: нажатие Escape", async () => {
      await setNoReloadFlag(page);
      await page.keyboard.press("Escape");
    });

    await test.step("Then: меню закрылось, страница та же", async () => {
      await expect(page.locator("[data-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("[data-menu]")).not.toHaveAttribute("open", "");
      expect(pathOf(page)).toBe("/works");
      expect(await expectNoReload(page)).toBe(true);
    });

    await assertConsoleClean(page);
  });

  test("Когда клик Close во время раскрытия — меню закрывается, без перехода", async ({ page }) => {
    captureConsole(page);

    await test.step("Given: страница /works, меню раскрыто", async () => {
      await page.goto(BASE);
      await openMenu(page);
      // позиционирование ввода: Close посреди раскрытия
      await page.waitForTimeout(300);
    });

    await test.step("When: клик по кнопке Close", async () => {
      await setNoReloadFlag(page);
      await page.click("[data-menu-close]");
    });

    await test.step("Then: меню закрылось, страница та же", async () => {
      await expect(page.locator("[data-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("[data-menu]")).not.toHaveAttribute("open", "");
      expect(pathOf(page)).toBe("/works");
      expect(await expectNoReload(page)).toBe(true);
    });

    await assertConsoleClean(page);
  });

  test("Когда два быстрых клика по бургеру — busy-guard держит, меню работает", async ({
    page,
  }) => {
    captureConsole(page);

    await test.step("Given: страница /works, меню закрыто", async () => {
      await page.goto(BASE);
    });

    await test.step("When: двойной клик по бургеру (второй через ~100 мс)", async () => {
      await page.click("[data-menu-toggle]");
      // позиционирование ввода: второй клик в момент busy-guard'а
      await page.waitForTimeout(100);
      await page.click("[data-menu-toggle]");
    });

    await test.step("Then: меню осталось открытым", async () => {
      await expect(page.locator("[data-menu-toggle]")).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator("[data-menu]")).toHaveAttribute("open", "");
    });

    await test.step("Then: после конца анимации обычный тоггл закрывает меню", async () => {
      // позиционирование ввода: дождаться конца таймлайна раскрытия
      // (0.88 s) и снятия busy, с запасом
      await page.waitForTimeout(2000);
      await page.click("[data-menu-toggle]");
      await expect(page.locator("[data-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
    });

    await assertConsoleClean(page);
  });

  test("Когда home с пропущенной заставкой — бургер снимает disabled по интро, меню открывается", async ({
    page,
  }) => {
    captureConsole(page);
    const toggle = page.locator("[data-menu-toggle]");

    await test.step("Given: home без заставки (?splash=0), бургер disabled в разметке", async () => {
      await gotoHome(page);
      await expect(toggle).toBeDisabled();
    });

    await test.step("When: интро доезжает (intro-done → page-ready)", async () => {
      await expect(toggle).toBeEnabled({ timeout: 5_000 });
    });

    await test.step("Then: меню открывается", async () => {
      await openMenu(page);
      await expect(navItem(page, "/about.html")).toBeVisible();
    });

    await assertConsoleClean(page);
  });
});
