---
title: Документация проекта
kind: index
status: actual
audience: owner
last-reviewed: 2026-12-28
---

# Документация

Проектная документация — на русском. Корневой `README.md` — обзор и
quick start; `AGENTS.md` — правила для агентов и участников; здесь — карта
остального. Метаданные каждого документа в `docs/`: `title`, `kind`,
`status`, `audience`, `last-reviewed`.

## Правила для Markdown

### Общее

- Документация и комментарии — на **русском**; код и identifiers в бэктиках
  остаются в исходном виде. Внешние технические названия не переводить.
- Текст — UTF-8, **LF**, final newline. Не менять line endings `.husky/`.
- Новые файлы — `lowercase-kebab-case.md`. Исключения: `README.md`, `AGENTS.md`,
  source-adjacent `README`, обязательные имена инструментов, исторические файлы.
- Новый `docs/**/*.md` добавлять в этот индекс, если он должен быть обнаруживаемым.
- **Не коммитить секреты**, токены, ключи, `.env.local`, приватные ссылки с токенами.
- Не редактировать `.agents/skills/**` как проектную документацию: это vendored
  skills с hash в `skills-lock.json`; исключён из formatting и `docs:check`.
- **Runtime-промты** `bot/brain/prompts/*.md` — не пользовательская документация:
  не добавлять front matter, не менять `{{KNOWLEDGE}}`, не переименовывать без
  правки `bot/brain/prompt.ts`. Контент бота — `bot/brain/knowledge.json`.
- `tasks/`, `openpencil/`, `src/anim/README.md` и другие Markdown вне `docs/`
  проверяются на ссылки `docs:check`, но **front matter не требуется**, если
  это не требует их собственный формат.
- Исторические `tasks/`, checklists, `docs/site/known-issues`, черновики не
  подавать как актуальную reference-документацию; явно указывать `status`.

### Front matter для `docs/**/*.md`

Каждый Markdown-файл внутри `docs/`, включая `docs/README.md`, начинается с:

```yaml
---
title: Краткое название
kind: guide
status: actual
audience: maintainer
last-reviewed: 2026-12-08
---
```

**Обязательные ключи**, которые проверяет `npm run docs:check`:

```text
title
kind
status
audience
last-reviewed
```

- `title` — название документа; обычно совпадает с основным `#`-заголовком.
- `kind` — тип. Используемые в проекте значения: `index`, `guide`, `how-to`,
  `reference`, `explanation`, `spec`, `runbook`, `known-issue`. Дополнительно
  для истории/черновиков можно использовать `history`, `draft`, `checklist`.
- `status` — обычно `actual`, `open`, `draft`, `history`, `stale`.
  `actual` — актуальный документ; `open` — открытая проблема; `draft` —
  черновик; `history` — история решений; `stale` — требует пересмотра.
- `audience` — для кого: `owner`, `maintainer`, `operator`, `site-maintainer`,
  `agent`, `developer`, и т.п.
- `last-reviewed` — дата последней сверки, формат `YYYY-MM-DD`.
- При существенной правке обновлять `last-reviewed`.

Checker сейчас проверяет **наличие полей**, но не проверяет, что `kind`,
`status`, `audience`, `last-reviewed` непустые или входят в списки выше.
Формат `YYYY-MM-DD` тоже пока не проверяется машиной.

### Ссылки

- Внутренние ссылки должны вести на существующие файлы. Относительные ссылки
  считаются от каталога текущего файла; пути `docs/...` считаются от корня
  репозитория. Обычно предпочтительны относительные ссылки.
- Ссылки на `.md#anchor` должны указывать на существующий заголовок.
  Anchor строится GitHub-style: lowercase, пробелы → `-`, punctuation удаляется,
  Unicode letters/numbers допускаются; повторы получают `-1`, `-2`.
- При переименовании / переносе документа обновить все внутренние ссылки,
  комментарии в `src`, `bot`, `e2e`, `tasks`, `openpencil`, `AGENTS.md`, `README`.
- Не добавлять ссылки на старые пути, которые `docs:check` специально ищет.
  Актуальные имена — в таблице маппинга / списке `oldRootReferences` checker’а.
- Внешние `http`, `https`, `mailto`, `tel`, root-absolute `/...`, reference-style
  links, чистые `#anchor`, ссылки внутри fenced code blocks `docs:check`
  **не проверяет**. Проверку внешних URL делать отдельно.
- Ссылки в backticks без Markdown-ссылки проверяются только если они
  попадают в список старых путей `docs:check`; общего сканирования всех
  `.md`-строк нет.
- Даже если ссылка ведёт на существующий файл, `docs:check` не проверяет
  содержание цели и не подтверждает фактическую актуальность.

### Форматирование и проверки

Не править стиль руками. По repo rules стиль Markdown приводит `oxfmt`
(в т.ч. pre-commit); `.agents`, `package-lock.json`, generated `dist` исключены.
Исключения `.editorconfig` для trailing whitespace не означают ручное
форматирование.

Перед сдачей:

```bash
npx oxfmt --write <changed-file>.md   # или npm run format
npm run docs:check
npm run format:check
git diff HEAD --check
```

