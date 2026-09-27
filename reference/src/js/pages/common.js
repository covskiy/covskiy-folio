import "@fontsource/archivo/400.css";
import "@fontsource/archivo/500.css";
import "@fontsource/playfair-display/400.css";
import "../../styles/base.css";
import gsap from "gsap";
import { createLenis } from "../kit/lenis-setup.js";
import { initHeaderTheme, initHeaderScrollProgress } from "../kit/header-theme.js";
import { initFullscreenMenu } from "../kit/menu.js";
import { initScrollLineReveals } from "../kit/scroll-reveals.js";
import { initScrollImageReveals } from "../kit/image-reveal.js";
import { initPageTransitions } from "../kit/transition.js";
import { initFromUnderlines, initToUnderlines } from "../kit/underline.js";
import { initWorksPage, initWorkDetailPage } from "../kit/works.js";
import { initAboutPage } from "../kit/about.js";
import { initHorizontalStory } from "../kit/horizontal-story.js";
import { markIntroStart, markIntroDone, markPageReady } from "../kit/gate.js";
import { setFullState } from "../kit/menu-icon.js";
import { prefersReducedMotion } from "../kit/motion.js";

// Внутренние страницы: без прелоадера, сразу готовы.
markIntroStart();
markIntroDone();
markPageReady();

const cleanups = [initPageTransitions()];
const { destroy } = createLenis({ startScrollLocked: false });
cleanups.push(destroy);

cleanups.push(initFullscreenMenu());
cleanups.push(initFromUnderlines(document));
cleanups.push(initToUnderlines(document));

const header = document.querySelector("[data-intro-header]");
// works-страница управляет своими reveal'ами сама
const worksSection = document.querySelector("[data-section='works-all']");
if (worksSection) cleanups.push(initWorksPage(worksSection));
// кейс-страница (variant="page")
if (document.querySelector("[data-work-detail-panel][data-work-detail-variant='page']"))
  cleanups.push(initWorkDetailPage());
// about: вторая горизонтальная история
const aboutStory = document.querySelector("[data-horizontal-story]");
if (aboutStory) {
  const storyApi = initHorizontalStory(aboutStory);
  cleanups.push(() => storyApi?.destroy());
  cleanups.push(initAboutPage(aboutStory, { containerAnimation: () => storyApi?.containerAnimation }));
}
if (header) {
  const scrollSubs = new Set();
  const onScroll = (fn) => {
    scrollSubs.add(fn);
    return () => scrollSubs.delete(fn);
  };
  cleanups.push(initHeaderTheme(header, { onScroll }));
  cleanups.push(initHeaderScrollProgress(header, { onScroll }));
  window.addEventListener("scroll", () => scrollSubs.forEach((fn) => fn()), { passive: true });
  if (!worksSection) {
    cleanups.push(initScrollLineReveals(document.body));
    cleanups.push(initScrollImageReveals(document.body));
  }
  // шапка на внутренних страницах: fade 0.8s power3.out; иконка сразу full
  if (prefersReducedMotion()) gsap.set(header, { opacity: 1 });
  else gsap.to(header, { opacity: 1, duration: 0.8, ease: "power3.out" });
  setFullState();
}

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
