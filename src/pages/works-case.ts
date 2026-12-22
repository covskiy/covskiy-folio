import "./styles";
import "./common";
import "../css/pages/works-case.css";
import { initWorkDetailPage } from "../anim/works-detail";

// Кейс works/<case>: общий boot (шапка/меню/переходы) + входной
// reveal-таймлайн. Смена фигур галереи при скролле — чистый CSS
// (sticky-stack, works-case.css), JS для неё не нужен. Секция
// скроллится внутренне (data-lenis-prevent), других scroll-модулей
// странице не требуется. Разметка генерируется (scripts/gen-works.mjs),
// данные — scripts/works-data.json.
const cleanups: Array<() => void> = [];

cleanups.push(initWorkDetailPage());

// Ролик первой фигуры: в разметке нет autoplay и loop. Запускаем один раз по
// готовности первого кадра и только при no-preference; reduce, no-js и сбой
// загрузки оставляют текущий <picture> со скриншотом hero.
const caseVideo = document.querySelector<HTMLVideoElement>("[data-case-video]");
if (caseVideo && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  caseVideo.addEventListener(
    "loadeddata",
    () => {
      caseVideo.closest(".case-fig")?.setAttribute("data-video-active", "");
      void caseVideo.play().catch(() => {});
    },
    { once: true },
  );
  void caseVideo.load();
  cleanups.push(() => caseVideo.pause());
}

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
