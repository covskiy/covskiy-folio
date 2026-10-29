import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";

gsap.registerPlugin(ScrollTrigger);

/** Единая точка создания Lenis (порт kit/lenis-setup.js). autoRaf —
    Lenis сам тикает rAF; каждый кадр скролла обновляет ScrollTrigger,
    иначе пины отстают от реальной позиции. */
export function createLenis({ startScrollLocked = false } = {}) {
  const lenis = new Lenis({ autoRaf: true });
  lenis.on("scroll", ScrollTrigger.update);
  setLenisInstance(lenis);

  const setScrollLocked = (locked: boolean) => (locked ? lenis.stop() : lenis.start());
  setScrollLocked(startScrollLocked);

  return {
    lenis,
    setScrollLocked,
    destroy: () => {
      setLenisInstance(null);
      lenis.destroy();
    },
  };
}

/** Реестр единственного инстанса: Lenis в проекте один (common.ts), модули
    зовут smoothScrollTo не зная, где он создан. destroy обнуляет —
    иначе smoothScrollTo надёж бы твинил мёртвый инстанс. */
let instance: Lenis | null = null;

export function setLenisInstance(lenis: Lenis | null): void {
  instance = lenis;
}

export type ScrollTarget = number | HTMLElement;

/** Плавный приезд к цели: число — абсолютная позиция скролла (в пине её
    считает владелец пина — transformed-элементы rect'ом не ловятся),
    элемент — обычная вертикальная цель потока. Без инстанса — нативный
    window.scrollTo; reduced-motion — то же, мгновенно. */
export function smoothScrollTo(target: ScrollTarget): void {
  const native = () => {
    if (typeof target === "number") {
      window.scrollTo(0, target);
      return;
    }
    window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY);
  };
  if (prefersReducedMotion() || !instance) {
    native();
    return;
  }
  // Программный скролл часто следует сразу за сменой layout (прибытие по
  // хешу на home: пин только что вставил спейсер, документ вырос), а limit
  // Lenis перемеряется ResizeObserver'ом с дебаунсом 250 мс — scrollTo
  // клампит цель к устаревшему limit и молча съедает скролл (цель совпала
  // с текущей позицией → ранний выход до старта анимации).
  instance.resize();
  instance.scrollTo(target, { duration: 1.6 });
}

/** rAF-троттлинг ScrollTrigger.refresh (аналог safeRefresh оригинала):
    модули зовут его часто (fonts.ready, resize, пересборки), а дорогой
    refresh должен случиться один раз за кадр. */
let pending = 0;
export function safeRefresh(): void {
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    ScrollTrigger.refresh();
  });
}
