# 06 — Рефакторинг под скрининг: «Нейросправка» без признаков сбора личных данных

Статус: **реализовано** (2026-12-23). Визуальная приёмка — за владельцем;
сценарии ручной проверки — §8.
Дата: 2026-12-23.
Основание: аудит `*.html`, `works/*.html`, `src/**`, `public/**`, `vite.config.ts`,
`vercel.json`, `api/bot.ts`, `bot/**`, `e2e/**`, `docs/**`, `tasks/03-chat-audit-findings.md`.

## 1. Постановка и цель

Сайт — обычная визитка. Скрининговый автоанализатор видит в нём признаки
сбора персональных данных пользователей. Задача рефакторинга — убрать из
**клиентской** части всё, что выглядит как форма ввода/сбор данных, и свести
сетевую активность страницы к минимуму, не ломая саму «Нейросправку» и
Telegram-канал.

Целевое состояние загрузки страницы:

- ни одного внешнего запроса; все ресурсы — по относительному URL;
- в HTML — только пригласительный элемент с текстом `Нейросправка`, не
  `<button>` (`<div class="faq-invite" data-faq-invite>Нейросправка</div>`);
  по `page-ready` JS **перетирает этот же `<div>` изнутри** до богатой плашки
  (5 слоёв темы, глиф-морф, scroll-driven въезд), не создавая новый узел;
- окно справки, поле ввода и кнопка отправки **не существуют в DOM** до
  первого взаимодействия; секция монтируется JS по клику на приглашение;
- в смонтированной секции нет `<form>`, есть одиночный `<input type="text">`
  (или `<textarea>`) без `name` и без обёртки-формы;
- история сообщений веб-справки аккумулируется **на клиенте** в
  `sessionStorage` (по образцу флага `splash-seen`); при каждом вопросе
  клиент шлёт текущее сообщение вместе с предыдущими, а сервер для веб-канала
  ничего не сохраняет — с точки зрения клиента выглядит, будто на сервере
  история не хранится;
- публичный маршрут справки переименован в `/api/faq` (файл `api/bot.ts`
  остаётся внутренней целью rewrites), слова `bot/chat/бот/чат` сведены к
  минимуму в разметке и публичных артефактах;
- **вся существующая анимация и красота сохраняются** (5 слоёв темы плашки,
  глиф-морф, scroll-driven въезд, причал/шторка, движение ленты);
- убраны ссылки `https://t.me/botCovskiy`, которыми открывается телеграм-бот
  `@botCovskiy`; описательное содержимое секций (в т.ч. кейс портфолио про
  чат и ботов) не переписывается.

Решения владельца зафиксированы 2026-12-23 (см. §6).

Визуальную верификацию (скриншоты, геометрия, движение) выполняет владелец;
агент ограничивается сбором, планом, кодом и невизуальными проверками.

---

## 2. Сводка фактического состояния (что уже есть, а что нет)

### 2.1 Внешние запросы и ресурсы

**Активных обращений на сторонние домены при загрузке страницы нет.**
Все шрифты self-host через `@fontsource/*` (`src/pages/styles.ts`), картинки
и SVG — по относительным путям `/images/...`, `/favicon.svg`.

| Что найдено                                                           | Где                                                                                              | Природа                                                                                                                                      |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `fetch("/api/chat")` GET (чипсы + help)                               | `src/chat/chat-api.ts:112`                                                                       | same-origin, **выполняется при монтировании чата**, т.е. на каждой странице после `page-ready` (`src/pages/common.ts:152-154`), ещё до клика |
| `fetch("/api/chat", { method: "POST", body: {sessionId, text} })`     | `src/chat/chat-api.ts:137`                                                                       | same-origin, только при отправке вопроса                                                                                                     |
| `https://t.me/devCovskiy`                                             | `<a href>` в меню и футере всех HTML                                                             | переход по клику пользователя, не автозапрос                                                                                                 |
| `https://t.me/botCovskiy`                                             | футеры `index.html:1533`, `about.html:522`, `works.html:491`; кейс `works/telegram-bot.html:228` | переход по клику; подлежит удалению из «Связаться»                                                                                           |
| `$schema: https://openapi.vercel.sh/vercel.json`                      | `vercel.json:2`                                                                                  | метаданные конфига, в браузер не попадает                                                                                                    |
| `xmlns="http://www.w3.org/2000/svg"`, `xmlns:inkscape`, `xmlns:xlink` | `index.html:179-180`, SVG в `public/`, `src/assets/`                                             | XML-идентификаторы пространств имён, сетевых запросов не порождают                                                                           |
| `http://127.0.0.1:3000`                                               | `vite.config.ts:79`                                                                              | dev-прокси, в прод-бандл не попадает                                                                                                         |

Вывод: требование «все ресурсы по относительному URL» **уже соблюдено**;
единственный автоматический сетевой вызов на странице — GET `/api/chat`, и
он уйдёт при отложенном монтировании (см. шаг 3).

### 2.2 Разметка чата в HTML

**Важное уточнение к плану пользователя:** в `*.html` и `works/*.html`
**нет** ни окна чата, ни `<form>`, ни `<input>`, ни `<textarea>`, ни
`data-chat-*`. Плашка и окно целиком строятся JS в
`src/chat/chat-window.ts:189-292` (`inviteEl.innerHTML`, `windowEl.innerHTML`)
и вставляются в `<body>` из `src/pages/common.ts:152-154` по `onPageReady()`.

Следовательно:

- пункт «убрать реализацию чата из HTML» формально уже выполнен, **но**
  HTML не содержит и приглашения — его тоже создаёт JS;
- требуется **обратное действие**: добавить в HTML статический пригласительный
  `<div>` с текстом `Нейросправка`, а всё остальное (окно, поле, кнопки,
  бутстрап-запрос) монтировать только по клику;
- `<form>` («убрать form тег») находится не в HTML, а в
  `src/chat/chat-window.ts:267-279`:
  `<form class="chat-window-form" data-chat-window-form>` →
  `<input type="text" data-chat-window-input maxlength="2000" ...>` +
  `<button type="submit" data-chat-window-send>`.
  Обработка отправки — `formEl.addEventListener("submit", ...)` в
  `src/chat/chat-window.ts:825`; стили — `src/chat/chat-window.css`.

### 2.3 Хранилища и состояние

