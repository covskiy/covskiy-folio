/**
 * Рантайм сцены заставки — БЕЗ сторонних библиотек (порт ./motion.js
 * эталона). Собственный интерполятор точек через requestAnimationFrame.
 *
 * Контракт:
 *  1. пары путей берутся из ./paths.ts (фиксированная копия данных эталона);
 *  2. при инициализации каждой пары рядом с кареткой создаётся <path>
 *     с d = from (геометрически идентично каретке), каретка скрывается, и path
 *     интерполируется from → to через requestAnimationFrame;
 *     для половинок первой «m» путь не прямой: ./motion-tracks.ts задаёт
 *     промежуточные кадры с временами и своё стартовое состояние — такие пары
 *     интерполируются кусочно-линейно по прогрессу, а силуэт каретки от
 *     раскладки вершин не зависит; ритм у них задан самими временами кадров,
 *     поэтому финиш совпадает с остальными буквами;
 *  3. дефис НЕ морфится — вместо него по петле dash_trajectory летит
 *     stroke-«дефис» (./dash-flight.ts): пролёт → покой (stroke геометрически
 *     совпадает с дефисом) → морфинг букв. Пока дефис летит, каретки
 *     прорастают снизу вверх по мере его прохождения (./caret-grow.ts): к
 *     покою дефиса все полные, подмена на `from` незаметна;
 *  4. на финальном кадре морфа половинки «m» склеиваются в цельные
 *     <path> (./merge.ts): один элемент — одно покрытие растеризации,
 *     браузерный антиалиасинг не подсвечивает шов;
 *  5. после морфа поднимаются строки 2–3 (./rows.ts).
 *
 * from/to имеют одинаковую структуру (гарантия генератора эталона), поэтому
 * интерполяция — поэлементная над числами: числовые токены лерпятся,
 * нечисловые куски строки (команды M/C/z и разделители) общие для пары.
 */
import { MORPHS, type MorphPair } from "./paths";
import { MOTION_TRACKS } from "./motion-tracks";
import { playDashFlight, byLabel, stopDashFlight } from "./dash-flight";
import { createGrowth } from "./caret-grow";
import { playRows, resetRows, stopRows } from "./rows";
import { swapMerged, resetMerged } from "./merge";
import { devWarn } from "./warn";
import { FLOAT_DIGITS, MORPH_MS, START_DELAY_MS } from "./config";

const SVG_NS = "http://www.w3.org/2000/svg";

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
/**
 * Ритм пар с авторской траекторией — линейный по `times`. Само замедление
 * зашито в эти времена: генератор эталона ретаймирует ключевые кадры под
 * общий темп, поэтому здесь никакой дополнительной кривой не нужно.
 */
const easeLinear = (t: number): number => t;
const fmt = (v: number): string => String(Math.round(v * 10 ** FLOAT_DIGITS) / 10 ** FLOAT_DIGITS);

/** Морфинг-единица: каретка + рантайм-путь + данные пары. */
export interface MorphJob {
  /** id пары (label буквы) */
  id: string;
  /** скрытая каретка-исходник */
  caret: SVGElement;
  /** label каретки — ключ триггера роста */
  caretKey: string;
  /** общие «шаблоны» path data пары */
  lits: string[];
  /** стартовые числа */
  from: number[];
  /** финальные числа */
  to: number[];
  /** прогрессы кадров траектории (null — обычная пара) */
  times: number[] | null;
  /** ключевые кадры траектории (null — обычная пара) */
  keys: number[][] | null;
  /** кривая ритма пары */
  ease: (t: number) => number;
  /** рантайм-путь в DOM */
  path: SVGPathElement;
  /** собранный стартовый d */
  start: string;
  /** финальный d (буква) */
  final: string;
}

/**
 * Разбирает path data на чередующиеся куски и числа:
 *   d = lits[0] + nums[0] + lits[1] + nums[1] + ... + lits[k]
 * Нечисловые куски (команды, разделители) — общий «шаблон» для пары from/to.
 */
function tokenize(d: string): { lits: string[]; nums: number[] } {
  const re = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
  const lits: string[] = [];
  const nums: number[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    lits.push(d.slice(last, m.index));
    nums.push(Number(m[0]));
    last = re.lastIndex;
  }
  lits.push(d.slice(last));
  return { lits, nums };
}

