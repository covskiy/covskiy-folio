---
title: Архитектура
kind: explanation
status: actual
audience: maintainer
last-reviewed: 2026-12-28
---

# Архитектура

> Как всем этим пользоваться и чинить — мануал владельца в [manual.md](manual.md).

## Общая схема

```text
Браузер (Vite MPA → dist/ → Firebase Hosting)            Telegram
   │ GET/POST https://script.google.com/macros/s/<id>/exec      │ POST …/exec?route=telegram&key=<ключ>
   │  только после клика; POST — text/plain                     │
   ▼                                                            ▼
     ┌──────── Google Apps Script: gas/entry.ts (doGet/doPost) ──────────┐
     │ маршрут по ?route= : web (умолчание) · telegram · admin           │
     │ шим fetch поверх UrlFetchApp · полифилы Web-API · env из Properties│
     └───────────────────────────┬───────────────────────────────────────┘
                                ▼
              bot/ — «мозг», домен, транспорты (смысл не меняется)
       bot/http/* · bot/brain/* · bot/llm/* · bot/store.ts
            │                                      │
      LLM (OpenAI-совместимые слоты)      StoragePort → bot/rtdb.ts
                                          Realtime Database (Spark)
```

Статика на Firebase Hosting (`firebase.json`, проект `covskiy-folio`) и бэкенд
на Apps Script полностью разделены: Action `.github/workflows/deploy-hosting.yml`
вписывает адрес рабочего деплоя в бандл через `VITE_BOT_ENDPOINT` на сборке.
Третий маршрут — админ (`POST /exec?route=admin`, действия `health`, `prompt`,
`webhook-get`, `webhook-set`) — описан ниже.

## Почему одно веб-приложение Apps Script

Все три канала обслуживает один standalone-скрипт `covskiy-folio-bot` и один
адрес `/exec`: маршрут выбирается по `?route=` в `gas/router.ts`, а общий код
`bot/` загружается один раз на исполнение. Секреты приходят туда, где их
принимает платформа: заголовков запроса в `doPost` нет, поэтому Telegram шлёт
ключ в URL, админ — в теле POST; адаптер переносит ключ в заголовок
синтетического `Request`, а проверка остаётся в обработчиках `bot/http/*`.

Ответ веб-приложения — `TextOutput`; код HTTP-ответа платформа не передаёт:
браузер и curl всегда видят 200, признак ошибки — поле `ok: false` в JSON.
POST от браузера возможен только «простым» (`Content-Type: text/plain`),
поскольку preflight `OPTIONS` не обслуживается. Маршрут `telegram` не возвращает
тела — Telegram получает прямой 200.

## Контент и промт — bot/brain/knowledge.json + bot/brain/prompts/*.md

Справка («мозг» бота) живёт в данных, не в коде:

- `bot/brain/knowledge.json` — массив `{id, title, text, keywords?, contact?,
  chip?, about?}`, источник истины для справки. UI берёт одни и те же
  `uiTopics()` (помеченные `chip: true`, максимум 3) — чипсы вебчата, кнопки
  `/start` и подсказки fallback; `/about` — запись с пометкой `about: true`.
  `keywords` (синонимы для dumb-поиска) и `contact: true` (запись-контакт:
  гарантированная подсказка dumb-fallback, чтобы офлайн-режим всегда оставлял
  путь к владельцу) — поисковый слой: в промт и UI они не попадают. Порядок
  массива задаёт только порядок секций промта.
- `bot/brain/knowledge.ts` — хранилище справки: `load()` — безопасное чтение
  (валидация формы: битая запись отбрасывается с warn, мусорный `keywords`
  удаляется, `contact` не `true` игнорируется — fail-soft, запись живёт;
  непарсируемый JSON → null; никогда не бросает; исход кэшируется),
  `uiTopics()` — единый источник UI-тем, `ID_PATTERN` — формат slug'а `id`.
  Чтение — `readFileSync` с литеральным `new URL(...)` относительно модуля.
- `bot/brain/search.ts` — dumb-поиск: `rankKnowledge(question, entries)`
  ранжирует записи — нормализация (lowercase, ё→е, стоп-слова вырезаются
  и из вопроса, и из записей; allowlist коротких IT/UX/UI/AI), лёгкий стемминг
  русских окончаний, IDF-вес слов (редкие весят больше частых), вес полей
  `title`/`keywords` 1.0 и `text` 0.5. Возвращает все ненулевые попадания по
  убыванию score — порог уверенности это политика brain.ts (`DUMB_SCORE_THRESHOLD
  = 0.3`: уверенное попадание → ответ `title + text`, промах → fallback с
  подсказками: до 2 near-miss → контакт `contact: true` → `uiTopics`, максимум
  3, дедуп по id). Модуль доменной логики: не бросает, не читает файлы, не
  ходит в сеть; индекс кэшируется по идентичности массива записей (WeakMap).
