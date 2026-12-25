/** Чистая система частиц: не знает про DOM, React, GSAP и канвас-контекст
    (принимает только CanvasRenderingContext2D в draw). Координаты — в
    SVG-юнитах нашего viewBox, инвариантны к размеру канваса и DPR. */

import { DEFAULT_TAIL, type SparkProfile, type SparksConfig } from "./config";
import {
  createTrajectory,
  lerp,
  type Trajectory,
  type TrajectoryKind,
  type Vec2,
} from "./trajectory";

/** Внутреннее состояние одной живой искры. Создаётся в `emit`, умирает при `age >= lifetime`. */
export type Spark = {
  /** Текущая позиция в SVG-юнитах (копия `trajectory.pos` на момент `update`). */
  pos: Vec2;
  /** Траектория движения (spiral или sinwave). */
  trajectory: Trajectory;
  /** Прожитое время (сек). */
  age: number;
  /** Полное время жизни (сек), рандомизировано при эмиссии. */
  lifetime: number;
  /** Радиус ядра искры (`baseRadius * sizeMul`), рандомизирован при эмиссии. */
  sizeMul: number;
  /** Множитель яркости (alpha) из диапазона `trajectory.ranges`. */
  brightnessMul: number;
  /** История позиций для шлейфа, длина ограничена `config.tail.length`. */
  history: Vec2[];
};

export function createSparkSystem(): {
  emit: (origin: Vec2, count: number, profile: SparkProfile, config: SparksConfig) => void;
  update: (dt: number) => void;
  /** cullLineY — отсечение по y (0 = выключено). */
  draw: (ctx: CanvasRenderingContext2D, cullLineY: number, profile: SparkProfile) => void;
  clear: () => void;
  aliveCount: () => number;
  readonly lastKind: TrajectoryKind | null;
  readonly sparks: readonly Spark[];
} {
  const sparks: Spark[] = [];
  let lastEmittedKind: TrajectoryKind | null = null;
  let currentTail = { ...DEFAULT_TAIL, length: 0 };

  function makeSpark(origin: Vec2, profile: SparkProfile, config: SparksConfig): Spark {
    const jitter = config.jitter;
    const startPos: Vec2 = {
      x: origin.x + (Math.random() - 0.5) * 2 * jitter.x,
      y: origin.y + (Math.random() - 0.5) * 2 * jitter.y,
    };
    const created = createTrajectory({
      baseSpeed: profile.speed,
      origin: startPos,
      params: config.trajectory.params,
      ranges: config.trajectory.ranges,
      mix: config.trajectory.mix,
    });
    return {
      pos: created.trajectory.pos,
      trajectory: created.trajectory,
      age: 0,
      lifetime:
        profile.lifetime *
        lerp(profile.visual.lifetimeMul.min, profile.visual.lifetimeMul.max, Math.random()),
      sizeMul:
        profile.baseRadius *
        lerp(profile.visual.sizeMul.min, profile.visual.sizeMul.max, Math.random()),
      brightnessMul: created.brightnessMul,
      history: [],
    };
  }

  function emit(origin: Vec2, count: number, profile: SparkProfile, config: SparksConfig): void {
    currentTail = config.tail;
    for (let i = 0; i < count; i++) {
      const spark = makeSpark(origin, profile, config);
      lastEmittedKind = spark.trajectory.kind;
      sparks.push(spark);
    }
  }

  function update(dt: number): void {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      if (s.age >= s.lifetime) {
        sparks.splice(i, 1);
        continue;
      }
      s.trajectory.step(dt);
      s.pos.x = s.trajectory.pos.x;
      s.pos.y = s.trajectory.pos.y;
      if (currentTail.length > 0) {
        s.history.push({ x: s.pos.x, y: s.pos.y });
        if (s.history.length > currentTail.length) {
          s.history.shift();
        }
      }
    }
  }

  /** Трёхслойная отрисовка: шлейф → свечение → ядро → центр. */
  function draw(ctx: CanvasRenderingContext2D, cullLineY: number, profile: SparkProfile): void {
    if (sparks.length === 0) return;

    for (const s of sparks) {
      const life = 1 - s.age / s.lifetime;
      if (life <= 0) continue;
      if (cullLineY > 0 && s.pos.y < cullLineY) continue;

      const coreRadius = s.sizeMul * life;
      const v = profile.visual;
      const alpha = Math.min(1, life * v.alphaAttack) * s.brightnessMul;

      if (currentTail.length > 0 && s.history.length > 0) {
        for (let i = 0; i < s.history.length; i++) {
          const t = i / s.history.length;
          const trailAlpha = (currentTail.startAlpha + (1 - currentTail.startAlpha) * t) * life;
          const trailSize = coreRadius * (currentTail.startSize + (1 - currentTail.startSize) * t);

          ctx.globalAlpha = trailAlpha;
          ctx.fillStyle = currentTail.color;
          ctx.beginPath();
          ctx.arc(s.history[i].x, s.history[i].y, trailSize, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = alpha * v.glow.alphaMul;
      ctx.fillStyle = profile.glowColor;
      ctx.beginPath();
      ctx.arc(s.pos.x, s.pos.y, coreRadius * v.glow.radiusMul, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha;
      ctx.fillStyle = profile.coreColor;
      ctx.beginPath();
      ctx.arc(s.pos.x, s.pos.y, coreRadius * v.core.radiusMul, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha;
      ctx.fillStyle = profile.centerColor;
      ctx.beginPath();
      ctx.arc(s.pos.x, s.pos.y, coreRadius * v.center.radiusMul, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  function clear(): void {
    sparks.length = 0;
  }

  return {
    emit,
    update,
    draw,
    clear,
    aliveCount: () => sparks.length,
    get lastKind(): TrajectoryKind | null {
      return lastEmittedKind;
    },
    sparks,
  };
}
