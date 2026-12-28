/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Адрес бота веб-справки (src/chat/chat-api.ts): путь same-origin (умолчание
   *  /api/faq) или https-адрес веб-приложения Apps Script (кросс-origin). */
  readonly VITE_BOT_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
