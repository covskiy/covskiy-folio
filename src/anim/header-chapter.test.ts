// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initHeaderChapter } from "./header-chapter";

type Box = { left: number; top: number; right: number; bottom: number };

const rect = ({ left, top, right, bottom }: Box): DOMRect => ({
  x: left,
  y: top,
  width: right - left,
  height: bottom - top,
  top,
  right,
  bottom,
  left,
  toJSON: () => ({}),
});

let spies: Array<ReturnType<typeof vi.spyOn>> = [];

const mockBox = (node: Element, box: Box): void => {
  spies.push(vi.spyOn(node, "getBoundingClientRect").mockReturnValue(rect(box)));
};

// jsdom не умеет ни matchMedia, ни Element.animate — стабим оба: первый
// читает motion.ts (prefersReducedMotion), второй дергает смена лейбла
let animateSpy: ReturnType<typeof vi.fn>;
let matchMediaMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  animateSpy = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "animate", {
    value: animateSpy,
    configurable: true,
  });
  matchMediaMock = vi.fn(() => ({ matches: false }));
  Object.defineProperty(window, "matchMedia", {
    value: matchMediaMock,
    configurable: true,
  });
});

afterEach(() => {
  for (const s of spies) s.mockRestore();
  spies = [];
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
  Reflect.deleteProperty(window, "matchMedia");
  document.body.innerHTML = "";
});

// топбар во всю ширину, высотой 64: центр хит-теста — (195, 32)
const makeHeader = (): { header: HTMLElement; slot: HTMLElement } => {
  const header = document.createElement("header");
  const slot = document.createElement("span");
  slot.setAttribute("data-header-chapter", "");
  header.append(slot);
  document.body.append(header);
  mockBox(header, { left: 0, top: 0, right: 390, bottom: 64 });
  return { header, slot };
};

// вертикальный стек секций (мобильный поток); labels — «имя или null»
const makeSections = (labels: Array<string | null>): HTMLElement[] => {
  const tops = labels.map((_, i) => i * 800);
  return labels.map((label, i) => {
    const s = document.createElement("section");
    if (label) s.setAttribute("data-header-label", label);
    document.body.append(s);
    mockBox(s, { left: 0, top: tops[i], right: 390, bottom: tops[i] + 800 });
    return s;
  });
};

// подставить секцию i под центр шапки (сдвинуть её бокс)
const bringUnder = (s: HTMLElement, top = 0): void => {
  mockBox(s, { left: 0, top, right: 390, bottom: top + 800 });
};

// fake onScroll: возвращает управление триггером тесту
const makeOnScroll = () => {
  let sub: (() => void) | null = null;
  return {
    onScroll: (fn: () => void): (() => void) => {
      sub = fn;
      return () => {
        sub = null;
      };
    },
    fire: (): void => sub?.(),
  };
};

describe("initHeaderChapter — лейбл главы в мобильном топ-баре", () => {
  it("старт на секции без атрибута (hero) — лейбл пустой", () => {
    const { header, slot } = makeHeader();
    makeSections([null, "II · Работы"]);
    const { onScroll } = makeOnScroll();
    initHeaderChapter(header, { onScroll });
    expect(slot.textContent).toBe("");
  });

  it("скролл в главу — текст её data-header-label", () => {
    const { header, slot } = makeHeader();
    const [hero, works] = makeSections([null, "II · Работы"]);
    const { onScroll, fire } = makeOnScroll();
    initHeaderChapter(header, { onScroll });
    bringUnder(works);
    bringUnder(hero, -1600);
    fire();
    expect(slot.textContent).toBe("II · Работы");
  });

  it("цепочка глав меняет текст; возврат в hero — пустой", () => {
    const { header, slot } = makeHeader();
    const [hero, works, services] = makeSections([null, "II · Работы", "III · Услуги"]);
    const { onScroll, fire } = makeOnScroll();
    initHeaderChapter(header, { onScroll });
    bringUnder(works);
    bringUnder(hero, -1600);
    fire();
    expect(slot.textContent).toBe("II · Работы");
    bringUnder(services);
    bringUnder(works, -1600);
    fire();
    expect(slot.textContent).toBe("III · Услуги");
    bringUnder(hero);
    bringUnder(services, -1600);
    fire();
    expect(slot.textContent).toBe("");
  });

  it("анимация смены: первый выезд и пустой лейбл — без неё, глава→глава — с ней", () => {
    const { header, slot } = makeHeader();
    const [hero, works, services] = makeSections([null, "II · Работы", "III · Услуги"]);
    const { onScroll, fire } = makeOnScroll();
    initHeaderChapter(header, { onScroll });
    expect(animateSpy).not.toHaveBeenCalled(); // старт: было пусто
    bringUnder(works);
    bringUnder(hero, -1600);
    fire();
    expect(animateSpy).not.toHaveBeenCalled(); // пусто → глава
    bringUnder(services);
    bringUnder(works, -1600);
    fire();
    expect(animateSpy).toHaveBeenCalledTimes(1); // глава → глава
    expect(slot.textContent).toBe("III · Услуги");
  });

  it("reduced-motion — смена мгновенная, без анимации", () => {
    const { header, slot } = makeHeader();
    const [hero, works, services] = makeSections([null, "II · Работы", "III · Услуги"]);
    matchMediaMock.mockReturnValue({ matches: true });
    const { onScroll, fire } = makeOnScroll();
    initHeaderChapter(header, { onScroll });
    bringUnder(works);
    bringUnder(hero, -1600);
    fire();
    bringUnder(services);
    bringUnder(works, -1600);
    fire();
    expect(slot.textContent).toBe("III · Услуги");
    expect(animateSpy).not.toHaveBeenCalled();
  });

  it("меню открыто (dialog[open]) — обновление пропускается", () => {
    const { header, slot } = makeHeader();
    const [hero, works] = makeSections([null, "II · Работы"]);
    document.body.append(document.createElement("dialog"));
    (document.querySelector("dialog") as HTMLDialogElement).open = true;
    const { onScroll, fire } = makeOnScroll();
    initHeaderChapter(header, { onScroll });
    bringUnder(works);
    bringUnder(hero, -1600);
    fire();
    expect(slot.textContent).toBe("");
  });

  it("teardown снимает подписку и чистит слот", () => {
    const { header, slot } = makeHeader();
    const [hero, works, services] = makeSections([null, "II · Работы", "III · Услуги"]);
    const { onScroll, fire } = makeOnScroll();
    const cleanup = initHeaderChapter(header, { onScroll });
    bringUnder(works);
    bringUnder(hero, -1600);
    fire();
    expect(slot.textContent).toBe("II · Работы");
    cleanup();
    expect(slot.textContent).toBe("");
    bringUnder(services);
    bringUnder(works, -1600);
    fire(); // подписка снята — текст не меняется
    expect(slot.textContent).toBe("");
  });

  it("нет слота в шапке — модуль отчисляется пустым teardown'ом", () => {
    const header = document.createElement("header");
    document.body.append(header);
    mockBox(header, { left: 0, top: 0, right: 390, bottom: 64 });
    makeSections(["II · Работы"]);
    const { onScroll } = makeOnScroll();
    const cleanup = initHeaderChapter(header, { onScroll });
    expect(cleanup).toBeTypeOf("function");
    expect(() => cleanup()).not.toThrow();
  });
});