/** Готовит рабочую единицу: спрятанная каретка + path в том же слое. */
function setupMorph(morph: MorphPair): MorphJob | null {
  const caret = byLabel(morph.caret);
  if (!caret) {
    devWarn(`[splash] каретка ${morph.caret} не найдена — морфинг пропущен`);
    return null;
  }

  const from = tokenize(morph.from);
  const to = tokenize(morph.to);
  if (from.lits.length !== to.lits.length || from.lits.some((s, i) => s !== to.lits[i])) {
    devWarn(`[splash] ${morph.id}: структура from/to различается — морфинг пропущен`);
    return null;
  }

  // Нелинейная траектория (./motion-tracks.ts): каретка с раскладкой вершин
  // из экспорта + промежуточные кадры и их времена. Стартовое состояние
  // берём из траектории: силуэт тот же (прямоугольник-каретка), но вершины
  // стоят так, как их оставил автор анимации.
  const motion = MOTION_TRACKS[morph.id];
  let keys: number[][] | null = null;
  let times: number[] | null = null;
  let startNums = from.nums;
  if (motion) {
    const sameSize = (f: number[]): boolean => f.length === from.nums.length;
    if (!sameSize(motion.from) || !motion.frames.every(sameSize)) {
      devWarn(
        `[splash] ${morph.id}: кадры траектории не совпадают по структуре с from/to — траектория пропущена`,
      );
    } else {
      startNums = motion.from;
      times = [0, ...motion.times, 1];
      keys = [startNums, ...motion.frames, to.nums];
    }
  }

  const start = build(from.lits, startNums);
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", start);
  path.setAttribute("data-morph", morph.id);
  const fill = getComputedStyle(caret).fill;
  if (fill && fill !== "rgba(0, 0, 0, 0)") path.style.fill = fill;

  // path ровно поверх каретки → скрытие каретки незаметно для глаза
  caret.parentNode?.insertBefore(path, caret.nextSibling);
  caret.style.display = "none";

  return {
    id: morph.id,
    caret,
    caretKey: morph.caret,
    lits: from.lits,
    from: startNums,
    to: to.nums,
    times,
    keys,
    ease: keys ? easeLinear : easeOutCubic,
    path,
    start,
    final: morph.to,
  };
}

/** Собирает d из литералов пары (общий «шаблон») и чисел состояния. */
function build(lits: string[], nums: number[]): string {
  let out = lits[0];
  for (let i = 0; i < nums.length; i++) {
    out += fmt(nums[i]) + lits[i + 1];
  }
  return out;
}

/**
 * Пара состояний и доля внутри неё для прогресса e ∈ [0,1].
 * Без траектории (keys === null) — просто линейная пара from → to.
 */
function segment(job: MorphJob, e: number): { a: number[]; b: number[]; k: number } {
  const { from, to, times, keys } = job;
  if (!keys || !times) return { a: from, b: to, k: e };

  let s = 0;
  while (s < times.length - 2 && e >= times[s + 1]) s++;
  const t0 = times[s];
  const t1 = times[s + 1];
  return { a: keys[s], b: keys[s + 1], k: t1 === t0 ? 0 : (e - t0) / (t1 - t0) };
}

/** Собирает d для коэффициента e ∈ [0,1] (0 = каретка, 1 = буква). */
function render(job: MorphJob, e: number): string {
  const { a, b, k } = segment(job, e);
  const lerped = a.map((v, i) => v + (b[i] - v) * k);
  return build(job.lits, lerped);
}

/** Активные морфинги — создаются один раз при старте сцены. */
let jobs: MorphJob[] = [];
/** Планировщик роста кареток — создаётся там же. */
let growth: ReturnType<typeof createGrowth> | null = null;
/** id текущего кадра анимации — чтобы teardown отменял цикл. */
let rafId: number | null = null;

/**
 * Полная сцена с первого кадра: полёт дефиса с прорастанием кареток, затем
 * морфинг букв, затем подъём строк 2–3. onRowsDone — конец сцены.
 */
export function startScene(onRowsDone: () => void): void {
  jobs = MORPHS.map(setupMorph).filter((job): job is MorphJob => job !== null);
  growth = createGrowth(jobs);
  playScene(onRowsDone);
}

function playScene(onRowsDone: () => void): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  resetRows();
  // Defensive: перезапуск после склейки — вернуть половинки в рантайм DOM.
  resetMerged();
  for (const job of jobs) job.path.setAttribute("d", job.start);
  growth?.collapse();
  playDashFlight(
    () => {
      growth?.finish();
      playMorph(onRowsDone);
    },
    (t) => growth?.update(t),
  );
}

function playMorph(onRowsDone: () => void): void {
  let startedAt: number | null = null;
  const step = (now: number): void => {
    startedAt ??= now;
    // t — общий прогресс по времени: длительность и пауза одни для всех букв,
    // поэтому финиш у всех совпадает; различается только кривая (job.ease).
    const t = clamp01((now - startedAt - START_DELAY_MS) / MORPH_MS);
    for (const job of jobs) job.path.setAttribute("d", render(job, job.ease(t)));

    if (t < 1) {
      rafId = requestAnimationFrame(step);
      return;
    }
    // финальный кадр — точный путь буквы, без округлений интерполяции
    for (const job of jobs) job.path.setAttribute("d", job.final);
    rafId = null;
    // Склейка половинок «m» в цельные <path> — в один фрейм с финальным
    // кадром: внутренний шов внутри одного элемента антиалиасинг не даёт.
    swapMerged(jobs);
    // морф закончен, но сцена — нет: строки 2–3 ещё поднимаются
    playRows(onRowsDone);
  };
  rafId = requestAnimationFrame(step);
}

/** Остановить сцену (teardown): отменить кадры и убрать подъём строк. */
export function stopScene(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  stopDashFlight();
  stopRows();
}
