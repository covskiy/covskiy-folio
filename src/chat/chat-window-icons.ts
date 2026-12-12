/** Иконки окна чата — штриховые, в стиле иконок сайта (наковальня и значок
    поворота в разметке страниц): сетка 24, stroke 2, круглые концы и углы.
    Атрибуты корня ставит chatWindowIcon(), здесь — только содержимое.

    Значения — прежние глифы кнопок старого окна, но не юникодом: помощь,
    новый диалог, закрыть, отправить. Пути — lucide-static 1.91.0 (ISC):
    circle-question-mark, rotate-cw, x, arrow-right — без правок. */

export type ChatWindowIcon = "help" | "new" | "close" | "send";

export const CHAT_WINDOW_ICON_VIEWBOX = "0 0 24 24";

/** Внутренности <svg> без корневого элемента. */
export const CHAT_WINDOW_ICONS: Readonly<Record<ChatWindowIcon, string>> = {
  help: '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
  new: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  send: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
};

/** Готовый inline-SVG: краска — currentColor, без доступного имени (его
    несёт кнопка через aria-label). Статическая строка, не данные ответа. */
export const chatWindowIcon = (icon: ChatWindowIcon): string =>
  `<svg class="chat-window-icon" viewBox="${CHAT_WINDOW_ICON_VIEWBOX}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CHAT_WINDOW_ICONS[icon]}</svg>`;
