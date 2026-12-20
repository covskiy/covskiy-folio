// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lowerChatWindow, raiseChatWindow, restoreChatWindow } from "./chat-window-motion";

/** Движение шторки проверяем на подменённом GSAP: jsdom не анимирует, но
    порядок и стартовые значения — контракт инвариантов I24/I25. */
const gsapMock = vi.hoisted(() => {
  const timeline = {
    fromTo: vi.fn(),
    to: vi.fn(),
    kill: vi.fn(),
  };
  return {
    timeline: vi.fn((_vars?: { onComplete: () => void }) => timeline),
    set: vi.fn(),
    getProperty: vi.fn(() => 0),
    registerPlugin: vi.fn(),
    timelineMock: timeline,
  };
});

vi.mock("gsap", () => ({ default: gsapMock }));
vi.mock("gsap/MorphSVGPlugin", () => ({ MorphSVGPlugin: {} }));

let windowEl: HTMLElement;

const box = (top: number, height: number): void => {
  Object.defineProperty(windowEl, "offsetHeight", { value: height, configurable: true });
  vi.spyOn(windowEl, "getBoundingClientRect").mockReturnValue({
    top,
    bottom: top + height,
    left: 0,
    right: 390,
    width: 390,
    height,
  } as DOMRect);
};

beforeEach(() => {
  document.body.innerHTML = "";
  windowEl = document.createElement("section");
  windowEl.innerHTML = `
    <div data-chat-window-head>
      <svg data-chat-window-glyph><path></path></svg>
      <span class="chat-window-title"></span>
      <span class="chat-window-actions"></span>
    </div>
    <div data-chat-window-body></div>`;
  document.body.append(windowEl);
  box(0, 844);
  vi.clearAllMocks();
  gsapMock.timeline.mockImplementation(() => gsapMock.timelineMock);
  gsapMock.timelineMock.fromTo.mockReturnValue(gsapMock.timelineMock);
  gsapMock.timelineMock.to.mockReturnValue(gsapMock.timelineMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("raiseChatWindow — подъём шторки", () => {
  it("первый кадр ставится синхронно: окно на свою высоту ниже кромки", () => {
    raiseChatWindow(windowEl);

    const [target, from, to] = gsapMock.timelineMock.fromTo.mock.calls[0];
    expect(target).toBe(windowEl);
    expect(from).toEqual({ y: 844 });
    expect(to).toMatchObject({ y: 0, duration: 0.45, ease: "power3.out" });
  });

  it("шапка подъезжает следом, не отдельно от коробки", () => {
    raiseChatWindow(windowEl);

    const cells = gsapMock.timelineMock.fromTo.mock.calls[1]?.[0];
    expect(cells).toHaveLength(3);
    expect(gsapMock.timelineMock.fromTo.mock.calls[1]?.[3]).toBeCloseTo(0.1575, 4);
  });

  it("reduced-motion — конечное состояние сразу, без таймлайна", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true })),
    );

    raiseChatWindow(windowEl);

    expect(gsapMock.timeline).not.toHaveBeenCalled();
    expect(gsapMock.set).toHaveBeenCalled();
  });
});

describe("lowerChatWindow — опускание шторки", () => {
  it("дистанция считается по layout-вьюпорту, не по урезанной клавиатурой коробке", () => {
    box(-300, 544);

    lowerChatWindow(windowEl, () => {});

    const [, to] = gsapMock.timelineMock.to.mock.calls[0];
    // innerHeight 768 (jsdom) − (−300) = 1068 > урезанной высоты 544
    expect(to).toMatchObject({ y: 1068, duration: 0.35 });
  });

  it("по концу снимает inline и вызывает колбэк", () => {
    let done = false;
    lowerChatWindow(windowEl, () => {
      done = true;
    });
    const options = gsapMock.timeline.mock.calls[0][0] as { onComplete: () => void };

    options.onComplete();

    expect(done).toBe(true);
    expect(gsapMock.set).toHaveBeenCalled();
  });

  it("reduced-motion — колбэк сразу, без таймлайна", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true })),
    );
    let done = false;

    lowerChatWindow(windowEl, () => {
      done = true;
    });

    expect(done).toBe(true);
    expect(gsapMock.timeline).not.toHaveBeenCalled();
  });
});

describe("restoreChatWindow — отмена свайпа", () => {
  beforeEach(() => gsapMock.getProperty.mockReturnValue(120));
  afterEach(() => gsapMock.getProperty.mockReturnValue(0));

  it("пустой свайп не создаёт твин — не сбивает translate клавиатуры", () => {
    gsapMock.getProperty.mockReturnValue(0);
    restoreChatWindow(windowEl);

    expect(gsapMock.timeline).not.toHaveBeenCalled();
  });

  it("возвращает y к нулю и снимает inline по концу", () => {
    restoreChatWindow(windowEl);

    const [, to] = gsapMock.timelineMock.to.mock.calls[0];
    expect(to).toMatchObject({ y: 0, duration: 0.2 });
  });

  it("новое действие убивает предыдущий таймлайн", () => {
    raiseChatWindow(windowEl);
    raiseChatWindow(windowEl);

    expect(gsapMock.timelineMock.kill).toHaveBeenCalledTimes(1);
  });
});
