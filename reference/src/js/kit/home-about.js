import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion.js";
import { revealLines } from "./lines.js";
import { playImageReveal } from "./image-reveal.js";

gsap.registerPlugin(ScrollTrigger);

const resolveCA = (ca) => (typeof ca === "function" ? ca() : ca);

/** About-панель: группа reveal (label/intro/quote строки + портрет).
    Десктоп: containerAnimation "left 80%"; мобайл: "top 80%". once.
    См. notes/animations.md §10 (About) и чанк About.astro. */
export function initHomeAbout(section, { containerAnimation } = {}) {
  const trigger = section.querySelector("[data-about-reveal-group-trigger]");
  const label = section.querySelector("[data-about-reveal-label]");
  const intro = section.querySelector("[data-about-reveal-intro]");
  const quote = section.querySelector("[data-about-reveal-quote]");
  const shell = section.querySelector("[data-about-reveal-group-image-shell]");
  const overlay = shell?.querySelector("[data-reveal-image-overlay]");
  const image = shell?.querySelector("[data-reveal-image]");
  const targets = [label, intro, quote].filter(Boolean);
  if (!trigger || targets.length === 0 || !overlay || !image) return () => {};

  if (prefersReducedMotion()) {
    gsap.set(targets, { opacity: 1, clearProps: "opacity" });
    playImageReveal(overlay, image);
    return () => {};
  }

  const splits = [];
  const tweens = [];
  let fired = false;

  const play = () => {
    if (fired) return;
    fired = true;
    const tl = gsap.timeline();
    targets.forEach((el, i) => {
      const r = revealLines([el], { splitCollector: splits });
      r.pause(0);
      r.paused(false);
      tl.add(r, i * 0.12);
    });
    tl.add(playImageReveal(overlay, image), targets.length * 0.12);
    tweens.push(tl);
  };

  const mm = gsap.matchMedia();
  const ca = resolveCA(containerAnimation);
  mm.add("(min-width: 768px)", () => {
    const st = ScrollTrigger.create({ trigger, containerAnimation: ca, start: "left 80%", once: true, onEnter: play });
    return () => st.kill();
  });
  mm.add("(max-width: 767px)", () => {
    const st = ScrollTrigger.create({ trigger, start: "top 80%", once: true, onEnter: play });
    return () => st.kill();
  });

  return () => {
    mm.revert();
    for (const t of tweens) t.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
    tweens.length = 0;
  };
}
