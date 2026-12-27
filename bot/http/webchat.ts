import { answer, type Brain } from "../brain/brain.js";
import { HELP_TEXT_WEBCHAT } from "../brain/help.js";
import { uiTopics, knowledge as rootKnowledge, type KnowledgeStore } from "../brain/knowledge.js";
import { hitRateLimit, type Limiter } from "../rate-limit.js";
import type { ChatMessage } from "../store.js";

// Лимит текста вопроса: совпадает с maxlength поля секции справки
// (src/chat/chat-window.ts) — длиннее клиент всё равно не отправит.
// Это кап ТЕКУЩЕГО вопроса, а не реплики истории: ответ ассистента длиннее
// 2000 символов, поэтому у истории свой кап (MAX_HISTORY_CONTENT_LENGTH).
const MAX_QUESTION_LENGTH = 2_000;

// Историю веб-канала аккумулирует клиент (sessionStorage) и присылает её вместе
// с текущим вопросом; сервер ничего не сохраняет. Капы зеркалят store.ts:
// последние 20 сообщений, каждая реплика до 4000 символов.
const MAX_HISTORY_MESSAGES = 20;
const MAX_HISTORY_CONTENT_LENGTH = 4_000;

/** Валидировать историю из тела запроса: только role/content, без лишних полей. */
function parseHistory(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is ChatMessage =>
        typeof item === "object" &&
        item !== null &&
        ((item as ChatMessage).role === "user" || (item as ChatMessage).role === "assistant") &&
        typeof (item as ChatMessage).content === "string" &&
        (item as ChatMessage).content.length <= MAX_HISTORY_CONTENT_LENGTH,
    )
    .map(({ role, content }) => ({ role, content }))
    .slice(-MAX_HISTORY_MESSAGES);
}

// Origin-проверка — стена против drive-by из чужих страниц: браузер сам ставит
// Origin на каждый POST и JS не может его подделать (forbidden header name),
// поэтому чужой Origin = запрос со сторонней страницы. curl Origin не ставит
// вовсе — его ловит rate-limit, поэтому отсутствие заголовка пропускаем.
// Разрешённый origin выводится из request.url: совпадает и на прод-домене,
// и на preview-деплоях, и в локальных dev-режимах — vite-прокси должен
// сохранять клиентский Host (в vite.config.ts задано changeOrigin: false:
// шорткат-форма прокси молча форсирует changeOrigin: true и переписывает
// Host на таргет, что ломало все браузерные POST локально), vercel dev
// раздаёт сайт и /api с одного origin.
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

