import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";
import { revealLines } from "./lines";

gsap.registerPlugin(ScrollTrigger);

/** Глава работ: reveal списка, hover-линии пунктов и слот превью
    (порт kit/home-work.js). Параметры эталона (notes/animations.md §10):
    reveal строк 1s / staggerEach 0.12 + линии scaleX 1 stagger 0.12;
    hover-линия — scaleX 1 за 1s power3.out (enter), 0 за 0.3s (leave);
    затемнение соседей 0.25; превью scale 0→1 за 0.45s power3.out;
    появление пункта в пине — start «left 50%» — в эталонной геометрии
    списка (узкая колонка); в нашей список шире и прижат к правому краю
    кадра (home.css: align-self flex-end, 72u), линия «50%» пересекается
    им у самого сеттла панели, поэтому эталонный дефолт сдвигается
    оверрайдом data-reveal-horizontal-start в разметке («left 80%»).

    Аккуратность эталона сохранена: pointer-позиция слушается на
    document, hover восстанавливается после горизонтального скролла
    (recompute на onUpdate пина), уход панели сбрасывает состояние.

    Текст пунктов нарезан ручными масками (.line-mask + [data-line]) — как
    в эталоне: авто-сплит SplitText откатывается после анимации и при
    этом пересоздаёт элементы списка (innerHTML), а вместе с ними теряет
    inline-состояние разделителей и hover-линий — они бы гасли, а
    ссылки списка остались бы с мёртвыми обработчиками.

    reduced-motion: hover-поведение и превью не инициализируются вовсе,
    линии списка ставятся видимыми мгновенно. */

const HOVER_SCALE = 0.45; // scale-появление превью
const EASE = "power3.out";
const isDesktop = () => window.matchMedia("(min-width: 768px)").matches;

export type WorkHoverOptions = {
  containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
};

