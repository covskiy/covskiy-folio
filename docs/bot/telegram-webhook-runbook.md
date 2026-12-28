---
title: Регистрация Telegram-вебхука
kind: runbook
status: actual
audience: operator
last-reviewed: 2026-12-28
---

# Регистрация Telegram-вебхука (runbook)

api.telegram.org у провайдера заблокирован (РКН), поэтому вебхук ставится через
админ-маршрут веб-приложения Apps Script: запрос идёт с машины на
`script.google.com`, а Telegram API вызывает сам скрипт (из Apps Script доступ
к api.telegram.org подтверждён). Обработчик — `bot/http/telegram-admin.ts`
(логи с префиксом `[telegram-admin]`), маршрутизация — `gas/router.ts`.

Секрет `TELEGRAM_WEBHOOK_SECRET` лежит в `.env.local` (в git не попадает) и в
Script Properties рабочего скрипта. В команды руками не вставлять и нигде не
печатать — curl-вариант читает сам.

**Код HTTP ответа Apps Script не передаёт:** браузер и curl всегда видят 200;
признак ошибки — поле `ok: false` в JSON.

## 1. Регистрация (action = webhook-set)

```bash
# из корня репозитория; EXEC_URL — URL /exec рабочего деплоя Apps Script
SECRET=$(sed -n 's/^TELEGRAM_WEBHOOK_SECRET=//p' .env.local | head -n1 | sed -e 's/\r$//' -e 's/^"//' -e 's/"$//')

curl -sS -X POST "<EXEC_URL>?route=admin" \
  -H "Content-Type: text/plain" \
  -d "{\"key\":\"$SECRET\",\"action\":\"webhook-set\"}"
```

Ожидаемо: `{"ok":true,"result":true,...}`.

## 2. Проверка (action = webhook-get)

```bash
curl -sS -X POST "<EXEC_URL>?route=admin" \
  -H "Content-Type: text/plain" \
  -d "{\"key\":\"$SECRET\",\"action\":\"webhook-get\"}"
```

Ожидаемо: `"url":"<EXEC_URL>?route=telegram&key=***"`,
`last_error_message` отсутствует.

## Вариант REST Client (VS Code)

```http
### Регистрация вебхука
POST <EXEC_URL>?route=admin
Content-Type: text/plain

{"key":"<ЗНАЧЕНИЕ_ИЗ_.env.local>","action":"webhook-set"}

### Проверка
POST <EXEC_URL>?route=admin
Content-Type: text/plain

{"key":"<ЗНАЧЕНИЕ_ИЗ_.env.local>","action":"webhook-get"}
```

Файл с вклеенным секретом не коммитить (`.gitignore` закрывает только `.env*`).

## 3. Сквозная проверка

Чтобы трейсы попали в лог, временно задай `LOG_LEVEL=debug` в Script Properties
(по умолчанию warn — per-update строки скрыты), а после проверки верни.
Написать боту `/start` в Telegram. В редакторе Apps Script → Executions
(`clasp logs` не работает: скрипт без GCP-проекта) появятся записи с
префиксами `[telegram-admin]`, `[telegram-webhook]`, `[gas]`.

## Диагностика по ответам

| Ответ                                     | Причина                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| `{"ok":false,"error":"Not Found"}`        | Секрет не совпал или не задан (какой случай — видно по warn/error в логе) |
| `"error":"Telegram setWebhook failed: …"` | До Telegram достучались, но API ответил ошибкой — текст в теле и в логе   |
| `{"ok":false,"error":"Internal Error"}`   | Непредвиденный бросок в обработчике, причина — в Executions               |
| Connection reset / timeout                | Блокировка на пути — ретраить, это не ошибка маршрута                     |

## Если не прорваться вообще

`script.google.com` доступен напрямую; при сетевых сбоях Google проверяй через
локальные прокси (socks5 на `127.0.0.1:8734`, HTTP-мост на `8735`), см.
`AGENTS.md` → «Сеть: прокси для заблокированных сайтов»:

```bash
curl -sS -x socks5h://127.0.0.1:8734 -X POST "<EXEC_URL>?route=admin" \
  -H "Content-Type: text/plain" \
  -d "{\"key\":\"$SECRET\",\"action\":\"webhook-set\"}"
```
