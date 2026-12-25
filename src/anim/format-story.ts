import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";

gsap.registerPlugin(ScrollTrigger);

/** Sticky-top сцены в пикселях: computed top позиционированного элемента
    возвращает разрешённое значение var(--header-strip) — число не
    дублируется в JS. */
const stripTop = (stage: HTMLElement): number => parseFloat(getComputedStyle(stage).top) || 0;

/** Мобильные сцены форматов: CSS держит заголовок с изображением, scrub
    ведёт описание.

    Наплыв описания занимает весь пин сцены: старт — момент прилипания
    (top карточки на header-strip), финиш — момент отпускания (низ карточки
    дошёл до низа сцены). Маппинг «top top»→«bottom bottom» заканчивал слайд
    раньше отпускания на 100svh − шапка − сцена: сцена стояла запиненной
    без движения, пока карточка доскролливалась, — мёртвая зона между
    статьями. */
export function initFormatStory(section: HTMLElement): () => void {
  const items = [...section.querySelectorAll<HTMLElement>("[data-format-item]")];
  if (items.length === 0) return () => {};

  const mm = gsap.matchMedia();

  mm.add("(max-width: 767px)", () => {
    if (prefersReducedMotion()) return;

    const tweens: gsap.core.Tween[] = [];
    const descriptions: HTMLElement[] = [];

    for (const item of items) {
      const desc = item.querySelector<HTMLElement>("[data-format-desc]");
      const stage = item.querySelector<HTMLElement>("[data-format-stage]");
      if (!desc || !stage) continue;

      descriptions.push(desc);
      tweens.push(
        gsap.fromTo(
          desc,
          { yPercent: 100 },
          {
            yPercent: 0,
            ease: "none",
            force3D: true,
            scrollTrigger: {
              trigger: item,
              start: () => `top ${stripTop(stage)}px`,
              end: () => `bottom ${stripTop(stage) + stage.offsetHeight}px`,
              scrub: true,
              invalidateOnRefresh: true,
            },
          },
        ),
      );
    }

    return () => {
      for (const tween of tweens) {
        tween.scrollTrigger?.kill();
        tween.kill();
      }
      gsap.set(descriptions, { clearProps: "transform" });
    };
  });

  return () => mm.revert();
}