- `bot/brain/help.ts` — тексты помощи (`HELP_TEXT_WEBCHAT`, `HELP_TEXT_TELEGRAM`,
  `HELP_TEXT_WEBCHAT_FALLBACK`). Помощь — интерфейсная команда, а не знание:
  не живёт в `knowledge.json` и не зависит от LLM, базы и доступности справки.
  Модуль без импортов — его импортирует и клиент вебчата, в бандл уходит только
  строка.
- `bot/brain/prompts/00-persona.md`, `10-rules.md`, `20-knowledge.md` — разделы system
  prompt готовым текстом, без парсинга; единственная обработка — `trim()` и
  строковая подстановка плейсхолдера `{{KNOWLEDGE}}` в 20-knowledge.
- `bot/brain/prompt.ts` — сборщик: `systemPrompt(entries)` склеивает md-разделы
  и вставляет переданную справку (записи приходят из knowledge.ts — сборщик
  сам JSON не читает). md-читается литеральными `new URL(...)`, сборка
  кэшируется по идентичности массива записей (WeakMap).

В Apps Script нет файловой системы, поэтому `gas/build.config.ts` подменяет
`import.meta.url` в `bot/brain/` на фиктивную базу с путями от корня
репозитория, а `gas/content.ts` отдаёт вшитые в бандл `knowledge.json` и
`prompts/*.md` тем же читателям. Контент вшивается в `.gas-dist/Code.js` на
сборке: правка справки или промта = `npm run bot:build` + push + новый деплой
Apps Script.

## Конфигурация и транспорты — bot/config.ts, gas/env.ts, gas/fetch.ts, bot/rtdb.ts

- `bot/config.ts` — единая точка чтения env: типизированные слайсы `llm`,
  `telegram`, `rateLimit`, `webLimit`, `brain`, `history`, `logLevel`. Парсинг и
  дефолты (trim, срез хвостовых слэшей, `Number(...)` с дефолтом) живут здесь,
  потребители получают готовые значения. Геттеры ленивые: env перечитывается
  на каждый доступ. `gas/env.ts` строит тот же `createConfig` поверх Script
  Properties, `bot/dev/` — поверх `process.env` / `.env.local`.
- `gas/entry.ts` — сборка платформы на уровне модуля, один раз на исполнение:
  `installFetch(globalThis, UrlFetchApp)`, `createRtdbPort` (адрес из
  `properties.RTDB_URL`, токен из `ScriptApp.getOAuthToken()`), `createStore`,
  `createLlm`, `createTelegramApi`, лимитер с `webGlobalCounter: true` и
  `createTypingOnce` (один `sendChatAction` перед LLM — таймеров в Apps Script
  нет). `EXPECTED_PROPERTIES` в `gas/env.ts` даёт warn об отсутствующих
  свойствах в логе, но не запрещает запуск (деградация по каждому слою).
- `gas/shims.ts` и `gas/fetch.ts` — полифилы `Request`/`Response`/`Headers`/`URL`
  и синхронный шим `fetch` поверх `UrlFetchApp` (`timeoutSeconds` из поля
  `timeoutMs`, передаваемого рядом с `signal`). `gas/sync-promise.ts` запускает
  async-цепочку до готового `TextOutput`: `doPost` не может вернуть Promise.
- `bot/llm/index.ts` + `bot/llm/openai.ts` + `bot/llm/types.ts` — транспорт LLM:
  упорядоченная цепочка OpenAI-совместимых провайдеров (`LLM_1_*`…`LLM_9_*`:
  Cloudflare Workers AI, llama.cpp, любой совместимый endpoint). Фасад решает,
  к кому идти: fallback на любую ошибку, общий бюджет
  `LLM_TOTAL_TIMEOUT_MS`, cooldown упавшего слота в памяти тёплого инстанса;
  сетевой протокол — в `openai.ts`, контракты — в `types.ts`. Никакой доменной
  логики: system-промт собирает brain (`bot/brain/brain.ts`), транспорт получает
  готовый массив сообщений. `chat()` бросает агрегированную ошибку, только если
  не ответил никто (brain падает в dumb-режим), `ping()` для health никогда не
  бросает и опрашивает все слоты параллельно.
