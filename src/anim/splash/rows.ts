/**
 * Подъём строк 2–3 (порт ./rows.js эталона).
 *
 * Строки — обычный HTML-текст вне SVG, поэтому они не участвуют в
 * морфинге. После его окончания строки поднимаются снизу (translateY) и
 * проявляются (opacity) двумя шагами:
 *   1) «РАЗРАБОТКА»;
 *   2) блок строки 3 — «в экосистеме» и «Javascript» одновременно.
 * Шаг задаётся атрибутом `data-intro-splash-step`, все тайминги — в
 * ./config.ts.
 *
 * Стартовое состояние (строки скрыты и сдвинуты вниз) задаёт CSS под
 * `@media (scripting: enabled)`. Этот модуль ведёт анимацию через rAF и по
 * завершении снимает inline-стили, оставляя финальное состояние в CSS
 * (`[data-intro-splash][data-rows="in"]`).
 */
import { ROWS_DELAY_MS, ROWS_MS, ROWS_RISE_EM, ROWS_STAGGER_MS } from "./config";

const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;

/** id текущего кадра — чтобы перезапуск отменял старый цикл. */
let rafId: number | null = null;

const overlay = (): HTMLElement | null =>
  document.querySelector<HTMLElement>("[data-intro-splash]");

function lines(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("[data-intro-splash-row]")];
}

function clearInline(els: HTMLElement[]): void {
  for (const el of els) {
    el.style.removeProperty("opacity");
    el.style.removeProperty("transform");
  }
}

/** Финальное состояние: строки на своих местах (без анимации). */
export function showRows(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
  overlay()?.setAttribute("data-rows", "in");
  clearInline(lines());
}

/** Сброс к стартовому состоянию (CSS под `@media (scripting: enabled)`):
    строки скрыты и сдвинуты вниз. */
export function resetRows(): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
  overlay()?.removeAttribute("data-rows");
  clearInline(lines());
}

/**
 * Поднимает строки снизу; по завершении зовёт onDone.
 * Повторный вызов отменяет предыдущий цикл и начинает с первого кадра.
 */
export function playRows(onDone: () => void): void {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
  overlay()?.removeAttribute("data-rows");
  const els = lines();
  if (!els.length) {
    showRows();
    onDone?.();
    return;
  }

  const items = els.map((el) => {
    const step = Number(el.dataset.introSplashStep) || 0;
    // 1em — от собственного кегля строки: у строки 2 и блока строки 3
    // подъём разный по пикселям, но одинаковый по оптике.
    const fontSize = parseFloat(getComputedStyle(el).fontSize) || 16;
    return {
      el,
      delayMs: ROWS_DELAY_MS + step * ROWS_STAGGER_MS,
      risePx: ROWS_RISE_EM * fontSize,
    };
  });
  const totalMs = Math.max(...items.map((it) => it.delayMs + ROWS_MS));

  let startedAt: number | null = null;
  const step = (now: number): void => {
    startedAt ??= now;
    const elapsed = now - startedAt;
    for (const it of items) {
      const p = clamp01((elapsed - it.delayMs) / ROWS_MS);
      const e = easeOutCubic(p);
      it.el.style.opacity = String(e);
      it.el.style.transform = `translateY(${(1 - e) * it.risePx}px)`;
    }
    if (elapsed < totalMs) {
      rafId = requestAnimationFrame(step);
      return;
    }
    rafId = null;
    showRows();
    onDone?.();
  };
  rafId = requestAnimationFrame(step);
}

/** Отменить подъём строк (teardown). */
export function stopRows(): void {
  if (rafId === null) return;
  cancelAnimationFrame(rafId);
  rafId = null;
}
