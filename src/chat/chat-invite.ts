// Триггер-приглашение чата home (десктоп и mobile; ветки разведены
// gsap.matchMedia).
//
// Десктоп: триггер `.chat-invite` создаётся chat-window.ts соседом окна чата,
// но не участвует в раскладке: position: fixed в <body>, вход — единый
// GSAP-твин x по containerAnimation горизонтальной истории, привязанный к
// панели [data-section="home-works"]. После въезда триггер стоит на месте.
//
// Mobile: horizontal-story не пинится, containerAnimation нет. Вход — свой:
// плашка с подписью на Главе II, иконка на следующих главах, уход вместе с
// Главой II на Hero. Тема по секциям — те же пять слоёв, но clip-path ведёт
// CSS по data-chat-theme, не scroll-driven GSAP.
//
// Тема: пять слоёв `.chat-invite-layer` (position: absolute; inset: 0), у
// каждого свой фон/цвет и копия подписи с глифом; база (слой 0, home-works)
// видна, остальные обрезаны clip-path inset(0 0 0 100%) и раскрываются
// справа налево на границах входящих панелей. Слои не создаются здесь —
// только анимируются; DOM приходит из chat-window.
//
// Глиф: hover/focus на кнопке морфит голову ассистента в окно чата
// (MorphSVG, один paused-таймлайн на все пять копий).
//
// reduced-motion не выключает scroll-driven часть: это не временная
// анимация. Hover-морф глифа (ниже) в reduce — мгновенная смена формы.
// Teardown возвращается функцией; matchMedia revert снимает твины,
// inline-стили и data-ready; если триггера нет — молча выходим.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { sectionUnderPoint } from "../anim/header-theme";
import { prefersReducedMotion, scaleUnit } from "../anim/motion";
import { CHAT_INVITE_ICON_CHAT, CHAT_INVITE_ICON_HEAD } from "./chat-invite-icon";
import { hasFinePointer } from "./chat-keyboard";

gsap.registerPlugin(ScrollTrigger, MorphSVGPlugin);

/** Таймлайн горизонтальной истории; геттер разрешает его лениво. */
export type ChatInviteContainerAnimation =
  | (() => gsap.core.Animation | null)
  | gsap.core.Animation
  | null;

export type ChatInviteOptions = {
  /** containerAnimation горизонтального пина (storyApi.containerAnimation). */
  containerAnimation?: ChatInviteContainerAnimation;
};

/** Слой темы триггера. `background`/`color` — роли палитры сайта: инверсия
    пары «подложка/текст» секции (фон слоя = цвет текста секции, текст =
    подложка секции). Исключение — Глава V: пепельная плашка `ash`, чтобы
    стык IV→V (ink → ink) не был пустым. Границы — CHAT_INVITE_BOUNDARIES. */
export type ChatInviteLayer = {
  index: number;
  section: string;
  background: string;
  color: string;
};

/** Карта слоёв 0…4. Семь кадров истории; слой на границе
    services-head → services-row не заводится (цвета не меняются),
    поэтому анимируемых границ четыре. */
export const CHAT_INVITE_LAYERS: readonly ChatInviteLayer[] = [
  { index: 0, section: "home-works", background: "ink", color: "paper" },
  {
    index: 1,
    section: "home-services",
    background: "milk",
    color: "forge",
  },
  {
    index: 2,
    section: "home-formats",
    background: "ink",
    color: "cream",
  },
  {
    index: 3,
    section: "home-faq",
    background: "ash",
    color: "paper",
  },
  {
    index: 4,
    section: "home-footer",
    background: "milk",
    color: "forge-deep",
  },
];

/** Состояние плашки на mobile: Глава II — с подписью, остальные главы —
    иконка, Hero — входа нет. */
export type ChatInviteMode = "hidden" | "full" | "compact";

export function chatInviteMode(section: string | null): ChatInviteMode {
  if (section === "home-works") return "full";
  if (!section || section === "loading") return "hidden";
  return "compact";
}

/** Состояние плашки на внутренних страницах: с первой клетки full, после
    начала скролла compact. Порог задаётся вызывающим (половина юнита макета),
    чтобы субпиксельный шум не дёргал подпись. */
