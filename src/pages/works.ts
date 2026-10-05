import "./common";
import "../css/pages/works.css";
import { initScrollLineReveals } from "../anim/reveals";
import { initScrollImageReveals } from "../anim/image-reveal";
import { initFooterReveal } from "../anim/footer-reveal";

// works — вертикальная страница без прелоадера: reveal'ы секций,
// шторки обложек, футер-контакт. Контракты модулей — в их шапках,
// словарь хуков — src/anim/README.md.
const cleanups: Array<() => void> = [];

const section = document.querySelector<HTMLElement>("[data-section='works']");
if (section) cleanups.push(initScrollLineReveals(section));

const footer = document.querySelector<HTMLElement>("[data-section='works-footer']");
if (footer) {
  // footer-where — общий reveal (старт «top 95%»: элемент живёт у низа
  // футера и линии «top 80%» не достигает); заголовок и контактные
  // маски ведёт footer-reveal (двойной армировки нет)
  cleanups.push(initScrollLineReveals(footer, { start: "top 95%" }), initFooterReveal(footer));
}

cleanups.push(initScrollImageReveals(document.body));

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