| Хранилище               | Ключ                                                | Где                                                                                             | Сейчас                                                                                               |
| ----------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `sessionStorage`        | `splash-seen`                                       | `index.html:14-29` (inline до первой отрисовки), `src/anim/splash/index.ts:41-42,53-70,167-176` | флаг «заставка уже показывалась в этой сессии»; `?splash=1` / `?splash=0` переопределяют             |
| `localStorage`          | `covskiy-folio:chat-session-id`                     | `src/chat/chat-api.ts:31,63-90`                                                                 | uuid v4 (fallback через `crypto.getRandomValues`), переживает перезагрузку; «новый диалог» меняет id |
| Сервер (Redis, Upstash) | `chat:web:{sessionId}`, TTL 24 ч, окно 10 сообщений | `bot/http/webchat.ts:147-153`, `bot/store.ts`                                                   | полная история вопрос/ответ на сервере; вебчат шлёт `{sessionId, text}`                              |

Транскрипт в окне сейчас живёт **только в памяти** (`src/chat/chat-window.ts:311-313`):
перезагрузка даёт пустую ленту, но сервер помнит контекст по `sessionId`.

**Образец для новой истории сообщений — `sessionStorage` (`splash-seen`), не
`localStorage`:** сессионный скоуп,_none не сохраняется между закрытиями вкладки,
не выглядит как постоянный идентификатор/профиль. См. открытый вопрос №2 о
судьбе `sessionId` и серверной истории.

### 2.4 Маршруты и функция

- `api/bot.ts` — единственная Vercel Function, роутер по `pathname`:
  `/api/chat` → `handleWebChat`, `/api/telegram` → `handleTelegramWebhook`,
  `/api/telegram-setup` → `handleTelegramAdmin`.
- `vercel.json:4-6` — rewrites `/api/chat`, `/api/telegram`,
  `/api/telegram-setup` → `/api/bot`. Rewrite меняет доставку, а не `pathname`.
- `bot/dev/dev-function.mjs:5,110,121` — компилирует `api/bot.ts` как вход.
- `bot/tests/api-router.test.ts` — проверяет маршруты и 500-контракт.
- `bot/http/webchat.ts:99` — GET отдаёт `{ok, service:"webchat", chips, help}`;
  POST erwartет `{sessionId, text}` и отдаёт `{ok, text, mode, suggestions?}`.

### 2.5 Блок «Связаться» и `botCovskiy`

На `index.html` (1507-1538), `about.html` (496-526), `works.html` (467-495)
одинаковый блок:

```text
<p class="footer-bot-hint footer-bot-hint--beg">Нужен телефон — запросите его у</p>
<p class="footer-bot-hint footer-bot-hint--end">телеграм бота</p>
<button class="footer-copy footer-copy--bot" data-copy-contact="@botCovskiy" aria-label="Скопировать телеграм-бота">…</button>
<a class="footer-bot-link" href="https://t.me/botCovskiy">@botCovskiy</a>
```

Стиль: `src/css/components/footer.css` — `grid-template-areas` с
`hint-beg`, `hint-end`, `bot-icon`, `bot` (строки 28-43), `.footer-bot-*`
(55-64, 82-112, 224-247), `.footer-copy--bot` (173-175).
**Скрытая зависимость:** `src/anim/footer-reveal.ts:108` —
`const ICON_AT_LINE = [2, 4, 7]; // mail / tg / bot → индекс строки значения`.
Удаление бот-ряда меняет индексы `[data-line]`: массив надо сократить до
`[2, 4]`, иначе тайминг иконок копирования съедет. Обновить комментарий
в шапке модуля (строки 8-19) и в теле (строки 101-108).

На странице кейса `works/telegram-bot.html` упоминания `@botCovskiy` и
`https://t.me/botCovskiy` (228, 339, 360, 385) — это **контент портфолио
о кейсе**, а не блок «Связаться»; решать отдельно (открытый вопрос №4).

### 2.6 Слова `bot/chat/бот/чат` в клиентском коде

- `src/chat/*` — 14 модулей + 2 CSS-файла + 7 unit-тестов: имена файлов,
  классы `.chat-*`, `data-chat-*`, CSS-токены `--chat-*`,
  `--chat-dock-right`, `aria-label="Чат-справка"` (`chat-window.ts:227`),
  `aria-label="Закрыть чат"` (`chat-window.ts:247`), `CHAT_LOCK_OWNER = "chat"`
  (`chat-window.ts:101`), `WINDOW_ID = "chat-window"` (`chat-window.ts:97`),
  `id`/`aria-controls` плашки.
- Подключение: `src/pages/styles.ts:33-36`, `src/pages/common.ts:32,146-154`,
  `src/pages/home-boot.ts:24,44-56`, `src/pages/about.ts:12,34,37`,
  `src/pages/works.ts:8,17,20`, `src/css/pages/home.css:1131-1132`,
  `src/css/tokens.css:19`, `src/anim/README.md:85-100`.
- API-путь `/api/chat` — `src/chat/chat-api.ts:112,137`, `e2e/chat-*.spec.ts`,
  `e2e/helpers.ts`, `bot/http/webchat.ts`, `bot/tests/*`, `docs/**`.
- Контентные упоминания на `works.html:289` («Чат-боты · 2026»),
  `works.html:261-290`, `works/telegram-bot.html` — **описание кейса в
  портфолио**, не элементы интерфейса; по решению владельца не трогать.

### 2.7 Как собираются и публикуются файлы (факт по `dist/`)

- `vite.config.ts` — MPA: входы — все `*.html` вне `SKIP_DIRS`; явных опций
  `build.minify` нет, работает дефолт Vite (esbuild). JS и CSS **минифицированы**,
  имена ассетов **хэшированные** (`common-B0tue-ab.js`, `index-CUpBtQpl.css`).
  HTML в `dist/` **не минифицирован**.
- `api/bot.ts` — единственный файл в `api/`, деплоится отдельной Vercel
  Function; `bot/*` в `dist/` не попадает (только трейс зависимостей функции).
- Минификация **не убирает** строковые литералы, `data-*`, CSS-классы и
  шаблоны HTML: в `dist/assets/common-B0tue-ab.js` буквально лежат
  `/api/chat`, `covskiy-folio:chat-session-id`, `<form class="chat-window-form"
  data-chat-window-form> …`, `aria-label="Чат-справка"`, `"Закрыть чат"`;
  в `dist/assets/tablet-orientation-notice-DEK7TKJk.css` — `.chat-invite*`,
  `.chat-window*`. Слово `bot` как подстрока встречается в `bottom` и т.п. —
  ложные совпадения минификатора.
