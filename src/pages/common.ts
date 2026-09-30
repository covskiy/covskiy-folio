import "../css/layers.css";
import "../css/reset.css";
import "../css/constants.css";
import "../css/tokens.css";
import "../css/base.css";
import "../css/components/header.css";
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
