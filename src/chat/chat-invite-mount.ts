/**
 * Плашка-приглашение справки и запуск окна — точка входа общего boot
 * (`src/pages/common.ts`, по `page-ready`).
 *
 * В HTML уже лежит `<div class="faq-invite" data-faq-invite>Нейросправка</div>`.
 * Здесь этот же узел обогащается до плашки (5 слоёв темы, глиф, доступная
 * роль) — новый узел не создаётся, якорь причала остаётся тем же.
 *
 * Окно приезжает ленивым чанком (tasks/07, шаг 3.8): код окна, адрес бота и
 * стили окна (chat-window.css импортирован в chat-window.ts) не входят в
 * общий бандл — автоматический сканер не находит в нём ни окна, ни адреса
 * бота, а до первого клика страница не делает ни одного запроса к ним.
 * Динамический импорт — по первому клику; Vite грузит CSS чанка до исполнения
 * его кода, так что неоформленного окна не вспыхивает.
 *
 * Первый кадр разворачивания ставится синхронно в стеке обработчика клика,
 * когда чанк уже есть (инвариант I4 chat-motion.md): это момент прихода чанка
 * для первого открытия и сам клик — для всех следующих. Пока чанк в пути,
 * на кнопке стоит `aria-busy="true"`, повторные клики не дублируют загрузку.
 */
import { CHAT_INVITE_ICON_HEAD, CHAT_INVITE_ICON_VIEWBOX } from "./chat-invite-icon";

/** id окна: на него смотрит aria-controls кнопки плашки. */
export const FAQ_WINDOW_ID = "faq-window";

/** Модуль окна (chat-window.ts) — только тип: статического импорта здесь нет. */
export type FaqWindowModule = typeof import("./chat-window");

/**
 * Загрузчик модуля окна: в бандле — динамический импорт; может вернуть модуль
 * сразу (тесты: окно уже под рукой, первый кадр — синхронно в клике).
 */
export type FaqWindowLoader = () => Promise<FaqWindowModule> | FaqWindowModule;

const defaultLoader: FaqWindowLoader = () => import("./chat-window");

const isPromiseLike = (
  value: Promise<FaqWindowModule> | FaqWindowModule,
): value is Promise<FaqWindowModule> =>
  typeof (value as Promise<FaqWindowModule>).then === "function";

const inviteLayer = (ariaHidden: boolean): string => `
      <span class="faq-invite-layer"${ariaHidden ? ' aria-hidden="true"' : ""}>
        <span class="faq-invite-label">
          <svg
            class="faq-invite-icon"
            data-faq-invite-icon
            viewBox="${CHAT_INVITE_ICON_VIEWBOX}"
            fill="none"
            aria-hidden="true"
          >
            <path d="${CHAT_INVITE_ICON_HEAD}" fill="currentColor" />
          </svg>
          <span class="faq-invite-text">Нейросправка</span>
        </span>
      </span>`;

/**
 * Обогатить приглашение до плашки и повесить запуск окна.
 * Окно, поле ввода и запросы к боту не существуют до первого клика.
 * @param {FaqWindowLoader} [load] - Загрузчик модуля окна (по умолчанию —
 *   динамический импорт chat-window.ts).
 * @returns {() => void} Teardown (pagehide): снимает обработчики и разбирает
 *   окно, если оно было смонтировано.
 */
export function initFaqInvite(load: FaqWindowLoader = defaultLoader): () => void {
  const inviteEl = document.querySelector<HTMLElement>("[data-faq-invite]");
  if (!inviteEl) return () => {};

  inviteEl.innerHTML = `
    <div
      class="faq-invite-button"
      data-faq-invite-button
      role="button"
      tabindex="0"
      aria-label="Нейросправка"
      aria-expanded="false"
      aria-controls="${FAQ_WINDOW_ID}"
    >${inviteLayer(false)}${inviteLayer(true).repeat(4)}</div>
  `;

  const inviteButtonEl = inviteEl.querySelector<HTMLElement>(".faq-invite-button")!;
  // Модуль окна после загрузки и загрузка в полёте; disposed — teardown ушёл,
  // опоздавший чанк окно не откроет.
  let windowModule: FaqWindowModule | null = null;
  let loading: Promise<void> | null = null;
  let disposed = false;

  // aria-busy — токен «true» явной строкой: булево-атрибут с пустым значением
  // не является корректным ARIA-значением.
  const setBusy = (value: boolean): void => {
    if (value) inviteButtonEl.setAttribute("aria-busy", "true");
    else inviteButtonEl.removeAttribute("aria-busy");
  };

  const activate = (): void => {
    // Чанк уже здесь (повторное открытие): первый кадр — синхронно в клике.
    if (windowModule) {
      windowModule.openFaqWindow(inviteEl, inviteButtonEl);
      return;
    }
    // Чанк в пути: один запрос на все клики, окно откроется по его приходе.
    if (loading) return;
    const loaded = load();
    if (!isPromiseLike(loaded)) {
      windowModule = loaded;
      windowModule.openFaqWindow(inviteEl, inviteButtonEl);
      return;
    }
    setBusy(true);
    loading = Promise.resolve(loaded)
      .then(
        (api) => {
          windowModule = api;
          if (!disposed) api.openFaqWindow(inviteEl, inviteButtonEl);
        },
        (error: unknown) => {
          // Чанк не пришёл (сеть): окно не открывается, ошибка — в консоль;
          // следующий клик пробует снова.
          console.error("[faq-invite] окно справки не загрузилось:", error);
        },
      )
      .finally(() => {
        loading = null;
        setBusy(false);
      });
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    activate();
  };
  inviteButtonEl.addEventListener("click", activate);
  inviteButtonEl.addEventListener("keydown", onKeyDown);

  return () => {
    disposed = true;
    inviteButtonEl.removeEventListener("click", activate);
    inviteButtonEl.removeEventListener("keydown", onKeyDown);
    windowModule?.destroyFaqWindow();
    windowModule = null;
  };
}
