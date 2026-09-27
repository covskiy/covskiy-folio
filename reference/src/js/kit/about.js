import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import SplitType from "split-type";
import { prefersReducedMotion, mobileScale } from "./motion.js";
import { revealLines } from "./lines.js";
import { playImageReveal } from "./image-reveal.js";
import { initScrollLineReveals } from "./scroll-reveals.js";

gsap.registerPlugin(ScrollTrigger);

/** Страница About: вторая горизонтальная история. Поведение — из чанка about.astro. */

const NAME_WORDS = { duration: 1.7, stagger: 0.2, ease: "power3.out", yPercent: 102, transformOrigin: "50% 100%" };

/** Херо-панель: слова имени + label/intro + портрет. */
function initAboutHero(track) {
  const hero = track.querySelector("[data-section='about-hero']");
  if (!hero) return () => {};
  const heading = hero.querySelector("[data-name-heading]");
  const heroLines = [...hero.querySelectorAll("[data-reveal-line]")];
  const splits = [];
  const cleanups = [];
  const reduced = prefersReducedMotion();
  const ms = mobileScale();

  if (reduced) {
    gsap.set(heroLines, { opacity: 1, clearProps: "opacity" });
    if (heading) {
      gsap.set(heading, { opacity: 1, clearProps: "opacity" });
      heading.removeAttribute("aria-hidden");
    }
  } else if (heading) {
    // слова имени (SplitType words), старт 0.2
    const wordEls = [];
    for (const lineText of heading.querySelectorAll("[data-name-line-text]")) {
      const split = new SplitType(lineText, { types: "words" });
      splits.push(split);
      for (const w of split.words ?? []) {
        if (w.textContent && w.textContent.trim() !== "") wordEls.push(w);
      }
    }
    gsap.set(heading, { opacity: 1 });
    if (wordEls.length > 0) {
      const tl = gsap.timeline();
      tl.fromTo(
        wordEls,
        { yPercent: NAME_WORDS.yPercent, opacity: 1, transformOrigin: NAME_WORDS.transformOrigin },
        {
          yPercent: 0,
          opacity: 1,
          transformOrigin: NAME_WORDS.transformOrigin,
          duration: NAME_WORDS.duration,
          ease: NAME_WORDS.ease,
          stagger: NAME_WORDS.stagger,
          onComplete: () => {
            heading.removeAttribute("aria-hidden");
            gsap.set(wordEls, { clearProps: "transform,transformOrigin" });
          },
        },
        0.2,
      );
      // label + intro: синхронизация с хвостом слов (формула чанка about.astro)
      const label = heroLines[0];
      const intro = heroLines[1];
      if (label) {
        const at = 0.2 + NAME_WORDS.duration - (1.7 * ms - 0.4 * ms + 0.2 + 0.13 * Math.max(0, wordEls.length - 1));
        tl.add(revealLines([label], { scale: ms, staggerEach: 0.2, revertOnComplete: false, splitCollector: splits }), Math.max(0, at));
        if (intro)
          tl.add(
            revealLines([intro], { scale: ms, staggerEach: 0.12, duration: 1.7 * 0.7, revertOnComplete: false, splitCollector: splits }),
            "<",
          );
      }
      cleanups.push(() => tl.kill());
    } else {
      heading.removeAttribute("aria-hidden");
    }
  }

  // портрет: десктоп — сразу; мобайл — если в вьюпорте сразу, иначе по скроллу
  const shell = hero.querySelector("[data-reveal-image-shell]");
  const overlay = shell?.querySelector("[data-reveal-image-overlay]");
  const image = shell?.querySelector("[data-reveal-image]");
  if (shell && overlay && image) {
    const mm = gsap.matchMedia();
    mm.add("(min-width: 768px)", () => {
      playImageReveal(overlay, image);
      return () => {};
    });
    mm.add("(max-width: 767px)", () => {
      const inView = () => {
        const r = shell.getBoundingClientRect();
        return r.top < window.innerHeight && r.bottom > 0;
      };
      if (inView()) {
        playImageReveal(overlay, image);
        return () => {};
      }
      const st = ScrollTrigger.create({
        trigger: shell,
        start: "top 80%",
        once: true,
        onEnter: () => playImageReveal(overlay, image),
      });
      return () => st.kill();
    });
    cleanups.push(() => mm.revert());
  }

  return () => {
    for (const fn of cleanups) fn();
    for (const s of splits) s.revert();
  };
}

