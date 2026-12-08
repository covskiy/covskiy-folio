---
title: Переменные окружения
kind: reference
status: actual
audience: maintainer
last-reviewed: 2026-12-08
---

# Переменные окружения

Единый reference. Точный парсинг, дефолты, опечатки в `LLM_n_*` и валидация —
`bot/config.ts`; стартовый шаблон и локальные профили — `.env.example`;
значения продакшена — Vercel → Settings → Environment Variables или
`vercel env add`, локально — `.env.local`.

Никакие секреты не коммитятся. На Vercel после правки переменных нужен
**Redeploy**: env запекается в деплой. `.env.local` наверх не синхронизируется;
`npx vercel env pull .env.local` тянет из облака вниз и **перезаписывает** файл.
Локальные правки после `pull` вносить заново.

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

## Redis / память диалога

Достаточно **одной** полной пары; без Redis бот работает stateless fail-open,
без истории и дедупликации. Неполные пары игнорируются.

| Переменные                                           | Источник                         | Приоритет / заметки                    |
| ---------------------------------------------------- | -------------------------------- | -------------------------------------- |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | База upstash.com напрямую        | Приоритет над `KV_*`, если пара полная |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN`               | Vercel Marketplace Upstash Redis | REST URL + полный токен                |
| `KV_REST_API_READ_ONLY_TOKEN`, `KV_URL`, `REDIS_URL` | Инжектится интеграцией           | Не нужны боту                          |

- `HISTORY_TTL_SECONDS` — TTL истории, по умолчанию `86400` (24 ч), обновляется
  при записи.
- `HISTORY_WINDOW` — сколько последних сообщений уходит в LLM, дефолт `10`.
- `DUMB_SCORE_THRESHOLD` — порог confident dumb-ответа, дефолт `0.3`.
- `TELEGRAM_SEEN_TTL_SECONDS` — TTL дедупликации Telegram update, дефолт `3600`.
- `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS` — лимит вопросов на ключ,
  дефолты `15` / `3600` сек.

## Telegram

- `TELEGRAM_BOT_TOKEN` — токен от @BotFather; на Vercel обязателен для бота,
  локально для вебчата не нужен.
- `TELEGRAM_WEBHOOK_SECRET` — общий secret для `X-Telegram-Bot-Api-Secret-Token`,
  `setWebhook`, webhook и admin `/api/telegram-setup`.
- `TELEGRAM_API_ROOT` — override Bot API root; только локальный смоук с
  `bot/dev/mock-telegram-api.mjs`, на прод не задавать; дефолт
  `https://api.telegram.org`.
- `TELEGRAM_SEEN_TTL_SECONDS`, `HISTORY_*`, `RATE_LIMIT_*`, `DUMB_SCORE_THRESHOLD`
  — см. «Redis / память диалога».

После смены `TELEGRAM_WEBHOOK_SECRET` нужны Redeploy и повторная регистрация
webhook с тем же секретом: [telegram-webhook-runbook](../bot/telegram-webhook-runbook.md).

## Локальный запуск

- `DEV_FUNCTION_PORT` — порт `npm run dev:function`, по умолчанию `3000`;
  если меняете, синхронизируйте vite proxy в `vite.config.ts`.
- `PORT` — служебный детектор окружения Vercel / vite proxy; не задавать руками
  для обычной локальной разработки.
- `LOG_LEVEL` — `debug`, `info`, `warn`, `error`; дефолт `warn`; после правки
  на Vercel — Redeploy.
- `CHOKIDAR_USEPOLLING`, `DEV_FUNCTION_PORT`, `DEV_*` в инструкциях агентов —
  не runtime-конфиг бота; `CHOKIDAR_USEPOLLING` нужен только для dev-server
  в описанных WSL-сценариях.
