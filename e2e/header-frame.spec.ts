/** E2E первого видимого кадра шапки (works / about) — docs/TESTING.md §5,
    таблица «Первый кадр шапки». Таймлайн computed-стилей собирается
    с document_start (page.addInitScript на каждом rAF) — только так
    ловится состояние, живущее один первый кадр. Ожидание: первый кадр,
    где шапка уже видима (opacity > 0.05), — сразу светлая тема, без
    проигранного перехода ink → cream.
    ЭТАП 3: оба теста обёрнуты в test.fail — известное мигание
    ink→cream при boot (дефолт --header-bg: var(--c-ink) применяется до
    JS-boot); сейчас они ДОЛЖНЫ падать как expected-fail, прогон остаётся
    зелёным. Починка мигания переведёт их в «unexpected pass» — сигнал
    снять test.fail. */
import { test, expect, type Page } from "@playwright/test";

type Sample = { t: number; bg: string; opacity: number };

const installHeaderProbe = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    const timeline: Array<{ t: number; bg: string; opacity: number }> = [];
    w.__hdrTimeline = timeline;
    const start = performance.now();
    const tick = (): void => {
      const header = document.querySelector<HTMLElement>("[data-intro-header]");
      if (header) {
        const cs = getComputedStyle(header);
        timeline.push({
          t: Math.round(performance.now() - start),
          bg: cs.backgroundColor,
          opacity: parseFloat(cs.opacity),
        });
        // пишем пока шапка не доиграла fade (opacity < 1), максимум ~3 с
        if (parseFloat(cs.opacity) >= 1 || performance.now() - start > 3_000) return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
};

const readTimeline = (page: Page): Promise<Sample[]> =>
  page.evaluate(() => (window as unknown as Record<string, unknown>).__hdrTimeline as Sample[]);

/** Первый видимый кадр (opacity > 0.05) — светлая тема маршрута. */
const expectFirstVisibleFrameLight = async (page: Page, lightBg: string): Promise<void> => {
  // таймлайн пишется с document_start; ждём, пока fade шапки начался
  await expect
    .poll(async () => {
      const timeline = await readTimeline(page);
      return timeline.some((s) => s.opacity > 0.05);
    })
    .toBe(true);
  const timeline = await readTimeline(page);
  const first = timeline.find((s) => s.opacity > 0.05);
  expect(first, `сэмплы: ${JSON.stringify(timeline)}`).toBeDefined();
  expect(first!.bg).toBe(lightBg);
};

test.describe("Первый видимый кадр шапки", () => {
  // этап 3: известное мигание ink→cream при boot — тесты обязаны падать
  test.fail(
    "Когда открывается /about.html — первый видимый кадр шапки уже светлый",
    async ({ page }) => {
      await installHeaderProbe(page);
      await page.goto("/about.html");
      await expectFirstVisibleFrameLight(page, "rgb(250, 249, 246)");
    },
  );

  test.fail(
    "Когда открывается /works.html — первый видимый кадр шапки уже светлый",
    async ({ page }) => {
      await installHeaderProbe(page);
      await page.goto("/works.html");
      await expectFirstVisibleFrameLight(page, "rgb(237, 234, 230)");
    },
  );
});
