// Окно чата — причал плашки-приглашения (пока home, десктоп).
//
// Два fixed-узла в <body> с общим правым краем (токен --chat-dock-right):
// плашка — закрытое состояние, шириной по контенту (около 18u) и 3.6u в
// высоту; окно — открытое, 38u × 52u, стоит
// на нижней кромке, как плашка. Клик по плашке разворачивает окно из её
// прямоугольника, закрытие (✕, Escape) сворачивает обратно; движение —
// chat-window-motion.ts.
//
// Скролл окно не трогает: у модуля нет ScrollTrigger. Плашка въезжает с
// панелью Главы II (chat-invite.ts, containerAnimation), окно — статичный
// оверлей. Поэтому сворачивание всегда идёт к прямоугольнику плашки
// «сейчас»: на Hero плашка за правой кромкой, и окно уезжает туда же.
//
// Пока окно открыто, плашка скрыта (data-chat-open): тон плашки
// инвертируется по секциям, и стык двух узлов пришлось бы рисовать.
//
// Логика диалога: транскрипт на странице — только до перезагрузки (история
// держит сервер в Redis по sessionId из localStorage, TTL 24 ч); бутстрап
// (чипсы + текст помощи) грузится GET /api/chat один раз за жизнь страницы;
// /help и /start — локально, без POST; ошибка сети — системным сообщением.
import {
  askChat,
  fetchChatBootstrap,
  getSessionId,
  renewSessionId,
  type ChatBootstrap,
  type ChatChip,
} from "./chat-api";
// Единый источник текста помощи на оба канала: bot/brain/help.ts — модуль без
// импортов и node-зависимостей, поэтому в бандл клиента уходит только строковая
// константа, а не серверный код (дублировать текст помощи в src/ не нужно).
import { HELP_TEXT_WEBCHAT_FALLBACK } from "../../bot/brain/help.js";
import { collapseChatInviteGlyph } from "./chat-invite";
import {
  CHAT_INVITE_ICON_CHAT,
  CHAT_INVITE_ICON_HEAD,
  CHAT_INVITE_ICON_VIEWBOX,
} from "./chat-invite-icon";
import { chatWindowIcon } from "./chat-window-icons";
import {
  foldChatWindow,
  killChatWindowMotion,
  unfoldChatWindow,
  type ChatAnchor,
} from "./chat-window-motion";

const GREETING =
  "Привет! Я справка этого сайта — отвечу на вопросы о владельце. Спроси что-нибудь 🙂";
const ERROR_TEXT = "Не получилось связаться с сервером. Попробуй ещё раз чуть позже.";

/** id окна: на него смотрит aria-controls кнопки плашки. */
const WINDOW_ID = "chat-window";

interface BubbleMessage {
  role: "user" | "assistant";
  content: string;
  /** Только у ответов: 'dumb' — офлайн-справка без нейросети */
  mode?: "llm" | "dumb";
}

/** Прямоугольник без служебных полей DOMRect. */
type FrameBox = Pick<DOMRect, "left" | "right" | "width">;

/** Элемент целиком в кадре по горизонтали. Плашка fixed у нижней кромки,
    проверять достаточно левый и правый край. */
export function isInFrame(rect: FrameBox, viewportWidth: number): boolean {
  return rect.width > 0 && rect.left >= 0 && rect.right <= viewportWidth;
}

/** Доля раскрытия слоя темы плашки, 0…1: слои 1…4 закрыты правилом
    `clip-path: inset(0 0 0 100%)` и раскрываются справа налево, так что
    раскрытие — единица минус левое поле. Chrome отдаёт проценты, Firefox —
    пиксели; читаются оба (пиксели — только при известной ширине слоя).
    Не-inset (jsdom, старый движок) — слой закрыт. */
export function layerReveal(clipPath: string, width: number): number {
  const values = /^inset\((.*)\)$/i.exec(clipPath.trim())?.[1]?.trim().split(/\s+/);
  if (!values || values.length < 4) return 0;
  const token = values[3];
  const left = parseFloat(token);
  if (Number.isNaN(left)) return 0;
  if (token.endsWith("%")) return Math.min(1, Math.max(0, 1 - left / 100));
  if (width <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - left / width));
}

