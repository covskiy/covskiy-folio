import gsap from "gsap";
import { prefersReducedMotion } from "./motion";

/** Морфинг иконки меню (порт kit/menu-icon.js): статичная средняя
    полоска + upper/lower rect'ы из разметки шапки. Состояния
    (notes/animations.md §5): split — 16/16 со сдвигом (интро home),
    full — 32/32 (покой), collapsed — 0 (меню открыто: остаются две
    крайние полоски схлопнутыми, видна только средняя). Переключения —
    attr-твины rect'ов; reduced-motion — мгновенные состояния, ноль
    твинов. Полоски красятся через currentColor: тема шапки меняет
    color с CSS-transition, ручной repaint rect'ов эталона не нужен.

    Хуки: [data-menu-icon-bar="lower"|"upper"]. Владелец состояний —
    common.ts (split/full по наличию интро), menu.ts (collapsed/full
    на открытие/закрытие меню). */

type Bars = { lower: SVGRectElement; upper: SVGRectElement };

const bars = (): Bars | null => {
  const lower = document.querySelector<SVGRectElement>("[data-menu-icon-bar='lower']");
  const upper = document.querySelector<SVGRectElement>("[data-menu-icon-bar='upper']");
  return lower && upper ? { lower, upper } : null;
};

const setSplitState = (b: Bars): void => {
  b.lower.setAttribute("width", "16");
  b.upper.setAttribute("x", "16");
  b.upper.setAttribute("width", "16");
};

export const setFullState = (): void => {
  const b = bars();
  if (!b) return;
  b.lower.setAttribute("width", "32");
  b.upper.setAttribute("x", "0");
  b.upper.setAttribute("width", "32");
};

export const setCollapsedState = (): void => {
  const b = bars();
  if (!b) return;
  b.lower.setAttribute("width", "0");
  b.upper.setAttribute("x", "32");
  b.upper.setAttribute("width", "0");
};

/** split → full, 2s power2.out (завершение интро на home) */
export function morphIntroToFull(onDone?: () => void): void {
  const b = bars();
  if (!b) {
    onDone?.();
    return;
  }
  if (prefersReducedMotion()) {
    setFullState();
    onDone?.();
    return;
  }
  gsap
    .timeline({ defaults: { ease: "power2.out" }, onComplete: () => onDone?.() })
    .fromTo(b.lower, { attr: { width: 16 } }, { attr: { width: 32 }, duration: 2 }, 0)
    .fromTo(b.upper, { attr: { x: 16, width: 16 } }, { attr: { x: 0, width: 32 }, duration: 2 }, 0);
}

/** → collapsed, 0.7s power2.inOut (меню открывается) */
export function morphToCollapsed(): void {
  const b = bars();
  if (!b) return;
  if (prefersReducedMotion()) {
    setCollapsedState();
    return;
  }
  gsap.killTweensOf([b.lower, b.upper]);
  gsap
    .timeline({ defaults: { ease: "power2.inOut" } })
    .to(b.lower, { attr: { width: 0 }, duration: 0.7 }, 0)
    .to(b.upper, { attr: { x: 32, width: 0 }, duration: 0.7 }, 0);
}

/** → full, 0.7s power2.inOut (меню закрывается) */
export function morphToFull(): void {
  const b = bars();
  if (!b) return;
  if (prefersReducedMotion()) {
    setFullState();
    return;
  }
  gsap.killTweensOf([b.lower, b.upper]);
  gsap
    .timeline({ defaults: { ease: "power2.inOut" } })
    .to(b.lower, { attr: { width: 32 }, duration: 0.7 }, 0)
    .to(b.upper, { attr: { x: 0, width: 32 }, duration: 0.7 }, 0);
}

/** split-состояние без анимации (старт home-интро) */
export const setSplit = (): void => {
  const b = bars();
  if (b) setSplitState(b);
};
