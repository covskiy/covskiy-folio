import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/** Единая точка создания Lenis (порт kit/lenis-setup.js). autoRaf —
    Lenis сам тикает rAF; каждый кадр скролла обновляет ScrollTrigger,
    иначе пины отстают от реальной позиции. */
export function createLenis({ startScrollLocked = false } = {}) {
  const lenis = new Lenis({ autoRaf: true });
  lenis.on("scroll", ScrollTrigger.update);

  const setScrollLocked = (locked: boolean) => (locked ? lenis.stop() : lenis.start());
  setScrollLocked(startScrollLocked);

  return { lenis, setScrollLocked, destroy: () => lenis.destroy() };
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
