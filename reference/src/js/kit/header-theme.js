import { prefersReducedMotion } from "./motion.js";

/** Тема шапки по секциям: data-header-bg/text/border → CSS-переменные.
    См. notes/animations.md §4. */
const SELECTOR = "[data-header-bg][data-header-text]";

const themeOf = (el) => {
  if (el.getAttribute("aria-hidden") === "true") return null;
  const bg = el.dataset.headerBg;
  const text = el.dataset.headerText;
  if (!bg || !text) return null;
  return { bg, text, border: el.dataset.headerBorder ?? "#5a524d" };
};

const containsPoint = (el, x, y) => {
  const r = el.getBoundingClientRect();
  return x >= r.left && x < r.right && y >= r.top && y < r.bottom;
};

function sectionUnder(sections, header) {
  const r = header.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  for (const s of sections) {
    if (s.getAttribute("aria-hidden") !== "true" && containsPoint(s, x, y)) return s;
  }
  // фолбэк: секция с максимальным вертикальным перекрытием центра шапки
  // (x игнорируем — рельс может не перекрываться секциями по горизонтали)
  let best = null;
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

export function applyTheme(header, theme) {
  header.style.setProperty("--header-bg", theme.bg);
  header.style.setProperty("--header-text", theme.text);
  header.style.setProperty("--header-border", theme.border);
  for (const rect of header.querySelectorAll("svg rect")) rect.setAttribute("fill", theme.text);
}

export function headerTransitionClass() {
  return prefersReducedMotion() ? "" : "transition-[background-color,color,border-color] duration-500 ease-out";
}

/** Подписка на скролл: обновлять тему шапки. onScroll — pub/sub страницы. */
export function initHeaderTheme(header, { onScroll }) {
  const sections = [...document.querySelectorAll(SELECTOR)];
  const update = () => {
    const s = sectionUnder(sections, header);
    const theme = s && themeOf(s);
    if (theme) applyTheme(header, theme);
  };
  const off = onScroll(update);
  update();
  return () => off();
}

/** Линия прогресса скролла: десктоп — scaleY (рельс), мобайл — scaleX
    (горизонтальная линия под топ-баром). См. чанк Header (функция A). */
export function initHeaderScrollProgress(header, { onScroll }) {
  const el = header.querySelector("[data-header-scroll-progress]");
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
  window.addEventListener("resize", schedule, { passive: true });
  return () => {
    off();
    window.removeEventListener("resize", schedule);
    if (raf) cancelAnimationFrame(raf);
    el.style.removeProperty("transform");
  };
}
