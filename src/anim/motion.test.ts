import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FRAME_MIN_UNITS, SCALE_DESKTOP, SCALE_MOBILE } from "./motion";

// constants.css — единственный источник формулы --scale; делители
// зеркала scaleUnit() (motion.ts) связываются с ним тестом: правка
// формулы в одной половине без другой падает здесь.
const css = readFileSync(new URL("../css/constants.css", import.meta.url), "utf8");

const scaleDeclarations = css.match(/--scale:[^;]+;/g) ?? [];

describe("scaleUnit ↔ constants.css — делители согласованы", () => {
  it("десктоп: min(ширина/144, высота/75) — кап по вертикальному бюджету", () => {
    const desktop = scaleDeclarations.find((d) => d.includes("min("));
    expect(desktop).toBeDefined();
    expect(desktop).toContain(`calc(100vw / ${SCALE_DESKTOP})`);
    expect(desktop).toContain(`calc(100dvh / ${FRAME_MIN_UNITS})`);
  });

  it("мобильная ветка: чистая ширина, капа нет", () => {
    const mobile = scaleDeclarations.find((d) => !d.includes("min("));
    expect(mobile).toBeDefined();
    expect(mobile).toContain(`calc(100vw / ${SCALE_MOBILE})`);
    expect(mobile).not.toContain("dvh");
  });
});