- `bot/rtdb.ts` — транспорт Firebase Realtime Database (REST, `GET/PUT/DELETE
  {databaseUrl}/bot/{key}.json` под Bearer-токеном со скоупом
  `firebase.database`). Никакой доменной логики: ключи и TTL приходят из
  `bot/store.ts`. Fail-open: любая проблема даёт `null`/`false`/no-op + warn.
- `bot/log.ts` — фабрика `createLogger()` (состояние троттлинга — инстансное,
  в замыкании) с дефолтным `log`; уровень — `config.logLevel` (Script Property
  `LOG_LEVEL`, дефолт warn), формат `[модуль] сообщение`.

## Тайминги и деградации — что, где меряется, во что падает

Ключевое разделение: **таймаут базы не переводит в dumb-режим** — он переводит
в stateless (без истории/лимитера/дедупа), а LLM всё равно отвечает. В dumb
уходит только падение самого LLM или исчерпание часового порога веб-справки.
Полная карта сбоя → последствия:

| Сбой                                                      | Последствие                                                               | Решение в коде                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------- |
| LLM: таймаут / сеть / не-2xx / пустой ответ у всех слотов | **dumb-ответ** по справке, ниже порога — FALLBACK + подсказки             | catch в `brain.answer` → `dumbAnswer`             |
| LLM: упал один слот цепочки                               | следующий слот отвечает; падение запоминается в cooldown тёплого инстанса | fallback + cooldown в `bot/llm/index.ts`          |
| LLM не настроен (нет валидных `LLM_n_*`)                  | сразу dumb, LLM не зовётся                                                | throw в `llm.chat` → тот же catch                 |
| Промт не собрался (битый md, плейсхолдер)                 | сразу dumb, LLM не зовётся                                                | сборка в собственном try до LLM                   |
| knowledge.json недоступен                                 | заглушка UNAVAILABLE — без LLM и без поиска                               | короткое замыкание в `brain.answer`               |
| RTDB: нет `RTDB_URL`, сеть, не-2xx, гонка записи          | stateless: история `[]`, лимитер пропускает, дедуп off — **LLM отвечает** | fail-open `bot/rtdb.ts`: `null` + `warnThrottled` |
| RTDB упала на счётчике лимита                             | вопрос пропускается (лимит не сработал)                                   | `counter === null → true` в `hitRateLimit`        |
| Веб-справка: часовой счётчик > `WEB_LLM_LIMIT_PER_HOUR`   | нейросеть не зовётся, ответ по справке с бейджем «офлайн-справка»         | `webGlobalCounter` в `bot/rate-limit.ts`          |
| Веб-справка: суточный счётчик > `WEB_LIMIT_PER_DAY`       | отказ 429 до конца суток (предохранитель квоты Apps Script)               | `webGlobalCounter` в `bot/rate-limit.ts`          |
| Telegram `sendMessage` упал                               | «технические неполадки» текстом (обе ветки)                               | catch-блоки webhook                               |

Таймауты — по одному на каждый внешний вызов (`AbortSignal.timeout` в Node,
`timeoutMs` → `timeoutSeconds` в шиме Apps Script):

| Источник                    | Таймаут                                       | Где                                        |
| --------------------------- | --------------------------------------------- | ------------------------------------------ |
| LLM `chat()` — одна попытка | 15 с, env `LLM_TIMEOUT_MS`/`LLM_n_TIMEOUT_MS` | `bot/config.ts` (`LLM_TIMEOUT_DEFAULT_MS`) |
| LLM `chat()` — вся цепочка  | 20 с, env `LLM_TOTAL_TIMEOUT_MS`              | `bot/llm/index.ts` (дедлайн `chat()`)      |
| LLM `ping()` (health)       | 10 с на пробу, пробы параллельны              | `bot/llm/index.ts`                         |
| RTDB (каждый запрос)        | 5 с, не настраивается                         | `DEFAULT_TIMEOUT_MS` в `bot/rtdb.ts`       |
| Telegram API (все методы)   | 10 с, не настраивается                        | `tgCall` в `bot/telegram-api.ts`           |

Путь одного сообщения (`answerAsQuestion`; команды — то же без лимита/истории).
Ссылки — по функциям, не по строкам: строки плывут, функции стабильно ищутся:

