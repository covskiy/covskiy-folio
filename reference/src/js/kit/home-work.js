import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion.js";
import { revealLines } from "./lines.js";
import { resolveCA } from "./story-util.js";

gsap.registerPlugin(ScrollTrigger);

const HOVER_SCALE = 0.45; // scale-появление превью
const EASE = "power3.out";
const isDesktop = () => window.matchMedia("(min-width: 768px)").matches;

/** Selected work: reveal списка, hover-поведение пунктов и превью-картинки.
    См. notes/animations.md §10 (Work) и чанк Work.astro. */
export function initHomeWork(section, { containerAnimation } = {}) {
  const list = section.querySelector("[data-work-list]");
  const lines = [...section.querySelectorAll("[data-work-line]")];
  const wraps = [...section.querySelectorAll("[data-work-item-text-wrap]")];
  const arrows = [...section.querySelectorAll("[data-work-item-arrow]")];
  const hoverLines = [...section.querySelectorAll("[data-work-hover-line]")];
  const preview = section.querySelector("[data-work-preview]");
  const placeholder = section.querySelector("[data-work-placeholder]");
  const images = [...section.querySelectorAll("[data-work-image]")];
  const items = [...section.querySelectorAll("[data-work-item-index]")];
  if (!list) return () => {};

  const ca = resolveCA(containerAnimation);
  const cleanups = [];
  const splits = [];
  let zTop = 0;

  gsap.set(images, { autoAlpha: 0, scale: 0, zIndex: 0 });
  gsap.set(hoverLines, { scaleX: 0 });
  placeholder && (placeholder.style.opacity = "1");

  const resetImage = (img) => {
    gsap.killTweensOf(img);
    gsap.set(img, { autoAlpha: 0, scale: 0, zIndex: 0, visibility: "hidden" });
  };

  const hidePreview = () => {
    if (preview && isDesktop()) placeholder.style.opacity = "1";
    for (const img of images) {
      if (Number(gsap.getProperty(img, "autoAlpha")) !== 1) continue;
      gsap.killTweensOf(img);
      gsap.to(img, {
        scale: 0,
        duration: HOVER_SCALE,
        ease: EASE,
        overwrite: "auto",
        onComplete: () => resetImage(img),
      });
    }
  };

  const showPreview = (index) => {
    if (!preview || !isDesktop()) return;
    const img = images.find((n) => n.dataset.workImage === index);
    if (!img) return;
    placeholder.style.opacity = "0";
    zTop += 1;
    const myZ = zTop;
    for (const other of images) {
      if (other !== img && Number(gsap.getProperty(other, "autoAlpha")) === 1) {
        gsap.killTweensOf(other);
        gsap.set(other, { scale: 1, autoAlpha: 1, zIndex: myZ - 1, visibility: "visible" });
      }
    }
    gsap.killTweensOf(img);
    gsap.set(img, { autoAlpha: 1, scale: 0, zIndex: myZ, visibility: "visible" });
    gsap.to(img, {
      scale: 1,
      duration: HOVER_SCALE,
      ease: EASE,
      overwrite: "auto",
      onComplete: () => {
        for (const other of images) {
          if (other.dataset.workImage === index) gsap.set(other, { scale: 1, autoAlpha: 1, zIndex: 1, visibility: "visible" });
          else resetImage(other);
        }
        zTop = 1;
      },
    });
  };

  const dimTexts = (index) => {
    wraps.forEach((w, i) => w.style.setProperty("opacity", i === Number(index) ? "1" : "0.25"));
    arrows.forEach((a, i) => a.style.setProperty("opacity", i === Number(index) ? "1" : "0"));
    if (hoverLines.length) {
      gsap.to(hoverLines, { scaleX: 0, duration: 0.3, ease: EASE, overwrite: "auto" });
      const target = hoverLines[Number(index)];
      if (target) gsap.to(target, { scaleX: 1, duration: 1, ease: EASE, overwrite: "auto" });
    }
  };

  const restoreTexts = () => {
    wraps.forEach((w) => w.style.removeProperty("opacity"));
    arrows.forEach((a) => a.style.setProperty("opacity", "0"));
    hoverLines.length && gsap.to(hoverLines, { scaleX: 0, duration: 1, ease: EASE, overwrite: "auto" });
  };

  // pointer-позиция: ховер восстанавливается после горизонтального скролла
  let px = 0;
  let py = 0;
  let hasPointer = false;
  let current = null;
  const onMove = (e) => {
    if (e.pointerType === "touch") return;
    px = e.clientX;
    py = e.clientY;
    hasPointer = true;
  };
  const hoveredIndex = () => {
    if (!isDesktop()) return null;
    const focused = section.querySelector("[data-work-item-index]:focus-within");
    if (focused) return focused;
    if (hasPointer) {
      for (let i = items.length - 1; i >= 0; i--) {
        const r = items[i].getBoundingClientRect();
        if (px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) return items[i];
      }
      for (const el of document.elementsFromPoint(px, py)) {
        const hit = el.closest?.("[data-work-item-index]");
        if (hit && section.contains(hit)) return hit;
      }
    }
    return section.querySelector("[data-work-item-index]:hover");
  };
  let rafQueued = false;
  const recompute = () => {
    if (rafQueued) return;
    rafQueued = true;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        rafQueued = false;
        const idx = hoveredIndex()?.dataset.workItemIndex ?? null;
        if (idx === current) return;
        const prev = current;
        current = idx;
        if (idx !== null) {
          showPreview(idx);
          dimTexts(idx);
        } else if (prev !== null) {
          if (list.matches(":hover")) return;
          hidePreview();
          restoreTexts();
        }
      }),
    );
  };
  const recomputeIfDesktop = () => isDesktop() && recompute();
  const onLeaveList = (e) => {
    const to = e.relatedTarget;
    (to instanceof Node && list.contains(to)) || recompute();
  };

  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerdown", onMove, { passive: true });
  section.addEventListener("pointerenter", recompute);
  list.addEventListener("pointerleave", onLeaveList);
  for (const item of items) {
    item.addEventListener("pointerenter", () => {
      current = item.dataset.workItemIndex;
      showPreview(current);
      dimTexts(current);
    });
  }
  cleanups.push(() => {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerdown", onMove);
    section.removeEventListener("pointerenter", recompute);
    list.removeEventListener("pointerleave", onLeaveList);
  });

  // reveal списка: строки + линии scaleX (stagger 0.12)
  const armed = { fired: false };
  const armReveal = (stOpts) => {
    ScrollTrigger.create({
      ...stOpts,
      trigger: list,
      once: true,
      onEnter: () => {
        if (armed.fired) return;
        armed.fired = true;
        const tl = revealLines([list], { duration: 1, staggerEach: 0.12, gapBetweenBlocks: 0, splitCollector: splits });
        if (lines.length) tl.to(lines, { scaleX: 1, duration: 1, ease: EASE, stagger: 0.12, overwrite: "auto" }, 0);
        tl.eventCallback("onComplete", recompute);
      },
    });
  };
  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    armReveal({ containerAnimation: ca, start: "left 50%" });
    const st = ScrollTrigger.create({
      trigger: section,
      containerAnimation: ca,
      start: "left 100%",
      end: "right 0%",
      onUpdate: recompute,
      onEnter: recompute,
      onEnterBack: recompute,
      onLeave: () => {
        current = null;
        hidePreview();
        restoreTexts();
      },
      onLeaveBack: () => {
        current = null;
        hidePreview();
        restoreTexts();
      },
    });
    return () => st.kill();
  });
  mm.add("(max-width: 767px)", () => {
    if (prefersReducedMotion()) return () => {};
    armReveal({ start: "top 85%" });
    return () => {};
  });

  return () => {
    mm.revert();
    for (const fn of cleanups) fn();
    for (const s of splits) s.revert();
  };
}
