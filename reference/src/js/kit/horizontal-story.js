import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion.js";
import { safeRefresh } from "./lenis-setup.js";

gsap.registerPlugin(ScrollTrigger);

/** Горизонтальная история: pin + scrub, сцена More-work. См. notes/animations.md §8.
    Возвращает { containerAnimation, destroy } — containerAnimation для reveal'ов. */
const MORE = { rectDesktop: { w: 249, h: 140 }, rectMobile: { w: 85, h: 152 }, textUnits: 1.6, coverMargin: 8, anchor: 0.35 };

const unit = () => window.innerWidth / (window.matchMedia("(min-width: 768px)").matches ? 144 : 39);
const rectSize = (el, fallback) => {
  const w = el.offsetWidth || fallback.w * unit();
  const h = el.offsetHeight || fallback.h * unit();
  return { width: w, height: h };
};
const coverScale = (rect, viewport) =>
  Math.max((viewport.width + MORE.coverMargin) / rect.width, (viewport.height + MORE.coverMargin) / rect.height);

function unpin(el) {
  const spacer = el?.parentElement;
  if (!el || !spacer?.classList.contains("pin-spacer")) return;
  spacer.parentElement?.insertBefore(el, spacer);
  spacer.remove();
  gsap.set(el, { clearProps: "position,top,left,right,bottom,width,height,maxWidth,maxHeight,margin,padding,boxSizing,transform" });
}

export function initHorizontalStory(story) {
  const pin = story.querySelector("[data-horizontal-pin]");
  const track = story.querySelector("[data-horizontal-track]");
  if (!pin || !track) return { containerAnimation: null, destroy: () => {} };

  const mm = gsap.matchMedia();
  let containerAnimation = null;

  mm.add("(min-width: 768px)", () => {
    const more = track.querySelector("[data-more-work-section]");
    const rect = more?.querySelector("[data-more-work-rect]");
    const moreTxt = more?.querySelector("[data-more-work-more]");
    const workTxt = more?.querySelector("[data-more-work-work]");

    const cleanup = () => {
      unpin(more);
      gsap.set([track, rect, moreTxt, workTxt].filter(Boolean), { clearProps: "transform" });
    };

    let st = null;
    const build = () => {
      st?.kill(true, true);
      timeline.clear();
      cleanup();
      const viewport = { width: pin.clientWidth || window.innerWidth, height: pin.clientHeight || window.innerHeight };
      const distance = Math.max(0, track.scrollWidth - viewport.width);

      if (!prefersReducedMotion() && more && rect && moreTxt && workTxt) {
        // трек до more-work (центрирование панели)
        const toMore = -more.offsetLeft + (viewport.width - more.offsetWidth) / 2;
        const before = Math.max(0, -toMore);
        const after = Math.max(0, distance - before);
        const r = rectSize(rect, MORE.rectDesktop);
        const scale = coverScale(r, viewport);
        const textOffset = (r.width / 2) * scale;
        const initialX = MORE.textUnits * unit();
        const staggerX = -initialX;

        gsap.set(rect, { scale: 0, transformOrigin: "center center", force3D: true });
        gsap.set(moreTxt, { x: initialX, force3D: true });
        gsap.set(workTxt, { x: staggerX, force3D: true });
        timeline.fromTo(track, { x: 0 }, { x: toMore, duration: before }, 0);
        timeline.addLabel("mwPause");
        timeline.fromTo(rect, { scale: 0 }, { scale, force3D: true, duration: viewport.height }, "mwPause");
        timeline.fromTo(moreTxt, { x: initialX }, { x: -textOffset, force3D: true, duration: viewport.height }, "mwPause");
        timeline.fromTo(workTxt, { x: staggerX }, { x: textOffset, force3D: true, duration: viewport.height }, "mwPause");
        timeline.fromTo(track, { x: toMore }, { x: -distance, duration: after }, ">");

        st = ScrollTrigger.create({
          trigger: pin,
          animation: timeline,
          start: "top top",
          end: `+=${distance + viewport.height}`,
          pin: true,
          scrub: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          fastScrollEnd: true,
          preventOverlaps: true,
          refreshPriority: 1,
        });
      } else {
        timeline.fromTo(track, { x: 0 }, { x: -distance, ease: "none" }, 0);
        st = ScrollTrigger.create({
          trigger: pin,
          animation: timeline,
          start: "top top",
          end: `+=${distance}`,
          pin: true,
          scrub: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          fastScrollEnd: true,
        });
      }
    };

    const timeline = gsap.timeline({ defaults: { ease: "none" } });
    containerAnimation = timeline;
    build();
    document.fonts.ready.then(() => {
      build();
      safeRefresh();
    });
    let t;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        build();
        safeRefresh();
      }, 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", onResize);
      st?.kill(true, true);
      timeline.clear();
      cleanup();
    };
  });

  mm.add("(max-width: 767px)", () => {
    // мобайл: трек обычной вертикальной прокруткой, more-work пиним отдельно
    const more = track.querySelector("[data-more-work-section]");
    const rectEl = more?.querySelector("[data-more-work-mobile-rect]");
    const moreTxt = more?.querySelector("[data-more-work-more]");
    const workTxt = more?.querySelector("[data-more-work-work]");
    if (!more || !rectEl || !moreTxt || !workTxt || prefersReducedMotion()) return () => {};

    gsap.set(track, { clearProps: "transform" });
    track.style.flexDirection = "column";
    track.style.width = "100%";
    const panels = [...track.querySelectorAll("[data-horizontal-panel]")];
    for (const p of panels) {
      p.style.width = "100vw";
      p.style.maxWidth = "100vw";
      p.style.height = "auto";
      p.style.minHeight = "100svh";
    }

    let st = null;
    const build = () => {
      st?.kill(true, true);
      const h = more.offsetHeight;
      const r = rectSize(rectEl, MORE.rectMobile);
      const scale = coverScale(r, { width: more.offsetWidth, height: h });
      const k = (r.height / 2) * scale;
      gsap.set(rectEl, { scale: 0, transformOrigin: "center center", force3D: true });
      gsap.set([moreTxt, workTxt], { xPercent: -50, y: 0, force3D: true });
      const tl = gsap.timeline({ defaults: { ease: "none" } });
      tl.fromTo(rectEl, { scale: 0 }, { scale, force3D: true, duration: h }, 0);
      tl.fromTo(moreTxt, { y: 0 }, { y: -k, force3D: true, duration: h }, 0);
      tl.fromTo(workTxt, { y: 0 }, { y: k, force3D: true, duration: h }, 0);
      st = ScrollTrigger.create({
        trigger: more,
        animation: tl,
        start: "top top",
        end: `+=${h}`,
        pin: true,
        pinSpacing: true,
        scrub: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      });
    };
    build();
    let t;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        build();
        safeRefresh();
      }, 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", onResize);
      st?.kill(true, true);
      unpin(more);
      track.style.flexDirection = "";
      track.style.width = "";
      for (const p of panels) {
        p.style.width = "";
        p.style.maxWidth = "";
        p.style.height = "";
        p.style.minHeight = "";
      }
      gsap.set([rectEl, moreTxt, workTxt], { clearProps: "transform" });
    };
  });

  safeRefresh();

  return {
    get containerAnimation() {
      return containerAnimation;
    },
    destroy: () => {
      mm.revert();
      safeRefresh();
    },
  };
}