- Вывод: переименовывать исходные файлы/папки ради скрининга бесполезно
  (имена в `dist/` хэшированы, `api/bot.ts` — внутренняя цель rewrites, а не
  клиентский запрос); нужно менять **строки и разметку**, которые в эти
  ассеты попадают, и публичный `source` в `vercel.json`.

---

## 3. Оценка скрининговых триггеров

| Признак, который видит скрининг                                                    | Источник сейчас                                            | Мера                                                                                                         |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `<form>` на странице                                                               | `src/chat/chat-window.ts:267` (монтируется сразу)          | убрать `<form>`, монтировать секцию только по клику                                                          |
| Поле ввода (`<input>`), `type=text`, `maxlength`                                   | `chat-window.ts:268-277`                                   | не в DOM до клика; оставить один `input` без `name` и `<form>`                                               |
| Кнопка-триггер с `aria-expanded`/`aria-controls`                                   | `chat-window.ts:208-215`                                   | заменить на `<div>` с обработчиком; ARIA-связь ставить только после монтажа                                  |
| Автозапрос к `/api/chat` при загрузке                                              | `src/chat/chat-api.ts:112` через `common.ts:153`           | убрать GET-бутстрап из старта; чипсы/help грузить лениво после клика (или встроить в ответ первого действия) |
| Запись постоянного идентификатора `covskiy-folio:chat-session-id` в `localStorage` | `src/chat/chat-api.ts:31,85`                               | убрать `localStorage` и `sessionId`; хранить историю в `sessionStorage` по образцу `splash-seen`             |
| Слова `bot`, `chat`, `чат`, `бот` в DOM/путях/текстах                              | `src/chat/*`, `/api/chat`, футер                           | свести к минимуму в разметке и публичных артефактах; описательное содержимое кейса не трогать                |
| Внешняя ссылка на телеграм-бота в «Связаться» и кейсе                              | 3 футера + `works/telegram-bot.html:228`                   | удалить все ссылки `https://t.me/botCovskiy`, поправить сетку и `footer-reveal.ts`                           |
| Отправка текста вопроса и истории на сервер (Redis)                                | `POST /api/chat {sessionId, text}`, `chat:web:{sessionId}` | POST `{text, history}` без `sessionId`; сервер веб-историю не хранит, Redis для веба не используется         |

---

## 4. Подробный план работ

Порядок шагов важен: сначала контракт и решения → статическая точка входа →
отложенный монтаж и форма → хранилище → футер → переименование → тесты/доки.

### Шаг 0. Опираться на решения владельца

Решения зафиксированы в §6: `faq`, клиентская история в `sessionStorage`
с отправкой `{text, history}` без серверного хранения, вся анимация
сохраняется, ссылки на `@botCovskiy` удаляются, исходные папки не
переименовываются (меняются только публичные строки).

### Шаг 1. Верификация «нет внешних запросов»

1. Прогнать проверку по исходникам (готовый результат §2.1) и закрепить её
   как рецепт проверки: ни одного `fetch`/`XHR`/`sendBeacon`/`<script src>`/
   `<link href>`/`<img src>`/`@import url` с абсолютным URL в `*.html`,
   `src/**`, `public/**`, `dist/assets/*.css`, `dist/assets/*.js`.
2. В E2E добавить кейс «нет внешних сетевых запросов и нет /api до клика»:
   `page.on("request", ...)` собирает URL; на `goto` все запросы имеют
   same-origin и ни один не начинается с `/api`; после клика по приглашению
   разрешён только `/api/faq`.
3. Убедиться, что в `dist/` нет CDN-ссылок (в т.ч. в CSS `@font-face` —
   шрифты из `@fontsource` должны попасть в локальные `assets/*.woff2`).

### Шаг 2. Публичный маршрут `/api/chat` → `/api/faq` (файл функции не трогаем)

Уточнение после проверки: браузер обращается не к `api/bot.ts`, а к
публичному маршруту из `vercel.json`; файл `api/bot.ts` — внутренняя цель
rewrites, единственная Vercel Function. Поэтому **переименовывать `api/bot.ts`
не нужно** — это бесполезно для скрининга и только добавит правок в
`bot/dev/dev-function.mjs`, тесты роутера и документацию.

| Было                                                                            | Стало                                                 | Комментарий                                                                  |
| ------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| `vercel.json`: `{ "source": "/api/chat", "destination": "/api/bot" }`           | `{ "source": "/api/faq", "destination": "/api/bot" }` | меняется только публичный `source`; `destination` — по-прежнему `api/bot.ts` |
| `vercel.json`: `/api/telegram` → `/api/bot`, `/api/telegram-setup` → `/api/bot` | **без изменений**                                     | инфраструктура Telegram, фронтенд не читает, webhook и Actions не трогаем    |
| `api/bot.ts`: `case "/api/chat":`                                               | `case "/api/faq":`                                    | rewrite не меняет `pathname` — функция видит исходный путь `/api/faq`        |
| `/api/chat` (GET/POST) в клиенте                                                | `/api/faq`                                            | строковый литерал в `src/chat/chat-api.ts` и моки в `e2e/`                   |
| `api/bot.ts`, `bot/http/webchat.ts`, каталог `bot/`, `bot/dev/dev-function.mjs` | **без переименования**                                | серверная часть в `dist/` не попадает и скринингу сайта не видна             |

Обязательные правки:

- `vercel.json` — один `source` (`/api/chat` → `/api/faq`);
- `api/bot.ts` — `case "/api/faq"` вместо `case "/api/chat"`, комментарий
  роутера (строки 9, 24);
- `bot/tests/api-router.test.ts` — импорт `../../api/bot` остаётся, меняются
  пути `/api/chat` → `/api/faq` в запросах и ассертах;
- `bot/http/webchat.ts:59,69` и комментарии, `bot/tests/webchat.test.ts`
  (если встречается `/api/chat`);
- все `fetch("/api/chat")` в `e2e/chat-*.spec.ts` и `e2e/helpers.ts`;
- документация (только в части публичного пути `/api/chat` → `/api/faq`):
  `AGENTS.md`, `README.md`, `docs/README.md`, `docs/bot/architecture.md`,
  `docs/bot/manual.md`, `docs/shared/local-dev.md`, `docs/shared/deploy.md`,
  `docs/shared/env.md`, `.env.example`; ссылки на `api/bot.ts` остаются.

Инварианты платформы не трогать: относительные импорты в `api/` и `bot/`
**только с `.js`**; `process` — только `import process from "node:process"`;
литеральные `new URL("./knowledge.json", import.meta.url)` и
`new URL("./prompts/*.md", import.meta.url)`; проверка нативным Node-лоадером
(`npm run dev:function`) перед релизом.

