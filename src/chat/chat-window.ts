// Секция справки — причал плашки-приглашения (home/about/works, десктоп).
//
// Два fixed-узла в <body> с общим правым краем (токен --faq-dock-right):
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
// Пока окно открыто, плашка скрыта (data-faq-open): тон плашки
// инвертируется по секциям, и стык двух узлов пришлось бы рисовать.
//
// Диалог живёт движением — chat-log-motion.ts: реплика и чипсы въезжают
// из-под кромки, строки ответа поднимаются из-под масок, лента плавно
// догоняет конец, ожидание ответа отмечено линией под шапкой, у ленты есть
// рельс позиции. Здесь логика без GSAP: движение — вызовы функций того
// модуля (unit-тесты его подменяют).
//
// Логика диалога: история аккумулируется на клиенте в sessionStorage
// (faq-history.ts) и при каждом вопросе уходит вместе с текстом в POST /api/faq;
// сервер ничего не хранит. Бутстрап (чипсы + текст помощи) запрашивается
// GET /api/faq лениво — только после первого клика по приглашению;
// /help и /start — локально, без POST; ошибка сети — системным сообщением.
//
// Экранная клавиатура (планшет) — chat-keyboard.ts: окно поднято над ней и,
// если над ней не помещается, урезано по высоте; переменные снимаются по
// концу сворачивания. На таче поле не фокусируется само: клавиатуру
// поднимает только тап по полю.
import { askChat, fetchChatBootstrap, type ChatBootstrap, type ChatChip } from "./chat-api";
import { clearFaqHistory, loadFaqHistory, saveFaqHistory, type FaqMessage } from "./faq-history";
// Единый источник текста помощи на оба канала: bot/brain/help.ts — модуль без
// импортов и node-зависимостей, поэтому в бандл клиента уходит только строковая
// константа, а не серверный код (дублировать текст помощи в src/ не нужно).
import { HELP_TEXT_WEBCHAT_FALLBACK } from "../../bot/brain/help.js";
import { prefersReducedMotion, scaleUnit } from "../anim/motion";
import { setScrollLocked } from "../anim/scroll-lock";
import { collapseChatInviteGlyph } from "./chat-invite";
import {
  CHAT_INVITE_ICON_CHAT,
  CHAT_INVITE_ICON_HEAD,
  CHAT_INVITE_ICON_VIEWBOX,
} from "./chat-invite-icon";
import {
  clearChatLog,
  enterChips,
  enterUserMessage,
  initChatRail,
  killChatLogMotion,
  pulseSendIcon,
  revealAnswer,
  scrollToLogEnd,
  spinActionIcon,
  startChatProgress,
  syncChatRail,
} from "./chat-log-motion";
import type { LogMetrics } from "./chat-log-motion";
import { chatWindowIcon } from "./chat-window-icons";
import {
  CHAT_WINDOW_H_UNITS,
  CHAT_WINDOW_MIN_UNITS,
  KEYBOARD_TOP_GAP_UNITS,
  clearChatKeyboard,
  hasFinePointer,
  initChatKeyboard,
  setChatKeyboard,
  type ChatKeyboardGeometry,
  type ChatKeyboardState,
} from "./chat-keyboard";
import { Observer } from "gsap/Observer";
import {
  dragChatWindow,
  finishChatWindowMotion,
  foldChatWindow,
  killChatWindowMotion,
  lowerChatWindow,
  raiseChatWindow,
  restoreChatWindow,
  unfoldChatWindow,
  type ChatAnchor,
} from "./chat-window-motion";

const GREETING =
  "Привет! Я справка этого сайта — отвечу на вопросы о владельце. Спроси что-нибудь 🙂";
const ERROR_TEXT = "Не получилось связаться с сервером. Попробуй ещё раз чуть позже.";

/** id окна: на него смотрит aria-controls кнопки плашки. */
const WINDOW_ID = "faq-window";

/** Окно меняет геометрию и движение на границе 767/768. */
const MOBILE_CHAT_QUERY = "(max-width: 767px)";
const CHAT_LOCK_OWNER = "faq";
const isMobileChat = (): boolean => window.matchMedia(MOBILE_CHAT_QUERY).matches;

