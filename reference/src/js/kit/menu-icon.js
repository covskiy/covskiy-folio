import gsap from "gsap";
import { prefersReducedMotion } from "./motion.js";

/** Морфинг иконки меню: статичная средняя линия + upper/lower.
    Состояния (см. notes/animations.md §5 и чанк menuIconBars):
    split — 16/16 со сдвигом (интро home), full — 32/32 (покой),
    collapsed — 0 (меню открыто: остаётся только средняя линия). */
const bars = () => {
  const lower = document.querySelector("[data-menu-icon-bar='lower']");
  const upper = document.querySelector("[data-menu-icon-bar='upper']");
  return lower && upper ? { lower, upper } : null;
};

const setSplitState = (b) => {
  b.lower.setAttribute("width", "16");
  b.upper.setAttribute("x", "16");
  b.upper.setAttribute("width", "16");
};
export const setFullState = () => {
  const b = bars();
  if (!b) return;
  b.lower.setAttribute("width", "32");
  b.upper.setAttribute("x", "0");
  b.upper.setAttribute("width", "32");
};
export const setCollapsedState = () => {
  const b = bars();
  if (!b) return;
  b.lower.setAttribute("width", "0");
  b.upper.setAttribute("x", "32");
  b.upper.setAttribute("width", "0");
};

/** split → full, 2s power2.out (завершение интро на home) */
export function morphIntroToFull(onDone) {
  const b = bars();
  if (!b) return onDone?.();
  if (prefersReducedMotion()) {
    setFullState();
    return onDone?.();
  }
  gsap
    .timeline({ defaults: { ease: "power2.out" }, onComplete: () => onDone?.() })
    .fromTo(b.lower, { attr: { width: 16 } }, { attr: { width: 32 }, duration: 2 }, 0)
    .fromTo(b.upper, { attr: { x: 16, width: 16 } }, { attr: { x: 0, width: 32 }, duration: 2 }, 0);
}

/** → collapsed, 0.7s power2.inOut (меню открывается) */
export function morphToCollapsed() {
  const b = bars();
  if (!b) return;
  if (prefersReducedMotion()) return setCollapsedState();
  gsap.killTweensOf([b.lower, b.upper]);
  gsap
    .timeline({ defaults: { ease: "power2.inOut" } })
    .to(b.lower, { attr: { width: 0 }, duration: 0.7 }, 0)
    .to(b.upper, { attr: { x: 32, width: 0 }, duration: 0.7 }, 0);
}

/** → full, 0.7s power2.inOut (меню закрывается) */
export function morphToFull() {
  const b = bars();
  if (!b) return;
  if (prefersReducedMotion()) return setFullState();
  gsap.killTweensOf([b.lower, b.upper]);
  gsap
    .timeline({ defaults: { ease: "power2.inOut" } })
    .to(b.lower, { attr: { width: 32 }, duration: 0.7 }, 0)
    .to(b.upper, { attr: { x: 0, width: 32 }, duration: 0.7 }, 0);
}

/** split-состояние без анимации (старт home-интро) */
export function setSplit() {
  const b = bars();
  if (b) setSplitState(b);
}