```
POST /exec?route=telegram&key=<ключ>
 ├─ ключ из URL → заголовок секрета → сверка               webhook.ts · handleTelegramWebhook
 ├─ дедуп: isSeen ── RTDB ≤5с, fail-open                   webhook.ts · до ветвления
 ├─ ветвление: callback / command / message
 │
 ├─ answerAsQuestion(chatId, question)
 │   1. limit ── incrCounter (ETag) ── RTDB ≤5с            rate-limit.ts · hitRateLimit
 │      fail-open: null = «пропустить»
 │   2. sendChatAction «печатает…» ── TG ≤10с              webhook.ts · answerAsQuestion
 │      один вызов перед LLM (таймеров в GAS нет); ошибка глотается
 │   3. getHistory ── RTDB ≤5с, fail-open → []
 │   4. brain.answer(question, history)                    brain.ts · answer
 │      4a. knowledge.load() → null → UNAVAILABLE          brain.ts · короткое замыкание
 │          (заглушка, LLM НЕ зовётся)
 │      4b. сборка промта бросил → dumbAnswer              brain.ts · собственный try
 │      4c. llm.chat ≤20с (цепочка) ── все упали           llm/index.ts · chat
 │          → catch → dumbAnswer                           brain.ts · catch
 │            search — чистый CPU, без сети
 │            score ≥ 0.3 → formatHit («Заголовок\n\nтекст»)
 │            ниже порога → FALLBACK + подсказки
 │      успех → toPlainText → mode:"llm"
 │   5. sendMessage ── TG ≤10с; упал → «неполадки»         webhook.ts · catch
 │   6. appendHistory ── RTDB ≤5с, fail-open
 └─ markSeen после успеха ── RTDB ≤5с                      webhook.ts · после ветки
```

Бюджет худшего случая: 6 мин на исполнение Apps Script; все внешние вызовы
последовательно, при лежащей базе и LLM суммарно ≈45 с; если платформа убьёт
исполнение, Telegram ретраит апдейт, и дедуп спасает от второго ответа только
при успешном `markSeen`. В happy path: RTDB ~300 мс × 3–4 вызова, LLM 2–10 с.

## Память диалога — bot/store.ts + bot/rtdb.ts

- `bot/store.ts` — домен: операции над ключами (TTL, капы, парсинг),
  дедупликация и лимитер. Транспорт — `StoragePort` из `bot/rtdb.ts`; в
  локальном dev-адаптере — `bot/dev/memory-port.ts`.
- Ключи: только `chat:tg:{chatId}` (Telegram), плоские, в базе лежат по пути
  `/bot/{key}.json`. История — одно значение: JSON-массив `{role, content}`,
  читается и пишется целиком одним PUT (гонки concurrent-запросов одного чата
  для визитки не критичны — last-write-wins).
  **Веб-канал истории не хранит:** вебсправка аккумулирует её на клиенте
  (`sessionStorage`) и присылает вместе с очередным вопросом; на сервере живёт
  только общий счётчик.
- У базы нет TTL: срок лежит в конверте `{value, expiresAt}`. TTL 24 часа
  (env `HISTORY_TTL_SECONDS`), обновляется при каждой записи — «скользящее
  окно» активности. Протухшее удаляется при первом чтении, остальное чистит
  суточный триггер `cleanup` (`gas/entry.ts`). В промт идут последние 10
  сообщений (env `HISTORY_WINDOW`; оба — слайсы history/brain в `bot/config.ts`).
- **Fail-open.** Любая проблема — нет `RTDB_URL`, сеть, не-2xx, ошибка конверта,
  битый JSON — даёт пустую историю и warn в лог (`[store]`), запрос не падает:
  бот обязан отвечать и без базы.
- `/reset` (Telegram) удаляет ключ; «новый диалог» вебсправки чистит историю
  клиента (ключ `faq-history` в `sessionStorage`).

## Вебсправка — bot/http/webchat.ts + src/chat/

- **Клиент шлёт `{text, history}`:** текущий вопрос и предыдущие реплики,
  накопленные в `sessionStorage` (`src/chat/faq-history.ts`, кап 20 сообщений
  и 4000 символов на реплику). Идентификатора сессии нет ни на клиенте, ни на
  сервере: `sessionId` и `localStorage` из проекта убраны полностью, сервер
  веб-историю не хранит.
