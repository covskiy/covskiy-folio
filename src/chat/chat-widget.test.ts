// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountChatWidget } from "./chat-widget";
import { CHAT_INVITE_ICON_HEAD, CHAT_INVITE_ICON_VIEWBOX } from "./chat-invite-icon";

/** Чат-виджет: два opener'а одного окна, общий setOpened/lastOpener,
    aria-expanded, возврат фокуса, preventScroll. Без сети: бутстрап
    fetch падает в пустые чипсы (fetchChatBootstrap не бросает). */

let teardown: (() => void) | null = null;

beforeEach(() => {
  document.body.innerHTML = "";
  teardown = mountChatWidget();
});

afterEach(() => {
  teardown?.();
  teardown = null;
  vi.restoreAllMocks();
});

const toggleEl = (): HTMLButtonElement =>
  document.querySelector<HTMLButtonElement>(".chat__toggle")!;
const inviteEl = (): HTMLButtonElement =>
  document.querySelector<HTMLButtonElement>(".chat-invite-button")!;
const panelEl = (): HTMLElement => document.querySelector<HTMLElement>("#chat-panel")!;
const inputEl = (): HTMLInputElement => document.querySelector<HTMLInputElement>(".chat__input")!;
const closeEl = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>(".chat__close")!;

const pressEscape = (): void => {
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
};

describe("триггер-приглашение (.chat-invite)", () => {
  it("вставлено соседом .chat; кнопка с aria-label/aria-expanded/aria-controls", () => {
    const chat = document.querySelector<HTMLElement>(".chat")!;
    const inviteRoot = document.querySelector<HTMLElement>("[data-chat-invite].chat-invite")!;
    expect(inviteRoot).not.toBeNull();
    expect(chat.nextElementSibling).toBe(inviteRoot);

    const button = inviteEl();
    expect(button.type).toBe("button");
    expect(button.getAttribute("aria-label")).toBe("Нейросправка");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe("chat-panel");
  });

  it("пять слоёв темы: подпись и глиф в каждом; кроме базы aria-hidden", () => {
    const layers = [...document.querySelectorAll<HTMLElement>(".chat-invite-layer")];
    expect(layers).toHaveLength(5);
    for (const layer of layers) {
      expect(layer.querySelector(".chat-invite-label")?.textContent?.trim()).toBe("Нейросправка");
      const icon = layer.querySelector(".chat-invite-icon");
      expect(icon?.getAttribute("viewBox")).toBe(CHAT_INVITE_ICON_VIEWBOX);
      // data-хук для hover-морфа (chat-invite.ts), класс — только стили
      expect(icon?.getAttribute("data-chat-invite-icon")).not.toBeNull();
      expect(icon?.querySelector("path")?.getAttribute("d")).toBe(CHAT_INVITE_ICON_HEAD);
    }
    // база видна; все слои, кроме базы, — только краска под aria-hidden
    expect(layers[0]?.getAttribute("aria-hidden")).not.toBe("true");
    for (const layer of layers.slice(1)) {
      expect(layer.getAttribute("aria-hidden")).toBe("true");
    }
  });
});

describe("setOpened — одно окно, два opener'а", () => {
  it("id=chat-panel; aria-expanded на двух кнопках синхронно", () => {
    expect(panelEl().id).toBe("chat-panel");
    expect(toggleEl().getAttribute("aria-controls")).toBe("chat-panel");

    inviteEl().click();
    expect(panelEl().hidden).toBe(false);
    expect(inviteEl().getAttribute("aria-expanded")).toBe("true");
    expect(toggleEl().getAttribute("aria-expanded")).toBe("true");

    pressEscape();
    expect(panelEl().hidden).toBe(true);
    expect(inviteEl().getAttribute("aria-expanded")).toBe("false");
    expect(toggleEl().getAttribute("aria-expanded")).toBe("false");
  });

  it("клик по триггеру только открывает: повторный клик не закрывает", () => {
    inviteEl().click();
    expect(panelEl().hidden).toBe(false);
    inviteEl().click();
    expect(panelEl().hidden).toBe(false);
    expect(inviteEl().getAttribute("aria-expanded")).toBe("true");
  });

  it("круглая кнопка остаётся переключателем; не монтируется второй чат", () => {
    expect(document.querySelectorAll(".chat")).toHaveLength(1);
    expect(document.querySelectorAll("#chat-panel")).toHaveLength(1);

    toggleEl().click();
    expect(panelEl().hidden).toBe(false);
    expect(panelEl().id).toBe("chat-panel");

    // клик по круглой кнопке открывает/закрывает ту же панель
    toggleEl().click();
    expect(panelEl().hidden).toBe(true);
  });

  it("клик по круглой кнопке открывает ту же панель, открытая по триггеру", () => {
    inviteEl().click();
    expect(panelEl().hidden).toBe(false);
    // клик по круглой кнопке при открытом — закрывает (переключатель),
    // но это та же панель, не вторая
    toggleEl().click();
    expect(panelEl().hidden).toBe(true);
  });

  it("открытие: inputEl.focus({ preventScroll: true })", () => {
    const inputFocus = vi.spyOn(inputEl(), "focus");

    inviteEl().click();

    expect(inputFocus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("Escape закрывает; фокус возвращается opener'у с preventScroll (триггер)", () => {
    const inviteFocus = vi.spyOn(inviteEl(), "focus");
    const toggleFocus = vi.spyOn(toggleEl(), "focus");

    inviteEl().click();
    pressEscape();

    expect(panelEl().hidden).toBe(true);
    expect(inviteFocus).toHaveBeenCalledWith({ preventScroll: true });
    expect(toggleFocus).not.toHaveBeenCalled();
  });

  it("закрытие ✕ возвращает фокус тому opener'у, которым открывали", () => {
    const inviteFocus = vi.spyOn(inviteEl(), "focus");

    inviteEl().click();
    closeEl().click();

    expect(panelEl().hidden).toBe(true);
    expect(inviteFocus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("открытие круглой кнопкой; закрытие Escape возвращает фокус ей", () => {
    const toggleFocus = vi.spyOn(toggleEl(), "focus");
    const inviteFocus = vi.spyOn(inviteEl(), "focus");

    toggleEl().click();
    pressEscape();

    expect(toggleFocus).toHaveBeenCalledWith({ preventScroll: true });
    expect(inviteFocus).not.toHaveBeenCalled();
  });

  it("закрытие круглой кнопкой после открытия триггером возвращает фокус триггеру", () => {
    const inviteFocus = vi.spyOn(inviteEl(), "focus");

    inviteEl().click();
    // круглая кнопка — закрытие (toggle), не открытие нового
    toggleEl().click();

    expect(panelEl().hidden).toBe(true);
    expect(inviteFocus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("Escape при закрытом окне ничего не делает", () => {
    const inviteFocus = vi.spyOn(inviteEl(), "focus");
    const toggleFocus = vi.spyOn(toggleEl(), "focus");

    pressEscape();

    expect(panelEl().hidden).toBe(true);
    expect(inviteFocus).not.toHaveBeenCalled();
    expect(toggleFocus).not.toHaveBeenCalled();
  });
});
