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

Сайт — Vite 8 + TypeScript, без CMS и фреймворка. **7 входов сборки**:
`index`, `about`, `works` и четыре кейса в `works/`. `dev/*.html` — служебные
страницы, в сборку не идут (исключены сканером входов).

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
- `docs/site/specs/splash.md`, `docs/site/specs/boot-order.md`,
  `docs/site/specs/chat-motion.md`, `docs/site/specs/chat-invite.md`,
  `docs/site/assets.md`, `docs/shared/testing.md`,
  `docs/site/known-issues/` (`ca-trigger-jump.md`, `chat-open-items.md`) —
  спецификации сайта.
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
│  ├─ chat/                              # веб-справка: плашка-приглашение и окно диалога (на mobile — шторка)
│  └─ vite-env.d.ts                      # типы Vite
├─ api/bot.ts                            # ЕДИНСТВЕННАЯ Vercel Function — роутер
├─ bot/                                  # серверная логика (вне api/)
│  ├─ http/                              # веб-справка, telegram-webhook, telegram-admin
│  ├─ brain/                             # brain.ts, search.ts, knowledge.json, prompts/
│  ├─ store.ts                           # Upstash Redis, fail-open
│  ├─ tests/                             # unit-тесты (Vitest)
│  └─ dev/                               # локальный адаптер вместо vercel dev (хранилище — в памяти)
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

| Команда                | Что делает                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run dev`          | vite dev-сервер (5173). Для `/api` параллельно нужен `npm run dev:function` — см. `docs/shared/local-dev.md` |
| `npm run dev:function` | локальная функция на node:http (3000): замена сломанного `vercel dev`                                        |
| `npm run build`        | проверка типов + прод-сборка MPA в `dist/`                                                                   |
| `npm run preview`      | раздача `dist/` (статику; `/api` там нет)                                                                    |
| `npm run test`         | unit-тесты сайта и бота (Vitest, без сети)                                                                   |
| `npm run test:e2e`     | сборка + Playwright против preview                                                                           |
| `npm run typecheck`    | строгая проверка типов (`tsc --noEmit`)                                                                      |
| `npm run lint`         | oxlint                                                                                                       |
| `npm run format`       | oxfmt — форматирование файлов                                                                                |
| `npm run format:check` | проверка форматирования (часть pre-commit хука husky)                                                        |
| `npm run docs:check`   | проверка markdown-ссылок, якорей, front matter, устаревших путей                                             |
| `npm run gen:works`    | пересоздать страницы кейсов из `scripts/works-data.json`                                                     |

## Коммиты

Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, …) — проверяет commitlint
в хуке `commit-msg`. Pre-commit husky гоняет `lint-staged → format:check → docs:check → lint →
typecheck → test`. Пуш — только по явному подтверждению пользователя.

## Переменные окружения

Полный reference — [docs/shared/env.md](docs/shared/env.md); шаблон —
`.env.example`. Значения задаются на Vercel и опционально в `.env.local`
локально; секреты не коммитятся. После правки переменных на Vercel — Redeploy.

- `LLM_1_*`…`LLM_9_*` — опциональная цепочка LLM; без неё работает dumb-режим.
- `UPSTASH_REDIS_REST_*` или `KV_REST_API_*` — опциональная память диалога;
  без Redis работает stateless-режим.
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` — для Telegram-бота.

## Обновление справки

Справка — [`bot/brain/knowledge.json`](bot/brain/knowledge.json) (массив
`{id, title, text, keywords?, contact?, chip?, about?}` — контракт полей в
[docs/bot/manual.md](docs/bot/manual.md), раздел «Правки контента»),
system prompt — [`bot/brain/prompts/`](bot/brain/prompts). Поменял текст → `git push`
→ автодеплой → и сайт, и бот отвечают по-новому. Синонимы для dumb-поиска —
`keywords`: вопрос стабильно не находится — сначала добавь синоним, а не правь
алгоритм (`bot/brain/search.ts`).

## Дальше

- Карта документации — [docs/README.md](docs/README.md)
- Мануал владельца (контент, дебаг, llama.cpp) — [docs/bot/manual.md](docs/bot/manual.md)
- Как это работает внутри — [docs/bot/architecture.md](docs/bot/architecture.md)
- Первый деплой — [docs/shared/deploy.md](docs/shared/deploy.md)
- Локалка и llama.cpp — [docs/shared/local-dev.md](docs/shared/local-dev.md)
- Telegram-бот — [docs/bot/telegram.md](docs/bot/telegram.md)
