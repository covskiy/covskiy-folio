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
// Тело (лента и форма) не растворяется, а подъезжает: на первом кадре
// разворачивания оно стоит ниже своего места и поднимается вместе с ростом
// коробки — коробка открывает его снизу, движение читается как подъём из
// причала; при сворачивании тело тем же ходом уходит вниз. Прозрачность не
// нужна: тело обрезает поле под шапкой (chat-window.css, .chat-window-main).
// Поле ввода при этом принимает фокус с первого кадра — transform, в отличие
// от visibility, фокусу не мешает.
//
// Коробка на разворачивании тормозит (power3.out): окно срывается с места
// сразу и мягко встаёт — на симметричном ease первые ~0.1 с оно почти не
// двигалось. Поэтому ячейки шапки открываются не «во второй половине», а
// когда коробка стала шире плашки: при тормозящем ease к половине времени
// она уже почти встала.
//
// reduced-motion — конечное состояние сразу, ноль твинов (правило проекта).
// Таймлайн один на окно: новое действие убивает предыдущий — прерванное
// разворачивание сворачивается от текущих значений.
//
// На mobile окно — шторка на весь экран: причал от плашки не используется,
// подъём и опускание идут отдельными твинами (raise/lower). Там же — лёгкий
// стаггер ячеек шапки и помощь свайпу (drag/restore): все они работают с y,
// который входит в ROOT_PROPS и снимается settle(). Подъём над экранной
// клавиатурой — свойством translate из отдельной переменной (chat-keyboard.ts):
// твин его не ведёт и не снимает. Сворачивание читает фактический прямоугольник
// окна (naturalBox), поэтому поднятое окно опускается к плашке тем же твином —
// отдельного кода не нужно; переменные снимает логика по концу сворачивания.
import gsap from "gsap";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { prefersReducedMotion, scaleUnit } from "../anim/motion";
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
const UNFOLD = 0.5;
const FOLD = 0.35;
const MORPH = 0.3;
/** ease коробки: разворачивание тормозит, сворачивание симметрично. */
const UNFOLD_EASE = "power3.out";
const FOLD_EASE = "power3.inOut";
/** Доля времени коробки на перекраску (глиф, линия шапки) и ячейки шапки. */
const TINT = 0.6;
/** Ячейки шапки открываются шириной, когда коробка стала шире плашки
    (титул и три ячейки), — на четверти разворачивания. */
const ACTIONS_AT = 0.25;
/** Подъём тела: на столько юнитов макета тело стоит ниже своего места на
    первом кадре разворачивания; на ту же высоту уходит вниз при закрытии. */
const RISE_UNITS = 10;

/** Шторка (mobile): длительности и ease подъёма/опускания. */
const SHEET_UP = 0.45;
const SHEET_DOWN = 0.35;
const SHEET_UP_EASE = "power3.out";
const SHEET_DOWN_EASE = "power3.inOut";
/** Стаггер шапки при приезде шторки: ячейки подъезжают следом за коробкой. */
const HEAD_RISE_UNITS = 0.8;
const HEAD_STAGGER = 0.04;
const HEAD_DURATION = 0.25;
const HEAD_AT = SHEET_UP * 0.35;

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
/** Тело — лента и форма, всегда полного размера (chat-window.css). */
const bodyOf = (windowEl: HTMLElement): HTMLElement =>
  windowEl.querySelector<HTMLElement>("[data-chat-window-body]")!;
/** Ячейки действий шапки. Невидимые, но занимающие место, они обрезали бы
    подпись на первом кадре (плашка мест под них не оставляет) — поэтому
    растёт ещё и их ширина: от нуля до собственной. */
const actionsOf = (windowEl: HTMLElement): HTMLElement =>
  windowEl.querySelector<HTMLElement>(".chat-window-actions")!;
const titleOf = (windowEl: HTMLElement): HTMLElement =>
  windowEl.querySelector<HTMLElement>(".chat-window-title")!;