- В проде POST идёт на `<VITE_BOT_ENDPOINT>` (`/exec`) с `Content-Type:
  text/plain` (преflight не обслуживается); адрес запекается на сборке статики.
  В dev/e2e `VITE_BOT_ENDPOINT` не задан — `/api/faq` через vite-прокси на
  локальный адаптер.
- Сервер: история из тела запроса → `answer(question, history)` →
  `{ok, text, mode, suggestions?}`: подсказки следующего
  вопроса (`{title}`, без id) прилагает brain только к dumb-fallback — у
  llm-ответа, уверенного dumb-ответа и недоступной справки поля в JSON нет.
  Подсказки — UI-слой: в историю диалога не пишутся.
- `GET /exec` — `{ok, service, chips, help}`: `uiTopics()` из knowledge.ts
  (записи с пометкой `chip: true`, максимум 3) — те же темы, что кнопки /start
  (чипсы пустого диалога окна справки); недоступная справка — пустой список,
  не 500. `help` — статический текст из brain/help.ts, отдаётся всегда: кнопка
  «?» обязана работать и в offline-режиме.
- Валидация: text — непустая строка до 2000 символов; history — массив
  сообщений `{role: "user" | "assistant", content}` (строки до 4000 символов,
  не больше 20 элементов), лишнее отбрасывается, битое — как пустая история.
- `src/chat/chat-api.ts` — клиент: `fetchChatBootstrap()` (чипсы + help, один
  GET за жизнь страницы, ошибка → пусто, не бросает) и `askChat()` (возвращает
  `suggestions?: ChatChip[]`, максимум 3).
- `src/chat/chat-window.ts` — UI: три фазы вместо одной. Статическая разметка
  главных страниц содержит только приглашение
  `<div class="faq-invite" data-faq-invite>Нейросправка</div>`; на `page-ready`
  JS обогащает **тот же** узел до плашки (5 слоёв темы, глиф, `data-ready`);
  окно справки, поле ввода и кнопки монтируются **только по первому клику**
  (`mountFaqSection`, чанк грузится динамически) — до клика в DOM их нет,
  кода окна и адреса бот-эндпоинта нет в общем бандле, сети нет. В
  смонтированной секции нет `<form>`: композер — обычный div, отправка по Enter
  или кнопкой `type="button"`. Desktop ≥768px: окно разворачивается из
  прямоугольника плашки и сворачивается в неё (`chat-window-motion.ts`):
  подмена узлов без вспышки, скролл окно не трогает. Mobile <768px: плашка
  показывается по секции (`chat-invite.ts`, full/compact по `data-faq-mode`),
  окно открывается fullscreen-шторкой (`100dvh`, slide снизу, `raise`/`lower`).
  Пока шторка открыта: фон `inert` (только дети `<body>`, добавленные не чатом),
  `role="dialog"`/`aria-modal="true"`, фокус на «Закрыть», скролл заблокирован
  владельцем `faq` в `scroll-lock.ts` (чужой `false` не снимает). Бейдж
  «офлайн-справка» для `mode=dumb`, кнопка «?» (текст помощи из бутстрапа +
  чипсы, без POST) и локальные команды `/help`/`/start` — точное совпадение
  ввода, в POST и историю не идут. Подсказки dumb-fallback рисуются тем же рядом
  чипов, клик — обычный вопрос. Никакого innerHTML с данными пользователя —
  только `textContent`.
- `src/chat/chat-log-motion.ts` — движение диалога: индикатор «печатает…»
  показывается не меньше 350 мс, затем его блок становится ответом — строки
  поднимаются из-под масок (SplitText); реплика и чипсы въезжают из-под
  кромки; лента плавно догоняет конец, только пока стоит у него; ожидание
  ответа отмечено линией под шапкой и состоянием `data-faq-busy`; у ленты —
  рельс позиции. Под reduced-motion всё встаёт мгновенно. Архитектура,
  инварианты и причины решений — `docs/site/specs/chat-motion.md`.

## Telegram — bot/http/telegram-webhook.ts + bot/telegram-api.ts

- Webhook принимает только POST; `gas/router.ts` переносит `key` из URL в
  заголовок `X-Telegram-Bot-Api-Secret-Token`, а обработчик сверяет его с
  `TELEGRAM_WEBHOOK_SECRET` (секрет задаётся при setWebhook в URL). Иначе —
  401: чужие запросы не тратят вызовы LLM.
