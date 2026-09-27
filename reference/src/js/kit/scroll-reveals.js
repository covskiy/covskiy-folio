import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion, mobileScale } from "./motion.js";
import { revealLines } from "./lines.js";

gsap.registerPlugin(ScrollTrigger);

/** Скролл-инициализация [data-reveal-line] внутри контейнера.
    Десктоп: внутри пина через containerAnimation, start "left 80%"; мобайл: "top 80%".
    См. notes/animations.md §1. */
export function initScrollLineReveals(container, opts = {}) {
  const targets = [...container.querySelectorAll("[data-reveal-line]")];
  if (container.matches("[data-reveal-line]")) targets.unshift(container);
  if (targets.length === 0) return () => {};

  if (prefersReducedMotion()) {
    gsap.set(targets, { opacity: 1, clearProps: "opacity" });
    targets.forEach((t) => t.setAttribute("data-line-ready", ""));
    return () => {};
  }

  const splits = [];
  const tweens = [];

  const arm = (el, stOpts) => {
    let fired = false;
    const st = ScrollTrigger.create({
      ...stOpts,
      trigger: el,
      once: true,
      onEnter: () => {
        if (fired) return;
        fired = true;
        el.setAttribute("data-line-ready", "");
        tweens.push(revealLines([el], { ...lineOpts(el), ...opts, splitCollector: splits }));
      },
    });
    return st;
  };

  const lineOpts = (el) => {
    const scale = mobileScale();
    return el.hasAttribute("data-loading-tagline") ? { staggerEach: 0.2, scale } : { scale };
  };

  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    const triggers = [];
    const rawCA = opts.containerAnimation;
    const containerAnimation = typeof rawCA === "function" ? rawCA() : rawCA;
    for (const el of targets) {
      // per-element override: data-reveal-horizontal-start
      const start = el.dataset.revealHorizontalStart ?? opts.horizontalStart ?? "left 80%";
      triggers.push(arm(el, { containerAnimation, start }));
    }
    return () => triggers.forEach((t) => t.kill());
  });
  mm.add("(max-width: 767px)", () => {
    const triggers = [];
    for (const el of targets) triggers.push(arm(el, { start: opts.start ?? "top 80%" }));
    return () => triggers.forEach((t) => t.kill());
  });

  return () => {
    mm.revert();
    for (const t of tweens) t.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
  };
}