`docs:check` уже включён в `.husky/pre-commit`:

```text
format:check → docs:check → lint → typecheck → test
```

Он проверяет links, anchors, front matter, устаревшие `docs/`-пути, но не
заменяет `format`, `lint`, `typecheck`, unit/E2E tests.

## С чего начать

- [README.md](../README.md) — проект, команды, обзор структуры.
- [docs/shared/local-dev.md](shared/local-dev.md) — локальный запуск, `.env.local`,
  llama.cpp, проверки.
- [docs/bot/manual.md](bot/manual.md) — мануал владельца бота и сайта-визитки:
  контент, веб-справка, Telegram, дебаг.
- [docs/bot/architecture.md](bot/architecture.md) — как устроен бот, LLM, память,
  деградации, грабли Apps Script.
- [docs/shared/deploy.md](shared/deploy.md) — деплой GitHub → Firebase Hosting +
  Apps Script → Telegram.
- [docs/bot/telegram.md](bot/telegram.md) — создание бота, секрет, webhook.
- [docs/bot/telegram-webhook-runbook.md](bot/telegram-webhook-runbook.md) —
  регистрация/диагностика webhook, socks5.

## Сайт

- [docs/site/specs/splash.md](site/specs/splash.md) — спецификация заставки: сцена, фазы,
  инварианты, проверки.
- [docs/site/specs/boot-order.md](site/specs/boot-order.md) — порядок инициализации, фазы,
  секции, teardown.
- [docs/site/specs/chat-motion.md](site/specs/chat-motion.md) — движение окна
  чата: причал плашки, диалог, инварианты, проверки.
- [docs/site/specs/chat-invite.md](site/specs/chat-invite.md) — плашка-приглашение
  чата: геометрия, въезд с панелью, слои темы, глиф, проверки.
- [docs/site/specs/404.md](site/specs/404.md) — устройство страницы 404:
  композиция кадра, карта ID SVG, таймлайн появления ~2 с, сценарии деградации.
- [docs/site/known-issues/ca-trigger-jump.md](site/known-issues/ca-trigger-jump.md) — открытая проблема
  CA-триггера и варианты решения.
- [docs/site/known-issues/chat-open-items.md](site/known-issues/chat-open-items.md) — чат: непроверенное
  на устройствах, отложенные шероховатости плашки, готовые рецепты.
- [docs/site/assets.md](site/assets.md) — ассеты, изображения, экспорт, размерная
  сетка, OpenPencil-слайды.
- [src/anim/README.md](../src/anim/README.md) — словарь `data-*`-хуков и
  анимационных модулей (живёт рядом с кодом).
- [openpencil/openpencil.md](../openpencil/openpencil.md) — OpenPencil MCP;
  `openpencil/TZ-*.md` — ТЗ на иллюстрации.

## Общие правила

- [docs/shared/testing.md](shared/testing.md) — unit/E2E граница, AAA,
  Given-When-Then, каталог E2E.
- [AGENTS.md](../AGENTS.md) — стиль кода, CSS, env, сервер, платформа,
  коммиты, жёсткие правила, две машины.

## Один источник истины

| Факт                            | Где править                                                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Контент бота                    | `bot/brain/knowledge.json`; контракт полей — `docs/bot/manual.md` §5.1                                           |
| Runtime-промт бота              | `bot/brain/prompts/*.md`; `{{KNOWLEDGE}}` в `20-knowledge.md`                                                    |
| Тексты помощи                   | `bot/brain/help.ts`                                                                                              |
| Команды                         | `package.json`; сводки в README / AGENTS / manual ссылаются, не копируют факты                                   |
| Env                             | `bot/config.ts`, `.env.example`, Script Properties; reference — `docs/shared/env.md`, рецепты — deploy/local-dev |
| `allowed_updates`, `setWebhook` | `bot/http/telegram-admin.ts`; runbook + telegram + architecture описывают, не расходятся                         |
| `data-*`-хуки                   | `src/anim/README.md`; порядок инициализации — `docs/site/specs/boot-order.md`                                    |
| Заставка                        | `docs/site/specs/splash.md` + `src/anim/splash/`                                                                 |
| Движение окна чата              | `docs/site/specs/chat-motion.md` + `src/chat/`                                                                   |
| Плашка-приглашение чата         | `docs/site/specs/chat-invite.md` + `src/chat/chat-invite.ts`                                                     |
| Страница 404                    | `docs/site/specs/404.md` + `src/anim/not-found.ts`, `src/assets/404.svg`                                         |
| Ассеты                          | `docs/site/assets.md`; исходники `openpencil/`, экспорт `public/`, `src/assets/`                                 |
| Тесты                           | `vitest.config.ts`, `playwright.config.ts`, `e2e/`, `bot/tests/`, `src/**/*.test.ts`                             |

## История и поставляемое

- `tasks/` — история решений, черновики, checklists; не актуальная
  справка. Статус задачи читать внутри файла.
- `.agents/skills/` + `skills-lock.json` — поставляемые agent skills,
  не проектная документация.
