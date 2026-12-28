/**
 * Справка и промт, вшитые в сборку: в Apps Script нет fs, а читатели
 * bot/brain (knowledge.ts, prompt.ts) по умолчанию читают файлы с диска.
 *
 * Сборка gas/ подменяет в этих модулях `import.meta.url` фиктивной базой с
 * путём от корня репозитория (gas/build.config.ts, плагин gasContentUrls):
 * `new URL("./prompts/00-persona.md", …)` даёт pathname `/bot/brain/prompts/…`,
 * то есть имя файла. Содержимое приходит строками через `?raw` — Vite вклеивает
 * его при сборке. Читатель ниже соединяет одно с другим и подставляется
 * инъекцией (KnowledgeDeps.read, PromptDeps.read): валидация справки и сборка
 * промта идут тем же кодом, что и на Vercel, — второй реализации контракта нет.
 */
import {
  createKnowledge,
  type KnowledgeItem,
  type KnowledgeStore,
} from "../bot/brain/knowledge.js";
import { systemPrompt } from "../bot/brain/prompt.js";
import type { Logger } from "../bot/log.js";
import KNOWLEDGE_RAW from "../bot/brain/knowledge.json?raw";
import PERSONA from "../bot/brain/prompts/00-persona.md?raw";
import RULES from "../bot/brain/prompts/10-rules.md?raw";
import KNOWLEDGE_SECTION from "../bot/brain/prompts/20-knowledge.md?raw";

// Ключи — пути от корня репозитория: так адресует файлы сборка Apps Script.
// Порядок разделов промта задаёт prompt.ts, не эта таблица.
const CONTENT: Record<string, string> = {
  "bot/brain/knowledge.json": KNOWLEDGE_RAW,
  "bot/brain/prompts/00-persona.md": PERSONA,
  "bot/brain/prompts/10-rules.md": RULES,
  "bot/brain/prompts/20-knowledge.md": KNOWLEDGE_SECTION,
};

/**
 * Читатель из сборки — та же функция для справки и промта. Файл опознаётся
 * по хвосту пути: в сборке Apps Script это ровно путь от корня репозитория
 * (фиктивная база), в vitest — тот же хвост у file://-адреса модуля.
 * @param {URL} url - Адрес, который построил модуль bot/brain.
 * @returns {string} Содержимое файла.
 * @throws {Error} Файла нет в сборке: в bot/brain добавили литерал, а здесь
 *   его не вшили — видимая ошибка, а не промт без раздела.
 */
export function createBundledRead(): (url: URL) => string {
  return (url: URL): string => {
    const path = url.pathname.replace(/^\//, "");
    const name = Object.keys(CONTENT).find(
      (candidate) => path === candidate || path.endsWith(`/${candidate}`),
    );
    if (name === undefined) throw new Error(`файл «${path}» не вшит в сборку Apps Script`);
    return CONTENT[name];
  };
}

/**
 * Хранилище справки из сборки: JSON-строка идёт через тот же read, что и файл
 * на Vercel, — валидация и fail-soft из knowledge.ts без изменений.
 * @param {Logger} log - Логгер деградаций (общий логгер сборки).
 * @returns {KnowledgeStore} Хранилище с load().
 */
export function createBundledKnowledge(log: Logger): KnowledgeStore {
  return createKnowledge({ log, read: createBundledRead() });
}

/**
 * Сборщик промта с читателем из сборки — для BrainDeps.prompt и админ-маршрута.
 * @param {KnowledgeItem[]} entries - Валидированные записи справки.
 * @returns {string} Готовый system-промт.
 */
export function bundledPrompt(entries: KnowledgeItem[]): string {
  return systemPrompt(entries, { read: createBundledRead() });
}
