/** Предпочтения движения и адаптивные множители — порт kit/motion.js
    эталона. Все анимационные модули гейтятся через prefersReducedMotion:
    reduce — мгновенный показ, ноль твинов (правило Фазы 3). */

export const prefersReducedMotion = (): boolean =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Мобильный множитель времени/дистанций (notes/animations.md §0 эталона):
    все duration и stagger умножаются на него — на узком экране всё идёт
    чуть быстрее. Брейкпоинт совпадает с брейкпоинтом matchMedia-развилок. */
export const mobileScale = (): number => (window.innerWidth < 768 ? 0.86 : 1);

/* ── Единица макета — зеркало --scale (constants.css) ────────────────

   Делители обязаны совпадать с CSS; согласованность связывает
   motion.test.ts (парсит constants.css). Экспорт констант — только
   ради теста. */
export const SCALE_DESKTOP = 144;
export const SCALE_MOBILE = 39;
/** Гарантированный вертикальный бюджет кадра, юнитов: измеренный
    минимум самого тесного кадра home (глава III, PWA-телефон) 73.8
    плюс запас на суб-пиксель. Экраны шире 144/75 = 1.92:1 — под капом. */
export const FRAME_MIN_UNITS = 75;

/** Единица макета в px. Мобильная ветка — чистая ширина: бюджет
    портрета стабилен (~84–90 юнитов), а dvh в единице заставил бы весь
    макет дышать при показе/скрытии адресной строки. Десктоп — min по
    капу; innerHeight читается только здесь, поэтому мобильная динамика
    dvh в единицу не попадает. */
export const scaleUnit = (): number => {
  const vw = window.innerWidth;
  if (vw < 768) return vw / SCALE_MOBILE;
  return Math.min(vw / SCALE_DESKTOP, window.innerHeight / FRAME_MIN_UNITS);
};
