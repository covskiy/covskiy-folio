// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  CHAT_INVITE_BOUNDARIES,
  CHAT_INVITE_LAYERS,
  chatInviteLift,
  chatInviteMode,
  chatInviteProbePoint,
  edge,
  INTERNAL_CHAT_INVITE_BOUNDARIES,
  INTERNAL_CHAT_INVITE_THEMES,
  internalChatInviteMode,
  internalThemeLayerFor,
  isWorksRevealReady,
  shouldLiftChatInvite,
  shouldLiftInternalChatInvite,
  themeLayerFor,
} from "./chat-invite";
import { sectionIndexAtPoint } from "../anim/header-theme";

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

describe("internalChatInviteMode — плашка about/works", () => {
  it("наверху и на пороге — полная подпись, после порога — иконка", () => {
    expect(internalChatInviteMode(0, 5)).toBe("full");
    expect(internalChatInviteMode(5, 5)).toBe("full");
    expect(internalChatInviteMode(5.1, 5)).toBe("compact");
    expect(internalChatInviteMode(120, 5)).toBe("compact");
  });

  it("возврат наверх снова раскрывает подпись", () => {
    expect(internalChatInviteMode(120, 5)).toBe("compact");
    expect(internalChatInviteMode(0, 5)).toBe("full");
  });
});

describe("INTERNAL_CHAT_INVITE_BOUNDARIES — границы вайпа", () => {
  it("about HD — одна граница, works — вертикальный вход футера", () => {
    expect(INTERNAL_CHAT_INVITE_BOUNDARIES).toEqual([
      {
        from: "about-hero",
        to: "about-career",
        layer: 1,
        trigger: "[data-section='about-career']",
      },
      {
        from: "works",
        to: "works-footer",
        layer: 4,
        trigger: "[data-section='works-footer']",
        vertical: true,
      },
    ]);
  });

  it("между последними главами about границы нет: обе тёмные", () => {
    expect(INTERNAL_CHAT_INVITE_BOUNDARIES.some((boundary) => boundary.to === "about-footer")).toBe(
      false,
    );
  });
});

describe("internalThemeLayerFor — тема about/works по секции", () => {
  it("секции internal-страниц дают слои инверсии их пары", () => {
    expect(INTERNAL_CHAT_INVITE_THEMES).toEqual({
      "about-hero": 0,
      "about-career": 1,
      "about-footer": 1,
      works: 2,
      "works-footer": 4,
    });
    for (const [section, layer] of Object.entries(INTERNAL_CHAT_INVITE_THEMES)) {
      expect(internalThemeLayerFor(section)).toBe(layer);
    }
  });

  it("последние главы about остаются на одном слое — нет моргания светлый → светлый", () => {
    expect(internalThemeLayerFor("about-career")).toBe(internalThemeLayerFor("about-footer"));
    expect(internalThemeLayerFor("works")).not.toBe(internalThemeLayerFor("works-footer"));
  });

  it("неизвестная секция и её отсутствие — базовый слой", () => {
    expect(internalThemeLayerFor(null)).toBe(0);
    expect(internalThemeLayerFor("home-works")).toBe(0);
    expect(internalThemeLayerFor("about-unknown")).toBe(0);
  });
});

