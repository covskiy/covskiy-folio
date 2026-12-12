// Движение окна чата: развернуться из плашки-приглашения и свернуться в неё.
//
// Окно и плашка — отдельные fixed-узлы с общим правым краем (chat-window.ts).
// Окно якорится правым и нижним краем, поэтому «встать на плашку» — это
// задать ширину и высоту плашки плюс сдвиг x/y на смещение их общих краёв.
// Прямоугольник и тон плашки окно получает готовыми: их читает
// chat-window.ts в момент действия — скролл может сдвинуть плашку въездом,
// на Hero она за кромкой.
//
// Тон: слой плашки инвертируется по секциям, палитра окна постоянна. Первый
// кадр окно берёт цвет плашки и перекрашивается по ходу роста — подмена
// узлов без вспышки; при сворачивании — обратно, последний кадр совпадает
// с плашкой.
//
// Растут width/height, не scale: шапка окна высотой с плашку, её глиф и
// подпись на первом кадре совпадают с плашечными и едут вместе с кромками
// коробки, ничего не сплющивается. Раскладка пересчитывается только внутри
// небольшого фиксированного узла. GSAP округляет px-значения width/height до
// целых (autoRound), а ширина плашки контентная (chat-home.css,
// max-content) — первый кадр может отличаться от неё меньше чем на пиксель.
//
// reduced-motion — конечное состояние сразу, ноль твинов (правило проекта).
// Таймлайн один на окно: новое действие убивает предыдущий — прерванное
// разворачивание сворачивается от текущих значений.
import gsap from "gsap";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { prefersReducedMotion } from "../anim/motion";
import { CHAT_INVITE_ICON_CHAT, CHAT_INVITE_ICON_HEAD } from "./chat-invite-icon";

gsap.registerPlugin(MorphSVGPlugin);

/** Прямоугольник без служебных полей DOMRect — удобно собирать в тестах. */
export type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

/** Снимок плашки в момент действия: прямоугольник и тон верхнего слоя
    (computed). Берётся заново на каждое открытие и закрытие. */
export type ChatAnchor = {
  rect: Box;
  background: string;
  color: string;
  /** Краска глифа плашки: акцент под hover/focus, иначе цвет текста слоя. */
  glyph: string;
};

/** Длительности, секунды. */
const UNFOLD = 0.45;
const FOLD = 0.35;
const MORPH = 0.3;
/** ease разворачивания и сворачивания. */
const DOCK_EASE = "power3.inOut";

/** Один таймлайн на окно (см. шапку). */
const active = new WeakMap<HTMLElement, gsap.core.Timeline>();

/** Куда поставить окно, чтобы оно заняло прямоугольник якоря: размеры якоря
    и сдвиг x/y. Окно якорится правым и нижним краем (right/bottom в CSS),
    поэтому смена ширины и высоты сама приводит его левый и верхний край на
    место плашки, а сдвиг нужен только на смещение самих общих краёв —
    вправо от въезда, за кромку на Hero. base — прямоугольник окна без
    сдвига; от него берутся только правый и нижний края. */
export function dockOffset(
  anchor: Box,
  base: Box,
): Pick<Box, "width" | "height"> & { x: number; y: number } {
  return {
    x: anchor.left + anchor.width - (base.left + base.width),
    y: anchor.top + anchor.height - (base.top + base.height),
    width: anchor.width,
    height: anchor.height,
  };
}

const glyphPathOf = (windowEl: HTMLElement): SVGPathElement =>
  windowEl.querySelector<SVGPathElement>("[data-chat-window-glyph] path")!;
const glyphOf = (windowEl: HTMLElement): SVGElement =>
  windowEl.querySelector<SVGElement>("[data-chat-window-glyph]")!;
const headOf = (windowEl: HTMLElement): HTMLElement =>
  windowEl.querySelector<HTMLElement>("[data-chat-window-head]")!;