- Дедупликация апдейтов по `update_id` (Telegram — at-least-once: при не-2xx или
  потерянном ответе он повторяет ТОТ ЖЕ JSON; повтор неотличим от нового
  вопроса — второй вызов LLM, вторая пара в истории). Порядок: GET маркера
  `tg:seen:{update_id}` **до** обработки (есть маркер — уже отвечали, `200
  {ok:true}` и выход), SET маркера (`if-none-match: *` — примитив `markSeen`,
  TTL 1 час в `bot/store.ts`) **после** успешной обработки. Маркер после, а не
  до: маркер до работы ломает сценарий «исполнение убито по таймауту» — повтор
  увидел бы маркер и молча не ответил, это хуже дубля. Дедупликация до лимитера:
  иначе повтор съедает хит лимита, и пользователь получает «слишком много
  вопросов» из-за доставки одного сообщения. Fail-open: без базы (или при её
  ошибке) дедупликация просто отключается — бот отвечает как раньше.
- Свободный текст и нажатая inline-кнопка идут одним потоком: один
  `sendChatAction` «печатает…» перед LLM (таймеров нет, ошибка глотается —
  косметика) → история из базы → `answer()` → `sendMessage` → пара вопрос/ответ
  в историю. Порядок «отправить → записать»: при упавшей отправке в историю не
  должно попасть ничего — фантомная пара осталась бы в контексте, и при повторе
  LLM продолжал бы старую мысль. У вебчата порядок обратный — см.
  bot/http/webchat.ts. Команды (`/start`, `/help`, `/reset`, `/about`) в историю
  не пишутся — это действия интерфейса, а не реплики диалога.
- `/start` — приветствие + inline-кнопки (`uiTopics()` — те же темы, что чипсы
  вебчата). Кнопка несёт `callback_data = "ask:{id}"` — slug записи: правка
  контента не меняет смысл старой кнопки, а удаление/переименование `id` уводит
  её в ветку «кнопка устарела» (лимит Telegram 64 байта — slug влезает с
  запасом). `answerCallbackQuery` гасит спиннер сразу, не дожидаясь LLM;
  `editMessageText` снимает одноразовую клавиатуру со старого сообщения.
- `/help` — текст помощи из brain/help.ts + те же кнопки тем (`startKeyboard()`):
  помощь кликабельна и работает без LLM; недоступная справка → только текст.
- Подсказки dumb-fallback — та же inline-клавиатура `ask:{id}` при ответе бота:
  клик идёт в существующий `handleCallbackQuery`, как нажатие кнопки /start.
  Подсказки не пишутся в историю и не тратят лимит; контакт гарантирован
  записью с `contact: true` — офлайн-режим всегда оставляет путь к владельцу.
- `/about` — запись справки с пометкой `about: true`; заголовок записи владелец
  переименовывает свободно. Пометки нет или справка недоступна — осмысленная
  заглушка, а не произвольная первая запись.
- `sendMessage` режет ответы длиннее 4096 символов (лимит Telegram на одно
  сообщение) — по последнему переводу строки в окне.
- Ошибки отправки/LLM ловятся, наружу всегда отдаётся 200 (иначе Telegram будет
  повторять доставку update; `doPost` маршрута `telegram` вообще не возвращает
  тела). Сообщения без текста (фото, стикеры) грациозно игнорируются.
- `bot/telegram-api.ts` — тонкая обёртка Bot API на `fetch`, без зависимостей:
  `sendMessage`, `editMessageText`, `answerCallbackQuery`, `sendChatAction`,
  `setWebhook`, `getWebhookInfo`. Токен и корень Bot API (`TELEGRAM_API_ROOT`,
  дефолт — официальный) — слайс `config.telegram` из `bot/config.ts`.

## Админ-маршрут — POST /exec?route=admin (bot/http/telegram-admin.ts)

Один адрес `/exec`, действие в теле JSON `{key, action}`; подпути не заводятся.
Зачем: регистрация вебхука без прямого доступа к api.telegram.org (у части
провайдеров заблокирован), health бота и просмотр собранного промта. Защищён
тем же секретом, что и вебхук (`gas/router.ts` переносит `key` в заголовок);
без секрета — 404 (маршрут скрыт). Ответ всегда HTTP 200: код ошибки лежит в
поле `ok` JSON.

