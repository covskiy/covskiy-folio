import { prefersReducedMotion } from "./motion";

/** Подчёркивания ссылок (порт kit/underline.js): CSS-анимации + data-фазы.
    GSAP не участвует: JS — стейт-машина, ведёт атрибуты
    data-underline-phase (fill|clear|idle) и data-underline-filled;
    анимацию делает CSS (anim.css), синхронизация — по animationend.
    Режимы: to (линия появляется при ховере), from (исчезает).
    reduced-motion и тач-устройства — мгновенные состояния без анимации. */

const canHover = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

type Mode = "to" | "from";

function attach(link: HTMLElement, mode: Mode): () => void {
  const reduced = prefersReducedMotion();
  const from = mode === "from";
  let filled = from;
  let target = from;
  let animating = false;

  const set = (state: boolean) => {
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

  const onAnimationEnd = (e: AnimationEvent) => {
    if (e.target !== link || e.pseudoElement !== "::after") return;
    if (
      e.animationName !== "underline-fill-forward" &&
      e.animationName !== "underline-clear-forward"
    )
      return;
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
    link.removeEventListener("pointerenter", onEnter);
    link.removeEventListener("pointerleave", onEnter);
    link.removeEventListener("focusin", onEnter);
    link.removeEventListener("focusout", onEnter);
    link.removeEventListener("animationend", onAnimationEnd);
    delete link.dataset.underlineFilled;
    delete link.dataset.underlinePhase;
  };
}

/** data-from-link-underline: линия есть, исчезает при ховере. */
export function initFromUnderlines(root: ParentNode): () => void {
  const offs = [...root.querySelectorAll<HTMLElement>("[data-from-link-underline]")].map((el) =>
    attach(el, "from"),
  );
  return () => offs.forEach((off) => off());
}

/** data-to-link-underline: линия появляется при ховере. */
export function initToUnderlines(root: ParentNode): () => void {
  const offs = [...root.querySelectorAll<HTMLElement>("[data-to-link-underline]")].map((el) =>
    attach(el, "to"),
  );
  return () => offs.forEach((off) => off());
}
