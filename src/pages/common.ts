// Шрифтовая пара Фазы 1 (выбор 2026-10-04 на dev/palette.html, см.
// PROGRESS.md): акцидентная Russo One + текстовая Onest. Обе OFL,
// self-host через npm; index.css несёт все сабсеты с unicode-range —
// кириллица подгружается сама, лишние сабсеты браузер не качает.
// Вес display фиксирует --font-weight-display (faux bold запрещён).
import "@fontsource/russo-one";
import "@fontsource-variable/onest";

import "../css/layers.css";
import "../css/reset.css";
import "../css/constants.css";
import "../css/tokens.css";
import "../css/base.css";
import "../css/components/header.css";
import "../css/components/panel.css";
import "../css/components/footer.css";

// Debug-подсветка границ. Vite заменяет import.meta.env.DEV константой на
// этапе сборки: в prod ветка мертва и импорт выпадает из бандла целиком.
if (import.meta.env.DEV) {
  import("../css/debug.css");
}

const path = location.pathname;
const isActive = (href: string | null): boolean => {
  if (!href) return false;
  const target = new URL(href, location.href).pathname;
  return target === path || (target === "/" && path === "/index.html");
};

for (const link of document.querySelectorAll<HTMLAnchorElement>("header nav a")) {
  if (isActive(link.getAttribute("href"))) link.setAttribute("aria-current", "page");
}

const year = document.querySelector<HTMLElement>("[data-year]");
if (year) year.textContent = String(new Date().getFullYear());
