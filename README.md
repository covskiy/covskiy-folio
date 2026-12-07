# Covskiy Folio

Личное портфолио: статический MPA на **Vite** + **одна** Vercel Function, которая
обслуживает и вебчат на сайте, и Telegram-бота. Оба канала отвечают одним
«мозгом»-справочником:

- если доступен хотя бы один OpenAI-совместимый провайдер из цепочки
  `LLM_1_*`…`LLM_9_*` (прод — **Cloudflare Workers AI**, запасной — любой
  совместимый endpoint, локально — **llama.cpp**) — вопрос обрабатывает
  нейросеть, а падение слота переводит запрос на следующий;
- если LLM недоступен — включается **dumb-режим**: поиск по справке (морфология,
  IDF, синонимы `keywords`) без нейросети и без токенов; промах поиска приходит
  с подсказками тем, среди которых гарантированно есть контакты, а помощь
  (`?` в вебчате, `/help` в Telegram) работает в любом режиме.

История диалогов (вебчат и Telegram) живёт на сервере — **Upstash Redis**,
TTL 24 часа; без Redis бот отвечает в stateless-режиме (fail-open).

## Сайт

Сайт — Vite 8 + TypeScript, без CMS и фреймворка. Восемь исходных страниц
дают **7 входов сборки**: `index`, `about`, `works` и четыре кейса в `works/`.
`dev/*.html` — служебные страницы, в сборку не идут (исключены сканером входов).

- `src/pages/styles.ts` — точка подключения стилей и шрифтов; `common.ts` —
  общий boot (в том числе монтирование чата по `onPageReady()`);
  `src/pages/<page>.ts` — логика страницы.
- `src/css/` — нативные каскадные слои `reset, constants, tokens, base,
  components, pages`. Порядок объявлен в `layers.css`; классы — только для
  стилей, `data-*` — хуки для JS. Стили чата обёрнуты в `@layer components`.
- `src/anim/` — анимационные модули; `src/anim/splash/` — заставка главной
  с фиксированными данными сцены (редактировать данные и геометрию нельзя).
- `scripts/gen-works.mjs` + `scripts/works-data.json` — генератор страниц
  кейсов (`npm run gen:works`); сгенерированные `works/*.html` коммитятся.
- `docs/SPLASH.md`, `BOOT-ORDER.md`, `ASSETS.md`, `TESTING.md`,
  `CA-TRIGGER-JUMP.md` — спецификации сайта.
- `openpencil/` — исходники `.fig` и ТЗ на иллюстрации.

Зависимости ставятся отдельно в каждой среде: `node_modules` привязан к
платформе (нативные биндинги Vite/oxc). Подробности — `AGENTS.md`.

## Дерево проекта

```
covskiy-folio/
├─ index.html / about.html / works.html / works/*.html  # страницы MPA
├─ public/                              # favicon и ассеты, копируются в dist
├─ src/
│  ├─ pages/, anim/, css/, assets/, test/             # сайт
│  ├─ chat/                              # виджет вебчата (интегрирован в общий boot)
│  └─ vite-env.d.ts                      # типы Vite
├─ api/bot.ts                            # ЕДИНСТВЕННАЯ Vercel Function — роутер
├─ bot/                                  # серверная логика (вне api/)
│  ├─ http/                              # webchat, telegram-webhook, telegram-admin
│  ├─ brain/                             # brain.ts, search.ts, knowledge.json, prompts/
│  ├─ store.ts                           # Upstash Redis, fail-open
│  ├─ tests/                             # unit-тесты (Vitest)
│  └─ dev/dev-function.mjs               # локальный адаптер вместо vercel dev
├─ e2e/ + playwright.config.ts           # E2E сайта против preview-сборки
├─ docs/                                 # документация сайта и бота
├─ tasks/                                # план рефакторинга (история решений)
├─ .agents/skills/ + skills-lock.json    # скилы Vercel + gsap/open-pencil
├─ AGENTS.md                             # правила работы в репозитории
├─ .husky/                               # pre-commit + commit-msg (commitlint)
├─ .oxlintrc.json / .oxfmtrc.jsonc       # конфиги oxlint/oxfmt
├─ vercel.json                           # rewrites /api/* → /api/bot
├─ vite.config.ts / vitest.config.ts / tsconfig.json
├─ .env.example
└─ package.json
```

