// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { onScrollLockChange, setScrollLocked } from "./scroll-lock";

afterEach(() => {
  setScrollLocked(false, "legacy");
  setScrollLocked(false, "chat");
  document.documentElement.removeAttribute("style");
  document.body.removeAttribute("style");
});

describe("замок скролла", () => {
  it("чужой unlock не снимает замок чата", () => {
    const listener = vi.fn();
    const off = onScrollLockChange(listener);

    setScrollLocked(true, "chat");
    setScrollLocked(true, "legacy");
    setScrollLocked(false, "legacy");

    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(listener).toHaveBeenCalledTimes(1); // только первое включение
    off();
  });

  it("последний владелец снимает замок", () => {
    setScrollLocked(true, "chat");
    setScrollLocked(true, "legacy");
    setScrollLocked(false, "chat");
    expect(document.documentElement.style.overflow).toBe("hidden");

    setScrollLocked(false, "legacy");
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.documentElement.style.overscrollBehavior).toBe("");
  });

  it("повторное включение того же владельца не шлёт событие", () => {
    const listener = vi.fn();
    const off = onScrollLockChange(listener);
    setScrollLocked(true, "chat");
    setScrollLocked(true, "chat");
    expect(listener).toHaveBeenCalledTimes(1);
    off();
  });
});
