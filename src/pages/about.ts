import "./common";
import "../css/pages/about.css";
import { initScrollLineReveals } from "../anim/reveals";
import { initScrollImageReveals } from "../anim/image-reveal";
import { initFooterReveal } from "../anim/footer-reveal";
import { initAboutHero } from "../anim/about-hero";

// about — вертикальный документ: hero (слова имени + label/intro по
// формуле эталона), проза/форматы/FAQ стандартным скроллер-ревилом,
// портрет — шторкой, футер-контакт — footer-reveal. Таблица опыта
// без reveal'ов (решение Фазы 3: маскам в семантическую таблицу
// садиться некуда).
const cleanups: Array<() => void> = [];

const hero = document.querySelector<HTMLElement>("[data-section='about-hero']");
if (hero) cleanups.push(initAboutHero(hero));

for (const name of ["about-prose", "about-formats", "about-faq"]) {
  const section = document.querySelector<HTMLElement>(`[data-section='${name}']`);
  if (section) cleanups.push(initScrollLineReveals(section));
}

const footer = document.querySelector<HTMLElement>("[data-section='about-footer']");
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