### Шаг 3. Статическое приглашение в HTML + отложенный монтаж

**Цель:** три фазы вместо нынешней одной (`common.ts` создаёт плашку и окно
сразу по `page-ready`):

| Фаза          | Что в DOM                                                                                                                              | Сеть / хранилище                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| загрузка HTML | только `<div class="faq-invite" data-faq-invite>Нейросправка</div>`                                                                    | нет запросов, нет `localStorage` |
| `page-ready`  | тот же `<div>` **перетирается изнутри** до богатой плашки (5 слоёв темы, глиф, `aria-hidden`-копии, `data-ready`), вешаются въезд/тема | по-прежнему нет `/api/*` и окна  |
| первый клик   | однократно монтируется секция окна (лента, поле, кнопки, backing), идёт разворачивание/шторка                                          | первый запрос к `/api/faq`       |

Новый узел приглашения **не создаётся** (перезаписывается `innerHTML`
существующего `<div>`), поэтому якорь причала (`dockOffset`, `isInFrame`,
`layerReveal`) продолжает читать тот же элемент.

1. В `index.html`, `about.html`, `works.html` (и, по решению, в `works/*.html`)
   добавить рядом с концом `<body>`:

   ```html
   <div class="faq-invite" data-faq-invite>Нейросправка</div>
   ```

   - не `<button>`, не `type="button"`, не `aria-expanded`, не
     `aria-controls` на несуществующий узел;
   - никаких `<form>`, `<input>`, `<textarea>`, `data-*` окна;
   - текст ровно `Нейросправка`; стиль — из `@layer components`, размеры через
     `--scale` (конвенция `AGENTS.md`); видимость до готовности — через
     `data-ready` / `@media (scripting: disabled)`, как в текущей плашке
     (иначе статический `<div>` мигнул бы поверх заставки/интро, а на mobile
     Hero — до секции `home-works`);
   - на кейсах `works/*` сейчас плашка не показывается — сохранить это
     поведение (приглашение не добавлять), либо добавить только на 3
     основных страницы.

2. Переписать точку входа `src/pages/common.ts:146-154`:
   - сейчас: `onPageReady(() => cleanups.push(mountChatWindow()))` — сразу
     строит плашку + окно + backing и запускает GET `/api/chat`;
   - фаза `page-ready`: `onPageReady(() => cleanups.push(initFaqInvite()))` —
     обогащает существующий `[data-faq-invite]` до прежней плашки (5 слоёв,
     глиф, `data-ready`) и вешает обработчик клика; въезд/тему плашки
     инициализируют `src/pages/home-boot.ts`, `about.ts`, `works.ts`;
     **окно не монтируется, `/api/faq` не вызывается**;
   - фаза первого клика: однократно смонтировать секцию справки
     (`mountFaqSection()` — окно + backing + лента + поле), затем выполнить
     разворачивание/шторку по существующему `chat-window-motion.ts`;
     повторные клики просто открывают уже смонтированное окно.

   Рекомендация по бандлу: монтаж секции можно делать через динамический
   `import("./faq/faq-section")` — тогда код окна, поле, обработчики и
   строковые константы не попадают в стартовый чант страницы вообще (доп.
   выигрыш для скрининга статического бандла). Проверить, что это не ломает
   двухшаговый вход home и порядок `page-ready` (гейт в `src/anim/gate.ts`),
   и что динамический импорт CSS не даёт вспышки (CSS жил в статическом
   `styles.ts`; при отложенном монтаже окно всё равно скрыто до клика, поэтому
   CSS можно оставить в статическом графе).

3. **Всю анимацию и красоту сохраняем.** В HTML лежит минимальный
   `<div class="faq-invite" data-faq-invite>Нейросправка</div>`; на
   `page-ready` JS обогащает этот узел до прежней плашки (пять слоёв темы,
   глиф-морф, `data-ready`, scroll-driven въезд по `containerAnimation`,
   mobile `full`/`compact`, подъём над `.footer-bottom`), **не монтируя окно
   и не вызывая `/api/faq`**. Копии подписи в слоях — `aria-hidden="true"`,
   базовый слой не дублирует доступный текст; `data-ready` выставляется
   только после инициализации твина (`chat-invite.md` P1–P10).
   - `isInFrame`, `layerReveal`, `topLayerIndex` и `dockOffset` работают с
     новым узлом приглашения; якорь причала читается в момент клика (I4/I5).
   - Инвариант I4 («первый кадр ставится синхронно в обработчике клика»)
     при динамическом импорте секции сохраняется предзагрузкой чанка на
     `pointerenter`/`focusin` (без монтажа окна) либо синхронным стартом
     первого кадра до ожидания чанка, чтобы окно не мигало.
   - Обновить `src/chat/chat-invite.ts` и спеки `chat-invite.md`,
     `chat-motion.md` в части точки входа и имён хуков; все остальные
     инварианты I1–I37 / P1–P10 остаются в силе.

4. Обновить `src/pages/home-boot.ts:44-56`, `src/pages/about.ts`,
   `src/pages/works.ts`: инициализация приглашения работает со статическим
   `[data-faq-invite]`, а не с созданным JS `inviteEl`.

### Шаг 4. Убрать `<form>` из разметки секции

В новом модуле секции (бывший `src/chat/chat-window.ts:267-279`) вместо
`<form data-chat-window-form>`:

```html
<div class="faq-composer" data-faq-composer>
  <input
    class="faq-input"
    data-faq-input
    type="text"
    aria-label="Вопрос"
    placeholder="Спросите что-нибудь…"
    autocomplete="off"
    enterkeyhint="send"
    maxlength="2000"
  />
  <button class="faq-send" type="button" data-faq-send aria-label="Отправить">…</button>
</div>
```

- `type="button"` на отправителе, обработчик клика +
  `keydown` (`Enter`) на поле; `formEl.addEventListener("submit", …)` и
  `event.preventDefault()` (`chat-window.ts:825`) удалить.
- Никаких `name=`, `<label>`, `<fieldset>`, `<form>` в смонтированной
  секции и в бандле как литерала разметки.
- `aria-label` на поле оставить для доступности (скринридер).
- `input` vs `textarea`: **рекомендуется `<input type="text">`** — короче,
  не ассоциируется с «полем для заполнения анкеты/комментария», сохраняет
  текущую логику Enter-отправки и `chat-keyboard.ts` без изменений.
  `textarea` имеет смысл только если нужен многострочный ввод (тогда
  Enter → отправка, Shift+Enter → перенос строки).
