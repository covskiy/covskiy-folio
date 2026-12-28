/** E2E окна чата на mobile home: плашка по секциям, полноэкранная шторка,
    модальность, клавиатура, «Назад» и свайп вниз.
    Клавиатура эмулируется подменой чисел VisualViewport (рецепт
    chat-window-tablet.spec.ts); поведение браузера проверяется на устройстве.
    Прогон против build + preview; /api/faq подменён (helpers.ts). */
import { expect, test, type Page } from "@playwright/test";
import { assertConsoleClean, captureConsole, gotoHome, warmFaqWindow } from "./helpers";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

const BOOTSTRAP = {
  ok: true,
  service: "webchat",
  chips: [{ title: "Услуги" }, { title: "Стоимость" }],
  help: "Текст помощи",
};
const LONG_REPLY = "Длинный ответ сервера, который не помещается в ленте. ".repeat(12);

type KeyboardMock = { show(covered: number, pan?: number): void };

const mockKeyboard = (page: Page) =>
  page.addInitScript(() => {
    const vv = window.visualViewport!;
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

const keyboard = (page: Page, covered: number): Promise<void> =>
  page.evaluate(
    (covered) => (window as unknown as { __keyboard: KeyboardMock }).__keyboard.show(covered),
    covered,
  );

/** Кадр, в котором появилась геометрия клавиатуры: снимаем коробку окна и
    состояние подложки в той же задаче, без ожидания следующих кадров. */
const firstKeyboardFrame = (
  page: Page,
  covered: number,
): Promise<{ box: [number, number, number, number]; backing: boolean } | null> =>
  page.evaluate(async (covered) => {
    const win = document.querySelector<HTMLElement>("[data-faq-window]")!;
    const backing = document.querySelector<HTMLElement>("[data-faq-window-backing]")!;
    (window as unknown as { __keyboard: KeyboardMock }).__keyboard.show(covered);
    for (let i = 0; i < 40; i++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (win.style.getPropertyValue("--faq-keyboard-lift")) {
        const r = win.getBoundingClientRect();
        return {
          box: [r.left, r.top, r.width, r.height],
          backing: backing.hasAttribute("data-faq-keyboard"),
        };
      }
    }
    return null;
  }, covered);

const backingOn = (page: Page): Promise<boolean> =>
  page.evaluate(() =>
    document.querySelector("[data-faq-window-backing]")!.hasAttribute("data-faq-keyboard"),
  );

/** Первый кадр твина пишет доли пикселя — как и в tablet-спецификации,
    сравниваем с допуском 1px: ловим настоящий рывок, не шум GSAP. */
const near = (actual: number, expected: number, tolerance = 1): boolean =>
  Math.abs(actual - expected) <= tolerance;

type Box4 = [number, number, number, number];
/** Прямоугольник окна, null — скрыто или ещё не смонтировано (ленивый монтаж). */
const winBox = (page: Page): Promise<Box4 | null> =>
  page.evaluate(() => {
    const win = document.querySelector<HTMLElement>("[data-faq-window]");
    if (!win || win.hidden) return null;
    const r = win.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height];
  });

const inviteAttrs = (
  page: Page,
): Promise<{ mode: string | null; theme: string | null; ready: boolean }> =>
  page.locator("[data-faq-invite]").evaluate((el) => ({
    mode: el.getAttribute("data-faq-mode"),
    theme: el.getAttribute("data-faq-theme"),
    ready: el.hasAttribute("data-ready"),
  }));

const scrollToSection = (page: Page, section: string): Promise<void> =>
  page.evaluate((name) => {
    const el = document.querySelector<HTMLElement>(`[data-section="${name}"]`)!;
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY);
  }, section);

const givenHome = async (page: Page): Promise<void> => {
  captureConsole(page);
  await mockKeyboard(page);
  await page.route("**/api/faq", (route) =>
    route.request().method() !== "POST"
      ? route.fulfill({ json: BOOTSTRAP })
      : route.fulfill({ json: { ok: true, text: LONG_REPLY, mode: "llm" } }),
  );
  await gotoHome(page);
  await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });
  // секция справки монтируется лениво — до клика окна в DOM нет
  await expect(page.locator("[data-faq-window]")).toHaveCount(0);
};

