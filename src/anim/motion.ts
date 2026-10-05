/** Предпочтения движения и адаптивные множители — порт kit/motion.js
    эталона. Все анимационные модули гейтятся через prefersReducedMotion:
    reduce — мгновенный показ, ноль твинов (правило Фазы 3). */

export const prefersReducedMotion = (): boolean =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Мобильный множитель времени/дистанций (notes/animations.md §0 эталона):
    все duration и stagger умножаются на него — на узком экране всё идёт
    чуть быстрее. Брейкпоинт совпадает с брейкпоинтом matchMedia-развилок. */
export const mobileScale = (): number => (window.innerWidth < 768 ? 0.86 : 1);