export function internalChatInviteMode(scrollY: number, threshold: number): "full" | "compact" {
  return scrollY > threshold ? "compact" : "full";
}

/** Секции внутренних страниц → слой темы CHAT_INVITE_LAYERS. Тон плашки —
    инверсия пары «подложка/текст» секции: paper/ink → ink/paper (0),
    forge/milk → milk/forge (1), cream/ink → ink/cream (2),
    forge-deep/milk → milk/forge-deep (4). Исключение — about-footer: обе
    последние главы about тёмные (forge и forge-deep), а слои 1 и 4 имеют
    одинаковый светлый фон milk и различаются только оттенком текста. Их
    переключение на mobile даёт моргание «светлый → светлый», поэтому футер
    about остаётся на слое 1; works-footer меняет контраст по-настоящему
    (cream → forge-deep) и остаётся на слое 4. */
export const INTERNAL_CHAT_INVITE_THEMES: Readonly<Record<string, number>> = {
  "about-hero": 0,
  "about-career": 1,
  "about-footer": 1,
  works: 2,
  "works-footer": 4,
};

/** Номер слоя темы по секции; неизвестная секция — база (0). */
export function internalThemeLayerFor(section: string | null): number {
  if (!section) return 0;
  return INTERNAL_CHAT_INVITE_THEMES[section] ?? 0;
}

const INTERNAL_FOOTER_SECTIONS = new Set(["about-footer", "works-footer"]);

/** Подъём компактной иконки над нижней строкой футера — тот же инвариант,
    что на home (I36), но для секций about/works. */
export function shouldLiftInternalChatInvite(
  section: string | null,
  viewportHeight: number,
  footerBottomTop: number,
  gap = 0,
): boolean {
  return (
    section !== null &&
    INTERNAL_FOOTER_SECTIONS.has(section) &&
    chatInviteLift(viewportHeight, footerBottomTop, gap) > 0
  );
}

/** Номер слоя темы по секции; 0 — база (home-works и всё неизвестное). */
export function themeLayerFor(section: string | null): number {
  const index = CHAT_INVITE_LAYERS.findIndex((layer) => layer.section === section);
  return index < 0 ? 0 : index;
}

/** Точка пробы секции для mobile-плашки: фиксированная у нижней кромки
    вьюпорта (половина высоты плашки от низа), X — центр плашки. Фиксированный
    Y не даёт пробе зависеть от подъёма самой плашки (translate). */
export function chatInviteProbePoint(
  viewportHeight: number,
  inviteLeft: number,
  inviteWidth: number,
  halfHeight: number,
): { x: number; y: number } {
  return {
    x: inviteLeft + inviteWidth / 2,
    y: viewportHeight - halfHeight,
  };
}

/** Подъём mobile-плашки над нижней строкой футера: низ плашки встаёт над
    верхней кромкой .footer-bottom с небольшим зазором. 0, когда строка не
    перекрывается. */
export function chatInviteLift(viewportHeight: number, footerBottomTop: number, gap = 0): number {
  return Math.max(0, viewportHeight - footerBottomTop + gap);
}

/** Поднимать ли плашку: активна футерная секция и строка футера заходит в
    нижнюю зону вьюпорта (есть перекрытие с плашкой у края). */
export function shouldLiftChatInvite(
  section: string | null,
  viewportHeight: number,
  footerBottomTop: number,
  gap = 0,
): boolean {
  return section === "home-footer" && chatInviteLift(viewportHeight, footerBottomTop, gap) > 0;
}

/** Глава II зашла в вьюпорт достаточно, чтобы показать полную плашку.
    ratio — доля высоты вьюпорта, на которую секция должна подняться от низа. */
export function isWorksRevealReady(
  viewportHeight: number,
  sectionTop: number,
  ratio = 0.3,
): boolean {
  return sectionTop <= viewportHeight * (1 - ratio);
}

/** Анимируемые границы темы: входящая секция + номер раскрываемого слоя.
    Граница services-head → services-row внутри home-services цветов не
    меняет и здесь отсутствует. */
/** Границы тем на внутренних страницах: те же пять слоёв, что home, но
    свои пары секций. about — горизонтальная история (containerAnimation),
    works — вертикальный поток (vertical). Границы about-career → about-footer
    нет: обе главы тёмные и остаются на одном светлом слое 1. */