## Команды

| Команда                | Что делает                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run dev`          | vite dev-сервер (5173). Для `/api` параллельно нужен `npm run dev:function` — см. `docs/local-dev.md` |
| `npm run dev:function` | локальная функция на node:http (3000): замена сломанного `vercel dev`                                 |
| `npm run build`        | проверка типов + прод-сборка MPA в `dist/`                                                            |
| `npm run preview`      | раздача `dist/` (статику; `/api` там нет)                                                             |
| `npm run test`         | unit-тесты сайта и бота (Vitest, без сети)                                                            |
| `npm run test:e2e`     | сборка + Playwright против preview                                                                    |
| `npm run typecheck`    | строгая проверка типов (`tsc --noEmit`)                                                               |
| `npm run lint`         | oxlint                                                                                                |
| `npm run format`       | oxfmt — форматирование файлов                                                                         |
| `npm run format:check` | проверка форматирования (часть pre-commit хука husky)                                                 |
| `npm run gen:works`    | пересоздать страницы кейсов из `scripts/works-data.json`                                              |

## Коммиты

Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, …) — проверяет commitlint
в хуке `commit-msg`. Pre-commit husky гоняет `lint-staged → format:check → lint →
typecheck → test`. Пуш — только по явному подтверждению пользователя.

## Переменные окружения

Задаются на Vercel (Settings → Environment Variables / `vercel env add`) и опционально
в `.env.local` для локалки. Шаблон — в `.env.example`.

| Переменная                 | Зачем                                                                                      | Пример (прод)            |
| -------------------------- | ------------------------------------------------------------------------------------------ | ------------------------ |
| `LLM_1_*`…`LLM_9_*`        | слоты цепочки: `ID`, `KIND`, `BASE_URL`, `API_KEY`, `MODEL`, `TIMEOUT_MS`; номер = порядок | Cloudflare Workers AI    |
| `LLM_TIMEOUT_MS`           | таймаут одной попытки по умолчанию                                                         | `15000`                  |
| `LLM_TOTAL_TIMEOUT_MS`     | общий бюджет ответа на все попытки                                                         | `20000`                  |
| `LLM_COOLDOWN_MS`          | сколько не трогать упавший слот                                                            | `60000`                  |
| `LLM_MAX_TOKENS`           | потолок генерации ответа                                                                   | `1024`                   |
| `UPSTASH_REDIS_REST_URL`   | REST-эндпоинт Upstash Redis (память диалогов)                                              | `https://….upstash.io`   |
| `UPSTASH_REDIS_REST_TOKEN` | Bearer-токен того же REST API                                                              | длинный токен из Upstash |
| `TELEGRAM_BOT_TOKEN`       | токен бота от @BotFather                                                                   | `123456:ABC-…`           |
| `TELEGRAM_WEBHOOK_SECRET`  | секрет для проверки запросов webhook                                                       | длинная случайная строка |

Без слотов `LLM_1_*`…`LLM_9_*` проект полностью работоспособен — просто всегда
отвечает dumb-режимом. Без `UPSTASH_*` — тоже, но без памяти диалога. База Upstash
через Vercel Marketplace приезжает парой `KV_REST_API_URL`/`KV_REST_API_TOKEN` —
`store.ts` понимает оба семейства имён (см. `.env.example`).

## Обновление справки

Справка — [`bot/brain/knowledge.json`](bot/brain/knowledge.json) (массив
`{id, title, text, keywords?, contact?, chip?, about?}` — контракт полей в
[docs/manual.md](docs/manual.md), раздел «Правки контента»),
system prompt — [`bot/brain/prompts/`](bot/brain/prompts). Поменял текст → `git push`
→ автодеплой → и сайт, и бот отвечают по-новому. Синонимы для dumb-поиска —
`keywords`: вопрос стабильно не находится — сначала добавь синоним, а не правь
алгоритм (`bot/brain/search.ts`).

## Дальше

- Мануал владельца (контент, дебаг, llama.cpp) — [docs/manual.md](docs/manual.md)
- Как это работает внутри — [docs/architecture.md](docs/architecture.md)
- Первый деплой — [docs/deploy.md](docs/deploy.md)
- Локалка и llama.cpp — [docs/local-dev.md](docs/local-dev.md)
- Telegram-бот — [docs/telegram.md](docs/telegram.md)
