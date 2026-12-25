/**
 * Рост кареток-плейсхолдеров под полёт дефиса (порт ./caret-grow.js).
 *
 * Пока дефис летит по петле (./dash-flight.ts), каретки «прорастают» снизу
 * вверх от базовой линии: рост каждой стартует, когда полёт доходит до её
 * доли пути (`DASH.triggers`) плюс задержка LEAD_MS (дефис успевает улететь
 * дальше), и за GROW_MS выходит в полную высоту с небольшим перелётом
 * (easeOutBack, ≈8 %). К покою дефиса все каретки полные — тогда
 * ./motion.ts запускает морфинг. Заглавная `e_1` — исключение (CARET_TIMING).
 *
 * Растим рантайм-путь (тот, что создал setupMorph в `from`): transform
 * scaleY вокруг низа каретки. Низ берём из атрибутов самого <rect> каретки
 * (он остаётся в DOM, просто скрыт) — так не нужен getBBox.
 */
import { DASH } from "./dash";
import { BACK_C1, CARET_TIMING, FLIGHT_MS, FLOAT_DIGITS, GROW_MS, LEAD_MS } from "./config";
import type { MorphJob } from "./motion";
import { devWarn } from "./warn";

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Обратный к easeInOutCubic из ./dash-flight.ts: доля пути → доля времени. */
const invEaseInOutCubic = (y: number): number =>
  y < 0.5 ? Math.cbrt(y / 4) : 1 - Math.cbrt(2 * (1 - y)) / 2;

/** easeOutBack: 0 → 0, 1 → 1, с перелётом в верхней позиции и оседанием. */
const easeOutBack = (t: number): number => {
  const u = t - 1;
  return 1 + (BACK_C1 + 1) * u * u * u + BACK_C1 * u * u;
};

const fmt = (v: number): string => String(Math.round(v * 10 ** FLOAT_DIGITS) / 10 ** FLOAT_DIGITS);

interface GrowthItem {
  path: SVGPathElement;
  pivot: number;
  startMs: number;
  growMs: number;
}

/** Планировщик роста для набора морфинг-единиц (jobs из ./motion.ts). */
export function createGrowth(jobs: MorphJob[]) {
  const triggers = DASH.triggers ?? {};
  const items: GrowthItem[] = [];
  for (const job of jobs) {
    // ключ триггера — это label каретки (caret_*), а не id пары (letter_*)
    const frac = triggers[job.caretKey];
    if (frac == null || !job.caret) continue;
    const y = Number(job.caret.getAttribute("y"));
    const h = Number(job.caret.getAttribute("height"));
    if (!Number.isFinite(y) || !Number.isFinite(h) || h <= 0) {
      devWarn(`[splash] ${job.id}: нет габаритов каретки — рост пропущен`);
      continue;
    }
    const timing = CARET_TIMING[job.caretKey];
    items.push({
      path: job.path,
      pivot: y + h,
      startMs: invEaseInOutCubic(clamp01(frac)) * FLIGHT_MS + (timing?.leadMs ?? LEAD_MS),
      growMs: timing?.growMs ?? GROW_MS,
    });
  }

  const setScale = ({ path, pivot }: GrowthItem, s: number): void => {
    path.setAttribute(
      "transform",
      `translate(0 ${fmt(pivot)}) scale(1 ${fmt(s)}) translate(0 ${fmt(-pivot)})`,
    );
  };

  return {
    /** Схлопнуть каретки (стартовое состояние полёта). */
    collapse(): void {
      for (const item of items) setScale(item, 0);
    },
    /** Обновить рост по доле времени полёта t ∈ [0,1]. */
    update(t: number): void {
      const ms = clamp01(t) * FLIGHT_MS;
      for (const item of items) {
        const k = clamp01((ms - item.startMs) / item.growMs);
        setScale(item, easeOutBack(k));
      }
    },
    /** Полный рост: снять transform (d = from, как создал setupMorph). */
    finish(): void {
      for (const item of items) item.path.removeAttribute("transform");
    },
  };
}
