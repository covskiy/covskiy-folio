// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatAnchor } from "./chat-window-motion";
import { HELP_TEXT_WEBCHAT_FALLBACK } from "../../bot/brain/help.js";
import { KEYBOARD_SETTLE_MS } from "./chat-keyboard";
import { initFaqInvite } from "./chat-invite-mount";
import * as windowModule from "./chat-window";
import { isInFrame, isLogAtEnd, layerReveal, topLayerIndex } from "./chat-window";
import {
  CHAT_INVITE_ICON_CHAT,
  CHAT_INVITE_ICON_HEAD,
  CHAT_INVITE_ICON_VIEWBOX,
} from "./chat-invite-icon";

/** Окно справки — причал плашки. Секция монтируется лениво: в HTML лежит только
    приглашение, окно и поле появляются по первому клику. В этих тестах модуль
    окна передаётся плашке сразу (загрузчик без обещания) — проверяется само
    окно; путь ленивой загрузки — chat-invite-mount.test.ts. Движение подменяется:
    GSAP в jsdom не гоняем (docs/shared/testing.md §1), фейк сворачивания вызывает
    onComplete синхронно. Сеть — заглушка fetch. */

const motion = vi.hoisted(() => ({
  finish: vi.fn(),
  unfold: vi.fn<(windowEl: HTMLElement, anchor: ChatAnchor) => void>(),
  fold: vi.fn<(windowEl: HTMLElement, anchor: ChatAnchor, onComplete: () => void) => void>(),
  raise: vi.fn<(windowEl: HTMLElement) => void>(),
  lower: vi.fn<(windowEl: HTMLElement, onComplete: () => void) => void>(),
  drag: vi.fn<(windowEl: HTMLElement, y: number) => void>(),
  restore: vi.fn<(windowEl: HTMLElement) => void>(),
  kill: vi.fn(),
}));

vi.mock("./chat-window-motion", () => ({
  dragChatWindow: motion.drag,
  finishChatWindowMotion: motion.finish,
  foldChatWindow: motion.fold,
  killChatWindowMotion: motion.kill,
  lowerChatWindow: motion.lower,
  raiseChatWindow: motion.raise,
  restoreChatWindow: motion.restore,
  unfoldChatWindow: motion.unfold,
}));

/** Движение диалога — та же подмена: фейк сброса ленты вызывает его колбэк
    синхронно, завершение линии ожидания — шпион. */
const logMotion = vi.hoisted(() => ({
  clear: vi.fn<(log: HTMLElement, onCleared: () => void) => void>(),
  enterChips: vi.fn(),
  enterUser: vi.fn(),
  initRail: vi.fn<(log: HTMLElement) => () => void>(),
  teardownRail: vi.fn(),
  kill: vi.fn(),
  pulseSend: vi.fn(),
  reveal: vi.fn(),
  scroll: vi.fn<(log: HTMLElement) => void>(),
  spin: vi.fn(),
  progress: vi.fn<(line: HTMLElement) => () => void>(),
  finish: vi.fn(),
  sync: vi.fn(),
}));

vi.mock("./chat-log-motion", () => ({
  clearChatLog: logMotion.clear,
  enterChips: logMotion.enterChips,
  enterUserMessage: logMotion.enterUser,
  initChatRail: logMotion.initRail,
  killChatLogMotion: logMotion.kill,
  pulseSendIcon: logMotion.pulseSend,
  revealAnswer: logMotion.reveal,
  scrollToLogEnd: logMotion.scroll,
  spinActionIcon: logMotion.spin,
  startChatProgress: logMotion.progress,
  syncChatRail: logMotion.sync,
}));

/** Индикатор «печатает» показывается не меньше — зеркалит chat-window.ts. */
const MIN_TYPING_MS = 350;

const BOOTSTRAP = {
  chips: [{ title: "Стоимость" }, { title: "Сроки" }],
  help: "Текст помощи",
};

/** Ключ истории в sessionStorage — зеркалит faq-history.ts. */
const HISTORY_KEY = "faq-history";

const json = (body: unknown, ok = true): Response => ({ ok, json: async () => body }) as Response;

const fetchMock = vi.fn<typeof fetch>();

let teardown: (() => void) | null = null;

// jsdom не считает стили: тон слоёв плашки подменяется целиком
const computed = (clipPath: string, background: string): CSSStyleDeclaration =>
  ({
    clipPath,
    backgroundColor: background,
    color: "rgb(250, 249, 246)",
    // Observer при инициализации читает computed-свойства через GSAP
    getPropertyValue: () => "",
  }) as unknown as CSSStyleDeclaration;

const rectOf = (left: number): DOMRect =>
  ({ left, right: left + 180, top: 864, bottom: 900, width: 180, height: 36 }) as DOMRect;

beforeEach(() => {
  // Статическая разметка страницы: только приглашение. Окна, поля и кнопок
  // в DOM до первого клика нет — это и проверяет скрининг.
  document.body.innerHTML = '<div class="faq-invite" data-faq-invite>Нейросправка</div>';
  sessionStorage.clear();
  localStorage.clear();
  vi.spyOn(window, "getComputedStyle").mockImplementation(() =>
    computed("inset(0px 0px 0px 100%)", "rgb(28, 26, 24)"),
  );
  Object.defineProperty(document.documentElement, "clientWidth", {
    value: 1440,
    configurable: true,
  });
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(json(BOOTSTRAP));
  vi.stubGlobal("fetch", fetchMock);
  motion.finish.mockReset();
  motion.unfold.mockReset();
  motion.fold.mockReset();
  motion.raise.mockReset();
  motion.lower.mockReset();
  motion.drag.mockReset();
  motion.restore.mockReset();
  motion.kill.mockReset();
  finePointer = true;
  mobileChat = false;
  vi.spyOn(history, "pushState").mockImplementation(() => {});
  vi.spyOn(history, "back").mockImplementation(() => {});
  viewport.height = 768;
  viewport.offsetTop = 0;
  viewport.scale = 1;
  vi.stubGlobal("matchMedia", matchMedia);
  motion.fold.mockImplementation((_windowEl, _anchor, onComplete) => onComplete());
  motion.lower.mockImplementation((_windowEl, onComplete) => onComplete());
  for (const fn of Object.values(logMotion)) fn.mockReset();
  logMotion.clear.mockImplementation((_log, onCleared) => onCleared());
  logMotion.initRail.mockReturnValue(logMotion.teardownRail);
  logMotion.progress.mockImplementation(() => logMotion.finish);
  // Приглашение обогащается на page-ready — секция окна ещё не смонтирована.
  teardown = initFaqInvite(() => windowModule);
});

