import gsap from "gsap";
import { mobileScale, prefersReducedMotion } from "./motion";
import { revealLines } from "./lines";
import { playImageReveal } from "./image-reveal";

/** Страница works: входной каскад reveal'ов (порт initWorksPage из
    kit/works.js). Это НЕ scroll-reveal'ы: трек ведёт виртуальный драйв
    (колесо/тач, ниже в этом модуле) — страницы-скролла на десктопе у
    секции нет, привязать раскрытие к ScrollTrigger не к чему, поэтому
    каскад играется по загрузке и на десктопе, и на мобайле. Тайминги
    чанка works.astro эталона целиком: заголовок 0.45, карточки i·0.2,
    счётчик 1.0, длительность 0.9 (на мобайле ×0.86 — mobileScale).

    Хуки: [data-works-title], [data-works-count], карточки
    [data-works-card] со строками [data-reveal-line] и парой image-reveal
    (shell/overlay/image — как на статике Фазы 2).

    reduced-motion: всё мгновенно (showAllInstant), драйв не стартует.
    Возвращает teardown для pagehide-протокола страницы. */
export function initWorksPage(section: HTMLElement): () => void {
  const cleanups: Array<() => void> = [];
  const title = section.querySelector<HTMLElement>("[data-works-title]");
  const count = section.querySelector<HTMLElement>("[data-works-count]");
  const cards = [...section.querySelectorAll<HTMLElement>("[data-works-card]")];

  // мгновенный показ: финальные состояния на всё, включая
  // data-line-ready — CSS-стартовое скрытие перестаёт матчиться
  const showAllInstant = () => {
    for (const head of [title, count]) {
      if (!head) continue;
      head.setAttribute("data-line-ready", "");
      gsap.set(head, { opacity: 1, clearProps: "opacity" });
    }
    for (const card of cards) {
      const overlay = card.querySelector<HTMLElement>("[data-reveal-image-overlay]");
      const image = card.querySelector<HTMLElement>("[data-reveal-image]");
      if (overlay) {
        gsap.set(overlay, { opacity: 0, visibility: "hidden", clipPath: "inset(0 100% 0 0)" });
      }
      if (image) gsap.set(image, { opacity: 1, xPercent: 0, clearProps: "clipPath,transform" });
      for (const line of card.querySelectorAll<HTMLElement>("[data-reveal-line]")) {
        line.setAttribute("data-line-ready", "");
        gsap.set(line, { opacity: 1, clearProps: "opacity,transform" });
        gsap.set(line.querySelectorAll("[data-line], .line"), {
          yPercent: 0,
          opacity: 1,
          clearProps: "transform,willChange",
        });
      }
    }
  };

  if (prefersReducedMotion()) {
    showAllInstant();
    return () => {};
  }

  const ms = mobileScale();
  const delayed: gsap.core.Tween[] = [];

  // тайминги чанка: title 0.45, карточки i * 0.2, count 1.0 —
  // параметры связаны, по одному не менять
  if (title) {
    delayed.push(
      gsap.delayedCall(0.45, () =>
        revealLines([title], { duration: 0.9, scale: ms, staggerEach: 0.07 }),
      ),
    );
  }

  cards.forEach((card, i) => {
    delayed.push(
      gsap.delayedCall(i * 0.2, () => {
        const overlay = card.querySelector<HTMLElement>("[data-reveal-image-overlay]");
        const image = card.querySelector<HTMLElement>("[data-reveal-image]");
        const lines = [...card.querySelectorAll<HTMLElement>("[data-reveal-line]")];
        const tl = gsap.timeline();
        if (overlay && image) tl.add(playImageReveal(overlay, image), 0);
        if (lines.length > 0) {
          tl.add(
            revealLines(lines, {
              parallelBlocks: true,
              duration: 0.9,
              staggerEach: 0.2,
              scale: ms,
            }),
            0,
          );
        }
      }),
    );
  });

  if (count) {
    delayed.push(
      gsap.delayedCall(1, () =>
        revealLines([count], { duration: 0.9, scale: ms, staggerEach: 0.07 }),
      ),
    );
  }

  cleanups.push(() => {
    for (const d of delayed) d.kill();
  });

  return () => {
    for (const fn of cleanups) fn();
  };
}