- Обновить селекторы в `chat-window.css`, `chat-log-motion.ts` (петля
  стрелки), `chat-keyboard.ts` (фокус/подъём), unit- и E2E-тесты.

### Шаг 5. История сообщений в `sessionStorage`, отказ от `localStorage`

1. Ввести модуль хранилища истории (например, `src/faq/faq-history.ts`):
   - ключ `faq-history` в **`sessionStorage`** — по аналогии с `splash-seen`
     (`src/anim/splash/index.ts:41-70`: `try/catch` вокруг `getItem/setItem`,
     хранилище недоступно → работает в памяти, ошибок не бросает);
   - формат: версия + массив `{role: "user" | "assistant", content: string, mode?}`;
     при чтении — валидация формы (отбрасывать битые/нестроковые записи,
     как сервер валидирует `knowledge.json`); никакого `innerHTML` с
     данными пользователя — только `textContent` (инвариант
     `docs/bot/architecture.md`);
   - капы: не больше 20 сообщений и 4000 символов на запись (зеркало капов
     `bot/store.ts`), при переполнении — сдвиг самых старых; это ограничивает
     размер `sessionStorage` и не даёт превратить хранилище в архив переписки;
   - «Новый диалог» (`data-chat-window-new`) чистит ключ истории и ленту;
   - восстановление при открытии: лента заполняется из `sessionStorage` до
     первого кадра разворачивания/шторки (не ломать I1/I6/I9: скрытому окну
     твины не нужны, скролл ставится на конец мгновенно).
   - при `pagehide` с `e.persisted` не чистить; teardown снимает только
     слушатели/твины.
2. Удалить `localStorage` и `covskiy-folio:chat-session-id` из
   `src/chat/chat-api.ts` (`getSessionId`, `renewSessionId`, `SESSION_KEY`,
   `newSessionId`) и тестов `src/chat/chat-api.test.ts`.
3. **Решение владельца: история на клиенте, сервер ничего не хранит.**
   - `POST /api/faq` принимает `{ text, history }`: текущий вопрос и
     накопленные предыдущие реплики из `sessionStorage` (последние
     `HISTORY_WINDOW = 10` сообщений в формате
     `{role: "user" | "assistant", content: string}`). `sessionId` из тела
     и из `localStorage` **удаляется полностью**.
   - `bot/http/webchat.ts` не вызывает `getHistory`/`appendHistory`, не пишет
     `chat:web:*` в Redis и не создаёт ключ по/IP-сессии: берёт `history`
     из тела, валидирует (массив, не больше 10–20 элементов, только
     `user`/`assistant`, строки до 4000 символов, отбрасывать лишнее),
     передаёт в `brain.answer(question, history)` и возвращает
     `{ok, text, mode, suggestions?}`. Ни текст вопроса, ни история в логи
     и хранилище не попадают. Same-origin, rate-limit по IP и валидация
     длины `text` (2000) остаются.
   - `bot/store.ts`: `webKey` и web-часть истории удаляются; остаётся
     только Telegram-история `chat:tg:{chatId}`, дедуп и лимитер.
     Соответственно чинятся `bot/tests/webchat.test.ts`, `store.test.ts`,
     `api-router.test.ts`, `docs/bot/architecture.md` (раздел «Память
     диалога», схема потока, тайминги).
   - Клиент после ответа добавляет пару вопрос/ответ в `sessionStorage`;
     «Новый диалог» очищает ключ. Для пользователя и для скрининга это
     выглядит как stateless-сервер: данные не привязаны к идентификатору
     и не накапливаются на стороне сервера.
   - Платой за отказ от `sessionId` является отсутствие серверного кэша
     контекста: при открытии другой вкладки/устройства история не
     доезжает (она и так была сессионной), а при отправке сервер получит
     историю в теле запроса — это осознанный выбор владельца.
4. GET-бутстрап (`fetch("/api/chat")` в `src/chat/chat-api.ts:110-124`):
   при отложенном монтаже вызывается только после клика. Ещё лучше —
   убрать отдельный GET вообще: `chips`/`help` отдать вместе с первым
   ответом или использовать локальный `HELP_TEXT_WEBCHAT_FALLBACK`
   (уже импортируется из `bot/brain/help.js`) и статические темы из
   `knowledge.json` на этапе сборки, чтобы после клика был **один** запрос
   к `/api/faq`.

### Шаг 6. Убрать все ссылки, открывающие `@botCovskiy`

Решение владельца: убираем **ссылку**, по которой открывается телеграм-бот
`@botCovskiy` — во всех местах, где она ведёт в бот.

1. Блоки «Связаться»: `index.html` (1507-1538), `about.html` (496-526),
   `works.html` (467-495):
   - удалить оба `<p class="footer-bot-hint …">`, кнопку
     `data-copy-contact="@botCovskiy"` и ссылку
     `href="https://t.me/botCovskiy"` вместе с дочерними
     `<span class="line-mask"><span data-line>…</span></span>`;
   - оставить почту и `@devCovskiy` без изменений (контакт владельца).
2. Кейс `works/telegram-bot.html:226-241` — строка «Превью → Открыть»
   (`href="https://t.me/botCovskiy"`). Источник страницы —
   `scripts/works-data.json:161` (`"preview": "https://t.me/botCovskiy"`):
   - удалить поле `preview` из данных и пересоздать страницы через
     `npm run gen:works` (`scripts/gen-works.mjs:59` уже проверяет
     `if (d.preview)`, поэтому ряд «Превью» исчезнет сам);
   - описательные упоминания `@botCovskiy` в тексте кейса и комментариях
     (`scripts/works-data.json:190,230,231`, `works/telegram-bot.html:339,360,385`)
     **оставить** — это содержимое портфолио о кейсе, а не ссылка и не
     функционал сайта. По желанию поправить фразу «бот из контактов этого
     сайта» (`works/telegram-bot.html:194-195`), раз контакта больше нет.
3. `src/css/components/footer.css`: убрать из `grid-template-areas` строки
   `hint-beg` и `hint-end`, правила `.footer-bot-hint*`,
   `.footer-bot-hint--beg .line-mask*`, `.footer-bot-link`,
   `.footer-copy--bot`, `.footer-bot-link` из общих селекторов и hover,
   блок «Бот-ряд — постоянный CTA-акцент»; снять `margin-top: var(--space-s)`
   с удалённого `hint-beg` (при необходимости перенести воздух на нижнюю
   границу контактного блока).
4. `src/anim/footer-reveal.ts:108`: `ICON_AT_LINE = [2, 4]`; поправить
   комментарии (строки 8-19, 101-108) — теперь иконки mail/tg.
