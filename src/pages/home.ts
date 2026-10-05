import "./common";
import "../css/pages/home.css";
import { initPreloader } from "../anim/preloader";
import { initHorizontalStory } from "../anim/horizontal-story";
import { initScrollLineReveals } from "../anim/reveals";
import { initFooterReveal } from "../anim/footer-reveal";
import { initWorkHover } from "../anim/work-hover";
import { prefersReducedMotion } from "../anim/motion";
import { setScrollLocked } from "../anim/scroll-lock";
import { safeRefresh } from "../anim/lenis";

const cleanups: Array<() => void> = [];

// Горизонтальная история надевается ПОСЛЕ интро: прелоадер играет в
// первом кадре, пин собирается к моменту разблокировки скролла. Под
// reduced-motion интро пропущено — история собирается сразу, reveal-
// модули сами ставят видимые состояния (пин при этом линейный:
// прокрутку ведёт пользователь, как у эталона).
const bootStory = () => {
  const story = document.querySelector<HTMLElement>("[data-horizontal-story]");
  if (!story) return;
  const storyApi = initHorizontalStory(story);
  cleanups.push(() => storyApi.destroy());

  // Reveal'ы панелей: в пине — на containerAnimation («left 80%»), на
  // мобайле — вертикальные триггеры. Hero ведёт прелоадер; футер идёт
  // общим циклом (его data-reveal-line — только footer-where), а
  // заголовок и контактные маски ведёт footer-reveal ниже.
  const panels = [...story.querySelectorAll<HTMLElement>("[data-horizontal-panel]")];
  for (const panel of panels) {
    if (panel.dataset.section === "loading") continue;
    cleanups.push(
      initScrollLineReveals(panel, { containerAnimation: () => storyApi.containerAnimation }),
    );
  }

  const works = story.querySelector<HTMLElement>("[data-section='home-works']");
  if (works) {
    cleanups.push(initWorkHover(works, { containerAnimation: () => storyApi.containerAnimation }));
  }

  const footer = story.querySelector<HTMLElement>("[data-section='home-footer']");
  if (footer) {
    cleanups.push(
      initFooterReveal(footer, { containerAnimation: () => storyApi.containerAnimation }),
    );
  }

  safeRefresh();
};

if (prefersReducedMotion()) {
  bootStory();
} else {
  // Прелоадер держит страницу до конца интро: overflow-замок ставится
  // здесь, Lenis уже создан заблокированным в common.ts (единый
  // владелец замка — scroll-lock.ts).
  setScrollLocked(true);
  initPreloader({
    onScrollUnlock: () => {
      setScrollLocked(false);
      bootStory();
    },
  });
}

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
