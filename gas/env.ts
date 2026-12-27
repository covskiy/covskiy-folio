/**
 * Script Properties → конфиг: в Apps Script нет process.env, источник настроек —
 * свойства скрипта (редактор → Project Settings или clasp). Имена переменных
 * те же, что в `.env.example`; хранилище настраивается одним `RTDB_URL` вместо
 * пары Upstash (адрес читает газовый сборщик порта, не config). Парсинг и
 * дефолты — `createConfig` из bot/config.ts, без изменений: опечатка в свойстве
 * проявляется так же, как опечатка в env.
 */

import { createConfig, type AppConfig } from "../bot/config.js";

/** Источник свойств: PropertiesService.getScriptProperties().getProperties(). */
export type PropertiesSource = () => Record<string, string>;

/**
 * Свойства, которых ждёт рабочая сборка: для предупреждения в логе, не для
 * проверки — отсутствующее свойство деградирует так же, как на Vercel
 * (нейросеть не настроена → dumb-режим, база не настроена → без истории).
 */
export const EXPECTED_PROPERTIES = [
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_WEBHOOK_SECRET",
  "RTDB_URL",
  "LLM_1_BASE_URL",
  "LLM_1_MODEL",
  "LLM_1_API_KEY",
] as const;

/**
 * Конфиг из свойств скрипта.
 * @param {PropertiesSource} getProperties - Читатель свойств (инъекция для тестов).
 * @returns {AppConfig} Тот же ленивый конфиг, что и от process.env.
 */
export function configFromProperties(getProperties: PropertiesSource): AppConfig {
  return createConfig({ ...getProperties() });
}

/**
 * Имена отсутствующих или пустых ожидаемых свойств.
 * @param {Record<string,string>} properties - Свойства скрипта.
 * @returns {string[]} Отсутствующие имена; пустой массив — всё на месте.
 */
export function missingProperties(properties: Record<string, string>): string[] {
  return EXPECTED_PROPERTIES.filter((name) => !properties[name]?.trim());
}
