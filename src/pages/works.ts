import "./styles";
import "./common";
import "../css/pages/works.css";
import { initScrollLineReveals } from "../anim/reveals";
import { initFooterReveal } from "../anim/footer-reveal";
import { initWorksPage } from "../anim/works";

// works: входной каскад reveal'ов по таймингам эталона + виртуальный
// драйв трека — оба ведёт anim/works.ts (initWorksPage). Scroll-reveal'ы
// секции ушли: драйв не создаёт скролла, привязать раскрытие карточек
// к ScrollTrigger не к чему (каскад играет по загрузке и на мобайле).
const cleanups: Array<() => void> = [];

const section = document.querySelector<HTMLElement>("[data-section='works']");
if (section) cleanups.push(initWorksPage(section));

// футер ниже секции драйва — обычный вертикальный поток: footer-where —
// общий reveal (старт «top 95%»: элемент живёт у низа футера и линии
// «top 80%» не достигает); заголовок и контактные маски ведёт
// footer-reveal (двойной армировки нет)
const footer = document.querySelector<HTMLElement>("[data-section='works-footer']");
if (footer) {
  cleanups.push(initScrollLineReveals(footer, { start: "top 95%" }), initFooterReveal(footer));
}

window.addEventListener(
  "pagehide",
  (e) => {
    if (e.persisted) return;
    for (const fn of cleanups) fn();
  },
  { once: true },
);
