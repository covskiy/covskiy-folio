# Covskiy Folio

Личное портфолио: статический MPA на **Vite** (Firebase Hosting, `covskiy.ru`) +
бэкенд на **Google Apps Script** (веб-приложение `covskiy-folio-bot`), который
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

История диалогов Telegram живёт в **Firebase Realtime Database**, TTL 24 часа;
без базы бот отвечает в stateless-режиме (fail-open). История вебчата хранится
только в `sessionStorage` браузера, на сервере нет идентификатора посетителя.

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
├─ gas/                                  # точка входа Apps Script: doGet/doPost, шимы, сборка
├─ bot/                                  # платформенно-независимое ядро
│  ├─ http/                              # веб-справка, telegram-webhook, telegram-admin
│  ├─ brain/                             # brain.ts, search.ts, knowledge.json, prompts/
│  ├─ store.ts                           # домен памяти диалога, fail-open
│  ├─ rtdb.ts                            # транспорт Firebase Realtime Database
│  ├─ tests/                             # unit-тесты (Vitest)
│  └─ dev/                               # локальный адаптер на Node (хранилище — в памяти)
├─ e2e/ + playwright.config.ts           # E2E сайта против preview-сборки
├─ docs/                                 # документация сайта и бота
├─ tasks/                                # план переезда и история решений
├─ .agents/skills/ + skills-lock.json    # поставляемые скилы
├─ AGENTS.md                             # правила работы в репозитории
├─ .husky/                               # pre-commit + commit-msg (commitlint)
├─ .oxlintrc.json / .oxfmtrc.jsonc       # конфиги oxlint/oxfmt
├─ firebase.json / .firebaserc           # Firebase Hosting (проект covskiy-folio)
├─ .clasp.json                           # scriptId Apps Script, rootDir: .gas-dist
├─ .github/workflows/deploy-hosting.yml  # автодеплой статики (live / preview)
├─ vite.config.ts / vitest.config.ts / tsconfig.json
├─ .env.example
└─ package.json
```

## Команды

| Команда                | Что делает                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run dev`          | vite dev-сервер (5173). Для `/api` параллельно нужен `npm run dev:function` — см. `docs/shared/local-dev.md` |
| `npm run dev:function` | локальный бэкенд на node:http (3000): `bot/dev/`, хранилище в памяти                                         |
| `npm run build`        | проверка типов + прод-сборка MPA в `dist/`                                                                   |
| `npm run preview`      | раздача `dist/` (статику; `/api` там нет)                                                                    |
| `npm run bot:build`    | сборка `.gas-dist/Code.js` для Apps Script + проверка пучка                                                  |
| `npm run test`         | unit-тесты сайта, бота и gas (Vitest, без сети)                                                              |
| `npm run test:e2e`     | сборка + Playwright против preview                                                                           |
| `npm run typecheck`    | строгая проверка типов (`src` + `bot` + `gas`)                                                               |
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
`.env.example`. Прод-значения задаются в Script Properties Apps Script,
локальные — в `.env.local`; секреты не коммитятся. Адрес бэкенда для статики —
переменная репозитория `VITE_BOT_ENDPOINT` (запекается на сборке).

- `LLM_1_*`…`LLM_9_*` — опциональная цепочка LLM; без неё работает dumb-режим.
- `RTDB_URL` — адрес Firebase Realtime Database; без него stateless-режим.
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` — для Telegram-бота.
- `WEB_LLM_LIMIT_PER_HOUR`, `WEB_LIMIT_PER_DAY` — пороги веб-справки.

## Обновление справки

Справка — [`bot/brain/knowledge.json`](bot/brain/knowledge.json) (массив
`{id, title, text, keywords?, contact?, chip?, about?}` — контракт полей в
[docs/bot/manual.md](docs/bot/manual.md), раздел «Правки контента»),
system prompt — [`bot/brain/prompts/`](bot/brain/prompts). Контент вшивается в
Apps Script: правка = `npm run bot:build` → `clasp push --force` → обновление
рабочего деплоя (подробности — [docs/shared/deploy.md](docs/shared/deploy.md)).
Синонимы для dumb-поиска — `keywords`: вопрос стабильно не находится — сначала
добавь синоним, а не правь алгоритм (`bot/brain/search.ts`).

## Дальше

- Карта документации — [docs/README.md](docs/README.md)
- Мануал владельца (контент, дебаг, llama.cpp) — [docs/bot/manual.md](docs/bot/manual.md)
- Как это работает внутри — [docs/bot/architecture.md](docs/bot/architecture.md)
- Первый деплой — [docs/shared/deploy.md](docs/shared/deploy.md)
- Локалка и llama.cpp — [docs/shared/local-dev.md](docs/shared/local-dev.md)
- Telegram-бот — [docs/bot/telegram.md](docs/bot/telegram.md)