/** Ячейки шапки, которые подъезжают при приезде шторки (мобильная ветка). */
const headCellsOf = (windowEl: HTMLElement): Array<HTMLElement | SVGElement> => [
  glyphOf(windowEl),
  titleOf(windowEl),
  actionsOf(windowEl),
];

/** Сдвиг тела в px: юниты макета, читаются в момент движения. */
const rise = (): number => RISE_UNITS * scaleUnit();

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
const ACTIONS_PROPS = "width,opacity,visibility";

/** Снять inline-следы твина — дальше окном правит CSS. Глиф возвращается в
    форму «окно»: открытое состояние, с него начнётся следующий запуск. */
function settle(windowEl: HTMLElement): void {
  gsap.set(windowEl, { clearProps: ROOT_PROPS });
  gsap.set(headOf(windowEl), { clearProps: "borderBottomColor" });
  gsap.set(glyphOf(windowEl), { clearProps: "color" });
  gsap.set(bodyOf(windowEl), { clearProps: "y" });
  gsap.set(actionsOf(windowEl), { clearProps: ACTIONS_PROPS });
  // мобильный стаггер шапки: десктоп этим свойствам не пишет, снятие безвредно
  gsap.set(headCellsOf(windowEl), { clearProps: "y,opacity" });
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
      ease: UNFOLD_EASE,
    },
    0,
  )
    // тело подъезжает снизу вместе с ростом коробки
    .fromTo(bodyOf(windowEl), { y: rise() }, { y: 0, duration: UNFOLD, ease: UNFOLD_EASE }, 0)
    // глиф в открытом окне — акцент; шапка проводит линию под собой
    .fromTo(
      glyphOf(windowEl),
      { color: anchor.glyph },
      { color: to.glyph, duration: UNFOLD * TINT, ease: UNFOLD_EASE },
      0,
    )
    .fromTo(
      headOf(windowEl),
      { borderBottomColor: anchor.background },
      { borderBottomColor: to.line, duration: UNFOLD * TINT, ease: UNFOLD_EASE },
      0,
    )
    // ячейки шапки открываются шириной контейнера — по очереди, слева
    // направо: их обрезает overflow, и подпись уже не нуждается в их месте
    .fromTo(
      actions,
      { width: 0, autoAlpha: 0 },
      {
        width: actionsWidth,
        autoAlpha: 1,
        duration: UNFOLD * TINT,
        ease: UNFOLD_EASE,
      },
      UNFOLD * ACTIONS_AT,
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
      ease: FOLD_EASE,
    },
    0,
  )
    // тело уходит вниз — в причал, тем же ходом, что подъезжало
    .to(bodyOf(windowEl), { y: rise(), duration: FOLD, ease: FOLD_EASE }, 0)
    // ячейки шапки закрываются шириной — титул получает её место обратно
    .to(actionsOf(windowEl), { width: 0, autoAlpha: 0, duration: FOLD * 0.5, ease: "power2.in" }, 0)
    .to(
      headOf(windowEl),
      { borderBottomColor: anchor.background, duration: FOLD * 0.4, ease: "none" },
      0,
    )
    // глиф возвращается в «голову» плашки
    .to(glyphOf(windowEl), { color: anchor.glyph, duration: MORPH, ease: "none" }, 0)
    .to(
      glyphPathOf(windowEl),
      { morphSVG: { shape: CHAT_INVITE_ICON_HEAD }, duration: MORPH, ease: "power2.inOut" },
      0,
    );
  active.set(windowEl, tl);
}

/** Поднять шторку снизу (mobile). Окно уже не hidden: стартовое значение y
    ставится синхронно в обработчике тапа, иначе оно мигнёт на месте.
    y, а не yPercent: y входит в ROOT_PROPS и снимается settle(), а translate
    клавиатуры (chat-keyboard.ts) — отдельное свойство, спора нет. */
