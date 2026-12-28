// Общий boot страницы: GSAP-каркас, шапка, меню, переходы, подчёркивания.
// Стили и шрифты здесь НЕ подключаются — они живут в ./styles.ts
// (статический граф каждой точки входа), иначе @font-face и слои CSS
// приезжали бы асинхронным чанком вместе с GSAP.
//
// GSAP-каркас Фазы 3: регистрация плагинов — один раз здесь. Observer
// нужен драйву works в Фазе 5; регистрация бесплатна, ставим сразу
// (заложено с Фазы 3). Модули — в src/anim/, словарь data-хуков — в
// src/anim/README.md.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Observer } from "gsap/Observer";
import { SplitText } from "gsap/SplitText";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { createLenis } from "../anim/lenis";
import { prefersReducedMotion } from "../anim/motion";
import { onScrollLockChange } from "../anim/scroll-lock";
import {
  markIntroDone,
  markIntroStart,
  markPageReady,
  onIntroDone,
  onPageReady,
} from "../anim/gate";
import { initFromUnderlines, initToUnderlines } from "../anim/underline";
import { initCopyContacts } from "../anim/copy";
import { initPageTransitions } from "../anim/transition";
import { initFullscreenMenu } from "../anim/menu";
import { initTabletOrientationNotice } from "../anim/tablet-orientation-notice";
import { initHeaderTheme, initHeaderScrollProgress } from "../anim/header-theme";
import { initHeaderChapter } from "../anim/header-chapter";
import { setSplit, setFullState, morphIntroToFull } from "../anim/menu-icon";
import { initFaqInvite } from "../chat/chat-invite-mount";

// Debug-подсветка границ. Vite заменяет import.meta.env.DEV константой на
// этапе сборки: в prod ветка мертва и импорт выпадает из бандла целиком.
if (import.meta.env.DEV) {
  import("../css/debug.css");
}

gsap.registerPlugin(ScrollTrigger, Observer, SplitText, DrawSVGPlugin);
// Мобильные браузеры кидают resize при каждом прятаньи/показе адресной
// строки; без флага ScrollTrigger на каждом таком resize пересчитывает
// пины — контент дёргается посреди скролла. Настоящие повороты экрана
// и десктопный resize флаг не трогает.
ScrollTrigger.config({ ignoreMobileResize: true });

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
// создаём вовсе — нативный скролл.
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
// доезжают fade'ом 0.8s power3.out.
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
// Копирование контактов футера — заодно: кнопок на works/* нет, модуль
// вернёт пустой cleanup.
cleanups.push(initFromUnderlines(document), initToUnderlines(document), initCopyContacts(document));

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
    // лейбл главы в мобильном топ-баре: тот же хит-тест секций и fan-out
    initHeaderChapter(header, { onScroll }),
  );
  const fanOut = () => {
    for (const fn of scrollSubs) fn();
  };
  window.addEventListener("scroll", fanOut, { passive: true });
  cleanups.push(() => window.removeEventListener("scroll", fanOut));
}

// Секция справки: в HTML уже лежит статический <div data-faq-invite>Нейросправка</div>.
// По гейту `page-ready` JS обогащает этот же узел до плашки (5 слоёв темы,
// глиф), но НЕ монтирует окно и не делает запросов: код окна приезжает ленивым
// чанком по первому клику и тогда же секция создаётся (chat-invite-mount.ts →
// chat-window.ts). Въезд/тему плашки ведут home-boot.ts
// (chat-invite.ts) на home и about.ts/works.ts на внутренних страницах —
// их колбэки page-ready встают в очередь после этого. Cleanup — pagehide.
onPageReady(() => {
  cleanups.push(initFaqInvite());
});

// Отладочный доступ для проверки поведения:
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
