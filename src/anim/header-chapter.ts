/** Лейбл текущей главы в мобильном топ-баре: секции декларируют
    data-header-label («III · Услуги»; hero — без атрибута, лейбл
    пустой), модуль пишет текст секции под шапкой в слот
    [data-header-chapter]. Хит-тест «секция под центром шапки» —
    общий с header-theme.ts (sectionUnder), подписка на скролл —
    общий fan-out common.ts: смена текста и перекраска шапки
    происходят в один момент скролла. Меню открыто — обновление
    пропускается, как у header-theme (тему при открытом меню ведёт
    menu.ts). Смена текста — короткий подъём (Web Animations API,
    без GSAP — как copy.ts); первый выезд — мгновенно (страница
    грузится, текст появляется сам собой); reduced-motion — всегда
    мгновенно. Десктоп: слот скрыт CSS (header.css) — рельсу лейбл
    не нужен, главы всегда видны в кадре пина; модуль при этом
    живёт и пишет скрытый текст (штатно для будущих расширений).
    onScroll — pub/sub страницы (общий fan-out в common.ts). */

import { sectionUnder } from "./header-theme";
import { prefersReducedMotion } from "./motion";

const SELECTOR = "[data-header-label]";
const SWAP_DURATION = 300;
/* зеркало токена --ease-out (constants.css): в options WAAPI var()
   не подставляется */
const EASE_OUT = "cubic-bezier(0, 0, 0.2, 1)";

export function initHeaderChapter(
  header: HTMLElement,
  { onScroll }: { onScroll: (fn: () => void) => () => void },
): () => void {
  const el = header.querySelector<HTMLElement>("[data-header-chapter]");
  if (!el) return () => {};

  const sections = [...document.querySelectorAll(SELECTOR)];
  let current = "";

  const update = (): void => {
    // меню открыто — скролл под ним не перебивает (как у header-theme)
    if (document.querySelector("dialog[open]")) return;
    const s = sectionUnder(sections, header);
    const label = s?.getAttribute("data-header-label") ?? "";
    if (label === current) return;
    const wasEmpty = current === "";
    current = label;
    el.textContent = label;
    if (wasEmpty || prefersReducedMotion()) return;
    el.animate(
      [
        { opacity: 0, transform: "translateY(0.35em)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: SWAP_DURATION, easing: EASE_OUT },
    );
  };

  const off = onScroll(update);
  update();
  return () => {
    off();
    current = "";
    el.textContent = "";
  };
}