| `action`      | Ответ                                                                                                                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `health`      | `{llm, redis, telegram}` — `llm.ping()` (цепочка `bot/llm/index.ts`, `providers` + `issues`) + `ping()` (из `bot/store.ts`, проверяет RTDB) + `getWebhookInfo()`, параллельно; ошибка одного пункта не влияет на остальные |
| `prompt`      | собранный промт целиком (`systemPrompt(entries)`; секрет есть — справка не отдельная сущность); справка недоступна — `ok:false` с причиной в теле                                                                          |
| `webhook-get` | `getWebhookInfo` — диагностика вебхука                                                                                                                                                                                     |
| `webhook-set` | `setWebhook`: `url` = `<webAppUrl>?route=telegram&key=<секрет>`, `secret_token` из Script Properties, `allowed_updates: ["message", "callback_query", "my_chat_member"]`                                                   |

## Безопасность

- Секреты живут только в Script Properties Apps Script и `.env.local` (в
  `.gitignore`). На фронте секретов нет вообще: бутстрап веб-справки публичный
  по дизайну; URL веб-приложения (`VITE_BOT_ENDPOINT`) не тайна.
- Webhook защищён ключом в URL; `gas/router.ts` переносит его в заголовок
  секрета. Админ-маршрут — тем же ключом в теле POST, без валидного ключа
  отвечает 404 (не подтверждает существование маршрута), ключ в логах маскируется.
- Валидация входа: длина текста, форма и капы истории (роли сообщений) —
  защита от мусорных запросов. Идентификатора сессии нет: веб-канал stateless.
- CORS не настраивается: POST `text/plain` — «простой» запрос, preflight
  `OPTIONS` Apps Script не обслуживает.
- Защита от злоупотреблений: Apps Script не видит ни `Origin`, ни IP, ни
  User-Agent, поэтому «индивидуальный» лимит подделывается одним curl-ом.
  Принята **деградация вместо отказа** — общий счётчик без идентификаторов,
  два порога из Script Properties (меняются без деплоя):

  | Порог                                   | Что происходит                                                                                   | Код                 |
  | --------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------- |
  | `WEB_LLM_LIMIT_PER_HOUR=20` (общий/час) | нейросеть не зовётся, справка отвечает поиском по базе (дёшево, без токенов, без отказов)        | `bot/rate-limit.ts` |
  | `WEB_LIMIT_PER_DAY=1500` (общий/сутки)  | отказ до конца суток — предохранитель дневной квоты рантайма Apps Script (90 мин, общие с ботом) | `bot/rate-limit.ts` |
  | `RATE_LIMIT_MAX=15` на чат Telegram     | шторм скриптов в боте; ключ — `chatId`, без идентификатора веб-посетителя                        | `bot/rate-limit.ts` |
  | `max_tokens` (дефолт 1024)              | простыни-ответы, раздувающие и квоту, и промт следующих запросов                                 | `bot/llm/index.ts`  |
  | капы записи истории                     | раздутые значения в RTDB (20 сообщений × 4000 символов)                                          | `bot/store.ts`      |

  Лимитер fail-open (мёртвая база не блокирует чат). Остаточный риск: джейлбрейки
  промта и распределённая атака — против первой контент публичный (риск принят),
  против второй без IP на стороне Apps Script доступных средств нет.

## Локальная разработка

dev и e2e продолжают ходить на same-origin `/api/faq` (`VITE_BOT_ENDPOINT` не
задан): vite-прокси ведёт на локальный адаптер `bot/dev/dev-function.mjs`,
который собирает тот же `createBot` с портом в памяти и бакетным лимитером по
IP. Это не прод-платформа; прокси в `vite.config.ts` включён всегда с
`changeOrigin: false`.

```bash
npm run dev:function   # node:http на 3000: tsc bot/dev/entry.ts + bot/ + контент + .env.local
npm run dev            # vite (5173), /api проксируется на 3000
```

Подробности — [local-dev.md](../shared/local-dev.md).

## Грабли платформы (проверено на практике)

- **Событие `doPost` не несёт заголовков, IP и User-Agent** — только
  `queryString`, `parameter(s)`, `postData.{contents,type}`, `contentLength`.
  Отсюда ключ вебхука в URL, ключ админа в теле, общий счётчик веб-справки
  вместо лимита по посетителю. Preflight `OPTIONS` не обслуживается → POST
  браузера только `text/plain`.
- **Рантайм без Web-API и Node.** Нет `fetch`, `URL`, `Headers`,
  `Request`/`Response`, `AbortController`, таймеров, `process`, `fs`. Шимы
  живут в `gas/shims.ts` и `gas/fetch.ts`, node:-импорты подменяются стабами
  в `gas/build.config.ts`. `UrlFetchApp` синхронный: `timeoutSeconds`
  (по умолчанию 360), `muteHttpExceptions`, `followRedirects`; таймаут
  передаётся полем `timeoutMs` рядом с `signal`.
