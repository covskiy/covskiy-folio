import { prefersReducedMotion } from "./motion.js";

/** Подчёркивания ссылок: CSS-анимации + data-фазы (см. notes/animations.md §3).
    Режимы: to (линия появляется при ховере), from (линия исчезает). */
const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

function attach(link, mode) {
  const reduced = prefersReducedMotion();
  const from = mode === "from";
  let filled = from;
  let target = from;
  let animating = false;

  const set = (state) => {
    link.dataset.underlineFilled = String(state);
    link.dataset.underlinePhase = "idle";
    filled = state;
    target = state;
    animating = false;
  };

  const sync = () => {
    if (reduced) {
      const hovered = link.matches(":hover") || link.matches(":focus-within");
      set(mode === "from" ? !hovered : hovered);
      return;
    }
    if (animating || filled === target) {
      link.dataset.underlineFilled = String(filled);
      if (!animating) link.dataset.underlinePhase = "idle";
      return;
    }
    animating = true;
    link.dataset.underlinePhase = filled ? "clear" : "fill";
  };

  const onEnter = () => {
    if (!canHover()) {
      target = from;
      sync();
      return;
    }
    const hovered = link.matches(":hover") || link.matches(":focus-within");
    target = mode === "from" ? (hovered ? false : from) : hovered;
    sync();
  };

  const onAnimationEnd = (e) => {
    if (e.target !== link || e.pseudoElement !== "::after") return;
    if (e.animationName !== "underline-fill-forward" && e.animationName !== "underline-clear-forward") return;
    set(e.animationName === "underline-fill-forward");
    if (filled !== target) sync();
  };

  link.addEventListener("pointerenter", onEnter);
  link.addEventListener("pointerleave", onEnter);
  link.addEventListener("focusin", onEnter);
  link.addEventListener("focusout", onEnter);
  link.addEventListener("animationend", onAnimationEnd);
  set(from);

  return () => {
    for (const ev of ["pointerenter", "pointerleave", "focusin", "focusout", "animationend"]) {
      link.removeEventListener(ev, onEnter);
      link.removeEventListener(ev, onAnimationEnd);
    }
    delete link.dataset.underlineFilled;
    delete link.dataset.underlinePhase;
  };
}

export function initFromUnderlines(root) {
  const offs = [...root.querySelectorAll("[data-from-link-underline]")].map((el) => attach(el, "from"));
  return () => offs.forEach((off) => off());
}

export function initToUnderlines(root) {
  const offs = [...root.querySelectorAll("[data-to-link-underline]")].map((el) => attach(el, "to"));
  return () => offs.forEach((off) => off());
}
