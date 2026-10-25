import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";

gsap.registerPlugin(ScrollTrigger);

/** Фон карточек форматов (глава 04 home) — мобильная ветка паттерна
    service-bg.ts (карточки услуг, эталон kit/home-services.js).
    Отличия от service-bg: нет ховер-ветки и двух геометрий — фон живёт
    только на мобиле (на десктопе изображение карточки — inline-слот
    .format-media без собственного фона), поэтому containerAnimation не
    нужен: триггеры вертикальные. Параметры эталона (notes/animations.md
    §10) сняты один в один: появление по скроллу, autoAlpha 0 → 1 и
    картинка зумится scale 1 → 1.2, 0.8s power3.out (ScrollTrigger
    start "bottom bottom", end "top top", toggleActions "play reverse
    play reverse"). Стартовые состояния дублирует CSS (home.css, мобильная
    ветка .format-bg) — JS только играет твины (правило Фазы 3).

    reduced-motion: фон виден сразу, без триггеров. */

const DUR = 0.8;
const EASE = "power3.out";

export function initFormatBg(section: HTMLElement): () => void {
  const items = [...section.querySelectorAll<HTMLElement>("[data-format-item]")];
  if (items.length === 0) return () => {};

  const mm = gsap.matchMedia();

  mm.add("(max-width: 767px)", () => {
    const triggers: ScrollTrigger[] = [];
    const tweens: gsap.core.Timeline[] = [];

    for (const item of items) {
      const reveal = item.querySelector<HTMLElement>("[data-format-bg-reveal]");
      const media = item.querySelector<HTMLElement>("[data-format-bg-media]");
      if (!reveal || !media) continue;

      gsap.set(reveal, { autoAlpha: 0, force3D: true });
      gsap.set(media, { scale: 1, transformOrigin: "center center", force3D: true });

      if (prefersReducedMotion()) {
        gsap.set(reveal, { autoAlpha: 1 });
        continue;
      }

      const tl = gsap
        .timeline({ paused: true })
        .to(reveal, { autoAlpha: 1, duration: DUR, ease: EASE }, 0)
        .to(media, { scale: 1.2, duration: DUR, ease: EASE }, 0);
      tweens.push(tl);
      triggers.push(
        ScrollTrigger.create({
          trigger: item,
          start: "bottom bottom",
          end: "top top",
          toggleActions: "play reverse play reverse",
          animation: tl,
        }),
      );
    }

    return () => {
      for (const t of triggers) t.kill();
      for (const t of tweens) t.kill();
      gsap.set(
        items
          .flatMap((i) => [
            i.querySelector<HTMLElement>("[data-format-bg-reveal]"),
            i.querySelector<HTMLElement>("[data-format-bg-media]"),
          ])
          .filter((el): el is HTMLElement => el !== null),
        { clearProps: "all" },
      );
    };
  });

  return () => mm.revert();
}
