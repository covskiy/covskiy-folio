import "@fontsource/archivo/400.css";
import "@fontsource/archivo/500.css";
import "@fontsource/playfair-display/400.css";
import "../../styles/base.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createLenis, safeRefresh } from "../kit/lenis-setup.js";
import { setScrollLocked, onScrollLockChange } from "../kit/scroll-lock.js";
import { initPreloader } from "../kit/preloader.js";
import { initHeaderTheme, initHeaderScrollProgress } from "../kit/header-theme.js";
import { initFullscreenMenu } from "../kit/menu.js";
import { initScrollLineReveals } from "../kit/scroll-reveals.js";
import { initHorizontalStory } from "../kit/horizontal-story.js";
import { initPageTransitions } from "../kit/transition.js";
import { initFromUnderlines, initToUnderlines } from "../kit/underline.js";
import { onIntroDone, onPageReady } from "../kit/gate.js";
import { setSplit, morphIntroToFull } from "../kit/menu-icon.js";
import { initHomeAbout } from "../kit/home-about.js";
import { initHomeWork } from "../kit/home-work.js";
import { initHomeServices } from "../kit/home-services.js";
import { initHomeClients } from "../kit/home-clients.js";
import { initHomeFooter } from "../kit/home-footer.js";

// pub/sub скролла для темы шапки и прогресс-линии рейла
const scrollSubs = new Set();
const notify = () => {
  for (const fn of scrollSubs) fn();
};
const onScroll = (fn) => {
  scrollSubs.add(fn);
  return () => scrollSubs.delete(fn);
};

const cleanups = [];
const addCleanup = (fn) => cleanups.push(fn);

// переходы страниц (диссолв)
addCleanup(initPageTransitions());

// Lenis: стартуем заблокированным — прелоадер держит страницу
const { lenis, setScrollLocked: setLenisLocked, destroy: destroyLenis } = createLenis({
  startScrollLocked: true,
});
lenis.on("scroll", notify); // живая тема шапки
addCleanup(onScrollLockChange((locked) => setLenisLocked(locked)));
addCleanup(destroyLenis);

// меню (кнопка активируется после интро)
addCleanup(initFullscreenMenu());

// подчёркивания
addCleanup(initFromUnderlines(document));
addCleanup(initToUnderlines(document));

// тема шапки по секциям + линия прогресса скролла на рейле
const header = document.querySelector("[data-intro-header]");
if (header) {
  addCleanup(initHeaderTheme(header, { onScroll }));
  addCleanup(initHeaderScrollProgress(header, { onScroll }));
}

// иконка стартует в split-состоянии; после интро доезжает split → full (2s power2.out)
setSplit();
onIntroDone(() => morphIntroToFull());

// прелоадер: по завершении — разблокировать скролл и горизонтальную историю
let storyApi = null;
const bootStory = () => {
  const story = document.querySelector("[data-horizontal-story]");
  if (!story) return;
  storyApi = initHorizontalStory(story);
  addCleanup(() => storyApi?.destroy());

  const panels = [...story.querySelectorAll("[data-horizontal-panel]")];

  // reveal'ы строк панелей внутри пина — на containerAnimation
  for (const panel of panels) {
    addCleanup(initScrollLineReveals(panel, { containerAnimation: () => storyApi?.containerAnimation }));
  }

  // панельные модули
  const about = story.querySelector("[data-section='home-about']");
  if (about) addCleanup(initHomeAbout(about, { containerAnimation: () => storyApi?.containerAnimation }));
  const work = story.querySelector("[data-section='home-work']");
  if (work) addCleanup(initHomeWork(work, { containerAnimation: () => storyApi?.containerAnimation }));
  const services = story.querySelector("[data-services-section]");
  if (services) addCleanup(initHomeServices(services));
  const clients = story.querySelector("[data-section='home-clients']");
  if (clients) addCleanup(initHomeClients(clients, { containerAnimation: () => storyApi?.containerAnimation }));
  const footer = story.querySelector("[data-section='home-footer']");
  if (footer) addCleanup(initHomeFooter(footer, { containerAnimation: () => storyApi?.containerAnimation }));

  safeRefresh();
};

// отладочный доступ (сверки поведения)
window.__kw = { gsap, ScrollTrigger };

initPreloader({
  onScrollUnlock: () => {
    setScrollLocked(false);
    bootStory();
  },
});

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
