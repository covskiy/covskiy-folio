// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_KEYBOARD_LIFT,
  CHAT_WINDOW_H_UNITS,
  CHAT_WINDOW_HEIGHT,
  clearChatKeyboard,
  fitWindowHeight,
  KEYBOARD_SETTLE_MS,
  initChatKeyboard,
  keyboardLift,
  keyboardShown,
  setChatKeyboard,
  visibleKeyboardHeight,
  type ChatKeyboardGeometry,
  type ChatKeyboardState,
  type ViewportFrame,
} from "./chat-keyboard";

/** Экранная клавиатура в jsdom: visualViewport — заглушка-EventTarget, её
    числа задаёт кейс. innerHeight 768 — планшет 1024×768 в ландшафте
    (innerWidth в jsdom 1024): единица масштаба 1024/144, окно 52u ≈ 369.78,
    воздух 2.4u ≈ 17.07, минимум 17.6u ≈ 125.16. */
const viewport = Object.assign(new EventTarget(), { height: 768, offsetTop: 0, scale: 1 });
Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
Object.defineProperty(window, "innerHeight", { value: 768, configurable: true });

const frame = (patch: Partial<ViewportFrame> = {}): ViewportFrame => ({
  innerHeight: 768,
  height: 468,
  offsetTop: 0,
  scale: 1,
  ...patch,
});

describe("keyboardLift — поле в фокусе", () => {
  it("клавиатура 300px — подъём 300", () => {
    expect(keyboardLift(frame(), true)).toBe(300);
  });

  it("Safari сдвинул видимую область вниз — сдвиг вычитается", () => {
    expect(keyboardLift(frame({ height: 428, offsetTop: 40 }), true)).toBe(300);
  });

  it("перекрытие ниже порога — не клавиатура", () => {
    expect(keyboardLift(frame({ height: 728 }), true)).toBe(0);
  });

  it("Android прокрутил вьюпорт: высота сжалась, перекрытие мало — клавиатура всё равно есть", () => {
    const android = frame({ innerHeight: 711, height: 345, offsetTop: 302 });
    expect(keyboardShown(android, true)).toBe(true);
    // 711 − 345 − 302 = 64: раньше это было ниже порога 80 и подъём не применялся
    expect(keyboardLift(android, true)).toBe(64);
  });

  it("видимая область выше layout-вьюпорта — ноль, не отрицательное", () => {
    expect(keyboardLift(frame({ height: 800 }), true)).toBe(0);
  });

  it("дробное перекрытие округляется до целого пикселя", () => {
    expect(keyboardLift(frame({ height: 467.6 }), true)).toBe(300);
  });
});

describe("keyboardLift — поле не в фокусе или страница масштабирована", () => {
  it("клавиатура числится, но поле не в фокусе — 0", () => {
    expect(keyboardLift(frame(), false)).toBe(0);
  });

  it("щипок: маленькая видимая область — не клавиатура", () => {
    expect(keyboardLift(frame({ height: 384, scale: 2 }), true)).toBe(0);
  });
});

describe("visibleKeyboardHeight — адресная строка появилась вместе с клавиатурой", () => {
  it("без smallHeight — десктоп и старый движок: видимая высота не меняется", () => {
    expect(visibleKeyboardHeight(frame({ height: 402 }))).toBe(402);
  });

  it("innerHeight 768, 100svh 711 — вычитаем 57px полосы", () => {
    expect(visibleKeyboardHeight(frame({ innerHeight: 768, height: 402 }), 711)).toBe(345);
  });

  it("видимая область меньше полосы — ноль, не отрицательное", () => {
    expect(visibleKeyboardHeight(frame({ innerHeight: 768, height: 30 }), 711)).toBe(0);
  });

  it("панель скрыта — разницы нет", () => {
    expect(visibleKeyboardHeight(frame({ innerHeight: 768, height: 402 }), 768)).toBe(402);
  });
});

describe("fitWindowHeight — высота окна над клавиатурой", () => {
  const natural = 369.78;
  const gap = 17.07;
  const min = 125.16;

  it("помещается с воздухом — своя", () => {
    expect(fitWindowHeight(natural, 500, gap, min)).toBe(natural);
  });

  it("не помещается — сколько есть над клавиатурой", () => {
    expect(fitWindowHeight(natural, 350, gap, min)).toBeCloseTo(332.93, 2);
  });

  it("щели меньше минимума — минимум: шапка с кнопками и поле остаются", () => {
    expect(fitWindowHeight(natural, 120, gap, min)).toBe(min);
  });
});

describe("переменные окна", () => {
  it("подъём и высота записываются, нули снимаются", () => {
    const el = document.createElement("div");

    setChatKeyboard(el, { lift: 300, height: 330 });
    expect(el.style.getPropertyValue(CHAT_KEYBOARD_LIFT)).toBe("300px");
    expect(el.style.getPropertyValue(CHAT_WINDOW_HEIGHT)).toBe("330px");

    clearChatKeyboard(el);
    expect(el.style.getPropertyValue(CHAT_KEYBOARD_LIFT)).toBe("");
    expect(el.style.getPropertyValue(CHAT_WINDOW_HEIGHT)).toBe("");
  });

  it("высота окна — зеркало CSS: юниты в JS равны юнитам в --chat-window-h", () => {
    const css = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), "chat-window.css"),
      "utf8",
    );

    expect(css).toMatch(
      new RegExp(`--chat-window-h: calc\\(${CHAT_WINDOW_H_UNITS} \\* var\\(--scale\\)\\)`),
    );
  });
});

