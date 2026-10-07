// Шрифтовая пара Фазы 1 (выбор 2026-10-04 на dev/palette.html, см.
// PROGRESS.md): акцидентная Russo One + текстовая Onest. Обе OFL,
// self-host через npm; index.css несет все сабсеты с unicode-range —
// кириллица подгружается сама, лишние сабсеты браузер не качает.
// Вес display фиксирует --font-weight-display (faux bold запрещён).
import "@fontsource/russo-one";
import "@fontsource-variable/onest";

import "../css/layers.css";
import "../css/reset.css";
import "../css/constants.css";
import "../css/tokens.css";
import "../css/base.css";
import "../css/components/header.css";
import "../css/components/panel.css";
import "../css/components/work-cover.css";
import "../css/components/footer.css";
import "../css/components/anim.css";
import "../css/components/menu.css";
import "../css/components/transition.css";
import "../css/components/tablet-orientation-notice.css";

// GSAP-каркас Фазы 3: регистрация плагинов — один раз здесь. Observer
// нужен драйву works в Фазе 5; регистрация бесплатна, ставим сразу
// (по TODO Фазы 3). Модули — в src/anim/, словарь data-хуков — в
// src/anim/README.md.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Observer } from "gsap/Observer";
import { createLenis } from "../anim/lenis";
import { prefersReducedMotion } from "../anim/motion";
import { onScrollLockChange } from "../anim/scroll-lock";
import { markIntroDone, markIntroStart, markPageReady, onIntroDone } from "../anim/gate";
import { initFromUnderlines, initToUnderlines } from "../anim/underline";
import { initPageTransitions } from "../anim/transition";
import { initFullscreenMenu } from "../anim/menu";
import { initTabletOrientationNotice } from "../anim/tablet-orientation-notice";
import { initHeaderTheme, initHeaderScrollProgress } from "../anim/header-theme";
import { setSplit, setFullState, morphIntroToFull } from "../anim/menu-icon";

gsap.registerPlugin(ScrollTrigger, Observer);

const path = location.pathname;
const isActive = (href: string | null): boolean => {
  if (!href) return false;
  const target = new URL(href, location.href).pathname;
  return target === path || (target === "/" && path === "/index.html");
};

for (const link of document.querySelectorAll<HTMLAnchorElement>("header nav a")) {
  if (isActive(link.getAttribute("href"))) link.setAttribute("aria-current", "page");
}

const year = document.querySelector<HTMLElement>("[data-year]");
if (year) year.textContent = String(new Date().getFullYear());

// Протокол teardown: каждый анимационный модуль возвращает функцию
// уборки; pagehide без bfcache-persisted прогоняет все. Возврат по
// bfcache (persisted) состояние не трогает — страница оживает как была.
const cleanups: Array<() => void> = [];

// Lenis: плавный скролл на всех страницах. Под reduced-motion не
// создаём вовсе — нативный скролл (решение Фазы 3, см. PROGRESS.md).
// Home стартует заблокированным: прелоадер держит страницу до конца
// интро и открывает замок сам (scroll-lock.ts — единый владелец).
const reduced = prefersReducedMotion();
let lenisApi: ReturnType<typeof createLenis> | null = null;
if (!reduced) {
  lenisApi = createLenis({
    startScrollLocked: document.body.dataset.page === "home",
  });
  cleanups.push(onScrollLockChange(lenisApi.setScrollLocked), lenisApi.destroy);
}

// Планшетный notice «поверните экран»: в портрете 768–1024px CSS
// показывает заглушку, модуль держит замок скролла. После блока Lenis —
// чтобы стартовая блокировка на планшете доезжала до его подписки на
// замок. undefined — на страницах без разметки notice (dev/palette).
const tabletNoticeCleanup = initTabletOrientationNotice();
if (tabletNoticeCleanup) cleanups.push(tabletNoticeCleanup);

// Гейты на внутренних страницах открываются сразу: прелоадер живёт
// только на home — там гейтами и fade'ом шапки (2.5s / delay 0.5)
// ведёт preloader.ts (инициализация в home.ts). Внутренние страницы
// доезжают fade'ом 0.8s power3.out — параметр эталона.
const header = document.querySelector<HTMLElement>("[data-intro-header]");
if (document.body.dataset.page !== "home") {
  markIntroStart();
  markIntroDone();
  markPageReady();

  if (header) {
    if (reduced) gsap.set(header, { opacity: 1 });
    else gsap.to(header, { opacity: 1, duration: 0.8, ease: "power3.out" });
  }
}

// Подчёркивания: CSS-стейт-машина без GSAP, на всех страницах.
cleanups.push(initFromUnderlines(document), initToUnderlines(document));

// Переходы между страницами (Фаза 4): перехват кликов + шторка
// «покрыть → уйти»; сброс шторки на pagehide модуль ведёт сам.
cleanups.push(initPageTransitions());

// Меню (Фаза 4): <dialog> fullscreen + морф бургера. Тоггл disabled
// в разметке — включается по page-ready (home: после интро).
cleanups.push(initFullscreenMenu());
if (document.querySelector("[data-section='loading']")) {
  // home: иконка стартует split (интро) и доезжает до full 2s
  setSplit();
  onIntroDone(() => morphIntroToFull());
} else {
  setFullState();
}

// Тема шапки по секциям + прогресс скролла (Фаза 4): pub/sub одного
// скролла — window scroll (Lenis крутит нативный скролл, события
// текут; горизонталка home тоже меняет scrollY пина).
if (header) {
  const scrollSubs = new Set<() => void>();
  const onScroll = (fn: () => void): (() => void) => {
    scrollSubs.add(fn);
    return () => {
      scrollSubs.delete(fn);
    };
  };
  cleanups.push(
    initHeaderTheme(header, { onScroll }),
    initHeaderScrollProgress(header, { onScroll }),
  );
  const fanOut = () => {
    for (const fn of scrollSubs) fn();
  };
  window.addEventListener("scroll", fanOut, { passive: true });
  cleanups.push(() => window.removeEventListener("scroll", fanOut));
}

// Отладочный доступ для сверок поведения — как window.__kw у эталона:
// в консоли/тестах можно крутить timeScale, дёргать lenis.scrollTo.
// В конце файла: lenisApi к этому моменту объявлен. Vite вырезает
// ветку из прод-бандла.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__anim = {
    gsap,
    ScrollTrigger,
    Observer,
    lenis: lenisApi?.lenis ?? null,
  };
}

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
