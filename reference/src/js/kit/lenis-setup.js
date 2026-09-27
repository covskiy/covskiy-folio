import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/** Единая точка создания Lenis + связка со ScrollTrigger. */
export function createLenis({ startScrollLocked = false } = {}) {
  const lenis = new Lenis({ autoRaf: true });
  lenis.on("scroll", ScrollTrigger.update);

  const setScrollLocked = (locked) => (locked ? lenis.stop() : lenis.start());
  setScrollLocked(startScrollLocked);

  return { lenis, setScrollLocked, destroy: () => lenis.destroy() };
}

/** rAF-троттлинг ScrollTrigger.refresh (аналог safeRefresh оригинала) */
let pending = 0;
export function safeRefresh() {
  if (pending) return;
  pending = requestAnimationFrame(() => {
    pending = 0;
    ScrollTrigger.refresh();
  });
}
