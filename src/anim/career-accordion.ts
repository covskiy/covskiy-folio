import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/** Аккордеон описаний опыта (слайд about-career). DOM — семантическая
    таблица; JS только ведёт состояние — data-career-open на строке и
    aria-expanded на кнопке-крошках, всю анимацию ведёт CSS
    (grid-template-rows minmax(0,0fr)→minmax(0,1fr), рост строки —
    flex-grow; прецедент phone-screen.ts). Тоггл — клик по всей строке;
    клик по открытому описанию не тогглит (чтение и выделение текста).
    Кнопка-крошки остаётся клавиатурным входом: фокус + Enter/Space
    дают нативный click, который всплывает до строки. Открыта максимум
    одна строка: открытие новой закрывает предыдущую; Escape закрывает
    активную; при уходе кадра из вьюпорта (в пине — по
    containerAnimation, прецедент service-bg.ts) активная строка
    закрывается, чтобы не «зависла» на уехавшем кадре. Автосворачивание
    по потере фокуса сознательно не делается: текст описания не
    фокусируемый, клик читателя по открытому тексту уронил бы строку.
    reduced-motion: переходы отключает CSS — модуль не ветвится. */

export type CareerAccordionOptions = {
  /** таймлайн горизонтальной истории (пин): нужен триггеру «кадр ушел» —
      без пина триггер вертикальный */
  containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
};

export function initCareerAccordion(
  section: HTMLElement,
  { containerAnimation }: CareerAccordionOptions = {},
): () => void {
  // Кликабельны только строки с кнопкой-крошками: у строки без описания
  // (Фриланс) тогглить нечего
  const rows = [...section.querySelectorAll<HTMLElement>("[data-career-row]")].filter((row) =>
    row.querySelector("[data-career-toggle]"),
  );
  if (rows.length === 0) return () => {};

  const openRow = (): HTMLElement | null =>
    section.querySelector<HTMLElement>("[data-career-row][data-career-open]");

  const closeRow = (row: HTMLElement) => {
    row.removeAttribute("data-career-open");
    row.querySelector("[data-career-toggle]")?.setAttribute("aria-expanded", "false");
    // Свёрнутое описание — мимо AT (без JS атрибута нет: всё видно)
    row.querySelector("[data-career-details]")?.setAttribute("aria-hidden", "true");
  };

  const openRowAria = (row: HTMLElement) => {
    row.setAttribute("data-career-open", "");
    row.querySelector("[data-career-toggle]")?.setAttribute("aria-expanded", "true");
    row.querySelector("[data-career-details]")?.removeAttribute("aria-hidden");
  };

  const closeActive = () => {
    const row = openRow();
    if (row) closeRow(row);
  };

  const onRowClick = (e: Event) => {
    const row = e.currentTarget as HTMLElement;
    // Клик по открытому описанию — чтение/выделение текста, не тоггл
    if (
      row.hasAttribute("data-career-open") &&
      (e.target as HTMLElement).closest("[data-career-details]")
    ) {
      return;
    }
    const wasOpen = row.hasAttribute("data-career-open");
    closeActive();
    if (!wasOpen) openRowAria(row);
  };

  const onKeydown = (e: KeyboardEvent) => {
    if (e.key === "Escape") closeActive();
  };

  const offs: Array<() => void> = [];
  for (const row of rows) {
    row.addEventListener("click", onRowClick);
    offs.push(() => row.removeEventListener("click", onRowClick));
  }
  section.addEventListener("keydown", onKeydown);
  offs.push(() => section.removeEventListener("keydown", onKeydown));

  // Старт: все описания свёрнуты — прячу от AT (без JS атрибутов нет,
  // правило no-JS: контент виден)
  for (const details of section.querySelectorAll("[data-career-details]")) {
    details.setAttribute("aria-hidden", "true");
  }

  const ca = typeof containerAnimation === "function" ? containerAnimation() : containerAnimation;
  const st = ScrollTrigger.create({
    trigger: section,
    containerAnimation: ca ?? undefined,
    start: ca ? "left 100%" : "top bottom",
    end: ca ? "right 0%" : "bottom top",
    onLeave: closeActive,
    onLeaveBack: closeActive,
  });

  return () => {
    st.kill();
    for (const fn of offs) fn();
  };
}
