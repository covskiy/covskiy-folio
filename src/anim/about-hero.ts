import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { prefersReducedMotion, mobileScale } from "./motion";
import { revealLines } from "./lines";

/** Hero-кадр about (первый кадр, играет по загрузке): слова имени, затем
    label, интро и колонки био в хвост слов (без портрета — им ведёт общий
    image-reveal). Модуль владеет ВСЕМИ [data-reveal-line] кадра в
    DOM-порядке: 0 — label, дальше — интро и колонки био (блоки вместе,
    parallelBlocks). Формула синхронизации связана с таймингами слов —
    менять по одному нельзя: старт label = 0.2 + 1.7 −
    (1.7·ms − 0.4·ms + 0.2 + 0.13·(n−1)). */

const NAME_WORDS = {
  duration: 1.7,
  stagger: 0.2,
  ease: "power3.out",
  yPercent: 102,
  transformOrigin: "50% 100%",
};

export function initAboutHero(hero: HTMLElement): () => void {
  const heading = hero.querySelector<HTMLElement>("[data-name-heading]");
  const heroLines = [...hero.querySelectorAll<HTMLElement>("[data-reveal-line]")];
  const splits: SplitText[] = [];
  const reduced = prefersReducedMotion();
  const ms = mobileScale();

  if (reduced) {
    gsap.set(heroLines, { opacity: 1, clearProps: "opacity" });
    if (heading) {
      const rows = [...heading.querySelectorAll<HTMLElement>("[data-name-line-text]")];
      gsap.set([heading, ...rows], { opacity: 1, clearProps: "opacity" });
    }
    return () => {};
  }
  if (!heading) return () => {};

  const rows = [...heading.querySelectorAll<HTMLElement>("[data-name-line-text]")];
  const wordEls: HTMLElement[] = [];
  for (const row of rows) {
    const split = SplitText.create(row, { type: "words" });
    splits.push(split);
    for (const w of (split.words ?? []) as HTMLElement[]) {
      if (w.textContent && w.textContent.trim() !== "") wordEls.push(w);
    }
  }
  if (wordEls.length === 0) {
    for (const s of splits) s.revert();
    return () => {};
  }

  const tl = gsap.timeline();
  // строки имени скрыты CSS (anim.css) — открываем сразу, слова приедут твинами.
  // from-поза задаётся сразу и держится до старта твина на 0.2s: fromTo в таймлайне
  // с разрывом по времени не фиксирует from до своего старта (immediateRender тут
  // не спасает), поэтому 0.2s слова видны в финальной позиции и потом прыгают вниз.
  gsap.set(wordEls, {
    yPercent: NAME_WORDS.yPercent,
    opacity: 1,
    transformOrigin: NAME_WORDS.transformOrigin,
    willChange: "transform",
    force3D: true,
  });
  gsap.set([heading, ...rows], { opacity: 1 });
  tl.to(
    wordEls,
    {
      yPercent: 0,
      opacity: 1,
      transformOrigin: NAME_WORDS.transformOrigin,
      duration: NAME_WORDS.duration * ms,
      ease: NAME_WORDS.ease,
      stagger: NAME_WORDS.stagger * ms,
      force3D: true,
      onComplete: () => {
        gsap.set(wordEls, { clearProps: "transform,transformOrigin,willChange" });
      },
    },
    0.2,
  );

  // label + интро + колонки био: синхронизация с хвостом слов (связанная
  // формула); блоки после label стартуют вместе (parallelBlocks) и
  // выходят одной волной — последовательная цепочка тянула финал кадра
  // до ~5с
  const [label, ...rest] = heroLines;
  if (label) {
    const at =
      0.2 +
      NAME_WORDS.duration -
      (1.7 * ms - 0.4 * ms + 0.2 + 0.13 * Math.max(0, wordEls.length - 1));
    tl.add(
      revealLines([label], {
        scale: ms,
        staggerEach: 0.2,
        revertOnComplete: false,
        splitCollector: splits,
      }),
      Math.max(0, at),
    );
    if (rest.length > 0) {
      tl.add(
        revealLines(rest, {
          scale: ms,
          staggerEach: 0.12,
          duration: 1.7 * 0.7,
          parallelBlocks: true,
          revertOnComplete: false,
          splitCollector: splits,
        }),
        "<",
      );
    }
  }

  return () => {
    tl.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
  };
}