/** Индикатор «печатает» показывается не меньше этого: на мгновенном ответе
    офлайн-справки он иначе мелькал бы на кадр. */
const MIN_TYPING_MS = 350;

/** До конца диалога не дальше этого (юниты макета) — лента считается у конца,
    и пришедший ответ ведёт её за собой. Дальше читают историю — не трогаем. */
const FOLLOW_SLACK_UNITS = 4.8;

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

/** Лента у конца диалога: до конца не больше slack. Пришедший ответ ведёт
    ленту за собой, только пока она там. */
export function isLogAtEnd(metrics: LogMetrics, slack: number): boolean {
  return metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight <= slack;
}

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** CSS custom property не резолвится getComputedStyle (там calc/100dvh
    строкой), поэтому меряем пробником с height: var(...). Пробник живёт
    внутри окна: у hidden-окна rect нулевой, поэтому geometry зовут только
    при открытом окне (isActive). */
function measureCssPx(host: HTMLElement, property: string): number {
  const probe = document.createElement("span");
  probe.style.cssText =
    `position:absolute;left:0;top:0;width:0;height:var(${property});` +
    "visibility:hidden;pointer-events:none";
  host.append(probe);
  const value = probe.getBoundingClientRect().height;
  probe.remove();
  return value;
}

/**
 * Точка входа секции справки (общий boot, по `page-ready`):
 * в HTML уже лежит `<div class="faq-invite" data-faq-invite>Нейросправка</div>`.
 * Здесь этот же узел обогащается до прежней плашки (5 слоёв темы, глиф,
 * доступная роль) — новый узел не создаётся, якорь причала остаётся тем же.
 * Окно, поле ввода и запросы к /api/faq не существуют до первого клика.
 * Возвращает teardown (pagehide).
 */
export function initFaqInvite(): () => void {
  const inviteEl = document.querySelector<HTMLElement>("[data-faq-invite]");
  if (!inviteEl) return () => {};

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
  inviteEl.innerHTML = `
    <div
      class="faq-invite-button"
      data-faq-invite-button
      role="button"
      tabindex="0"
      aria-label="Нейросправка"
      aria-expanded="false"
      aria-controls="${WINDOW_ID}"
    >${inviteLayer(false)}${inviteLayer(true).repeat(4)}</div>
  `;

  const inviteButtonEl = inviteEl.querySelector<HTMLElement>(".faq-invite-button")!;
  let section: ReturnType<typeof mountFaqSection> | null = null;
  const activate = (): void => {
    // Первый кадр ставится синхронно в обработчике клика: окно создаётся
    // здесь же, до await (инвариант I4 из chat-motion.md).
    section ??= mountFaqSection(inviteEl, inviteButtonEl);
    section.open();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    activate();
  };
  inviteButtonEl.addEventListener("click", activate);
  inviteButtonEl.addEventListener("keydown", onKeyDown);

  return () => {
    inviteButtonEl.removeEventListener("click", activate);
    inviteButtonEl.removeEventListener("keydown", onKeyDown);
    section?.destroy();
  };
}

/** Секция окна справки: подложка mobile-шторки и окно диалога. Монтируется
 *  однократно по первому клику на приглашение; возвращает open/destroy. */
