import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { SplitText } from "gsap/SplitText";
import { prefersReducedMotion, mobileScale } from "./motion";
import { revealLines } from "./lines";
import { pastHorizontalStart } from "./container-start";
import type { RevealLinesOptions } from "./lines";

gsap.registerPlugin(ScrollTrigger);

/** Скролл-инициализация [data-reveal-line] внутри контейнера
    (порт kit/scroll-reveals.js). Каждый тег — ScrollTrigger once:true:
    при входе строка-блок раскрывается revealLines и помечается
    data-line-ready (CSS старт-состояние снимается и так — inline
    opacity от твинов; атрибут — страховка и семантика «раскрыто»).

    Отличие от эталона (осознанное): эталон живёт только в
    горизонтальных историях, где на десктопе reveal'ы висят на
    containerAnimation («left 80%»). У нас works/about — вертикальные,
    поэтому без containerAnimation десктопная ветка берёт вертикальный
    start — модуль одинаково обслуживает обе геометрии. */

export type ScrollRevealOptions = RevealLinesOptions & {
  /** таймлайн горизонтальной истории; геттер-функция — чтобы разрешать
      его в момент армирования, а не импорта */
  containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
  /** старт в пине (десктоп, есть containerAnimation) */
  horizontalStart?: string;
  /** вертикальный старт (мобайл и вертикальные страницы) */
  start?: string;
};

export function initScrollLineReveals(
  container: HTMLElement,
  opts: ScrollRevealOptions = {},
): () => void {
  const targets = [...container.querySelectorAll<HTMLElement>("[data-reveal-line]")];
  if (container.matches("[data-reveal-line]")) targets.unshift(container);
  if (targets.length === 0) return () => {};

  if (prefersReducedMotion()) {
    gsap.set(targets, { opacity: 1, clearProps: "opacity" });
    targets.forEach((t) => t.setAttribute("data-line-ready", ""));
    return () => {};
  }

  const splits: SplitText[] = [];
  const tweens: gsap.core.Timeline[] = [];

  const arm = (el: HTMLElement, stOpts: ScrollTrigger.Vars) => {
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      el.setAttribute("data-line-ready", "");
      tweens.push(revealLines([el], { scale: mobileScale(), ...opts, splitCollector: splits }));
    };
    const st = ScrollTrigger.create({
      ...stOpts,
      trigger: el,
      once: true,
      onEnter: fire,
    });
    // первый кадр истории: элемент уже на линии старта, CA-триггер сам
    // не выстрелит (контейнер ещё не двигался) — раскрываем сразу
    if (stOpts.containerAnimation && pastHorizontalStart(el, String(stOpts.start ?? "left 80%")))
      fire();
    return st;
  };

  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    const triggers: ScrollTrigger[] = [];
    const rawCA = opts.containerAnimation;
    const ca = typeof rawCA === "function" ? rawCA() : rawCA;
    for (const el of targets) {
      // per-element override: data-reveal-horizontal-start (только в пине)
      const start = ca
        ? (el.dataset.revealHorizontalStart ?? opts.horizontalStart ?? "left 80%")
        : (opts.start ?? "top 80%");
      triggers.push(arm(el, { containerAnimation: ca ?? undefined, start }));
    }
    return () => triggers.forEach((t) => t.kill());
  });
  mm.add("(max-width: 767px)", () => {
    const triggers: ScrollTrigger[] = [];
    for (const el of targets) triggers.push(arm(el, { start: opts.start ?? "top 80%" }));
    return () => triggers.forEach((t) => t.kill());
  });

  return () => {
    mm.revert();
    for (const t of tweens) t.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
  };
}