export function raiseChatWindow(windowEl: HTMLElement): void {
  active.get(windowEl)?.kill();
  settle(windowEl);
  if (prefersReducedMotion()) return;

  const height = windowEl.offsetHeight;
  const tl = gsap.timeline({ onComplete: () => settle(windowEl) });
  tl.fromTo(windowEl, { y: height }, { y: 0, duration: SHEET_UP, ease: SHEET_UP_EASE });
  // Шторка едет одним куском; шапка подъезжает следом, без отдельного
  // движения тела — коробка не отрывается от кромки.
  // opacity, не autoAlpha: visibility:hidden на ячейках шапки не дал бы
  // поставить фокус на кнопку «Закрыть» в первом кадре
  tl.fromTo(
    headCellsOf(windowEl),
    { y: HEAD_RISE_UNITS * scaleUnit(), opacity: 0 },
    { y: 0, opacity: 1, duration: HEAD_DURATION, stagger: HEAD_STAGGER, ease: "power2.out" },
    HEAD_AT,
  );
  active.set(windowEl, tl);
}

/** Опустить шторку (mobile); по завершении окно hidden (chat-window.ts). */
export function lowerChatWindow(windowEl: HTMLElement, onComplete: () => void): void {
  active.get(windowEl)?.kill();
  if (prefersReducedMotion()) {
    settle(windowEl);
    onComplete();
    return;
  }

  // Не offsetHeight: при открытой клавиатуре окно урезано, а `inert` в
  // close() тут же снимает фокус и закрывает её. Дистанция, посчитанная по
  // урезанной коробке, оставила бы полосу шторки снизу. Верх окна должен
  // уйти за нижнюю кромку layout-вьюпорта, даже если клавиатура ушла в
  // первом кадре. Текущий y (после свайпа) — начало пути, не ноль.
  const height = Math.max(
    windowEl.offsetHeight,
    window.innerHeight - windowEl.getBoundingClientRect().top,
  );
  const tl = gsap.timeline({
    onComplete: () => {
      settle(windowEl);
      onComplete();
    },
  });
  tl.to(windowEl, { y: height, duration: SHEET_DOWN, ease: SHEET_DOWN_EASE });
  active.set(windowEl, tl);
}

/** Свайп шторки: поставить y пальцем. Перед первым вызовом логика зовёт
    finishChatWindowMotion — иначе поднятый твин спорил бы с пальцем. */
export function dragChatWindow(windowEl: HTMLElement, y: number): void {
  gsap.set(windowEl, { y });
}

/** Свайп отменён: вернуть шторку на место. Один таймлайн на окно, как у
    остальных движений; по концу inline-следы снимает settle(). */
export function restoreChatWindow(windowEl: HTMLElement): void {
  // Пустой свайп (нажали шапку и отпустили, не сдвинув) не должен создавать
  // твин: settle в его конце сбрасывает CSS translate клавиатуры, и окно
  // на кадр уезжает, открывая фон за шторкой.
  if (Number(gsap.getProperty(windowEl, "y")) === 0) return;
  active.get(windowEl)?.kill();
  if (prefersReducedMotion()) {
    settle(windowEl);
    return;
  }
  const tl = gsap.timeline({ onComplete: () => settle(windowEl) });
  tl.to(windowEl, { y: 0, duration: 0.2, ease: "power2.out" });
  active.set(windowEl, tl);
}

/** Закончить движение окна сразу, если оно идёт: урезанная клавиатурой
    высота (chat-keyboard.ts) не должна спорить с разворачиванием — твин
    растит коробку до полной высоты, записанной до клавиатуры. */
export function finishChatWindowMotion(windowEl: HTMLElement): void {
  const tl = active.get(windowEl);
  // Твина нет — нечего ни убивать, ни чистить. Лишний settle здесь запекал
  // в transform текущее значение CSS translate из перехода клавиатуры, и
  // окно навсегда оставалось сдвинутым (lv: -232px на Android 11).
  if (!tl) return;
  tl.kill();
  settle(windowEl);
}

/** Teardown страницы: убить твин окна, если он был. */
export function killChatWindowMotion(windowEl: HTMLElement): void {
  active.get(windowEl)?.kill();
  active.delete(windowEl);
}