const revealOf = (windowEl: HTMLElement): HTMLElement[] => [
  ...windowEl.querySelectorAll<HTMLElement>("[data-chat-window-reveal]"),
];
/** Форма гаснет только прозрачностью, без visibility: поле ввода принимает
    фокус уже на первом кадре разворачивания, а скрытому полю фокус не отдать. */
const formOf = (windowEl: HTMLElement): HTMLElement =>
  windowEl.querySelector<HTMLElement>("[data-chat-window-form]")!;
/** Ячейки действий шапки. Невидимые, но занимающие место, они обрезали бы
    подпись на первом кадре (плашка мест под них не оставляет) — поэтому
    растёт ещё и их ширина: от нуля до собственной. */
const actionsOf = (windowEl: HTMLElement): HTMLElement =>
  windowEl.querySelector<HTMLElement>(".chat-window-actions")!;

/** Внешняя рамка окна — волосяное кольцо box-shadow: у плашки рамки нет,
    поэтому первый кадр красит кольцо цветом фона. */
const ring = (color: string): string => `${color} 0px 0px 0px 1px`;

/** Собственная палитра окна из CSS. Читать до стартовых значений твина. */
function palette(windowEl: HTMLElement): {
  background: string;
  color: string;
  glyph: string;
  ring: string;
  line: string;
} {
  const root = getComputedStyle(windowEl);
  return {
    background: root.backgroundColor,
    color: root.color,
    glyph: getComputedStyle(glyphOf(windowEl)).color,
    ring: root.boxShadow,
    line: getComputedStyle(headOf(windowEl)).borderBottomColor,
  };
}

/** Прямоугольник окна без сдвига: текущий минус inline-сдвиг — твин мог
    остаться от прерванного разворачивания. dockOffset берёт из него правый
    и нижний край: при якоре right/bottom они не зависят от промежуточных
    ширины и высоты. */
function naturalBox(windowEl: HTMLElement): Box {
  const rect = windowEl.getBoundingClientRect();
  const x = Number(gsap.getProperty(windowEl, "x")) || 0;
  const y = Number(gsap.getProperty(windowEl, "y")) || 0;
  return { left: rect.left - x, top: rect.top - y, width: rect.width, height: rect.height };
}

const ROOT_PROPS = "x,y,width,height,backgroundColor,color,boxShadow";
const CHILD_PROPS = "color,borderBottomColor,opacity,visibility";

/** Снять inline-следы твина — дальше окном правит CSS. Глиф возвращается в
    форму «окно»: открытое состояние, с него начнётся следующий запуск. */
function settle(windowEl: HTMLElement): void {
  gsap.set(windowEl, { clearProps: ROOT_PROPS });
  gsap.set(headOf(windowEl), { clearProps: CHILD_PROPS });
  gsap.set(glyphOf(windowEl), { clearProps: CHILD_PROPS });
  gsap.set(revealOf(windowEl), { clearProps: CHILD_PROPS });
  gsap.set(formOf(windowEl), { clearProps: "opacity" });
  gsap.set(actionsOf(windowEl), { clearProps: "width,opacity,visibility" });
  glyphPathOf(windowEl).setAttribute("d", CHAT_INVITE_ICON_CHAT);
  active.delete(windowEl);
}

/** Развернуть окно из прямоугольника и тона плашки. Окно к этому моменту
    уже не hidden: первый кадр ставится синхронно, до первой отрисовки. */
