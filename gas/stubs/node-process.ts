/**
 * Стаб node:process для сборки Apps Script. Дефолтный config в bot/config.ts
 * читает process.env — здесь это пустой объект: дефолтные сборки модулей
 * остаются для Vercel и в Apps Script не используются, рабочий конфиг строится
 * из Script Properties (gas/env.ts) и инжектируется.
 */
export default { env: {} as Record<string, string | undefined> };