5. Проверить `e2e/` на ассерты `footer-bot`, `@botCovskiy`, `case-live`,
   при наличии — поправить. Итог: `https://t.me/botCovskiy` отсутствует во
   всех `*.html` и `scripts/works-data.json`.

### Шаг 7. Убрать `bot/chat/бот/чат` из разметки и публичных строк

**Факт по сборке (проверено на `dist/`):** `vite build` минифицирует JS и CSS
дефолтным esbuild, а имена ассетов хэшируются (`common-B0tue-ab.js`,
`index-CUpBtQpl.css`). HTML **не** минифицируется. Но минификация **не**
манглит строковые литералы, CSS-классы и `data-*`: в
`dist/assets/common-B0tue-ab.js` буквально сохраняются `/api/chat`,
`covskiy-folio:chat-session-id`, `<form class="chat-window-form"
data-chat-window-form> …`, `data-chat-*`, `aria-label="Чат-справка"`,
`"Закрыть чат"`, а в CSS — `.chat-invite*`, `.chat-window*`.

Отсюда решение:

- **Не переименовывать исходные папки и файлы** `src/chat/*`, `bot/*`,
  `public/images/works/neurochat/*`, `works/telegram-bot.html` ради
  скрининга: имена ассетов в `dist/` хэшированные, переименование исходников
  само по себе ничего не убирает из публикуемых файлов. Каталог `src/chat/`
  и имена модулей остаются.
- **Файл `api/bot.ts` не переименовывать:** он не упоминается в клиентских
  запросах, а служит внутренней целью rewrites; меняется только публичный
  `source` `/api/chat` → `/api/faq` в `vercel.json` и `case` в роутере.
- **Менять строки, которые реально попадают в `dist/assets/*.js|css` и DOM:**

| Что                   | Было (в минифицированном бандле)                                                                                   | Стало                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Публичный путь        | `/api/chat` (2 литерала в `common-*.js`)                                                                           | `/api/faq`                                                                        |
| Хранилище             | `localStorage` + `covskiy-folio:chat-session-id`                                                                   | убраны; `sessionStorage["faq-history"]`                                           |
| Шаблон секции         | `<form class="chat-window-form" data-chat-window-form>` + `<input>` + `<button type="submit">`                     | `<div>` + `<input type="text">` + `<button type="button">` (без `<form>`)         |
| `data-*` хуки         | `data-chat-invite`, `data-chat-window-*`, `data-chat-open`, `data-chat-busy`, `data-chat-mode`, `data-chat-theme`… | `data-faq-*` (полный словарь — `src/anim/README.md:85-100`)                       |
| Классы CSS            | `.chat-invite*`, `.chat-window*` (в CSS и JS-строках)                                                              | `.faq-invite*`, `.faq-section*`, `.faq-composer*`                                 |
| Токены CSS            | `--chat-*`, `--chat-dock-right`, `--chat-keyboard-lift`, `--chat-window-h`, `--chat-invite-lift`                   | `--faq-*`                                                                         |
| `id` и владелец замка | `WINDOW_ID = "chat-window"`, `CHAT_LOCK_OWNER = "chat"`                                                            | `"faq-section"`, `"faq"` (`scroll-lock.ts` — произвольная строка)                 |
| ARIA и UI-тексты      | `aria-label="Чат-справка"`, `"Закрыть чат"`                                                                        | `"Нейросправка"`, `"Закрыть"`, на `<div>`-приглашении без `aria-label`            |
| Статический HTML      | разметки чата нет; бот-ряд в 3 футерах                                                                             | только `<div class="faq-invite" data-faq-invite>Нейросправка</div>`, без бот-ряда |

**Не трогать:**

- серверный каталог `bot/`, env `TELEGRAM_*`, `/api/telegram`,
  `/api/telegram-setup` (не попадают в `dist/`, скринингу сайта не видны);
- описательное содержимое секций портфолио: `works.html:289` «Чат-боты · 2026»,
  заголовок и текст кейса `works/telegram-bot.html`,
  `public/images/works/neurochat/*`, `openpencil/neurochat/*`;
- `vite.config.ts:29` (`"bot"` в `SKIP_DIRS`) — имя каталога сборки.

**Проверка после сборки:** `grep -nE '/api/chat|localStorage|data-chat-|chat-window|chat-invite|Чат-справка|Закрыть чат|<form' dist/assets/*.js dist/assets/*.css` — пусто; в `dist/*.html` нет `https://t.me/botCovskiy`, `<form>`, `<input>`.

### Шаг 8. Тесты и документация

**Unit (`npm test`):**

- `src/chat/*.test.ts` (файлы остаются на месте): обновить селекторы на
  `data-faq-*`, убрать тесты `submit`-события form, добавить кейсы «до клика
  окна и поля в DOM нет», «нет GET /api/faq до клика», «история
  читается/пишется в sessionStorage», «битая запись истории отбрасывается»,
  «капы истории», «новый диалог чистит sessionStorage», «localStorage не
  используется»;
- `src/chat/chat-api.test.ts`: убрать мок `localStorage`, проверить POST
  `{text, history}` на `/api/faq` без `sessionId`;
- `bot/tests/api-router.test.ts`, `bot/tests/webchat.test.ts`,
  `bot/tests/store.test.ts` — новые пути, валидация `history`, отсутствие
  обращений к `getHistory`/`appendHistory`/`webKey` в веб-обработчике;
- сохранить **все** инварианты движения I1–I37 из
  `../docs/site/specs/chat-motion.md` и P1–P10 из
  `../docs/site/specs/chat-invite.md`.

**E2E (`npm run test:e2e`):**

- `e2e/chat-window.spec.ts`, `chat-window-mobile.spec.ts`,
  `chat-window-tablet.spec.ts`, `chat-invite-internal.spec.ts`, `helpers.ts` —
  новый селектор приглашения, клик по `<div>` вместо `button`, новый путь
  `/api/faq`, отложенный монтаж (в `Given` окно ещё отсутствует), отсутствие
  `<form>` в смонтированной секции, восстановление истории из
  `sessionStorage` после перезагрузки;
- новый кейс «скрининг»: на чистой загрузке — нет внешних запросов, нет
  `/api/*`, нет `<form>`, `<input>`, `botCovskiy` в DOM, нет записей в
  `localStorage`.

**Документация:**

- обновить `docs/site/specs/chat-invite.md`, `chat-motion.md`,
  `src/anim/README.md`, `docs/site/specs/boot-order.md`,
  `docs/bot/architecture.md`, `docs/bot/manual.md`, `docs/README.md`,
  `AGENTS.md`, `README.md`, `package.json`;