/** Карьерная таблица: строки + линии-подчёркивания с точной синхронизацией. */
function initCareerTable(section, { containerAnimation }) {
  const table = section.querySelector("[data-career-table]");
  if (!table) return () => {};
  const lines = [...table.querySelectorAll("[data-line]")];
  const bars = [...table.querySelectorAll("[data-career-line]")];
  if (lines.length === 0) return () => {};
  const reduced = prefersReducedMotion();

  if (reduced) {
    gsap.set(table, { opacity: 1, clearProps: "opacity" });
    gsap.set(lines, { yPercent: 0, clearProps: "transform" });
    gsap.set(bars, { scaleX: 1, clearProps: "transform" });
    return () => {};
  }
  gsap.set(table, { opacity: 0 });
  for (const bar of bars) gsap.set(bar, { scaleX: 0 });

  const onEnter = () => {
    const reveal = revealLines([table], { duration: 1.7 * 0.6, staggerEach: 0.1 });
    const tl = gsap.timeline();
    tl.add(reveal, 0);
    if (bars.length > 0) {
      const d = reveal.duration() - 0.1 * Math.max(0, lines.length - 1);
      tl.to(
        bars,
        {
          scaleX: 1,
          duration: (i, el) => {
            const row = el.closest("[data-career-row]");
            const rowLines = row ? [...row.querySelectorAll("[data-line]")] : [];
            const last = rowLines.length ? lines.indexOf(rowLines.at(-1)) : i;
            return Math.max(0, d + Math.max(0, last) * 0.1 - i * 0.1);
          },
          ease: "power3.out",
          stagger: 0.1,
          overwrite: "auto",
        },
        0,
      );
    }
    return tl;
  };

  const mm = gsap.matchMedia();
  let tl = null;
  mm.add("(min-width: 768px)", () => {
    const st = ScrollTrigger.create({
      trigger: table,
      once: true,
      containerAnimation: typeof containerAnimation === "function" ? containerAnimation() : containerAnimation,
      start: "left 50%",
      onEnter: () => (tl = onEnter()),
    });
    return () => st.kill();
  });
  mm.add("(max-width: 767px)", () => {
    const st = ScrollTrigger.create({
      trigger: table,
      once: true,
      start: "top 85%",
      onEnter: () => (tl = onEnter()),
    });
    return () => st.kill();
  });

  return () => {
    mm.revert();
    tl?.kill();
  };
}

/** Lifestyle: lead/футер-ревилы (lead — SplitType 0.2, футеры — scale-only). */
function initLifestyleText(lifestyle, { containerAnimation }) {
  const lead = lifestyle.querySelector("[data-lifestyle-lead]");
  const footLeft = lifestyle.querySelector("[data-lifestyle-footer-left]");
  const footRight = lifestyle.querySelector("[data-lifestyle-footer-right]");
  const items = [lead, footLeft, footRight].filter(Boolean);
  if (items.length === 0) return () => {};
  const reduced = prefersReducedMotion();
  if (reduced) {
    gsap.set(items, { opacity: 1, clearProps: "opacity" });
    return () => {};
  }
  const splits = [];
  let tl = null;
  const ms = mobileScale();
  const play = () => {
    if (tl) return;
    tl = gsap.timeline();
    items.forEach((el, i) => {
      const hasLine = el.querySelector("[data-line]") !== null;
      tl.add(
        revealLines(
          [el],
          hasLine
            ? { scale: ms, revertOnComplete: el === lead, splitCollector: splits }
            : { scale: ms, staggerEach: 0.2, revertOnComplete: el === lead, splitCollector: splits },
        ),
        i === 0 ? 0 : "<+=0.4",
      );
    });
    return tl;
  };
  const triggerEl = lead ?? footLeft ?? lifestyle;
  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    const st = ScrollTrigger.create({
      trigger: triggerEl,
      containerAnimation: typeof containerAnimation === "function" ? containerAnimation() : containerAnimation,
      start: "left 80%",
      once: true,
      onEnter: play,
    });
    if (st.isActive) play();
    return () => st.kill();
  });
  mm.add("(max-width: 767px)", () => {
    const st = ScrollTrigger.create({ trigger: triggerEl, start: "top 85%", once: true, onEnter: play });
    if (st.isActive) play();
    return () => st.kill();
  });
  return () => {
    mm.revert();
    tl?.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
  };
}

