// Второй этап входа home: всё, что требует GSAP.
//
// Грузится динамическим импортом из точки входа (home.ts), чтобы
// вступительная заставка стартовала раньше бандла с библиотеками. Здесь
// же — прелоадер (слот сцены и хэнд-офф hero) и горизонтальная история.
import "./common";
import { initPreloader } from "../anim/preloader";
import { initHorizontalStory } from "../anim/horizontal-story";
import { initScrollLineReveals } from "../anim/reveals";
import { initFooterReveal } from "../anim/footer-reveal";
import { initWorkHover } from "../anim/work-hover";
import { initPhoneScene } from "../anim/phone-scene";
import { initPhoneScreen } from "../anim/phone-screen";
import { initServiceBg } from "../anim/service-bg";
import { initFormatStory } from "../anim/format-story";
import { initFaqAccordion } from "../anim/faq-accordion";
import { initScrollImageReveals } from "../anim/image-reveal";
import { scrollToStoryPanel } from "../anim/horizontal-story";
import { setScrollLocked } from "../anim/scroll-lock";
import { safeRefresh } from "../anim/lenis";
import { tabletNoticeMq } from "../anim/tablet-orientation-notice";
import { markSiteReady } from "../anim/gate";
import { startSplash } from "../anim/splash";
import { initChatInvite } from "../chat/chat-invite";

const cleanups: Array<() => void> = [];

// Горизонтальная история надевается ПОСЛЕ интро: прелоадер играет в
// первом кадре, пин собирается к моменту разблокировки скролла. Под
// reduced-motion интро пропущено — история собирается сразу, reveal-
// модули сами ставят видимые состояния (пин при этом линейный:
// прокрутку ведёт пользователь).
const bootStory = () => {
  const story = document.querySelector<HTMLElement>("[data-horizontal-story]");
  if (!story) return;
  const storyApi = initHorizontalStory(story);
  cleanups.push(() => storyApi.destroy());

  // Триггер-приглашение чата (home, десктоп): вход с Главой II,
  // слои темы; containerAnimation — от того же пина; пин не пересоздаётся.
  // Чат монтируется common.ts по page-ready, который прелоадер открывает
  // после onScrollUnlock — цепляем после текущего синхронного шага; teardown
  // снимает и отложенный вызов, и созданные твины.
  let chatInviteDisposed = false;
  let chatInviteTeardown: (() => void) | null = null;
  const attachChatInvite = () => {
    if (chatInviteDisposed) return;
    chatInviteTeardown = initChatInvite(story, {
      containerAnimation: () => storyApi.containerAnimation,
    });
  };
  if (document.querySelector("[data-chat-invite]")) attachChatInvite();
  else queueMicrotask(attachChatInvite);
  cleanups.push(() => {
    chatInviteDisposed = true;
    chatInviteTeardown?.();
  });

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

  const services = story.querySelector<HTMLElement>("[data-section='home-services']");
  if (services) {
    cleanups.push(
      initPhoneScene(services, { containerAnimation: () => storyApi.containerAnimation }),
    );
    // Экран телефона: клик-демка «Передать показания» (phone-screen.ts)
    cleanups.push(
      initPhoneScreen(services, { containerAnimation: () => storyApi.containerAnimation }),
    );
    // Фон карточек услуг: ховер на десктопе, появление по скроллу на
    // мобиле (service-bg.ts).
    cleanups.push(
      initServiceBg(services, { containerAnimation: () => storyApi.containerAnimation }),
    );
  }

  const formats = story.querySelector<HTMLElement>("[data-section='home-formats']");
  if (formats) {
    cleanups.push(initFormatStory(formats));
    // sweepOut: кремовые скетчи на панели в цвет — обруб «шторка →
    // картинка» на них читается грязно; шторка доигрывает уходом (cream-тон
    // шторки — в §форматов home.css).
    cleanups.push(
      initScrollImageReveals(formats, {
        containerAnimation: () => storyApi.containerAnimation,
        sweepOut: true,
      }),
    );
  }

  // FAQ (глава V): мобильный аккордеон — модуль сам гейтится matchMedia,
  // на десктопе пары открыты (состояние снимается на выходе из мобайла)
  const faq = story.querySelector<HTMLElement>("[data-section='home-faq']");
  if (faq) {
    cleanups.push(initFaqAccordion(faq));
  }

  const footer = story.querySelector<HTMLElement>("[data-section='home-footer']");
  if (footer) {
    cleanups.push(
      initFooterReveal(footer, { containerAnimation: () => storyApi.containerAnimation }),
    );
  }

  // Прибытие по хешу (/#contact из меню внутренних страниц или прямой
  // ссылкой): нативный hash-скролл не находит цель внутри пина (она
  // живёт по горизонтали в transformed-контейнере). По этому моменту
  // интро уже доиграло (unlockOnce → markIntroDone перед onScrollUnlock)
  // и замок снят — bootStory и есть точка разблокировки. Прогон, не set:
  // наход хеш-цели — редкий случай, но reveal'ы панелей по пути должны
  // отстрелять, мы комфортно пролетаем (длина по числу кадров, см.
  // scrollToStoryPanel).
  const navHash = window.location.hash;
  if (navHash.startsWith("#")) {
    const anchorTarget = document.getElementById(navHash.slice(1));
    if (anchorTarget && story.contains(anchorTarget)) scrollToStoryPanel(story, anchorTarget);
  }

  safeRefresh();
};

const startIntro = () => {
  // Поворот из портрета отпускает общий замок раньше интро (это делает
  // notice-модуль при выходе из портрета) — интро всегда стартует под
  // своим замком, иначе историю можно проскроллить до готовности
  // страницы. Lenis в common.ts уже создан заблокированным на home;
  // здесь замок перевзводится и для пути «ждали портрет → повернули»
  // (единый владелец замка — scroll-lock.ts).
  setScrollLocked(true);
  initPreloader({
    onScrollUnlock: () => {
      // Поворот обратно в портрет под конец интро: замок остаётся
      // на notice — снимет сам notice-модуль при выходе из портрета.
      if (!tabletNoticeMq.matches) setScrollLocked(false);
      bootStory();
    },
  });
  // Сайт поднялся и прелоадер готов принять хэнд-офф — заставка дождётся
  // этой фазы перед fade.
  markSiteReady();
};

if (tabletNoticeMq.matches) {
  // Планшетный notice закрыл экран: интро под него не сжигаем — оно
  // стартует с нуля, когда viewport станет доступен (поворот в
  // ландшафт). page-ready (и с ним меню) ждут того же момента.
  const onUsable = (e: MediaQueryListEvent): void => {
    if (e.matches) return;
    tabletNoticeMq.removeEventListener("change", onUsable);
    startIntro();
    // Заставка в портрете не играет — после поворота догоняем её
    // (startSplash идемпотентен).
    startSplash();
  };
  tabletNoticeMq.addEventListener("change", onUsable);
  cleanups.push(() => tabletNoticeMq.removeEventListener("change", onUsable));
} else {
  startIntro();
}

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