export function initWorkHover(
  section: HTMLElement,
  { containerAnimation }: WorkHoverOptions = {},
): () => void {
  const list = section.querySelector<HTMLElement>("[data-work-list]");
  const lines = [...section.querySelectorAll<HTMLElement>("[data-work-line]")];
  const wraps = [...section.querySelectorAll<HTMLElement>("[data-work-item-text-wrap]")];
  const arrows = [...section.querySelectorAll<HTMLElement>("[data-work-item-arrow]")];
  const hoverLines = [...section.querySelectorAll<HTMLElement>("[data-work-hover-line]")];
  const preview = section.querySelector<HTMLElement>("[data-work-preview]");
  const placeholder = section.querySelector<HTMLElement>("[data-work-placeholder]");
  const images = [...section.querySelectorAll<HTMLElement>("[data-work-image]")];
  const items = [...section.querySelectorAll<HTMLElement>("[data-work-item-index]")];
  if (!list) return () => {};

  const ca = typeof containerAnimation === "function" ? containerAnimation() : containerAnimation;
  const cleanups: Array<() => void> = [];
  let zTop = 0;

  gsap.set(images, { autoAlpha: 0, scale: 0, zIndex: 0 });
  gsap.set(hoverLines, { scaleX: 0 });
  // линии-разделители: CSS-старт при включённом JS — scaleX(0) (anim-
  // состояние в home.css); reduced снимет обратно в 1 ниже
  gsap.set(lines, { scaleX: 0 });

  if (prefersReducedMotion()) {
    // список открыт сразу: старт-состояние CSS (home.css) снимаем
    // атрибутом (clearProps вернул бы CSS-старт обратно)
    list.setAttribute("data-line-ready", "");
    gsap.set(lines, { scaleX: 1, clearProps: "transform" });
    return () => {};
  }

  const resetImage = (img: HTMLElement) => {
    gsap.killTweensOf(img);
    gsap.set(img, { autoAlpha: 0, scale: 0, zIndex: 0, visibility: "hidden" });
  };

  const hidePreview = () => {
    if (preview && isDesktop() && placeholder) placeholder.style.opacity = "1";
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

  const showPreview = (index: string) => {
    if (!preview || !isDesktop() || !placeholder) return;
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
          if (other.dataset.workImage === index) {
            gsap.set(other, { scale: 1, autoAlpha: 1, zIndex: 1, visibility: "visible" });
          } else {
            resetImage(other);
          }
        }
        zTop = 1;
      },
    });
  };

  const dimTexts = (index: string) => {
    wraps.forEach((w, i) => w.style.setProperty("opacity", i === Number(index) ? "1" : "0.25"));
    arrows.forEach((a, i) => a.style.setProperty("opacity", i === Number(index) ? "1" : "0"));
    if (hoverLines.length > 0) {
      gsap.to(hoverLines, { scaleX: 0, duration: 0.3, ease: EASE, overwrite: "auto" });
      const target = hoverLines[Number(index)];
      if (target) gsap.to(target, { scaleX: 1, duration: 1, ease: EASE, overwrite: "auto" });
    }
  };

  const restoreTexts = () => {
    wraps.forEach((w) => w.style.removeProperty("opacity"));
    arrows.forEach((a) => a.style.setProperty("opacity", "0"));
    if (hoverLines.length > 0) {
      gsap.to(hoverLines, { scaleX: 0, duration: 1, ease: EASE, overwrite: "auto" });
    }
  };

  // pointer-позиция: ховер восстанавливается после горизонтального скролла
  let px = 0;
  let py = 0;
  let hasPointer = false;
  let current: string | null = null;
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    px = e.clientX;
    py = e.clientY;
    hasPointer = true;
  };
  const hoveredIndex = (): HTMLElement | null => {
    if (!isDesktop()) return null;
    const focused = section.querySelector<HTMLElement>("[data-work-item-index]:focus-within");
    if (focused) return focused;
    if (hasPointer) {
      for (let i = items.length - 1; i >= 0; i--) {
        const r = items[i].getBoundingClientRect();
        if (px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) return items[i];
      }
      for (const el of document.elementsFromPoint(px, py)) {
        const hit = el.closest<HTMLElement>("[data-work-item-index]");
        if (hit && section.contains(hit)) return hit;
      }
    }
    return section.querySelector<HTMLElement>("[data-work-item-index]:hover");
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
  const onLeaveList = (e: PointerEvent) => {
    const to = e.relatedTarget;
    if (!(to instanceof Node && list.contains(to))) recompute();
  };

  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerdown", onMove, { passive: true });
  section.addEventListener("pointerenter", recomputeIfDesktop);
  list.addEventListener("pointerleave", onLeaveList);
  for (const item of items) {
    item.addEventListener("pointerenter", () => {
      current = item.dataset.workItemIndex ?? null;
      if (current !== null) {
        showPreview(current);
        dimTexts(current);
      }
    });
  }
  cleanups.push(() => {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerdown", onMove);
    section.removeEventListener("pointerenter", recomputeIfDesktop);
    list.removeEventListener("pointerleave", onLeaveList);
  });

  // reveal списка: строки + линии scaleX (stagger 0.12, §10 эталона)
  let armed = false;
  const armReveal = (stOpts: ScrollTrigger.Vars) => {
    ScrollTrigger.create({
      ...stOpts,
      trigger: list,
      once: true,
      onEnter: () => {
        if (armed) return;
        armed = true;
        // список открываем до сплита: старт-состояние CSS снимает
        // data-line-ready, дальше строки едут из-под маски
        list.setAttribute("data-line-ready", "");
        const tl = revealLines([list], {
          duration: 1,
          staggerEach: 0.12,
          gapBetweenBlocks: 0,
        });
        if (lines.length > 0) {
          tl.to(lines, { scaleX: 1, duration: 1, ease: EASE, stagger: 0.12, overwrite: "auto" }, 0);
        }
        tl.eventCallback("onComplete", recompute);
      },
    });
  };

  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    // эталонный «left 50%» бьёт точно по его геометрии списка; у нас список
    // прижат к правому краю кадра, и дефолт стрелял бы на сеттле панели —
    // оверрайд «left 80%» живёт в разметке (index.html), как у [data-reveal-line]
    const start = ca ? (list.dataset.revealHorizontalStart ?? "left 50%") : "top 85%";
    armReveal({
      containerAnimation: ca ?? undefined,
      start,
    });
    const st = ScrollTrigger.create({
      trigger: section,
      containerAnimation: ca ?? undefined,
      start: ca ? "left 100%" : "top bottom",
      end: ca ? "right 0%" : "bottom top",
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
    armReveal({ start: "top 85%" });
    return () => {};
  });

  return () => {
    mm.revert();
    for (const fn of cleanups) fn();
  };
}
