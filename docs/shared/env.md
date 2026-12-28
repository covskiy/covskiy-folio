---
title: Переменные окружения
kind: reference
status: actual
audience: maintainer
last-reviewed: 2026-12-28
---

# Переменные окружения

Единый reference. Точный парсинг, дефолты, опечатки в `LLM_n_*` и валидация —
`bot/config.ts`; стартовый шаблон и локальные профили — `.env.example`.

Два источника значений, с одинаковыми именами:

- **Прод (Apps Script):** Script Properties редактора скрипта `covskiy-folio-bot`
  (Project Settings → Script Properties); читает `gas/env.ts` → `createConfig`.
  После правки свойства новое значение видно на следующем исполнении —
  **перевыпуск деплоя не нужен**. Список ожидаемых свойств для предупреждения
  в логе — `EXPECTED_PROPERTIES` в `gas/env.ts`.
- **Локально:** `.env.local` в корне (в `.gitignore`), читает `bot/dev/dev-function.mjs`.
  Значения наверх не синхронизируются; никаких `pull`-команд из облака нет.

Никакие секреты не коммитятся. Сборка статики читает отдельную переменную
`VITE_BOT_ENDPOINT` (переменная репозитория GitHub), которая запекается в бандл
при `npm run build`.

## LLM

Провайдеры — упорядоченная цепочка OpenAI-совместимых слотов `LLM_1_*`…`LLM_9_*`;
номер задаёт порядок, нумерация не должна иметь дыр. Ни один слот не обязателен:
без валидных `LLM_n_*` работает dumb-режим.

| Переменная             | Смысл                           | Дефолт / заметки                    |
| ---------------------- | ------------------------------- | ----------------------------------- |
| `LLM_n_ID`             | Имя слота для health/cooldown   | `provider-N`; дубли удаляются       |
| `LLM_n_KIND`           | Тип адаптера                    | `openai`                            |
| `LLM_n_BASE_URL`       | База OpenAI-совместимого API    | **Обязательно** для слота           |
| `LLM_n_API_KEY`        | Bearer-ключ                     | Опционально; без него нет заголовка |
| `LLM_n_MODEL`          | Имя модели                      | **Обязательно** для слота           |
| `LLM_n_TIMEOUT_MS`     | Таймаут одной попытки           | `LLM_TIMEOUT_MS`, затем `15000`     |
| `LLM_TIMEOUT_MS`       | Общий дефолт таймаута попытки   | `15000` мс                          |
| `LLM_TOTAL_TIMEOUT_MS` | Бюджет всей цепочки `chat()`    | `20000` мс                          |
| `LLM_COOLDOWN_MS`      | Сколько не трогать упавший слот | `60000` мс                          |
| `LLM_MAX_TOKENS`       | Потолок генерации ответа        | `1024`                              |

Примеры endpoint'ов, Cloudflare, Groq, llama.cpp — в [local-dev](local-dev.md),
[manual §5.4](../bot/manual.md#54-сменить-модель-или-провайдера),
[deploy](deploy.md).

## Память диалога и лимиты

| Переменная                  | Смысл                                                                                            | Дефолт / заметки                             |
| --------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| `RTDB_URL`                  | Адрес Realtime Database (`https://covskiy-folio-default-rtdb.europe-west1.firebasedatabase.app`) | Только Script Properties; без него fail-open |
| `HISTORY_TTL_SECONDS`       | TTL истории Telegram-диалога, обновляется при записи                                             | `86400` (24 ч)                               |
| `HISTORY_WINDOW`            | Сколько последних сообщений уходит в LLM                                                         | `10`                                         |
| `DUMB_SCORE_THRESHOLD`      | Порог confident dumb-ответа                                                                      | `0.3`                                        |
| `TELEGRAM_SEEN_TTL_SECONDS` | TTL дедупликации Telegram update                                                                 | `3600`                                       |
| `RATE_LIMIT_MAX`            | Максимум вопросов на окно на чат Telegram (и на IP в локальном dev)                              | `15`                                         |
| `RATE_LIMIT_WINDOW_SECONDS` | Длина окна                                                                                       | `3600` сек                                   |
| `WEB_LLM_LIMIT_PER_HOUR`    | Общий часовой порог веб-справки: выше — нейросеть не зовётся, ответ по базе                      | `20`                                         |
| `WEB_LIMIT_PER_DAY`         | Общий суточный порог веб-справки: выше — отказ до конца суток                                    | `1500`                                       |

Токен доступа к базе в Apps Script не задаётся: `ScriptApp.getOAuthToken()`
выдаёт его со скоупом `firebase.database` из `gas/appsscript.json`. История
веб-справки на сервере не хранится — только общий счётчик.

## Telegram

- `TELEGRAM_BOT_TOKEN` — токен от @BotFather; в Script Properties обязателен
  для бота, локально для вебчата не нужен.
- `TELEGRAM_WEBHOOK_SECRET` — общий секрет: параметр `key` в URL вебхука и в
  теле админ-запроса, проверка в `bot/http/telegram-webhook.ts` и
  `bot/http/telegram-admin.ts`.
- `TELEGRAM_API_ROOT` — override Bot API root; только локальный смоук с
  `bot/dev/mock-telegram-api.mjs`, на прод не задавать; дефолт
  `https://api.telegram.org`.
- `TELEGRAM_SEEN_TTL_SECONDS`, `HISTORY_*`, `RATE_LIMIT_*`, `DUMB_SCORE_THRESHOLD`
  — см. «Память диалога и лимиты».

После смены `TELEGRAM_WEBHOOK_SECRET` нужно повторно зарегистрировать webhook
с тем же секретом: [telegram-webhook-runbook](../bot/telegram-webhook-runbook.md).

## Локальный запуск и сборка

- `DEV_FUNCTION_PORT` — порт `npm run dev:function`, по умолчанию `3000`;
  если меняете, синхронизируйте vite proxy в `vite.config.ts`.
- `LOG_LEVEL` — `debug`, `info`, `warn`, `error`; дефолт `warn`; в Apps Script
  меняется в Script Properties без деплоя.
- `VITE_BOT_ENDPOINT` — build-time переменная Vite (адрес `/exec` рабочего
  деплоя Apps Script). В репозитории задаётся как переменная GitHub Actions
  (`vars.VITE_BOT_ENDPOINT`), в сборке Action подставляется в `npm run build`.
  По умолчанию (в dev/e2e) используется `/api/faq` через vite-прокси.
- `CHOKIDAR_USEPOLLING`, `DEV_*` в инструкциях агентов — не runtime-конфиг
  бота; `CHOKIDAR_USEPOLLING` нужен только для dev-сервера в WSL-сценариях.