const givenWorks = async (page: Page): Promise<void> => {
  await scrollToSection(page, "home-works");
  await expect.poll(() => inviteAttrs(page)).toEqual({ mode: "full", theme: "0", ready: true });
};

const openWindow = async (page: Page): Promise<void> => {
  const { width, height } = page.viewportSize()!;
  await page.tap("[data-faq-invite-button]");
  await expect(page.locator("[data-faq-window]")).toHaveCount(1);
  await expect.poll(() => winBox(page)).toEqual([0, 0, width, height]);
};

const keyboardVars = (page: Page): Promise<[string, string]> =>
  page.locator("[data-faq-window]").evaluate((win) => {
    const el = win as HTMLElement;
    return [
      el.style.getPropertyValue("--faq-keyboard-lift"),
      el.style.getPropertyValue("--faq-window-h"),
    ];
  });

const logAtEnd = (page: Page): Promise<boolean> =>
  page
    .locator("[data-faq-window-log]")
    .evaluate((log) => log.scrollTop + log.clientHeight === log.scrollHeight);

test.describe("плашка и шторка", () => {
  test("Hero без входа; Глава II — полная подпись", async ({ page }) => {
    await givenHome(page);
    expect(await inviteAttrs(page)).toEqual({ mode: null, theme: null, ready: false });

    await givenWorks(page);
    await expect(page.locator(".faq-invite-text").first()).toBeVisible();
    await assertConsoleClean(page);
  });

  test("ниже Главы II — иконка с темой секции", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);

    const cases: Array<[string, string]> = [
      ["home-services", "1"],
      ["home-formats", "2"],
      ["home-faq", "3"],
      ["home-footer", "4"],
    ];
    for (const [section, theme] of cases) {
      await scrollToSection(page, section);
      await expect.poll(() => inviteAttrs(page)).toEqual({ mode: "compact", theme, ready: true });
      // подпись схлопывается transition 0.25s: ждём конца, а не первого кадра
      await expect
        .poll(async () => (await page.locator("[data-faq-invite-button]").boundingBox())?.width)
        .toBeCloseTo(44, 0);
      const box = await page.locator("[data-faq-invite-button]").boundingBox();
      expect(box?.height).toBeCloseTo(44, 0);
      await expect(page.locator(".faq-invite-text").first()).not.toBeVisible();
    }
    await assertConsoleClean(page);
  });

  test("уход выше убирает плашку, возврат показывает её снова", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => (await inviteAttrs(page)).ready).toBe(false);
    await givenWorks(page);
    await assertConsoleClean(page);
  });

  test("на футере плашка поднимается над нижней строкой и не перекрывает её", async ({ page }) => {
    await givenHome(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect
      .poll(() => inviteAttrs(page))
      .toMatchObject({ mode: "compact", theme: "4", ready: true });

    const metrics = () =>
      page.evaluate(() => {
        const invite = document.querySelector<HTMLElement>("[data-faq-invite]")!;
        const line = document.querySelector<HTMLElement>(".footer-bottom")!;
        const layer = invite.querySelector<HTMLElement>(".faq-invite-layer")!;
        const ir = invite.getBoundingClientRect();
        const lr = line.getBoundingClientRect();
        const overlapW = Math.max(0, Math.min(ir.right, lr.right) - Math.max(ir.left, lr.left));
        const overlapH = Math.max(0, Math.min(ir.bottom, lr.bottom) - Math.max(ir.top, lr.top));
        const cs = getComputedStyle(layer);
        return {
          lifted: invite.hasAttribute("data-faq-lifted"),
          inviteBottom: ir.bottom,
          lineTop: lr.top,
          vh: window.innerHeight,
          overlap: overlapW * overlapH,
          radiusBottom: parseFloat(cs.borderBottomLeftRadius),
        };
      });

    // Подъём — CSS translate 0.25 s: ждём конца transition, а не первого кадра.
    await expect.poll(metrics).toMatchObject({ lifted: true, overlap: 0 });
    const settled = await metrics();
    expect(settled.inviteBottom).toBeLessThanOrEqual(settled.lineTop + 1);
    expect(settled.radiusBottom).toBeGreaterThan(0);

    // Возврат вверх — подъём снят, плашка снова у нижней кромки.
    await scrollToSection(page, "home-works");
    await expect.poll(() => inviteAttrs(page)).toEqual({ mode: "full", theme: "0", ready: true });
    const after = () =>
      page.evaluate(() => {
        const invite = document.querySelector<HTMLElement>("[data-faq-invite]")!;
        const ir = invite.getBoundingClientRect();
        return {
          lifted: invite.hasAttribute("data-faq-lifted"),
          liftVar: invite.style.getPropertyValue("--faq-invite-lift"),
          inviteBottom: ir.bottom,
          vh: window.innerHeight,
        };
      });
    await expect.poll(after).toMatchObject({ lifted: false, liftVar: "" });
    // Возврат подъёма тоже идёт через CSS-transition — ждём его конца.
    await expect
      .poll(async () => {
        const state = await after();
        return Math.abs(state.inviteBottom - state.vh);
      })
      .toBeLessThan(0.5);
    await assertConsoleClean(page);
  });

  test("первый кадр шторки за кромкой, окно — 390×844", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    // Код окна приезжает ленивым чанком по первому клику (chat-invite-mount.ts):
    // первое открытие асинхронно по построению — прогружаем, дальше клик
    // открывает синхронно, и первый кадр меряется в той же задаче страницы.
    await warmFaqWindow(page);

    const first = await page.evaluate(() => {
      // окно открывается в обработчике клика — первый кадр уже здесь
      document.querySelector<HTMLElement>("[data-faq-invite-button]")!.click();
      const win = document.querySelector<HTMLElement>("[data-faq-window]")!;
      const r = win.getBoundingClientRect();
      return [r.top, r.height];
    });
    expect(first[0]).toBeGreaterThanOrEqual(840);
    await expect.poll(() => winBox(page)).toEqual([0, 0, 390, 844]);
    await assertConsoleClean(page);
  });

  test("модальность: фокус на «Закрыть», фон inert, скролл заблокирован", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);

    expect(
      await page.evaluate(() => document.activeElement?.hasAttribute("data-faq-window-close")),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("hidden");
    expect(
      await page.evaluate(
        () =>
          [...document.body.children].filter(
            (el) => el instanceof HTMLElement && !el.hasAttribute("inert"),
          ).length,
      ),
    ).toBe(2);
    await expect(page.locator("[data-faq-window]")).toHaveAttribute("role", "dialog");
    await expect(page.locator("[data-faq-window]")).toHaveAttribute("aria-modal", "true");
    await assertConsoleClean(page);
  });

  test("тап по полю без клавиатуры не режет высоту", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);

    await page.tap("[data-faq-window-input]");
    await expect.poll(() => keyboardVars(page)).toEqual(["", ""]);
    await expect.poll(() => winBox(page)).toEqual([0, 0, 390, 844]);
    await assertConsoleClean(page);
  });

  test("клавиатура поднимает окно; лента остаётся у конца", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);
    await page.tap("[data-faq-window-input]");
    await keyboard(page, 300);

    await expect
      .poll(() =>
        page.locator("[data-faq-window]").evaluate((el) => getComputedStyle(el).translate),
      )
      .toBe("0px -300px");
    // mobile-зазор нулевой: шторка занимает всю видимую область (544), а не 544−24
    expect(parseFloat((await keyboardVars(page))[1])).toBeCloseTo(544, 0);
    await expect.poll(() => logAtEnd(page)).toBe(true);
    await assertConsoleClean(page);
  });

  test("первый кадр клавиатуры — без выезда окна и полосы сайта", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);
    await page.tap("[data-faq-window-input]");
    expect(await backingOn(page)).toBe(false); // во время въезда шторки подложки нет

    const frame = await firstKeyboardFrame(page, 300);
    // до исправления первый кадр был [300, 0, 390, 544]: окно уезжало вниз
    expect(frame?.box).toEqual([0, 0, 390, 544]);
    expect(frame?.backing).toBe(true);
    await assertConsoleClean(page);
  });

  test("клавиатура выросла во время набора — щель цвета чата", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);
    await page.tap("[data-faq-window-input]");
    await keyboard(page, 300);
    await expect.poll(() => winBox(page)).toEqual([0, 0, 390, 544]);

    await keyboard(page, 360);
    await expect.poll(() => winBox(page)).toEqual([0, 0, 390, 484]);
    expect(await backingOn(page)).toBe(true);
    const colors = await page.evaluate(() => {
      const win = document.querySelector<HTMLElement>("[data-faq-window]")!;
      const backing = document.querySelector<HTMLElement>("[data-faq-window-backing]")!;
      return [getComputedStyle(win).backgroundColor, getComputedStyle(backing).backgroundColor];
    });
    expect(colors[1]).toBe(colors[0]);
    await assertConsoleClean(page);
  });

  test("Android: вьюпорт сжался и прокрутился — клавиатура распознана, шторка закрывает видимую область", async ({
    page,
  }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);
    await page.tap("[data-faq-window-input]");
    // Chrome 158 на Android: высота 478, дельта 64 и прокрутка вьюпорта 302.
    await page.evaluate(() =>
      (window as unknown as { __keyboard: KeyboardMock }).__keyboard.show(64, 302),
    );

    await expect.poll(() => keyboardVars(page)).toEqual(["64px", "478px"]);
    await expect.poll(() => winBox(page)).toEqual([0, 302, 390, 478]);
    await assertConsoleClean(page);
  });

  test("адресная строка вышла вместе с клавиатурой — строка ввода не садится под неё", async ({
    page,
  }) => {
    // Шторка открыта при скрытой панели: 768 и innerHeight, и 100dvh.
    // svh снимается до первого фокуса — ставим 711 заранее. После фокуса
    // innerHeight и vv.height остаются от скрытой: 402 = 768 − 64 − 302.
    await page.setViewportSize({ width: 390, height: 768 });
    await givenHome(page);
    await givenWorks(page);
    // svh снимается до первого фокуса — ставим 711 правилом: окно монтируется
    // по клику, и его собственная переменная должна быть верной сразу
    await page.addStyleTag({ content: "[data-faq-window] { --faq-window-h-small: 711px; }" });
    await openWindow(page);
    await page.tap("[data-faq-window-input]");
    await page.evaluate(() =>
      (window as unknown as { __keyboard: KeyboardMock }).__keyboard.show(64, 302),
    );

    await expect.poll(() => keyboardVars(page)).toEqual(["121px", "345px"]);
    // низ строки ввода — 647: видимая область без полосы браузера (302 + 345)
    await expect.poll(() => winBox(page)).toEqual([0, 302, 390, 345]);
    const composerBottom = await page
      .locator("[data-faq-window-composer]")
      .evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
    expect(composerBottom).toBe(647);
    await assertConsoleClean(page);
  });

  test("закрытие при клавиатуре и повторное открытие чистые", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);
    await page.tap("[data-faq-window-input]");
    await keyboard(page, 300);
    // геометрия применяется в один кадр: перевод ждать не нужно
    await expect.poll(() => winBox(page)).toEqual([0, 0, 390, 544]);
    expect(await backingOn(page)).toBe(true);
    const lifted = (await winBox(page))!;

    await page.tap("[data-faq-window-close]");
    const first = (await winBox(page))!;
    for (let i = 0; i < 4; i++) expect(near(first[i]!, lifted[i]!)).toBe(true); // первый кадр не скачет
    await expect.poll(() => winBox(page)).toBeNull();
    expect(await keyboardVars(page)).toEqual(["", ""]);
    expect(await backingOn(page)).toBe(false);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
    expect(
      await page.evaluate(() => document.activeElement?.classList.contains("faq-invite-button")),
    ).toBe(true);

    await openWindow(page);
    expect(await keyboardVars(page)).toEqual(["", ""]);
    await assertConsoleClean(page);
  });

  test("смена брейкпоинта закрывает окно мгновенно", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);

    // 768×600 — ландшафт: планшетный notice «поверните экран» не держит замок
    await page.setViewportSize({ width: 768, height: 600 });
    await expect.poll(() => winBox(page)).toBeNull();
    await expect(page.locator("[data-faq-window]")).not.toHaveAttribute("role", "dialog");
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
    await assertConsoleClean(page);
  });

  test("«Назад» закрывает шторку, не уводя со страницы", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);

    await page.goBack();

    await expect.poll(() => winBox(page)).toBeNull();
    expect(new URL(page.url()).search).toBe("?splash=0");
    await assertConsoleClean(page);
  });

  test("свайп вниз по шапке закрывает шторку", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);
    await openWindow(page);

    await page.evaluate(() => {
      const head = document.querySelector<HTMLElement>("[data-faq-window-head]")!;
      const touch = (y: number): Touch =>
        new Touch({ identifier: 1, target: head, clientX: 195, clientY: y });
      const fire = (type: string, y: number): void => {
        const t = touch(y);
        head.dispatchEvent(
          new TouchEvent(type, {
            touches: type === "touchend" ? [] : [t],
            targetTouches: type === "touchend" ? [] : [t],
            changedTouches: [t],
            bubbles: true,
            cancelable: true,
          }),
        );
      };
      fire("touchstart", 40);
      for (let y = 60; y <= 400; y += 40) fire("touchmove", y);
      fire("touchend", 400);
    });

    await expect.poll(() => winBox(page)).toBeNull();
    await assertConsoleClean(page);
  });
});

