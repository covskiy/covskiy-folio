/** E2E якоря «Контакты» (/#contact) — docs/shared/testing.md §5.
    Три сценария: прямой заход по ссылке с хешем, клик пункта меню на home
    и переход со страницы кейса (works/*.html) на футер контактов works.
    Цель на home — слайд контактов горизонтальной истории (левый край прижат
    к вьюпорту, скролл пина = pinStart + panel.offsetLeft − track.offsetLeft),
    на works — вертикальный футер, доставляет нативный fragment-прыжок.
    Формат кейсов — Given-When-Then через test.step; waitForTimeout — только
    для позиционирования ввода во времени, места помечены. */
import { test, expect, type Page } from "@playwright/test";
import {
  assertArrival,
  assertConsoleClean,
  captureConsole,
  clickNavItem,
  gotoHome,
  navItem,
  openMenu,
} from "./helpers";

/** Состояние arrival: 0 — приехали (скролл внутри пина и панель контактов
    прижата к левому краю), 1 — ещё нет. Пара условий обязательна вместе:
    до сборки пина документ 100vh и y всегда 0, а у скрытой панели (до
    reveal'а) rect нулевой — left < 2 выполняется и вне цели. */
const arrivalDone = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const r = document.getElementById("contact")!.getBoundingClientRect();
    return window.scrollY > 1000 && r.left < 2 ? 0 : 1;
  });

const arrivalState = (page: Page): Promise<{ y: number; left: number }> =>
  page.evaluate(() => ({
    y: window.scrollY,
    left: document.getElementById("contact")!.getBoundingClientRect().left,
  }));

const scrollY = (page: Page): Promise<number> => page.evaluate(() => window.scrollY);

test.describe("Якорь /#contact на home", () => {
  test("Прямой заход по ссылке — после интро страница на слайде контактов и не сбрасывается", async ({
    page,
  }) => {
    captureConsole(page);

    await test.step("Given: home открыт прямой ссылкой с хешем контактов", async () => {
      await page.goto("/?splash=0#contact");
      // нативный fragment-прыжок по цели внутри transformed-контейнера пина
      // не может прицелиться — стартуем с нуля, ведёт программный arrival
      expect(await scrollY(page)).toBe(0);
    });

    await test.step("When: интро доигрывает, arrival ведёт прогон к контактам", async () => {
      // интро (~2 s) + прогон 1.6 s — с запасом
      await expect.poll(() => arrivalDone(page), { timeout: 15_000 }).toBe(0);
    });

    await test.step("Then: позиция держится — сброса на hero нет", async () => {
      const arrived = await arrivalState(page);
      // позиционирование во времени: отрицательный ассерт «сброса» —
      // выжидаем за пределы любых отложенных прыжков и перепроверяем
      await page.waitForTimeout(2000);
      const settled = await arrivalState(page);
      expect(Math.abs(settled.left - arrived.left)).toBeLessThan(2);
      expect(Math.abs(settled.y - arrived.y)).toBeLessThan(4);
      expect(settled.y).toBeGreaterThan(1000);
    });

    await test.step("Then: пункт «Контакты» подсвечен (aria-current по хешу)", async () => {
      await expect(navItem(page, "/#contact")).toHaveAttribute("aria-current", "page");
    });

    await assertConsoleClean(page);
  });

  test("Клик «Контакты» в меню на home — горизонтальный прогон к слайду, без перезагрузки", async ({
    page,
  }) => {
    captureConsole(page);

    await test.step("Given: home, интро доиграло, меню открыто", async () => {
      await gotoHome(page);
      // бургер включается гейтом page-ready (конец интро)
      await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });
      await openMenu(page);
      // позиционирование ввода: клик после конца анимации раскрытия (0.88 s)
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        (window as unknown as Record<string, unknown>).__e2eSameDoc = true;
      });
    });

    await test.step("When: клик по пункту «Контакты»", async () => {
      await clickNavItem(page, "/#contact");
    });

    await test.step("Then: прогон довёл до слайда контактов, хеш зафиксирован", async () => {
      await expect.poll(() => arrivalDone(page), { timeout: 10_000 }).toBe(0);
      expect(new URL(page.url()).hash).toBe("#contact");
      expect(
        await page.evaluate(() => (window as unknown as Record<string, unknown>).__e2eSameDoc),
      ).toBe(true);
    });

    await assertConsoleClean(page);
  });

  test("Кейс works/*.html: «Контакты» ведёт переходом на футер контактов /works", async ({
    page,
  }) => {
    captureConsole(page);

    /** Футер контактов виден во вьюпорте (нативный fragment-прыжок довёл). */
    const footerInView = (): Promise<boolean> =>
      page.evaluate(() => {
        const r = document.getElementById("contact")!.getBoundingClientRect();
        return window.scrollY > 0 && r.top < window.innerHeight && r.bottom > 0;
      });

    await test.step("Given: страница кейса, меню раскрыто", async () => {
      await page.goto("/works/meter-reading.html");
      // на внутренних страницах гейт открыт сразу — бургер включён
      await openMenu(page);
      // позиционирование ввода: клик после конца анимации раскрытия (0.88 s)
      await page.waitForTimeout(1500);
    });

    await test.step("When: клик по пункту «Контакты»", async () => {
      await clickNavItem(page, "/works.html#contact");
    });

    await test.step("Then: шторка привела на /works#contact, футер в вьюпорте", async () => {
      await assertArrival(page, "/works");
      expect(new URL(page.url()).hash).toBe("#contact");
      // нативный fragment-скролл на вертикальной странице доставляет к футеру
      await expect.poll(footerInView, { timeout: 5_000 }).toBe(true);
    });

    await assertConsoleClean(page);
  });
});
