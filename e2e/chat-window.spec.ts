/** E2E окна справки на home (десктоп 1440×900) — docs/shared/testing.md §5.
    Окно — причал плашки-приглашения: разворачивается из её прямоугольника,
    скролл его не трогает, сворачивается к плашке «сейчас» (на Hero она за
    правой кромкой). Формат кейсов — Given-When-Then через test.step.

    Секция справки монтируется лениво: до первого клика по приглашению в DOM
    нет ни окна, ни поля, ни кнопок, и ни одного запроса к /api/faq. Клик идёт
    по div `[data-faq-invite-button]` (роль кнопки), а не по <button>.

    Диалог оживлён движением (src/chat/chat-log-motion.ts): его кейсы меряют
    раскладку по кадрам rAF — реплика и сплит строк не должны её менять.

    Прогон идёт против `build + preview`. Превью проксирует `/api` на
    локальную функцию (:3000 — наследует proxy dev-сервера), но в тестах
    она не гарантирована: `/api/faq` подменяется через page.route —
    тесты не ходят в сеть, консоль остаётся чистой. Прокрутка истории —
    нативный window.scrollTo по формуле field-accounting.spec.ts
    (скролл пина = offsetLeft панели − offsetLeft трека). */
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  assertConsoleClean,
  captureConsole,
  gotoHome,
  openFaqWindow,
  warmFaqWindow,
} from "./helpers";

const BOOTSTRAP = {
  ok: true,
  service: "webchat",
  chips: [{ title: "Услуги" }, { title: "Стоимость" }],
  help: "Текст помощи",
};

/** Приветствие пустого диалога (chat-window.ts). */
const GREETING =
  "Привет! Я справка этого сайта — отвечу на вопросы о владельце. Спроси что-нибудь 🙂";

/** Прямоугольник, округлённый до 0.1px: [left, top, width, height]. */
type Box = [number, number, number, number];

/** Тело POST /api/faq — то, что клиент отправил серверу: текущий вопрос
    и предыдущие реплики. Идентификатора сессии в теле нет. */
type PostBody = { text?: unknown; history?: unknown };

/** Состояние причала: окно, плашка, атрибуты, фокус. */
type Dock = {
  /** Прямоугольник окна; null — секция ещё не смонтирована (ленивый монтаж). */
  win: Box | null;
  winHidden: boolean;
  /** inline-стили окна: после твина должны быть сняты */
  winStyle: string;
  /** inline-стили тела — то же после разворачивания */
  bodyStyle: string;
  winPosition: string;
  invite: Box;
  inviteVisibility: string;
  inviteChatOpen: boolean;
  expanded: string | null;
  viewport: [number, number];
  scrollY: number;
  focus: "input" | "plaque" | "other";
};

const dock = (page: Page): Promise<Dock> =>
  page.evaluate(() => {
    const box = (el: Element): [number, number, number, number] => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10) as [
        number,
        number,
        number,
        number,
      ];
    };
    // окно монтируется лениво — до первого клика узла в DOM нет
    const win = document.querySelector<HTMLElement>("[data-faq-window]");
    const invite = document.querySelector<HTMLElement>("[data-faq-invite]")!;
    const inviteButton = invite.querySelector<HTMLElement>(".faq-invite-button");
    const active = document.activeElement;
    return {
      win: win ? box(win) : null,
      winHidden: win ? win.hidden !== false : true,
      winStyle: win?.getAttribute("style") ?? "",
      bodyStyle: win?.querySelector("[data-faq-window-body]")?.getAttribute("style") ?? "",
      winPosition: win ? getComputedStyle(win).position : "",
      invite: box(invite),
      inviteVisibility: getComputedStyle(invite).visibility,
      inviteChatOpen: invite.hasAttribute("data-faq-open"),
      expanded: inviteButton?.getAttribute("aria-expanded") ?? null,
      viewport: [document.documentElement.clientWidth, window.innerHeight],
      scrollY: Math.round(window.scrollY),
      focus: active?.hasAttribute("data-faq-window-input")
        ? "input"
        : active === inviteButton
          ? "plaque"
          : "other",
    };
  });

/** Окно развёрнуто и твин закончился: 380×520 на причале, inline-стили сняты. */
const WIN_OPEN: Box = [870, 380, 380, 520];

/** Given: home с пропущенной заставкой, приглашение на месте, `/api/faq` подменён.
    Секции справки в DOM ещё нет — окно монтируется по первому клику.
    `reply` — текст ответа сервера: короткий по умолчанию, длинный нужен
    сценариям повторного открытия (лента должна переполниться). `hold` —
    какую по счёту отправку удержать (сценарии ожидания): POST ждёт
    разрешения. Возвращает тела перехваченных POST — их assert'ит сценарий
    отправки. */