- **Ответ веб-приложения.** `TextOutput` даёт 302 на
  `script.googleusercontent.com`, затем 200 с JSON — браузерный `fetch` идёт
  следом; код ответа обработчика платформа не передаёт. Telegram получает
  прямой 200: `doPost` маршрута `telegram` не возвращает тела. URL `/dev`
  доступен только редакторам скрипта — для Telegram не годится.
- **Асинхронность.** `doGet`/`doPost` обязаны вернуть `TextOutput`
  синхронно (clasp #470): `gas/entry.ts` прогоняет async-цепочку через
  `runSync` (`gas/sync-promise.ts`), цель сборки es2016 понижает async/await
  до генератора с помощником.
- **Контент вшивается в бандл.** `gas/build.config.ts` подменяет
  `import.meta.url` в `bot/brain/` на фиктивную базу с путями от корня
  репозитория, `gas/content.ts` отдаёт `knowledge.json` и `prompts/*.md`.
  Литеральные `new URL("./…", import.meta.url)` в `bot/brain/knowledge.ts` и
  `prompt.ts` трогать нельзя — сборка опознаёт файлы по этим путям. Новый
  `*.md` в `bot/brain/prompts/` сам в промт не попадёт: добавь его в `PARTS`
  в `bot/brain/prompt.ts`.
- **Квоты Apps Script (бесплатный аккаунт).** 6 мин на исполнение, 90 мин
  рантайма триггеров в день (веб-приложение расходует ту же квоту), 20 000
  URL Fetch в день, 30 одновременных исполнений; Script Properties — 9 КБ на
  значение, 500 КБ всего. Отдельной квоты для веб-приложений нет.
- **Хранилище без TTL и без атомарного INCR.** RTDB хранит конверт
  `{value, expiresAt}` по `/bot/{key}.json`; протухшее чистится при чтении и
  суточным триггером `cleanup`. `incr` — чтение с `X-Firebase-ETag` и запись
  с `if-match`, при 412 до трёх повторов, затем fail-open; `setNx` — PUT с
  `if-none-match: *`. Rules закрыты, доступ только серверным OAuth-токеном.
- **clasp 3.4.1 и `.clasp.json`.** Файл лежит в корне репозитория
  (`rootDir: ".gas-dist"`): clasp отвергает `rootDir` с выходом за корень
  проекта. Запускать из каноничного пути `C:/IT/merge/covskiy-folio` —
  регистр `C:\it` вызывает ложное «Content directory is a symlink».
  `clasp push --force` обязателен при изменённом манифесте; push не меняет
  рабочий деплой — нужен `create-deployment` / `update-deployment`.
  `clasp logs` и `scripts.run` через API не работают (скрипт без GCP-проекта):
  логи Executions и установка триггера `installTriggers` — вручную в редакторе.
- **Firebase Hosting.** HSTS ставит сам (`max-age=31556926;
  includeSubDomains; preload`), перекрывая конфиг. Заголовки применяются из
  всех подходящих правил по порядку объявления. Preview-канал серверно ставит
  `X-Robots-Tag: noindex`. `/404.html` подхватывается автоматически; `/about`
  и `/works` требуют явных 308-редиректов на `.html`. Свой домен и SSL
  настраиваются в консоли; CAA должен разрешать `pki.goog` и `letsencrypt.org`.

## Ограничения и развитие

- История диалога — последние 10 сообщений, без суммаризации; записи одного
  чата гонками не защищены (last-write-wins) — для визитки осознанный компромисс.
- dumb-поиск — морфология, IDF и синонимы `keywords` (bot/brain/search.ts),
  без векторного поиска — осознанный минимум для объёма справки; подсказки
  следующего вопроса показываются только в dumb-fallback.
- Идеи на будущее: векторный поиск по справке, обход дневной квоты Apps Script
  при росте нагрузки.
- Разделение «лога» и «журнала деградаций»: сейчас модули собирают warn-строки
  сами — факт деградации и его формулировка склеены в одну шаблонную строку
  (образец: `errorBody` в rtdb.ts). В Apps Script лог Executions остаётся
  единственным каналом к оператору, поэтому честнее развести ЧТО (структурное
  событие: статус, сниппет тела, отвалившаяся функция) и КАК (форматирование —
  в log.ts), а тесты транспорта пиннить фактом вызова с полями, не строкой.
