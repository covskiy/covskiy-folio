export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Мобильный множитель времени/дистанций (см. notes/animations.md §0) */
export const mobileScale = () => (window.innerWidth < 768 ? 0.86 : 1);
