// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  CHAT_INVITE_BOUNDARIES,
  CHAT_INVITE_LAYERS,
  chatInviteMode,
  edge,
  themeLayerFor,
} from "./chat-invite";

describe("карта темы триггера", () => {
  it("слои 0…4; фон — инверсия секций, у Главы V пепел: ink / milk / ink / ash / milk", () => {
    expect(CHAT_INVITE_LAYERS.map((layer) => layer.index)).toEqual([0, 1, 2, 3, 4]);
    expect(CHAT_INVITE_LAYERS.map((layer) => layer.background)).toEqual([
      "ink",
      "milk",
      "ink",
      "ash",
      "milk",
    ]);
  });

  it("текстовые цвета — цвета подложек секций", () => {
    expect(CHAT_INVITE_LAYERS.map((layer) => layer.color)).toEqual([
      "paper",
      "forge",
      "cream",
      "paper",
      "forge-deep",
    ]);
  });

  it("четыре анимируемые границы; services-head → services-row отсутствует", () => {
    expect(CHAT_INVITE_BOUNDARIES).toHaveLength(4);
    expect(CHAT_INVITE_BOUNDARIES.map((boundary) => boundary.layer)).toEqual([1, 2, 3, 4]);
    expect(CHAT_INVITE_BOUNDARIES.map((boundary) => boundary.to)).toEqual([
      "home-services",
      "home-formats",
      "home-faq",
      "home-footer",
    ]);
    expect(
      CHAT_INVITE_BOUNDARIES.some(
        (boundary) => boundary.from === "services-head" && boundary.to === "services-row",
      ),
    ).toBe(false);
  });
});

describe("chatInviteMode — состояния мобильной плашки", () => {
  it("Глава II — полная подпись, Hero — входа нет, остальные — иконка", () => {
    expect(chatInviteMode("home-works")).toBe("full");
    expect(chatInviteMode("loading")).toBe("hidden");
    expect(chatInviteMode(null)).toBe("hidden");
    for (const section of ["home-services", "home-formats", "home-faq", "home-footer"]) {
      expect(chatInviteMode(section)).toBe("compact");
    }
  });
});

describe("themeLayerFor — слой темы по секции", () => {
  it("все пять секций дают свои индексы, неизвестная — база", () => {
    for (const layer of CHAT_INVITE_LAYERS) {
      expect(themeLayerFor(layer.section)).toBe(layer.index);
    }
    expect(themeLayerFor(null)).toBe(0);
    expect(themeLayerFor("loading")).toBe(0);
    expect(themeLayerFor("home-unknown")).toBe(0);
  });
});

describe("edge — границы ScrollTrigger от триггера", () => {
  // Ширина layout-вьюпорта: у fixed-элемента `right` отсчитывается от
  // clientWidth корня, не от innerWidth (тот включает классический скроллбар).
  const setViewportWidth = (value: number): void => {
    Object.defineProperty(document.documentElement, "clientWidth", {
      value,
      configurable: true,
    });
  };

  const makeInvite = ({ right, width }: { right: number; width: number }): HTMLElement => {
    const el = document.createElement("div");
    el.style.right = `${right}px`;
    Object.defineProperty(el, "offsetWidth", { value: width, configurable: true });
    return el;
  };

  it("edge('right'): правая кромка панели на правом краю триггера", () => {
    // Подготовка
    setViewportWidth(1440);
    const el = makeInvite({ right: 270, width: 270 });

    // Действие
    const start = edge("right", el)();

    // Проверка: innerWidth − right
    expect(start).toBe("left 1170px");
  });

  it("edge('left'): левая кромка панели на левом краю триггера", () => {
    setViewportWidth(1440);
    const el = makeInvite({ right: 270, width: 270 });

    expect(edge("left", el)()).toBe("left 900px");
  });

  it("значения функций пересчитываются: innerWidth, right, ширина", () => {
    setViewportWidth(1440);
    const small = makeInvite({ right: 270, width: 270 });
    expect(edge("right", small)()).toBe("left 1170px");
    expect(edge("left", small)()).toBe("left 900px");

    setViewportWidth(1903);
    const wide = makeInvite({ right: 357, width: 357 });
    expect(edge("right", wide)()).toBe("left 1546px");
    expect(edge("left", wide)()).toBe("left 1189px");
  });

  it("нечитаемый right считается 0", () => {
    setViewportWidth(1440);
    const el = makeInvite({ right: 0, width: 270 });
    el.style.right = "";

    expect(edge("right", el)()).toBe("left 1440px");
    expect(edge("left", el)()).toBe("left 1170px");
  });
});
