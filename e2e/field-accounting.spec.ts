import { test, expect } from "@playwright/test";
import { assertArrival, assertConsoleClean, captureConsole } from "./helpers";

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
]) {
  test.describe(`Полевой учёт — ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test("Когда открыт кейс — текст без года и четыре слайда доступны", async ({ page }) => {
      captureConsole(page);

      await test.step("Given: открыта страница кейса", async () => {
        await page.goto("/works/meter-reading.html");
      });

      await test.step("When: загружены текст и галерея", async () => {
        await expect(page.locator(".case-title")).toHaveText("Полевой учёт");
        await expect(page.locator(".case-info h2")).toHaveText([
          "Задача",
          "Решение",
          "Мой вклад",
          "Результат",
        ]);
        await expect(page.locator(".case-table")).not.toContainText("Год");
        await expect(page.locator(".case-fig")).toHaveCount(4);
      });

      await test.step("Then: реконструкции загружаются и не обрезаются по горизонтали", async () => {
        const images = page.locator(".case-image");
        await expect(images).toHaveCount(3);
        for (const image of await images.all()) {
          await image.scrollIntoViewIfNeeded();
          await expect
            .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
            .toBe(1200);
          await expect(image).toHaveAttribute("alt", /.+/);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        expect(
          await page.locator(".case-page").evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        await expect(page.locator(".case-caption")).toHaveCount(4);
        await assertConsoleClean(page);
      });
    });
  });
}

test("Когда возвращаемся из кейса — карточка использует новое название без года", async ({
  page,
}) => {
  captureConsole(page);

  await test.step("Given: открыт Полевой учёт", async () => {
    await page.goto("/works/meter-reading.html");
  });

  await test.step("When: нажимаем Назад", async () => {
    await page.locator("[data-work-detail-back]").click();
    await assertArrival(page, "/works");
  });

  await test.step("Then: название и категория карточки согласованы с кейсом", async () => {
    const card = page.locator("[data-works-card]").first();
    await expect(card.locator("h2")).toHaveText("Полевой учёт");
    await expect(card.locator(".works-card-cat")).toHaveText("Мобильные решения");
  });
});

test("Когда открыты остальные кейсы — их годы и галереи сохранены", async ({ page }) => {
  captureConsole(page);

  await test.step("Given: остальные кейсы используют общий генератор", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  await test.step("When: открываем каждый из остальных кейсов", async () => {
    for (const [id, year] of [
      ["print-pipeline", "2018–2019"],
      ["this-site", "2026"],
      ["telegram-bot", "2026"],
    ]) {
      await page.goto(`/works/${id}.html`);
      await expect(page.locator(".case-table")).toContainText(year);
      await expect(page.locator(".case-fig")).toHaveCount(3);
      await assertConsoleClean(page);
    }
  });

  await test.step("Then: следующий проект бота назван Полевой учёт", async () => {
    await expect(page.locator(".case-next-link")).toHaveText("Полевой учёт");
  });
});
