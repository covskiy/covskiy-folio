import "./styles";
import "./common";
import "../css/pages/about.css";
import { initHorizontalStory, type HorizontalStory } from "../anim/horizontal-story";
import { initScrollLineReveals } from "../anim/reveals";
import { initScrollImageReveals } from "../anim/image-reveal";
import { initFooterReveal } from "../anim/footer-reveal";
import { initAboutHero } from "../anim/about-hero";
import { safeRefresh } from "../anim/lenis";

// about — горизонтальная история (решение 2026-10-05): 6 кадров, как на
// home; мобайл и no-JS остаются вертикальным документом (пин не
// создаётся). Hero (слова имени + label/intro) играет по загрузке —
// первый кадр; проза/форматы/FAQ/футер — reveal'ы на
// containerAnimation («left 80%»), портрет — image-reveal там же.
// Таблица опыта без reveal'ов (решение Фазы 3: маскам в семантическую
// таблицу садиться некуда).
const cleanups: Array<() => void> = [];

let storyApi: HorizontalStory | null = null;
const story = document.querySelector<HTMLElement>("[data-horizontal-story]");
if (story) {
  storyApi = initHorizontalStory(story);
  cleanups.push(() => storyApi?.destroy());
}
const containerAnimation = () => storyApi?.containerAnimation ?? null;

const hero = document.querySelector<HTMLElement>("[data-section='about-hero']");
if (hero) cleanups.push(initAboutHero(hero));

for (const name of ["about-prose", "about-formats", "about-faq"]) {
  const section = document.querySelector<HTMLElement>(`[data-section='${name}']`);
  if (section) cleanups.push(initScrollLineReveals(section, { containerAnimation }));
}

const footer = document.querySelector<HTMLElement>("[data-section='about-footer']");
if (footer) {
  // footer-where: вертикальный старт «top 95%» (у низа футера линия
  // «top 80%» не достигает); в пине его ведёт атрибут
  // data-reveal-horizontal-start («left 100%», как на home)
  cleanups.push(
    initScrollLineReveals(footer, { start: "top 95%", containerAnimation }),
    initFooterReveal(footer, { containerAnimation }),
  );
}

cleanups.push(initScrollImageReveals(document.body, { containerAnimation }));

safeRefresh();

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