export type InternalChatInviteBoundary = {
  from: string;
  to: string;
  layer: number;
  trigger: string;
  vertical?: boolean;
};

export const INTERNAL_CHAT_INVITE_BOUNDARIES: readonly InternalChatInviteBoundary[] = [
  {
    from: "about-hero",
    to: "about-career",
    layer: 1,
    trigger: "[data-section='about-career']",
  },
  {
    from: "works",
    to: "works-footer",
    layer: 4,
    trigger: "[data-section='works-footer']",
    vertical: true,
  },
];

export type ChatInviteBoundary = {
  /** секция, с которой граница приходит (только описание карты) */
  from: string;
  /** входящая секция */
  to: string;
  /** какой слой раскрывается */
  layer: number;
  /** trigger ScrollTrigger — входящая панель */
  trigger: string;
};

export const CHAT_INVITE_BOUNDARIES: readonly ChatInviteBoundary[] = [
  {
    from: "home-works",
    to: "home-services",
    layer: 1,
    trigger: "[data-section='home-services']",
  },
  {
    from: "home-services",
    to: "home-formats",
    layer: 2,
    trigger: "[data-section='home-formats']",
  },
  {
    from: "home-formats",
    to: "home-faq",
    layer: 3,
    trigger: "[data-section='home-faq']",
  },
  {
    from: "home-faq",
    to: "home-footer",
    layer: 4,
    trigger: "[data-section='home-footer']",
  },
];

/** Клип открыто: раскрытие справа налево (скрытое — clip-path inset(0 0 0 100%) в CSS). */
const CLIP_OPEN = "inset(0% 0% 0% 0%)";

/** Граница для ScrollTrigger `start`/`end`.

    `side === "right"` — кромка панели на правом краю триггера,
    `side === "left"` — кромка панели на левом краю триггера.
    Геометрия считается от триггера; transform ему не мешает:
    offsetWidth и computed right не зависят от transform.

    Ширина — clientWidth корня, не innerWidth: у fixed-элемента `right`
    отсчитывается от layout-вьюпорта без классического скроллбара, а
    innerWidth его включает. На Windows с видимым скроллбаром разница
    (≈15px) сдвигала границу стирания относительно кромки слайда. */
export function edge(side: "right" | "left", inviteEl?: HTMLElement): () => string {
  return () => {
    const el = inviteEl ?? document.querySelector<HTMLElement>("[data-chat-invite]");
    const w = el?.offsetWidth ?? 0;
    const r = el ? parseFloat(getComputedStyle(el).right) || 0 : 0;
    const x = document.documentElement.clientWidth - r - (side === "right" ? 0 : w);
    return `left ${x}px`;
  };
}

const resolveContainerAnimation = (
  containerAnimation: ChatInviteContainerAnimation | undefined,
): gsap.core.Animation | null =>
  typeof containerAnimation === "function" ? containerAnimation() : (containerAnimation ?? null);

/** Сброс hover-морфа активной плашки; null, когда морф не инициализирован
    (не home-десктоп или после teardown). */
let collapseGlyph: (() => void) | null = null;

/** Вернуть глиф плашки в «голову», даже если курсор ещё на ней. Окно чата
    скрывает плашку на всё открытое состояние (data-chat-open), а морф
    слушает только pointer/focus-события: скрытому элементу браузер может
    не прислать pointerleave — тогда плашка вернулась бы с глифом «окно». */
export function collapseChatInviteGlyph(): void {
  collapseGlyph?.();
}

/** Hover-морф глифа: голова ассистента (покой) → окно чата (hover/focus).
    Один paused-таймлайн на все копии глифа — по копии в каждом слое темы,
    поэтому смена слоя на скролле не оставляет несморофленную иконку.
    play()/reverse() прерываемы: быстрый вход/выход курсора не дёргает форму
    и не плодит твины. reduced-motion — мгновенная смена d, ноль твинов
    (правило проекта). Возвращает teardown: снять слушатели, убить твин,
    вернуть исходный d. */