export function unfoldChatWindow(windowEl: HTMLElement, anchor: ChatAnchor): void {
  active.get(windowEl)?.kill();
  // прерванное сворачивание могло оставить inline-значения — снова CSS
  settle(windowEl);
  if (prefersReducedMotion()) return;

  const base = windowEl.getBoundingClientRect();
  const from = dockOffset(anchor.rect, base);
  const to = palette(windowEl);
  const head = headOf(windowEl);
  const glyph = glyphOf(windowEl);
  const reveal = revealOf(windowEl);
  const actions = actionsOf(windowEl);
  const actionsWidth = actions.offsetWidth;

  const tl = gsap.timeline({ onComplete: () => settle(windowEl) });
  tl.fromTo(
    windowEl,
    {
      x: from.x,
      y: from.y,
      width: from.width,
      height: from.height,
      backgroundColor: anchor.background,
      color: anchor.color,
      boxShadow: ring(anchor.background),
    },
    {
      x: 0,
      y: 0,
      width: base.width,
      height: base.height,
      backgroundColor: to.background,
      color: to.color,
      boxShadow: to.ring,
      duration: UNFOLD,
      ease: DOCK_EASE,
    },
    0,
  )
    // глиф в открытом окне — акцент; шапка проводит линию под собой
    .fromTo(
      glyph,
      { color: anchor.glyph },
      { color: to.glyph, duration: UNFOLD * 0.5, ease: "none" },
      0,
    )
    .fromTo(
      head,
      { borderBottomColor: anchor.background },
      { borderBottomColor: to.line, duration: UNFOLD * 0.6, ease: "none" },
      0,
    )
    // лента не помещается в плашку — проявляется, когда коробка выросла;
    // форма — той же второй половиной, но только opacity
    .fromTo(
      reveal,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: UNFOLD * 0.5, ease: "none" },
      UNFOLD * 0.5,
    )
    .fromTo(
      formOf(windowEl),
      { opacity: 0 },
      { opacity: 1, duration: UNFOLD * 0.5, ease: "none" },
      UNFOLD * 0.5,
    )
    // ячейки шапки открываются шириной: к этому моменту коробка широкая,
    // и подпись уже не нуждается в их месте
    .fromTo(
      actions,
      { width: 0, autoAlpha: 0 },
      { width: actionsWidth, autoAlpha: 1, duration: UNFOLD * 0.5, ease: "none" },
      UNFOLD * 0.5,
    );
  active.set(windowEl, tl);
}

/** Свернуть окно в прямоугольник и тон плашки; onComplete — окно снова
    hidden (прячет chat-window.ts). */
export function foldChatWindow(
  windowEl: HTMLElement,
  anchor: ChatAnchor,
  onComplete: () => void,
): void {
  active.get(windowEl)?.kill();
  if (prefersReducedMotion()) {
    settle(windowEl);
    onComplete();
    return;
  }

  const to = dockOffset(anchor.rect, naturalBox(windowEl));
  const head = headOf(windowEl);
  const glyph = glyphOf(windowEl);
  const reveal = revealOf(windowEl);

  const tl = gsap.timeline({
    onComplete: () => {
      settle(windowEl);
      onComplete();
    },
  });
  tl.to(
    windowEl,
    {
      x: to.x,
      y: to.y,
      width: to.width,
      height: to.height,
      backgroundColor: anchor.background,
      color: anchor.color,
      boxShadow: ring(anchor.background),
      duration: FOLD,
      ease: DOCK_EASE,
    },
    0,
  )
    .to(head, { borderBottomColor: anchor.background, duration: FOLD * 0.4, ease: "none" }, 0)
    .to(reveal, { autoAlpha: 0, duration: FOLD * 0.3, ease: "none" }, 0)
    .to(formOf(windowEl), { opacity: 0, duration: FOLD * 0.3, ease: "none" }, 0)
    .to(actionsOf(windowEl), { width: 0, autoAlpha: 0, duration: FOLD * 0.3, ease: "none" }, 0)
    // глиф возвращается в «голову» плашки
    .to(glyph, { color: anchor.glyph, duration: MORPH, ease: "none" }, 0)
    .to(
      glyphPathOf(windowEl),
      { morphSVG: { shape: CHAT_INVITE_ICON_HEAD }, duration: MORPH, ease: "power2.inOut" },
      0,
    );
  active.set(windowEl, tl);
}

/** Teardown страницы: убить твин окна, если он был. */
export function killChatWindowMotion(windowEl: HTMLElement): void {
  active.get(windowEl)?.kill();
  active.delete(windowEl);
}
