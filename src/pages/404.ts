import "./styles";
import "./common";
import "../css/pages/404.css";
import { initNotFound } from "../anim/not-found";
import { initSparkCanvas } from "../anim/sparks/canvas";

// 404: один непрокручиваемый кадр. Общий boot (common.ts) поднимает
// шапку, меню, темы и переходы; локальный модуль ведёт SVG-таймлайн,
// а по его завершении запускает выброс искр внутри цифр, далее —
// повтор каждые 5 с и по клику по контейнеру.
// Без JS и при reduced-motion SVG остаётся в конечном состоянии (CSS-дефолт).
const SPARKS_INTERVAL_MS = 5000;
const cleanups: Array<() => void> = [];

const visual = document.querySelector<HTMLElement>(".not-found-visual");
const figure = document.querySelector<SVGSVGElement>("[data-not-found-figure]");
if (visual && figure) {
  const sparks = initSparkCanvas(visual, figure);
  cleanups.push(sparks.destroy);

  let intervalId: number | undefined;
  const launchAuto = (): void => {
    sparks.start("auto");
  };
  const launchManual = (): void => {
    sparks.start("manual");
  };

  cleanups.push(
    initNotFound(figure, () => {
      launchAuto();
      intervalId = window.setInterval(launchAuto, SPARKS_INTERVAL_MS);
    }),
  );

  visual.addEventListener("click", launchManual);
  cleanups.push(() => visual.removeEventListener("click", launchManual));
  cleanups.push(() => {
    if (intervalId !== undefined) window.clearInterval(intervalId);
  });
}

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
