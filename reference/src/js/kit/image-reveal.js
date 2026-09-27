import gsap from "gsap";
import { prefersReducedMotion } from "./motion.js";

/** Image reveal: шторка clip-path на overlay + сдвиг картинки.
    Параметры из notes/animations.md §2 (0.7s power2.out, delay 0.2, xPercent -10). */
const defaults = { duration: 0.7, imageDelay: 0.2, xPercent: -10, ease: "power2.out" };

const setClip = (el, rightPercent) => {
  el.style.clipPath = `inset(0 ${rightPercent}% 0 0)`;
};

function resetPair(overlay, wrapper) {
  overlay.classList.add("opacity-0");
  gsap.set(overlay, { opacity: 0, visibility: "hidden" });
  setClip(overlay, 100);
  wrapper.classList.remove("opacity-0");
  gsap.set(wrapper, { opacity: 1, xPercent: 0, clearProps: "clipPath,transform" });
  wrapper.style.removeProperty("clip-path");
}

function primePair(overlay, wrapper, opts) {
  gsap.set(overlay, { opacity: 1, visibility: "visible" });
  setClip(overlay, 100);
  setClip(wrapper, 100);
  gsap.set(wrapper, { xPercent: opts.xPercent, force3D: true });
}

function playPair(overlay, wrapper, opts) {
  const o = { ...defaults, ...opts };
  const tl = gsap.timeline({ onComplete: () => resetPair(overlay, wrapper) });
  const state = { right: 100 };
  setClip(overlay, 100);
  gsap.set(overlay, { xPercent: 0, force3D: true });
  tl.to(state, { right: 0, duration: o.duration, ease: o.ease, onUpdate: () => setClip(overlay, state.right) }, 0);
  tl.to(overlay, { xPercent: -0.001, duration: o.duration, ease: o.ease, force3D: true }, 0);
  tl.to(wrapper, { xPercent: 0, duration: o.duration, ease: o.ease, force3D: true }, o.imageDelay);
  return tl;
}

/** Инициализация пар overlay+wrapper (для статичного вызова) */
export function playImageReveal(overlay, wrapper, opts = {}) {
  if (prefersReducedMotion()) {
    resetPair(overlay, wrapper);
    return gsap.timeline();
  }
  primePair(overlay, wrapper, { ...defaults, ...opts });
  wrapper.classList.remove("opacity-0");
  gsap.set(wrapper, { opacity: 1 });
  return playPair(overlay, wrapper, opts);
}

/** Скролл-инициализация всех [data-reveal-image-shell] в контейнере. */
export function initScrollImageReveals(container, opts = {}) {
  const pairs = [];
  for (const shell of container.querySelectorAll("[data-reveal-image-shell]")) {
    const overlay = shell.querySelector("[data-reveal-image-overlay]");
    const wrapper = shell.querySelector("[data-reveal-image]");
    if (overlay && wrapper) pairs.push({ overlay, wrapper });
  }
  if (pairs.length === 0) return () => {};

  if (prefersReducedMotion()) {
    for (const p of pairs) resetPair(p.overlay, p.wrapper);
    return () => {};
  }

  const tweens = [];
  const triggers = [];
  const arm = (pair, stOpts) => {
    primePair(pair.overlay, pair.wrapper, { ...defaults, ...opts });
    pair.wrapper.classList.remove("opacity-0");
    gsap.set(pair.wrapper, { opacity: 1 });
    let fired = false;
    triggers.push(
      gsap.context(() => {
        ScrollTrigger.create({
          ...stOpts,
          trigger: pair.wrapper,
          once: true,
          onEnter: () => {
            if (fired) return;
            fired = true;
            tweens.push(playPair(pair.overlay, pair.wrapper, opts));
          },
        });
      }),
    );
  };

  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    for (const p of pairs) arm(p, { containerAnimation: opts.containerAnimation, start: opts.horizontalStart ?? "left 80%" });
    return () => triggers.forEach((t) => t.kill(true));
  });
  mm.add("(max-width: 767px)", () => {
    for (const p of pairs) arm(p, { start: opts.start ?? "top 80%" });
    return () => triggers.forEach((t) => t.kill(true));
  });

  return () => {
    mm.revert();
    for (const t of tweens) t.kill();
  };
}

import { ScrollTrigger } from "gsap/ScrollTrigger";
