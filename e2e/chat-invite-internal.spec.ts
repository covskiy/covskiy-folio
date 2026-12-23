/** E2E плашки-приглашения на внутренних страницах (about/works):
    видна без скролла, мягко подъезжает, на mobile full → compact после
    начала скролла. Given-When-Then через test.step; /api/faq подменён,
    консоль чистая; прогон против build + preview (docs/shared/testing.md §5). */
import { expect, test, type Page } from "@playwright/test";
import { assertConsoleClean, captureConsole } from "./helpers";

const BOOTSTRAP = {
  ok: true,
  service: "webchat",
  chips: [{ title: "Услуги" }],
  help: "Текст помощи",
};

/** Тема плашки на первом экране: paper → слой 0, cream → слой 2. */
const TOP_THEME: Readonly<Record<string, string>> = {
  "/about.html": "0",
  "/works.html": "2",
};

type Frame = { opacity: string; inline: string };

type InviteState = {
  ready: boolean;
  mode: string | null;
  theme: string | null;
  visibility: string;
  opacity: string;
  width: number;
  textWidth: number;
  inline: string;
};

const inviteState = (page: Page): Promise<InviteState> =>
  page.locator("[data-faq-invite]").evaluate((el) => {
    const invite = el as HTMLElement;
    const cs = getComputedStyle(invite);
    const text = invite.querySelector<HTMLElement>(".faq-invite-text")!;
    const round = (n: number): number => Math.round(n * 10) / 10;
    return {
      ready: invite.hasAttribute("data-ready"),
      mode: invite.getAttribute("data-faq-mode"),
      theme: invite.getAttribute("data-faq-theme"),
      visibility: cs.visibility,
      opacity: cs.opacity,
      width: round(invite.getBoundingClientRect().width),
      textWidth: round(text.getBoundingClientRect().width),
      inline: invite.getAttribute("style") ?? "",
    };
  });

const modeOf = async (page: Page): Promise<string | null> => (await inviteState(page)).mode;
const themeOf = async (page: Page): Promise<string | null> => (await inviteState(page)).theme;

/** Левое поле clip-path: 100 — слой закрыт, 0 — открыт. */
const clipLeftPercent = (clip: string): number => {
  const parts = /^inset\((.*)\)$/.exec(clip.trim())?.[1]?.trim().split(/\s+/);
  const token = parts?.length === 1 ? parts[0] : (parts?.[3] ?? "");
  const value = Number.parseFloat(token);
  if (Number.isNaN(value)) return 100;
  return token.endsWith("%") ? value : value > 0 ? 100 : 0;
};

/** Проход по документу с замером clip-path: ловим промежуточные кадры вайпа. */
const wipeSamples = async (page: Page, layerIndex: number): Promise<number[]> => {
  const clips = await page.evaluate(async (index) => {
    const layer = document.querySelectorAll<HTMLElement>(".faq-invite-layer")[index]!;
    const out: string[] = [];
    const max = document.documentElement.scrollHeight - window.innerHeight;
    for (let i = 0; i <= 60; i++) {
      window.scrollTo(0, (max * i) / 60);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      out.push(getComputedStyle(layer).clipPath);
    }
    return out;
  }, layerIndex);
  return clips.map(clipLeftPercent);
};

/** Метрики подъёма компактной иконки над нижней строкой футера. */
const footerMetrics = (page: Page) =>
  page.evaluate(() => {
    const invite = document.querySelector<HTMLElement>("[data-faq-invite]")!;
    const line = document.querySelector<HTMLElement>(".footer-bottom")!;
    const layer = invite.querySelector<HTMLElement>(".faq-invite-layer")!;
    const ir = invite.getBoundingClientRect();
    const lr = line.getBoundingClientRect();
    const overlapW = Math.max(0, Math.min(ir.right, lr.right) - Math.max(ir.left, lr.left));
    const overlapH = Math.max(0, Math.min(ir.bottom, lr.bottom) - Math.max(ir.top, lr.top));
    return {
      lifted: invite.hasAttribute("data-faq-lifted"),
      lift: invite.style.getPropertyValue("--faq-invite-lift"),
      overlap: overlapW * overlapH,
      radiusBottom: Number.parseFloat(getComputedStyle(layer).borderBottomLeftRadius),
    };
  });

const scrollToSection = (page: Page, section: string): Promise<void> =>
  page.evaluate((name) => {
    const el = document.querySelector<HTMLElement>(`[data-section="${name}"]`)!;
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY);
  }, section);

/** Кадры с document_start: ловим подъём до того, как твин доиграет. */
const watchEntrance = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const frames: Frame[] = [];
    (window as unknown as { __inviteFrames: Frame[] }).__inviteFrames = frames;
    const tick = (): void => {
      const el = document.querySelector<HTMLElement>("[data-faq-invite]");
      if (el) {
        frames.push({
          opacity: getComputedStyle(el).opacity,
          inline: el.getAttribute("style") ?? "",
        });
      }
      if (frames.length < 90) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
};

const entranceFrames = (page: Page): Promise<Frame[]> =>
  page.evaluate(() => (window as unknown as { __inviteFrames: Frame[] }).__inviteFrames ?? []);

const givenPage = async (page: Page, url: string): Promise<void> => {
  captureConsole(page);
  await watchEntrance(page);
  await page.route("**/api/faq", (route) =>
    route.request().method() !== "POST"
      ? route.fulfill({ json: BOOTSTRAP })
      : route.fulfill({ json: { ok: true, text: "Ответ справки", mode: "llm" } }),
  );
  await page.goto(url);
  await expect(page.locator("[data-faq-invite]")).toHaveCount(1);
  // секция справки монтируется лениво — до клика окна в DOM нет
  await expect(page.locator("[data-faq-window]")).toHaveCount(0);
};

