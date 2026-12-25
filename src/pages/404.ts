import "./styles";
import "./common";
import "../css/pages/404.css";
import { initNotFound } from "../anim/not-found";
import { initSparkCanvas } from "../anim/sparks/canvas";

// 404: один непрокручиваемый кадр. Общий boot (common.ts) поднимает
// шапку, меню, темы и переходы; локальный модуль ведёт SVG-таймлайн,
// а по его завершении запускается один выброс искр внутри цифр.
// Без JS и при reduced-motion SVG остаётся в конечном состоянии (CSS-дефолт).
const cleanups: Array<() => void> = [];

const visual = document.querySelector<HTMLElement>(".not-found-visual");
const figure = document.querySelector<SVGSVGElement>("[data-not-found-figure]");
if (visual && figure) {
  const sparks = initSparkCanvas(visual, figure);
  cleanups.push(sparks.destroy);
  cleanups.push(initNotFound(figure, sparks.start));
}

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
