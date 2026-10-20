/**
 * Полёт дефиса по петле `dash_trajectory` (порт ./dash-flight.js эталона).
 *
 * Идея: на петле виден ровно один отрезок stroke — «дефис». Он уезжает по
 * петле и возвращается в позицию покоя, где геометрически совпадает с
 * дефисом, поэтому «прилетевший» stroke неотличим от настоящего дефиса
 * (отдельный элемент не нужен).
 *
 * Как это устроено:
 *  - stroke-dasharray = [w, length − w] → на петле ровно один отрезок длиной w
 *    (w — ширина дефиса, length — длина петли; оба из ./dash.ts);
 *  - видимый отрезок занимает дугу [−offset, −offset + w] (mod length), значит
 *    при offset = restOffset (= w) он ложится на последние w единиц петли, а они
 *    совпадают с дефисом — это и есть покой;
 *  - анимация offset: restOffset → restOffset − length прогоняет дефис по всей
 *    петле и возвращает в покой (период = length).
 *
 * getTotalLength() не используется: length запечён генератором эталона
 * (детерминизм).
 *
 * Каждый кадр полёта зовёт onFrame(t) — на нём растут каретки
 * (./caret-grow.ts).
 */
import { DASH } from "./dash";
import { FLIGHT_MS } from "./config";
import { devWarn } from "./warn";

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
/** Разгон и мягкое торможение к позиции покоя («прибежал и остановился»). */
const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Элемент по inkscape:label в корне заставки (id петли совпадает не всегда). */
export function byLabel(label: string): SVGElement | null {
  const root = document.querySelector("[data-intro-splash]");
  if (!root) return null;
  const byId = root.querySelector<SVGElement>(`[id="${label}"]`);
  if (byId) return byId;
  const byInkscape = [...root.querySelectorAll<SVGElement>("[id]")].find(
    (el) => el.getAttribute("inkscape:label") === label,
  );
  return byInkscape ?? null;
}

/** id текущего кадра пролёта — чтобы перезапуск отменял старый цикл. */
let rafId: number | null = null;

/** Ставит покой: один отрезок-дефис длиной w на петле, поверх буквы-дефиса. */
function applyRestStyle(el: SVGElement): void {
  el.style.display = "inline";
  el.style.fill = "none";
  // Чёрный дефис эталона заменён на раскалённый глоу палитры проекта.
  el.style.stroke = "var(--color-accent-hot)";
  el.style.strokeWidth = String(DASH.dash.h);
  el.style.strokeLinecap = "butt";
  el.style.strokeDasharray = `${DASH.dash.w} ${DASH.length - DASH.dash.w}`;
  el.setAttribute("stroke-dashoffset", String(DASH.restOffset));
}

/**
 * Проигрывает полёт дефиса; по завершении (или если петли нет) зовёт onDone.
 * onFrame (если задан) вызывается каждый кадр с долей времени полёта
 * t ∈ [0,1] — на нём растут каретки.
 */
export function playDashFlight(onDone: () => void, onFrame?: (t: number) => void): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;

  const el = byLabel("dash_trajectory");
  if (!el) {
    devWarn("[splash] путь dash_trajectory не найден — полёт дефиса пропущен");
    onDone?.();
    return;
  }

  applyRestStyle(el);

  let startedAt: number | null = null;
  const step = (now: number): void => {
    startedAt ??= now;
    const t = clamp01((now - startedAt) / FLIGHT_MS);
    const offset = DASH.restOffset - easeInOutCubic(t) * DASH.length;
    el.setAttribute("stroke-dashoffset", String(offset));
    onFrame?.(t);
    if (t < 1) {
      rafId = requestAnimationFrame(step);
      return;
    }
    el.setAttribute("stroke-dashoffset", String(DASH.restOffset));
    rafId = null;
    onDone?.();
  };
  rafId = requestAnimationFrame(step);
}

/** Отменить полёт (teardown). */
export function stopDashFlight(): void {
  if (rafId === null) return;
  cancelAnimationFrame(rafId);
  rafId = null;
}
