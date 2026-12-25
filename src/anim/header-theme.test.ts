// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { containsPoint, sectionUnder, themeOf } from "./header-theme";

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

const el = (html: string): HTMLElement => {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host.firstElementChild as HTMLElement;
};

// геометрия мокается на инстансе, spy снимается после каждого кейса
let spies: Array<ReturnType<typeof vi.spyOn>> = [];

const mockBox = (node: Element, box: Box): void => {
  spies.push(vi.spyOn(node, "getBoundingClientRect").mockReturnValue(rect(box)));
};

afterEach(() => {
  for (const s of spies) s.mockRestore();
  spies = [];
});

describe("themeOf — тема секции", () => {
  it("полный набор атрибутов — объект темы с ними", () => {
    const s = el(
      "<section data-header-bg='var(--color-ink)' data-header-text='var(--color-milk)' data-header-border='var(--color-line)'></section>",
    );
    expect(themeOf(s)).toEqual({
      bg: "var(--color-ink)",
      text: "var(--color-milk)",
      border: "var(--color-line)",
    });
  });

  it("без data-header-border — дефолтная линия", () => {
    const s = el(
      "<section data-header-bg='var(--color-ink)' data-header-text='var(--color-milk)'></section>",
    );
    expect(themeOf(s)).toEqual({
      bg: "var(--color-ink)",
      text: "var(--color-milk)",
      border: "var(--color-line-dark)",
    });
  });

  it("без атрибутов — null", () => {
    expect(themeOf(el("<section></section>"))).toBeNull();
  });

  it("только bg, без text — null", () => {
    expect(themeOf(el("<section data-header-bg='var(--color-ink)'></section>"))).toBeNull();
  });

  it("скрытая секция (aria-hidden) — null, даже с атрибутами", () => {
    const s = el(
      "<section aria-hidden='true' data-header-bg='var(--color-ink)' data-header-text='var(--color-milk)'></section>",
    );
    expect(themeOf(s)).toBeNull();
  });
});

describe("containsPoint — геометрия хит-теста", () => {
  const target = el("<section></section>");

  beforeEach(() => {
    mockBox(target, { left: 10, top: 20, right: 30, bottom: 40 });
  });

  it("точка внутри — истинна", () => {
    expect(containsPoint(target, 20, 30)).toBe(true);
  });

  it("левый/верхний край включён", () => {
    expect(containsPoint(target, 10, 20)).toBe(true);
  });

  it("правый/нижний край исключён", () => {
    expect(containsPoint(target, 30, 40)).toBe(false);
    expect(containsPoint(target, 30, 30)).toBe(false);
    expect(containsPoint(target, 20, 40)).toBe(false);
  });

  it("точка снаружи — ложна", () => {
    expect(containsPoint(target, 5, 30)).toBe(false);
    expect(containsPoint(target, 35, 30)).toBe(false);
    expect(containsPoint(target, 20, 10)).toBe(false);
    expect(containsPoint(target, 20, 50)).toBe(false);
  });
});

describe("sectionUnder — секция под центром шапки", () => {
  // шапка: рельс 0..64 по x, высота 0..100; центр — (32, 50)
  const header = el("<header></header>") as HTMLElement;
  const section = (attrs: string): HTMLElement => el(`<section ${attrs}></section>`);

  beforeEach(() => {
    mockBox(header, { left: 0, top: 0, right: 64, bottom: 100 });
  });

  it("секция, накрывающая центр шапки, — выбрана", () => {
    const a = section("data-header-bg='#111' data-header-text='#eee'");
    mockBox(a, { left: 0, top: 0, right: 1000, bottom: 60 });
    expect(sectionUnder([a], header)).toBe(a);
  });

  it("скрытая секция пропускается, берётся следующая подходящая", () => {
    const hidden = section("aria-hidden='true'");
    const a = section("data-header-bg='#111' data-header-text='#eee'");
    // обе накрывают центр шапки (32, 50) — скрытая мимо хит-теста
    mockBox(hidden, { left: 0, top: 0, right: 1000, bottom: 60 });
    mockBox(a, { left: 0, top: 40, right: 1000, bottom: 120 });
    expect(sectionUnder([hidden, a], header)).toBe(a);
  });

  it("фолбэк: секция с вертикальным перекрытием, если рельс по x не накрыт", () => {
    // центр (32, 50) по x не попадает (секция правее), но y-диапазон
    // пересекается с шапкой — фолбэк выбирает по максимальному перекрытию
    const a = section("data-header-bg='#111' data-header-text='#eee'");
    const b = section("data-header-bg='#222' data-header-text='#eee'");
    mockBox(a, { left: 100, top: 0, right: 200, bottom: 60 }); // overlap 50
    mockBox(b, { left: 100, top: 40, right: 200, bottom: 80 }); // overlap 50
    // равное перекрытие — первый подходящий (b не превосходит a)
    expect(sectionUnder([a, b], header)).toBe(a);
  });

  it("фолбэк: большее вертикальное перекрытие выигрывает", () => {
    const a = section("data-header-bg='#111' data-header-text='#eee'");
    const b = section("data-header-bg='#222' data-header-text='#eee'");
    mockBox(a, { left: 100, top: 45, right: 200, bottom: 80 }); // overlap 50
    mockBox(b, { left: 100, top: 0, right: 200, bottom: 70 }); // overlap 70
    expect(sectionUnder([a, b], header)).toBe(b);
  });

  it("никто не подходит по вертикали — null", () => {
    const a = section("data-header-bg='#111' data-header-text='#eee'");
    mockBox(a, { left: 0, top: 200, right: 1000, bottom: 300 });
    expect(sectionUnder([a], header)).toBeNull();
  });
});
