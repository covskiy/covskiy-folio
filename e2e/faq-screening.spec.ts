/** E2E-скрининг окна справки: до первого клика страница не выглядит как
    форма сбора данных — ни <form>, ни <input>, ни <textarea> в DOM, ни одного
    запроса к /api, ни записей в localStorage; после клика допустимы только
    запросы к /api/faq, а в смонтированной секции нет <form> и у поля нет
    атрибута name. Формат кейсов — Given-When-Then через test.step
    (docs/shared/testing.md §4).

    Прогон против build + preview; /api/faq подменён через page.route —
    тесты не ходят в сеть, консоль остаётся чистой. */
import { expect, test, type Page } from "@playwright/test";
import { assertConsoleClean, captureConsole, gotoHome } from "./helpers";

const BOOTSTRAP = {
  ok: true,
  service: "faq",
  chips: [{ title: "Услуги" }],
  help: "Текст помощи",
};

/** Пути запросов страницы: только same-origin, до клика — без /api. */
const pathsOf = (urls: string[]): string[] => urls.map((url) => new URL(url).pathname);

/** Given: чистая загрузка главной страницы, /api/faq подменён. */
const givenHome = async (page: Page): Promise<void> => {
  captureConsole(page);
  await page.route("**/api/faq", (route) =>
    route.request().method() !== "POST"
      ? route.fulfill({ json: BOOTSTRAP })
      : route.fulfill({ json: { ok: true, text: "Ответ справки", mode: "llm" } }),
  );
  await gotoHome(page);
  // бургер включается гейтом page-ready (конец интро) — к этому моменту
  // приглашение обогащено, а окно справки ещё не смонтировано
  await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });
  await expect(page.locator("[data-faq-invite]")).toHaveCount(1);
};

/** Given: приглашение въехало на причал Главы II (главная, десктоп 1440×900) —
    клик по нему должен быть настоящим, а не вызовом обработчика. */
const givenInviteOnDock = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-section="home-works"]')!;
    const track = document.querySelector<HTMLElement>("[data-horizontal-track]")!;
    window.scrollTo(0, panel.offsetLeft - track.offsetLeft);
  });
  await expect
    .poll(
      async () => {
        const box = await page.locator("[data-faq-invite]").boundingBox();
        return box ? [Math.round(box.x + box.width), Math.round(box.y)] : null;
      },
      { timeout: 5_000 },
    )
    .toEqual([1250, 864]);
};

test("Когда главная загружена — до клика нет формы, поля, запросов к /api и localStorage", async ({
  page,
}) => {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));

  await test.step("Given: чистая загрузка главной страницы", async () => {
    await givenHome(page);
  });

  await test.step("Then: все запросы — same-origin, ни одного /api", async () => {
    const origin = new URL(page.url()).origin;
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(new URL(url).origin).toBe(origin);
    expect(pathsOf(urls).filter((path) => path.startsWith("/api"))).toEqual([]);
  });

  await test.step("Then: окна справки в DOM нет — ни поля, ни формы", async () => {
    await expect(page.locator("[data-faq-window]")).toHaveCount(0);
    await expect(page.locator("[data-faq-window-input]")).toHaveCount(0);
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.locator("input")).toHaveCount(0);
    await expect(page.locator("textarea")).toHaveCount(0);
  });

  await test.step("Then: в разметке нет botCovskiy, localStorage пуст", async () => {
    expect(await page.content()).not.toContain("botCovskiy");
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });

  await assertConsoleClean(page);
});

test("Когда кликнули по приглашению — секция смонтирована, запросы только к /api/faq", async ({
  page,
}) => {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));

  await test.step("Given: главная страница загружена, приглашение на причале", async () => {
    await givenHome(page);
    await givenInviteOnDock(page);
  });

  await test.step("When: клик по приглашению", async () => {
    await page.locator("[data-faq-invite-button]").click();
    await expect(page.locator("[data-faq-window]")).toHaveCount(1);
  });

  await test.step("Then: допустимые запросы — только /api/faq", async () => {
    await expect
      .poll(() => pathsOf(urls).filter((path) => path.startsWith("/api")))
      .not.toEqual([]);
    for (const path of pathsOf(urls).filter((path) => path.startsWith("/api"))) {
      expect(path).toBe("/api/faq");
    }
  });

  await test.step("Then: в секции нет <form>, у поля нет name", async () => {
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.locator("[data-faq-window] form")).toHaveCount(0);
    const input = page.locator("[data-faq-window-input]");
    await expect(input).toHaveCount(1);
    expect(await input.getAttribute("name")).toBeNull();
    await expect(page.locator("[data-faq-window-send]")).toHaveAttribute("type", "button");
  });

  await assertConsoleClean(page);
});
