// Точка входа home: только стили, заставка и замок скролла — без GSAP.
//
// Вступительная заставка должна стартовать раньше, чем придёт бандл с
// библиотеками: пока сцена идёт, сайт догружается. Поэтому всё, что
// требует GSAP (шапка, меню, горизонтальная история, прелоадер), живёт
// в home-boot.ts и грузится динамическим импортом.
//
// Отдельный script-тег в index.html не нужен и не помог бы: Vite сливает
// все <script type="module"> одного HTML в один чанк — сцена стартовала бы
// после GSAP, то есть ровно тогда, когда она не нужна.
import "./styles";
import "../css/pages/home.css";
import "../css/pages/splash.css";
import { startSplash } from "../anim/splash";
import { setScrollLocked } from "../anim/scroll-lock";
import { showHeroStatic } from "../anim/hero-fallback";

// Замок с первой строки: страница под заставкой не ездит. Lenis создаётся
// позже (в home-boot) и тоже стартует заблокированным на home.
setScrollLocked(true);

const stopSplash = startSplash();

void import("./home-boot").catch(() => {
  // Чанк с GSAP не пришёл — показываем hero и открываем страницу, иначе
  // висят и стартовые скрытия, и замок скролла.
  showHeroStatic();
  setScrollLocked(false);
});

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    stopSplash();
  },
  { once: true },
);
