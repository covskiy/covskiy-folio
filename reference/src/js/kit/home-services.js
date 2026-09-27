import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion.js";

gsap.registerPlugin(ScrollTrigger);

const CLIP_HIDDEN = "inset(100% 0% 0% 0%)";
const CLIP_OPEN = "inset(0% 0% 0% 0%)";
const CLIP_CLOSED = "inset(0% 0% 100% 0%)";
const DUR = 0.8;
const EASE = "power3.out";
const isDesktop = () => window.matchMedia("(min-width: 768px)").matches;

/** Services: десктоп — фон пункта раскрывается clip-path на ховер (yPercent 6→−3,
    закрытие → −9); мобайл — появление autoAlpha+scale 1.2 по скроллу
    (toggleActions play reverse play reverse). См. notes/animations.md §10 и чанк Services. */
export function initHomeServices(section) {
  const items = [...section.querySelectorAll("[data-service-item]")];
  if (items.length === 0) return () => {};

  const mm = gsap.matchMedia();

  mm.add("(min-width: 768px)", () => {
    const offs = [];
    for (const item of items) {
      const reveal = item.querySelector("[data-service-bg-reveal]");
      const media = item.querySelector("[data-service-bg-media]");
      if (!reveal || !media) continue;
      gsap.set(reveal, { clipPath: CLIP_HIDDEN, force3D: true });
      gsap.set(media, { yPercent: 6, force3D: true });

      const reset = () => {
        gsap.set(reveal, { clipPath: CLIP_HIDDEN });
        gsap.set(media, { yPercent: 6 });
      };
      const open = () => {
        gsap.killTweensOf([reveal, media]);
        if (prefersReducedMotion()) {
          gsap.set(reveal, { clipPath: CLIP_OPEN });
          gsap.set(media, { yPercent: -3 });
          return;
        }
        gsap
          .timeline()
          .to(reveal, { clipPath: CLIP_OPEN, duration: DUR, ease: EASE }, 0)
          .to(media, { yPercent: -3, duration: DUR, ease: EASE }, 0);
      };
      const close = () => {
        gsap.killTweensOf([reveal, media]);
        if (prefersReducedMotion()) {
          reset();
          return;
        }
        gsap
          .timeline({ onComplete: reset })
          .to(reveal, { clipPath: CLIP_CLOSED, duration: DUR, ease: EASE }, 0)
          .to(media, { yPercent: -9, duration: DUR, ease: EASE }, 0);
      };
      const onLeave = (e) => {
        const to = e.relatedTarget;
        (to instanceof Node && item.contains(to)) || close();
      };
      item.addEventListener("pointerenter", open);
      item.addEventListener("pointerleave", onLeave);
      item.addEventListener("focusin", open);
      item.addEventListener("focusout", onLeave);
      offs.push(() => {
        item.removeEventListener("pointerenter", open);
        item.removeEventListener("pointerleave", onLeave);
        item.removeEventListener("focusin", open);
        item.removeEventListener("focusout", onLeave);
        gsap.killTweensOf([reveal, media]);
        reset();
      });
    }
    return () => {
      for (const fn of offs) fn();
    };
  });

  mm.add("(max-width: 767px)", () => {
    const triggers = [];
    const tweens = [];
    for (const item of items) {
      const reveal = item.querySelector("[data-service-bg-reveal]");
      const media = item.querySelector("[data-service-bg-media]");
      if (!reveal || !media) continue;
      gsap.set(reveal, { clipPath: CLIP_OPEN, autoAlpha: 0, force3D: true });
      gsap.set(media, { scale: 1, transformOrigin: "center center", force3D: true });
      if (prefersReducedMotion()) {
        gsap.set(reveal, { autoAlpha: 1 });
        continue;
      }
      const tl = gsap
        .timeline({ paused: true })
        .to(reveal, { autoAlpha: 1, duration: DUR, ease: EASE }, 0)
        .to(media, { scale: 1.2, duration: DUR, ease: EASE }, 0);
      tweens.push(tl);
      triggers.push(
        ScrollTrigger.create({
          trigger: item,
          start: "bottom bottom",
          end: "top top",
          toggleActions: "play reverse play reverse",
          animation: tl,
        }),
      );
    }
    return () => {
      for (const t of triggers) t.kill();
      for (const t of tweens) t.kill();
      gsap.set(
        items.flatMap((i) => [i.querySelector("[data-service-bg-reveal]"), i.querySelector("[data-service-bg-media]")]).filter(Boolean),
        { clearProps: "all" },
      );
    };
  });

  return () => mm.revert();
}
