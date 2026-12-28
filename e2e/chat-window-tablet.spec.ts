/** E2E окна чата на планшете: экранная клавиатура (1024×768, тач) —
    docs/shared/testing.md §5.
    Клавиатуру эмулировать нельзя: вместо неё — подмена чисел VisualViewport
    (init-скрипт): модуль читает height/offsetTop/scale и слушает resize и
    scroll, кейсы задают числа и диспетчируют событие. Поведение браузера
    (Safari на iPad, Chrome на Android) проверяется на устройстве; здесь —
    геометрия окна и порядок состояний.
    Прогон против build + preview; /api/faq подменён (helpers.ts). */
import { expect, test, type Page } from "@playwright/test";
import { assertConsoleClean, captureConsole, gotoHome, warmFaqWindow } from "./helpers";

test.use({
  viewport: { width: 1024, height: 768 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

/** Планшет 1024×768 в ландшафте: единица масштаба 1024/144. */
const UNIT = 1024 / 144;
const WIN_W = 38 * UNIT;
const WIN_H = 52 * UNIT;
const WIN_TOP = 768 - WIN_H;
const WIN_LEFT = 1024 - 19 * UNIT - WIN_W;
/** Воздух над окном, когда оно урезано: 2.4u (KEYBOARD_TOP_GAP_UNITS). */
const TOP_GAP = 2.4 * UNIT;

const BOOTSTRAP = {
  ok: true,
  service: "webchat",
  chips: [{ title: "Услуги" }, { title: "Стоимость" }],
  help: "Текст помощи",
};

/** Ответ, длиннее ленты: сценариям переполнения. */
const LONG_REPLY = "Длинный ответ сервера, который не помещается в ленте. ".repeat(12);

type KeyboardMock = { show(covered: number, pan?: number): void };

/** Подмена VisualViewport: клавиатура перекрывает `covered` px, видимая
    область сдвинута на `pan` (Safari показывает поле). */
const mockKeyboard = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const vv = window.visualViewport!;
    // heights/read-only в DOM-типе: числа задаёт тест, поэтому mutable вид
    const mock = vv as unknown as { height: number; offsetTop: number; scale: number };
    Object.defineProperties(vv, {
      height: { value: window.innerHeight, writable: true, configurable: true },
      offsetTop: { value: 0, writable: true, configurable: true },
      scale: { value: 1, writable: true, configurable: true },
    });
    (window as unknown as { __keyboard: KeyboardMock }).__keyboard = {
      show(covered, pan = 0): void {
        mock.height = window.innerHeight - covered - pan;
        mock.offsetTop = pan;
        vv.dispatchEvent(new Event("resize"));
      },
    };
  });
};

const keyboard = (page: Page, covered: number, pan = 0): Promise<void> =>
  page.evaluate(
    ([c, p]) => (window as unknown as { __keyboard: KeyboardMock }).__keyboard.show(c, p),
    [covered, pan],
  );

/** Прямоугольник окна, null — скрыто или ещё не смонтировано (ленивый монтаж). */
type Box4 = [number, number, number, number];

const winBox = (page: Page): Promise<Box4 | null> =>
  page.evaluate(() => {
    const win = document.querySelector<HTMLElement>("[data-faq-window]");
    if (!win || win.hidden) return null;
    const r = win.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height];
  });

const styleOf = (page: Page): Promise<string> =>
  page.locator("[data-faq-window]").evaluate((win) => win.getAttribute("style") ?? "");

const translateOf = (page: Page): Promise<string> =>
  page.locator("[data-faq-window]").evaluate((win) => getComputedStyle(win).translate);

/** Переменные клавиатуры в inline-стиле окна: после сворачивания GSAP может
    оставить `transform: translate(0px, 0px)`, поэтому проверяем не пустой
    style, а именно отсутствие наших двух переменных (зонд E). */
const keyboardVars = (page: Page): Promise<[string, string]> =>
  page.locator("[data-faq-window]").evaluate((win) => {
    const el = win as HTMLElement;
    return [
      el.style.getPropertyValue("--faq-keyboard-lift"),
      el.style.getPropertyValue("--faq-window-h"),
    ];
  });

const isTyping = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.activeElement?.hasAttribute("data-faq-window-input") === true);

/** Лента на конце диалога. */
const logAtEnd = (page: Page): Promise<boolean> =>
  page
    .locator("[data-faq-window-log]")
    .evaluate((log) => log.scrollTop + log.clientHeight === log.scrollHeight);