function initIconMorph(inviteEl: HTMLElement): () => void {
  // На таче pointerenter не приходит, а :focus-visible после тапа может
  // залипнуть — глиф остался бы окном чата. MORPH — только для мыши.
  if (!hasFinePointer()) return () => {};
  const button = inviteEl.querySelector<HTMLButtonElement>(".chat-invite-button");
  const paths = [...inviteEl.querySelectorAll<SVGPathElement>("[data-chat-invite-icon] path")];
  if (!button || paths.length === 0) return () => {};

  const setShape = (d: string): void => {
    for (const path of paths) path.setAttribute("d", d);
  };

  const morph = prefersReducedMotion()
    ? null
    : gsap.timeline({ paused: true }).to(paths, {
        morphSVG: { shape: CHAT_INVITE_ICON_CHAT },
        duration: 0.3,
        ease: "power2.inOut",
      });

  const expand = (): void => {
    if (morph) morph.play();
    else setShape(CHAT_INVITE_ICON_CHAT);
  };
  const collapse = (): void => {
    if (morph) morph.reverse();
    else setShape(CHAT_INVITE_ICON_HEAD);
  };
  collapseGlyph = collapse;
  // Форма следует тому же условию, что и цвет в CSS (:hover/:focus-visible):
  // клик переводит фокус в поле ввода и даёт blur, но курсор ещё на кнопке —
  // состояние не должно схлопываться раньше ухода курсора. Клик мышью при
  // этом не морфит: :focus-visible у него не срабатывает.
  const sync = (): void => {
    if (button.matches(":hover") || button.matches(":focus-visible")) expand();
    else collapse();
  };

  button.addEventListener("pointerenter", sync);
  button.addEventListener("pointerleave", sync);
  button.addEventListener("focus", sync);
  button.addEventListener("blur", sync);

  return () => {
    button.removeEventListener("pointerenter", sync);
    button.removeEventListener("pointerleave", sync);
    button.removeEventListener("focus", sync);
    button.removeEventListener("blur", sync);
    morph?.kill();
    setShape(CHAT_INVITE_ICON_HEAD);
    if (collapseGlyph === collapse) collapseGlyph = null;
  };
}

