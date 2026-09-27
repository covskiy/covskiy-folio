import gsap from "gsap";
import { prefersReducedMotion } from "./motion.js";
import { setScrollLocked } from "./scroll-lock.js";
import { morphToCollapsed, morphToFull, setFullState, setCollapsedState } from "./menu-icon.js";
import { revealLines, hideLines } from "./lines.js";
import { initToUnderlines } from "./underline.js";
import { applyTheme } from "./header-theme.js";
import { routeColor, coverThenNavigate } from "./transition.js";
import { onIntroDone } from "./gate.js";

/** Полноэкранное меню (<dialog>). Параметры из notes/animations.md §9
    и чанка FullscreenMenu.astro. */
const CFG = {
  // базовый конфиг line-reveal внутри меню
  lines: { yPercent: 102, staggerEach: 0.07, duration: 1, ease: "power2.out", gapBetweenBlocks: 0.15 },
  socialBlockStagger: 0.1,
  itemsDuration: 0.7,
  itemsEase: "power2.out",
  itemOffset: 0.14, // старт пунктов: 0.14 + i * 0.15
  closeOffset: 0.12, // старт кнопки Close
  socialOffset: 0.22, // старт соцссылок: 0.22 + i * 0.1
  clipOpenDuration: 0.88,
  clipCloseDuration: 0.58,
  clipCloseDelay: 0.08,
  clipCloseFinish: 0.66,
};
const MENU_BG = "#2e2b28";
// палитра, в которую перекрашивается шапка, пока меню открыто
const HEADER_MENU_THEME = { bg: "#2e2b28", text: "#f3eee8", border: "#5a524d" };

/** Активный пункт по pathname/hash (в оригинале — функция Z). */
function matchesLocation(href) {
  const path = (window.location.pathname.replace(/\.html$/, "").replace(/\/$/, "")) || "/";
  const hash = window.location.hash;
  if (href === "/") return path === "/" && (hash === "" || hash === "#" || hash === "#site-top");
  if (href.startsWith("/#")) return path === "/" && hash === href.slice(1);
  if (href.startsWith("/")) return path === href.replace(/\/$/, "") || "/";
  return false;
}

function refreshActiveItems(menu) {
  for (const a of menu.querySelectorAll("a[data-nav-item]")) {
    const href = a.getAttribute("href");
    if (href && matchesLocation(href)) {
      a.setAttribute("aria-current", "page");
      a.dataset.navActive = "true";
    } else {
      a.removeAttribute("aria-current");
      delete a.dataset.navActive;
    }
  }
}

/** Внешняя ссылка (target/download/не-http(s)) — не перехватываем. */
function isExternal(a) {
  const href = a.getAttribute("href") ?? "";
  if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return true;
  let url;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return false;
  }
  return (url.protocol !== "http:" && url.protocol !== "https:") || url.origin !== window.location.origin;
}