const givenHome = async (
  page: Page,
  reply = "Ответ сервера",
  hold?: (post: number) => Promise<void> | undefined,
): Promise<PostBody[]> => {
  captureConsole(page);
  const posts: PostBody[] = [];
  await page.route("**/api/faq", async (route) => {
    if (route.request().method() !== "POST") {
      await route.fulfill({ json: BOOTSTRAP });
      return;
    }
    posts.push(route.request().postDataJSON() as PostBody);
    await hold?.(posts.length - 1);
    await route.fulfill({ json: { ok: true, text: reply, mode: "llm" } });
  });
  await gotoHome(page);
  // бургер включается гейтом page-ready (конец интро); там же обогащается
  // приглашение — окно справки ещё не смонтировано
  await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });
  await expect(page.locator("[data-faq-invite]")).toHaveCount(1);
  await expect(page.locator("[data-faq-window]")).toHaveCount(0);
  return posts;
};

/** Плашка на причале: [правый край, верх, высота]. Ширина плашки — по
    контенту (width: max-content), от рендера шрифта зависит десятая доля,
    поэтому сравниваются края: правый — общий с окном, низ — на кромке. */
const inviteDock = async (page: Page): Promise<[number, number, number]> => {
  const [left, top, width, height] = (await dock(page)).invite;
  return [Math.round(left + width), Math.round(top), Math.round(height)];
};

/** Скролл ленты: [scrollTop, clientHeight, scrollHeight]. Лента на конце
    диалога, когда сумма первых двух равна третьему. */
type LogScroll = [number, number, number];

const logScroll = (page: Page): Promise<LogScroll> =>
  page
    .locator("[data-faq-window-log]")
    .evaluate((log): LogScroll => [log.scrollTop, log.clientHeight, log.scrollHeight]);

/** История на Главе II: панель избранных работ доехала, плашка въехала и
    стоит на причале (высота 3.6u, правый край в 19u от кромки). */
const givenChapter2 = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-section="home-works"]')!;
    const track = document.querySelector<HTMLElement>("[data-horizontal-track]")!;
    window.scrollTo(0, panel.offsetLeft - track.offsetLeft);
  });
  await expect.poll(() => inviteDock(page), { timeout: 5_000 }).toEqual([1250, 864, 36]);
  // въезд закончен: левый край у номинальных 1070 при ширине около 18u
  const [left, , width] = (await dock(page)).invite;
  expect(Math.abs(left - 1070)).toBeLessThan(1);
  expect(Math.abs(width - 180)).toBeLessThan(1);
};

/** Удержанный ответ сервера: release() отпускает POST. */
const replyGate = (): { gate: Promise<void>; release: () => void } => {
  let release = (): void => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { gate, release };
};

/** Ответ, длиннее ленты: сценариям переполнения. */
const LONG_REPLY = "Длинный ответ сервера, который не помещается в ленте. ".repeat(8);

/** Открытое окно на Главе II, твин закончился — у окна и у тела inline-стилей нет. */
const givenOpen = async (page: Page): Promise<void> => {
  await givenChapter2(page);
  await openFaqWindow(page);
  await expect
    .poll(async () => {
      const state = await dock(page);
      return [state.win, state.winStyle, state.bodyStyle, state.focus] as const;
    })
    .toEqual([WIN_OPEN, "", "", "input"]);
};

/** Открытая страница прокручена к Hero: scrollY = 0 и плашка уехала за правую
    кромку. Нативный scrollTo срабатывает мгновенно, а въезд плашки ведёт
    ScrollTrigger — он догоняет на своих кадрах, поэтому ждём и плашку. */
const givenHero = async (page: Page): Promise<void> => {
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect
    .poll(async () => {
      const state = await dock(page);
      return [state.scrollY, state.invite[0] >= state.viewport[0]] as const;
    })
    .toEqual([0, true]);
};

/** Отправить вопрос и дождаться ответа: индикатор «печатает» встал и ушёл. */
const ask = async (page: Page, text: string): Promise<void> => {
  await page.locator("[data-faq-window-input]").fill(text);
  await page.locator("[data-faq-window-input]").press("Enter");
  await expect(page.locator(".faq-window-msg--typing")).toHaveCount(1);
  await expect(page.locator(".faq-window-msg--typing")).toHaveCount(0);
};

/** Лента на конце диалога (твин догона доехал). */
const logAtEnd = async (page: Page): Promise<boolean> => {
  const [top, clientHeight, scrollHeight] = await logScroll(page);
  return top + clientHeight === scrollHeight;
};

/** Состояние рельса позиции: видимость, высота трека, матрица бегунка
    (scaleY — доля рельса, y — сдвиг от верха) и где он отрисован на самом
    деле — отступ от верха рельса и длина. Без transform — нули. */