// IP для лимитера: x-real-ip выставляет прокси Vercel и клиент подделать его
// не может; x-forwarded-for может нести клиентскую цепочку — только запасным.
// На Vercel оба всегда есть; «unknown» — бакет для экзотики без заголовков,
// такие клиенты делят одно окно (безопасно, просто теснее).
function clientIp(request: Request): string {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/**
 * Зависимости обработчика вебчата — точки инъекции для тестов; дефолтная
 * сборка handleWebChat берёт дефолтные инстансы store/brain/rate-limit.
 */
export interface WebChatHandlerDeps {
  /** «Мозг»: ответ на вопрос с учётом истории из запроса. */
  brain: Pick<Brain, "answer">;
  /** Лимитер по бакету `web:{ip}`: ok — пропускать, llm — звать ли нейросеть. */
  limit: Limiter;
  /** Источник справки для чипсов GET-ветки; null — недоступна (→ пустой список). */
  knowledge: Pick<KnowledgeStore, "load">;
}

/**
 * Фабрика обработчика /api/faq: тело и приватные помощники (sameOrigin,
 * clientIp) живут в замыкании над deps — тесты подставляют фейки вместо
 * brain/лимитера/справки, не трогая сеть.
 * @param {WebChatHandlerDeps} deps - Инъекции brain/limit/knowledge.
 * @returns Обработчик handleWebChat(request).
 */
export function createWebChatHandler(deps: WebChatHandlerDeps) {
  const { brain, limit, knowledge } = deps;

  /**
   * Обработчик /api/faq — бэкенд справки сайта. GET отдаёт статус, чипсы-подсказки
   * (uiTopics: помеченные chip: true записи, максимум 3; недоступная справка —
   * пустой список: чипсы декорация, окно переживает их отсутствие) и текст
   * помощи — статическую константу из brain/help.ts, не зависящую от справки:
   * она отдаётся всегда, кнопка «?» обязана работать и в offline-режиме.
   * POST {text, history} — ответ «мозга»; история приходит от клиента
   * (sessionStorage), сервер её не хранит и не пишет в Redis.
   *
   * Стены против злоупотреблений, до парсинга тела: same-origin (чужая страница
   * не может гонять запросы из браузеров посетителей) → rate-limit по IP
   * (см. bot/rate-limit.ts; на Apps Script, где ни Origin, ни IP не видны, —
   * общий счётчик с деградацией: нейросеть отключается, а не отказ). Дальше
   * валидация: text — непустой до 2000 символов, history — до 20 сообщений
   * {role, content} до 4000 символов; нарушение, битый JSON или чужой метод —
   * JSON с ok:false (400/405).
   *
   * @param {Request} request - Входящий запрос функции.
   * @returns {Promise<Response>} GET → {ok, service, chips, help};
   *   POST → {ok, text, mode, suggestions?} — подсказки (только {title}, id
   *   клиенту не нужен) прилагает brain только к dumb-fallback: у llm-ответа,
   *   уверенного dumb-ответа и UNAVAILABLE_ANSWER поля в JSON нет.
   */
  async function handleWebChat(request: Request): Promise<Response> {
    if (request.method === "GET") {
      // Чипсы — те же uiTopics, что кнопки /start: один состав на оба канала.
      // Форма {title}: клик по чипу отправляет title как готовый вопрос текстом —
      // заголовки справки сформулированы как темы-вопросы, отдельное поле q
      // ничего бы не добавило, кроме сущности. Чипсы — декорация: недоступная
      // справка или пометки chip дают пустой список, а не 500 (причина — в логе
      // хранилища справки).
      const chips = uiTopics(knowledge).map((item) => ({ title: item.title }));
      return Response.json({ ok: true, service: "webchat", chips, help: HELP_TEXT_WEBCHAT });
    }
    if (request.method !== "POST") {
      return Response.json({ ok: false, error: "Method Not Allowed" }, { status: 405 });
    }

    // Стены идут до парсинга тела: чужой Origin и шторм отсекаются без траты CPU
    // на JSON.parse (тело могло быть на 4.5 МБ мусора) и без Redis/LLM.
    if (!sameOrigin(request)) {
      return Response.json({ ok: false, error: "Запрос с чужого источника" }, { status: 403 });
    }
    // Лимитер решает две вещи: пропускать ли вопрос и звать ли нейросеть
    // (часовой порог общего счётчика — деградация, а не отказ).
    const { ok, llm } = await limit(`web:${clientIp(request)}`);
    if (!ok) {
      return Response.json(
        { ok: false, error: "Слишком много запросов — попробуй позже" },
        { status: 429 },
      );
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
    }

    const { text, history: rawHistory } = (payload ?? {}) as {
      text?: unknown;
      history?: unknown;
    };

    const question = typeof text === "string" ? text.trim() : "";
    if (!question || question.length > MAX_QUESTION_LENGTH) {
      return Response.json(
        { ok: false, error: `Нужен непустой text до ${MAX_QUESTION_LENGTH} символов` },
        { status: 400 },
      );
    }

    // История приходит с клиента: валидируем и отдаём в brain, ничего не
    // сохраняя на сервере (ни в Redis, ни в логи).
    const history = parseHistory(rawHistory);
    const { text: reply, mode, suggestions } = await brain.answer(question, history, { llm });

    // Подсказки — UI-слой поверх текста: клиенту хватает {title} (id нужен
    // только Telegram для callback_data), в историю диалога они не идут. Поле
    // отсутствует целиком, когда brain их не вернул — старые клиенты,
    // игнорирующие незнакомые поля, не ломаются.
    const body: {
      ok: true;
      text: string;
      mode: "llm" | "dumb";
      suggestions?: Array<{ title: string }>;
    } = { ok: true, text: reply, mode };
    if (suggestions && suggestions.length > 0) {
      body.suggestions = suggestions.map(({ title }) => ({ title }));
    }

    return Response.json(body);
  }

  return handleWebChat;
}

// Дефолтная сборка из поимённых экспортов модулей: api/bot.ts импортирует
// handler напрямую, тесты приходят со своими фейками через createWebChatHandler.
// /*#__PURE__*/ — для сборки Apps Script (gas/build.config.ts): там константа
// не нужна, а вызов уровня модуля без пометки из пучка не выкинуть.
export const handleWebChat = /*#__PURE__*/ createWebChatHandler({
  brain: { answer },
  limit: hitRateLimit,
  knowledge: rootKnowledge,
});
