import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { safeRefresh } from "./lenis";

gsap.registerPlugin(ScrollTrigger);

/** Горизонтальная история home (порт kit/horizontal-story.js, упрощённый:
    сцены «More work» у нас нет — трек едет линейно; мобайл остаётся
    вертикальным потоком, отдельный пин ему не нужен).

    Десктоп: один ScrollTrigger-пин на [data-horizontal-pin] + один
    анимируемый трек — никаких fixed-секций. x: 0 → −(scrollWidth −
    viewport), scrub, ease none; параметры пина эталона: anticipatePin 1,
    invalidateOnRefresh, fastScrollEnd. Пересборка после fonts.ready
    (сплиты строк шрифтом сдвигает) и по resize с debounce 150ms.

    Возвращает containerAnimation — на него вешаются reveal'ы панелей
    («left 80%»); reveal-модули разрешают его лениво через геттер.

    reduced-motion: пин остаётся, но линейный — прокрутку ведёт сам
    пользователь (у эталона так же: scrub не считается движением). */

export type HorizontalStory = {
  readonly containerAnimation: gsap.core.Timeline | null;
  destroy: () => void;
};

/** Убирает pin-spacer, если ScrollTrigger оставил его после kill. */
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

  mm.add("(min-width: 768px)", () => {
    const timeline = gsap.timeline({ defaults: { ease: "none" } });
    containerAnimation = timeline;

    let st: ScrollTrigger | null = null;
    const build = () => {
      st?.kill(true);
      timeline.clear();
      unpin(pin);
      gsap.set(track, { clearProps: "transform" });
      const distance = Math.max(0, track.scrollWidth - pin.clientWidth);
      if (distance === 0) return;
      timeline.fromTo(track, { x: 0 }, { x: -distance }, 0);
      st = ScrollTrigger.create({
        trigger: pin,
        animation: timeline,
        start: "top top",
        end: `+=${distance}`,
        pin: true,
        scrub: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        fastScrollEnd: true,
      });
    };

    build();
    document.fonts.ready.then(() => {
      build();
      safeRefresh();
    });
    // страховка: пересборка после полной загрузки — в dev модули и CSS
    // доезжают позже макета, и пин, построенный на недогруженных
    // метриках, сам не выздоровеет (прогон Фазы 3)
    const onLoaded = () => {
      build();
      safeRefresh();
    };
    window.addEventListener("load", onLoaded);
    let t = 0;
    const onResize = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        build();
        safeRefresh();
      }, 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("load", onLoaded);
      st?.kill(true);
      timeline.clear();
      unpin(pin);
      gsap.set(track, { clearProps: "transform" });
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
      safeRefresh();
    },
  };
}
