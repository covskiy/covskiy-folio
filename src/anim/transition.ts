import gsap from "gsap";
import { prefersReducedMotion } from "./motion";

/** Переходы страниц (порт kit/transition.js): семантика эталона
    «покрыть → уйти» (notes/animations.md §7). WebGL-шум заменён
    цветной шторкой-диссолвом (решение Фазы 4): тайминг тот же —
    cover 0.85s power1.in, затем location.assign; ВХОДНОГО диссолва
    нет — новая страница появляется сразу. Цвет — data-transition-color
    ссылки или карта маршрутов (значения совпадают с константами:
    / → #262220 (--c-ink), /about → #faf9f6 (--c-paper), /works →
    #edeae6 (--c-cream)); .html-суффикс срезается — у нас vite-MPA.

    Шторка сбрасывается на pagehide БЕЗУСЛОВНО (свой слушатель, не
    cleanups-протокол с persisted-гейтом): снапшот bfcache обязан уйти
    на фон чистым, иначе «Назад» вернёт закрашенную страницу.

    Хук: [data-page-transition] (див есть в разметке страниц; модуль
    создаёт сам, если разметку сняли). */

const DURATION = 0.85;
const EASE = "power1.in";
const ROUTE_COLORS: Record<string, string> = {
  "/": "#262220",
  "/about": "#faf9f6",
  "/works": "#edeae6",
};

let curtain: HTMLElement | null = null;
let tween: gsap.core.Tween | null = null;

const curtainEl = (): HTMLElement => {
  if (!curtain) {
    curtain = document.querySelector<HTMLElement>("[data-page-transition]");
    if (!curtain) {
      curtain = document.createElement("div");
      curtain.className = "page-transition";
      curtain.setAttribute("data-page-transition", "");
      document.body.appendChild(curtain);
    }
  }
  return curtain;
};

export function setTransitionColor(hex: string): void {
  curtainEl().style.backgroundColor = hex;
}

/** Покрыть экран цветом, по завершении — onCovered (уход со страницы).
    Reduced-motion — переход мгновенный, без шторки. */
export function coverThenNavigate(onCovered: () => void): void {
  if (prefersReducedMotion()) {
    onCovered();
    return;
  }
  const c = curtainEl();
  tween?.kill();
  tween = gsap.fromTo(
    c,
    { opacity: 0 },
    { opacity: 1, duration: DURATION, ease: EASE, onComplete: onCovered },
  );
}

export function resetTransition(): void {
  tween?.kill();
  tween = null;
  curtainEl().style.removeProperty("opacity");
}

export function routeColor(url: string | URL, fallback = "#edeae6"): string {
  let u: URL;
  try {
    u = url instanceof URL ? url : new URL(url, window.location.href);
  } catch {
    return fallback;
  }
  if (u.origin !== window.location.origin) return fallback;
  const path = u.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
  if (path.startsWith("/works/") && path !== "/works") return "#faf9f6";
  return ROUTE_COLORS[path] ?? fallback;
}

/** Внутренняя цель перехода: URL ссылки, которую перехватываем, либо
    null (хеш-ссылка, target/download, диалог, чужой origin, тот же
    адрес). Живёт на уровне модуля — читает window.location. */
export function internalTarget(a: HTMLAnchorElement): URL | null {
  const href = a.getAttribute("href");
  if (
    !href ||
    href.startsWith("#") ||
    (a.target && a.target !== "_self") ||
    a.hasAttribute("download") ||
    a.closest("dialog")
  )
    return null;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }
  if (
    url.origin !== window.location.origin ||
    (url.protocol !== "http:" && url.protocol !== "https:")
  )
    return null;
  const current = new URL(window.location.href);
  if (
    (url.pathname === current.pathname &&
      url.search === current.search &&
      url.hash !== current.hash) ||
    url.href === current.href
  )
    return null;
  return url;
}

/** Перехват кликов по внутренним ссылкам → шторка → переход. */
export function initPageTransitions(): () => void {
  let running = false;
  const isModified = (e: MouseEvent) => e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;

  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || isModified(e)) return;
    const link =
      e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link) return;
    const url = internalTarget(link);
    if (url && !running) {
      running = true;
      setTransitionColor(link.dataset.transitionColor ?? routeColor(url));
      coverThenNavigate(() => window.location.assign(url.href));
      e.preventDefault();
    }
  };
  const onPageHide = () => {
    running = false;
    resetTransition();
  };

  document.addEventListener("click", onClick);
  window.addEventListener("pagehide", onPageHide);
  return () => {
    document.removeEventListener("click", onClick);
    window.removeEventListener("pagehide", onPageHide);
    resetTransition();
  };
}
