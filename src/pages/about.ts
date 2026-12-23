import "./styles";
import "./common";
import "../css/pages/about.css";
import { initHorizontalStory, type HorizontalStory } from "../anim/horizontal-story";
import { initScrollLineReveals } from "../anim/reveals";
import { initScrollImageReveals } from "../anim/image-reveal";
import { initFooterReveal } from "../anim/footer-reveal";
import { initAboutHero } from "../anim/about-hero";
import { initCareerAccordion } from "../anim/career-accordion";
import { safeRefresh } from "../anim/lenis";
import { onPageReady } from "../anim/gate";
import { initInternalChatInvite } from "../chat/chat-invite";

// about — горизонтальная история (решение 2026-10-05): 3 кадра (проза
// влита в первый), как на home; мобайл и no-JS остаются вертикальным
// документом (пин не создаётся). Первый кадр играет по загрузке целиком:
// слова имени + label/интро/колонки био — один каскад about-hero.ts;
// портрет — image-reveal (первый кадр раскрывается сразу), футер —
// reveal'ы на containerAnimation («left 80%»). Таблица опыта без
// reveal'ов (решение Фазы 3: маскам в семантическую таблицу садиться
// некуда).
const cleanups: Array<() => void> = [];

let storyApi: HorizontalStory | null = null;
const story = document.querySelector<HTMLElement>("[data-horizontal-story]");
if (story) {
  storyApi = initHorizontalStory(story);
  cleanups.push(() => storyApi?.destroy());
}
const containerAnimation = () => storyApi?.containerAnimation ?? null;

// Плашка-приглашение: desktop-тема — scroll-driven wipe по границам кадров
// Horizontal Story, тот же приём, что на home; контейнер — от этого же пина.
// Статический div приглашения лежит в HTML; common.ts обогащает его в
// предыдущем колбэке page-ready, поэтому здесь пять слоёв темы уже есть.
onPageReady(() => {
  cleanups.push(initInternalChatInvite({ containerAnimation }));
});

const hero = document.querySelector<HTMLElement>("[data-section='about-hero']");
if (hero) cleanups.push(initAboutHero(hero));

const career = document.querySelector<HTMLElement>("[data-section='about-career']");
if (career) cleanups.push(initCareerAccordion(career, { containerAnimation }));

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