function mountFaqSection(inviteEl: HTMLElement, inviteButtonEl: HTMLElement) {
  // Окно: открытое состояние. Глиф шапки — «окно чата» в акценте, то есть
  // hover-состояние плашки в момент клика. Кнопки шапки — квадратные ячейки
  // со штриховыми иконками; имена — aria-label.
  // data-lenis-prevent на корне: колесо над окном не листает историю.
  // Селекторы из JS — только data-*; классы — стили.
  const windowEl = document.createElement("section");
  windowEl.className = "faq-window";
  windowEl.id = WINDOW_ID;
  windowEl.setAttribute("data-faq-window", "");
  windowEl.setAttribute("data-lenis-prevent", "");
  windowEl.setAttribute("aria-label", "Нейросправка");
  windowEl.hidden = true;
  windowEl.innerHTML = `
    <div class="faq-window-head" data-faq-window-head>
      <svg
        class="faq-window-glyph"
        data-faq-window-glyph
        viewBox="${CHAT_INVITE_ICON_VIEWBOX}"
        fill="none"
        aria-hidden="true"
      >
        <path d="${CHAT_INVITE_ICON_CHAT}" fill="currentColor" />
      </svg>
      <span class="faq-window-title">Нейросправка</span>
      <!-- ячейки действий: chat-window-motion.ts растит их ширину от нуля
           с четверти разворачивания — на первом кадре подпись шапки получает
           всю ширину плашки -->
      <span class="faq-window-actions">
        <button class="faq-window-action" type="button" data-faq-window-help aria-label="Помощь" title="Помощь">${chatWindowIcon("help")}</button>
        <button class="faq-window-action" type="button" data-faq-window-new aria-label="Новый диалог" title="Новый диалог">${chatWindowIcon("new")}</button>
        <button class="faq-window-action" type="button" data-faq-window-close aria-label="Закрыть">${chatWindowIcon("close")}</button>
      </span>
      <!-- ожидание ответа: волосная линия растёт по нижней кромке шапки
           (chat-log-motion.ts) -->
      <span class="faq-window-progress" data-faq-window-progress aria-hidden="true"></span>
    </div>
    <!-- поле под шапкой — видимая часть тела: растёт вместе с окном и обрезает
         тело, чтобы оно не заходило под шапку -->
    <div class="faq-window-main">
      <!-- тело — лента и форма — всегда полного размера, прижато к правому
           нижнему углу поля (chat-window.css): разворачивание меняет только
           коробку окна, раскладку ленты твин не пересчитывает. Само тело
           подъезжает снизу и уходит вниз (chat-window-motion.ts) -->
      <div class="faq-window-body" data-faq-window-body>
        <div class="faq-window-log-frame">
          <div class="faq-window-log" data-faq-window-log role="log" aria-live="polite"></div>
          <!-- рельс позиции: бегунок скролла ленты поверх её правой кромки
               (chat-log-motion.ts) -->
          <span class="faq-window-rail" data-faq-window-rail aria-hidden="true"><span class="faq-window-rail-thumb" data-faq-window-rail-thumb></span></span>
        </div>
        <div class="faq-window-composer" data-faq-window-composer>
          <input
            class="faq-window-input"
            data-faq-window-input
            type="text"
            aria-label="Вопрос"
            placeholder="Спросите что-нибудь…"
            autocomplete="off"
            enterkeyhint="send"
            maxlength="2000"
          />
          <button class="faq-window-send" type="button" data-faq-window-send aria-label="Отправить">${chatWindowIcon("send")}</button>
        </div>
      </div>
    </div>
  `;

  // Подложка mobile-шторки: цвет чата под окном на время клавиатуры, чтобы
  // в щели между окном и ней не просвечивал сайт. Декор, без фокуса и кликов.
  const backingEl = document.createElement("div");
  backingEl.className = "faq-window-backing";
  backingEl.setAttribute("data-faq-window-backing", "");
  backingEl.setAttribute("aria-hidden", "true");

  // окно позже плашки: при равном z-index оно рисуется поверх
  document.body.append(backingEl, windowEl);

  // слои темы плашки — их тон окно берёт на первый кадр
  const inviteLayers = [...inviteEl.querySelectorAll<HTMLElement>(".faq-invite-layer")];
  const logEl = windowEl.querySelector<HTMLElement>("[data-faq-window-log]")!;
  const inputEl = windowEl.querySelector<HTMLInputElement>("[data-faq-window-input]")!;
  const sendEl = windowEl.querySelector<HTMLButtonElement>("[data-faq-window-send]")!;
  const helpEl = windowEl.querySelector<HTMLButtonElement>("[data-faq-window-help]")!;
  const newEl = windowEl.querySelector<HTMLButtonElement>("[data-faq-window-new]")!;
  const closeEl = windowEl.querySelector<HTMLButtonElement>("[data-faq-window-close]")!;
  const progressEl = windowEl.querySelector<HTMLElement>("[data-faq-window-progress]")!;
  const sendIcon = sendEl.querySelector("svg")!;
  const newIcon = newEl.querySelector("svg")!;

  // Рельс позиции живёт, пока жива лента: слушает её скролл и resize
  const teardownRail = initChatRail(logEl);

  // История живёт в sessionStorage (аналог splash-seen), сервер её не хранит:
  // при каждом вопросе клиент шлёт текущий текст вместе с предыдущими репликами.
  let transcript: FaqMessage[] = loadFaqHistory();
  let busy = false;
  let opened = false;
  // Текущий ряд чипов (стартовые чипсы или подсказки dumb-fallback — один
  // элемент .faq-window-chips в ленте); null — на экране его нет.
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

  /** Запрос в полёте. Кроме логики — состояние окна data-faq-busy: отправка
      и ячейки шапки приглушены (chat-window.css), клики по ним уже молчат. */
  function setBusy(value: boolean): void {
    busy = value;
    windowEl.toggleAttribute("data-faq-busy", value);
  }

  const metricsOf = (): LogMetrics => ({
    scrollTop: logEl.scrollTop,
    clientHeight: logEl.clientHeight,
    scrollHeight: logEl.scrollHeight,
  });

  /** Лента к концу диалога мгновенно — первый кадр открытия и монтаж:
      движения здесь не нужно (и его не должно быть, см. open). */
  function snapLogToEnd(): void {
    logEl.scrollTop = logEl.scrollHeight;
    syncChatRail(logEl);
  }

  /** Лента следует за диалогом: рельс перерисовывается, конец догоняется
      плавно. follow=false — ленту прокрутили вверх, её не трогаем. */
  function followLog(follow = true): void {
    syncChatRail(logEl);
    if (follow) scrollToLogEnd(logEl);
  }

  /** Снимок плашки для движения: прямоугольник и тон верхнего слоя. Берётся
      заново на каждое действие — скролл сдвигает плашку въездом. */
  function snapAnchor(): ChatAnchor {
    const reveals = inviteLayers.map((layer) =>
      layerReveal(getComputedStyle(layer).clipPath, layer.offsetWidth),
    );
    const layer = inviteLayers[topLayerIndex(reveals)] ?? inviteEl;
    const style = getComputedStyle(layer);
    const icon = layer.querySelector<SVGElement>(".faq-invite-icon");
    return {
      rect: inviteEl.getBoundingClientRect(),
      background: style.backgroundColor,
      color: style.color,
      glyph: icon ? getComputedStyle(icon).color : style.color,
    };
  }

  /** Подложка под окном (mobile): включается в тот же кадр, что и геометрия
      клавиатуры, — щель между окном и клавиатурой цвета чата, а не сайта.
      Во время въезда шторки её нет: сайт закрывается поднимающимся окном. */
  function setKeyboardBackdrop(active: boolean): void {
    backingEl.toggleAttribute("data-faq-keyboard", active && isMobileChat());
  }

  /** Окно над экранной клавиатурой (chat-keyboard.ts): подъём и, если над
      ней не помещается, урезанная высота. Лента, стоявшая у конца, остаётся
      у конца: до смены высоты до конца — одна высота, после неё — другая
      (тот же порядок, что у ответа, sendMessage). */
  function applyKeyboard(state: ChatKeyboardState): void {
    const atEnd = isLogAtEnd(metricsOf(), FOLLOW_SLACK_UNITS * scaleUnit());
    setChatKeyboard(windowEl, state);
    setKeyboardBackdrop(state.lift > 0 || state.height !== null);
    // урезанная высота не спорит с разворачиванием: твин, если идёт,
    // растит коробку до полной высоты — заканчиваем его сразу
    if (state.height !== null) finishChatWindowMotion(windowEl);
    if (state.height !== null && atEnd) snapLogToEnd();
  }

  /** На mobile естественная высота и зазор приходят из CSS, а не из юнитов
      десктопа: шторка живёт от 100dvh. Кэш по размеру окна: три пробы на
      каждое событие visualViewport не нужны. */
  let cachedKey = "";
  let cachedGeometry: ChatKeyboardGeometry | null = null;
  /** 100svh до фокуса: опора на показанную панель браузера. После фокуса
      Chrome может вернуть из svh то же число, что и из dvh, — запоминаем
      первое значение, пока окно открыто без клавиатуры. */
  let smallHeight: number | null = null;
  const mobileGeometry = (): ChatKeyboardGeometry => {
    const natural = measureCssPx(windowEl, "--faq-window-h-natural");
    const key = `${window.innerWidth}x${window.innerHeight}x${natural}`;
    if (cachedGeometry && key === cachedKey) return cachedGeometry;
    cachedKey = key;
    if (smallHeight === null) smallHeight = measureCssPx(windowEl, "--faq-window-h-small");
    cachedGeometry = {
      natural,
      smallHeight,
      gap: measureCssPx(windowEl, "--faq-keyboard-gap"),
      min: measureCssPx(windowEl, "--faq-window-min-h"),
    };
    return cachedGeometry;
  };

  /** Десктоп — те же константы, что у клавиатурного зеркала; литералы
      52 / 2.4 / 17.6 здесь разъедутся с chat-keyboard.ts при первой правке. */
  const desktopGeometry = (): ChatKeyboardGeometry => {
    const unit = scaleUnit();
    return {
      natural: CHAT_WINDOW_H_UNITS * unit,
      gap: KEYBOARD_TOP_GAP_UNITS * unit,
      min: CHAT_WINDOW_MIN_UNITS * unit,
    };
  };

  // События клавиатуры молчат, пока окно закрыто или сворачивается:
  // сворачивание спускает окно к плашке само (chat-window-motion.ts).
  // Опция не пересоздаётся на смене брейкпоинта — режим читается в вызове.
  const teardownKeyboard = initChatKeyboard(inputEl, {
    isActive: () => opened,
    onApply: applyKeyboard,
    geometry: () => (isMobileChat() ? mobileGeometry() : desktopGeometry()),
  });

  let inerted: HTMLElement[] = [];

  /** Пока шторка открыта, страница под ней не фокусируется и не скроллится.
      Список сохраняем: снимаем только то, что поставили сами, — заставка и
      меню тоже ставят inert, и чужой снять нельзя. */
  function setModal(active: boolean): void {
    if (active) {
      inerted = [...document.body.children].filter(
        (el): el is HTMLElement =>
          el instanceof HTMLElement &&
          el !== inviteEl &&
          el !== windowEl &&
          !el.hasAttribute("inert"),
      );
      for (const el of inerted) el.setAttribute("inert", "");
      // модальность для скринридера: фон inert, но сам узел — section
      windowEl.setAttribute("role", "dialog");
      windowEl.setAttribute("aria-modal", "true");
      setScrollLocked(true, CHAT_LOCK_OWNER);
      return;
    }
    for (const el of inerted) el.removeAttribute("inert");
    inerted = [];
    windowEl.removeAttribute("role");
    windowEl.removeAttribute("aria-modal");
    setScrollLocked(false, CHAT_LOCK_OWNER);
  }

  /** Android «Назад» закрывает полноэкранную шторку, а не уводит со страницы.
      Свой popstate гасим флагом: закрытие крестиком само делает back(), и
      второй раз закрывать окно не нужно. */
  let suppressPopClose = false;
  const dropChatHistory = (): void => {
    if (!history.state?.chatSheet) return;
    suppressPopClose = true;
    history.back();
  };
  const onPopState = (): void => {
    if (suppressPopClose) {
      suppressPopClose = false;
      return;
    }
    if (opened) close();
  };
  window.addEventListener("popstate", onPopState);

  function focusInput(): void {
    // preventScroll: браузер не подскроллит страницу к окну и не дёрнет пин.
    // На таче поле не фокусируется само: фокус поднимает экранную
    // клавиатуру, а её поднимает только явный тап по полю. Плашка открывает
    // окно без клавиатуры — приветствие и чипсы читаются, вопрос выбирается
    // тапом по чипсу.
    if (opened && hasFinePointer()) inputEl.focus({ preventScroll: true });
  }

  function open(): void {
    if (opened) return;
    opened = true;
    inviteButtonEl.setAttribute("aria-expanded", "true");
    // hover-морф плашки слушает только pointer/focus: скрытому элементу
    // браузер может не прислать pointerleave — глиф возвращаем в «голову» сами
    collapseChatInviteGlyph();
    inviteEl.setAttribute("data-faq-open", "");
    windowEl.removeAttribute("inert");
    windowEl.hidden = false;
    if (isMobileChat()) {
      // модальность — до движения и фокуса: фон не должен получить ни
      // прокрутку, ни фокус в первом кадре
      setModal(true);
      // история для кнопки «Назад»: первая запись — закрытие шторки
      history.pushState({ chatSheet: true }, "");
      // первый кадр шторки — за нижней кромкой, синхронно с тапом
      raiseChatWindow(windowEl);
      // на таче поле фокусировать нельзя: клавиатуру поднимет только тап.
      // Фокус внутрь окна — на «Закрыть», чтобы Tab не ушёл в inert-фон.
      closeEl.focus({ preventScroll: true });
    } else {
      // якорь нужен только причалу: на mobile чтение пяти clip-path и
      // getComputedStyle было бы лишним
      unfoldChatWindow(windowEl, snapAnchor());
      focusInput();
    }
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
    snapLogToEnd();
  }

  function close(instant = false): void {
    if (!opened) return;
    // снять запись истории до изменения состояния: popstate от этого back()
    // гасится, а приход «Назад» от пользователя обработает onPopState
    dropChatHistory();
    opened = false;
    inviteButtonEl.setAttribute("aria-expanded", "false");
    // на время сворачивания окно не получает фокус и клики
    windowEl.setAttribute("inert", "");

    const finish = (): void => {
      // подъём, урезанная высота и подложка больше не нужны: скрытое окно
      // обязано лежать на плашке (десктоп) / в полный рост снизу (mobile)
      clearChatKeyboard(windowEl);
      setKeyboardBackdrop(false);
      windowEl.hidden = true;
      windowEl.removeAttribute("inert");
      inviteEl.removeAttribute("data-faq-open");
      setModal(false);
      // фокус — на плашку, только если она в кадре и не на Hero
      if (
        inviteEl.hasAttribute("data-ready") &&
        isInFrame(inviteEl.getBoundingClientRect(), document.documentElement.clientWidth)
      ) {
        inviteButtonEl.focus({ preventScroll: true });
      }
    };

    if (instant) {
      // finish, а не kill: kill оставляет inline x/y/width/height от
      // недокрученного твина — повторное открытие начнёт с них
      finishChatWindowMotion(windowEl);
      finish();
      return;
    }
    if (isMobileChat()) {
      lowerChatWindow(windowEl, finish);
      return;
    }
    foldChatWindow(windowEl, snapAnchor(), finish);
  }

  inviteButtonEl.addEventListener("click", open);
  // event не должен попасть в close(instant): клик иначе закрыл бы мгновенно
  closeEl.addEventListener("click", () => close());
  // Кнопки окна не уводят фокус из поля: иначе тап по чипсу, «Отправить»
  // или «?» закрывает клавиатуру (Safari не отдаёт кнопке фокус, но поле
  // его теряет), и окно падает вниз между двумя сообщениями. preventDefault
  // на нажатии отменяет перевод фокуса, click остаётся. Поле не трогаем —
  // его тап и должен фокусировать; ленту тоже: из сообщений выделяют текст.
  const keepInputFocus = (event: Event): void => {
    if (event.target instanceof Element && event.target.closest("button")) {
      event.preventDefault();
    }
  };
  windowEl.addEventListener("pointerdown", keepInputFocus);
  windowEl.addEventListener("mousedown", keepInputFocus);
  // Общий teardown страницы (pagehide) снимает document-level слушатели.
  const onKeydown = (event: KeyboardEvent): void => {
    // меню закрывается своим Escape — одно нажатие не закрывает оба
    if (event.key === "Escape" && !document.querySelector("dialog[data-menu][open]")) close();
  };
  document.addEventListener("keydown", onKeydown);

  // Смешивать причал и шторку нельзя: на границе 767/768 закрываем окно,
  // снимая inline-следы твина и переменные клавиатуры.
  const mobileMq = window.matchMedia(MOBILE_CHAT_QUERY);
  const onBreakpoint = (): void => close(true);
  mobileMq.addEventListener("change", onBreakpoint);

  // Свайп вниз по шапке — жестовое закрытие шторки. Observer уже
  // зарегистрирован в common.ts; кнопки шапки в жест не попадают, тапы
  // остаются кликами (allowClicks). Только mobile и не reduced-motion.
  let swipeOffset = 0;
  // Observer вешает onDrag/onRelease на document, а не на target: без флага
  // любой touchend (в том числе скролл ленты) вызывал onRelease и зря звал
  // restoreChatWindow. При открытой клавиатуре его settle сбивал CSS translate —
  // окно дёргалось и на мгновение открывало фон (I32).
  let headPressed = false;
  const swipeHead = windowEl.querySelector<HTMLElement>("[data-faq-window-head]")!;
  const sheetSwipe = Observer.create({
    target: swipeHead,
    type: "touch",
    dragMinimum: 8,
    preventDefault: true,
    allowClicks: true,
    ignore: "button",
    onPress: () => {
      headPressed = opened && isMobileChat() && !prefersReducedMotion();
      if (!headPressed) return;
      swipeOffset = 0;
      // поднятый твин не должен спорить с пальцем
      finishChatWindowMotion(windowEl);
    },
    onDrag: (self) => {
      if (!headPressed || !opened || !isMobileChat()) return;
      swipeOffset = Math.min(Math.max(swipeOffset + self.deltaY, 0), windowEl.offsetHeight);
      dragChatWindow(windowEl, swipeOffset);
    },
    onRelease: (self) => {
      if (!headPressed) return;
      headPressed = false;
      if (!opened || !isMobileChat() || swipeOffset <= 0) return;
      const far = swipeOffset > windowEl.offsetHeight * 0.3;
      const fast = self.velocityY > 600; // GSAP отдаёт скорость в px/с
      if (far || fast) close();
      else restoreChatWindow(windowEl);
      swipeOffset = 0;
    },
  });

  /** Реплика в ленту. into — блок индикатора «печатает»: ответ занимает его
      место, точки сменяются строками на той же поверхности. follow — вести ли
      ленту: isLogAtEnd читается до вставки, после неё до конца уже высота
      новой реплики. */
  function addMessage(message: BubbleMessage, into?: HTMLElement, follow = true): void {
    const bubble = into ?? document.createElement("div");
    bubble.className = `faq-window-msg faq-window-msg--${message.role}`;

    const text = document.createElement("p");
    text.className = "faq-window-text";
    text.textContent = message.content;
    bubble.replaceChildren(text);

    if (message.role === "assistant" && message.mode === "dumb") {
      const badge = document.createElement("span");
      badge.className = "faq-window-badge";
      badge.textContent = "офлайн-справка";
      bubble.append(badge);
    }

    if (!into) logEl.append(bubble);

    // вопрос приходит справа, ответ — строками слева
    if (message.role === "user") enterUserMessage(bubble);
    else revealAnswer(text);
    followLog(follow);
  }

  function showTyping(): HTMLElement {
    const bubble = document.createElement("div");
    bubble.className = "faq-window-msg faq-window-msg--assistant faq-window-msg--typing";
    for (let i = 0; i < 3; i++) bubble.append(document.createElement("span"));
    logEl.append(bubble);
    followLog();
    return bubble;
  }

  // Чипсы-подсказки и подсказки dumb-fallback — один ряд в ленте: любая
  // новая реплика (вопрос, команда, помощь) убирает предыдущий ряд.
  function removeChips(): void {
    chipsEl?.remove();
    chipsEl = null;
    syncChatRail(logEl);
  }

  // Ряд чипов из готового списка (бутстрап или подсказки dumb-fallback):
  // синхронный — сетевого запроса внутри нет, данные уже на клиенте.
  function renderChips(chips: ChatChip[], follow = true): void {
    removeChips();
    if (chips.length === 0) return;
    chipsEl = document.createElement("div");
    chipsEl.className = "faq-window-chips";
    for (const chip of chips) {
      chipsEl.append(renderChip(chip));
    }
    logEl.append(chipsEl);
    enterChips(chipsEl);
    followLog(follow);
  }

  // Клик по чипу = отправить его текст как обычный вопрос.
  function renderChip(chip: ChatChip): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "faq-window-chip";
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
    setBusy(true);
    try {
      const data = await ensureBootstrap();
      removeChips();
      addMessage({ role: "assistant", content: data.help || HELP_TEXT_WEBCHAT_FALLBACK });
      renderChips(data.chips);
    } finally {
      setBusy(false);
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
    setBusy(true);
    spinActionIcon(newIcon);
    transcript = [];
    clearFaqHistory();
    focusInput();
    // Шторка: прежний диалог уходит вниз, на его месте — приветствие и чипсы.
    clearChatLog(logEl, () => {
      logEl.replaceChildren();
      chipsEl = null;
      // Чипсы нового диалога рисуются ниже; повторному открытию они не нужны.
      chipsShown = true;
      showGreeting();
      setBusy(false);
      // Чипсы — из уже загруженного бутстрапа: новый сетевой запрос не нужен.
      void ensureBootstrap().then((data) => {
        if (!busy && !chipsEl) renderChips(data.chips);
      });
    });
  });

  // Локальные команды вебчата — только точное совпадение после trim() и
  // toLowerCase(): «/help extra» уходит в POST обычным вопросом. Команда видна
  // как реплика пользователя, ответ ассистента локальный: в POST и серверную
  // историю она не ходит.
  async function runLocalCommand(content: string, command: "/help" | "/start"): Promise<void> {
    setBusy(true);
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
      setBusy(false);
      focusInput();
    }
  }

  async function sendMessage(content: string): Promise<void> {
    setBusy(true);
    // Ожидание видно: линия под шапкой растёт, пока ответ в полёте.
    const done = startChatProgress(progressEl);

    // Диалог начался — чипсы и старые подсказки больше не нужны.
    removeChips();
    addMessage({ role: "user", content });
    const typing = showTyping();

    // Индикатор показывается не меньше минимума: ответ ждёт его вместе с
    // сетью. askChat отклоняется — отклоняется и пара.
    const reply = Promise.all([askChat(content, transcript), delay(MIN_TYPING_MS)]);
    try {
      const [answer] = await reply;
      // Успешный обмен попадает в историю клиента — следующий вопрос пошлёт
      // её вместе с новым текстом; при ошибке лента не пополняется.
      transcript = [
        ...transcript,
        { role: "user", content },
        { role: "assistant", content: answer.text },
      ];
      saveFaqHistory(transcript);
      // лента у конца? — до подмены: после неё до конца уже высота ответа
      const follow = isLogAtEnd(metricsOf(), FOLLOW_SLACK_UNITS * scaleUnit());
      addMessage({ role: "assistant", content: answer.text, mode: answer.mode }, typing, follow);
      // Подсказки dumb-fallback: тот же ряд чипов, клик — обычный вопрос.
      // askChat отдаёт suggestions только непустыми, поэтому проверки длины не нужно.
      if (answer.suggestions) renderChips(answer.suggestions, follow);
    } catch {
      addMessage(
        { role: "assistant", content: ERROR_TEXT },
        typing,
        isLogAtEnd(metricsOf(), FOLLOW_SLACK_UNITS * scaleUnit()),
      );
    } finally {
      done();
      setBusy(false);
      focusInput();
    }
  }

  // Без <form>: обычный div-композер, отправка по кнопке type=button или Enter.
  const trySend = (): void => {
    const content = inputEl.value.trim();
    if (!content || busy) return;
    inputEl.value = "";
    pulseSendIcon(sendIcon);
    const command = content.toLowerCase();
    if (command === "/help" || command === "/start") {
      void runLocalCommand(content, command);
      return;
    }
    void sendMessage(content);
  };
  sendEl.addEventListener("click", trySend);
  inputEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      trySend();
    }
  });

  // Восстановление истории из sessionStorage до первого кадра: окно ещё hidden,
  // поэтому motion-модули не создают твинов (moves() → false).
  if (transcript.length > 0) {
    for (const message of transcript) addMessage(message);
    chipsShown = true;
  } else {
    showGreeting();
  }

  return {
    open,
    destroy: () => {
      document.removeEventListener("keydown", onKeydown);
      window.removeEventListener("popstate", onPopState);
      mobileMq.removeEventListener("change", onBreakpoint);
      sheetSwipe.kill();
      windowEl.removeEventListener("pointerdown", keepInputFocus);
      windowEl.removeEventListener("mousedown", keepInputFocus);
      // setModal(false) снимает и inert, и role/aria-modal, и замок чата —
      // отдельный setScrollLocked(false, "faq") не нужен
      setModal(false);
      teardownKeyboard();
      killChatWindowMotion(windowEl);
      killChatLogMotion(windowEl);
      teardownRail();
      backingEl.remove();
      windowEl.remove();
    },
  };
}
