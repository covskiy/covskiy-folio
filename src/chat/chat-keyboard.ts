// Экранная клавиатура: окно чата поднято над ней, а если над ней не
// помещается — урезано по высоте.
//
// Клавиатура не меняет layout-вьюпорт: ни Safari на iPadOS, ни Chrome на
// Android (с 108-й версии режим по умолчанию — resizes-visual). innerHeight,
// 100dvh и position: fixed её не видят: окно с bottom: 0 стоит за
// клавиатурой вместе с полем ввода. Видимую область показывает только
// VisualViewport. В браузерах, где клавиатура всё же режет layout-вьюпорт
// (resizes-content), формула даёт ноль: окно уже стоит над клавиатурой.
//
// Модуль слушает visualViewport и фокус поля и отдаёт логике два числа —
// подъём окна и его высоту (onApply). Применяет их логика окна
// (chat-window.ts, applyKeyboard): там же решают, что делать с лентой.
// GSAP здесь нет.
//
// Правила:
// - Подъём считается, только пока поле в фокусе. Панель браузера и щипок
//   тоже меняют visualViewport, а на iOS 26.0 он мог не вернуться к
//   innerHeight и после ухода клавиатуры (WebKit 297779): без условия окно
//   осталось бы поднятым.
// - Щипок во время набора ничего не пересчитывает: при масштабе больше
//   единицы формула прочла бы зум, а не клавиатуру.
// - Пока окно закрыто или сворачивается (isActive), события молчат:
//   сворачивание само спускает окно к плашке (chat-window-motion.ts).
import { scaleUnit } from "../anim/motion";

/** Высота окна в юнитах макета — зеркало --chat-window-h
    (chat-window.css); связывает тест. */
export const CHAT_WINDOW_H_UNITS = 52;
/** Воздух над окном, когда оно упирается в верх видимой области, юниты
    (--space-m). */
export const KEYBOARD_TOP_GAP_UNITS = 2.4;
/** Минимальная высота окна: шапка 3.6 + форма 6 + лента 8 юнитов — кнопки
    шапки и поле должны остаться на экране. */
export const CHAT_WINDOW_MIN_UNITS = 17.6;
/** Перекрытие меньше этого — не клавиатура (сдвиг панели браузера,
    резиновая прокрутка). */
export const KEYBOARD_MIN_PX = 80;
/** Масштаб страницы больше — это щипок. */
const ZOOMED = 1.01;
/** Клавиатура рисуется несколько кадров: height и offsetTop меняются
    рывками. Пока поле в фокусе, применяем состояние один раз после тишины:
    иначе окно прыгало бы по промежуточным кадрам IME. Подъём и высота
    применяются мгновенно и в одном кадре (CSS-перехода у них нет). */
export const KEYBOARD_SETTLE_MS = 120;

/** inline-переменные окна: подъём и урезанная высота (chat-window.css). */
export const CHAT_KEYBOARD_LIFT = "--chat-keyboard-lift";
export const CHAT_WINDOW_HEIGHT = "--chat-window-h";

/** Что известно о видимой области, px. */
export type ViewportFrame = {
  /** Высота layout-вьюпорта. */
  innerHeight: number;
  /** Видимая высота. */
  height: number;
  /** Насколько видимая область сдвинута вниз внутри layout-вьюпорта:
      Safari сдвигает её, чтобы показать поле. */
  offsetTop: number;
  /** Масштаб страницы. */
  scale: number;
};

/** Состояние окна над клавиатурой. */
export type ChatKeyboardState = {
  /** На сколько поднято, px. */
  lift: number;
  /** Урезанная высота, px; null — своя, из CSS. */
  height: number | null;
};

/** Естественная геометрия окна, px. Desktop даёт JS-зеркало юнитов, mobile —
    замер CSS-переменных (100dvh и мобильные коэффициенты). */
export type ChatKeyboardGeometry = {
  natural: number;
  gap: number;
  min: number;
  /** 100svh, снятая до фокуса: высота при показанной панели браузера.
      Android в resizes-visual держит innerHeight, visualViewport и 100dvh
      от скрытой строки даже после того, как она вышла вместе с клавиатурой,
      — только svh даёт опорную высоту. Desktop — нет. */
  smallHeight?: number;
};

const NONE: ChatKeyboardState = { lift: 0, height: null };

/** Клавиатура поднята: видимая область стала меньше layout-вьюпорта больше
    чем на порог. На Android 11 (Chrome 158) клавиатура ещё и прокручивает
    visualViewport вниз: перекрытие `innerHeight − height − offsetTop` там
    всего 64 px при клавиатуре в 366 px. Порог поэтому относится к уменьшению
    высоты, а не к перекрытию — иначе реальная клавиатура не распознаётся. */
export function keyboardShown(frame: ViewportFrame, typing: boolean): boolean {
  return typing && frame.scale <= ZOOMED && frame.innerHeight - frame.height > KEYBOARD_MIN_PX;
}

/** На сколько поднять окно: столько видимой области лежит ниже её низа в
    layout-вьюпорте. typing — поле в фокусе, щипок не пересчитывается. */
export function keyboardLift(frame: ViewportFrame, typing: boolean): number {
  if (!keyboardShown(frame, typing)) return 0;
  const covered = frame.innerHeight - frame.height - frame.offsetTop;
  return covered > 0 ? Math.round(covered) : 0;
}

/** Видимая высота без полосы браузера, которая появилась уже после фокуса.
    Android в resizes-visual держит innerHeight, visualViewport.height и
    100dvh от скрытой строки: если она вышла вместе с клавиатурой, все три
    числа не видят её 57px, и форма садится под клавиатуру. Опора — svh,
    снятая до фокуса: разница innerHeight − 100svh и есть высота полосы. */
