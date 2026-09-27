import gsap from "gsap";
import SplitType from "split-type";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion, mobileScale } from "./motion.js";
import { resolveCA } from "./story-util.js";

gsap.registerPlugin(ScrollTrigger);

/** Footer «Next chapter»: слова заголовка (1.7s / stagger 0.2 / power3.out,
    origin 50% 100%), затем блок «Contact to» (строки 1s power3.out, вторая +0.12).
    Десктоп: containerAnimation "left 60%"; мобайл: "top 70%". См. чанк Footer.astro. */
export function initHomeFooter(section, { containerAnimation } = {}) {
  const heading = section.querySelector("[data-char-line-heading]");
  const contact = section.querySelector(".footer-contact[data-reveal-line]");
  if (!heading || !contact) return () => {};
  const ca = resolveCA(containerAnimation);

  if (prefersReducedMotion()) {
    gsap.set([heading, contact], { opacity: 1, clearProps: "opacity" });
    heading.removeAttribute("aria-hidden");
    return () => {};
  }

  const scale = mobileScale();
  const splits = [];
  const tweens = [];
  let fired = false;

  const play = () => {
    if (fired) return;
    fired = true;
    const words = [];
    for (const lineText of [...heading.querySelectorAll("[data-name-line-text]")]) {
      const split = new SplitType(lineText, { types: "words" });
      splits.push(split);
      words.push(...(split.words || []).filter((w) => w.textContent.trim() !== ""));
    }
    const lines = [...contact.querySelectorAll("[data-line]")];
    const tl = gsap.timeline({
      onComplete: () => {
        heading.removeAttribute("aria-hidden");
        for (const w of words) gsap.set(w, { clearProps: "willChange" });
      },
    });
    tl.set(heading, { opacity: 1 }, 0);
    tl.set(words, { willChange: "transform", force3D: true }, 0);
    tl.fromTo(
      words,
      { yPercent: 102, opacity: 1, transformOrigin: "50% 100%", force3D: true },
      { yPercent: 0, opacity: 1, duration: 1.7 * scale, ease: "power3.out", stagger: 0.2 * scale, force3D: true },
      0,
    );
    tl.set(contact, { opacity: 1 }, `>-=${0.8 * scale + 0.13 * scale * Math.max(0, words.length - 1)}`);
    tl.set(lines, { willChange: "transform", force3D: true }, "<");
    lines.forEach((line, i) => {
      tl.fromTo(
        line,
        { yPercent: 102, opacity: 1, force3D: true },
        { yPercent: 0, opacity: 1, duration: 1 * scale, ease: "power3.out", force3D: true },
        i === 0 ? "<" : "<0.12",
      );
    });
    tweens.push(tl);
  };

  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    const st = ScrollTrigger.create({ trigger: heading, containerAnimation: ca, start: "left 60%", once: true, onEnter: play });
    return () => st.kill();
  });
  mm.add("(max-width: 767px)", () => {
    const st = ScrollTrigger.create({ trigger: heading, start: "top 70%", once: true, onEnter: play });
    return () => st.kill();
  });

  return () => {
    mm.revert();
    for (const t of tweens) t.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
  };
}
