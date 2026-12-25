/** Канвас-контроллер искр для SVG 404.
    Держит DPR/ResizeObserver, собирает Path2D-клип и
    мобильную маску из конечных path, крутит собственный RAF-цикл.
    Координаты канваса — SVG-юниты viewBox="0 14 105.83333 56", поэтому
    клип из d-атрибутов и частицы совпадают без пересчёта. */

import gsap from "gsap";
import { prefersReducedMotion } from "../motion";
import {
  profileName,
  selectSparkProfile,
  SPARKS_CONFIG,
  type SparksConfig,
  type SparkProfile,
} from "./config";
import { createSparkSystem } from "./system";

/** Источник запуска залпа: авто (таймер/onFinal) или ручной (клик). */
export type SparkStartSource = "auto" | "manual";

/** Контроллер канваса искр, привязанный к одному SVG. */
export type SparkCanvas = {
  /** Один выброс, размазанный на config.emissionWindow (без зацикливания). */
  start: (source?: SparkStartSource) => void;
  /** Полная уборка: твин, RAF, ResizeObserver, частицы и элемент `<canvas>`. */
  destroy: () => void;
};

const NOOP: SparkCanvas = { start: () => undefined, destroy: () => undefined };

export function initSparkCanvas(
  container: HTMLElement,
  svg: SVGSVGElement,
  config: SparksConfig = SPARKS_CONFIG,
): SparkCanvas {
  if (prefersReducedMotion()) return NOOP;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.pointerEvents = "none";
  container.appendChild(canvas);

  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) {
    canvas.remove();
    return NOOP;
  }
  const ctx: CanvasRenderingContext2D = maybeCtx;

  const system = createSparkSystem();
  const { viewbox } = config;

  let clip: Path2D | null = null;
  let mask: HTMLCanvasElement | null = null;
  let cullLineY = 0;
  let rafId: number | null = null;
  let lastTime = 0;
  const activeTweens = new Set<gsap.core.Tween>();
  let autoTween: gsap.core.Tween | null = null;
  let profile: SparkProfile = selectSparkProfile(window.innerWidth);
  let destroyed = false;

  const clearCanvas = (): void => ctx.clearRect(viewbox.x, viewbox.y, viewbox.w, viewbox.h);

  function syncCanvasSize(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const scaleX = (cssW / viewbox.w) * dpr;
    const scaleY = (cssH / viewbox.h) * dpr;
    // Масштаб из viewBox в физические пиксели + сдвиг на x/y viewBox.
    ctx.setTransform(scaleX, 0, 0, scaleY, -viewbox.x * scaleX, -viewbox.y * scaleY);
  }

  /** Маска для mobile: белая заливка(clip) в координатах viewBox-окна. */
  function rebuildMask(): void {
    if (!clip) {
      mask = null;
      return;
    }
    if (!mask) {
      mask = document.createElement("canvas");
      mask.width = Math.ceil(viewbox.w);
      mask.height = Math.ceil(viewbox.h);
    }
    const mctx = mask.getContext("2d");
    if (!mctx) {
      mask = null;
      return;
    }
    mctx.setTransform(1, 0, 0, 1, -viewbox.x, -viewbox.y);
    mctx.clearRect(0, 0, mask.width, mask.height);
    mctx.fillStyle = "#fff";
    mctx.globalAlpha = 1;
    mctx.fill(clip);
  }

  function rebuildClip(): void {
    const paths = svg.querySelectorAll<SVGPathElement>("[data-not-found-final]");
    if (paths.length === 0) {
      clip = null;
      mask = null;
      cullLineY = 0;
      return;
    }
    const union = new Path2D();
    let topY = Infinity;
    for (const el of paths) {
      const d = el.getAttribute("d");
      if (d) union.addPath(new Path2D(d));
      const bbox = el.getBBox();
      if (bbox.y < topY) topY = bbox.y;
    }
    clip = union;
    rebuildMask();
    cullLineY = topY === Infinity ? 0 : topY - config.stage.cullMargin;
  }

  function tick(now: number): void {
    rafId = null;
    if (destroyed) return;
    if (lastTime === 0) lastTime = now;
    const dt = Math.min(config.stage.maxDt, (now - lastTime) / 1000);
    lastTime = now;

    if (system.aliveCount() === 0) {
      clearCanvas();
      return;
    }

    system.update(dt);
    clearCanvas();

    if (profileName(profile) === "mobile") {
      system.draw(ctx, cullLineY, profile);
      if (mask) {
        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(mask, viewbox.x, viewbox.y, viewbox.w, viewbox.h);
        ctx.globalCompositeOperation = "source-over";
      }
    } else {
      if (clip) {
        ctx.save();
        ctx.clip(clip);
      }
      system.draw(ctx, cullLineY, profile);
      if (clip) ctx.restore();
    }

    rafId = requestAnimationFrame(tick);
  }

  function ensureRunning(): void {
    if (destroyed || rafId !== null) return;
    lastTime = 0;
    rafId = requestAnimationFrame(tick);
  }

  function emit(count: number): void {
    const { spawn } = config;
    const y = viewbox.y + viewbox.h - spawn.yOffset;
    for (let i = 0; i < count; i++) {
      system.emit({ x: viewbox.x + Math.random() * viewbox.w, y }, 1, profile, config);
    }
    ensureRunning();
  }

  const onResize = (): void => {
    if (destroyed) return;
    syncCanvasSize();
    profile = selectSparkProfile(window.innerWidth);
  };

  syncCanvasSize();
  rebuildClip();
  const ro = new ResizeObserver(onResize);
  ro.observe(canvas);
  window.addEventListener("resize", onResize);

  return {
    start: (source: SparkStartSource = "manual") => {
      if (destroyed) return;
      if (source === "auto") {
        autoTween?.kill();
        if (autoTween) activeTweens.delete(autoTween);
        autoTween = null;
      }
      profile = selectSparkProfile(window.innerWidth);
      ensureRunning();
      let emitted = 0;
      const progress = { value: 0 };
      const tw = gsap.to(progress, {
        value: 1,
        duration: Math.max(0.01, config.emissionWindow),
        ease: "none",
        onUpdate: () => {
          const target = Math.floor(progress.value * profile.emitCount);
          const delta = target - emitted;
          if (delta > 0) {
            emitted = target;
            emit(delta);
          }
        },
        onComplete: () => {
          activeTweens.delete(tw);
          if (autoTween === tw) autoTween = null;
        },
      });
      activeTweens.add(tw);
      if (source === "auto") autoTween = tw;
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      for (const tw of activeTweens) tw.kill();
      activeTweens.clear();
      autoTween = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("resize", onResize);
      system.clear();
      clearCanvas();
      canvas.remove();
    },
  };
}