describe("initChatKeyboard — события вьюпорта и фокуса", () => {
  let input: HTMLInputElement;
  let isActive = true;
  const onApply = vi.fn<(state: ChatKeyboardState) => void>();
  let teardown: () => void = () => {};

  /** Клавиатура высотой 768 − height; замер отложен до тишины. */
  const keyboard = (height: number): void => {
    viewport.height = height;
    viewport.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(KEYBOARD_SETTLE_MS + 1);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    input = document.createElement("input");
    document.body.append(input);
    viewport.height = 768;
    viewport.offsetTop = 0;
    viewport.scale = 1;
    onApply.mockReset();
    isActive = true;
    teardown = initChatKeyboard(input, { isActive: () => isActive, onApply });
  });

  afterEach(() => {
    input.blur();
    teardown();
    vi.useRealTimers();
  });

  it("поле в фокусе и клавиатура поднялась — окно поднято, высота своя", () => {
    input.focus();
    keyboard(468);

    expect(onApply).toHaveBeenCalledExactlyOnceWith({ lift: 300, height: null });
  });

  it("над клавиатурой не помещается — высота урезана", () => {
    input.focus();
    keyboard(350);

    const state = onApply.mock.lastCall?.[0];
    expect(state?.lift).toBe(418);
    expect(state?.height).toBeCloseTo(332.93, 2);
  });

  it("те же числа вторым событием — применяется один раз", () => {
    input.focus();
    keyboard(468);
    viewport.dispatchEvent(new Event("scroll"));

    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("фокус ушёл — окно на месте", () => {
    input.focus();
    keyboard(468);
    input.blur();

    expect(onApply).toHaveBeenLastCalledWith({ lift: 0, height: null });
  });

  it("клавиатуры нет — ничего не применяется", () => {
    input.focus();
    keyboard(768);

    expect(onApply).not.toHaveBeenCalled();
  });

  it("щипок во время набора — пересчёта нет", () => {
    input.focus();
    keyboard(468);
    onApply.mockClear();
    viewport.scale = 2;
    keyboard(384);

    expect(onApply).not.toHaveBeenCalled();
  });

  it("окно закрыто — события молчат, состояние сброшено", () => {
    input.focus();
    keyboard(468);
    onApply.mockClear();
    isActive = false;
    viewport.dispatchEvent(new Event("resize"));
    isActive = true;
    keyboard(468);

    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("teardown снимает слушатели", () => {
    teardown();
    input.focus();
    keyboard(468);

    expect(onApply).not.toHaveBeenCalled();
  });

  it("visualViewport нет — пустой teardown", () => {
    Object.defineProperty(window, "visualViewport", { value: undefined, configurable: true });
    const off = initChatKeyboard(input, { isActive: () => true, onApply });

    expect(() => off()).not.toThrow();
    Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
  });
});

describe("initChatKeyboard — геометрия из CSS (mobile)", () => {
  const baseGeometry: ChatKeyboardGeometry = { natural: 844, gap: 24, min: 192 };
  let geometry: ChatKeyboardGeometry;
  let input: HTMLInputElement;
  let onApply: ReturnType<typeof vi.fn<(state: ChatKeyboardState) => void>>;
  let teardown: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    geometry = { ...baseGeometry };
    document.body.innerHTML = "";
    input = document.createElement("input");
    document.body.append(input);
    viewport.height = 768;
    viewport.offsetTop = 0;
    viewport.scale = 1;
    onApply = vi.fn();
    teardown = initChatKeyboard(input, {
      isActive: () => true,
      onApply,
      geometry: () => geometry,
    });
  });

  afterEach(() => {
    input.blur();
    teardown();
    vi.useRealTimers();
  });

  it("свои natural/gap/min идут в расчёт урезанной высоты", () => {
    input.focus();
    viewport.height = 544;
    viewport.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(KEYBOARD_SETTLE_MS + 1);

    // 768 − 544 = 224 подъём; 544 − 24 = 520 урезанная высота (не 52u)
    expect(onApply).toHaveBeenCalledExactlyOnceWith({ lift: 224, height: 520 });
  });

  it("фокус без клавиатуры высоту не режет", () => {
    input.focus();

    expect(onApply).not.toHaveBeenCalled();
  });

  it("адресная строка вышла вместе с клавиатурой — подъём и высота считаются по 100dvh", () => {
    // Android: innerHeight и vv.height остались от скрытой панели (768/402),
    // а 100svh до фокуса была 711. Без поправки — { lift: 64, height: 402 } —
    // форма садилась на 57px ниже, под клавиатуру.
    geometry = { natural: 711, gap: 0, min: 177, smallHeight: 711 };
    input.focus();
    viewport.height = 402;
    viewport.offsetTop = 302;
    viewport.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(KEYBOARD_SETTLE_MS + 1);

    expect(onApply).toHaveBeenCalledExactlyOnceWith({ lift: 121, height: 345 });
  });
});
