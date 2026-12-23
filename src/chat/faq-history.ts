// История сообщений веб-справки по образцу флага splash-seen
// (src/anim/splash/index.ts): sessionStorage, try/catch вокруг getItem/setItem,
// при недоступном хранилище история просто живёт в памяти окна. Сервер ничего
// не сохраняет — предыдущие реплики клиент присылает вместе с новым вопросом.

/** Реплика диалога в формате, совместимом с brain.answer(). */
export interface FaqMessage {
  role: "user" | "assistant";
  content: string;
}

const HISTORY_KEY = "faq-history";
// Капы истории: 20 сообщений и 4000 символов на реплику. Зеркалят серверные
// капы (bot/http/webchat.ts: MAX_HISTORY_MESSAGES / MAX_HISTORY_CONTENT_LENGTH)
// и капы Telegram-истории (bot/store.ts). Вопрос клиент ограничивает 2000
// символами (maxlength поля), ответ ассистента может быть длиннее.
const MAX_HISTORY_MESSAGES = 20;
const MAX_HISTORY_CONTENT_LENGTH = 4_000;

/** Отбросить битые записи, срезать длинные реплики и ограничить число сообщений. */
function cap(messages: readonly unknown[]): FaqMessage[] {
  return messages
    .filter(
      (item): item is FaqMessage =>
        typeof item === "object" &&
        item !== null &&
        ((item as FaqMessage).role === "user" || (item as FaqMessage).role === "assistant") &&
        typeof (item as FaqMessage).content === "string",
    )
    .map(({ role, content }) => ({ role, content: content.slice(0, MAX_HISTORY_CONTENT_LENGTH) }))
    .slice(-MAX_HISTORY_MESSAGES);
}

/** Прочитать историю из sessionStorage; битые данные и недоступное хранилище → []. */
export function loadFaqHistory(): FaqMessage[] {
  try {
    const raw = sessionStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? cap(parsed) : [];
  } catch {
    return [];
  }
}

/** Сохранить историю (с капами) в sessionStorage; ошибка хранилища не мешает диалогу. */
export function saveFaqHistory(messages: readonly FaqMessage[]): void {
  try {
    sessionStorage.setItem(HISTORY_KEY, JSON.stringify(cap(messages)));
  } catch {
    // приватный режим / квота — история проживёт до перезагрузки в памяти
  }
}

/** «Новый диалог»: очистить историю в sessionStorage. */
export function clearFaqHistory(): void {
  try {
    sessionStorage.removeItem(HISTORY_KEY);
  } catch {
    // хранилище недоступно — очищать нечего
  }
}