/** Ответ, длиннее ленты: сценариям переполнения. */
const askLong = async (page: Page): Promise<void> => {
  await page.locator("[data-faq-window-input]").fill("Вопрос");
  await page.locator("[data-faq-window-input]").press("Enter");
  await expect(page.locator(".faq-window-msg--typing")).toHaveCount(1);
  await expect(page.locator(".faq-window-msg--typing")).toHaveCount(0);
  await expect.poll(() => logAtEnd(page)).toBe(true);
};

/** Given: home с пропущенной заставкой, приглашение на месте, /api/faq подменён,
    история на Главе II — плашка на причале (правый край в 19u от кромки).
    Секция справки ещё не смонтирована: окно появляется по клику. */
const givenHome = async (page: Page): Promise<void> => {
  captureConsole(page);
  await mockKeyboard(page);
  await page.route("**/api/faq", (route) =>
    route.request().method() !== "POST"
      ? route.fulfill({ json: BOOTSTRAP })
      : route.fulfill({ json: { ok: true, text: LONG_REPLY, mode: "llm" } }),
  );
  await gotoHome(page);
  // бургер включается гейтом page-ready (конец интро); там же обогащается
  // приглашение — окно справки ещё не смонтировано
  await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });
  await expect(page.locator("[data-faq-window]")).toHaveCount(0);
  // предусловие тач-ветки: без неё кейсы проверят десктопную
  expect(await page.evaluate(() => matchMedia("(hover: none) and (pointer: coarse)").matches)).toBe(
    true,
  );
  await page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-section="home-works"]')!;
    const track = document.querySelector<HTMLElement>("[data-horizontal-track]")!;
    window.scrollTo(0, panel.offsetLeft - track.offsetLeft);
  });
  await expect
    .poll(async () => {
      const r = await page.locator("[data-faq-invite]").boundingBox();
      return r ? [r.x + r.width, r.y + r.height] : null;
    })
    .toEqual([expect.closeTo(1024 - 19 * UNIT, 1), 768]);
};

/** Открыть окно тапом по приглашению и дождаться конца разворачивания. */
const openWindow = async (page: Page): Promise<void> => {
  await page.tap("[data-faq-invite-button]");
  await expect(page.locator("[data-faq-window]")).toHaveCount(1);
  await expect
    .poll(() => winBox(page))
    .toEqual([
      expect.closeTo(WIN_LEFT, 1),
      expect.closeTo(WIN_TOP, 1),
      expect.closeTo(WIN_W, 1),
      expect.closeTo(WIN_H, 1),
    ]);
};

/** Given: поле в фокусе, клавиатура перекрывает `covered` px. Подъём
    применяется в один кадр: ждём точное значение, без перехода. */
const givenKeyboard = async (page: Page, covered: number): Promise<void> => {
  await page.tap("[data-faq-window-input]");
  await keyboard(page, covered);
  await expect.poll(() => translateOf(page)).toBe(`0px -${covered}px`);
};

/** Клик по ✕ и кадры сворачивания до hidden: прямоугольник до клика, первый
    кадр (в той же задаче — стартовые значения применяются синхронно) и
    последний видимый. */
