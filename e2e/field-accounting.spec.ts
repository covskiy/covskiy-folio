import { test, expect } from "@playwright/test";
import { assertArrival, assertConsoleClean, captureConsole, gotoHome } from "./helpers";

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
        await expect(images).toHaveCount(4);
        // hero — фото-обложка, за ним три векторные реконструкции
        for (const image of await images.all()) {
          await image.scrollIntoViewIfNeeded();
          await expect
            .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
            .toBeGreaterThan(0);
          await expect(image).toHaveAttribute("alt", /.+/);
        }
        for (const name of ["assignments", "inspection", "sync"]) {
          await expect(page.locator(`.case-image[src$="/${name}.svg"]`)).toHaveCount(1);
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

test("Когда открыты личные проекты — их годы и галереи сохранены", async ({ page }) => {
  captureConsole(page);

  await test.step("Given: остальные кейсы используют общий генератор", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
  });

  await test.step("When: открываем каждый из остальных кейсов", async () => {
    // Число галерейных кадров у каждого кейса своё: у «Живой сайт» три
    // кадра, у кейса справки — четыре (галерея дополнена скриншотами).
    for (const [id, year, figures] of [
      ["this-site", "2026", 3],
      ["telegram-bot", "2026", 4],
    ] as const) {
      await page.goto(`/works/${id}.html`);
      await expect(page.locator(".case-table")).toContainText(year);
      await expect(page.locator(".case-fig")).toHaveCount(figures);
      await assertConsoleClean(page);
    }
  });

  await test.step("Then: следующий проект после кейса справки — Живой сайт", async () => {
    // Цепочка кейсов: Полевой учёт → Печатный конвейер → Нейрочат → Живой сайт.
    await expect(page.locator(".case-next-link")).toHaveText("Живой сайт");
  });
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
  { width: 320, height: 844 },
]) {
  test.describe(`Печатный конвейер — ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test("Когда открыт кейс — факты рассылки и три слайда доступны", async ({ page }) => {
      captureConsole(page);

      await test.step("Given: открыта страница печатного конвейера", async () => {
        await page.goto("/works/print-pipeline.html");
      });

      await test.step("When: загружены описание и галерея", async () => {
        await expect(page.locator(".case-title")).toHaveText(
          "Печатный конвейер: от квитанции до конверта",
        );
        await expect(page.locator(".case-info h2")).toHaveText([
          "Задача",
          "Решение",
          "Мой вклад",
          "Результат",
        ]);
        await expect(page.locator(".case-table")).not.toContainText("Год");
        await expect(page.locator(".case-scope")).toContainText("SQL-запросы");
        await expect(page.locator(".case-copy")).toContainText("Линейные штрихкоды");
        await expect(page.locator(".case-copy")).toContainText("двух дней вместо полутора недель");
        await expect(page.locator(".case-copy")).not.toContainText("QR");
      });

      await test.step("Then: слайды загружаются, WebP без PNG-фолбэка", async () => {
        await expect(page.locator(".case-fig")).toHaveCount(3);
        await expect(page.locator('.case-fig[data-case-figure="pending"]')).toHaveCount(0);
        await expect(page.locator(".case-caption")).toHaveCount(3);
        const mobile = viewport.width < 768;
        const images = page.locator(".case-image");
        await expect(images).toHaveCount(3);
        for (const image of await images.all()) {
          await image.scrollIntoViewIfNeeded();
          await expect
            .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
            .toBeGreaterThan(0);
          await expect(image).toHaveAttribute("alt", /.+/);
          // src — PNG-фолбэк по контракту; реальный выбор источника — currentSrc
          expect(await image.evaluate((el: HTMLImageElement) => el.currentSrc)).not.toMatch(
            /\.png$/,
          );
        }
        // hero: портретный кроп на мобиле, мастер 4:3 на десктопе
        expect(await images.nth(0).evaluate((el: HTMLImageElement) => el.currentSrc)).toMatch(
          mobile ? /envelop-cover-\d+\.webp$/ : /envelop-card-\d+\.webp$/,
        );
        // разметка листа: сноски сверху на мобиле, справа на десктопе
        expect(await images.nth(1).evaluate((el: HTMLImageElement) => el.currentSrc)).toMatch(
          mobile ? /Envelop-page-1-mobile\.svg$/ : /Envelop-page-1-desktop\.svg$/,
        );
        expect(await images.nth(2).evaluate((el: HTMLImageElement) => el.currentSrc)).toMatch(
          mobile ? /Envelop-page-2-mobile\.svg$/ : /Envelop-page-2-desktop\.svg$/,
        );
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        expect(
          await page.locator(".case-page").evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        await assertConsoleClean(page);
      });
    });
  });
}

test("Когда возвращаемся из конвейера — карточка без года, описание без QR", async ({ page }) => {
  captureConsole(page);

  await test.step("Given: открыт печатный конвейер", async () => {
    await page.goto("/works/print-pipeline.html");
  });

  await test.step("When: нажимаем Назад", async () => {
    await page.locator("[data-work-detail-back]").click();
    await assertArrival(page, "/works");
  });

  await test.step("Then: карточка и метаописание используют подтверждённые факты", async () => {
    const card = page.locator("[data-works-card]").nth(1);
    await expect(card.locator(".works-card-cat")).toHaveText("Автоматизация");
    await expect(card.locator("h2")).toHaveText("Печатный конвейер: от квитанции до конверта");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /пакетная рассылка со штрихкодами/,
    );
    await assertConsoleClean(page);
  });
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
  { width: 320, height: 844 },
]) {
  test.describe(`Избранные работы home — ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test("Когда открыты избранные работы — каталог отделён от двух кейсов", async ({ page }) => {
      captureConsole(page);
      const section = page.locator('[data-section="home-works"]');
      const list = section.locator("[data-work-list]");
      const catalog = section.locator(".work-more");

      await test.step("Given: главная готова, второй экран открыт", async () => {
        await gotoHome(page);
        await expect(page.locator("[data-menu-toggle]")).toBeEnabled();
        await page.evaluate(() => {
          const panel = document.querySelector<HTMLElement>('[data-section="home-works"]')!;
          const track = document.querySelector<HTMLElement>("[data-horizontal-track]")!;
          window.scrollTo(
            0,
            innerWidth >= 768
              ? panel.offsetLeft - track.offsetLeft
              : scrollY + panel.getBoundingClientRect().top,
          );
        });
        await expect
          .poll(() => section.evaluate((el) => Math.abs(el.getBoundingClientRect().left) < 2))
          .toBe(true);
        await expect(list).toHaveAttribute("data-line-ready", "");
        await expect(catalog).toHaveAttribute("data-line-ready", "");
        await page.evaluate(() => document.fonts.ready);
        await expect
          .poll(() =>
            catalog
              .locator("[data-line]")
              .evaluate((el) =>
                Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42),
              ),
          )
          .toBeLessThan(0.01);
      });

      await test.step("When: показаны два кейса и самостоятельный переход в каталог", async () => {
        await expect(list.locator("[data-work-item-text-wrap]")).toHaveText([
          "Полевой учёт",
          "Печатный конвейер",
        ]);
        await expect(section.locator("[data-work-image]")).toHaveCount(2);
        await expect(section.locator('a[href="/works/this-site.html"]')).toHaveCount(0);
        await expect(catalog).toHaveCount(1);
        await expect(catalog).toHaveText("Все работы");
        await expect(catalog).toHaveAttribute("href", "/works.html");
        await expect(list.locator(".work-more")).toHaveCount(0);
        expect(
          await catalog.evaluate((el) => {
            const list = el.parentElement!.querySelector<HTMLElement>("[data-work-list]")!;
            const style = getComputedStyle(el);
            const line = el.querySelector("[data-line]")!.getBoundingClientRect();
            const arrow = el.querySelector("svg")!.getBoundingClientRect();
            return (
              el.parentElement === list.parentElement &&
              el.getBoundingClientRect().top - list.getBoundingClientRect().bottom >=
                parseFloat(getComputedStyle(el.parentElement!).rowGap) - 1 &&
              style.fontFamily.includes("Onest") &&
              parseFloat(style.fontSize) < parseFloat(getComputedStyle(list).fontSize) &&
              Math.abs(arrow.top + arrow.height / 2 - line.top - line.height / 2) < 1
            );
          }),
        ).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );

        if (viewport.width >= 768) {
          await list.locator('[data-work-item-index="1"]').hover();
          await expect
            .poll(() =>
              section
                .locator('[data-work-image="1"]')
                .evaluate((el) => getComputedStyle(el).opacity),
            )
            .toBe("1");
          await expect
            .poll(() =>
              list
                .locator("[data-work-item-text-wrap]")
                .first()
                .evaluate((el) => getComputedStyle(el).opacity),
            )
            .toBe("0.25");
          await catalog.hover();
          await expect
            .poll(() =>
              list
                .locator("[data-work-item-text-wrap]")
                .first()
                .evaluate((el) => getComputedStyle(el).opacity),
            )
            .toBe("1");
          await expect
            .poll(() =>
              section
                .locator('[data-work-image="1"]')
                .evaluate((el) => getComputedStyle(el).opacity),
            )
            .toBe("0");
        }
      });

      await test.step("Then: после двух кейсов Tab ведёт к каталогу, Enter открывает все работы", async () => {
        await list.locator('[data-work-item-index="1"]').focus();
        await page.keyboard.press("Tab");
        await expect(catalog).toBeFocused();
        await page.keyboard.press("Enter");
        await assertArrival(page, "/works");
        await expect(page.locator("[data-works-card]")).toHaveCount(4);
        await expect(page.locator('[data-works-card] a[href="/works/this-site.html"]')).toHaveCount(
          1,
        );
      });
    });
  });
}
