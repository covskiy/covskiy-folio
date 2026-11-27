import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";

gsap.registerPlugin(ScrollTrigger);

/** Фон карточек услуг (глава 03 home) — порт kit/home-services.js
    эталона. Параметры эталона (notes/animations.md §10) сняты один в
    один: clip-path wipe по ховеру (десктоп), появление по скроллу
    (мобил), картинка парит yPercent, 0.8s power3.out.

    Десктоп: карточка раскрывает фон по наведению — clip-path
    inset(100% 0 0 0) → inset(0) (раскрытие снизу вверх), картинка
    едет вверх yPercent 6 → −3; на уход клип закрывается сверху
    (inset(0 0 100% 0)), картинка уходит дальше (yPercent −9) и
    состояние сбрасывается. Слушатели — pointerenter/leave и
    focusin/focusout (доступность), уход отслеживается по relatedTarget:
    переход на дочерний узел не закрывает фон.

    Мобилка: ховера нет — фон появляется по скроллу: клип открыт сразу,
    autoAlpha 0 → 1 и картинка «усаживается» зумом scale 1.2 → 1.0
    (ScrollTrigger start "bottom bottom", end "top top", toggleActions
    "play reverse play reverse"). Зум в стартовое состояние, а не из
    него: в покое, когда карточка в кадре, масштаб ровно 1 — кропа от
    зума нет вовсе; перехлёст по краям (центр-origin, ~8% на сторону)
    живёт только в переходе, под полупрозрачностью fade-in. Прямой
    зум 1 → 1.2 давил бы края в стационаре, якорь right top снимал
    это ценой дрейфа всего кадра от угла — оба хуже усадки.

    Медиа-слой один на карточку ([data-service-bg-media]) — хук транс-
    форм обеих веток matchMedia: в нём picture с двумя source по брейк-
    поинту (браузер грузит только выбранный), у заглушек 03–05 — пара
    svg с вариантным data-service-bg-media на элементах (display
    переключает CSS). Трансформы живут на слое; desktop img — height-fit
    с правым прижимом и маской, mobile — cover.

    reduced-motion: десктоп — ховер открывает фон мгновенно (без
    твинов), мобилка — фон виден сразу. */

const CLIP_HIDDEN = "inset(100% 0% 0% 0%)";
const CLIP_OPEN = "inset(0% 0% 0% 0%)";
const CLIP_CLOSED = "inset(0% 0% 100% 0%)";
const DUR = 0.8;
const EASE = "power3.out";

export type ServiceBgOptions = {
  /** таймлайн горизонтальной истории (пин): нужен триггеру «панель
      ушла из вьюпорта» — на мобиле триггер вертикальный */
  containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
};

