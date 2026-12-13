/** E2E окна чата на home (десктоп 1440×900) — docs/shared/testing.md §5.
    Окно — причал плашки-приглашения: разворачивается из её прямоугольника,
    скролл его не трогает, сворачивается к плашке «сейчас» (на Hero она за
    правой кромкой). Формат кейсов — Given-When-Then через test.step.

    Прогон идёт против `build + preview`. Превью проксирует `/api` на
    локальную функцию (:3000 — наследует proxy dev-сервера), но в тестах
    она не гарантирована: `/api/chat` подменяется через page.route —
    тесты не ходят в сеть, консоль остаётся чистой. Прокрутка истории —
    нативный window.scrollTo по формуле field-accounting.spec.ts
    (скролл пина = offsetLeft панели − offsetLeft трека). */
import { expect, test, type Page } from "@playwright/test";
import { assertConsoleClean, captureConsole, gotoHome } from "./helpers";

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

/** Тело POST /api/chat — то, что клиент отправил серверу. */
type PostBody = { sessionId?: unknown; text?: unknown };

/** Состояние причала: окно, плашка, атрибуты, фокус. */
type Dock = {
  win: Box;
  winHidden: boolean;
  /** inline-стили окна: после твина должны быть сняты */
  winStyle: string;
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
    const win = document.querySelector<HTMLElement>("[data-chat-window]")!;
    const invite = document.querySelector<HTMLElement>("[data-chat-invite]")!;
    const inviteButton = invite.querySelector("button");
    const active = document.activeElement;
    return {
      win: box(win),
      winHidden: win.hidden !== false,
      winStyle: win.getAttribute("style") ?? "",
      winPosition: getComputedStyle(win).position,
      invite: box(invite),
      inviteVisibility: getComputedStyle(invite).visibility,
      inviteChatOpen: invite.hasAttribute("data-chat-open"),
      expanded: inviteButton?.getAttribute("aria-expanded") ?? null,
      viewport: [document.documentElement.clientWidth, window.innerHeight],
      scrollY: Math.round(window.scrollY),
      focus: active?.hasAttribute("data-chat-window-input")
        ? "input"
        : active === inviteButton
          ? "plaque"
          : "other",
    };
  });

/** Окно развёрнуто и твин закончился: 380×520 на причале, inline-стили сняты. */
const WIN_OPEN: Box = [870, 380, 380, 520];

/** Given: home с пропущенной заставкой, чат смонтирован, `/api/chat` подменён.
    `reply` — текст ответа сервера: короткий по умолчанию, длинный нужен
    сценарию повторного открытия (лента должна переполниться).
    Возвращает тела перехваченных POST — их assert'ит сценарий отправки. */
