import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Observer } from "gsap/Observer";
import { prefersReducedMotion } from "./motion";
import { safeRefresh, smoothScrollTo } from "./lenis";

gsap.registerPlugin(ScrollTrigger);

/** Горизонтальная история home (порт kit/horizontal-story.js, упрощённый:
    сцены «More work» у нас нет — трек едет линейно; мобайл остаётся
    вертикальным потоком, отдельный пин ему не нужен).

    Десктоп: один ScrollTrigger-пин на [data-horizontal-pin] + один
    анимируемый трек — никаких fixed-секций. x: 0 → −(scrollWidth −
    viewport), scrub, ease none; параметры пина эталона: anticipatePin 1,
    invalidateOnRefresh, fastScrollEnd.

    Тач-горизонталь (наш функционал, эталон гоняет пин только
    вертикальными свайпами): свайп влево-вправо ведёт нативный скролл
    1:1 — палец тянет трек в пине; вертикальный свайп не трогаем,
    браузер скроллит сам (Observer без preventDefault). Инерции нет —
    драг 1:1 (решение 2026-10-05); скролл-лок при открытом меню гасит
    эффект сам (overflow hidden не даёт scrollBy).

    Значения x и end — функциональные, триггер создаётся ОДИН раз: на
    resize, fonts.ready и load достаточно ScrollTrigger.refresh() —
    invalidateOnRefresh пересчитает дистанцию и спейсер. Пересоздавать
    пин (kill + create) нельзя: повторный create надувает pin-spacer
    (грабля Фазы 3 — спейсер 2×дистанции, скролл разваливался).

    Возвращает containerAnimation — на него вешаются reveal'ы панелей
    («left 80%»); reveal-модули разрешают его лениво через геттер.

    reduced-motion: пин остаётся, но линейный — прокрутку ведёт сам
    пользователь (у эталона так же: scrub не считается движением). */

export type HorizontalStory = {
  readonly containerAnimation: gsap.core.Timeline | null;
  destroy: () => void;
};

/** Программный приезд на панель истории. Цель живёт в transformed-
    контейнере пина — rect'ом её не прицелить, позиция считается по
    кадрам: панель — 100% пина, кадр i стоит при скролле start пина +
    i · ширина кадра (для футера home — start + (N−1)·ширина кадра).

    Прогон, не set: срабатывание по пути CA-reveal'ов панелей — нативный
    hash-скролл и прыжок set'ом оставили бы панели слева от цели в
    старт-состояниях (их линии старта контейнер «перепрыгнул», once-
    триггеры onEnter не стреляют задним числом).

    Позиция цели в треке — panel.offsetLeft: панели не обязаны быть по
    100% пина (слайд услуг home — два кадра шириной с экран), кадр i при
    скролле start пина + позиция его левого края в треке.

    Пина нет — мобайл (панели стекой вертикально, transformed нет):
    цель скроллится как обычный элемент. Цель вне истории —
    false: фоллбек решает вызывающий. */
export function scrollToStoryPanel(story: HTMLElement, target: HTMLElement): boolean {
  const track = target.closest<HTMLElement>("[data-horizontal-track]");
  if (!track || !story.contains(track)) return false;
  const panel = target.closest<HTMLElement>("[data-horizontal-panel]");
  const pin = story.querySelector<HTMLElement>("[data-horizontal-pin]");
  const pinSt = pin ? ScrollTrigger.getAll().find((st) => st.pin === pin) : null;
  if (panel && pin && pinSt) {
    // offsetLeft не зависит от x-смещения трека (transform не меняет
    // раскладку): до цели — сумма реальных ширин предыдущих кадров
    smoothScrollTo(pinSt.start + panel.offsetLeft - track.offsetLeft);
    return true;
  }
  // без пина панель — обычная секция вертикального потока
  smoothScrollTo(panel ?? target);
  return true;
}

/** Убирает pin-spacer, если после kill он остался висеть. */
function unpin(el: Element | null) {
  const spacer = el?.parentElement;
  if (!el || !spacer || !spacer.classList.contains("pin-spacer")) return;
  spacer.parentElement?.insertBefore(el, spacer);
  spacer.remove();
  gsap.set(el, {
    clearProps:
      "position,top,left,right,bottom,width,height,maxWidth,maxHeight,margin,padding,boxSizing,transform",
  });
}

