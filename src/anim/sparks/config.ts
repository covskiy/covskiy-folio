/** Конфигурация искр: единственный источник «магических чисел» эффекта
    (полная таблица параметров — в docs/site/specs/404.md §6).
    Координатная система канваса совпадает с SVG-юнитами нашего viewBox,
    поэтому физика и клип не требуют пересчёта. Для подгонки визуала
    править ТОЛЬКО этот файл: логика `system.ts`, `trajectory.ts` и
    `canvas.ts` не содержит литералов. */

import type { TrajectoryMix, TrajectoryParams, TrajectoryRanges } from "./trajectory";

/** Шлейф позади искры — последовательность затухающих кругов по истории позиций. */
export type TailConfig = {
  /** Максимальное число точек истории на искру. 0 — шлейф отключён; разумный диапазон [0, 20]. */
  length: number;
  /** Цвет точек шлейфа (любой CSS-цвет). */
  color: string;
  /** Прозрачность самой старой точки шлейфа (0–1); у головы всегда alpha = 1. */
  startAlpha: number;
  /** Размер самой старой точки относительно ядра (0–1); у головы всегда 1. */
  startSize: number;
};

/** Разброс стартовой позиции искры вокруг точки эмиссии (SVG-юниты). */
export type SparkJitter = {
  /** ± по X вокруг origin.x; 0 — строго в точку. */
  x: number;
  /** ± по Y вокруг origin.y. */
  y: number;
};

/** Визуальные коэффициенты слоя и рандомизации при эмиссии одной искры. */
export type SparkVisual = {
  /** Диапазон множителя `lifetime`: реальная жизнь = `profile.lifetime * random(min, max)`. */
  lifetimeMul: { min: number; max: number };
  /** Диапазон множителя `baseRadius`: реальный радиус = `profile.baseRadius * random(min, max)`. */
  sizeMul: { min: number; max: number };
  /** Скорость набора alpha в начале жизни: `min(1, life * alphaAttack) * brightnessMul`. >1 — вспышка. */
  alphaAttack: number;
  /** Внешний слой свечения: `alphaMul` к прозрачности и `radiusMul` к радиусу ядра. */
  glow: { alphaMul: number; radiusMul: number };
  /** Средний слой (ядро): множитель радиуса. */
  core: { radiusMul: number };
  /** Внутренний слой (горячая точка): множитель радиуса. */
  center: { radiusMul: number };
};

/** Профиль искры — базовые параметры движения и отрисовки для одного тира устройств. */
export type SparkProfile = {
  /** Базовый радиус ядра (SVG-юниты); <0.6 пикселизуется, >3 выглядит каплей. */
  baseRadius: number;
  /** Базовая время жизни одной искры (сек); итоговое рандомизируется через visual.lifetimeMul. */
  lifetime: number;
  /** Цвет внешнего свечения (допустим 8-значный hex с alpha). */
  glowColor: string;
  /** Цвет ядра (основная масса искры). */
  coreColor: string;
  /** Цвет центра (горячая точка). */
  centerColor: string;
  /** Базовая скорость носителя траектории (SVG-юниты/сек); итоговая = speed * speedMul. */
  speed: number;
  /** Количество искр в одном выбросе (зависит от мощности устройства). */
  emitCount: number;
  /** Коэффициенты визуальных слоёв и разброса при эмиссии. */
  visual: SparkVisual;
};

/** Наш `viewBox="0 14 105.83333 56"`: x/y — смещение, w/h — размер в SVG-юнитах. */
export type ViewBox = {
  /** Смещение viewBox по X (левый край в SVG-юнитах). */
  x: number;
  /** Смещение viewBox по Y (верхний край в SVG-юнитах). */
  y: number;
  /** Ширина viewBox (SVG-юниты). */
  w: number;
  /** Высота viewBox (SVG-юниты). */
  h: number;
};

/** Точка эмиссии относительно viewBox. */
export type SpawnConfig = {
  /** Отступ вверх от нижней границы viewBox: `y = viewbox.y + viewbox.h - yOffset`. */
  yOffset: number;
};

/** Параметры stage-уровня: кулинг и защита от длинных пауз между кадрами. */
export type StageConfig = {
  /** Запас в SVG-юнитах от верхней кромки цифр: `cullLineY = letterTopY - cullMargin`. */
  cullMargin: number;
  /** Потолок dt (сек) — защищает от «телепорта» искр при свёрнутой вкладке. */
  maxDt: number;
};