test.describe("reduced-motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("шторка открывается и закрывается мгновенно", async ({ page }) => {
    await givenHome(page);
    await givenWorks(page);

    await page.tap("[data-faq-invite-button]");
    await expect.poll(() => winBox(page)).toEqual([0, 0, 390, 844]);
    await page.tap("[data-faq-window-close]");
    await expect.poll(() => winBox(page)).toBeNull();
    await assertConsoleClean(page);
  });
});

for (const size of [
  { width: 360, height: 640 },
  { width: 767, height: 800 },
]) {
  test.describe(`вьюпорт ${size.width}×${size.height}`, () => {
    test.use({ viewport: size });

    test("плашка и полноэкранная шторка scales", async ({ page }) => {
      await givenHome(page);
      await givenWorks(page);
      await expect.poll(() => inviteAttrs(page)).toEqual({ mode: "full", theme: "0", ready: true });

      await openWindow(page);
      await expect.poll(() => winBox(page)).toEqual([0, 0, size.width, size.height]);
      await assertConsoleClean(page);
    });
  });
}

test.describe("desktop: подъём плашки не применяется", () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    hasTouch: false,
    isMobile: false,
    deviceScaleFactor: 1,
  });

  test("на футере нет data-faq-lifted и подъёма", async ({ page }) => {
    captureConsole(page);
    await page.route("**/api/faq", (route) =>
      route.request().method() !== "POST"
        ? route.fulfill({ json: BOOTSTRAP })
        : route.fulfill({ json: { ok: true, text: LONG_REPLY, mode: "llm" } }),
    );
    await gotoHome(page);
    await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);

    const state = await page.evaluate(() => {
      const invite = document.querySelector<HTMLElement>("[data-faq-invite]");
      return {
        exists: Boolean(invite),
        lifted: invite?.hasAttribute("data-faq-lifted") ?? false,
        liftVar: invite?.style.getPropertyValue("--faq-invite-lift") ?? "",
      };
    });
    expect(state.lifted).toBe(false);
    expect(state.liftVar).toBe("");
    await assertConsoleClean(page);
  });
});