export function initHorizontalStory(story: HTMLElement): HorizontalStory {
  const pin = story.querySelector<HTMLElement>("[data-horizontal-pin]");
  const track = story.querySelector<HTMLElement>("[data-horizontal-track]");
  if (!pin || !track) return { containerAnimation: null, destroy: () => {} };

  const mm = gsap.matchMedia();
  let containerAnimation: gsap.core.Timeline | null = null;
  // приглашение сыграло (первый флип был) — переживает пересборку ветки
  // matchMedia на ресайзе: петля больше не возобновляется
  let arrowInvitationDone = false;

  mm.add("(min-width: 768px)", () => {
    // дистанция трека: суммарная ширина кадров минус вьюпорт; на каждом
    // refresh пересчитывается (invalidateOnRefresh + функциональные значения)
    const distance = () => Math.max(0, track.scrollWidth - pin.clientWidth);

    const timeline = gsap.timeline({ defaults: { ease: "none" } });
    timeline.fromTo(track, { x: 0 }, { x: () => -distance() }, 0);
    containerAnimation = timeline;

    const st = ScrollTrigger.create({
      trigger: pin,
      animation: timeline,
      start: "top top",
      end: () => `+=${distance()}`,
      pin: true,
      scrub: true,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      fastScrollEnd: true,
    });

    // Приглашение к скроллу «Листай страницу» (home): стрелка — петля-маска
    // (два глифа плывут вниз по окну, пока пользователь не скроллит), на
    // старте горизонтального скролла петля гасится и стрелка разворачивается
    // из ↓ в → (rotation -90: по часовой было бы влево). Возврат на самый
    // верх возвращает ↓, петлю не возобновляет. Угловые состояния два —
    // угол не привязан к позиции. Хуки опциональны (на about стрелки нет).
    // Пин стартует на scroll 0, поэтому триггер без trigger: абсолютные
    // координаты скролла, порог 2px — дрожание на нуле не дёргает флип.
    const arrow = story.querySelector<HTMLElement>("[data-horizontal-arrow]");
    const arrowTrack = story.querySelector<HTMLElement>("[data-horizontal-arrow-track]");
    let arrowSt: ScrollTrigger | null = null;
    let arrowLoop: gsap.core.Tween | null = null;
    if (arrow && arrowTrack) {
      const flip = (rotation: number) => {
        if (prefersReducedMotion()) gsap.set(arrow, { rotation });
        else
          gsap.to(arrow, {
            rotation,
            duration: 0.5,
            ease: "power3.out",
            overwrite: "auto",
          });
      };
      arrowSt = ScrollTrigger.create({
        start: 2,
        end: "max",
        onToggle: (self) => {
          if (self.isActive) arrowInvitationDone = true;
          if (self.isActive && arrowLoop) {
            // overwrite петлю не съест (не совпадает анимируемое свойство) —
            // гасим явно и ставим глиф на место
            arrowLoop.kill();
            arrowLoop = null;
            gsap.set(arrowTrack, { yPercent: 0 });
          }
          flip(self.isActive ? -90 : 0);
        },
      });
      // страница могла открыться уже проскролленной (реставрация скролла):
      // стартовое состояние — сразу, без анимации
      gsap.set(arrow, { rotation: arrowSt.isActive ? -90 : 0 });
      // петля-приглашение: только на ещё не тронутой странице
      if (!prefersReducedMotion() && !arrowSt.isActive && !arrowInvitationDone) {
        arrowLoop = gsap.fromTo(
          arrowTrack,
          { yPercent: -50 },
          { yPercent: 0, duration: 1.1, ease: "power2.inOut", repeat: -1, repeatDelay: 0.5 },
        );
      }
    }

    // свайп влево-вправо = скролл вверх-вниз: тянем нативную позицию 1:1
    // (палец ведёт трек в пине), вертикальный свайп не трогаем
    const observer = Observer.create({
      type: "touch",
      dragMinimum: 8,
      onMove: (self) => {
        if (Math.abs(self.deltaX) > Math.abs(self.deltaY)) window.scrollBy(0, -self.deltaX);
      },
    });

    let t = 0;
    const onResize = () => {
      window.clearTimeout(t);
      t = window.setTimeout(safeRefresh, 150);
    };
    window.addEventListener("resize", onResize);
    document.fonts.ready.then(safeRefresh);
    window.addEventListener("load", safeRefresh);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("load", safeRefresh);
      observer.kill();
      st.kill(true, true);
      // твины флипа и петли переживают revert контекста не все (флип создан
      // в onToggle — вне контекста matchMedia): сбрасываем сами, иначе на
      // мобайле (вертикальная история, стрелка должна смотреть вниз)
      // остаются повёрнутая стрелка и съехавший трек
      if (arrow && arrowTrack) {
        arrowLoop?.kill();
        arrowLoop = null;
        gsap.killTweensOf(arrow);
        gsap.killTweensOf(arrowTrack);
        gsap.set(arrow, { clearProps: "transform" });
        gsap.set(arrowTrack, { clearProps: "transform" });
      }
      arrowSt?.kill();
      containerAnimation = null;
    };
  });

  safeRefresh();

  return {
    get containerAnimation() {
      return containerAnimation;
    },
    destroy: () => {
      mm.revert();
      unpin(pin);
      safeRefresh();
    },
  };
}
