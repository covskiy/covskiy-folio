import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/** Аккордеон ответов FAQ (слайд home-faq). Как career-accordion.ts,
    но мобильный: свёрнутость существует только <768px — на десктопе
    пары открыты сеткой 3+3, аккордеона нет. JS только ведёт состояние —
    data-faq-open на паре и aria-expanded на кнопке-вопросе, всю
    анимацию ведёт CSS (grid-template-rows minmax(0,0fr)→minmax(0,1fr);
    прецедент career-accordion.ts). Тоггл — клик по всей паре; клик по
    открытому ответу не тогглит (чтение и выделение текста). Кнопка-
    вопрос остаётся клавиатурным входом: фокус + Enter/Space дают
    нативный click, который всплывает до пары. Открыта максимум одна
    пара: открытие новой закрывает предыдущую; Escape закрывает
    активную; при уходе секции из вьюпорта активная закрывается, чтобы
    не «зависла» на уехавшем кадре. Автосворачивание по потере фокуса
    сознательно не делается: текст ответа не фокусируемый, клик
    читателя по открытому тексту уронил бы пару. containerAnimation,
    в отличие от career-accordion.ts, не нужен: модуль живёт только
    на мобиле, где пина нет — триггер вертикальный. Гейт —
    gsap.matchMedia(<768px): revert снимает слушатели, триггер и
    состояние (aria-expanded возвращается к разметочному «true», aria-
    hidden снят — десктоп и no-JS видят пары раскрытыми). reduced-
    motion: переходы отключает CSS — модуль не ветвится. */

export function initFaqAccordion(section: HTMLElement): () => void {
  // Кликабельны только пары с кнопкой-вопросом
  const items = [...section.querySelectorAll<HTMLElement>("[data-faq-item]")].filter((item) =>
    item.querySelector("[data-faq-toggle]"),
  );
  if (items.length === 0) return () => {};

  const mm = gsap.matchMedia();
  mm.add("(max-width: 767px)", () => {
    const openItem = (): HTMLElement | null =>
      section.querySelector<HTMLElement>("[data-faq-item][data-faq-open]");

    const closeItem = (item: HTMLElement) => {
      item.removeAttribute("data-faq-open");
      item.querySelector("[data-faq-toggle]")?.setAttribute("aria-expanded", "false");
      // Свёрнутый ответ — мимо AT (без JS атрибута нет: всё видно)
      item.querySelector("[data-faq-details]")?.setAttribute("aria-hidden", "true");
    };

    const openItemAria = (item: HTMLElement) => {
      item.setAttribute("data-faq-open", "");
      item.querySelector("[data-faq-toggle]")?.setAttribute("aria-expanded", "true");
      item.querySelector("[data-faq-details]")?.removeAttribute("aria-hidden");
    };

    // Выход из гейта / уничтожение модуля: к разметочному состоянию —
    // пары раскрыты (десктоп и no-JS видят все ответы)
    const resetItem = (item: HTMLElement) => {
      item.removeAttribute("data-faq-open");
      item.querySelector("[data-faq-toggle]")?.setAttribute("aria-expanded", "true");
      item.querySelector("[data-faq-details]")?.removeAttribute("aria-hidden");
    };

    const closeActive = () => {
      const item = openItem();
      if (item) closeItem(item);
    };

    const onItemClick = (e: Event) => {
      const item = e.currentTarget as HTMLElement;
      // Клик по открытому ответу — чтение/выделение текста, не тоггл
      if (
        item.hasAttribute("data-faq-open") &&
        (e.target as HTMLElement).closest("[data-faq-details]")
      ) {
        return;
      }
      const wasOpen = item.hasAttribute("data-faq-open");
      closeActive();
      if (!wasOpen) openItemAria(item);
    };

    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeActive();
    };

    const offs: Array<() => void> = [];
    for (const item of items) {
      item.addEventListener("click", onItemClick);
      offs.push(() => item.removeEventListener("click", onItemClick));
    }
    section.addEventListener("keydown", onKeydown);
    offs.push(() => section.removeEventListener("keydown", onKeydown));

    // Старт: все ответы свёрнуты — состояние от разметочного «всё
    // раскрыто» (aria-expanded true) к миру аккордеона. Без JS атрибутов
    // нет — правило no-JS: контент виден.
    for (const item of items) closeItem(item);

    const st = ScrollTrigger.create({
      trigger: section,
      start: "top bottom",
      end: "bottom top",
      onLeave: closeActive,
      onLeaveBack: closeActive,
    });

    return () => {
      st.kill();
      for (const fn of offs) fn();
      for (const item of items) resetItem(item);
    };
  });

  return () => mm.revert();
}
