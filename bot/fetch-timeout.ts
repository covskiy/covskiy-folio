/**
 * init запроса с таймаутом рядом с signal — шов для шима fetch в Apps Script.
 *
 * Нативный fetch берёт таймаут из signal (AbortSignal.timeout), а шим в
 * Apps Script прочесть его из сигнала не может: там секундный таймаут
 * берётся из поля timeoutMs (план tasks/07, §5). Нативный fetch неизвестное
 * поле игнорирует, поэтому один init работает в обоих рантаймах.
 *
 * @param {T} init - Поля RequestInit (method, headers, body, …).
 * @param {number} timeoutMs - Таймаут запроса в миллисекундах.
 * @returns {T & {timeoutMs: number; signal: AbortSignal}} Тот же init с signal и timeoutMs.
 */
export function withTimeout<T extends RequestInit>(
  init: T,
  timeoutMs: number,
): T & { timeoutMs: number; signal: AbortSignal } {
  return { ...init, signal: AbortSignal.timeout(timeoutMs), timeoutMs };
}