export function initChatInvite(
  story: HTMLElement,
  { containerAnimation }: ChatInviteOptions = {},
): () => void {
  const inviteEl = document.querySelector<HTMLElement>("[data-chat-invite]");
  if (!inviteEl) return () => {};

  const mm = gsap.matchMedia();

  // Всё — внутри gsap.matchMedia("(min-width: 768px)").
  mm.add("(min-width: 768px)", () => {
    const works = story.querySelector<HTMLElement>("[data-section='home-works']");
    const ca = () => resolveContainerAnimation(containerAnimation);
    // Глиф живёт независимо от entrance: до data-ready триггер невидим,
    // слушатели просто ждут первого hover/focus.
    const iconTeardown = initIconMorph(inviteEl);

    if (works) {
      // Вход вместе с Главой II. Стартовое смещение — ширина панели
      // (входящая панель въезжает справа); в `x` GSAP функциональное
      // значение, invalidateOnRefresh пересчитывает на refresh.
      gsap.fromTo(
        inviteEl,
        { x: () => works.offsetWidth },
        {
          x: 0,
          ease: "none",
          immediateRender: true,
          scrollTrigger: {
            trigger: works,
            containerAnimation: ca() ?? undefined,
            start: "left 100%",
            end: "left 0%",
            scrub: true,
            invalidateOnRefresh: true,
          },
        },
      );

      // Слои темы 1…4: scroll-driven clip-path, scrub + ease none,
      // функциональные границы + invalidateOnRefresh. Пин не пересоздаётся.
      const layers = [...inviteEl.querySelectorAll<HTMLElement>(".chat-invite-layer")];
      for (const boundary of CHAT_INVITE_BOUNDARIES) {
        const layerEl = layers[boundary.layer];
        const incoming = story.querySelector<HTMLElement>(boundary.trigger);
        if (!layerEl || !incoming) continue;
        gsap.to(layerEl, {
          clipPath: CLIP_OPEN,
          ease: "none",
          immediateRender: true,
          scrollTrigger: {
            trigger: incoming,
            containerAnimation: ca() ?? undefined,
            start: edge("right", inviteEl),
            end: edge("left", inviteEl),
            scrub: true,
            invalidateOnRefresh: true,
          },
        });
      }

      // До создания твина триггер скрыт; дальше scrollTrigger держит прогресс
      inviteEl.setAttribute("data-ready", "");
    }

    return () => {
      iconTeardown();
      inviteEl.removeAttribute("data-ready");
    };
  });

  // Mobile: входа нет на Hero, на Главе II плашка с подписью, дальше —
  // иконка. Проба секции — от фиксированной точки у нижней кромки вьюпорта
  // (не от живого rect плашки): подъём плашки над футером не должен смещать
  // хит-тест и раскачивать состояние. Тема — тем же индексом
  // CHAT_INVITE_LAYERS, но clip-path ведёт CSS, не scroll-driven GSAP:
  // containerAnimation на mobile нет.
  mm.add("(max-width: 767px)", () => {
    const iconTeardown = initIconMorph(inviteEl);
    const sections = [...story.querySelectorAll<HTMLElement>("[data-section]")];
    const footerBottom = story.querySelector<HTMLElement>(".footer-bottom");
    let frame = 0;
    // shown — плашка на экране; в отличие от data-ready живёт и на время
    // ухода, поэтому повторный scroll-кадр не перезапускает анимацию.
    let shown = false;

    // Атрибуты/переменные пишем только при изменении: scroll приходит пачками
    // кадров, лишние мутации зря пересчитывают стили и могут дёргать transition.
    const put = (name: string, value: string): void => {
      if (inviteEl.getAttribute(name) !== value) inviteEl.setAttribute(name, value);
    };

    const clearLift = (): void => {
      if (inviteEl.hasAttribute("data-chat-lifted")) inviteEl.removeAttribute("data-chat-lifted");
      if (inviteEl.style.getPropertyValue("--chat-invite-lift")) {
        inviteEl.style.removeProperty("--chat-invite-lift");
      }
    };

    const clearInvite = (): void => {
      // data-ready снимается первым: подпись и тема меняются под скрытым
      // элементом, кадр с полным лейблом после compact не показывается
      inviteEl.removeAttribute("data-ready");
      inviteEl.removeAttribute("data-chat-mode");
      inviteEl.removeAttribute("data-chat-theme");
      clearLift();
      gsap.set(inviteEl, { clearProps: "y,opacity,visibility" });
    };

    const hide = (): void => {
      if (!shown) return;
      shown = false;
      gsap.killTweensOf(inviteEl);
      if (prefersReducedMotion()) {
        clearInvite();
        return;
      }
      // Уход вместе с Главой II: вниз и в ноль. Атрибуты остаются до конца,
      // иначе ширина прыгнет в full в первом кадре ухода.
      gsap.to(inviteEl, {
        y: 2.4 * scaleUnit(),
        autoAlpha: 0,
        duration: 0.22,
        ease: "power2.in",
        onComplete: clearInvite,
      });
    };

    const syncLift = (section: string | null): void => {
      const top = footerBottom?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY;
      // Небольшой зазор над линией футера, чтобы плашка не касалась её.
      const gap = 0.8 * scaleUnit();
      const lift = shouldLiftChatInvite(section, window.innerHeight, top, gap)
        ? chatInviteLift(window.innerHeight, top, gap)
        : 0;
      if (lift > 0) {
        const value = `${lift}px`;
        if (inviteEl.style.getPropertyValue("--chat-invite-lift") !== value) {
          inviteEl.style.setProperty("--chat-invite-lift", value);
        }
        if (!inviteEl.hasAttribute("data-chat-lifted")) {
          inviteEl.setAttribute("data-chat-lifted", "");
        }
      } else {
        clearLift();
      }
    };

    const update = (): void => {
      const rect = inviteEl.getBoundingClientRect();
      const probe = chatInviteProbePoint(
        window.innerHeight,
        rect.left,
        rect.width,
        2.2 * scaleUnit(),
      );
      const sectionEl = sectionUnderPoint(sections, probe.x, probe.y);
      const section = sectionEl?.getAttribute("data-section") ?? null;
      let mode = chatInviteMode(section);
      if (mode === "full" && sectionEl) {
        // Полная плашка появляется не сразу при входе Главы II, а после
        // заметного появления секции во вьюпорте.
        if (!isWorksRevealReady(window.innerHeight, sectionEl.getBoundingClientRect().top)) {
          mode = "hidden";
        }
      }

      if (mode === "hidden") {
        hide();
        return;
      }

      put("data-chat-mode", mode);
      put("data-chat-theme", String(themeLayerFor(section)));
      put("data-ready", "");
      syncLift(section);

      if (shown) return;
      shown = true;
      gsap.killTweensOf(inviteEl);
      if (prefersReducedMotion()) {
        gsap.set(inviteEl, { clearProps: "y,opacity,visibility" });
        return;
      }
      // Вход один раз: плашка подъезжает снизу; autoAlpha ставит visibility
      // inline, поэтому по концу снимаем — дальше visibility ведёт data-ready.
      gsap.fromTo(
        inviteEl,
        { y: 2.4 * scaleUnit(), autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.4,
          ease: "power3.out",
          onComplete: () => gsap.set(inviteEl, { clearProps: "y,opacity,visibility" }),
        },
      );
    };

    const schedule = (): void => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
      gsap.killTweensOf(inviteEl);
      clearInvite();
      iconTeardown();
    };
  });

  return () => {
    mm.revert();
    inviteEl.removeAttribute("data-ready");
  };
}