export function initFullscreenMenu() {
  const menu = document.querySelector("[data-menu]");
  const panel = menu?.querySelector("[data-menu-panel]");
  const toggle = document.querySelector("#menu-toggle");
  const closeBtn = menu?.querySelector("[data-menu-close]");
  const main = document.querySelector("main");
  const header = document.querySelector("[data-intro-header]");
  if (!menu || !panel || !toggle) return () => {};

  const offUnderlines = initToUnderlines(panel);
  let open = false;
  let busy = false; // защита от двойного клика во время анимации
  let tl = null;
  let savedHeaderTheme = null;

  const lineEls = () => [...panel.querySelectorAll("[data-line]")];
  const itemBlocks = (a) =>
    [a.querySelector(".menu-num"), a.querySelector(".menu-text")].filter(Boolean);

  const saveHeaderTheme = () => {
    if (!header) return;
    savedHeaderTheme = {
      bg: header.style.getPropertyValue("--header-bg"),
      text: header.style.getPropertyValue("--header-text"),
      border: header.style.getPropertyValue("--header-border"),
    };
    applyTheme(header, HEADER_MENU_THEME);
  };
  const restoreHeaderTheme = () => {
    if (!header || !savedHeaderTheme) return;
    const { bg, text, border } = savedHeaderTheme;
    if (bg) header.style.setProperty("--header-bg", bg);
    else header.style.removeProperty("--header-bg");
    if (text) header.style.setProperty("--header-text", text);
    else header.style.removeProperty("--header-text");
    if (border) header.style.setProperty("--header-border", border);
    else header.style.removeProperty("--header-border");
    for (const rect of header.querySelectorAll("svg rect")) rect.setAttribute("fill", "currentColor");
    savedHeaderTheme = null;
  };

  const onKeydown = (e) => {
    if (e.key === "Escape" && menu.open && !busy) {
      e.preventDefault();
      hide();
    }
  };

  const show = () => {
    if (open || busy) return;
    open = true;
    busy = true;
    refreshActiveItems(menu);
    if (!menu.open) menu.show();
    toggle.setAttribute("aria-expanded", "true");
    setScrollLocked(true);
    morphToCollapsed();
    saveHeaderTheme();
    main?.setAttribute("inert", "");
    document.addEventListener("keydown", onKeydown, true);

    const finish = () => {
      busy = false;
      closeBtn?.focus({ preventScroll: true });
    };

    if (prefersReducedMotion()) {
      gsap.set(panel, { clearProps: "clipPath" });
      gsap.set(lineEls(), { opacity: 1, clearProps: "transform" });
      finish();
      return;
    }
    gsap.set(panel, { clipPath: "inset(0 100% 0 0)" });
    tl?.kill();
    tl = gsap.timeline({ defaults: { ease: "power3.out" }, onComplete: finish });
    tl.to(panel, { clipPath: "inset(0 0% 0 0)", duration: CFG.clipOpenDuration }, 0);
    // пункты: блоки (номер + текст) параллельно, старт 0.14 + i * 0.15
    menu.querySelectorAll("a[data-nav-item]").forEach((a, i) => {
      const blocks = itemBlocks(a);
      if (blocks.length)
        tl.add(
          revealLines(blocks, {
            ...CFG.lines,
            duration: CFG.itemsDuration,
            ease: CFG.itemsEase,
            parallelBlocks: true,
            revertOnComplete: false,
          }),
          CFG.itemOffset + i * CFG.lines.gapBetweenBlocks,
        );
    });
    if (closeBtn)
      tl.add(
        revealLines([closeBtn], { ...CFG.lines, duration: CFG.itemsDuration, ease: CFG.itemsEase, revertOnComplete: false }),
        CFG.closeOffset,
      );
    menu.querySelectorAll("[data-social-link]").forEach((s, i) => {
      tl.add(
        revealLines([s], { ...CFG.lines, duration: CFG.itemsDuration, ease: CFG.itemsEase, revertOnComplete: false }),
        CFG.socialOffset + i * CFG.lines.socialBlockStagger,
      );
    });
  };

  const hide = ({ immediate = false, then } = {}) => {
    if (!open || busy) return;
    busy = true;
    open = false;
    toggle.setAttribute("aria-expanded", "false");
    const finish = () => {
      if (menu.open) menu.close();
      restoreHeaderTheme();
      main?.removeAttribute("inert");
      document.removeEventListener("keydown", onKeydown, true);
      setScrollLocked(false);
      // гигиена перед следующим открытием (как te() в оригинале)
      gsap.set(panel, { clearProps: "clipPath" });
      gsap.set(lineEls(), { opacity: 0, clearProps: "transform,willChange" });
      busy = false;
      toggle.focus({ preventScroll: true });
      then?.();
    };

    if (immediate || prefersReducedMotion()) {
      setFullState();
      gsap.set(lineEls(), { opacity: 1, clearProps: "transform" });
      finish();
      return;
    }
    morphToFull();
    tl?.kill();
    tl = gsap.timeline({ defaults: { ease: "power3.in" }, onComplete: finish });
    // строки гаснут одновременно (fade, 1s power2.out) — экран уже уходит под клип
    tl.add(hideLines(lineEls(), { ...CFG.lines, parallelBlocks: true }), 0);
    tl.to(panel, { clipPath: "inset(0 100% 0 0)", duration: CFG.clipCloseDuration }, CFG.clipCloseDelay);
    tl.call(restoreHeaderTheme, null, CFG.clipCloseFinish);
  };

  const toggleClick = () => (menu.open ? hide() : show());
  toggle.addEventListener("click", toggleClick);
  for (const btn of menu.querySelectorAll("[data-menu-close]")) btn.addEventListener("click", () => hide());
  menu.addEventListener("close", () => {
    document.removeEventListener("keydown", onKeydown, true);
  });

  // ссылки меню: "#" — просто закрыть; внутренние — диссолв с цветом меню; внешние — мимо
  for (const a of menu.querySelectorAll("a[href]")) {
    a.addEventListener("click", (e) => {
      const href = a.getAttribute("href") ?? "";
      if (href === "#" || href === "") {
        e.preventDefault();
        hide();
        return;
      }
      if (isExternal(a)) return;
      e.preventDefault();
      if (open && !busy) {
        const color = a.dataset.transitionColor ?? routeColor(href, MENU_BG);
        try {
          coverThenNavigate(() => hide({ immediate: true, then: () => window.location.assign(a.href) }));
        } catch {
          hide({ immediate: true, then: () => window.location.assign(a.href) });
        }
      }
    });
  }

  const refresh = () => refreshActiveItems(menu);
  window.addEventListener("hashchange", refresh);
  window.addEventListener("popstate", refresh);
  refreshActiveItems(menu);

  onIntroDone(() => {
    toggle.disabled = false;
  });
  // на внутренних страницах иконка сразу в состоянии full (как Header-чанк C())
  if (!document.querySelector("[data-section='loading']")) setFullState();

  return () => {
    offUnderlines();
    window.removeEventListener("hashchange", refresh);
    window.removeEventListener("popstate", refresh);
    document.removeEventListener("keydown", onKeydown, true);
    tl?.kill();
    if (menu.open) menu.close();
    setScrollLocked(false);
  };
}
