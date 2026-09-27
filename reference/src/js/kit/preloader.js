import gsap from "gsap";
import SplitType from "split-type";
import { prefersReducedMotion, mobileScale } from "./motion.js";
import { revealLines, hideLines } from "./lines.js";
import { markIntroStart, markIntroDone, markPageReady, onIntroDone } from "./gate.js";
import { applyTheme } from "./header-theme.js";

/** Прелоадер: слот-машина года → handoff → hero. Параметры из notes/animations.md §6. */
const CFG = {
  yearStripScroll: { duration: 2.85, ease: "power4.inOut" },
  heroSlide: { duration: 1.78, ease: "power4.inOut" },
  headerFade: { duration: 2.5, delay: 0.5, ease: "power3.out" },
  stripSlideOverlap: 0.42,
  footerMetaAfterTaglineStart: 0.3,
  taglineAfterLastNameCharStart: 0.4,
  taglineLineStagger: 0.2,
  baseOverlayHeight: { duration: 1.1, ease: "power2.inOut" },
  startChars: { yPercent: 102, duration: 1.7, stagger: 0.07, ease: "power4.inOut" },
  nameWords: { yPercent: 102, duration: 1.7, stagger: 0.2, ease: "power3.out", transformOrigin: "50% 100%" },
  overlayColor: "#3a3632",
};

export function initPreloader({ onScrollUnlock }) {
  const section = document.querySelector("[data-section='loading']");
  const header = document.querySelector("[data-intro-header]");
  if (!section || !header) {
    markIntroStart();
    markIntroDone();
    markPageReady();
    return () => {};
  }

  const clockEl = section.querySelector("[data-clock]");
  const clockStop = startClock(clockEl);

  if (prefersReducedMotion()) {
    skipToReady(section, header);
    markIntroStart();
    markIntroDone();
    markPageReady();
    return () => clockStop();
  }

  markIntroStart();
  const splits = [];
  const ctx = gsap.context(() => {
    const yearStart = section.querySelector("[data-year-start-text]");
    const strip = section.querySelector("[data-year-strip]");
    const yearRow = section.querySelector("[data-year-row]");
    const heroName = section.querySelector("[data-hero-name]");
    const nameRow = section.querySelector("[data-name-row]");
    const heading = section.querySelector("[data-name-heading]");
    const journeyLine = section.querySelector("[data-loading-journey-line]");
    const tagline = section.querySelector("[data-loading-tagline]");
    const metaLines = [...section.querySelectorAll("[data-reveal-line]:not([data-loading-tagline])")];
    const overlay = section.querySelector("[data-loading-base-overlay]");
    const startYear = parseInt(section.dataset.startYear ?? "2013", 10);
    const endYear = parseInt(section.dataset.endYear ?? String(new Date().getFullYear()), 10);
    const count = Math.max(0, endYear - startYear);
    const scale = mobileScale();

    gsap.set(nameRow, { opacity: 0 });
    gsap.set(heading, { opacity: 1 });
    gsap.set(metaLines, { opacity: 0 });
    tagline && gsap.set(tagline, { opacity: 0 });
    gsap.set(journeyLine, { opacity: 0, y: 0, force3D: true });
    gsap.set(yearRow, { opacity: 0, y: 0, force3D: true });
    overlay && gsap.set(overlay, { scaleX: 0, height: 8, force3D: true, transformOrigin: "0% 100%" });

    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.addLabel("stripGo", 0);
    tl.set(yearRow, { opacity: 1, force3D: true }, "stripGo");

    // 1) стартовые цифры года — по символам
    let charsDur = 0;
    if (yearStart) {
      const split = new SplitType(yearStart, { types: "chars" });
      splits.push(split);
      const chars = (split.chars || []).filter((c) => c.textContent.trim() !== "");
      if (chars.length) {
        tl.fromTo(
          chars,
          { yPercent: CFG.startChars.yPercent, opacity: 1 },
          {
            yPercent: 0,
            opacity: 1,
            duration: CFG.startChars.duration * scale,
            ease: CFG.startChars.ease,
            force3D: true,
            stagger: CFG.startChars.stagger * scale,
          },
          "stripGo",
        );
        charsDur = CFG.startChars.duration * scale + CFG.startChars.stagger * scale * (chars.length - 1);
      }
    }

    // 2) слот-машина года 2013 → endYear + рост overlay
    let stripDur = 0;
    if (count > 0 && strip) {
      const cell = strip.querySelector(".year-strip-cell");
      const cellH = cell ? cell.getBoundingClientRect().height : 1;
      const roll = gsap.timeline();
      roll.to(strip, {
        y: () => -count * (cell ? cell.getBoundingClientRect().height : cellH),
        duration: CFG.yearStripScroll.duration * scale,
        ease: CFG.yearStripScroll.ease,
        force3D: true,
      });
      stripDur = CFG.yearStripScroll.duration * scale;
      tl.add(roll, `stripGo+=${charsDur}`);
      overlay && tl.to(overlay, { scaleX: 1, duration: stripDur, ease: CFG.yearStripScroll.ease, force3D: true }, `stripGo+=${charsDur}`);
    }
    const elapsed = charsDur + stripDur;
    const handoffAt = `stripGo+=${Math.max(0.06, elapsed - CFG.stripSlideOverlap * scale)}`;

    // 3) шапка проявляется параллельно
    tl.to(header, {
      opacity: 1,
      duration: CFG.headerFade.duration * scale,
      delay: CFG.headerFade.delay * scale,
      ease: CFG.headerFade.ease,
    }, 0);

    // 4) hero: год уезжает вверх, journey-line, имя по словам, теглайн, мета
    const heroDur = CFG.heroSlide.duration * scale;
    gsap.set(heroName, { clearProps: "transform" });
    const nameWords = [];
    for (const lineText of [...section.querySelectorAll("[data-name-line-text]")]) {
      const split = new SplitType(lineText, { types: "words" });
      splits.push(split);
      nameWords.push(...(split.words || []).filter((w) => w.textContent.trim() !== ""));
    }

    const yearRowH = yearRow ? yearRow.getBoundingClientRect().height || yearRow.offsetHeight || 1 : 1;
    tl.to(yearRow, { y: () => -(yearRow.getBoundingClientRect().height || yearRowH), duration: heroDur, ease: CFG.heroSlide.ease, force3D: true }, "handoff");
    journeyLine && tl.add(revealLines([journeyLine], { scale, splitCollector: splits, revertOnComplete: false }), "handoff");

    const nameStart = "handoff+=" + heroDur * 0.5;
    tl.set(nameRow, { opacity: 1 }, nameStart);
    const nameTl = gsap.timeline({
      onComplete: () => {
        nameRow.removeAttribute("aria-hidden");
        gsap.set(nameWords, { clearProps: "transform,transformOrigin" });
      },
    });
    nameTl.fromTo(
      nameWords,
      { yPercent: CFG.nameWords.yPercent, opacity: 1, transformOrigin: CFG.nameWords.transformOrigin },
      {
        yPercent: 0,
        opacity: 1,
        duration: CFG.nameWords.duration * scale,
        ease: CFG.nameWords.ease,
        force3D: false,
        stagger: CFG.nameWords.stagger * scale,
      },
    );
    tl.add(nameTl, nameStart);

    const metaTlStart = tagline ? `handoff+=${CFG.footerMetaAfterTaglineStart * scale + nameTl.duration()}` : nameStart;
    const metaReveal = revealLines(metaLines, { scale, parallelBlocks: true, splitCollector: splits });
    if (metaLines.length) tl.add(metaReveal, metaTlStart);
    tagline && tl.add(revealLines([tagline], { scale, splitCollector: splits, staggerEach: CFG.taglineLineStagger }), nameStart);

    // 5) overlay добирает высоту → страница готова
    const readyAt = tagline ? nameStart + nameTl.duration() : nameStart;
    overlay &&
      tl.to(
        overlay,
        { height: "100vh", duration: CFG.baseOverlayHeight.duration * scale, ease: CFG.baseOverlayHeight.ease, force3D: true },
        readyAt,
      );
    tl.call(() => applyTheme(header, { bg: CFG.overlayColor, text: "#f3eee8", border: "#5a524d" }), null, readyAt);
    tl.call(
      () => {
        finalizeDom(section, header);
        markIntroDone();
        onScrollUnlock?.();
        markPageReady();
      },
      null,
      readyAt + CFG.baseOverlayHeight.duration * scale,
    );
  }, section);

  return () => {
    markIntroDone();
    markPageReady();
    clockStop();
    ctx.revert();
    for (const s of splits) s.revert();
  };
}

