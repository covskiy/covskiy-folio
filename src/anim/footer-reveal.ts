import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { prefersReducedMotion, mobileScale } from "./motion";

gsap.registerPlugin(ScrollTrigger);

/** Футер-контакт: слова заголовка, затем блок контактов в хвост слов
    (порт kit/home-footer.js). Параметры эталона: слова 1.7s / stagger
    0.2 / power3.out / origin «50% 100%»; строки контактов 1s power3.out,
    вторая +0.12; старт блока = хвост слов − (0.8 + 0.13·(n−1)).
    Триггеры: в пине «left 60%», вертикально «top 70%».

    Отличие от эталона (осознанное): контакт ищется по [data-footer-contact],
    а не по data-reveal-line — владелец один (этот модуль), двойных
    армирований с общим скроллером нет. */

export type FooterRevealOptions = {
  containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
};

const NAME_WORDS = { duration: 1.7, stagger: 0.2, ease: "power3.out", yPercent: 102 };

export function initFooterReveal(
  section: HTMLElement,
  { containerAnimation }: FooterRevealOptions = {},
): () => void {
  const heading = section.querySelector<HTMLElement>("[data-char-line-heading]");
  const contact = section.querySelector<HTMLElement>("[data-footer-contact]");
  if (!heading || !contact) return () => {};
  const ca = typeof containerAnimation === "function" ? containerAnimation() : containerAnimation;

  if (prefersReducedMotion()) {
    gsap.set([heading, contact], { opacity: 1, clearProps: "opacity" });
    return () => {};
  }

  const scale = mobileScale();
  const splits: SplitText[] = [];
  const tweens: gsap.core.Timeline[] = [];
  let fired = false;

  const play = () => {
    if (fired) return;
    fired = true;
    const rows = [...heading.querySelectorAll<HTMLElement>("[data-name-line-text]")];
    const words: HTMLElement[] = [];
    for (const row of rows) {
      const split = SplitText.create(row, { type: "words" });
      splits.push(split);
      for (const w of (split.words ?? []) as HTMLElement[]) {
        if (w.textContent && w.textContent.trim() !== "") words.push(w);
      }
    }
    // маскированные строки контактов — [data-line] из разметки
    const lines = [...contact.querySelectorAll<HTMLElement>("[data-line]")];
    const tl = gsap.timeline({
      onComplete: () => {
        for (const w of words) gsap.set(w, { clearProps: "willChange" });
      },
    });
    // строки заголовка скрыты CSS (anim.css) — открываем в старте
    tl.set([heading, ...rows], { opacity: 1 }, 0);
    tl.set(words, { willChange: "transform", force3D: true }, 0);
    tl.fromTo(
      words,
      { yPercent: NAME_WORDS.yPercent, opacity: 1, transformOrigin: "50% 100%", force3D: true },
      {
        yPercent: 0,
        opacity: 1,
        duration: NAME_WORDS.duration * scale,
        ease: NAME_WORDS.ease,
        stagger: NAME_WORDS.stagger * scale,
        force3D: true,
      },
      0,
    );
    tl.set(
      contact,
      { opacity: 1 },
      `>-=${0.8 * scale + 0.13 * scale * Math.max(0, words.length - 1)}`,
    );
    tl.set(lines, { willChange: "transform", force3D: true }, "<");
    lines.forEach((line, i) => {
      tl.fromTo(
        line,
        { yPercent: 102, opacity: 1, force3D: true },
        { yPercent: 0, opacity: 1, duration: 1 * scale, ease: "power3.out", force3D: true },
        i === 0 ? "<" : "<0.12",
      );
    });
    tweens.push(tl);
  };

  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    const st = ScrollTrigger.create({
      trigger: heading,
      containerAnimation: ca ?? undefined,
      start: ca ? "left 60%" : "top 70%",
      once: true,
      onEnter: play,
    });
    return () => st.kill();
  });
  mm.add("(max-width: 767px)", () => {
    const st = ScrollTrigger.create({
      trigger: heading,
      start: "top 70%",
      once: true,
      onEnter: play,
    });
    return () => st.kill();
  });

  return () => {
    mm.revert();
    for (const t of tweens) t.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
  };
}