/** Микро-задержка перед подъёмом плашки на внутренних страницах: страница
    успевает отрисоваться, затем приглашение мягко выезжает снизу. */
const INTERNAL_INVITE_DELAY = 0.2;
const INTERNAL_INVITE_RISE = 2.4;
const INTERNAL_INVITE_DURATION = 0.4;
const INTERNAL_SCROLL_THRESHOLD_UNITS = 0.5;

/** Плашка-приглашение на внутренних страницах (about, works).
    Атрибуты ставятся синхронно, плашка видна сразу и один раз подъезжает
    снизу (обычный временной твин). Дальше тема ведётся так же, как на home:
    desktop — scroll-driven clip-path слоёв на границах секций (about через
    containerAnimation горизонтальной истории, works через вертикальные
    триггеры), mobile — дискретный data-chat-theme по секции под плашкой.
    На mobile плашка сворачивается в иконку после начала скролла и на футере
    поднимается над нижней строкой. Teardown снимает твины, слушатели,
    атрибуты и переменную подъёма. */
export function initInternalChatInvite({ containerAnimation }: ChatInviteOptions = {}): () => void {
  const inviteEl = document.querySelector<HTMLElement>("[data-chat-invite]");
  if (!inviteEl) return () => {};

  const sections = [...document.querySelectorAll<HTMLElement>("[data-section]")];
  const footerBottom = document.querySelector<HTMLElement>(".footer-bottom");

  inviteEl.setAttribute("data-ready", "");
  inviteEl.setAttribute("data-chat-mode", "full");
  // Mobile раскрывает слой по этому атрибуту; на десктопе им не пользуется.
  inviteEl.setAttribute("data-chat-theme", "0");

  const iconTeardown = initIconMorph(inviteEl);

  if (!prefersReducedMotion()) {
    // fromTo с immediateRender пишет стартовое состояние в первый кадр:
    // data-ready уже стоит, но autoAlpha держит плашку невидимой до старта.
    gsap.fromTo(
      inviteEl,
      { y: INTERNAL_INVITE_RISE * scaleUnit(), autoAlpha: 0 },
      {
        y: 0,
        autoAlpha: 1,
        delay: INTERNAL_INVITE_DELAY,
        duration: INTERNAL_INVITE_DURATION,
        ease: "power3.out",
        onComplete: () => gsap.set(inviteEl, { clearProps: "y,opacity,visibility" }),
      },
    );
  }

  // Desktop: те же слои и тот же scroll-driven wipe, что на home. Границы
  // about — по кромке панели в containerAnimation; works — вертикальный вход
  // футера. Reduced-motion не выключает скраб: это не временная анимация.
  const mm = gsap.matchMedia();
  const ca = () => resolveContainerAnimation(containerAnimation);

  mm.add("(min-width: 768px)", () => {
    const layers = [...inviteEl.querySelectorAll<HTMLElement>(".chat-invite-layer")];
    const tweens: gsap.core.Tween[] = [];
    for (const boundary of INTERNAL_CHAT_INVITE_BOUNDARIES) {
      const layerEl = layers[boundary.layer];
      const incoming = document.querySelector<HTMLElement>(boundary.trigger);
      if (!layerEl || !incoming) continue;
      tweens.push(
        gsap.to(layerEl, {
          clipPath: CLIP_OPEN,
          ease: "none",
          immediateRender: true,
          scrollTrigger: boundary.vertical
            ? { trigger: incoming, start: "top bottom", end: "top 85%", scrub: true }
            : {
                trigger: incoming,
                containerAnimation: ca() ?? undefined,
                start: edge("right", inviteEl),
                end: edge("left", inviteEl),
                scrub: true,
                invalidateOnRefresh: true,
              },
        }),
      );
    }
    return () => {
      for (const tween of tweens) {
        tween.scrollTrigger?.kill();
        tween.kill();
      }
      gsap.set(layers, { clearProps: "clipPath" });
    };
  });

  const mobileMq = window.matchMedia("(max-width: 767px)");
  let frame = 0;
  let attached = false;

  const put = (name: string, value: string): void => {
    if (inviteEl.getAttribute(name) !== value) inviteEl.setAttribute(name, value);
  };

  const clearLift = (): void => {
    if (inviteEl.hasAttribute("data-chat-lifted")) inviteEl.removeAttribute("data-chat-lifted");
    if (inviteEl.style.getPropertyValue("--chat-invite-lift")) {
      inviteEl.style.removeProperty("--chat-invite-lift");
    }
  };

  const syncLift = (section: string | null): void => {
    const top = footerBottom?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY;
    const gap = 0.8 * scaleUnit();
    const lift = shouldLiftInternalChatInvite(section, window.innerHeight, top, gap)
      ? chatInviteLift(window.innerHeight, top, gap)
      : 0;
    if (lift > 0) {
      const value = `${lift}px`;
      if (inviteEl.style.getPropertyValue("--chat-invite-lift") !== value) {
        inviteEl.style.setProperty("--chat-invite-lift", value);
      }
      put("data-chat-lifted", "");
    } else {
      clearLift();
    }
  };

  // Проба mobile — от фиксированной точки у нижней кромки вьюпорта: подъём
  // плашки над футером не должен смещать хит-тест и раскачивать состояние.
  const sync = (): void => {
    const rect = inviteEl.getBoundingClientRect();
    const probe = chatInviteProbePoint(
      window.innerHeight,
      rect.left,
      rect.width,
      2.2 * scaleUnit(),
    );
    const sectionEl = sectionUnderPoint(sections, probe.x, probe.y);
    const section = sectionEl?.getAttribute("data-section") ?? null;
    put("data-chat-theme", String(internalThemeLayerFor(section)));
    put(
      "data-chat-mode",
      internalChatInviteMode(window.scrollY, INTERNAL_SCROLL_THRESHOLD_UNITS * scaleUnit()),
    );
    syncLift(section);
  };

  // Скролл приходит пачками кадров: одна запись атрибутов на кадр, не на событие.
  const schedule = (): void => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      sync();
    });
  };

  const attach = (): void => {
    if (attached) return;
    attached = true;
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Перезагрузка посреди страницы: не ждём первого скролла.
    sync();
  };

  const detach = (): void => {
    if (!attached) return;
    attached = false;
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    put("data-chat-mode", "full");
    inviteEl.removeAttribute("data-chat-theme");
    clearLift();
  };

  const onBreakpoint = (): void => {
    if (mobileMq.matches) attach();
    else detach();
  };

  if (mobileMq.matches) attach();
  mobileMq.addEventListener("change", onBreakpoint);

  return () => {
    mobileMq.removeEventListener("change", onBreakpoint);
    detach();
    mm.revert();
    gsap.killTweensOf(inviteEl);
    gsap.set(inviteEl, { clearProps: "y,opacity,visibility" });
    inviteEl.removeAttribute("data-ready");
    inviteEl.removeAttribute("data-chat-mode");
    inviteEl.removeAttribute("data-chat-theme");
    iconTeardown();
  };
}