function finalizeDom(section, header) {
  const heroName = section.querySelector("[data-hero-name]");
  const nameRow = section.querySelector("[data-name-row]");
  const heading = section.querySelector("[data-name-heading]");
  const journeyLine = section.querySelector("[data-loading-journey-line]");
  const strip = section.querySelector("[data-year-strip]");
  const yearBlock = section.querySelector("[data-hero-year]");
  const tagline = section.querySelector("[data-loading-tagline]");
  const yearStart = parseInt(section.dataset.startYear ?? "2013", 10);
  const endYear = parseInt(section.dataset.endYear ?? String(new Date().getFullYear()), 10);
  const count = Math.max(0, endYear - yearStart);
  // год и journey-line существуют только в прелоадере — теглайн остаётся в герое
  if (yearBlock) yearBlock.style.display = "none";
  if (strip) gsap.set(strip, { y: -count * (strip.querySelector(".year-strip-cell")?.getBoundingClientRect().height || 1), force3D: true });
  heroName && gsap.set(heroName, { clearProps: "transform" });
  if (nameRow) {
    nameRow.classList.remove("opacity-0");
    gsap.set(nameRow, { opacity: 1 });
    nameRow.removeAttribute("aria-hidden");
  }
  heading && gsap.set(heading, { opacity: 1, clearProps: "all" });
  for (const el of section.querySelectorAll("[data-line]")) {
    gsap.killTweensOf(el);
    gsap.set(el, { clearProps: "willChange,transform,opacity", opacity: 1, yPercent: 0 });
  }
  for (const el of section.querySelectorAll("[data-reveal-line]")) {
    el.setAttribute("data-line-ready", "");
    gsap.set(el, { opacity: 1, clearProps: "opacity" });
  }
  journeyLine && gsap.set(journeyLine, { opacity: 0, clearProps: "transform" });
  const overlay = section.querySelector("[data-loading-base-overlay]");
  overlay && gsap.set(overlay, { scaleX: 1, height: "100vh", force3D: true, transformOrigin: "0% 100%" });
  applyTheme(header, { bg: CFG.overlayColor, text: "#f3eee8", border: "#5a524d" });
}

function skipToReady(section, header) {
  const headerEl = header;
  const theme = { bg: CFG.overlayColor, text: "#f3eee8", border: "#5a524d" };
  finalizeDom(section, headerEl);
  gsap.set(headerEl, { opacity: 1 });
  applyTheme(headerEl, theme);
  // морф иконки делает подписчик гейта в home.js (один вызов, как в оригинале)
}

function startClock(el) {
  if (!el) return () => {};
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false });
  const tick = () => (el.textContent = fmt.format(new Date()));
  tick();
  const id = window.setInterval(tick, 30000);
  return () => window.clearInterval(id);
}

export { onIntroDone };