- в `docs/site/specs/chat-invite.md` и `chat-motion.md` явно зафиксировать
  новую точку входа (статический `<div>` в HTML + ленивый монтаж секции) и
  переименованные хуки; пересмотреть инварианты, которые меняются;
- `npm run docs:check`, `npm run format:check`, `npm run lint`,
  `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`;
- финальная проверка — на сборке `dist/` без dev-сервера
  (`AGENTS.md`, жёсткое правило 4: dev-сервер и `dev:function` убить).

---

## 5. Критерии готовности

1. В HTML любой публичной страницы нет `<form>`, `<input>`, `<textarea>`,
   ссылок `botCovskiy`, слов `bot`/`chat`/`бот`/`чат` в атрибутах и путях;
   есть только `<div class="faq-invite" data-faq-invite>Нейросправка</div>`
   с сохранившейся анимацией. В `dist/assets/*.js|css` нет минувших строк
   `/api/chat`, `localStorage`, `data-chat-`, `chat-window`, `chat-invite`,
   `Чат-справка`, `Закрыть чат`, `<form`.
2. На чистой загрузке страницы DevTools → Network: ни одного запроса на
   сторонний домен, ни одного `/api/*`, ни одного обращения к `localStorage`.
3. До первого клика в DOM нет окна справки и поля ввода; после клика
   смонтированная секция не содержит `<form>`.
4. Перезагрузка в той же вкладке восстанавливает ленту из `sessionStorage`;
   POST уходит с `{text, history}` без `sessionId`; сервер не читает и не
   пишет веб-историю в Redis; `localStorage` не используется.
5. Публичный маршрут справки `/api/faq` (rewrite в `vercel.json` на
   прежнюю `api/bot.ts`), `case "/api/faq"` в роутере; Telegram-вебхук и
   `dev:function` продолжают работать без правок.
6. Ни в одном `*.html` нет ссылки `https://t.me/botCovskiy`; в футерах
   «Связаться» нет бот-блока, анимация футера и иконки копирования работают.
   Описательные упоминания кейса в `works/telegram-bot.html` сохранены.
7. Все проверки из шага 8 зелёные; визуальная приёмка выполнена владельцем.

---

## 6. Решения владельца (2026-12-23)

1. **История:** аккумулировать на клиенте в `sessionStorage`; при каждом
   запросе слать текущее сообщение + предыдущие (`{text, history}`); на
   сервере для веб-канала ничего не хранить, чтобы с клиента выглядело как
   stateless. `localStorage` и `sessionId` убрать полностью.
2. **Анимация и визуал:** сохранить целиком — пять слоёв темы, морф глифа,
   scroll-driven въезд, причал/шторку, движение ленты.
3. **Переименование исходников:** в сборке включена минификация, имена ассетов
   хэшированные — переименовывать папки/файлы `src/chat/*`, `bot/*` нет
   смысла. При этом минификация **сохраняет строки** (`/api/chat`, ключ
   `localStorage`, `data-chat-*`, `.chat-*`, `<form ...>`, ARIA/тексты),
   поэтому именно эти строки в клиентском коде и CSS заменяются на нейтральные
   (`faq`, `Нейросправка`). Описательное содержимое секций (особенно кейс
   портфолио про чат и ботов) не переписывать.
4. **Ссылка на `@botCovskiy`:** убрать ссылку, по которой открывается
   телеграм-бот (футеры «Связаться» + «Превью → Открыть» в кейсе).
5. **Маршрут:** публичный `/api/chat` → `/api/faq` (имя `faq` принято).
   Файл `api/bot.ts` и каталог `bot/` **не переименовывать**: `api/bot.ts` —
   внутренняя цель rewrites, в клиентских запросах не фигурирует и
   скринингу сайта не видна.

---

## 7. Инварианты, которые нельзя сломать

1. Скрининг-ориентированные: ничего не монтировать и не запрашивать до
   клика; ни одного `<form>` и `localStorage` в клиентском коде; только
   относительные URL для ресурсов.
2. `src/pages/common.ts` — общий boot; стили и шрифты остаются в статическом
   графе `src/pages/styles.ts`; двухшаговый вход home (`home.ts` →
   `home-boot.ts`) не меняется; гейты `src/anim/gate.ts` не переставляются.
3. CSS: все правила внутри `@layer …`; классы — для стилей, `data-*` — для
   JS-хуков и состояний; размеры через `--scale`, флюидные `clamp()` не
   заводить; `--chat-*` → `--faq-*` в одном сквозном поиске.
4. Движение сохраняется целиком: I1–I37 `chat-motion.md`,
   P1–P10 `chat-invite.md` — особенно первый кадр синхронно в обработчике
   клика (I4), якорь по правому/нижнему краю (I5), замок скролла по
   владельцу, teardown по `pagehide` без bfcache, `reduced-motion`.
5. Безопасность: никакого `innerHTML` с данными пользователя (только
   `textContent`), same-origin и rate-limit на POST, валидация длины текста,
   секреты только в env, ответ об ошибке без деталей.
6. Платформа: одна Vercel Function в `api/` (или согласованный альтернативный
   вариант), `.js` в относительных импортах `api/`/`bot/`, `process` через
   `import process from "node:process"`, литеральные пути в `new URL(...)`,
   `dev:function` как замена сломанного `vercel dev`.
7. Процесс: LF, oxfmt/oxlint/tsc/vitest/docs:check до коммита; коммит по
   факту в формате Conventional Commits с русским заголовком-причастием;
   пушить только после явного подтверждения; dev-серверы убить перед сдачей.

---

## 8. Сценарии приёмки (для владельца)

Проверяется на сборке (`npm run build` + preview) или на проде. Формат каждого
кейса — «как проверить» → «ожидается». Расхождение — кейс в
`docs/site/known-issues/chat-open-items.md`.

### A. Скрининг: чистая загрузка (главное)

**A1. В разметке только приглашение.** DevTools → Elements → `[data-faq-invite]`.
Ожидается: `<div class="faq-invite" data-faq-invite>Нейросправка</div>` — ровно
один узел; рядом нет ни `<form>`, ни `<input>`, ни `<textarea>`, ни `<button>`
от справки.

**A2. До клика нет запросов к /api.** DevTools → Network → перезагрузка.
Ожидается: ни одного пути, начинающегося с `/api`; первый запрос к `/api/faq` —
только после клика по приглашению.