afterEach(() => {
  teardown?.();
  teardown = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const inviteEl = (): HTMLElement => document.querySelector<HTMLElement>("[data-faq-invite]")!;
const inviteButton = (): HTMLElement => document.querySelector<HTMLElement>(".faq-invite-button")!;
const windowEl = (): HTMLElement => document.querySelector<HTMLElement>("[data-faq-window]")!;
const backingEl = (): HTMLElement =>
  document.querySelector<HTMLElement>("[data-faq-window-backing]")!;
const inputEl = (): HTMLInputElement =>
  document.querySelector<HTMLInputElement>("[data-faq-window-input]")!;
const logEl = (): HTMLElement => document.querySelector<HTMLElement>("[data-faq-window-log]")!;
const closeEl = (): HTMLButtonElement =>
  document.querySelector<HTMLButtonElement>("[data-faq-window-close]")!;
const newEl = (): HTMLButtonElement =>
  document.querySelector<HTMLButtonElement>("[data-faq-window-new]")!;
const helpEl = (): HTMLButtonElement =>
  document.querySelector<HTMLButtonElement>("[data-faq-window-help]")!;

// индикатор «печатает» носит класс assistant — ответы без него
const messages = (role: "user" | "assistant"): NodeListOf<Element> =>
  document.querySelectorAll(`.faq-window-msg--${role}:not(.faq-window-msg--typing)`);

/** Отправка: поле без <form> — Enter отправляет, кнопка — по клику. */
const submit = (text: string): void => {
  inputEl().value = text;
  inputEl().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
};

const pressEscape = (): void => {
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
};

interface PostBody {
  text: string;
  history: Array<{ role: string; content: string }>;
}

const posts = (): PostBody[] =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === "POST")
    .map(([, init]) => JSON.parse(String(init?.body)) as PostBody);

/** Клик по приглашению: секция монтируется и открывается. */
const mount = (): void => {
  inviteButton().click();
};

/** Клик по приглашению плюс долетевший бутстрап — чипсы первого открытия. */
const openChat = async (): Promise<void> => {
  mount();
  await vi.waitFor(() => expect(document.querySelectorAll(".faq-window-chip")).toHaveLength(2));
};

/** jsdom не умеет matchMedia: запросы надо различать — стаб «всё равно
    finePointer» нечаянно включал бы мобильную ветку в тач-тестах. */
let finePointer = true;
let mobileChat = false;
const matchMedia = vi.fn((query: string) => ({
  matches:
    query === "(hover: hover) and (pointer: fine)"
      ? finePointer
      : query === "(max-width: 767px)"
        ? mobileChat
        : false,
  media: query,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
}));

/** Экранная клавиатура в jsdom — тот же рецепт, что chat-keyboard.test.ts. */
const viewport = Object.assign(new EventTarget(), { height: 768, offsetTop: 0, scale: 1 });
Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
Object.defineProperty(window, "innerHeight", { value: 768, configurable: true });

const keyboard = (height: number, offsetTop = 0): void => {
  viewport.height = height;
  viewport.offsetTop = offsetTop;
  viewport.dispatchEvent(new Event("resize"));
  // vv меняется пачками: модуль применяет состояние после тишины
  vi.advanceTimersByTime(KEYBOARD_SETTLE_MS + 1);
};

/** Метрики ленты задаёт кейс: jsdom не раскладывает. */
const logMetrics = (metrics: {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}): void => {
  for (const [key, value] of Object.entries(metrics)) {
    Object.defineProperty(logEl(), key, { value, configurable: true, writable: true });
  }
};

describe("приглашение и отложенный монтаж", () => {
  it("до клика в DOM только приглашение: окна, поля и кнопок нет", () => {
    expect(document.querySelector("[data-faq-window]")).toBeNull();
    expect(document.querySelector("[data-faq-window-input]")).toBeNull();
    expect(document.querySelector("[data-faq-window-send]")).toBeNull();
    expect(document.querySelector("form")).toBeNull();
    expect(document.querySelector("[data-faq-invite]")).not.toBeNull();
  });

  it("до клика сети нет: ни GET /api/faq, ни POST", () => {
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("приглашение — <div> с ролью кнопки, без type и без aria-expanded=true", () => {
    const button = inviteButton();

    expect(button.tagName).toBe("DIV");
    expect(button.getAttribute("role")).toBe("button");
    expect(button.getAttribute("tabindex")).toBe("0");
    expect(button.getAttribute("type")).toBeNull();
    expect(button.getAttribute("aria-label")).toBe("Нейросправка");
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("подпись приглашения — «Нейросправка»", () => {
    const labels = [...document.querySelectorAll(".faq-invite-label")];
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) {
      expect(label.textContent?.trim()).toBe("Нейросправка");
    }
  });

  it("пять слоёв темы: подпись и глиф в каждом; кроме базы aria-hidden", () => {
    const layers = [...document.querySelectorAll<HTMLElement>(".faq-invite-layer")];
    expect(layers).toHaveLength(5);
    for (const layer of layers) {
      expect(layer.querySelector(".faq-invite-label")?.textContent?.trim()).toBe("Нейросправка");
      const icon = layer.querySelector(".faq-invite-icon");
      expect(icon?.getAttribute("viewBox")).toBe(CHAT_INVITE_ICON_VIEWBOX);
      // data-хук для hover-морфа (chat-invite.ts), класс — только стили
      expect(icon?.getAttribute("data-faq-invite-icon")).not.toBeNull();
      expect(icon?.querySelector("path")?.getAttribute("d")).toBe(CHAT_INVITE_ICON_HEAD);
    }
    expect(layers[0]?.getAttribute("aria-hidden")).not.toBe("true");
    for (const layer of layers.slice(1)) {
      expect(layer.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("клик монтирует секцию: окно, лента, поле и кнопки", async () => {
    await openChat();

    expect(windowEl()).not.toBeNull();
    expect(logEl()).not.toBeNull();
    expect(inputEl()).not.toBeNull();
    expect(document.querySelector("[data-faq-window-send]")).not.toBeNull();
  });

  it("в смонтированной секции нет <form>, у поля нет name", async () => {
    await openChat();

    expect(windowEl().querySelector("form")).toBeNull();
    expect(inputEl().getAttribute("name")).toBeNull();
    expect(inputEl().getAttribute("type")).toBe("text");
    expect(document.querySelector("[data-faq-window-send]")?.getAttribute("type")).toBe("button");
  });

  it("повторный клик не пересоздаёт окно: тот же узел", async () => {
    await openChat();
    const first = windowEl();

    inviteButton().click();

    expect(windowEl()).toBe(first);
    expect(document.querySelectorAll("[data-faq-window]")).toHaveLength(1);
  });

  it("окно: глиф «окно чата» в шапке, у поля есть имя, лента — role=log", async () => {
    await openChat();

    expect(windowEl().querySelector("[data-faq-window-glyph] path")?.getAttribute("d")).toBe(
      CHAT_INVITE_ICON_CHAT,
    );
    expect(windowEl().getAttribute("aria-label")).toBe("Нейросправка");
    expect(inputEl().getAttribute("aria-label")).toBe("Вопрос");
    expect(inputEl().getAttribute("maxlength")).toBe("2000");
    expect(inputEl().getAttribute("enterkeyhint")).toBe("send");

    const log = windowEl().querySelector("[data-faq-window-log]");
    expect(log?.getAttribute("role")).toBe("log");
    expect(log?.getAttribute("aria-live")).toBe("polite");
  });

  it("линия ожидания и рельс позиции — декор: aria-hidden, JS найдёт их по data-*", async () => {
    await openChat();

    for (const hook of ["progress", "rail"]) {
      const el = windowEl().querySelector(`[data-faq-window-${hook}]`);
      expect(el, hook).not.toBeNull();
      expect(el?.getAttribute("aria-hidden"), hook).toBe("true");
    }
    // бегунок — внутри рельса, наследует его aria-hidden
    expect(
      windowEl().querySelector("[data-faq-window-rail] [data-faq-window-rail-thumb]"),
    ).not.toBeNull();
    // тело окна — содержимое, не декор; его двигает chat-window-motion.ts
    expect(windowEl().querySelector("[data-faq-window-body]")).not.toBeNull();
    // рельс лежит в рамке ленты, рядом с самой лентой — не внутри неё:
    // иначе он уезжал бы вместе с прокруткой
    expect(logEl().contains(windowEl().querySelector("[data-faq-window-rail]"))).toBe(false);
    expect(logEl().parentElement?.querySelector("[data-faq-window-rail]")).not.toBeNull();
    expect(logMotion.initRail).toHaveBeenCalledWith(logEl());
  });

  it("кнопки окна названы через aria-label, иконки — aria-hidden", async () => {
    await openChat();

    expect(helpEl().getAttribute("aria-label")).toBe("Помощь");
    expect(newEl().getAttribute("aria-label")).toBe("Новый диалог");
    expect(closeEl().getAttribute("aria-label")).toBe("Закрыть");
    expect(windowEl().querySelector("[data-faq-window-send]")?.getAttribute("aria-label")).toBe(
      "Отправить",
    );
    for (const icon of windowEl().querySelectorAll(".faq-window-icon")) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("приветствие ассистента — в ленте с монтажа", async () => {
    mount();

    expect(messages("assistant")).toHaveLength(1);
    expect(messages("user")).toHaveLength(0);
  });

  it("подложка и окно — последние дети body, подложка перед окном", async () => {
    await openChat();

    const children = [...document.body.children];
    expect(children.at(-2)).toBe(backingEl());
    expect(children.at(-1)).toBe(windowEl());
    expect(backingEl().hasAttribute("data-faq-keyboard")).toBe(false);
  });

  it("teardown снимает окно и подложку, приглащение остаётся", async () => {
    await openChat();
    const win = windowEl();

    teardown!();
    teardown = null;

    expect(document.querySelector("[data-faq-window]")).toBeNull();
    expect(document.querySelector("[data-faq-window-backing]")).toBeNull();
    expect(document.querySelector("[data-faq-invite]")).not.toBeNull();
    expect(motion.kill).toHaveBeenCalledTimes(1);
    expect(logMotion.kill).toHaveBeenCalledWith(win);
    expect(logMotion.teardownRail).toHaveBeenCalledTimes(1);
  });
});

describe("isInFrame — плашка целиком в кадре", () => {
  it("в кадре — истинен", () => {
    expect(isInFrame(rectOf(1070), 1440)).toBe(true);
  });

  it("правый край на кромке — ещё в кадре", () => {
    expect(isInFrame(rectOf(1260), 1440)).toBe(true);
  });

  it("за кромкой — ложен (Hero)", () => {
    expect(isInFrame(rectOf(1440), 1440)).toBe(false);
  });

  it("наполовину за кромкой — ложен (середина въезда)", () => {
    expect(isInFrame(rectOf(1300), 1440)).toBe(false);
  });

  it("нулевая ширина — ложен", () => {
    expect(isInFrame({ left: 0, right: 0, width: 0 }, 1440)).toBe(false);
  });
});

describe("layerReveal — доля раскрытия слоя темы", () => {
  it("проценты (Chrome): раскрытие — единица минус левое поле", () => {
    expect(layerReveal("inset(0% 0% 0% 40%)", 180)).toBeCloseTo(0.6);
  });

  it("пиксели (Firefox): поле делится на ширину слоя", () => {
    expect(layerReveal("inset(0px 0px 0px 90px)", 180)).toBeCloseTo(0.5);
  });

  it("закрытый слой, не-inset и нулевая ширина — 0", () => {
    expect(layerReveal("inset(0 0 0 100%)", 180)).toBe(0);
    expect(layerReveal("", 180)).toBe(0);
    expect(layerReveal("circle(50%)", 180)).toBe(0);
    expect(layerReveal("inset(0px)", 180)).toBe(0);
    expect(layerReveal("inset(0px 0px 0px 90px)", 0)).toBe(0);
  });

  it("поле больше ширины — не уходит в минус", () => {
    expect(layerReveal("inset(0% 0% 0% 140%)", 180)).toBe(0);
  });
});

describe("topLayerIndex — слой накрывающий центр плашки", () => {
  it("все закрыты — база", () => {
    expect(topLayerIndex([1, 0, 0, 0, 0])).toBe(0);
  });

  it("раскрыт больше половины — верхний раскрытый", () => {
    expect(topLayerIndex([1, 0.3, 0.7, 0, 0])).toBe(2);
  });

  it("ровно половина считается раскрытой", () => {
    expect(topLayerIndex([1, 0.5, 0, 0, 0])).toBe(1);
  });
});

describe("isLogAtEnd — лента у конца диалога", () => {
  // окно 400, диалог 1000
  const log = (scrollTop: number) => ({ scrollTop, clientHeight: 400, scrollHeight: 1000 });

  it("на конце — у конца", () => {
    expect(isLogAtEnd(log(600), 48)).toBe(true);
  });

  it("в пределах допуска — ещё у конца: твин догона мог не доехать", () => {
    expect(isLogAtEnd(log(560), 48)).toBe(true);
  });

  it("за допуском — читают историю, ленту не трогать", () => {
    expect(isLogAtEnd(log(500), 48)).toBe(false);
  });

  it("закрытое окно и пустая лента (нули) — у конца", () => {
    expect(isLogAtEnd({ scrollTop: 0, clientHeight: 0, scrollHeight: 0 }, 0)).toBe(true);
  });
});

describe("открытие — окно разворачивается из плашки", () => {
  it("клик по плашке: окно открыто, плашка скрыта", async () => {
    await openChat();

    expect(windowEl().hidden).toBe(false);
    expect(windowEl().hasAttribute("inert")).toBe(false);
    expect(inviteEl().hasAttribute("data-faq-open")).toBe(true);
    expect(inviteButton().getAttribute("aria-expanded")).toBe("true");
  });

  it("id окна уникальный, aria-controls плашки ведёт на него", async () => {
    await openChat();

    expect(windowEl().id).toBe("faq-window");
    expect(document.querySelectorAll("#faq-window")).toHaveLength(1);
    expect(inviteButton().getAttribute("aria-controls")).toBe("faq-window");
  });

  it("фокус уходит в поле с preventScroll", async () => {
    await openChat();
    pressEscape();
    const focus = vi.spyOn(inputEl(), "focus");

    inviteButton().click();

    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("разворачивание получает окно и снимок плашки: прямоугольник и тон верхнего слоя", async () => {
    vi.spyOn(inviteEl(), "getBoundingClientRect").mockReturnValue(rectOf(1070));
    // слой 2 (milk) раскрыт на 70% — тон берётся у него, не у базы
    vi.spyOn(window, "getComputedStyle").mockImplementation((el) => {
      if (!(el instanceof Element)) return computed("", "rgb(0, 0, 0)");
      if (el.matches(".faq-invite-layer:nth-child(3)")) {
        return computed("inset(0% 0% 0% 30%)", "rgb(243, 238, 232)");
      }
      return computed("inset(0px 0px 0px 100%)", "rgb(28, 26, 24)");
    });

    mount();

    expect(motion.unfold).toHaveBeenCalledTimes(1);
    expect(motion.unfold).toHaveBeenCalledWith(
      windowEl(),
      expect.objectContaining({
        rect: expect.objectContaining({ left: 1070, top: 864, width: 180, height: 36 }),
        background: "rgb(243, 238, 232)",
      }),
    );
  });

  it("повторный клик по плашке открытое окно не трогает", async () => {
    await openChat();
    inviteButton().click();

    expect(motion.unfold).toHaveBeenCalledTimes(1);
    expect(windowEl().hidden).toBe(false);
  });

  it("первое открытие грузит бутстрап и рисует чипсы", async () => {
    await openChat();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/faq");
    expect(document.querySelectorAll(".faq-window-chip")).toHaveLength(2);
  });

  it("бутстрап грузится один раз: повторное открытие не ходит в сеть", async () => {
    await openChat();
    pressEscape();
    await openChat();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("закрытие — окно сворачивается к плашке", () => {
  it("✕: сворачивание к снимку плашки, затем окно скрыто и плашка возвращена", async () => {
    await openChat();
    vi.spyOn(inviteEl(), "getBoundingClientRect").mockReturnValue(rectOf(1070));

    closeEl().click();

    expect(motion.fold).toHaveBeenCalledTimes(1);
    expect(motion.fold.mock.calls[0]?.[0]).toBe(windowEl());
    expect(motion.fold.mock.calls[0]?.[1].rect.left).toBe(1070);
    expect(windowEl().hidden).toBe(true);
    expect(windowEl().hasAttribute("inert")).toBe(false);
    expect(inviteEl().hasAttribute("data-faq-open")).toBe(false);
    expect(inviteButton().getAttribute("aria-expanded")).toBe("false");
  });

  it("Escape закрывает; Escape при закрытом окне ничего не делает", async () => {
    await openChat();
    pressEscape();
    expect(windowEl().hidden).toBe(true);

    pressEscape();

    expect(motion.fold).toHaveBeenCalledTimes(1);
  });

  it("Escape при открытом меню игнорируется: одно нажатие не закрывает оба", async () => {
    await openChat();
    const menu = document.createElement("dialog");
    menu.setAttribute("data-menu", "");
    menu.setAttribute("open", "");
    document.body.append(menu);

    pressEscape();

    expect(windowEl().hidden).toBe(false);
    expect(motion.fold).not.toHaveBeenCalled();
  });

  it("на время сворачивания окно inert; повторное закрытие не запускает второй твин", async () => {
    let finish: (() => void) | null = null;
    motion.fold.mockImplementation((_windowEl, _anchor, onComplete) => {
      finish = onComplete;
    });
    await openChat();

    pressEscape();
    pressEscape();

    expect(motion.fold).toHaveBeenCalledTimes(1);
    expect(windowEl().hidden).toBe(false);
    expect(windowEl().hasAttribute("inert")).toBe(true);
    expect(inviteButton().getAttribute("aria-expanded")).toBe("false");

    finish!();

    expect(windowEl().hidden).toBe(true);
    expect(windowEl().hasAttribute("inert")).toBe(false);
  });

  it("плашка в кадре — фокус возвращается на неё с preventScroll", async () => {
    await openChat();
    // data-ready ставит desktop-ветка chat-invite.ts; без него плашка скрыта
    inviteEl().setAttribute("data-ready", "");
    vi.spyOn(inviteEl(), "getBoundingClientRect").mockReturnValue(rectOf(1070));
    const focus = vi.spyOn(inviteButton(), "focus");

    pressEscape();

    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(inviteButton());
  });

  it("плашка за кромкой (Hero) — фокус не переносится", async () => {
    await openChat();
    inviteEl().setAttribute("data-ready", "");
    vi.spyOn(inviteEl(), "getBoundingClientRect").mockReturnValue(rectOf(1440));
    const focus = vi.spyOn(inviteButton(), "focus");

    pressEscape();

    expect(windowEl().hidden).toBe(true);
    expect(focus).not.toHaveBeenCalled();
  });

  it("плашка на середине въезда — сворачивание идёт в сдвинутый прямоугольник", async () => {
    await openChat();
    vi.spyOn(inviteEl(), "getBoundingClientRect").mockReturnValue(rectOf(1400));

    pressEscape();

    expect(motion.fold.mock.calls[0]?.[1].rect.left).toBe(1400);
  });
});

describe("логика диалога", () => {
  beforeEach(() => {
    // минимум показа индикатора «печатает» — на таймере; время ведёт тест
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? json({ text: "Ответ", mode: "llm" }) : json(BOOTSTRAP),
    );
  });

  /** Диалог дошёл до count реплик ассистента. Ответ ждёт минимум показа
      индикатора — таймер; часы переводятся явно. vi.waitFor для этого не
      годится: он ждёт по реальным интервалам и на каждый опрос подвигает
      fake-время лишь на интервал — ответ ехал бы настоящие 350 мс. */
  const settled = async (count: number): Promise<void> => {
    await vi.advanceTimersByTimeAsync(MIN_TYPING_MS);
    await vi.waitFor(() => expect(messages("assistant")).toHaveLength(count));
  };

  it("пустой и пробельный ввод не отправляется", async () => {
    await openChat();

    submit("   ");
    await Promise.resolve();

    expect(posts()).toHaveLength(0);
    expect(messages("user")).toHaveLength(0);
  });

  it("вопрос уходит POST-ом с текстом и историей; ответ появляется в ленте", async () => {
    await openChat();

    submit("  Как связаться?  ");
    await settled(2);

    expect(posts()).toHaveLength(1);
    expect(posts()[0]?.text).toBe("Как связаться?");
    expect(posts()[0]?.history).toEqual([]);
    expect(messages("assistant")[1]?.textContent).toBe("Ответ");
    expect(document.querySelector(".faq-window-msg--typing")).toBeNull();
  });

  it("в теле POST нет sessionId — сервер stateless", async () => {
    await openChat();

    submit("Вопрос");
    await settled(2);

    expect(JSON.stringify(posts()[0])).not.toMatch(/sessionId/i);
  });

  it("история: ответ ложится в sessionStorage и уходит с следующим вопросом", async () => {
    await openChat();

    submit("Первый");
    await settled(2);

    const stored = JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? "[]") as Array<{
      role: string;
      content: string;
    }>;
    expect(stored).toEqual([
      { role: "user", content: "Первый" },
      { role: "assistant", content: "Ответ" },
    ]);

    submit("Второй");
    await settled(3);

    expect(posts()[1]?.history).toEqual([
      { role: "user", content: "Первый" },
      { role: "assistant", content: "Ответ" },
    ]);
  });

  it("localStorage не используется: после диалога в нём пусто", async () => {
    await openChat();

    submit("Вопрос");
    await settled(2);

    expect(localStorage.length).toBe(0);
  });

  it("история восстанавливается из sessionStorage при открытии", async () => {
    sessionStorage.setItem(
      HISTORY_KEY,
      JSON.stringify([
        { role: "user", content: "Ранний вопрос" },
        { role: "assistant", content: "Ранний ответ" },
      ]),
    );

    mount();

    expect(messages("user")[0]?.textContent).toBe("Ранний вопрос");
    expect(messages("assistant")[0]?.textContent).toBe("Ранний ответ");
  });

  it("битая история отбрасывается: лента начинается с приветствия", async () => {
    sessionStorage.setItem(HISTORY_KEY, "{oops");

    mount();

    expect(messages("user")).toHaveLength(0);
    expect(messages("assistant")).toHaveLength(1);
  });

  it("busy не пускает повторную отправку, пока ответ в полёте", async () => {
    let resolvePost: (response: Response) => void = () => {};
    fetchMock.mockImplementation((_url, init) =>
      init?.method === "POST"
        ? new Promise<Response>((resolve) => {
            resolvePost = resolve;
          })
        : Promise.resolve(json(BOOTSTRAP)),
    );
    await openChat();

    submit("Первый");
    submit("Второй");
    await Promise.resolve();

    expect(posts()).toHaveLength(1);

    resolvePost(json({ text: "Ответ", mode: "llm" }));
    await settled(2);
  });

  it("индикатор «печатает» показывается не меньше минимума: ответ приходит в его блок", async () => {
    await openChat();

    submit("Вопрос");
    // индикатор встаёт в ленту синхронно с отправкой
    const typing = document.querySelector(".faq-window-msg--typing");
    expect(typing).not.toBeNull();

    // сеть ответила сразу — до минимума индикатор на месте, ответа нет
    await vi.advanceTimersByTimeAsync(MIN_TYPING_MS - 50);
    expect(document.querySelector(".faq-window-msg--typing")).toBe(typing);
    expect(messages("assistant")).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(100);

    // блок тот же: точки сменяются строками на той же поверхности
    expect(document.querySelector(".faq-window-msg--typing")).toBeNull();
    expect(messages("assistant")[1]).toBe(typing);
    expect(typing?.textContent).toBe("Ответ");
    expect(logMotion.reveal).toHaveBeenCalledWith(typing?.querySelector(".faq-window-text"));
  });

  it("пока ответ в полёте окно занято: data-faq-busy и линия ожидания; ответ пришёл — сняты", async () => {
    let resolvePost: (response: Response) => void = () => {};
    fetchMock.mockImplementation((_url, init) =>
      init?.method === "POST"
        ? new Promise<Response>((resolve) => {
            resolvePost = resolve;
          })
        : Promise.resolve(json(BOOTSTRAP)),
    );
    await openChat();

    submit("Вопрос");

    expect(windowEl().hasAttribute("data-faq-busy")).toBe(true);
    expect(logMotion.progress).toHaveBeenCalledTimes(1);
    expect(logMotion.progress.mock.calls[0]?.[0]).toBe(
      windowEl().querySelector("[data-faq-window-progress]"),
    );
    expect(logMotion.finish).not.toHaveBeenCalled();

    resolvePost(json({ text: "Ответ", mode: "llm" }));
    await settled(2);

    expect(windowEl().hasAttribute("data-faq-busy")).toBe(false);
    expect(logMotion.finish).toHaveBeenCalledTimes(1);
  });

  it("ошибка сети тоже снимает занятость и гасит линию ожидания", async () => {
    fetchMock.mockImplementation(async (_url, init) => {
      if (init?.method === "POST") throw new Error("network");
      return json(BOOTSTRAP);
    });
    await openChat();

    submit("Вопрос");
    await settled(2);

    expect(windowEl().hasAttribute("data-faq-busy")).toBe(false);
    expect(logMotion.finish).toHaveBeenCalledTimes(1);
  });

  it("реплика и лента — движение: вопрос справа, ответ строками, лента догоняет конец", async () => {
    await openChat();
    const scrollsBefore = logMotion.scroll.mock.calls.length;

    submit("Вопрос");
    await settled(2);

    expect(logMotion.enterUser).toHaveBeenCalledWith(messages("user")[0]);
    // ленту ведут вопрос, индикатор и ответ
    expect(logMotion.scroll).toHaveBeenCalledTimes(scrollsBefore + 3);
    expect(logMotion.scroll).toHaveBeenLastCalledWith(logEl());
  });

  it("лента прокручена вверх — ответ её не ведёт, вопрос и индикатор ведут", async () => {
    await openChat();
    const scrollsBefore = logMotion.scroll.mock.calls.length;
    // jsdom не раскладывает: метрики ленты — свойствами элемента
    Object.defineProperties(logEl(), {
      scrollHeight: { value: 1000, configurable: true },
      clientHeight: { value: 400, configurable: true },
      scrollTop: { value: 0, configurable: true, writable: true },
    });

    submit("Вопрос");
    await settled(2);

    expect(logMotion.scroll).toHaveBeenCalledTimes(scrollsBefore + 2);
  });

  it("«Новый диалог» — шторка: лента чистится по её концу, всё это время окно занято", async () => {
    await openChat();
    submit("Вопрос");
    await settled(2);
    let finish: (() => void) | null = null;
    logMotion.clear.mockImplementation((_log, onCleared) => {
      finish = onCleared;
    });

    newEl().click();

    // шторка идёт: прежний диалог на месте, отправка заблокирована
    expect(messages("user")).toHaveLength(1);
    expect(windowEl().hasAttribute("data-faq-busy")).toBe(true);
    expect(logMotion.spin).toHaveBeenCalledTimes(1);
    submit("Ещё");
    await Promise.resolve();
    expect(posts()).toHaveLength(1);

    finish!();

    expect(messages("assistant")).toHaveLength(1);
    expect(messages("user")).toHaveLength(0);
    expect(windowEl().hasAttribute("data-faq-busy")).toBe(false);
  });

  it("/help и /start — локально: реплики в ленте, без POST", async () => {
    await openChat();

    submit("/help");
    await settled(2);
    submit("/START");
    await settled(3);

    expect(posts()).toHaveLength(0);
    expect(messages("assistant")[1]?.textContent).toBe("Текст помощи");
  });

  it("/help с текстом уходит обычным вопросом", async () => {
    await openChat();

    submit("/help сколько стоит");
    await vi.waitFor(() => expect(posts()).toHaveLength(1));

    expect(posts()[0]?.text).toBe("/help сколько стоит");
  });

  it("клик по чипсу отправляет его title как вопрос", async () => {
    await openChat();

    document.querySelector<HTMLButtonElement>(".faq-window-chip")!.click();
    await vi.waitFor(() => expect(posts()).toHaveLength(1));

    expect(posts()[0]?.text).toBe("Стоимость");
  });

  it("начатый диалог убирает чипсы, повторное открытие их не возвращает", async () => {
    await openChat();
    submit("Вопрос");
    await settled(2);

    expect(document.querySelector(".faq-window-chips")).toBeNull();
    pressEscape();
    // повторное открытие: чипсы уже не должны приехать — ждём только факт
    inviteButton().click();
    await vi.waitFor(() => expect(motion.unfold).toHaveBeenCalledTimes(2));

    expect(document.querySelector(".faq-window-chips")).toBeNull();
  });

  it("«Новый диалог»: чистая лента и пустая история в sessionStorage", async () => {
    await openChat();
    submit("Первый");
    // ждём ответ: до него кнопка заблокирована (busy)
    await settled(2);
    expect(sessionStorage.getItem(HISTORY_KEY)).not.toBeNull();

    newEl().click();

    expect(messages("assistant")).toHaveLength(1);
    expect(messages("user")).toHaveLength(0);
    expect(sessionStorage.getItem(HISTORY_KEY)).toBeNull();
  });

  it("после «нового диалога» вопрос уходит без прежней истории", async () => {
    await openChat();
    submit("Первый");
    await settled(2);

    newEl().click();
    submit("Второй");
    await settled(2);

    expect(posts()[1]?.history).toEqual([]);
  });

  it("«?» — помощь из бутстрапа и чипсы, без POST", async () => {
    await openChat();
    submit("Вопрос");
    await settled(2);

    helpEl().click();
    await settled(3);

    expect(posts()).toHaveLength(1);
    expect(messages("assistant")[2]?.textContent).toBe("Текст помощи");
    expect(document.querySelectorAll(".faq-window-chip")).toHaveLength(2);
  });

  it("пустая помощь сервера подменяется запасным текстом", async () => {
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? json({ text: "Ответ" }) : json({ chips: [], help: "" }),
    );
    mount();

    helpEl().click();
    await settled(2);

    expect(messages("assistant")[1]?.textContent).toBe(HELP_TEXT_WEBCHAT_FALLBACK);
  });

  it("ошибка сети — системное сообщение, индикатор снят, отправка снова доступна", async () => {
    fetchMock.mockImplementation(async (_url, init) => {
      if (init?.method === "POST") {
        if (posts().length === 1) throw new Error("network");
        return json({ text: "Ответ", mode: "llm" });
      }
      return json(BOOTSTRAP);
    });
    await openChat();

    submit("Вопрос");
    await settled(2);

    expect(document.querySelector(".faq-window-msg--typing")).toBeNull();
    expect(messages("assistant")[1]?.textContent).toContain("Не получилось связаться");

    submit("Ещё раз");
    await settled(3);
    expect(messages("assistant")[2]?.textContent).toBe("Ответ");
  });

  it("HTML в ответе не интерпретируется — только текст", async () => {
    const html = '<img src=x onerror="alert(1)"><b>жирный</b>';
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST" ? json({ text: html, mode: "llm" }) : json(BOOTSTRAP),
    );
    await openChat();

    submit("Вопрос");
    await settled(2);

    const answer = messages("assistant")[1]!;
    expect(answer.querySelector("img, b")).toBeNull();
    expect(answer.textContent).toBe(html);
  });

  it("mode=dumb — бейдж «офлайн-справка»; mode=llm — без бейджа", async () => {
    let ask = 0;
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST"
        ? json({ text: "Ответ", mode: ++ask === 1 ? "dumb" : "llm" })
        : json(BOOTSTRAP),
    );
    await openChat();

    submit("Первый");
    await settled(2);
    submit("Второй");
    await settled(3);

    expect(messages("assistant")[1]?.querySelector(".faq-window-badge")?.textContent).toBe(
      "офлайн-справка",
    );
    expect(messages("assistant")[2]?.querySelector(".faq-window-badge")).toBeNull();
  });

  it("подсказки dumb-fallback рисуются рядом чипсов", async () => {
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === "POST"
        ? json({ text: "Ответ", mode: "dumb", suggestions: [{ title: "Подсказка" }] })
        : json(BOOTSTRAP),
    );
    await openChat();
    submit("Вопрос");

    await settled(2);
    expect(document.querySelector(".faq-window-chip")?.textContent).toBe("Подсказка");
  });
});

describe("экранная клавиатура", () => {
  beforeEach(() => {
    // замер клавиатуры отложен: время ведёт тест
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  const lift = (): string => windowEl().style.getPropertyValue("--faq-keyboard-lift");
  const height = (): number => parseFloat(windowEl().style.getPropertyValue("--faq-window-h"));

  it("клавиатура поднялась — окно поднято на её высоту, своя высота сохранена", async () => {
    await openChat();
    keyboard(468); // 768 − 300: поле уже в фокусе после открытия

    expect(lift()).toBe("300px");
    expect(height()).toBeNaN();
    expect(motion.finish).not.toHaveBeenCalled();
  });

  it("Safari сдвинул видимую область — подъём тот же", async () => {
    await openChat();
    keyboard(428, 40);

    expect(lift()).toBe("300px");
  });

  it("фокус ушёл с поля — подъём снят", async () => {
    await openChat();
    keyboard(468);
    inputEl().blur();

    expect(lift()).toBe("");
  });

  it("mobile: подложка включается с клавиатурой, въезда шторки не меняет", async () => {
    mobileChat = true;
    await openChat();
    expect(backingEl().hasAttribute("data-faq-keyboard")).toBe(false);

    // на mobile открытие фокусирует «Закрыть»: клавиатуру поднимает тап по полю
    inputEl().focus();
    keyboard(468);
    expect(backingEl().hasAttribute("data-faq-keyboard")).toBe(true);

    inputEl().blur();
    expect(backingEl().hasAttribute("data-faq-keyboard")).toBe(false);

    keyboard(468);
    pressEscape();
    expect(backingEl().hasAttribute("data-faq-keyboard")).toBe(false);
  });

  it("над клавиатурой не помещается — окно урезано, твин причала окончен", async () => {
    await openChat();
    keyboard(350); // 350 − 2.4u ≈ 332.93 < 52u ≈ 369.78

    expect(height()).toBeCloseTo(332.93, 2);
    expect(motion.finish).toHaveBeenCalledTimes(1);
  });

  it("урезанная высота: лента у конца остаётся у конца", async () => {
    await openChat();
    logMetrics({ scrollTop: 44, clientHeight: 301, scrollHeight: 345 });
    keyboard(350);

    expect(logEl().scrollTop).toBe(345);
  });

  it("урезанная высота: ленту читают выше конца — её не трогают", async () => {
    await openChat();
    logMetrics({ scrollTop: 0, clientHeight: 301, scrollHeight: 345 });
    keyboard(350);

    expect(logEl().scrollTop).toBe(0);
  });

  it("закрытие снимает подъём и высоту: следующее открытие — на месте", async () => {
    await openChat();
    keyboard(350);
    pressEscape();

    expect(lift()).toBe("");
    expect(height()).toBeNaN();
  });

  it("окно закрыто — события клавиатуры молчат", async () => {
    await openChat();
    pressEscape();
    keyboard(468);

    expect(lift()).toBe("");
  });
});

describe("тач", () => {
  beforeEach(() => {
    finePointer = false;
  });

  it("открытие не фокусирует поле: клавиатуру поднимает только тап по полю", async () => {
    await openChat();

    expect(document.activeElement).not.toBe(inputEl());
  });

  it("после действия поле не захватывает фокус само", async () => {
    await openChat();
    helpEl().click();
    await vi.waitFor(() => expect(messages("assistant")).toHaveLength(2));

    expect(document.activeElement).not.toBe(inputEl());
  });
});

describe("кнопки окна и фокус", () => {
  const press = (target: Element, type: "pointerdown" | "mousedown"): Event => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };

  it("нажатие на кнопке окна не уводит фокус", async () => {
    await openChat();

    for (const button of windowEl().querySelectorAll("button")) {
      expect(press(button, "pointerdown").defaultPrevented).toBe(true);
      expect(press(button, "mousedown").defaultPrevented).toBe(true);
    }
  });

  it("нажатие на иконке внутри кнопки — тоже", async () => {
    await openChat();
    expect(press(newEl().querySelector("svg")!, "pointerdown").defaultPrevented).toBe(true);
  });

  it("поле и лента фокус не удерживают: тап по полю фокусирует, из сообщений выделяют", async () => {
    await openChat();
    expect(press(inputEl(), "pointerdown").defaultPrevented).toBe(false);
    expect(press(logEl(), "mousedown").defaultPrevented).toBe(false);
  });
});

describe("окно справки на mobile", () => {
  beforeEach(() => {
    mobileChat = true;
    finePointer = false;
  });

  it("тап по плашке поднимает шторку, а не разворачивает причал", async () => {
    await openChat();

    expect(motion.raise).toHaveBeenCalledExactlyOnceWith(windowEl());
    expect(motion.unfold).not.toHaveBeenCalled();
  });

  it("фокус — на «Закрыть», фон inert, окно объявлено диалогом", async () => {
    await openChat();

    expect(document.activeElement).toBe(closeEl());
    expect(windowEl().getAttribute("role")).toBe("dialog");
    expect(windowEl().getAttribute("aria-modal")).toBe("true");
    expect(document.documentElement.style.overflow).toBe("hidden");
    const interactive = [...document.body.children].filter(
      (el) => el instanceof HTMLElement && !el.hasAttribute("inert"),
    );
    expect(interactive).toEqual([inviteEl(), windowEl()]);
  });

  it("снимает только свой inert: чужой остаётся", async () => {
    const alien = document.createElement("div");
    alien.setAttribute("inert", "");
    const page = document.createElement("div");
    document.body.append(alien, page);

    await openChat();
    expect(page.hasAttribute("inert")).toBe(true);
    pressEscape();

    expect(alien.hasAttribute("inert")).toBe(true);
    expect(page.hasAttribute("inert")).toBe(false);
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("клик по «Закрыть» идёт через lower, не мгновенно", async () => {
    await openChat();
    let finish: (() => void) | null = null;
    motion.lower.mockImplementation((_el, onComplete) => {
      finish = onComplete;
    });

    closeEl().click();

    expect(motion.lower).toHaveBeenCalledTimes(1);
    expect(motion.finish).not.toHaveBeenCalled();
    finish!();
    expect(windowEl().hidden).toBe(true);
    expect(windowEl().hasAttribute("role")).toBe(false);
    expect(windowEl().hasAttribute("aria-modal")).toBe(false);
  });

  it("смена брейкпоинта закрывает окно мгновенно", async () => {
    await openChat();
    const mq = matchMedia.mock.results
      .map(
        (result) => result.value as { media?: string; addEventListener?: ReturnType<typeof vi.fn> },
      )
      .find((value) => value.media === "(max-width: 767px)")!;
    const onChange = mq.addEventListener!.mock.calls[0][1] as () => void;

    mobileChat = false;
    onChange();

    expect(motion.finish).toHaveBeenCalledTimes(1);
    expect(windowEl().hidden).toBe(true);
  });

  it("Кнопка «Назад» (popstate) закрывает окно", async () => {
    await openChat();

    window.dispatchEvent(new PopStateEvent("popstate"));

    expect(motion.lower).toHaveBeenCalledTimes(1);
  });

  it("без data-ready фокус не возвращается на скрытую плашку", async () => {
    await openChat();
    vi.spyOn(inviteEl(), "getBoundingClientRect").mockReturnValue(rectOf(12));
    const focus = vi.spyOn(inviteButton(), "focus");

    pressEscape();

    expect(focus).not.toHaveBeenCalled();
  });
});
