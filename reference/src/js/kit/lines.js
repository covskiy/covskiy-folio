import gsap from "gsap";
import SplitType from "split-type";
import { mobileScale } from "./motion.js";

/** Line-reveal: маски строк + SplitType. Параметры — из notes/animations.md §1. */
const defaults = {
  yPercent: 102,
  staggerEach: 0.07,
  duration: 1.7,
  ease: "power3.out",
  gapBetweenBlocks: 0.2,
};

function withScale(opts = {}) {
  const t = typeof opts.scale === "number" ? opts.scale : 1;
  return {
    scale: t,
    yPercent: opts.yPercent ?? defaults.yPercent,
    staggerEach: (opts.staggerEach ?? defaults.staggerEach) * t,
    duration: (opts.duration ?? defaults.duration) * t,
    ease: opts.ease ?? defaults.ease,
    gapBetweenBlocks: (opts.gapBetweenBlocks ?? defaults.gapBetweenBlocks) * t,
    parallelBlocks: opts.parallelBlocks === true,
    revertOnComplete: opts.revertOnComplete !== false,
    splitCollector: opts.splitCollector,
  };
}

function maskLine(line) {
  const mask = document.createElement("span");
  mask.style.cssText = "display:block;overflow:hidden;width:100%;contain:paint";
  line.replaceWith(mask);
  mask.appendChild(line);
}

/** строки из [data-line] разметки либо SplitType "lines" (с масками) */
function collectLines(block, collector) {
  const marked = [...block.querySelectorAll("[data-line]")].filter((l) => l.getClientRects().length > 0);
  if (marked.length > 0) return { lines: marked, split: null };
  const split = new SplitType(block, { types: "lines" });
  const lines = (split.lines || []).filter(Boolean);
  maskLine.forEach ? lines.forEach(maskLine) : null;
  collector?.push(split);
  return { lines, split };
}

/** Появление строк: блоки друг за другом (или параллельно). */
export function revealLines(blocks, opts = {}) {
  const cfg = withScale(opts);
  const master = gsap.timeline();
  const splits = cfg.splitCollector || [];
  let at = 0;
  master.set(blocks, { opacity: 1 }, 0);

  for (const block of blocks) {
    const { lines, split } = collectLines(block, splits);
    if (lines.length === 0) continue;
    const tl = gsap.timeline({
      onComplete: () => {
        gsap.set(lines, { clearProps: "willChange" });
        if (cfg.revertOnComplete && split) split.revert();
      },
    });
    tl.set(lines, { willChange: "transform", force3D: true }, 0);
    tl.fromTo(
      lines,
      { yPercent: cfg.yPercent, opacity: 1, force3D: true },
      { yPercent: 0, opacity: 1, duration: cfg.duration, ease: cfg.ease, stagger: cfg.staggerEach, force3D: true },
      0,
    );
    master.add(tl, cfg.parallelBlocks ? 0 : at);
    if (!cfg.parallelBlocks) at = `+=${cfg.gapBetweenBlocks}`;
  }
  return master;
}

/** Исчезновение строк (уход со страницы): stagger от конца. */
export function hideLines(blocks, opts = {}) {
  const cfg = withScale(opts);
  const master = gsap.timeline();
  const splits = cfg.splitCollector || [];
  let at = 0;

  for (const block of blocks) {
    const marked = [
      ...block.querySelectorAll("[data-line], .line"),
    ].filter((l) => l.getClientRects().length > 0);
    if (marked.length === 0) {
      master.to(block, { opacity: 0, duration: cfg.duration, ease: cfg.ease, force3D: true }, cfg.parallelBlocks ? 0 : at);
      if (!cfg.parallelBlocks) at = `+=${cfg.gapBetweenBlocks}`;
      continue;
    }
    const tl = gsap.timeline({
      onComplete: () => {
        gsap.set(marked, { clearProps: "willChange,transform" });
        gsap.set(block, { opacity: 0 });
      },
    });
    tl.set(marked, { willChange: "transform", force3D: true }, 0);
    tl.fromTo(
      marked,
      { yPercent: 0, opacity: 1, force3D: true },
      {
        yPercent: cfg.yPercent,
        opacity: 1,
        duration: cfg.duration,
        ease: cfg.ease,
        stagger: { each: cfg.staggerEach, from: "end" },
        force3D: true,
      },
      0,
    );
    master.add(tl, cfg.parallelBlocks ? 0 : at);
    if (!cfg.parallelBlocks) at = `+=${cfg.gapBetweenBlocks}`;
  }
  return master;
}
