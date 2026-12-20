// Движение диалога — чистая геометрия рельса; твины здесь не гоняются
// (docs/shared/testing.md §1): метрики собираются литералами.
import { describe, expect, it } from "vitest";
import { railThumb } from "./chat-log-motion";

describe("railThumb — положение бегунка рельса", () => {
  it("лента вдвое длиннее окна: бегунок — половина рельса, наверху", () => {
    expect(railThumb({ scrollTop: 0, clientHeight: 400, scrollHeight: 800 }, 24)).toEqual({
      visible: true,
      scale: 0.5,
      y: 0,
    });
  });

  it("середина диалога — половина пути", () => {
    expect(railThumb({ scrollTop: 200, clientHeight: 400, scrollHeight: 800 }, 24)).toEqual({
      visible: true,
      scale: 0.5,
      y: 100,
    });
  });

  it("в конце диалога бегунок у нижнего края рельса", () => {
    expect(railThumb({ scrollTop: 400, clientHeight: 400, scrollHeight: 800 }, 24)).toEqual({
      visible: true,
      scale: 0.5,
      y: 200,
    });
  });

  it("длинный диалог: бегунок не короче минимума и всё равно доезжает до низа", () => {
    // 400² / 16000 = 10px — короче минимума 24px
    expect(railThumb({ scrollTop: 0, clientHeight: 400, scrollHeight: 16_000 }, 24)).toEqual({
      visible: true,
      scale: 0.06,
      y: 0,
    });
    expect(railThumb({ scrollTop: 15_600, clientHeight: 400, scrollHeight: 16_000 }, 24)).toEqual({
      visible: true,
      scale: 0.06,
      y: 376,
    });
  });

  it("диалог помещается в окно и закрытое окно (нули) — рельс скрыт", () => {
    const hidden = { visible: false, scale: 1, y: 0 };
    expect(railThumb({ scrollTop: 0, clientHeight: 400, scrollHeight: 400 }, 24)).toEqual(hidden);
    expect(railThumb({ scrollTop: 0, clientHeight: 0, scrollHeight: 0 }, 24)).toEqual(hidden);
  });

  it("скролл за диапазоном (инерция, пружина) не уводит бегунок за рельс", () => {
    const atEnd = { visible: true, scale: 0.5, y: 200 };
    expect(railThumb({ scrollTop: 600, clientHeight: 400, scrollHeight: 800 }, 24)).toEqual(atEnd);
    expect(railThumb({ scrollTop: -30, clientHeight: 400, scrollHeight: 800 }, 24)).toEqual({
      visible: true,
      scale: 0.5,
      y: 0,
    });
  });
});