const givenHome = async (page: Page, reply = "Ответ сервера"): Promise<PostBody[]> => {
  captureConsole(page);
  const posts: PostBody[] = [];
  await page.route("**/api/chat", (route) => {
    if (route.request().method() !== "POST") {
      void route.fulfill({ json: BOOTSTRAP });
      return;
    }
    posts.push(route.request().postDataJSON() as PostBody);
    void route.fulfill({ json: { ok: true, text: reply, mode: "llm" } });
  });
  await gotoHome(page);
  // бургер включается гейтом page-ready (конец интро); чат монтируется там же
  await expect(page.locator("[data-menu-toggle]")).toBeEnabled({ timeout: 5_000 });
  await expect(page.locator("[data-chat-window]")).toHaveCount(1);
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
    .locator("[data-chat-window-log]")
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

/** Открытое окно на Главе II, твин закончился. */
const givenOpen = async (page: Page): Promise<void> => {
  await givenChapter2(page);
  await page.locator("[data-chat-invite] button").click();
  await expect
    .poll(async () => {
      const state = await dock(page);
      return [state.win, state.winStyle, state.focus] as const;
    })
    .toEqual([WIN_OPEN, "", "input"]);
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

test.describe("Окно чата — причал плашки", () => {
  test("Когда клик по плашке на Главе II — окно развёрнуто на её причале", async ({ page }) => {
    await givenHome(page);

    await test.step("Given: история на Главе II, плашка на месте, окно скрыто", async () => {
      await givenChapter2(page);
      expect((await dock(page)).winHidden).toBe(true);
    });

    await test.step("When: клик по кнопке плашки", async () => {
      await page.locator("[data-chat-invite] button").click();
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
      expect(state.win[0]).toBe(clientWidth - 190 - 380);
      expect(state.win[1] + state.win[3]).toBe(innerHeight);
    });

    await test.step("Then: твин закончился — inline-стили сняты, фокус в поле", async () => {
      await expect
        .poll(async () => {
          const state = await dock(page);
          return [state.winStyle, state.focus] as const;
        })
        .toEqual(["", "input"]);
    });

    await assertConsoleClean(page);
  });

  test("Когда клик по плашке — первый кадр окна лежит на её прямоугольнике", async ({ page }) => {
    await givenHome(page);

    await test.step("Given: история на Главе II, плашка на месте", async () => {
      await givenChapter2(page);
    });

    // Первый кадр разворачивания ставится синхронно в обработчике клика
    // (chat-window-motion.ts). Клик и замер — одна задача страницы: rAF между
    // ними не протикает, замер снят до первого тика твина.
    const first = await test.step("When: клик по кнопке плашки", () =>
      page.evaluate(() => {
        const invite = document.querySelector<HTMLElement>("[data-chat-invite]")!;
        const win = document.querySelector<HTMLElement>("[data-chat-window]")!;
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
        invite.querySelector("button")!.click();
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

  test("Когда вопрос отправлен — в ленте реплика и ответ, POST нёс sessionId", async ({ page }) => {
    const posts = await givenHome(page);

    await test.step("Given: окно открыто на Главе II", async () => {
      await givenOpen(page);
    });

    await test.step("When: вопрос отправлен Enter", async () => {
      await page.locator("[data-chat-window-input]").fill("Как связаться?");
      await page.locator("[data-chat-window-input]").press("Enter");
    });

    await test.step("Then: в ленте приветствие, вопрос и ответ сервера", async () => {
      await expect(page.locator(".chat-window-msg--user")).toHaveText("Как связаться?");
      await expect(page.locator(".chat-window-msg--assistant")).toHaveText([
        GREETING,
        "Ответ сервера",
      ]);
      await expect(page.locator(".chat-window-msg--typing")).toHaveCount(0);
    });

    await test.step("Then: сервер получил sessionId и текст вопроса", async () => {
      expect(posts).toEqual([{ sessionId: expect.any(String), text: "Как связаться?" }]);
    });

    await assertConsoleClean(page);
  });

  test("Когда окно открыто повторно — лента весь твин стоит на конце диалога", async ({ page }) => {
    await givenHome(page, "Длинный ответ сервера, который не помещается в ленте. ".repeat(8));

    await test.step("Given: диалог длиннее ленты, окно открыто на Главе II", async () => {
      await givenOpen(page);
      for (let i = 1; i <= 4; i++) {
        await page.locator("[data-chat-window-input]").fill(`Вопрос ${i}`);
        await page.locator("[data-chat-window-input]").press("Enter");
        await expect(page.locator(".chat-window-msg--assistant")).toHaveCount(i + 1);
      }
      const [top, clientHeight, scrollHeight] = await logScroll(page);
      expect(scrollHeight).toBeGreaterThan(clientHeight);
      expect(top + clientHeight).toBe(scrollHeight);
    });

    // Клик и замер — одна задача страницы: твин стартует в обработчике, кадры
    // снимаются rAF-ом с первого до конца твина и после него.
    const trace = await test.step("When: Escape, затем клик по кнопке плашки", async () => {
      await page.keyboard.press("Escape");
      await expect.poll(async () => (await dock(page)).winHidden).toBe(true);
      return page.evaluate(async () => {
        const log = document.querySelector<HTMLElement>("[data-chat-window-log]")!;
        const frames = { total: 0, offEnd: 0 };
        document.querySelector<HTMLButtonElement>("[data-chat-invite] button")!.click();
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
      // твин 0.45 s, замер 0.7 s: сняты и кадры роста, и первый кадр после конца
      expect(trace.total).toBeGreaterThan(10);
      expect(trace.offEnd).toBe(0);
      await expect.poll(async () => (await dock(page)).winStyle).toBe("");
      const [top, clientHeight, scrollHeight] = await logScroll(page);
      expect(top + clientHeight).toBe(scrollHeight);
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

    await test.step("Given: reduced-motion, история на Главе II", async () => {
      await givenChapter2(page);
    });

    await test.step("When: клик по кнопке плашки", async () => {
      await page.locator("[data-chat-invite] button").click();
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
});
