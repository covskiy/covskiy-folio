// Триггер-приглашение чата home (только десктоп, min-width: 768px).
//
// Триггер `.chat-invite` создаётся chat-widget.ts соседом `.chat`, но не
// участвует в раскладке: position: fixed в <body>, вход — единый GSAP-твин x
// по containerAnimation горизонтальной истории, привязанный к панели
// [data-section="home-works"]. После въезда триггер стоит на месте.
//
// Тема: пять слоёв `.chat-invite-layer` (position: absolute; inset: 0), у
// каждого свой фон/цвет и копия подписи; база (слой 0, home-works) видна,
// остальные обрезаны clip-path inset(0 0 0 100%) и раскрываются справа
// налево на границах входящих панелей. Слои не создаются здесь — только
// анимируются; DOM приходит из chat-widget.
//
// reduced-motion не выключает: scroll-driven, не временная анимация.
// Teardown возвращается функцией; matchMedia revert снимает твины,
// inline-стили и data-ready; если триггера нет — молча выходим.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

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
      inviteEl.removeAttribute("data-ready");
    };
  });

  return () => {
    mm.revert();
    inviteEl.removeAttribute("data-ready");
  };
}
