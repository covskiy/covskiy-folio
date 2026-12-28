/**
 * Стаб node:fs для сборки Apps Script. Модуль импортируется литералом в
 * bot/brain (так его затрейсивает node-file-trace на Vercel), но дефолтные
 * читатели в Apps Script не выполняются: контент приходит через gas/content.ts.
 * Вызов стаба — видимая ошибка сборки, а не тишина.
 */
export function readFileSync(): string {
  throw new Error(
    "node:fs недоступен в Apps Script: читатель контента не подставлен (gas/content.ts)",
  );
}