export function initServiceBg(
  section: HTMLElement,
  { containerAnimation }: ServiceBgOptions = {},
): () => void {
  const items = [...section.querySelectorAll<HTMLElement>("[data-service-item]")];
  if (items.length === 0) return () => {};

  const mm = gsap.matchMedia();

  mm.add("(min-width: 768px)", () => {
    const offs: Array<() => void> = [];
    const closers: Array<() => void> = [];

    for (const item of items) {
      const reveal = item.querySelector<HTMLElement>("[data-service-bg-reveal]");
      const media = item.querySelector<HTMLElement>("[data-service-bg-media]");
      if (!reveal || !media) continue;

      gsap.set(reveal, { clipPath: CLIP_HIDDEN, force3D: true });
      gsap.set(media, { yPercent: 6, force3D: true });

      const reset = () => {
        gsap.set(reveal, { clipPath: CLIP_HIDDEN });
        gsap.set(media, { yPercent: 6 });
      };
      const open = () => {
        gsap.killTweensOf([reveal, media]);
        if (prefersReducedMotion()) {
          gsap.set(reveal, { clipPath: CLIP_OPEN });
          gsap.set(media, { yPercent: -3 });
          return;
        }
        gsap
          .timeline()
          .to(reveal, { clipPath: CLIP_OPEN, duration: DUR, ease: EASE }, 0)
          .to(media, { yPercent: -3, duration: DUR, ease: EASE }, 0);
      };
      const close = () => {
        gsap.killTweensOf([reveal, media]);
        if (prefersReducedMotion()) {
          reset();
          return;
        }
        gsap
          .timeline({ onComplete: reset })
          .to(reveal, { clipPath: CLIP_CLOSED, duration: DUR, ease: EASE }, 0)
          .to(media, { yPercent: -9, duration: DUR, ease: EASE }, 0);
      };
      // Уход на дочерний узел (relatedTarget внутри карточки) — не уход
      const onLeave = (e: Event) => {
        const to = (e as PointerEvent).relatedTarget;
        if (to instanceof Node && item.contains(to)) return;
        close();
      };

      item.addEventListener("pointerenter", open);
      item.addEventListener("pointerleave", onLeave);
      item.addEventListener("focusin", open);
      item.addEventListener("focusout", onLeave);
      closers.push(close);
      offs.push(() => {
        item.removeEventListener("pointerenter", open);
        item.removeEventListener("pointerleave", onLeave);
        item.removeEventListener("focusin", open);
        item.removeEventListener("focusout", onLeave);
        gsap.killTweensOf([reveal, media]);
        reset();
      });
    }

    // Панель ушла из вьюпорта (в пине — по containerAnimation): открытый
    // фон закрываем, чтобы не «завис» на уехавшей карточке.
    const ca = typeof containerAnimation === "function" ? containerAnimation() : containerAnimation;
    const closeAll = () => {
      for (const close of closers) close();
    };
    const st = ScrollTrigger.create({
      trigger: section,
      containerAnimation: ca ?? undefined,
      start: ca ? "left 100%" : "top bottom",
      end: ca ? "right 0%" : "bottom top",
      onLeave: closeAll,
      onLeaveBack: closeAll,
    });

    return () => {
      st.kill();
      for (const fn of offs) fn();
    };
  });

  mm.add("(max-width: 767px)", () => {
    const triggers: ScrollTrigger[] = [];
    const tweens: gsap.core.Timeline[] = [];

    for (const item of items) {
      const reveal = item.querySelector<HTMLElement>("[data-service-bg-reveal]");
      const media = item.querySelector<HTMLElement>("[data-service-bg-media]");
      if (!reveal || !media) continue;

      gsap.set(reveal, { clipPath: CLIP_OPEN, autoAlpha: 0, force3D: true });
      // Старт превышает покой (см. докстрок): усадка 1.2 → 1.0, в кадре
      // масштаб ровно 1. Origin center — симметрично, без дрейфа.
      gsap.set(media, { scale: 1.2, transformOrigin: "center center", force3D: true });

      if (prefersReducedMotion()) {
        gsap.set(reveal, { autoAlpha: 1 });
        continue;
      }

      const tl = gsap
        .timeline({ paused: true })
        .to(reveal, { autoAlpha: 1, duration: DUR, ease: EASE }, 0)
        .to(media, { scale: 1, duration: DUR, ease: EASE }, 0);
      tweens.push(tl);
      triggers.push(
        ScrollTrigger.create({
          trigger: item,
          start: "bottom bottom",
          end: "top top",
          toggleActions: "play reverse play reverse",
          animation: tl,
        }),
      );
    }

    return () => {
      for (const t of triggers) t.kill();
      for (const t of tweens) t.kill();
      gsap.set(
        items
          .flatMap((i) => [
            i.querySelector<HTMLElement>("[data-service-bg-reveal]"),
            i.querySelector<HTMLElement>("[data-service-bg-media]"),
          ])
          .filter((el): el is HTMLElement => el !== null),
        { clearProps: "all" },
      );
    };
  });

  return () => mm.revert();
}
