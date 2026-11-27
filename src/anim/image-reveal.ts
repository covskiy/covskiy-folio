import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";
import { pastHorizontalStart } from "./container-start";

gsap.registerPlugin(ScrollTrigger);

/** Image reveal: шторка clip-path на overlay + сдвиг картинки
    (порт kit/image-reveal.js). Параметры из notes/animations.md §2:
    0.7s power2.out, сдвиг картинки с задержкой 0.2, xPercent -10.
    Структура: [data-reveal-image-shell] → [data-reveal-image-overlay]
    (шторка-полутон) + [data-reveal-image] (обёртка картинки).

    Отличия от эталона (осознанные):
    - старт-состояния в anim.css под scripting-media, gsap.set перекрывает
      их инлайном — эталон toggled Tailwind-класс opacity-0, классы не нужны;
    - sweepOut (глава IV home): у эталона шторка в конце исчезает и картинка
      появляется в один кадр — на кремовых скетчах с фоном в цвет панели это
      читается как обруб. Здесь шторка доигрывает второй фазой: уезжает
      вправо, открывая картинку ровно за своим левым краем (один движущийся
      фронт), и финал совпадает с естественным концом твинов — сброс
      resetPair ничего не меняет визуально. */

const defaults = {
  duration: 0.7,
  imageDelay: 0.2,
  xPercent: -10,
  ease: "power2.out",
  sweepOut: false,
};

type ImageRevealOptions = Partial<typeof defaults>;

const setClip = (el: HTMLElement, rightPercent: number, leftPercent = 0) => {
  el.style.clipPath = `inset(0 ${rightPercent}% 0 ${leftPercent}%)`;
};

function resetPair(overlay: HTMLElement, wrapper: HTMLElement) {
  gsap.set(overlay, { opacity: 0, visibility: "hidden" });
  setClip(overlay, 100);
  gsap.set(wrapper, { opacity: 1, xPercent: 0, clearProps: "clipPath,transform" });
  wrapper.style.removeProperty("clip-path");
}

function primePair(overlay: HTMLElement, wrapper: HTMLElement, opts: ImageRevealOptions) {
  const o = { ...defaults, ...opts };
  gsap.set(overlay, { opacity: 1, visibility: "visible" });
  setClip(overlay, 100);
  setClip(wrapper, 100);
  gsap.set(wrapper, { xPercent: o.xPercent, force3D: true });
}

function playPair(overlay: HTMLElement, wrapper: HTMLElement, opts: ImageRevealOptions) {
  const o = { ...defaults, ...opts };
  const tl = gsap.timeline({ onComplete: () => resetPair(overlay, wrapper) });
  const state = { right: 100, left: 0 };
  setClip(overlay, 100);
  gsap.set(overlay, { xPercent: 0, force3D: true });
  // Фаза 1 (эталон): шторка заезжает слева направо, закрывая слот;
  // картинка всё это время под клипом 100%.
  tl.to(
    state,
    {
      right: 0,
      duration: o.duration,
      ease: o.ease,
      onUpdate: () => setClip(overlay, state.right, state.left),
    },
    0,
  );
  tl.to(overlay, { xPercent: -0.001, duration: o.duration, ease: o.ease, force3D: true }, 0);
  if (o.sweepOut) {
    // Фаза 2 (sweepOut): шторка уезжает вправо, картинка открывается ровно
    // за её левым краем — фронты совпадают, кромка картинки всегда прикрыта.
    tl.to(
      state,
      {
        left: 100,
        duration: o.duration,
        ease: o.ease,
        onUpdate: () => {
          setClip(overlay, state.right, state.left);
          setClip(wrapper, 100 - state.left);
        },
      },
      o.duration,
    );
    tl.to(
      wrapper,
      { xPercent: 0, duration: o.duration, ease: o.ease, force3D: true },
      o.duration + o.imageDelay,
    );
  } else {
    tl.to(
      wrapper,
      { xPercent: 0, duration: o.duration, ease: o.ease, force3D: true },
      o.imageDelay,
    );
  }
  return tl;
}

/** Разовый вызов пары overlay+wrapper (вне скролла). */
export function playImageReveal(
  overlay: HTMLElement,
  wrapper: HTMLElement,
  opts: ImageRevealOptions = {},
): gsap.core.Timeline {
  if (prefersReducedMotion()) {
    resetPair(overlay, wrapper);
    return gsap.timeline();
  }
  primePair(overlay, wrapper, opts);
  gsap.set(wrapper, { opacity: 1 });
  return playPair(overlay, wrapper, opts);
}

/** Скролл-инициализация всех [data-reveal-image-shell] в контейнере.
    Геометрия — как у reveal'ов строк: в пине containerAnimation
    («left 80%»), без него и на мобайле — вертикальный старт. */
export function initScrollImageReveals(
  container: HTMLElement,
  opts: ImageRevealOptions & {
    containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
    horizontalStart?: string;
    start?: string;
  } = {},
): () => void {
  const pairs: Array<{ overlay: HTMLElement; wrapper: HTMLElement }> = [];
  for (const shell of container.querySelectorAll<HTMLElement>("[data-reveal-image-shell]")) {
    const overlay = shell.querySelector<HTMLElement>("[data-reveal-image-overlay]");
    const wrapper = shell.querySelector<HTMLElement>("[data-reveal-image]");
    if (overlay && wrapper) pairs.push({ overlay, wrapper });
  }
  if (pairs.length === 0) return () => {};

  if (prefersReducedMotion()) {
    for (const p of pairs) resetPair(p.overlay, p.wrapper);
    return () => {};
  }

  const tweens: gsap.core.Timeline[] = [];
  const triggers: ScrollTrigger[] = [];
  const arm = (
    pair: { overlay: HTMLElement; wrapper: HTMLElement },
    start: string,
    ca?: gsap.core.Animation,
  ) => {
    primePair(pair.overlay, pair.wrapper, opts);
    gsap.set(pair.wrapper, { opacity: 1 });
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      tweens.push(playPair(pair.overlay, pair.wrapper, opts));
    };
    triggers.push(
      ScrollTrigger.create({
        containerAnimation: ca,
        trigger: pair.wrapper,
        start,
        once: true,
        onEnter: fire,
      }),
    );
    // первый кадр истории: элемент уже на линии старта, CA-триггер сам
    // не выстрелит (контейнер ещё не двигался) — раскрываем сразу
    if (ca && pastHorizontalStart(pair.wrapper, start)) fire();
  };

  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    const rawCA = opts.containerAnimation;
    const ca = typeof rawCA === "function" ? rawCA() : rawCA;
    for (const p of pairs) {
      const start = ca ? (opts.horizontalStart ?? "left 80%") : (opts.start ?? "top 80%");
      arm(p, start, ca ?? undefined);
    }
    return () => triggers.forEach((t) => t.kill(true));
  });
  mm.add("(max-width: 767px)", () => {
    for (const p of pairs) arm(p, opts.start ?? "top 80%");
    return () => triggers.forEach((t) => t.kill(true));
  });

  return () => {
    mm.revert();
    for (const t of tweens) t.kill();
  };
}