const closeAndRecord = (page: Page) =>
  page.evaluate(async () => {
    const win = document.querySelector<HTMLElement>("[data-faq-window]")!;
    const invite = document.querySelector<HTMLElement>("[data-faq-invite]")!;
    const box = (el: Element): Box4 => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    const before = box(win);
    win.querySelector<HTMLElement>("[data-faq-window-close]")!.click();
    const frames: Box4[] = [box(win)];
    await new Promise<void>((resolve) => {
      const tick = (): void => {
        if (win.hidden) {
          resolve();
          return;
        }
        frames.push(box(win));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    return {
      before,
      first: frames[0]!,
      last: frames.at(-1)!,
      plaque: box(invite),
      style: win.getAttribute("style") ?? "",
    };
  });

const near = (actual: number, expected: number, tolerance: number): boolean =>
  Math.abs(actual - expected) <= tolerance;

test("Когда на таче тапнули по плашке — окно развёрнуто на месте, а поле не в фокусе", async ({
  page,
}) => {
  await givenHome(page);
  await test.step("Given: плашка на причале, /api/faq подменён", async () => {
    expect(await winBox(page)).toBeNull();
  });
  await test.step("When: тап по плашке, твин разворачивания закончился", async () => {
    await openWindow(page);
  });
  await test.step("Then: поле не в фокусе, inline-стилей нет — клавиатуру поднимет только тап по полю", async () => {
    expect(await isTyping(page)).toBe(false);
    expect(await styleOf(page)).toBe("");
    await assertConsoleClean(page);
  });
});

test("Когда поле в фокусе и клавиатура поднялась — окно поднято на перекрытие, высота своя", async ({
  page,
}) => {
  await givenHome(page);
  await openWindow(page);
  await test.step("When: тап по полю, клавиатура 300px", async () => {
    await page.tap("[data-faq-window-input]");
    await keyboard(page, 300);
  });
  await test.step("Then: окно поднято на 300px, inline-высоты нет", async () => {
    await expect
      .poll(() => winBox(page))
      .toEqual([
        expect.closeTo(WIN_LEFT, 1),
        expect.closeTo(WIN_TOP - 300, 1),
        expect.closeTo(WIN_W, 1),
        expect.closeTo(WIN_H, 1),
      ]);
    expect(await styleOf(page)).toBe("--faq-keyboard-lift: 300px;");
    expect(await isTyping(page)).toBe(true);
    await assertConsoleClean(page);
  });
});

test("Когда Safari сдвинул видимую область — сдвиг вычитается из подъёма", async ({ page }) => {
  await givenHome(page);
  await openWindow(page);
  await test.step("When: клавиатура 300px, видимая область сдвинута на 40px", async () => {
    await page.tap("[data-faq-window-input]");
    await keyboard(page, 300, 40);
  });
  await test.step("Then: подъём тот же 300px, а не 340px", async () => {
    await expect.poll(() => translateOf(page)).toBe("0px -300px");
    await expect
      .poll(() => winBox(page))
      .toEqual([
        expect.closeTo(WIN_LEFT, 1),
        expect.closeTo(WIN_TOP - 300, 1),
        expect.closeTo(WIN_W, 1),
        expect.closeTo(WIN_H, 1),
      ]);
    await assertConsoleClean(page);
  });
});

test("Когда клавиатура ушла — окно опускается на место, inline-стили сняты", async ({ page }) => {
  await givenHome(page);
  await openWindow(page);
  await givenKeyboard(page, 300);
  await test.step("When: фокус ушёл с поля", async () => {
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  });
  await test.step("Then: окно на месте, переменных нет", async () => {
    await expect
      .poll(() => winBox(page))
      .toEqual([
        expect.closeTo(WIN_LEFT, 1),
        expect.closeTo(WIN_TOP, 1),
        expect.closeTo(WIN_W, 1),
        expect.closeTo(WIN_H, 1),
      ]);
    expect(await styleOf(page)).toBe("");
    await assertConsoleClean(page);
  });
});

test("Когда над клавиатурой окно не помещается — оно урезано, а конец диалога виден", async ({
  page,
}) => {
  await givenHome(page);
  await openWindow(page);
  await test.step("Given: диалог длиннее ленты, лента на конце", async () => {
    await askLong(page);
  });
  await test.step("When: клавиатура 418px — над ней 350px, окну с воздухом нужно 387px", async () => {
    await keyboard(page, 418);
  });
  await test.step("Then: окно урезано до видимой высоты без воздуха, лента по-прежнему на конце", async () => {
    await expect
      .poll(() => winBox(page))
      .toEqual([
        expect.closeTo(WIN_LEFT, 1),
        expect.closeTo(TOP_GAP, 1),
        expect.closeTo(WIN_W, 1),
        expect.closeTo(350 - TOP_GAP, 1),
      ]);
    expect(await styleOf(page)).toContain("--faq-window-h:");
    expect(await logAtEnd(page)).toBe(true);
    await assertConsoleClean(page);
  });
});

test("Когда клавиатура поднялась в первые кадры разворачивания — окно не высовывается за видимый верх", async ({
  page,
}) => {
  await givenHome(page);
  let tops: number[] = [];
  await test.step("Given: чанк окна прогружен — первое открытие грузит его и потому асинхронно", async () => {
    await warmFaqWindow(page);
  });
  await test.step("When: тап по приглашению, сразу фокус в поле и клавиатура 418px; кадры разворачивания", async () => {
    await page.tap("[data-faq-invite-button]");
    tops = await page.evaluate(
      async () =>
        new Promise<number[]>((resolve) => {
          const win = document.querySelector<HTMLElement>("[data-faq-window]")!;
          (document.querySelector("[data-faq-window-input]") as HTMLInputElement).focus();
          (window as unknown as { __keyboard: KeyboardMock }).__keyboard.show(418);
          const frames: number[] = [];
          const tick = (): void => {
            frames.push(win.getBoundingClientRect().top);
            if (frames.length >= 45) resolve(frames);
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
    );
  });
  await test.step("Then: ни один кадр не выше воздуха над окном — разворачивание окончено сразу", async () => {
    expect(Math.min(...tops)).toBeGreaterThanOrEqual(TOP_GAP - 0.5);
    await expect
      .poll(() => winBox(page))
      .toEqual([
        expect.closeTo(WIN_LEFT, 1),
        expect.closeTo(TOP_GAP, 1),
        expect.closeTo(WIN_W, 1),
        expect.closeTo(350 - TOP_GAP, 1),
      ]);
    await assertConsoleClean(page);
  });
});

test("Когда закрыли окно, поднятое над клавиатурой — оно сворачивается в плашку без рывка", async ({
  page,
}) => {
  await givenHome(page);
  await openWindow(page);
  await givenKeyboard(page, 300);
  let fold!: Awaited<ReturnType<typeof closeAndRecord>>;
  await test.step("When: ✕ при поднятом окне", async () => {
    fold = await closeAndRecord(page);
  });
  await test.step("Then: первый кадр на месте, последний — прямоугольник плашки, переменные сняты", async () => {
    const before: Box4 = fold.before;
    const first: Box4 = fold.first;
    const last: Box4 = fold.last;
    const plaque: Box4 = fold.plaque;
    for (let i = 0; i < 4; i++) expect(near(first[i]!, before[i]!, 1)).toBe(true);
    for (let i = 0; i < 4; i++) expect(near(last[i]!, plaque[i]!, 1)).toBe(true);
    expect(await winBox(page)).toBeNull();
    expect(await keyboardVars(page)).toEqual(["", ""]);
    await expect(page.locator("[data-faq-invite]")).toBeVisible();
    await assertConsoleClean(page);
  });
});

test("Когда окно открыли снова после подъёма — оно на месте и в полный рост", async ({ page }) => {
  await givenHome(page);
  await openWindow(page);
  await givenKeyboard(page, 300);
  await closeAndRecord(page);
  await test.step("When: повторный тап по плашке", async () => {
    await openWindow(page);
  });
  await test.step("Then: никакого подъёма и урезания не осталось", async () => {
    expect(await styleOf(page)).toBe("");
    await assertConsoleClean(page);
  });
});

test("Когда кликнули по кнопке окна в поле в фокусе — фокус остаётся в поле", async ({ page }) => {
  await givenHome(page);
  await openWindow(page);
  let posted!: ReturnType<typeof page.waitForResponse>;
  await test.step("Given: тап по полю; When: клик мышью по чипсу", async () => {
    await page.tap("[data-faq-window-input]");
    posted = page.waitForResponse(
      (response) => response.url().includes("/api/faq") && response.request().method() === "POST",
    );
    await page.locator(".faq-window-chip").first().click();
  });
  await test.step("Then: фокус в поле, вопрос чипса отправлен", async () => {
    await posted;
    expect(await isTyping(page)).toBe(true);
    await assertConsoleClean(page);
  });
});

test.describe("reduced-motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("Когда клавиатура поднялась — окно поднято без перехода, а закрытие мгновенно и чистое", async ({
    page,
  }) => {
    await givenHome(page);
    await openWindow(page);
    await test.step("When: тап по полю, клавиатура 300px", async () => {
      await page.tap("[data-faq-window-input]");
      await keyboard(page, 300);
    });
    await test.step("Then: подъём есть, перехода нет", async () => {
      await expect
        .poll(() => winBox(page))
        .toEqual([
          expect.closeTo(WIN_LEFT, 1),
          expect.closeTo(WIN_TOP - 300, 1),
          expect.closeTo(WIN_W, 1),
          expect.closeTo(WIN_H, 1),
        ]);
      expect(
        await page
          .locator("[data-faq-window]")
          .evaluate((win) => getComputedStyle(win).transitionDuration),
      ).toBe("0s");
    });
    await test.step("When: ✕; Then: окно скрыто сразу, inline-стили сняты", async () => {
      await page.locator("[data-faq-window-close]").click();
      await expect(page.locator("[data-faq-window]")).toBeHidden();
      expect(await keyboardVars(page)).toEqual(["", ""]);
      await assertConsoleClean(page);
    });
  });
});