export function visibleKeyboardHeight(frame: ViewportFrame, smallHeight?: number): number {
  if (smallHeight === undefined) return frame.height;
  const toolbar = Math.max(0, frame.innerHeight - smallHeight);
  return Math.max(0, frame.height - toolbar);
}

/** Высота окна над клавиатурой: своя, если помещается с воздухом сверху;
    иначе сколько есть, но не меньше минимума. */
export function fitWindowHeight(
  natural: number,
  visible: number,
  gap: number,
  min: number,
): number {
  return Math.max(min, Math.min(natural, visible - gap));
}

/** Записать состояние в inline-переменные окна. Нулевой подъём и своя
    высота снимаются: дальше окном правит CSS. */
export function setChatKeyboard(windowEl: HTMLElement, state: ChatKeyboardState): void {
  if (state.lift) {
    windowEl.style.setProperty(CHAT_KEYBOARD_LIFT, `${state.lift}px`);
  } else {
    windowEl.style.removeProperty(CHAT_KEYBOARD_LIFT);
  }
  if (state.height === null) {
    windowEl.style.removeProperty(CHAT_WINDOW_HEIGHT);
  } else {
    windowEl.style.setProperty(CHAT_WINDOW_HEIGHT, `${state.height}px`);
  }
}

/** Снять обе — окно снова на месте и в полный рост. */
export function clearChatKeyboard(windowEl: HTMLElement): void {
  setChatKeyboard(windowEl, NONE);
}

/** Основной указатель — мышь (десктоп). На таче false: фокус поднимает
    экранную клавиатуру, поэтому на таче поле не фокусируется само. */
export function hasFinePointer(): boolean {
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/** Следить за экранной клавиатурой, пока живёт окно. isActive — окно открыто
    (не сворачивается); onApply получает состояние, когда оно изменилось.
    Возвращает teardown. */
export function initChatKeyboard(
  inputEl: HTMLInputElement,
  options: {
    isActive: () => boolean;
    onApply: (state: ChatKeyboardState) => void;
    /** Отсутствует — старое поведение: 52u / 2.4u / 17.6u. */
    geometry?: () => ChatKeyboardGeometry;
  },
): () => void {
  const viewport: VisualViewport | null = window.visualViewport;
  // старый движок и jsdom: клавиатуру увидеть нечем, окно остаётся на месте
  if (!viewport) return () => {};

  const { isActive, onApply, geometry } = options;
  let last: ChatKeyboardState = NONE;

  const measure = (): void => {
    // закрытое окно лежит на плашке (переменные снимает chat-window.ts):
    // следующее открытие начнёт с чистого состояния
    if (!isActive()) {
      last = NONE;
      return;
    }
    const typing = document.activeElement === inputEl;
    // щипок во время набора: пересчёт прочёл бы зум, а не клавиатуру
    if (typing && viewport.scale > ZOOMED) return;

    const g = geometry
      ? geometry()
      : {
          natural: CHAT_WINDOW_H_UNITS * scaleUnit(),
          gap: KEYBOARD_TOP_GAP_UNITS * scaleUnit(),
          min: CHAT_WINDOW_MIN_UNITS * scaleUnit(),
        };
    const raw = {
      innerHeight: window.innerHeight,
      height: viewport.height,
      offsetTop: viewport.offsetTop,
      scale: viewport.scale,
    };
    const frame = { ...raw, height: visibleKeyboardHeight(raw, g.smallHeight) };
    const shown = keyboardShown(frame, typing);
    const lift = keyboardLift(frame, typing);
    // natural на mobile = 100dvh. Высота режется только при настоящей
    // клавиатуре (keyboardShown), иначе один focusin без неё сдвинул бы окно.
    // Сравнение с natural добавлять нельзя: высокая клавиатура планшета
    // перекрывает больше natural−80, и окно перестало бы урезаться.
    const height =
      shown && frame.height < g.natural
        ? fitWindowHeight(g.natural, frame.height, g.gap, g.min)
        : null;
    const state: ChatKeyboardState = { lift, height };
    // события идут пачкой (resize и scroll одним кадром): применяем изменение
    if (state.lift === last.lift && state.height === last.height) return;
    last = state;
    onApply(state);
  };

  /** Пока поле в фокусе, vv меняется пачками по всему времени отрисовки IME.
      Один отложенный замер по тишине: окно один раз встаёт над клавиатурой,
      а не прыгает по её промежуточным кадрам. */
  let settleTimer = 0;
  const onViewportChange = (): void => {
    if (isActive() && document.activeElement === inputEl) {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        settleTimer = 0;
        measure();
      }, KEYBOARD_SETTLE_MS);
      return;
    }
    // клавиатура ушла или окно закрылось — снимать подъём надо сразу
    measure();
  };

  viewport.addEventListener("resize", onViewportChange);
  viewport.addEventListener("scroll", onViewportChange);
  // фокус поля пришёл и ушёл: клавиатура поднимается и опускается с ним
  document.addEventListener("focusin", measure);
  document.addEventListener("focusout", measure);
  // поворот и ресайз окна: другая единица масштаба и естественная высота
  window.addEventListener("resize", measure);

  return () => {
    window.clearTimeout(settleTimer);
    viewport.removeEventListener("resize", onViewportChange);
    viewport.removeEventListener("scroll", onViewportChange);
    document.removeEventListener("focusin", measure);
    document.removeEventListener("focusout", measure);
    window.removeEventListener("resize", measure);
  };
}