/** Единый конфиг эффекта: всё, что можно подкручивать без правки логики. */
export type SparksConfig = {
  /** Размеры и смещение viewBox; физика и клип работают в этих координатах. */
  viewbox: ViewBox;
  /** Разброс стартовой позиции вокруг точки эмиссии. */
  jitter: SparkJitter;
  /** Настройки шлейфа (`length: 0` отключает шлейф). */
  tail: TailConfig;
  /** Точка эмиссии (отступ от низа viewBox). */
  spawn: SpawnConfig;
  /** Кулинг и ограничение dt. */
  stage: StageConfig;
  /** Глобальные настройки траекторий: веса, базовые параметры и диапазоны рандома. */
  trajectory: {
    mix: TrajectoryMix;
    params: TrajectoryParams;
    ranges: TrajectoryRanges;
  };
  /** Три тира профилей: mobile <768, tablet 768–1023, desktop ≥1024. */
  profiles: {
    mobile: SparkProfile;
    tablet: SparkProfile;
    desktop: SparkProfile;
  };
  /** Время размазывания одного выброса (сек); 0 — мгновенный залп. */
  emissionWindow: number;
};

export const DEFAULT_TAIL: TailConfig = {
  length: 10,
  color: "#ff9147",
  startAlpha: 0.3,
  startSize: 0.3,
};

const SHARED_JITTER: SparkJitter = { x: 8, y: 4 };

/** Спираль: радиус 8 при 6 рад/сек ≈ оборот за 1.05 с; синусоида: 2.5 при 8 рад/сек. */
const DEFAULT_TRAJECTORY_PARAMS: TrajectoryParams = {
  spiralRadius: 8.0,
  spiralAngularSpeed: 6.0,
  sinAmplitude: 2.5,
  sinFrequency: 8.0,
  sinPhase: 0,
};

/** Скорость ±20%, яркость 0.6–1.0, веер запуска ±25° от вертикали. */
const DEFAULT_TRAJECTORY_RANGES: TrajectoryRanges = {
  launchAngleSpread: 25,
  speedMin: 0.8,
  speedMax: 1.2,
  brightnessMin: 0.6,
  brightnessMax: 1.0,
  clockwiseProbability: 0.5,
};

/** Вероятности выбора паттерна: 35% spiral / 65% sinwave. */
const DEFAULT_TRAJECTORY_MIX: TrajectoryMix = {
  spiral: 0.35,
  sinwave: 0.65,
};

export const VIEWBOX: ViewBox = { x: 0, y: 14, w: 105.83333, h: 56 };

const DEFAULT_SPAWN: SpawnConfig = { yOffset: 14 };
const DEFAULT_STAGE: StageConfig = { cullMargin: 5, maxDt: 0.05 };

/** Mobile-профиль (<768px) — самостоятельный base: меньше искр и радиус. */
const MOBILE_PROFILE: SparkProfile = {
  baseRadius: 1.9,
  lifetime: 2.0,
  glowColor: "#fed85d2b",
  coreColor: "#ff9447",
  centerColor: "#ffc7c7",
  speed: 30,
  emitCount: 30,
  visual: {
    lifetimeMul: { min: 0.8, max: 1.2 },
    sizeMul: { min: 0.7, max: 1.3 },
    alphaAttack: 1.5,
    glow: { alphaMul: 0.5, radiusMul: 1.8 },
    core: { radiusMul: 1.0 },
    center: { radiusMul: 0.6 },
  },
};

/** Tablet-профиль (768–1023px) — наследует mobile, увеличивает радиус и число искр. */
const TABLET_PROFILE: SparkProfile = {
  ...MOBILE_PROFILE,
  baseRadius: 2.2,
  lifetime: 2.0,
  speed: 30,
  emitCount: 40,
};

/** Desktop-профиль (≥1024px) — максимальное число искр и время жизни. */
const DESKTOP_PROFILE: SparkProfile = {
  ...MOBILE_PROFILE,
  baseRadius: 2.2,
  lifetime: 2.5,
  speed: 30,
  emitCount: 65,
};

export const SPARKS_CONFIG: SparksConfig = {
  viewbox: VIEWBOX,
  jitter: SHARED_JITTER,
  tail: DEFAULT_TAIL,
  spawn: DEFAULT_SPAWN,
  stage: DEFAULT_STAGE,
  trajectory: {
    mix: DEFAULT_TRAJECTORY_MIX,
    params: DEFAULT_TRAJECTORY_PARAMS,
    ranges: DEFAULT_TRAJECTORY_RANGES,
  },
  profiles: {
    mobile: MOBILE_PROFILE,
    tablet: TABLET_PROFILE,
    desktop: DESKTOP_PROFILE,
  },
  emissionWindow: 0.6,
};

/** Выбор профиля по ширине viewport: <768 mobile, <1024 tablet, иначе desktop. */
export function selectSparkProfile(width: number): SparkProfile {
  if (width < 768) return SPARKS_CONFIG.profiles.mobile;
  if (width < 1024) return SPARKS_CONFIG.profiles.tablet;
  return SPARKS_CONFIG.profiles.desktop;
}

/** Имя профиля по ссылочной идентичности (профили — module-singletons). */
export function profileName(profile: SparkProfile): "mobile" | "tablet" | "desktop" {
  if (profile === SPARKS_CONFIG.profiles.mobile) return "mobile";
  if (profile === SPARKS_CONFIG.profiles.tablet) return "tablet";
  return "desktop";
}