/** Lifestyle: хобби-превью (scale 0→1 на ховере/фокусе интереса). */
function initLifestylePreview(lifestyle) {
  const lead = lifestyle.querySelector("[data-lifestyle-lead]");
  const preview = lifestyle.querySelector("[data-lifestyle-preview]");
  const placeholder = lifestyle.querySelector("[data-lifestyle-placeholder]");
  const images = [...lifestyle.querySelectorAll("[data-lifestyle-image]")];
  const interests = () => [...lifestyle.querySelectorAll("[data-lifestyle-interest-index]")];
  if (!lead || !preview || images.length === 0 || interests().length === 0) return () => {};
  const reduced = prefersReducedMotion();
  if (reduced) {
    placeholder?.style.setProperty("opacity", "1");
    gsap.set(images, { autoAlpha: 0, clearProps: "all" });
    return () => {};
  }

  const SCALE = 0;
  const DURATION = 0.45;
  const EASE = "power3.out";
  const mq = window.matchMedia("(min-width: 768px)");
  let currentId = null;
  let generation = 0;
  let z = 0;
  let hideTimer;

  const imageOf = (id) => images.find((img) => img.dataset.lifestyleImage === id);
  const resetImage = (img) => {
    gsap.killTweensOf(img);
    gsap.set(img, { autoAlpha: 0, scale: SCALE, zIndex: 0 });
  };
  gsap.set(images, { autoAlpha: 0, scale: SCALE, zIndex: 0 });

  const hideAll = (immediate = false) => {
    generation += 1;
    currentId = null;
    z = 0;
    const myGen = generation;
    const visible = images.filter((img) => Number(gsap.getProperty(img, "autoAlpha")) === 1);
    placeholder?.style.setProperty("opacity", "1");
    if (immediate || visible.length === 0) {
      for (const img of images) resetImage(img);
      return;
    }
    for (const img of visible) {
      gsap.killTweensOf(img);
      gsap.to(img, {
        scale: SCALE,
        duration: DURATION,
        ease: EASE,
        overwrite: "auto",
        onComplete: () => myGen === generation && resetImage(img),
      });
    }
  };
  const show = (id) => {
    if (!mq.matches) return;
    const img = imageOf(id);
    if (!(img instanceof HTMLElement)) return;
    if (currentId === id && Number(gsap.getProperty(img, "scale")) >= 0.999 && Number(gsap.getProperty(img, "autoAlpha")) === 1) return;
    placeholder?.style.setProperty("opacity", "0");
    generation += 1;
    const myGen = generation;
    currentId = id;
    for (const other of images) {
      if (other !== img && Number(gsap.getProperty(other, "autoAlpha")) === 1) {
        gsap.killTweensOf(other);
        gsap.set(other, { scale: 1, autoAlpha: 1, zIndex: z });
        z += 1;
      }
    }
    gsap.killTweensOf(img);
    gsap.set(img, { autoAlpha: 1, scale: SCALE, zIndex: z });
    gsap.to(img, {
      scale: 1,
      duration: DURATION,
      ease: EASE,
      overwrite: "auto",
      onComplete: () => {
        if (myGen !== generation) return;
        for (const other of images) {
          if (other.dataset.lifestyleImage === id) gsap.set(other, { scale: 1, autoAlpha: 1, zIndex: 1 });
          else resetImage(other);
        }
        z = 1;
      },
    });
  };
  const clearHideTimer = () => {
    if (hideTimer !== undefined) {
      window.clearTimeout(hideTimer);
      hideTimer = undefined;
    }
  };
  const currentInterest = () =>
    mq.matches
      ? (lifestyle.querySelector("[data-lifestyle-interest-index]:hover") ??
        lifestyle.querySelector("[data-lifestyle-interest-index]:focus-within"))
      : null;
  const sync = () => {
    if (!mq.matches) return;
    const id = currentInterest()?.dataset.lifestyleInterestIndex ?? null;
    if (id === currentId) return;
    const prev = currentId;
    currentId = id;
    if (id) {
      clearHideTimer();
      show(id);
    } else if (prev !== null) {
      clearHideTimer();
      hideTimer = window.setTimeout(() => {
        hideTimer = undefined;
        if (currentId === null) hideAll();
      }, 240);
    }
  };
  const forceHide = () => {
    clearHideTimer();
    if (currentId !== null) {
      currentId = null;
      hideAll();
    }
  };

  hideAll(true);
  const onDocMove = (e) => {
    if (e.pointerType === "touch") return;
    if (e.target instanceof Node && lifestyle.contains(e.target)) sync();
  };
  const onOver = (e) => {
    const t = e.target instanceof Element ? e.target.closest("[data-lifestyle-interest-index]") : null;
    if (t && lead.contains(t)) {
      currentId = t.dataset.lifestyleInterestIndex;
      clearHideTimer();
      show(currentId);
    }
  };
  const onOut = (e) => {
    const t = e.target instanceof Element ? e.target.closest("[data-lifestyle-interest-index]") : null;
    if (t && !(e.relatedTarget instanceof Element && e.relatedTarget.closest("[data-lifestyle-interest-index]"))) sync();
  };
  const onLeave = (e) => {
    if (!(e.relatedTarget instanceof Node && lead.contains(e.relatedTarget))) forceHide();
  };
  const onFocusIn = (e) => {
    const t = e.target instanceof Element ? e.target.closest("[data-lifestyle-interest-index]") : null;
    if (t) {
      currentId = t.dataset.lifestyleInterestIndex;
      clearHideTimer();
      show(currentId);
    }
  };
  const onFocusOut = (e) => {
    const t = e.target instanceof Element ? e.target.closest("[data-lifestyle-interest-index]") : null;
    if (t && !(e.relatedTarget instanceof Element && e.relatedTarget.closest("[data-lifestyle-interest-index]"))) sync();
  };

  document.addEventListener("pointermove", onDocMove, { passive: true });
  lead.addEventListener("pointerover", onOver);
  lead.addEventListener("pointerout", onOut);
  lead.addEventListener("pointerleave", onLeave);
  lead.addEventListener("focusin", onFocusIn);
  lead.addEventListener("focusout", onFocusOut);

  // при уходе панели из вьюпорта — сброс
  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    const st = ScrollTrigger.create({
      trigger: lifestyle,
      containerAnimation: null,
      start: "top bottom",
      end: "bottom top",
      onEnter: sync,
      onEnterBack: sync,
      onLeave: forceHide,
      onLeaveBack: forceHide,
    });
    return () => st.kill();
  });

  return () => {
    document.removeEventListener("pointermove", onDocMove);
    lead.removeEventListener("pointerover", onOver);
    lead.removeEventListener("pointerout", onOut);
    lead.removeEventListener("pointerleave", onLeave);
    lead.removeEventListener("focusin", onFocusIn);
    lead.removeEventListener("focusout", onFocusOut);
    mm.revert();
    clearHideTimer();
    hideAll(true);
  };
}

export function initAboutPage(story, { containerAnimation }) {
  const track = story.querySelector("[data-horizontal-track]");
  if (!track) return () => {};
  const cleanups = [];

  cleanups.push(initAboutHero(track));

  const philosophy = track.querySelector("[data-section='about-introduce-philosophy']");
  if (philosophy) cleanups.push(initScrollLineReveals(philosophy, { containerAnimation, scale: 0.7 }));

  const career = track.querySelector("[data-section='about-career']");
  if (career) {
    cleanups.push(initScrollLineReveals(career, { containerAnimation }));
    cleanups.push(initCareerTable(career, { containerAnimation }));
  }

  const lifestyle = track.querySelector("[data-section='about-lifestyle']");
  if (lifestyle) {
    cleanups.push(initLifestyleText(lifestyle, { containerAnimation }));
    cleanups.push(initLifestylePreview(lifestyle));
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}
