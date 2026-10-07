import "./common";
import "../css/pages/works-case.css";
import { initWorkDetailPage } from "../anim/works-detail";

// Кейс works/<case>: общий boot (шапка/меню/переходы) + входной
// reveal-таймлайн. Секция скроллится внутренне (data-lenis-prevent),
// поэтому других scroll-модулей странице не нужно. Разметка страницы
// генерируется (scripts/gen-works.mjs), данные — scripts/works-data.json.
const cleanups: Array<() => void> = [];

cleanups.push(initWorkDetailPage());

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
