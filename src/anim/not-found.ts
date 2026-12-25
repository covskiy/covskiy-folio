import gsap from "gsap";
import { prefersReducedMotion } from "./motion";

/** Появление 404 из составных линий за ~2 с (тайминги черновые —
    подгоняются при визуальной приёмке). Владелец — 404.html / [data-not-found-figure]:
    после завершения таймлайна составные части скрываются, а на их место
    встают три конечных path. reduced-motion и no-JS не инициализируют
    модуль: CSS-дефолт оставляет только конечные пути. */

const FINAL_IDS = ["svg_4_1", "svg_0", "svg_4_2"] as const;
const PART_IDS = [
  "svg_4_1_a",
  "svg_4_1_b",
  "svg_4_1_c",
  "svg_0_in",
  "svg_0_circle_path",
  "svg_4_2_a",
  "svg_4_2_b",
  "svg_4_2_c",
] as const;
const STROKE_IDS = [
  "svg_4_1_b",
  "svg_4_1_c",
  "svg_0_in",
  "svg_0_circle_path",
  "svg_4_2_b",
  "svg_4_2_c",
] as const;

/* Верхняя точка цифры 4 и низ её перекладины из геометрии 404.svg:
   финальное положение обоих clip-прямоугольников совпадает с контуром. */
const CLIP_TOP = 26.523962;
const CLIP_BOTTOM = 47.340752;
const CLIP_HEIGHT = CLIP_BOTTOM - CLIP_TOP;

export function initNotFound(svg: SVGSVGElement, onFinal?: () => void): () => void {
  if (prefersReducedMotion()) return () => {};

  const nodes = new Map<string, Element>();
  for (const id of [...FINAL_IDS, ...PART_IDS]) {
    const found = svg.querySelector(`#${id}`);
    if (!found) return () => {};
    nodes.set(id, found);
  }
  const clip41 = svg.querySelector('[data-not-found-clip="4_1_a"]');
  const clip42 = svg.querySelector('[data-not-found-clip="4_2_a"]');
  if (!clip41 || !clip42) return () => {};

  const q = (id: string): Element => nodes.get(id)!;
  const finals = FINAL_IDS.map(q);
  const parts = PART_IDS.map(q);
  const strokes = STROKE_IDS.map(q);

  gsap.set(finals, { autoAlpha: 0 });
  gsap.set(parts, { autoAlpha: 1 });
  gsap.set(strokes, { drawSVG: "0%" });
  gsap.set(clip41, { attr: { y: 0, height: 0 } });
  gsap.set(clip42, { attr: { y: CLIP_BOTTOM, height: 0 } });

  const tl = gsap.timeline({
    defaults: { ease: "power2.out" },
    onComplete: () => {
      svg.setAttribute("data-not-found-state", "final");
      onFinal?.();
    },
  });

  // 4_1: движущаяся лента — нижняя граница уходит в полностью открытое
  // положение, затем верхняя подтягивается к верхней точке цифры.
  tl.to(clip41, { attr: { y: 0, height: CLIP_BOTTOM }, duration: 0.45 }, 0)
    .to(
      clip41,
      { attr: { y: CLIP_TOP, height: CLIP_HEIGHT }, duration: 0.35, ease: "power2.inOut" },
      0.45,
    )
    .to(q("svg_4_1_b"), { drawSVG: "100%", duration: 0.55 }, 0.1)
    .to(q("svg_4_1_c"), { drawSVG: "100%", duration: 0.55 }, 0.3)

    // 0: диагональ прочерчивается целиком, затем её нижний край
    // подтягивается к нулю — штрих «перетекает» в обводящийся круг.
    .to(q("svg_0_in"), { drawSVG: "100%", duration: 0.45 }, 0.25)
    .to(q("svg_0_in"), { drawSVG: "0% 0%", duration: 0.45, ease: "power2.in" }, 0.85)
    .to(q("svg_0_circle_path"), { drawSVG: "100%", duration: 0.75, ease: "power1.inOut" }, 0.8)

    // 4_2: раскрытие секции снизу вверх + горизонталь и стойка.
    .to(clip42, { attr: { y: CLIP_TOP, height: CLIP_HEIGHT }, duration: 0.6 }, 0.6)
    .to(q("svg_4_2_b"), { drawSVG: "100%", duration: 0.55 }, 0.75)
    .to(q("svg_4_2_c"), { drawSVG: "100%", duration: 0.55 }, 0.95)

    // Замена: составные уходят, три конечных path приходят на смену (итого 2 с).
    .set(parts, { autoAlpha: 0, display: "none" }, 1.8)
    .to(finals, { autoAlpha: 1, duration: 0.2, ease: "power1.out" }, 1.8);

  return () => {
    tl.kill();
  };
}
