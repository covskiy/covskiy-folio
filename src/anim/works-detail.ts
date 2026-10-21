import gsap from "gsap";
import type { SplitText } from "gsap/SplitText";
import { prefersReducedMotion } from "./motion";
import { revealLines } from "./lines";

/** Кейс-страница works/<case> (порт initWorkDetailPage из kit/works.js,
    variant="page"): входной reveal-таймлайн при загрузке. Параметры —
    из чанка _slug_ эталона, целиком: delay 0.12; обёртка галереи fade
    0.72 power2.out @0.04; линии таблицы scaleX 0.9 power3.out
    stagger 0.045 @0.08; каскад reveal-элементов 0.86 / staggerEach
    0.045 с шагом 0.08 между стартами от 0; Back 0.9 @0.08.

    Хуки: [data-work-detail-panel][data-work-detail-variant="page"],
    [data-work-detail-back], [data-work-detail-line],
    [data-work-detail-reveal], [data-lenis-gallery-content] (слот
    галереи; WebGL-опыт эталона не переносится — см. TODO Фазы 5).
    Стартовое скрытие до старта модуля — CSS (pages/works-case.css,
    scripting-media + reduced-оверрайд), здесь — рабочие состояния.
    reduced-motion: мгновенный показ, ноль твинов.

    Возвращает teardown для pagehide-протокола страницы. */
export function initWorkDetailPage(): () => void {
  const panel = document.querySelector<HTMLElement>(
    "[data-work-detail-panel][data-work-detail-variant='page']",
  );
  if (!panel) return () => {};

  const back = panel.querySelector<HTMLElement>("[data-work-detail-back]");
  const lines = [...panel.querySelectorAll<HTMLElement>("[data-work-detail-line]")];
  const galleryWrapper = panel.querySelector<HTMLElement>("[data-lenis-gallery-content]");
  const revealItems = [...panel.querySelectorAll<HTMLElement>("[data-work-detail-reveal]")];
  const splits: SplitText[] = [];

  if (prefersReducedMotion()) {
    gsap.set(
      [galleryWrapper, ...revealItems].filter((el): el is HTMLElement => el !== null),
      { opacity: 1 },
    );
    gsap.set(lines, { scaleX: 1 });
    if (back) gsap.set(back, { opacity: 1 });
    return () => {};
  }

  gsap.set(revealItems, { opacity: 0, clearProps: "transform" });
  gsap.set(lines, { scaleX: 0, transformOrigin: "0% 50%" });
  if (back) gsap.set(back, { opacity: 0 });
  if (galleryWrapper) gsap.set(galleryWrapper, { opacity: 0 });

  // параметры связаны таймингом чанка — по одному не менять
  const tl = gsap.timeline({ defaults: { overwrite: "auto" }, delay: 0.12 });
  if (galleryWrapper) {
    tl.to(galleryWrapper, { opacity: 1, duration: 0.72, ease: "power2.out" }, 0.04);
  }
  tl.to(lines, { scaleX: 1, duration: 0.9, ease: "power3.out", stagger: 0.045 }, 0.08);
  revealItems.forEach((item, i) => {
    tl.add(
      revealLines([item], {
        duration: 0.86,
        staggerEach: 0.045,
        revertOnComplete: false,
        splitCollector: splits,
      }),
      i === 0 ? 0 : "<+=0.08",
    );
  });
  if (back) {
    tl.add(
      revealLines([back], { duration: 0.9, revertOnComplete: false, splitCollector: splits }),
      0.08,
    );
  }
  // прогресс шапки/триггеры пересчитать после расстановки состояний
  requestAnimationFrame(() => window.dispatchEvent(new Event("scroll")));

  return () => {
    tl.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
  };
}
