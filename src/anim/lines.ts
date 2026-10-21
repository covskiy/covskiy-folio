import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { WORD_DELIMITER } from "./split";

/** Line-reveal: маски строк + SplitText (порт kit/lines.js).
    Параметры — из notes/animations.md §1 эталона: часть значений связана
    формулами (footer-reveal, about-hero), по одному не менять.
    Источник строк: приоритет у [data-line] из разметки (ручные маски
    .line-mask); иначе SplitText type:"lines" с масками на лету и
    revert'ом DOM после анимации.

    Разделитель слов — WORD_DELIMITER (split.ts): без него слово не
    рвётся по дефису, раскладка сплита отличается от естественной, и
    текст прыгает в момент revert'а. */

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

/** Таймлайн блока: строки выезжают из-под маски (yPercent) со
    stagger'ом. onDone — откат сплита, когда он больше не нужен. */
function buildBlockTl(
  lines: HTMLElement[],
  cfg: ReturnType<typeof withScale>,
  onDone?: () => void,
): gsap.core.Timeline {
  const tl = gsap.timeline({
    onComplete: () => {
      gsap.set(lines, { clearProps: "willChange" });
      onDone?.();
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
  return tl;
}

/** Появление строк: блоки друг за другом (или параллельно).
    Контейнерам выставляет opacity 1 в старте — стартовое CSS-скрытие
    ([data-reveal-line] и пр.) снимается самим твиновым каскадом.

    Авто-сплит живёт с autoSplit: плагин перерезает строки, когда
    догрузился шрифт или сменилась ширина, и пересоздаёт таймлайн блока
    (onSplit) с сохранением прогресса. Поэтому таймлайн блока создаётся
    в onSplit, а позиция блока в мастере считается числом (не меткой
    "+="): метке не от чего отсчитываться, когда блок пересоздаётся. */
export function revealLines(
  blocks: HTMLElement[],
  opts: RevealLinesOptions = {},
): gsap.core.Timeline {
  const cfg = withScale(opts);
  const master = gsap.timeline();
  const splits = cfg.splitCollector ?? [];
  let cursor = 0;
  master.set(blocks, { opacity: 1 }, 0);

  for (const block of blocks) {
    const marked = [...block.querySelectorAll<HTMLElement>("[data-line]")].filter(
      (l) => l.getClientRects().length > 0,
    );
    // Ручные маски [data-line]: строки живут в разметке, сплита нет.
    if (marked.length > 0) {
      const tl = buildBlockTl(marked, cfg);
      master.add(tl, cfg.parallelBlocks ? 0 : cursor);
      if (!cfg.parallelBlocks) cursor += tl.duration() + cfg.gapBetweenBlocks;
      continue;
    }

    // Авто-сплит: строки режет SplitText, маску — он же (mask:"lines",
    // класс split-line-mask, запас под диакритику — в anim.css).
    const start = cfg.parallelBlocks ? 0 : cursor;
    let placed = false;
    const split = SplitText.create(block, {
      type: "lines",
      linesClass: "split-line",
      mask: "lines",
      wordDelimiter: WORD_DELIMITER,
      autoSplit: true,
      onSplit: (self) => {
        const lines = (self.lines ?? []) as HTMLElement[];
        if (lines.length === 0) return;
        const tl = buildBlockTl(lines, cfg, () => {
          // Откат сплита после анимации; revert() у плагина заодно
          // снимает слушатели autoSplit — иначе resize опять перережет
          // уже откаченный блок.
          if (cfg.revertOnComplete) self.revert();
        });
        master.add(tl, start);
        if (!placed) {
          placed = true;
          if (!cfg.parallelBlocks) cursor = start + tl.duration() + cfg.gapBetweenBlocks;
        }
        return tl;
      },
    });
    splits.push(split);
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
    const marked = [...block.querySelectorAll<HTMLElement>("[data-line], .split-line")].filter(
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
