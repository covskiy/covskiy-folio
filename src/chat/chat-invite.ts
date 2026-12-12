// Триггер-приглашение чата home (только десктоп, min-width: 768px).
//
// Триггер `.chat-invite` создаётся chat-window.ts соседом окна чата, но не
// участвует в раскладке: position: fixed в <body>, вход — единый GSAP-твин x
// по containerAnimation горизонтальной истории, привязанный к панели
// [data-section="home-works"]. После въезда триггер стоит на месте.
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
import { prefersReducedMotion } from "../anim/motion";
import { CHAT_INVITE_ICON_CHAT, CHAT_INVITE_ICON_HEAD } from "./chat-invite-icon";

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

/** Анимируемые границы темы: входящая секция + номер раскрываемого слоя.
    Граница services-head → services-row внутри home-services цветов не
    меняет и здесь отсутствует. */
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

  return () => {
    mm.revert();
    inviteEl.removeAttribute("data-ready");
  };
}
