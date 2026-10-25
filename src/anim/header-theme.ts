/** Тема шапки по секциям + линия прогресса скролла (порт
    kit/header-theme.js, notes/animations.md §4). Секции декларируют
    data-header-bg/text/border — значения через var()-токены (решение
    Фазы 4, эталон льёт сырые хексы). На скролле — геометрический
    хит-тест «секция под центром шапки», её цвета пишутся в
    --header-bg/text/border на шапке. Плавность — чистый CSS
    transition 0.5s из header.css (модуль только пишет переменные),
    кроме первичного применения: оно мгновенное — после первой записи
    модуль ставит шапке data-theme-ready, до того header.css держит
    transition: none (иначе на светлых страницах fade-in шапки
    проигрывает тёмный дефолт как вспышку);
    полоски бургера — currentColor и перекрашиваются тем же
    transition, ручной repaint rect'ов эталона не нужен.
    onScroll — pub/sub страницы (общий fan-out в common.ts). */

export type HeaderTheme = { bg: string; text: string; border: string };

const SELECTOR = "[data-header-bg][data-header-text]";

export const themeOf = (el: Element): HeaderTheme | null => {
  if (el.getAttribute("aria-hidden") === "true") return null;
  const bg = el.getAttribute("data-header-bg");
  const text = el.getAttribute("data-header-text");
  if (!bg || !text) return null;
  return {
    bg,
    text,
    border: el.getAttribute("data-header-border") ?? "var(--color-line-dark)",
  };
};

export const containsPoint = (el: Element, x: number, y: number): boolean => {
  const r = el.getBoundingClientRect();
  return x >= r.left && x < r.right && y >= r.top && y < r.bottom;
};

export function sectionUnder(sections: Element[], header: HTMLElement): Element | null {
  const r = header.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  for (const s of sections) {
    if (s.getAttribute("aria-hidden") !== "true" && containsPoint(s, x, y)) return s;
  }
  // фолбэк: секция с максимальным вертикальным перекрытием центра шапки
  // (x игнорируем — рельс может не перекрываться секциями по горизонтали)
  let best: Element | null = null;
  let bestOverlap = 0;
  for (const s of sections) {
    if (s.getAttribute("aria-hidden") === "true") continue;
    const b = s.getBoundingClientRect();
    if (y < b.top || y >= b.bottom) continue;
    const overlap = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      best = s;
    }
  }
  return best;
}

export function applyTheme(header: HTMLElement, theme: HeaderTheme): void {
  header.style.setProperty("--header-bg", theme.bg);
  header.style.setProperty("--header-text", theme.text);
  header.style.setProperty("--header-border", theme.border);
}

/** Подписка на скролл: обновлять тему шапки. */
export function initHeaderTheme(
  header: HTMLElement,
  { onScroll }: { onScroll: (fn: () => void) => () => void },
): () => void {
  const sections = [...document.querySelectorAll(SELECTOR)];
  const update = () => {
    // меню открыто — тема шапки принадлежит menu.ts (save/restore);
    // случайный скролл под меню не должен перебивать тему меню
    if (document.querySelector("dialog[open]")) return;
    const s = sectionUnder(sections, header);
    const theme = s && themeOf(s);
    if (theme) applyTheme(header, theme);
  };
  const off = onScroll(update);
  update();
  // Первичное применение темы — мгновенное: до data-theme-ready CSS
  // держит на шапке transition: none (header.css), иначе на светлых
  // страницах (works/about) fade-in шапки стартует с тёмного дефолта
  // ink и проигрывает его как вспышку. Атрибут — отложенно, следующим
  // кадром: в том же тике, что и запись переменных, браузер начал бы
  // transition в том же пересчёте стилей и мигание осталось бы.
  const raf = requestAnimationFrame(() => header.setAttribute("data-theme-ready", ""));
  return () => {
    off();
    cancelAnimationFrame(raf);
  };
}

/** Линия прогресса скролла: десктоп — scaleY (рельс), мобайл — scaleX
    (линия под топ-баром). CSS-старт scaleX(0)/scaleY(0) живёт в
    header.css: без JS прогресс просто не виден. */
export function initHeaderScrollProgress(
  header: HTMLElement,
  { onScroll }: { onScroll: (fn: () => void) => () => void },
): () => void {
  const el = header.querySelector<HTMLElement>("[data-header-scroll-progress]");
  if (!el) return () => {};
  const mq = window.matchMedia("(min-width: 768px)");
  let raf = 0;
  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / max));
    el.style.transform = mq.matches ? `scaleY(${p})` : `scaleX(${p})`;
  };
  const schedule = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      update();
    });
  };
  update();
  const off = onScroll(schedule);
  const onResize = () => schedule();
  window.addEventListener("resize", onResize, { passive: true });
  return () => {
    off();
    window.removeEventListener("resize", onResize);
    if (raf) cancelAnimationFrame(raf);
    el.style.removeProperty("transform");
  };
}
