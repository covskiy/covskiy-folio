// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initChatRail, scrollToLogEnd, stopLogScroll } from "./chat-log-motion";

/** jsdom не анимирует: проверяем контракт твина догона и его отмены вводом —
    инерция пальца не должна спорить с GSAP (дерганый «отскок» ленты). */
const gsapMock = vi.hoisted(() => {
  const tween = { kill: vi.fn() };
  return {
    to: vi.fn(() => tween),
    set: vi.fn(),
    killTweensOf: vi.fn(),
    quickTo: vi.fn(() => Object.assign(vi.fn(), { tween: { kill: vi.fn() } })),
    registerPlugin: vi.fn(),
    tweenMock: tween,
  };
});

vi.mock("gsap", () => ({ default: gsapMock }));
vi.mock("gsap/SplitText", () => ({ SplitText: { create: vi.fn() } }));

let log: HTMLElement;
let teardown: () => void;

beforeEach(() => {
  document.body.innerHTML = `
    <div class="chat-window-log-frame">
      <div data-chat-window-log></div>
      <div data-chat-window-rail></div>
      <div data-chat-window-rail-thumb></div>
    </div>`;
  log = document.querySelector<HTMLElement>("[data-chat-window-log]")!;
  Object.defineProperties(log, {
    scrollHeight: { value: 800, configurable: true },
    clientHeight: { value: 400, configurable: true },
    scrollTop: { value: 0, writable: true, configurable: true },
  });
  vi.spyOn(log, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false })),
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      disconnect(): void {}
    },
  );
  vi.clearAllMocks();
  gsapMock.to.mockReturnValue(gsapMock.tweenMock);
  teardown = initChatRail(log);
});

afterEach(() => {
  teardown();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("догон ленты", () => {
  it("создаёт один твин scrollTop до конца", () => {
    scrollToLogEnd(log);

    expect(gsapMock.to).toHaveBeenCalledWith(
      log,
      expect.objectContaining({ scrollTop: 400, duration: 0.4, ease: "power3.out" }),
    );
  });

  it("новый догон убивает предыдущий", () => {
    scrollToLogEnd(log);
    const first = gsapMock.tweenMock;
    scrollToLogEnd(log);

    expect(first.kill).toHaveBeenCalledTimes(1);
  });

  it("pointerdown в ленте отменяет догон — палец перехватывает scrollTop", () => {
    scrollToLogEnd(log);
    log.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    expect(gsapMock.tweenMock.kill).toHaveBeenCalledTimes(1);
  });

  it("touchstart и колесо тоже отменяют догон", () => {
    scrollToLogEnd(log);
    log.dispatchEvent(new Event("touchstart", { bubbles: true }));
    scrollToLogEnd(log);
    log.dispatchEvent(new Event("wheel", { bubbles: true }));

    expect(gsapMock.tweenMock.kill).toHaveBeenCalledTimes(2);
  });

  it("stopLogScroll после отмены не мешает следующему догону", () => {
    scrollToLogEnd(log);
    stopLogScroll(log);
    gsapMock.to.mockClear();
    scrollToLogEnd(log);

    expect(gsapMock.to).toHaveBeenCalledTimes(1);
  });
});