type Rail = {
  opacity: string;
  visibility: string;
  track: number;
  scale: number;
  y: number;
  offset: number;
  length: number;
};

const rail = (page: Page): Promise<Rail> =>
  page.evaluate(() => {
    const el = document.querySelector<HTMLElement>("[data-faq-window-rail]")!;
    const thumb = document.querySelector<HTMLElement>("[data-faq-window-rail-thumb]")!;
    const transform = getComputedStyle(thumb).transform;
    const m = transform === "none" ? null : new DOMMatrixReadOnly(transform);
    const style = getComputedStyle(el);
    const trackBox = el.getBoundingClientRect();
    const thumbBox = thumb.getBoundingClientRect();
    return {
      opacity: style.opacity,
      visibility: style.visibility,
      track: el.clientHeight,
      scale: m?.d ?? 0,
      y: m?.m42 ?? 0,
      offset: thumbBox.top - trackBox.top,
      length: thumbBox.height,
    };
  });

/** inline-стили элемента: пустая строка — их нет. */
const inlineStyle = async (locator: Locator): Promise<string> =>
  (await locator.getAttribute("style")) ?? "";

test.describe("Окно чата — причал плашки", () => {
  test("Когда клик по плашке на Главе II — окно развёрнуто на её причале", async ({ page }) => {
    await givenHome(page);

    await test.step("Given: история на Главе II, плашка на месте, окно ещё не смонтировано", async () => {
      await givenChapter2(page);
      const state = await dock(page);
      expect(state.win).toBeNull();
      expect(state.winHidden).toBe(true);
    });

    await test.step("When: клик по приглашению — первое открытие грузит чанк окна", async () => {
      // Код окна приезжает ленивым чанком по первому клику (chat-invite-mount.ts):
      // окно ждём после клика, а не ждём, что оно есть синхронно.
      await openFaqWindow(page);
    });

    await test.step("Then: плашка скрыта, состояние доступности согласовано", async () => {
      const state = await dock(page);

      expect(state.inviteVisibility).toBe("hidden");
      expect(state.inviteChatOpen).toBe(true);
      expect(state.expanded).toBe("true");
    });

    await test.step("Then: окно 380×520 стоит на кромке, правый край — общий с плашкой", async () => {
      // твин разворачивания: конечная геометрия — после его конца
      await expect.poll(async () => (await dock(page)).win).toEqual(WIN_OPEN);
      const state = await dock(page);
      const [clientWidth, innerHeight] = state.viewport;

      expect(state.winHidden).toBe(false);
      expect(state.winPosition).toBe("fixed");
      expect(state.win![0]).toBe(clientWidth - 190 - 380);
      expect(state.win![1] + state.win![3]).toBe(innerHeight);
    });

    await test.step("Then: твин закончился — inline-стили окна и тела сняты, фокус в поле", async () => {
      await expect
        .poll(async () => {
          const state = await dock(page);
          return [state.winStyle, state.bodyStyle, state.focus] as const;
        })
        .toEqual(["", "", "input"]);
    });

    await assertConsoleClean(page);
  });

  test("Когда клик по плашке — тело подъезжает снизу и встаёт на место", async ({ page }) => {
    await givenHome(page);

    await test.step("Given: история на Главе II, плашка на месте, чанк окна прогружен", async () => {
      await givenChapter2(page);
      await warmFaqWindow(page);
    });

    // Клик и замер — одна задача страницы: чанк уже здесь, первый кадр
    // ставится синхронно.
    const firstTop = await test.step("When: клик по приглашению", () =>
      page.evaluate(() => {
        document.querySelector<HTMLElement>("[data-faq-invite-button]")!.click();
        return document
          .querySelector<HTMLElement>("[data-faq-window-body]")!
          .getBoundingClientRect().top;
      }));

    await test.step("Then: на первом кадре тело ниже своего места на подъём, встало без следов", async () => {
      await expect.poll(async () => (await dock(page)).bodyStyle).toBe("");
      const settledTop = await page.evaluate(
        () =>
          document.querySelector<HTMLElement>("[data-faq-window-body]")!.getBoundingClientRect()
            .top,
      );
      // подъём тела — 10u, на 1440×900 это 100px
      expect(Math.abs(firstTop - settledTop - 100)).toBeLessThan(1);
    });

    await assertConsoleClean(page);
  });

  test("Когда клик по плашке — первый кадр окна лежит на её прямоугольнике", async ({ page }) => {
    await givenHome(page);

    await test.step("Given: история на Главе II, плашка на месте, чанк окна прогружен", async () => {
      await givenChapter2(page);
      await warmFaqWindow(page);
    });

    // Первый кадр разворачивания ставится синхронно в обработчике клика
    // (chat-window-motion.ts). Клик и замер — одна задача страницы: rAF между
    // ними не протикает, замер снят до первого тика твина. Первое открытие
    // грузит чанк и потому асинхронно — оно прогрето в Given.
    const first = await test.step("When: клик по приглашению", () =>
      page.evaluate(() => {
        const invite = document.querySelector<HTMLElement>("[data-faq-invite]")!;
        const box = (el: Element): [number, number, number, number] => {
          const r = el.getBoundingClientRect();
          return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10) as [
            number,
            number,
            number,
            number,
          ];
        };
        const before = box(invite);
        // окно открывается в обработчике клика — первый кадр уже здесь
        invite.querySelector<HTMLElement>(".faq-invite-button")!.click();
        const win = document.querySelector<HTMLElement>("[data-faq-window]")!;
        return { before, after: box(win) };
      }));

    await test.step("Then: окно встало на плашку — общие края совпали, размеры — её", async () => {
      const [left, top, width, height] = first.before;
      // общие края (правый и нижний) — сдвиг x/y, он не округляется
      expect(Math.abs(first.after[0] + first.after[2] - (left + width))).toBeLessThan(0.5);
      expect(Math.abs(first.after[1] + first.after[3] - (top + height))).toBeLessThan(0.5);
      // левый и верхний край — через размеры плашки: GSAP округляет px-значения
      // width/height до целых (autoRound), а ширина плашки контентная
      expect(Math.abs(first.after[0] - left)).toBeLessThan(1);
      expect(Math.abs(first.after[1] - top)).toBeLessThan(0.5);
      expect([left + width, top + height]).toEqual([1250, 900]);
    });

    await test.step("Then: разворачивание заканчивается на причале без inline-следов", async () => {
      await expect
        .poll(async () => {
          const state = await dock(page);
          return [state.win, state.winStyle] as const;
        })
        .toEqual([WIN_OPEN, ""]);
    });

    await assertConsoleClean(page);
  });

  test("Когда открытое окно и прокрутка к Hero — окно стоит на месте", async ({ page }) => {
    await givenHome(page);

    await test.step("Given: окно открыто на Главе II", async () => {
      await givenOpen(page);
    });

    await test.step("When: прокрутка к Hero", async () => {
      await givenHero(page);
    });

    await test.step("Then: окно не двинулось, плашка уехала за правую кромку", async () => {
      const state = await dock(page);

      expect(state.win).toEqual(WIN_OPEN);
      expect(state.winHidden).toBe(false);
      expect(state.focus).toBe("input");
      expect(state.invite[0]).toBeGreaterThanOrEqual(state.viewport[0]);
    });

    await assertConsoleClean(page);
  });

  test("Когда закрытие на Hero — окно скрыто, фокус не уходит в невидимую плашку", async ({
    page,
  }) => {
    await givenHome(page);

    await test.step("Given: окно открыто, страница прокручена к Hero", async () => {
      await givenOpen(page);
      await givenHero(page);
    });

    await test.step("When: Escape", async () => {
      await page.keyboard.press("Escape");
    });

    await test.step("Then: окно скрыто без inline-следов, фокус не на плашке", async () => {
      await expect
        .poll(async () => {
          const state = await dock(page);
          return [state.winHidden, state.winStyle, state.focus, state.expanded] as const;
        })
        .toEqual([true, "", "other", "false"]);
    });

    await assertConsoleClean(page);
  });

  test("Когда закрытие на месте плашки — фокус возвращается на неё", async ({ page }) => {
    await givenHome(page);

    await test.step("Given: окно открыто на Главе II", async () => {
      await givenOpen(page);
    });

    await test.step("When: Escape", async () => {
      await page.keyboard.press("Escape");
    });

    await test.step("Then: окно скрыто, плашка видна и держит фокус", async () => {
      await expect
        .poll(async () => {
          const state = await dock(page);
          return [
            state.winHidden,
            state.inviteVisibility,
            state.inviteChatOpen,
            state.focus,
            state.expanded,
          ] as const;
        })
        .toEqual([true, "visible", false, "plaque", "false"]);
    });

    await assertConsoleClean(page);
  });

  test("Когда вопрос отправлен — в ленте реплика и ответ, POST несёт текст и историю", async ({
    page,
  }) => {
    const posts = await givenHome(page);

    await test.step("Given: окно открыто на Главе II", async () => {
      await givenOpen(page);
    });

    await test.step("When: вопрос отправлен Enter", async () => {
      // края обрезаются: в теле — обрезанный по trim текст
      await page.locator("[data-faq-window-input]").fill("  Как связаться?  ");
      await page.locator("[data-faq-window-input]").press("Enter");
    });

    await test.step("Then: в ленте приветствие, вопрос и ответ сервера", async () => {
      await expect(page.locator(".faq-window-msg--user")).toHaveText("Как связаться?");
      await expect(page.locator(".faq-window-msg--assistant")).toHaveText([
        GREETING,
        "Ответ сервера",
      ]);
      await expect(page.locator(".faq-window-msg--typing")).toHaveCount(0);
    });

    await test.step("Then: сервер получил текст вопроса, история пуста, sessionId нет", async () => {
      expect(posts).toHaveLength(1);
      expect(posts[0]).toEqual({ text: "Как связаться?", history: [] });
      expect(posts[0]).not.toHaveProperty("sessionId");
    });

    await assertConsoleClean(page);
  });

  test("Когда вопросов два — второй POST несёт предыдущие реплики в history", async ({ page }) => {
    const posts = await givenHome(page);

    await test.step("Given: окно открыто на Главе II", async () => {
      await givenOpen(page);
    });

    await test.step("When: заданы два вопроса", async () => {
      await ask(page, "Вопрос 1");
      await ask(page, "Вопрос 2");
    });

    await test.step("Then: второй POST несёт текст и историю предыдущих реплик", async () => {
      expect(posts).toHaveLength(2);
      expect(posts[1]).toEqual({
        text: "Вопрос 2",
        history: [
          { role: "user", content: "Вопрос 1" },
          { role: "assistant", content: "Ответ сервера" },
        ],
      });
      expect(posts[1]).not.toHaveProperty("sessionId");
    });

    await test.step("Then: история живёт в sessionStorage, localStorage пуст", async () => {
      const stored = await page.evaluate(() => sessionStorage.getItem("faq-history"));
      expect(JSON.parse(stored ?? "null")).toEqual([
        { role: "user", content: "Вопрос 1" },
        { role: "assistant", content: "Ответ сервера" },
        { role: "user", content: "Вопрос 2" },
        { role: "assistant", content: "Ответ сервера" },
      ]);
      expect(await page.evaluate(() => localStorage.length)).toBe(0);
    });

    await assertConsoleClean(page);
  });

  test("Когда страница перезагружена — лента восстановлена из sessionStorage", async ({ page }) => {
    const posts = await givenHome(page);

    await test.step("Given: диалог из вопроса и ответа", async () => {
      await givenOpen(page);
      await ask(page, "Вопрос 1");
    });

    await test.step("When: страница перезагружена и приглашение открыто снова", async () => {
      await page.reload();
      await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });
      // ленивый монтаж: после перезагрузки окна в DOM снова нет
      await expect(page.locator("[data-faq-window]")).toHaveCount(0);
      await givenChapter2(page);
      await openFaqWindow(page);
    });

    await test.step("Then: лента восстановлена — реплики без приветствия", async () => {
      await expect(page.locator(".faq-window-msg")).toHaveCount(2);
      await expect(page.locator(".faq-window-msg--user")).toHaveText("Вопрос 1");
      await expect(page.locator(".faq-window-msg--assistant")).toHaveText("Ответ сервера");
    });

    await test.step("Then: новый вопрос уходит с восстановленной историей", async () => {
      await ask(page, "Вопрос 2");
      expect(posts[1]).toEqual({
        text: "Вопрос 2",
        history: [
          { role: "user", content: "Вопрос 1" },
          { role: "assistant", content: "Ответ сервера" },
        ],
      });
    });

    await assertConsoleClean(page);
  });

  test("Когда окно открыто повторно — лента весь твин стоит на конце диалога", async ({ page }) => {
    await givenHome(page, LONG_REPLY);

    await test.step("Given: диалог длиннее ленты, окно открыто на Главе II", async () => {
      await givenOpen(page);
      for (let i = 1; i <= 4; i++) {
        await ask(page, `Вопрос ${i}`);
      }
      // ответ ведёт ленту плавно: конца догона ждём, а не снимаем сразу
      await expect.poll(() => logAtEnd(page)).toBe(true);
      const [top, clientHeight, scrollHeight] = await logScroll(page);
      expect(scrollHeight).toBeGreaterThan(clientHeight);
      expect(top + clientHeight).toBe(scrollHeight);
    });

    // Клик и замер — одна задача страницы: твин стартует в обработчике, кадры
    // снимаются rAF-ом с первого до конца твина и после него.
    const trace = await test.step("When: Escape, затем клик по приглашению", async () => {
      await page.keyboard.press("Escape");
      await expect.poll(async () => (await dock(page)).winHidden).toBe(true);
      return page.evaluate(async () => {
        const log = document.querySelector<HTMLElement>("[data-faq-window-log]")!;
        const frames = { total: 0, offEnd: 0 };
        document.querySelector<HTMLElement>("[data-faq-invite-button]")!.click();
        await new Promise<void>((resolve) => {
          const start = performance.now();
          const tick = (): void => {
            frames.total += 1;
            if (Math.abs(log.scrollTop + log.clientHeight - log.scrollHeight) > 1) {
              frames.offEnd += 1;
            }
            if (performance.now() - start < 700) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        return frames;
      });
    });

    await test.step("Then: в каждом кадре — и после твина — лента на конце диалога", async () => {
      // твин 0.5 s, замер 0.7 s: сняты и кадры роста, и первый кадр после конца
      expect(trace.total).toBeGreaterThan(10);
      expect(trace.offEnd).toBe(0);
      await expect.poll(async () => (await dock(page)).winStyle).toBe("");
      const [top, clientHeight, scrollHeight] = await logScroll(page);
      expect(top + clientHeight).toBe(scrollHeight);
    });

    await assertConsoleClean(page);
  });
});

test.describe("Окно чата — диалог", () => {
  test("Когда ответ пришёл — строки поднимаются из-под масок, раскладку блок не меняет", async ({
    page,
  }) => {
    // абзац, перенос по ширине, список и висячий перенос — всё, на чём сплит
    // строк мог бы сдвинуть раскладку
    const reply =
      "Первая строка ответа.\n\nВторая строка длиннее: она не помещается в пузырь одной строкой и переносится.\n• пункт один\n• пункт два\n";
    await givenHome(page, reply);

    await test.step("Given: окно открыто на Главе II", async () => {
      await givenOpen(page);
    });

    // Кадры — с отправки до конца показа: блок ассистента меряется, пока
    // сплит в DOM.
    await page.locator("[data-faq-window-input]").fill("Как связаться?");
    const frames = await test.step("When: вопрос отправлен кнопкой «Отправить»", () =>
      page.evaluate(async () => {
        const log = document.querySelector<HTMLElement>("[data-faq-window-log]")!;
        type Frame = {
          masks: number;
          lifted: number;
          standing: number;
          width: number;
          height: number;
          scroll: number;
        };
        const frames: Frame[] = [];
        document.querySelector<HTMLButtonElement>("[data-faq-window-send]")!.click();
        await new Promise<void>((resolve) => {
          const start = performance.now();
          const tick = (): void => {
            const answers = log.querySelectorAll<HTMLElement>(".faq-window-msg--assistant");
            const answer = answers[answers.length - 1];
            if (answer) {
              const box = answer.getBoundingClientRect();
              const lines = [...answer.querySelectorAll<HTMLElement>(".split-line")];
              // строки реальной высоты: висячий перенос даёт пустую строку нулевой высоты
              const standing = lines.filter((line) => line.getBoundingClientRect().height > 0);
              const lifted = standing.filter((line) => {
                const transform = getComputedStyle(line).transform;
                return transform !== "none" && new DOMMatrixReadOnly(transform).m42 > 0;
              }).length;
              frames.push({
                masks: answer.querySelectorAll(".split-line-mask").length,
                lifted,
                standing: standing.length,
                width: box.width,
                height: box.height,
                scroll: log.scrollHeight,
              });
            }
            if (performance.now() - start < 1600) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        return frames;
      }));

    await test.step("Then: строки ехали из-под масок, блок и лента раскладку не меняли", () => {
      const split = frames.filter((frame) => frame.masks > 0);
      // сплит жил несколько кадров; в первом строки реальной высоты ещё под
      // масками — сдвинуты вниз
      expect(split.length).toBeGreaterThan(5);
      // абзац (строка, пустая, переносы по ширине) и два пункта
      expect(split[0]!.standing).toBeGreaterThanOrEqual(5);
      expect(split[0]!.lifted).toBe(split[0]!.standing);
      // висячий перенос в конце ответа — лишняя строка сплита нулевой высоты
      expect(split[0]!.masks).toBe(split[0]!.standing + 1);

      // раскладка одна и та же в сплите и после отката
      const settled = frames.at(-1)!;
      expect(settled.masks).toBe(0);
      for (const frame of split) {
        expect(Math.abs(frame.width - settled.width)).toBeLessThan(1);
        expect(Math.abs(frame.height - settled.height)).toBeLessThan(1);
        expect(frame.scroll).toBe(settled.scroll);
      }
    });

    await test.step("Then: сплит откатился, фиксация ширины снята, текст тот же", async () => {
      await expect(page.locator("[data-faq-window-log] .split-line-mask")).toHaveCount(0);
      const answer = page.locator(".faq-window-msg--assistant").last();
      await expect(answer).toHaveText(reply);
      expect(await inlineStyle(answer)).toBe("");
      // clip реплики пользователя снят
      expect(await inlineStyle(page.locator(".faq-window-msg--user"))).toBe("");
      await expect.poll(() => logAtEnd(page)).toBe(true);
    });

    await assertConsoleClean(page);
  });

  test("Когда лента длиннее окна — рельс позиции показывает место в диалоге", async ({ page }) => {
    await givenHome(page, LONG_REPLY);

    await test.step("Given: короткий диалог — рельс скрыт", async () => {
      await givenOpen(page);
      expect((await rail(page)).opacity).toBe("0");
    });

    await test.step("When: диалог вырос за высоту ленты", async () => {
      for (let i = 1; i <= 3; i++) await ask(page, `Вопрос ${i}`);
      await expect.poll(() => logAtEnd(page)).toBe(true);
    });

    await test.step("Then: рельс виден, бегунок — доля высоты, у нижнего края", async () => {
      await expect
        .poll(async () => {
          const state = await rail(page);
          return [
            state.opacity,
            state.visibility,
            // отрисован там, где говорит матрица: origin сверху, не по центру
            Math.abs(state.offset - state.y) < 2,
            Math.abs(state.length - state.track * state.scale) < 2,
            // низ бегунка — на нижнем крае рельса
            Math.abs(state.offset + state.length - state.track) < 2,
          ] as const;
        })
        .toEqual(["1", "visible", true, true, true]);
      const state = await rail(page);
      expect(state.scale).toBeGreaterThan(0);
      expect(state.scale).toBeLessThan(1);
    });

    await test.step("Когда лента прокручена к началу — бегунок наверху", async () => {
      await page.locator("[data-faq-window-log]").evaluate((log) => {
        (log as HTMLElement).scrollTop = 0;
      });
      await expect.poll(async () => (await rail(page)).offset).toBeLessThan(1);
    });

    await assertConsoleClean(page);
  });

  test("Когда ленту прокрутили вверх во время ожидания — ответ её не дёргает, вопрос ведёт", async ({
    page,
  }) => {
    const held = replyGate();
    await givenHome(page, LONG_REPLY, (post) => (post === 1 ? held.gate : undefined));

    await test.step("Given: диалог длиннее ленты", async () => {
      await givenOpen(page);
      await ask(page, "Вопрос 1");
      await expect.poll(() => logAtEnd(page)).toBe(true);
    });

    await test.step("When: второй вопрос, ответ удержан; лента прокручена к началу", async () => {
      await page.locator("[data-faq-window-input]").fill("Вопрос 2");
      await page.locator("[data-faq-window-input]").press("Enter");
      await expect(page.locator(".faq-window-msg--typing")).toHaveCount(1);
      // индикатор доехал с лентой до конца — только тогда уходим вверх
      await expect.poll(() => logAtEnd(page)).toBe(true);
      // реальный scrolling начинается с ввода: он снимает догон, иначе его
      // незавершённый твин дёрнет ленту обратно (logAtEnd — с допуском)
      await page.locator("[data-faq-window-log]").dispatchEvent("pointerdown");
      await page.locator("[data-faq-window-log]").evaluate((log) => {
        (log as HTMLElement).scrollTop = 0;
      });
      held.release();
      await expect(page.locator(".faq-window-msg--typing")).toHaveCount(0);
    });

    await test.step("Then: ответ в ленте, а она стоит на начале диалога", async () => {
      await expect(page.locator(".faq-window-msg--assistant")).toHaveCount(3);
      expect((await logScroll(page))[0]).toBe(0);
    });

    await test.step("Then: свой вопрос ведёт ленту к концу", async () => {
      await ask(page, "Вопрос 3");
      await expect.poll(() => logAtEnd(page)).toBe(true);
    });

    await assertConsoleClean(page);
  });

  test("Когда ответ в полёте — окно занято и линия ожидания растёт; ответ пришёл — снято", async ({
    page,
  }) => {
    const held = replyGate();
    await givenHome(page, "Ответ сервера", (post) => (post === 0 ? held.gate : undefined));

    await test.step("Given: окно открыто на Главе II", async () => {
      await givenOpen(page);
    });

    await test.step("When: вопрос отправлен, ответ удержан", async () => {
      await page.locator("[data-faq-window-input]").fill("Как связаться?");
      await page.locator("[data-faq-window-input]").press("Enter");
      await expect(page.locator(".faq-window-msg--typing")).toHaveCount(1);
    });

    await test.step("Then: окно помечено занятым, линия под шапкой видна и растёт", async () => {
      await expect(page.locator("[data-faq-window]")).toHaveAttribute("data-faq-busy", "");
      // два замера по кадрам: линия не стоит на месте и не добежала
      const growth = await page.evaluate(async () => {
        const line = document.querySelector<HTMLElement>("[data-faq-window-progress]")!;
        const scaleX = (): number => {
          const transform = getComputedStyle(line).transform;
          return transform === "none" ? 0 : new DOMMatrixReadOnly(transform).a;
        };
        const opacity = getComputedStyle(line).opacity;
        const first = scaleX();
        await new Promise<void>((resolve) => {
          const start = performance.now();
          const tick = (): void => {
            if (performance.now() - start < 300) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        return { opacity, first, last: scaleX() };
      });
      expect(growth.opacity).toBe("1");
      expect(growth.first).toBeGreaterThan(0);
      expect(growth.last).toBeGreaterThan(growth.first);
      expect(growth.last).toBeLessThan(1);
    });

    await test.step("When: ответ отпущен", async () => {
      held.release();
      await expect(page.locator(".faq-window-msg--typing")).toHaveCount(0);
    });

    await test.step("Then: занятость снята, линия ожидания погашла", async () => {
      await expect(page.locator("[data-faq-window]")).not.toHaveAttribute("data-faq-busy", "");
      await expect
        .poll(async () =>
          page
            .locator("[data-faq-window-progress]")
            .evaluate((line) => getComputedStyle(line).opacity),
        )
        .toBe("0");
    });

    await assertConsoleClean(page);
  });

  test("Когда «новый диалог» — прежний диалог уходит шторкой, лента чиста и история пуста", async ({
    page,
  }) => {
    const posts = await givenHome(page);

    await test.step("Given: диалог из вопроса и ответа", async () => {
      await givenOpen(page);
      await ask(page, "Вопрос 1");
    });

    await test.step("When: клик «новый диалог»", async () => {
      await page.locator("[data-faq-window-new]").click();
    });

    await test.step("Then: шторка идёт под занятостью, затем лента — одно приветствие с чипсами", async () => {
      await expect(page.locator("[data-faq-window]")).toHaveAttribute("data-faq-busy", "");
      await expect(page.locator("[data-faq-window]")).not.toHaveAttribute("data-faq-busy", "");
      await expect(page.locator(".faq-window-msg")).toHaveCount(1);
      await expect(page.locator(".faq-window-msg--assistant")).toHaveText(GREETING);
      await expect(page.locator(".faq-window-chip")).toHaveCount(2);
    });

    await test.step("Then: история очищена — новый вопрос уходит с пустой историей", async () => {
      expect(await page.evaluate(() => sessionStorage.getItem("faq-history"))).toBeNull();
      await ask(page, "Вопрос 2");
      expect(posts).toHaveLength(2);
      expect(posts[1]).toEqual({ text: "Вопрос 2", history: [] });
      expect(posts[1]).not.toHaveProperty("sessionId");
    });

    await assertConsoleClean(page);
  });
});

test.describe("Окно чата — reduced-motion", () => {
  test("Когда reduced-motion — окно раскрывается мгновенно в той же геометрии", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await givenHome(page);

    await test.step("Given: reduced-motion, история на Главе II, чанк окна прогружен", async () => {
      await givenChapter2(page);
      // «Сразу» здесь — про твин: первое открытие грузит чанк и асинхронно по
      // построению, поэтому меряется повторное, синхронное в клике.
      await warmFaqWindow(page);
    });

    await test.step("When: клик по приглашению", async () => {
      await page.locator("[data-faq-invite-button]").click();
    });

    await test.step("Then: конечная геометрия сразу, твин не запускался", async () => {
      const state = await dock(page);

      expect(state.win).toEqual(WIN_OPEN);
      expect(state.winStyle).toBe("");
      expect(state.winHidden).toBe(false);
      expect(state.focus).toBe("input");
    });

    await assertConsoleClean(page);
  });

  test("Когда reduced-motion — диалог встаёт мгновенно: без сплита, без inline-следов", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await givenHome(page, "Первая строка ответа.\n\nВторая строка ответа.");

    await test.step("Given: reduced-motion, окно открыто на Главе II", async () => {
      await givenOpen(page);
    });

    await test.step("When: вопрос отправлен Enter", async () => {
      await ask(page, "Как связаться?");
    });

    await test.step("Then: твинов не было — ни масок строк, ни inline-стилей, лента сразу на конце", async () => {
      await expect(page.locator("[data-faq-window-log] .split-line-mask")).toHaveCount(0);
      for (const selector of [
        ".faq-window-msg--user",
        ".faq-window-msg--assistant",
        "[data-faq-window-body]",
      ]) {
        expect(await inlineStyle(page.locator(selector).last()), selector).toBe("");
      }
      expect(await logAtEnd(page)).toBe(true);
    });

    await assertConsoleClean(page);
  });
});