/** Номер слоя, накрывающего центр плашки: последний раскрытый больше чем
    наполовину, иначе база (0). */
export function topLayerIndex(reveals: readonly number[]): number {
  for (let i = reveals.length - 1; i > 0; i--) {
    if (reveals[i] >= 0.5) return i;
  }
  return 0;
}

/**
 * Монтирует чат в <body>: плашку-приглашение и окно диалога с чипсами и
 * формой отправки. Возвращает teardown страницы (pagehide).
 */
export function mountChatWindow(): () => void {
  // Плашка-приглашение: закрытое состояние чата. Въезд с панелью Главы II,
  // слои темы и hover-морф глифа ведёт chat-invite.ts (home, десктоп); здесь
  // только DOM и клик. Надпись «Нейросправка» + глиф ассистента: 5 слоёв
  // темы, копия подписи в каждом — только краска; доступное имя кнопки
  // задаёт aria-label.
  const inviteEl = document.createElement("div");
  inviteEl.className = "chat-invite";
  inviteEl.setAttribute("data-chat-invite", "");
  const inviteLayer = (ariaHidden: boolean): string => `
      <span class="chat-invite-layer"${ariaHidden ? ' aria-hidden="true"' : ""}>
        <span class="chat-invite-label">
          <svg
            class="chat-invite-icon"
            data-chat-invite-icon
            viewBox="${CHAT_INVITE_ICON_VIEWBOX}"
            fill="none"
            aria-hidden="true"
          >
            <path d="${CHAT_INVITE_ICON_HEAD}" fill="currentColor" />
          </svg>
          Нейросправка
        </span>
      </span>`;
  inviteEl.innerHTML = `
    <button
      class="chat-invite-button"
      type="button"
      aria-label="Нейросправка"
      aria-expanded="false"
      aria-controls="${WINDOW_ID}"
    >${inviteLayer(false)}${inviteLayer(true).repeat(4)}</button>
  `;

  // Окно: открытое состояние. Глиф шапки — «окно чата» в акценте, то есть
  // hover-состояние плашки в момент клика. Кнопки шапки — квадратные ячейки
  // со штриховыми иконками; имена — aria-label.
  // data-lenis-prevent на корне: колесо над окном не листает историю.
  // Селекторы из JS — только data-*; классы — стили.
  const windowEl = document.createElement("section");
  windowEl.className = "chat-window";
  windowEl.id = WINDOW_ID;
  windowEl.setAttribute("data-chat-window", "");
  windowEl.setAttribute("data-lenis-prevent", "");
  windowEl.setAttribute("aria-label", "Чат-справка");
  windowEl.hidden = true;
  windowEl.innerHTML = `
    <div class="chat-window-head" data-chat-window-head>
      <svg
        class="chat-window-glyph"
        data-chat-window-glyph
        viewBox="${CHAT_INVITE_ICON_VIEWBOX}"
        fill="none"
        aria-hidden="true"
      >
        <path d="${CHAT_INVITE_ICON_CHAT}" fill="currentColor" />
      </svg>
      <span class="chat-window-title">Нейросправка</span>
      <!-- ячейки действий: chat-window-motion.ts растит их ширину от нуля во
           второй половине разворачивания — на первом кадре подпись шапки
           получает всю ширину плашки -->
      <span class="chat-window-actions">
        <button class="chat-window-action" type="button" data-chat-window-help aria-label="Помощь" title="Помощь">${chatWindowIcon("help")}</button>
        <button class="chat-window-action" type="button" data-chat-window-new aria-label="Новый диалог" title="Новый диалог">${chatWindowIcon("new")}</button>
        <button class="chat-window-action" type="button" data-chat-window-close aria-label="Закрыть чат">${chatWindowIcon("close")}</button>
      </span>
    </div>
    <!-- поле под шапкой — видимая часть тела: растёт вместе с окном и обрезает
         тело, чтобы оно не заходило под шапку -->
    <div class="chat-window-main">
      <!-- тело — лента и форма — всегда полного размера, прижато к правому
           нижнему углу поля (chat-window.css): разворачивание меняет только
           коробку окна, раскладку ленты твин не пересчитывает -->
      <div class="chat-window-body">
        <div class="chat-window-log" data-chat-window-log data-chat-window-reveal role="log" aria-live="polite"></div>
        <!-- форма — без data-chat-window-reveal: ей гасится только opacity, чтобы
             поле приняло фокус на первом кадре (chat-window-motion.ts) -->
        <form class="chat-window-form" data-chat-window-form>
          <input
            class="chat-window-input"
            data-chat-window-input
            type="text"
            aria-label="Сообщение"
            placeholder="Спросите что-нибудь…"
            autocomplete="off"
            maxlength="2000"
          />
          <button class="chat-window-send" type="submit" data-chat-window-send aria-label="Отправить">${chatWindowIcon("send")}</button>
      </form>
      </div>
    </div>
  `;

  // окно позже плашки: при равном z-index оно рисуется поверх
  document.body.append(inviteEl, windowEl);

  const inviteButtonEl = inviteEl.querySelector<HTMLButtonElement>(".chat-invite-button")!;
  // слои темы плашки — их тон окно берёт на первый кадр
  const inviteLayers = [...inviteEl.querySelectorAll<HTMLElement>(".chat-invite-layer")];
  const logEl = windowEl.querySelector<HTMLElement>("[data-chat-window-log]")!;
  const formEl = windowEl.querySelector<HTMLFormElement>("[data-chat-window-form]")!;
  const inputEl = windowEl.querySelector<HTMLInputElement>("[data-chat-window-input]")!;
  const helpEl = windowEl.querySelector<HTMLButtonElement>("[data-chat-window-help]")!;
  const newEl = windowEl.querySelector<HTMLButtonElement>("[data-chat-window-new]")!;
  const closeEl = windowEl.querySelector<HTMLButtonElement>("[data-chat-window-close]")!;

  // sessionId переживает перезагрузку (localStorage), сам транскрипт — нет:
  // контекст диалога держит сервер в Redis (TTL 24ч), перезагрузка → пустый чат.
  let sessionId = getSessionId();
  let busy = false;
  let opened = false;
  // Текущий ряд чипов (стартовые чипсы или подсказки dumb-fallback — один
  // элемент .chat-window-chips в ленте); null — на экране его нет.
  let chipsEl: HTMLElement | null = null;
  // Чипсы уместны только в пустом диалоге: показываются при первом
  // открытии и после «нового диалога»; начатый диалог повторному открытию
  // окна чипсы не возвращает.
  let chipsShown = false;
  // Бутстрап (чипсы + help) — один сетевой запрос за жизнь страницы: промт
  // мемоизируется, повторные клики «?» и открытия читают кэш.
  let bootstrapPromise: Promise<ChatBootstrap> | null = null;

  function ensureBootstrap(): Promise<ChatBootstrap> {
    bootstrapPromise ??= fetchChatBootstrap();
    return bootstrapPromise;
  }

  function scrollToEnd(): void {
    logEl.scrollTop = logEl.scrollHeight;
  }

  function focusInput(): void {
    // preventScroll: браузер не подскроллит страницу к окну и не дёрнет пин
    if (opened) inputEl.focus({ preventScroll: true });
  }

  /** Снимок плашки для движения: прямоугольник и тон верхнего слоя. Берётся
      заново на каждое действие — скролл сдвигает плашку въездом. */
  function snapAnchor(): ChatAnchor {
    const reveals = inviteLayers.map((layer) =>
      layerReveal(getComputedStyle(layer).clipPath, layer.offsetWidth),
    );
    const layer = inviteLayers[topLayerIndex(reveals)] ?? inviteEl;
    const style = getComputedStyle(layer);
    const icon = layer.querySelector<SVGElement>(".chat-invite-icon");
    return {
      rect: inviteEl.getBoundingClientRect(),
      background: style.backgroundColor,
      color: style.color,
      glyph: icon ? getComputedStyle(icon).color : style.color,
    };
  }

  function open(): void {
    if (opened) return;
    opened = true;
    inviteButtonEl.setAttribute("aria-expanded", "true");
    const anchor = snapAnchor();
    // hover-морф плашки слушает только pointer/focus: скрытому элементу
    // браузер может не прислать pointerleave — глиф возвращаем в «голову» сами
    collapseChatInviteGlyph();
    inviteEl.setAttribute("data-chat-open", "");
    windowEl.removeAttribute("inert");
    windowEl.hidden = false;
    // первый кадр ставится синхронно — до первой отрисовки окна
    unfoldChatWindow(windowEl, anchor);
    focusInput();
    if (!chipsShown) {
      chipsShown = true;
      void ensureBootstrap().then((data) => {
        // Пока бутстрап летел, диалог мог начаться (busy) или «?» уже
        // нарисовал свои чипсы (chipsEl) — тогда ничего не добавляем.
        if (opened && !busy && !chipsEl) renderChips(data.chips);
      });
    }
    // Ставится на первом кадре, когда окно ещё размером с плашку: лента уже
    // в полной геометрии (тело постоянного размера, chat-window.css), поэтому
    // позиция валидна весь твин — браузеру нечего подгонять по ходу роста.
    scrollToEnd();
  }

  function close(): void {
    if (!opened) return;
    opened = false;
    inviteButtonEl.setAttribute("aria-expanded", "false");
    // на время сворачивания окно не получает фокус и клики
    windowEl.setAttribute("inert", "");
    foldChatWindow(windowEl, snapAnchor(), () => {
      windowEl.hidden = true;
      windowEl.removeAttribute("inert");
      inviteEl.removeAttribute("data-chat-open");
      // фокус возвращается плашке, только если она в кадре: на Hero она за
      // правой кромкой, и фокус ушёл бы в невидимую кнопку
      if (isInFrame(inviteEl.getBoundingClientRect(), document.documentElement.clientWidth)) {
        inviteButtonEl.focus({ preventScroll: true });
      }
    });
  }

  inviteButtonEl.addEventListener("click", open);
  closeEl.addEventListener("click", close);
  // Общий teardown страницы (pagehide) снимает document-level слушатели.
  const onKeydown = (event: KeyboardEvent): void => {
    // меню закрывается своим Escape — одно нажатие не закрывает оба
    if (event.key === "Escape" && !document.querySelector("dialog[data-menu][open]")) close();
  };
  document.addEventListener("keydown", onKeydown);

  function addMessage(message: BubbleMessage): void {
    const bubble = document.createElement("div");
    bubble.className = `chat-window-msg chat-window-msg--${message.role}`;

    const text = document.createElement("p");
    text.className = "chat-window-text";
    text.textContent = message.content;
    bubble.append(text);

    if (message.role === "assistant" && message.mode === "dumb") {
      const badge = document.createElement("span");
      badge.className = "chat-window-badge";
      badge.textContent = "офлайн-справка";
      bubble.append(badge);
    }

    logEl.append(bubble);
    scrollToEnd();
  }

  function showTyping(): HTMLElement {
    const bubble = document.createElement("div");
    bubble.className = "chat-window-msg chat-window-msg--assistant chat-window-msg--typing";
    for (let i = 0; i < 3; i++) bubble.append(document.createElement("span"));
    logEl.append(bubble);
    scrollToEnd();
    return bubble;
  }

  // Чипсы-подсказки и подсказки dumb-fallback — один ряд в ленте: любая
  // новая реплика (вопрос, команда, помощь) убирает предыдущий ряд.
  function removeChips(): void {
    chipsEl?.remove();
    chipsEl = null;
  }

  // Ряд чипов из готового списка (бутстрап или подсказки dumb-fallback):
  // синхронный — сетевого запроса внутри нет, данные уже на клиенте.
  function renderChips(chips: ChatChip[]): void {
    removeChips();
    if (chips.length === 0) return;
    chipsEl = document.createElement("div");
    chipsEl.className = "chat-window-chips";
    for (const chip of chips) {
      chipsEl.append(renderChip(chip));
    }
    logEl.append(chipsEl);
    scrollToEnd();
  }

  // Клик по чипу = отправить его текст как обычный вопрос.
  function renderChip(chip: ChatChip): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chat-window-chip";
    button.textContent = chip.title;
    button.addEventListener("click", () => {
      if (!busy) void sendMessage(chip.title);
    });
    return button;
  }

  // Кнопка «?» — offline-помощь об интерфейсе: текст помощи из бутстрапа
  // (пустой или неответивший GET подменяется запасным текстом из bot/brain/help.ts)
  // плюс чипсы тем, если они есть. В POST не ходит и в серверную историю не
  // попадает; busy не даёт вставить помощь между вопросом и ответом в полёте
  // и гасит двойной клик.
  async function showHelp(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      const data = await ensureBootstrap();
      removeChips();
      addMessage({ role: "assistant", content: data.help || HELP_TEXT_WEBCHAT_FALLBACK });
      renderChips(data.chips);
    } finally {
      busy = false;
      focusInput();
    }
  }

  helpEl.addEventListener("click", () => {
    void showHelp();
  });

  function showGreeting(): void {
    addMessage({ role: "assistant", content: GREETING });
  }

  // Кнопка «новый диалог»: новый sessionId — старый ключ Redis истечёт по TTL.
  newEl.addEventListener("click", () => {
    if (busy) return;
    sessionId = renewSessionId();
    logEl.replaceChildren();
    chipsEl = null;
    // Чипсы нового диалога рисуются ниже; повторному открытию они не нужны.
    chipsShown = true;
    showGreeting();
    // Чипсы — из уже загруженного бутстрапа: новый сетевой запрос не нужен.
    void ensureBootstrap().then((data) => {
      if (!busy && !chipsEl) renderChips(data.chips);
    });
    focusInput();
  });

  // Локальные команды вебчата — только точное совпадение после trim() и
  // toLowerCase(): «/help extra» уходит в POST обычным вопросом. Команда видна
  // как реплика пользователя, ответ ассистента локальный: в POST и серверную
  // историю она не ходит.
  async function runLocalCommand(content: string, command: "/help" | "/start"): Promise<void> {
    busy = true;
    try {
      const data = await ensureBootstrap();
      removeChips();
      addMessage({ role: "user", content });
      if (command === "/start") {
        addMessage({ role: "assistant", content: GREETING });
      } else {
        addMessage({ role: "assistant", content: data.help || HELP_TEXT_WEBCHAT_FALLBACK });
      }
      renderChips(data.chips);
    } finally {
      busy = false;
      focusInput();
    }
  }

  async function sendMessage(content: string): Promise<void> {
    busy = true;

    addMessage({ role: "user", content });
    // Диалог начался — чипсы и старые подсказки больше не нужны.
    removeChips();

    const typing = showTyping();
    try {
      const { text, mode, suggestions } = await askChat(sessionId, content);
      typing.remove();
      addMessage({ role: "assistant", content: text, mode });
      // Подсказки dumb-fallback: тот же ряд чипов, клик — обычный вопрос.
      // askChat отдаёт suggestions только непустыми, поэтому проверки длины не нужно.
      if (suggestions) renderChips(suggestions);
    } catch {
      typing.remove();
      addMessage({ role: "assistant", content: ERROR_TEXT });
    } finally {
      busy = false;
      focusInput();
    }
  }

  formEl.addEventListener("submit", (event) => {
    event.preventDefault();
    const content = inputEl.value.trim();
    if (!content || busy) return;
    inputEl.value = "";
    const command = content.toLowerCase();
    if (command === "/help" || command === "/start") {
      void runLocalCommand(content, command);
      return;
    }
    void sendMessage(content);
  });

  showGreeting();

  return () => {
    document.removeEventListener("keydown", onKeydown);
    killChatWindowMotion(windowEl);
    inviteEl.remove();
    windowEl.remove();
  };
}
