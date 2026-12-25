/** Страховка входа: показать hero без анимации.

    Нужна там, где штатный вход не дошёл: прелоадер не поднялся (чанк с
    GSAP не пришёл) или watchdog заставки сработал раньше времени. Стартовые
    состояния (прозрачные заголовки, спрятанная шапка) задаёт CSS под
    `@media (scripting: enabled)` — без JS их нет, но и без JS нечего
    «проигрывать»: страница просто видна.

    Снимает только стартовые скрытия hero и шапки: остальные reveal'ы
    принадлежат модулям, которых в аварийном сценарии нет. */

/** Показать элементы, скрытые стартовым состоянием CSS. */
export function showHeroStatic(): void {
  const show = (selector: string): void => {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      el.style.opacity = "1";
    }
  };
  show("[data-intro-header]");
  show("[data-name-line-text]");
  show("[data-loading-tagline]");
  show("[data-hero-meta]");
}
