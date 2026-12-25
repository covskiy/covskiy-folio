/** Фабрика траекторий одной искры: выбор spiral/sinwave по весам и
    рандомизация направления, скорости и яркости в момент эмиссии. */

import { SinWaveTrajectory, type SinWaveConfig } from "./sinwave";
import { SpiralTrajectory, type SpiralConfig } from "./spiral";

/** Точка в SVG-юнитах. */
export type Vec2 = { x: number; y: number };
/** Паттерн движения одной искры. */
export type TrajectoryKind = "spiral" | "sinwave";

/** Контракт траектории: `step(dt)` продвигает состояние, `pos` — актуальная точка. */
export interface Trajectory {
  readonly kind: TrajectoryKind;
  /** Продвинуть траекторию на `dt` секунд и обновить `pos`. */
  step(dt: number): void;
  /** Текущая позиция в SVG-юнитах. */
  readonly pos: Vec2;
}

/** Базовые параметры обоих паттернов (общие для всех профилей). */
export interface TrajectoryParams {
  /** Радиус кольца спирали (SVG-юниты). */
  spiralRadius: number;
  /** Угловая скорость точки на кольце (рад/сек). */
  spiralAngularSpeed: number;
  /** Амплитуда колебания синусоиды перпендикулярно курсу (SVG-юниты). */
  sinAmplitude: number;
  /** Частота синусоиды (рад/сек). */
  sinFrequency: number;
  /** Начальная фаза синусоиды (рад). */
  sinPhase: number;
}

/** Диапазоны рандомизации параметров каждой искры в момент эмиссии. */
export interface TrajectoryRanges {
  /** ± отклонение направления от вертикали (0, -1), в градусах. */
  launchAngleSpread: number;
  /** Минимальный множитель скорости (`profile.speed * speedMul`). */
  speedMin: number;
  /** Максимальный множитель скорости. */
  speedMax: number;
  /** Минимальный множитель яркости (alpha). */
  brightnessMin: number;
  /** Максимальный множитель яркости (alpha). */
  brightnessMax: number;
  /** Вероятность вращения спирали по часовой стрелке (0–1). */
  clockwiseProbability: number;
}

/** Веса выбора паттерна траектории при эмиссии. */
export interface TrajectoryMix {
  /** Вес спирали (≥0). */
  spiral: number;
  /** Вес синусоиды (≥0). */
  sinwave: number;
}

/** Результат `createTrajectory`: траектория и её случайные множители. */
export interface CreatedTrajectory {
  /** Готовая траектория с рандомизированными параметрами. */
  trajectory: Trajectory;
  /** Множитель, применённый к `baseSpeed`. */
  speedMul: number;
  /** Множитель яркости из `[brightnessMin, brightnessMax]`. */
  brightnessMul: number;
}

/** Опции фабрики `createTrajectory`. */
export interface CreateTrajectoryOptions {
  /** Базовая скорость носителя (`profile.speed`, SVG-юниты/сек). */
  baseSpeed: number;
  /** Точка эмиссии искры. */
  origin: Vec2;
  /** Базовые параметры траекторий из конфига. */
  params: TrajectoryParams;
  /** Диапазоны рандомизации из конфига. */
  ranges: TrajectoryRanges;
  /** Веса выбора паттерна из конфига. */
  mix: TrajectoryMix;
  /** Источник случайных чисел (по умолчанию `Math.random`, подменяется в тестах). */
  rng?: () => number;
}

export function createTrajectory(opts: CreateTrajectoryOptions): CreatedTrajectory {
  const rng = opts.rng ?? Math.random;
  const kind = pickKind(opts.mix, rng);
  const speedMul = lerp(opts.ranges.speedMin, opts.ranges.speedMax, rng());
  const brightnessMul = lerp(opts.ranges.brightnessMin, opts.ranges.brightnessMax, rng());
  const dir = randomLaunchDirection(opts.ranges.launchAngleSpread, rng);
  const speed = opts.baseSpeed * speedMul;

  if (kind === "spiral") {
    const config: SpiralConfig = {
      radius: opts.params.spiralRadius,
      direction: dir,
      speed,
      angularSpeed: opts.params.spiralAngularSpeed,
      clockwise: rng() < opts.ranges.clockwiseProbability,
    };
    return {
      trajectory: new SpiralTrajectory(opts.origin, config),
      speedMul,
      brightnessMul,
    };
  }

  const config: SinWaveConfig = {
    amplitude: opts.params.sinAmplitude,
    frequency: opts.params.sinFrequency,
    direction: dir,
    speed,
    phase: opts.params.sinPhase,
  };
  return {
    trajectory: new SinWaveTrajectory(opts.origin, config),
    speedMul,
    brightnessMul,
  };
}

function pickKind(mix: TrajectoryMix, rng: () => number): TrajectoryKind {
  const total = mix.spiral + mix.sinwave;
  if (total <= 0) return "spiral";
  if (rng() * total < mix.spiral) return "spiral";
  return "sinwave";
}

/** Единичный вектор вверх (0, -1) с отклонением ±spread градусов по X. */
function randomLaunchDirection(
  launchAngleSpreadDeg: number,
  rng: () => number,
): { dx: number; dy: number } {
  const angle = (rng() * 2 - 1) * launchAngleSpreadDeg * (Math.PI / 180);
  return { dx: Math.sin(angle), dy: -Math.cos(angle) };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
