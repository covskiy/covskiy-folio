import gsap from "gsap";
import { SplitText } from "gsap/SplitText";

/** Line-reveal: маски строк + SplitText (порт kit/lines.js).
    Параметры — из notes/animations.md §1 эталона: часть значений связана
    формулами (footer-reveal, about-hero), по одному не менять.
    Источник строк: приоритет у [data-line] из разметки (ручные маски
    .line-mask); иначе SplitText type:"lines" с масками на лету и
    revert'ом DOM после анимации. */

const defaults = {
  yPercent: 102,
  staggerEach: 0.07,
  duration: 1.7,
  ease: "power3.out",
  gapBetweenBlocks: 0.2,
};

export type RevealLinesOptions = {
  /** множитель времени (mobileScale или кастомный, как 0.7 в about) */
  scale?: number;
  yPercent?: number;
  staggerEach?: number;
  duration?: number;
  ease?: string;
  gapBetweenBlocks?: number;
  /** блоки раскрываются одновременно, а не друг за другом */
  parallelBlocks?: boolean;
  /** после анимации DOM сплита восстанавливается (дефолт) */
  revertOnComplete?: boolean;
  /** сборщик сплитов для teardown владельца */
  splitCollector?: SplitText[];
};

function withScale(opts: RevealLinesOptions) {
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

/** Окно-маска вокруг строки: overflow-окно + запас клипа
    (overflow-clip-margin 0.15em), чтобы верх диакритики (Ё/Й) и хвосты
    выносов не резались краем окна при плотном интерлиньяже (кейсы,
    line-height 0.9). Запас задаём clip-margin, а не padding/margin:
    padding/margin тянули высоту маски, и интерлиньяж прыгал на 0.12em
    на разрыв (у соседних масок отрицательные маржины схлопываются, а
    не складываются) — после split.revert() строки садились на место
    рывком. overflow:hidden перед overflow:clip — фолбэк для браузеров
    без overflow-clip-margin: там точки режутся, но раскладка не едет. */
function maskLine(line: HTMLElement) {
  const mask = document.createElement("span");
  mask.style.cssText =
    "display:block;overflow:hidden;overflow:clip;overflow-clip-margin:0.15em;width:100%;contain:paint";
  line.replaceWith(mask);
  mask.appendChild(line);
}

/** строки из [data-line] разметки либо SplitText "lines" (с масками) */
function collectLines(block: HTMLElement, collector?: SplitText[]) {
  const marked = [...block.querySelectorAll<HTMLElement>("[data-line]")].filter(
    (l) => l.getClientRects().length > 0,
  );
  if (marked.length > 0) return { lines: marked, split: null };
  const split = SplitText.create(block, { type: "lines", linesClass: "line" });
  const lines = (split.lines ?? []) as HTMLElement[];
  lines.forEach(maskLine);
  collector?.push(split);
  return { lines, split };
}

/** Появление строк: блоки друг за другом (или параллельно).
    Контейнерам выставляет opacity 1 в старте — стартовое CSS-скрытие
    ([data-reveal-line] и пр.) снимается самим твиновым каскадом. */
export function revealLines(
  blocks: HTMLElement[],
  opts: RevealLinesOptions = {},
): gsap.core.Timeline {
  const cfg = withScale(opts);
  const master = gsap.timeline();
  const splits = cfg.splitCollector ?? [];
  let at: number | string = 0;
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
      {
        yPercent: 0,
        opacity: 1,
        duration: cfg.duration,
        ease: cfg.ease,
        stagger: cfg.staggerEach,
        force3D: true,
      },
      0,
    );
    master.add(tl, cfg.parallelBlocks ? 0 : at);
    if (!cfg.parallelBlocks) at = `+=${cfg.gapBetweenBlocks}`;
  }
  return master;
}

/** Исчезновение строк (уход со страницы/меню): stagger от конца,
    затем блоку opacity 0. Понадобится переходам Фазы 4. */
export function hideLines(
  blocks: HTMLElement[],
  opts: RevealLinesOptions = {},
): gsap.core.Timeline {
  const cfg = withScale(opts);
  const master = gsap.timeline();
  let at: number | string = 0;

  for (const block of blocks) {
    const marked = [...block.querySelectorAll<HTMLElement>("[data-line], .line")].filter(
      (l) => l.getClientRects().length > 0,
    );
    if (marked.length === 0) {
      master.to(
        block,
        { opacity: 0, duration: cfg.duration, ease: cfg.ease, force3D: true },
        cfg.parallelBlocks ? 0 : at,
      );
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
