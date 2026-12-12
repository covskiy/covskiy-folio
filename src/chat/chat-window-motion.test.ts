// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { dockOffset } from "./chat-window-motion";

/** Геометрия причала — чистая функция. Числа — макетный холст 1440×900:
    окно 38u × 52u, плашка ≈18u × 3.6u (ширина по контенту), правый край
    обоих в 19u от кромки.
    Окно якорится правым и нижним краем: размеры плашки сами ставят его на
    место, сдвиг — только на смещение общих краёв. */

// окно: 380 × 520, правый край 1250, нижний 900
const base = { left: 870, top: 380, width: 380, height: 520 };
// плашка на месте: 180 × 36, те же правый и нижний края
const docked = { left: 1070, top: 864, width: 180, height: 36 };

describe("dockOffset — окно на прямоугольник плашки", () => {
  it("плашка на месте — только её размеры, сдвиг нулевой", () => {
    expect(dockOffset(docked, base)).toEqual({ x: 0, y: 0, width: 180, height: 36 });
  });

  it("плашка сдвинута въездом на 60 — сдвиг вправо на 60", () => {
    const entering = { ...docked, left: 1130 };

    expect(dockOffset(entering, base)).toEqual({ x: 60, y: 0, width: 180, height: 36 });
  });

  it("плашка за кромкой (Hero) — уход за правый край", () => {
    const hero = { ...docked, left: 1440 };

    expect(dockOffset(hero, base).x).toBe(370);
  });

  it("сдвиг — разница правых и нижних краёв, а не левых верхних углов", () => {
    const shifted = { ...docked, left: 1200, top: 880 };
    const offset = dockOffset(shifted, base);

    expect(offset.x).toBe(shifted.left + shifted.width - (base.left + base.width));
    expect(offset.y).toBe(shifted.top + shifted.height - (base.top + base.height));
    // на сдвинутой плашке угловая формула дала бы другой результат
    expect(offset.x).not.toBe(shifted.left - base.left);
  });

  it("от середины прерванного твина: края без сдвига восстанавливаются по текущим ширине и высоте", () => {
    // окно наполовину выросло (230 × 80) и сдвинуто вправо на 50 — как в
    // середине разворачивания при недоехавшей плашке
    const current = { left: 1070, top: 820, width: 230, height: 80 };
    const x = 50;
    const unshifted = { ...current, left: current.left - x };

    // правый край при якоре right не зависит от ширины
    expect(unshifted.left + unshifted.width).toBe(base.left + base.width);
    expect(dockOffset(docked, unshifted)).toEqual({ x: 0, y: 0, width: 180, height: 36 });
  });
});