**A3. До клика нет внешних доменов.** Ожидается: все запросы — на текущий домен.

**A4. localStorage не используется.** Application → Local Storage.
Ожидается: ключей нет, и после открытия справки тоже ничего не пишется.

**A5. sessionStorage до клика пуст.** Application → Session Storage.
Ожидается: ключа `faq-history` нет до первого вопроса.

**A6. После клика допустим только /api/faq.** Ожидается: один GET `/api/faq`
(чипсы + помощь) и POST `/api/faq` после вопроса; других `/api/*` нет.

**A7. Ссылки на бота удалены.** Ожидается: нет `https://t.me/botCovskiy`; в
блоке «Связаться» нет ряда с телеграм-ботом; ссылка на `@devCovskiy` на месте.

### B. Приглашение (плашка)

**B1. Подпись и глиф.** На плашке глиф ассистента и подпись «Нейросправка».

**B2. Въезд и пять слоёв.** Прокрутить home горизонтально до Главы II.
Ожидается: плашка въезжает справа вместе с панелью; между секциями переключается
фон (слои темы), глиф не дёргается.

**B3. Hover-морф глифа.** Ожидается: глиф перетекает в окно чата, при уходе
возвращается в голову.

**B4. На mobile.** Ожидается: на Главе II плашка в режиме `full`, при уходе —
`compact` (иконка); подъём над строкой футера работает.

**B5. Клавиатура.** Tab до плашки, Enter/Пробел.
Ожидается: фокус-кольцо видно, Enter открывает окно.

### C. Окно справки

**C1. Открытие.** Кликнуть плашку на Главе II.
Ожидается: окно разворачивается из прямоугольника плашки, правый и нижний края
общие с плашкой; плашка скрыта; фокус в поле; в консоли нет ошибок.

**C2. Скролл-независимость.** Ожидается: окно не двигается и остаётся
открытым; плашка уезжает за правую кромку.

**C3. Закрытие.** ✕ или Escape.
Ожидается: окно сворачивается к плашке и скрывается; фокус возвращается на
плашку, если она в кадре.

**C4. На mobile — шторка.** Ожидается: окно шторкой на весь экран, фон под ним
не фокусируется, закрыть — ✕ или свайпом по шапке.

**C5. Формы в секции нет.** Elements.
Ожидается: внутри секции нет `<form>`; поле — `<input type="text">` без `name`;
кнопка отправки — `<button type="button">`.

**C6. Экранная клавиатура (планшет).** Ожидается: окно поднимается над
клавиатурой; если не помещается — урезано по высоте, лента остаётся у конца.

### D. Диалог

**D1. Вопрос и ответ.** Ожидается: индикатор «печатает…» не меньше ≈350 мс,
ответ приходит в его месте, лента догоняет конец.

**D2. Кнопка отправки** работает так же, как Enter.

**D3. Чипсы.** Клик по чипу отправляет его текст как обычный вопрос; после
начала диалога чипсы исчезают.

**D4. «?» — помощь.** Ожидается: текст помощи и чипсы, запроса POST нет.

**D5. `/help` и `/start`.** Ожидается: ответ локальный, без POST; `/help с
текстом» уходит обычным вопросом.

**D6. «Новый диалог» (⟳).** Ожидается: старая лента уходит вниз (шторка),
остаётся одно приветствие с чипсами; окно на время шторки занято.

**D7. HTML в ответе не исполняется** — выводится как текст.

**D8. Бейдж режима.** У офлайн-ответа — бейдж «офлайн-справка».

### E. История (sessionStorage)

**E1. Где лежит.** Session Storage → ключ `faq-history`: JSON-массив
`[{"role":"user","content":"…"},{"role":"assistant","content":"…"}]`.

**E2. Перезагрузка.** Задать вопрос, дождаться ответа, перезагрузить страницу и
открыть справку. Ожидается: лента восстановлена из истории.

**E3. Сервер stateless.** Network → Payload второго POST.
Ожидается: `{"text":"…","history":[{…},{…}]}` — поля `sessionId` нет.

**E4. «Новый диалог» чистит историю.** Ожидается: ключ `faq-history` очищен;
следующий POST уходит с `"history":[]`.

**E5. Приватный режим.** Ожидается: справка работает, диалог в памяти; ошибок
в консоли нет.

**E6. Капы.** Вопрос обрезается до 2000 символов; история не больше 20 сообщений.

### F. Футер

**F1. Блок «Связаться».** Ожидается: две строки — почта и телеграм
(`@devCovskiy`), у каждой иконка копирования; ряда с ботом и подсказки «нужен
телефон — запросите у телеграм бота» нет.

**F2. Копирование.** Ожидается: плашка «Скопировано», значение копируется,
иконки встали на свои строки (тайминги не съехали).

**F3. Анимация футера.** Строки поднимаются по очереди, без пропусков.

### G. Страницы

**G1.** Приглашение есть и работает на `/`, `/about.html`, `/works.html`.

**G2.** На страницах кейсов (`/works/*.html`) приглашения нет — так задумано.

**G3.** На mobile плашка ведёт себя по секциям (`full` → `compact`).

### H. Сервер (curl)

```bash
# публичный маршрут
curl http://127.0.0.1:3000/api/faq
# {"ok":true,"service":"webchat","chips":[…],"help":"…"}

# старый путь больше не публичный
curl -i http://127.0.0.1:3000/api/chat
# 404 {"ok":false,"error":"Not Found"}

# POST без sessionId
curl -X POST http://127.0.0.1:3000/api/faq \
  -H "Content-Type: application/json" \
  -d '{"text":"как связаться","history":[]}'
# {"ok":true,"text":"…","mode":"dumb"|"llm"}

# пустой текст → 400
curl -X POST http://127.0.0.1:3000/api/faq -H "Content-Type: application/json" \
  -d '{"text":"","history":[]}'

# битая история → 200, история пустая
curl -X POST http://127.0.0.1:3000/api/faq -H "Content-Type: application/json" \
  -d '{"text":"привет","history":[{"role":"system","content":"x"}]}'
```

Ожидается: `/api/telegram` и `/api/telegram-setup` отвечают как раньше (404 без
секрета, 401 без правильного заголовка).

### I. Сборка (dist)

```bash
npm run build
grep -rnE '/api/chat|localStorage|data-chat-|chat-window|chat-invite|Чат-справка|Закрыть чат|<form' \
  dist/assets/*.js dist/assets/*.css
# пусто
grep -rn 'botCovskiy' dist/*.html works/*.html
# только упоминания в тексте кейса, без href
```
