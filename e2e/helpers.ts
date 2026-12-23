/** Общие хелперы E2E — по конвенциям docs/shared/testing.md §4:
    слушатель консоли с начала жизни страницы, навигация home
    с пропущенной заставкой, открытие меню, ассерты прибытия.
    Селекторы — data-*-хуки (src/anim/README.md). */
import { expect, type Locator, type Page } from "@playwright/test";

/** Цвета маршрутов шторки (src/anim/transition.ts ↔ constants.css,
    инвариант держит unit-тест transition.test.ts). */
export const ROUTE_COLORS = {
  "/": "rgb(38, 34, 32)",
  "/about": "rgb(250, 249, 246)",
  "/works": "rgb(237, 234, 230)",
} as const;

type Capture = { errors: string[] };

/** Реестр захватов на страницу: слушатели ставятся один раз, в момент
    первого обращения — сразу после создания страницы и до первого goto,
    так что любая ошибка boot'а попадает в захват. */
const captures = new WeakMap<Page, Capture>();

/** Захват консоли страницы: `console` (type "error") + `pageerror`.
    Ассерт чистоты — в конце теста (обязательный сопутствующий ассерт
    каждого сценария, §4). */
export function captureConsole(page: Page): Capture {
  let capture = captures.get(page);
  if (capture) return capture;
  capture = { errors: [] };
  page.on("console", (msg) => {
    if (msg.type() === "error") capture!.errors.push(msg.text());
  });
  page.on("pageerror", (err) => capture!.errors.push(String(err)));
  captures.set(page, capture);
  return capture;
}

/** Консоль страницы без ошибок (poll: ошибка могла прийти асинхронно
    незадолго до ассерта). */
export async function assertConsoleClean(page: Page): Promise<void> {
  await expect.poll(() => captureConsole(page).errors, { timeout: 2_000 }).toEqual([]);
}

/** Home с принудительным пропуском заставки (?splash=0) — штатный
    способ входа в тестах (§4: заставка управляется только URL). */
export async function gotoHome(page: Page): Promise<void> {
  await page.goto("/?splash=0");
}

/** Открыть полноэкранное меню: клик по бургеру + ожидание факта
    раскрытия (dialog[open] и aria-expanded="true"). */
export async function openMenu(page: Page): Promise<void> {
  await page.click("[data-menu-toggle]");
  await expect(page.locator("[data-menu]")).toHaveAttribute("open", "");
  await expect(page.locator("[data-menu-toggle]")).toHaveAttribute("aria-expanded", "true");
}

/** Открыть окно справки: клик по приглашению и ожидание монтирования секции.
    Секция монтируется лениво — до первого клика окна в DOM нет, поэтому
    клик идёт по обогащённому узлу приглашения `[data-faq-invite-button]`
    (это div с ролью кнопки, а не <button>). */
export async function openFaqWindow(page: Page): Promise<void> {
  await page.locator("[data-faq-invite-button]").click();
  await expect(page.locator("[data-faq-window]")).toHaveCount(1);
}

/** Клик по пункту меню с нужным href (ссылки меню — data-nav-item). */
export async function clickNavItem(page: Page, href: string): Promise<void> {
  await page.click(`[data-nav-item][href="${href}"]`);
}

/** Locator пункта меню по href (для читаемых ассертов). */
export function navItem(page: Page, href: string): Locator {
  return page.locator(`[data-nav-item][href="${href}"]`);
}

/** Нормализованный pathname (vite-MPA: суффикс .html срезается —
    так же, как в matchesLocation / routeColor). */
export function pathOf(page: Page): string {
  const raw = new URL(page.url()).pathname.replace(/\.html$/, "").replace(/\/$/, "");
  return raw === "/index" ? "/" : raw || "/";
}

/** Ожидание URL целевого маршрута. */
export async function waitForPath(page: Page, path: string): Promise<void> {
  await page.waitForURL((u) => {
    const p = u.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
    return p === path;
  });
  expect(pathOf(page)).toBe(path);
}

/** Шторка перехода чистая: computed opacity 0 (дефолт CSS) и inline
    opacity не остался. */
export async function expectCurtainClean(page: Page): Promise<void> {
  const curtain = page.locator("[data-page-transition]");
  await expect(curtain).toHaveCount(1);
  await expect.poll(async () => curtain.evaluate((el) => el.style.opacity)).toBe("");
  await expect.poll(async () => curtain.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
}

/** Ассерты прибытия после перехода (§4, обязательный набор):
    URL — целевой, шторка чистая, меню закрыто, консоль без ошибок. */
export async function assertArrival(page: Page, path: string): Promise<void> {
  await waitForPath(page, path);
  await expectCurtainClean(page);
  await expect(page.locator("[data-menu]")).not.toHaveAttribute("open", "");
  await expect(page.locator("[data-menu-toggle]")).toHaveAttribute("aria-expanded", "false");
  await assertConsoleClean(page);
}