for (const url of ["/about.html", "/works.html"]) {
  test.describe(`${url}: desktop`, () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test("плашка видна без скролла, подъезжает и открывает окно", async ({ page }) => {
      await test.step("Given: внутренняя страница загружена", async () => {
        await givenPage(page, url);
      });

      await test.step("When: ждём конца въезда", async () => {
        await expect(page.locator("[data-faq-invite]")).toBeVisible();
        await expect.poll(async () => (await inviteState(page)).inline).toBe("");
      });

      await test.step("Then: состояние, подъём и клик", async () => {
        const state = await inviteState(page);
        expect(state).toMatchObject({
          ready: true,
          mode: "full",
          visibility: "visible",
          opacity: "1",
        });
        expect(state.width).toBeGreaterThan(100);
        const frames = await entranceFrames(page);
        expect(
          frames.some(
            (frame) => Number.parseFloat(frame.opacity) < 1 || frame.inline.includes("translate"),
          ),
        ).toBe(true);

        await page.click("[data-faq-invite-button]");
        await expect(page.locator("[data-faq-window]")).toBeVisible();
        await expect(page.locator("[data-faq-invite-button]")).toHaveAttribute(
          "aria-expanded",
          "true",
        );
        await page.keyboard.press("Escape");
        await expect(page.locator("[data-faq-window]")).toBeHidden();
        await expect(page.locator("[data-faq-invite]")).toBeVisible();
      });

      await test.step("Then: слои раскрываются вайпом по границам секций", async () => {
        // about: только переход hero → career; последние две главы тёмные
        // и остаются на одном светлом слое 1.
        const indices = url === "/about.html" ? [1] : [4];
        for (const index of indices) {
          const samples = await wipeSamples(page, index);
          expect(samples.some((value) => value > 1 && value < 99)).toBe(true);
          expect(samples.at(-1)!).toBeLessThan(1);
        }
      });

      await assertConsoleClean(page);
    });
  });

  test.describe(`${url}: desktop, reduced-motion`, () => {
    test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });

    test("подъём выключен: плашка сразу в конечном состоянии", async ({ page }) => {
      await givenPage(page, url);
      await expect(page.locator("[data-faq-invite]")).toBeVisible();
      const state = await inviteState(page);
      expect(state).toMatchObject({
        ready: true,
        mode: "full",
        inline: "",
        opacity: "1",
      });
      await assertConsoleClean(page);
    });
  });

  test.describe(`${url}: mobile`, () => {
    test.use({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });

    test("full наверху, compact после скролла, снова full наверху", async ({ page }) => {
      await test.step("Given: внутренняя страница загружена", async () => {
        await givenPage(page, url);
        await expect(page.locator("[data-faq-invite]")).toBeVisible();
      });

      await test.step("When: страница наверху", async () => {
        await expect.poll(() => modeOf(page)).toBe("full");
      });
      const top = await inviteState(page);
      expect(top.theme).toBe(TOP_THEME[url]);
      expect(top.textWidth).toBeGreaterThan(0);
      expect(top.width).toBeGreaterThan(top.textWidth);

      await test.step("When: скролл на 100px", async () => {
        await page.evaluate(() => window.scrollTo(0, 100));
        await expect.poll(() => modeOf(page)).toBe("compact");
      });
      // CSS сворачивает подпись за 0.25 s — ждём конца transition, а не
      // только смены атрибута.
      await expect.poll(async () => (await inviteState(page)).textWidth).toBe(0);
      const compact = await inviteState(page);
      expect(compact.width).toBeLessThan(top.width);

      await test.step("When: возврат наверх", async () => {
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect.poll(() => modeOf(page)).toBe("full");
      });
      await expect.poll(async () => (await inviteState(page)).textWidth).toBeGreaterThan(0);

      await test.step("Then: из compact открывается шторка", async () => {
        await page.evaluate(() => window.scrollTo(0, 100));
        await expect.poll(() => modeOf(page)).toBe("compact");
        await page.tap("[data-faq-invite-button]");
        await expect(page.locator("[data-faq-window]")).toBeVisible();
        await expect
          .poll(async () => (await page.locator("[data-faq-window]").boundingBox())?.height)
          .toBe(844);
        await page.tap("[data-faq-window-close]");
        await expect(page.locator("[data-faq-window]")).toBeHidden();
      });

      await assertConsoleClean(page);
    });

    test("тема по секциям и подъём иконки на футере", async ({ page }) => {
      const cases: Array<[string, string]> =
        url === "/about.html"
          ? [
              ["about-career", "1"],
              ["about-footer", "1"],
            ]
          : [["works-footer", "4"]];

      await test.step("Given: внутренняя страница загружена", async () => {
        await givenPage(page, url);
        await expect(page.locator("[data-faq-invite]")).toBeVisible();
        await expect.poll(() => themeOf(page)).toBe(TOP_THEME[url]);
      });

      await test.step("When: скролл по секциям", async () => {
        for (const [section, theme] of cases) {
          await scrollToSection(page, section);
          await expect.poll(() => themeOf(page)).toBe(theme);
        }
      });

      await test.step("Then: иконка поднята над строкой футера", async () => {
        await expect.poll(() => modeOf(page)).toBe("compact");
        await expect.poll(() => footerMetrics(page)).toMatchObject({ lifted: true, overlap: 0 });
        const metrics = await footerMetrics(page);
        expect(metrics.lift).not.toBe("");
        expect(metrics.radiusBottom).toBeGreaterThan(0);
      });

      await assertConsoleClean(page);
    });
  });
}