describe("shouldLiftInternalChatInvite — подъём над строкой футера", () => {
  it("футерные секции поднимают, остальные — нет", () => {
    expect(shouldLiftInternalChatInvite("about-footer", 844, 820, 8)).toBe(true);
    expect(shouldLiftInternalChatInvite("works-footer", 844, 820, 8)).toBe(true);
    expect(shouldLiftInternalChatInvite("about-career", 844, 820, 8)).toBe(false);
    expect(shouldLiftInternalChatInvite(null, 844, 820, 8)).toBe(false);
  });

  it("строка выше вьюпорта — подъёма нет", () => {
    expect(shouldLiftInternalChatInvite("works-footer", 844, 900, 8)).toBe(false);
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

describe("chatInviteProbePoint — фиксированная точка пробы mobile-плашки", () => {
  it("берёт X из центра плашки, а Y — у нижней кромки вьюпорта (без зависимости от подъёма)", () => {
    // Подготовка: плашка 44px высотой (половина 22), вьюпорт 844px
    const point = chatInviteProbePoint(844, 334, 44, 22);

    // Проверка: x = left + width/2, y = viewportHeight - halfHeight
    expect(point).toEqual({ x: 356, y: 822 });
  });
});

describe("sectionIndexAtPoint — выбор секции по точке", () => {
  const sections = [
    { left: 0, top: 0, right: 390, bottom: 800 },
    { left: 0, top: 800, right: 390, bottom: 1600 },
    { left: 0, top: 1600, right: 390, bottom: 2400 },
  ];

  it("возвращает секцию, содержащую точку", () => {
    expect(sectionIndexAtPoint(sections, 200, 100, 100, 100)).toBe(0);
    expect(sectionIndexAtPoint(sections, 200, 822, 822, 822)).toBe(1);
    expect(sectionIndexAtPoint(sections, 200, 1700, 1700, 1700)).toBe(2);
  });

  it("игнорирует скрытую (null) секцию", () => {
    const withHidden = [null, sections[1], sections[2]];
    expect(sectionIndexAtPoint(withHidden, 200, 100, 100, 100)).toBe(-1);
    expect(sectionIndexAtPoint(withHidden, 200, 900, 900, 900)).toBe(1);
  });

  it("при промахе использует вертикальное перекрытие полосы якоря", () => {
    // Точка по X вне секций, но по Y попадает в секцию 1; полоса якоря пересекает её.
    const narrow = [{ left: 500, top: 0, right: 600, bottom: 800 }, sections[1]];
    expect(sectionIndexAtPoint(narrow, 200, 822, 800, 844)).toBe(1);
  });
});

describe("isWorksRevealReady — задержка появления полной плашки", () => {
  it("полная плашка появляется после прохода ~30% вьюпорта, не сразу на входе секции", () => {
    // viewport 800px: порог = 800 * 0.7 = 560
    expect(isWorksRevealReady(800, 790, 0.3)).toBe(false); // только вошла
    expect(isWorksRevealReady(800, 600, 0.3)).toBe(false); // ещё рано
    expect(isWorksRevealReady(800, 560, 0.3)).toBe(true); // порог
    expect(isWorksRevealReady(800, 200, 0.3)).toBe(true); // глубоко внутри
  });
});

describe("chatInviteLift / shouldLiftChatInvite — подъём над строкой футера", () => {
  it("линия футера в нижней зоне — плашка поднимается на перекрытие", () => {
    // viewport 844, top строки 780 => низ плашки должен встать на 780, подъём 64
    expect(chatInviteLift(844, 780)).toBe(64);
    expect(shouldLiftChatInvite("home-footer", 844, 780)).toBe(true);
  });

  it("зазор добавляется к подъёму, чтобы плашка не касалась линии", () => {
    expect(chatInviteLift(844, 780, 8)).toBe(72);
    expect(chatInviteLift(844, 844, 8)).toBe(8);
    expect(shouldLiftChatInvite("home-footer", 844, 844, 8)).toBe(true);
  });

  it("линия футера ниже вьюпорта — подъёма нет", () => {
    expect(chatInviteLift(844, 860)).toBe(0);
    expect(shouldLiftChatInvite("home-footer", 844, 860)).toBe(false);
  });

  it("линия ровно на краю — подъёма нет", () => {
    expect(chatInviteLift(844, 844)).toBe(0);
    expect(shouldLiftChatInvite("home-footer", 844, 844)).toBe(false);
  });

  it("не футерная секция — подъёма нет даже при пересечении", () => {
    expect(shouldLiftChatInvite("home-faq", 844, 780)).toBe(false);
    expect(shouldLiftChatInvite("home-works", 844, 780)).toBe(false);
    expect(shouldLiftChatInvite(null, 844, 780)).toBe(false);
  });
});
