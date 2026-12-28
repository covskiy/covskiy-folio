// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FAQ_WINDOW_ID,
  initFaqInvite,
  type FaqWindowLoader,
  type FaqWindowModule,
} from "./chat-invite-mount";

/** Плашка-приглашение и запуск окна ленивым чанком: до клика загрузчик не
    зовётся, клик грузит окно один раз, пока чанк в пути — aria-busy; окно
    открывается по приходе чанка, повторные открытия — синхронно в клике.
    Модуль окна — фейк с отложенным обещанием (само окно — chat-window.test.ts). */

const deferred = <T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
} => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const fakeWindow = (): FaqWindowModule =>
  ({
    openFaqWindow: vi.fn(),
    destroyFaqWindow: vi.fn(),
  }) as unknown as FaqWindowModule;

let teardown: (() => void) | null = null;

beforeEach(() => {
  document.body.innerHTML = '<div class="faq-invite" data-faq-invite>Нейросправка</div>';
});

afterEach(() => {
  teardown?.();
  teardown = null;
  vi.restoreAllMocks();
});

const inviteButton = (): HTMLElement => document.querySelector<HTMLElement>(".faq-invite-button")!;
const inviteEl = (): HTMLElement => document.querySelector<HTMLElement>("[data-faq-invite]")!;

describe("initFaqInvite: загрузка окна по клику", () => {
  it("до клика загрузчик не зовётся, окна в DOM нет", () => {
    const load = vi.fn<FaqWindowLoader>(() => fakeWindow());

    teardown = initFaqInvite(load);

    expect(load).not.toHaveBeenCalled();
    expect(document.querySelector(`#${FAQ_WINDOW_ID}`)).toBeNull();
  });

  it("первый клик запускает загрузку и ставит aria-busy; окно не открывается до прихода чанка", async () => {
    const chunk = deferred<FaqWindowModule>();
    const load = vi.fn<FaqWindowLoader>(() => chunk.promise);
    teardown = initFaqInvite(load);

    inviteButton().click();

    expect(load).toHaveBeenCalledTimes(1);
    expect(inviteButton().getAttribute("aria-busy")).toBe("true");

    const api = fakeWindow();
    chunk.resolve(api);
    await vi.waitFor(() => expect(api.openFaqWindow).toHaveBeenCalledTimes(1));
    expect(api.openFaqWindow).toHaveBeenCalledWith(inviteEl(), inviteButton());
    expect(inviteButton().hasAttribute("aria-busy")).toBe(false);
  });

  it("пока чанк в пути, повторные клики не дублируют загрузку; окно откроется один раз", async () => {
    const chunk = deferred<FaqWindowModule>();
    const load = vi.fn<FaqWindowLoader>(() => chunk.promise);
    teardown = initFaqInvite(load);
    inviteButton().click();
    inviteButton().click();
    inviteButton().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    const api = fakeWindow();
    chunk.resolve(api);
    await vi.waitFor(() => expect(api.openFaqWindow).toHaveBeenCalledTimes(1));

    expect(load).toHaveBeenCalledTimes(1);
    expect(api.openFaqWindow).toHaveBeenCalledTimes(1);
  });

  it("после прихода чанка клик открывает окно синхронно, без новой загрузки", async () => {
    const chunk = deferred<FaqWindowModule>();
    const load = vi.fn<FaqWindowLoader>(() => chunk.promise);
    teardown = initFaqInvite(load);
    inviteButton().click();
    const api = fakeWindow();
    chunk.resolve(api);
    await vi.waitFor(() => expect(api.openFaqWindow).toHaveBeenCalledTimes(1));
    vi.mocked(api.openFaqWindow).mockClear();

    inviteButton().click();

    expect(api.openFaqWindow).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("загрузчик, вернувший модуль сразу, открывает окно синхронно в клике", () => {
    const api = fakeWindow();
    teardown = initFaqInvite(() => api);

    inviteButton().click();

    expect(api.openFaqWindow).toHaveBeenCalledTimes(1);
    expect(inviteButton().hasAttribute("aria-busy")).toBe(false);
  });

  it("чанк не пришёл: ошибка в консоль, aria-busy снят, следующий клик пробует снова", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const first = deferred<FaqWindowModule>();
    const api = fakeWindow();
    // Первый вызов — сорванная загрузка, дальше — модуль сразу.
    let attempts = 0;
    const load = vi.fn<FaqWindowLoader>(() => (attempts++ === 0 ? first.promise : api));
    teardown = initFaqInvite(load);
    inviteButton().click();

    first.reject(new Error("chunk failed"));
    await vi.waitFor(() => expect(inviteButton().hasAttribute("aria-busy")).toBe(false));

    expect(error).toHaveBeenCalledTimes(1);
    expect(api.openFaqWindow).not.toHaveBeenCalled();

    inviteButton().click();
    expect(api.openFaqWindow).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("teardown до прихода чанка — опоздавший чанк окно не откроет", async () => {
    const chunk = deferred<FaqWindowModule>();
    teardown = initFaqInvite(() => chunk.promise);
    inviteButton().click();
    teardown();
    teardown = null;
    const api = fakeWindow();

    chunk.resolve(api);
    await chunk.promise;
    await Promise.resolve();

    expect(api.openFaqWindow).not.toHaveBeenCalled();
  });

  it("teardown после открытия разбирает окно; повторный клик больше ничего не делает", async () => {
    const api = fakeWindow();
    teardown = initFaqInvite(() => api);
    inviteButton().click();
    expect(api.openFaqWindow).toHaveBeenCalledTimes(1);

    teardown?.();
    teardown = null;
    inviteButton().click();

    expect(api.destroyFaqWindow).toHaveBeenCalledTimes(1);
    expect(api.openFaqWindow).toHaveBeenCalledTimes(1);
  });

  it("без приглашения в разметке — ничего не делает", () => {
    document.body.innerHTML = "";
    const load = vi.fn<FaqWindowLoader>(() => fakeWindow());

    expect(() => {
      teardown = initFaqInvite(load);
    }).not.toThrow();
    expect(load).not.toHaveBeenCalled();
  });
});
