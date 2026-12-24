import "./styles";
import "./common";
import "../css/pages/404.css";
import { initNotFound } from "../anim/not-found";

// 404: один непрокручиваемый кадр. Общий boot (common.ts) поднимает
// шапку, меню, темы и переходы; локальный модуль ведёт только SVG-таймлайн.
// Без JS и при reduced-motion SVG остаётся в конечном состоянии (CSS-дефолт).
const cleanups: Array<() => void> = [];

const figure = document.querySelector<SVGSVGElement>("[data-not-found-figure]");
if (figure) cleanups.push(initNotFound(figure));

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
