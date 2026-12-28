---
title: Локальная разработка
kind: how-to
status: actual
audience: maintainer
last-reviewed: 2026-12-28
---

# Локальная разработка

> Полный мануал владельца — включая подробную инструкцию по llama.cpp — в
> [manual.md](../bot/manual.md).

## Два процесса

Статика и локальный бэкенд разрабатываются разными серверами, vite их склеивает
прокси. Прод-бэкенд — Apps Script, но локально он не запускается: вместо него
работает dev-адаптер на Node:

| Процесс                | Порт | Что даёт                                                                  |
| ---------------------- | ---- | ------------------------------------------------------------------------- |
| `npm run dev`          | 5173 | vite dev: HMR фронтенда; `/api` проксирует на 3000 (`vite.config.ts`)     |
| `npm run dev:function` | 3000 | локальный адаптер (`bot/dev/`): `createBot`, контент, env из `.env.local` |

```bash
# терминал 1
npm run dev:function
# терминал 2
npm run dev                      # открыть http://localhost:5173
```

Прокси `/api → 127.0.0.1:3000` в `vite.config.ts` включён всегда и задан объектом
с `changeOrigin: false`: шорткат-форма молча форсирует `changeOrigin: true` и
переписывает `Host`, из-за чего проверка `sameOrigin` в `webchat.ts` отклоняла
браузерные POST локально. dev и e2e по-прежнему ходят на same-origin `/api/faq`
(`VITE_BOT_ENDPOINT` не задан) — это локальный адаптер, не прод-платформа.

Env для локалки — `.env.local` (скопируй из `.env.example`). Прод-значения
живут в Script Properties Apps Script и вниз не синхронизируются.

## llama.cpp вместо облачного провайдера (без траты токенов)

LLM — нумерованные слоты, поэтому локально удобнее дешёвый/бесплатный вариант —
llama.cpp с OpenAI-совместимым сервером (облачные слоты закомментируй):

```bash
llama-server -m model.gguf --port 8080
```

`.env.local` (создай из `.env.example`):

```env
LLM_1_ID=llama
LLM_1_BASE_URL=http://127.0.0.1:8080/v1
LLM_1_MODEL=my-model
LLM_1_TIMEOUT_MS=60000
LLM_TOTAL_TIMEOUT_MS=60000
```

`LLM_1_API_KEY` не нужен — Bearer не отправится, llama.cpp это устраивает.
Таймауты подняты, потому что локальная модель с reasoning думает дольше прода:
общий бюджет должен быть не меньше таймаута попытки.

Полезный побочный эффект: останови `llama-server` — и brain по таймауту уйдёт
в dumb-режим. Так fallback тестируется честно, без правок кода.

> `localhost` в `.env.local` работает только локально: в Apps Script твоего
> llama-server нет. Прод-значения (слоты `LLM_1_*`) живут отдельно в Script
> Properties — среды изолированы.

## Проверки

```bash
npm run typecheck     # строгие типы: src + bot + gas
npm run test          # Vitest: сеть подменена (fetch = vi.fn)
npm run build         # прод-сборка MPA в dist/
npm run bot:build     # сборка .gas-dist/Code.js + проверка пучка
```

Тесты (`bot/tests/`, `gas/tests/`, `src/**/*.test.ts`) не ходят в сеть:
глобальный `fetch` подменяется через `vi.stubGlobal`, LLM и Telegram Bot API
имитируются фикс-ответами. Поэтому «падение LLM → dumb-режим» и «ошибка
Telegram не роняет webhook» покрыты юнитами.

## Dev-адаптер (`npm run dev:function`)

`bot/dev/dev-function.mjs` поднимает `node:http` на `127.0.0.1:3000` (порт
меняется `DEV_FUNCTION_PORT`). На каждом старте:

1. компилирует `bot/dev/entry.ts` — сборку бота через `createBot` с инъекциями
   dev-платформы (порт в памяти, бакетный лимитер по IP, цикл «печатает…»,
   адрес вебхука из origin запроса) — вместе с подтянутыми импортами `bot/`
   в `.tmp/dev-function` нативным tsc; рантайм — нативный Node-лоадер, ловит
   забытые `.js`-расширения;
2. копирует в артефакт контент — `knowledge.json` и `prompts/` (tsc за собой
   json/md не тянет, без копии упадут с `ENOENT` читающие их `knowledge.ts` и
   `prompt.ts`);
3. подхватывает `.env.local`, если он есть (уже выставленные переменные не
   перекрывает); нет файла — просто пустые env (сработает dumb-режим brain);
4. на каждый запрос прогоняет его через роутер `bot/dev/router.ts` (пути
   `/api/faq`, `/api/telegram`, `/api/telegram-setup`), конвертируя node req ↔
   Request / Response ↔ node res; ошибка обработчика — 500 и лог в консоль.

## История без облака (порт в памяти)

Ручные тесты не тратят запросы реальной базы. Адаптер всегда собирает
хранилище на порту в памяти (`bot/dev/memory-port.ts`): история, счётчики
лимитера и маркеры дедупликации живут в процессе и умирают с рестартом
адаптера, а `bot/store.ts` — тот же, что на проде. Ничего задавать не нужно;
переменные старой пары хранилища в `.env.local` не влияют на dev-адаптер.

## Сборка Apps Script (для справки)

Прод-артефакт собирается отдельно: `npm run bot:build` → `.gas-dist/Code.js`
(+ копия `gas/appsscript.json`), содержимое `knowledge.json` и `prompts/*.md`
вшивается в бандл. Выкладка — `clasp` из корня репозитория; подробности в
[deploy.md](deploy.md).
