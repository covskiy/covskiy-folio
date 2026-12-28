---
title: Telegram-бот
kind: how-to
status: actual
audience: owner
last-reviewed: 2026-12-28
---

# Telegram-бот

## 1. Создание бота

1. В Telegram открыть [@BotFather](https://t.me/BotFather) → `/newbot`.
2. Задать имя (отображается в чате) и username (заканчивается на `bot`).
3. BotFather выдаст **токен** вида `123456789:AAF...` — это `TELEGRAM_BOT_TOKEN`.
   Токен = полный доступ к боту: не коммитить, не слать в чаты.

Полезно сразу в BotFather: `/setuserpic` (аватар), `/setdescription`, `/setabouttext`.

## 2. Секрет webhook

Придумай длинную случайную строку (например, сгенерируй):

```bash
node -e "console.log(crypto.randomBytes(24).toString('hex'))"
```

Это `TELEGRAM_WEBHOOK_SECRET`: одно значение в Script Properties Apps Script,
то же — параметром `key` в URL вебхука и в теле админ-запроса. Apps Script
переносит ключ в синтетический заголовок
`X-Telegram-Bot-Api-Secret-Token`, а `bot/http/telegram-webhook.ts` сверяет его.

## 3. Регистрация webhook

Основной способ — через админ-маршрут веб-приложения Apps Script: прямого
доступа к api.telegram.org не нужно (у части провайдеров он заблокирован).
Подставь URL рабочего деплоя (`<EXEC_URL>`) и секрет из `.env.local`:

```bash
SECRET=$(sed -n 's/^TELEGRAM_WEBHOOK_SECRET=//p' .env.local | head -n1 | sed -e 's/\r$//' -e 's/^"//' -e 's/"$//')

curl -sS -X POST "<EXEC_URL>?route=admin" \
  -H "Content-Type: text/plain" \
  -d "{\"key\":\"$SECRET\",\"action\":\"webhook-set\"}"
```

Админ-обработчик сам подставит `url` вебхука
(`<EXEC_URL>?route=telegram&key=<секрет>`) и `secret_token` (из Script
Properties), `allowed_updates: ["message", "callback_query", "my_chat_member"]`.
`callback_query` нужен для inline-кнопок на `/start`. Ожидаемый ответ:
`{"ok":true,"result":true,"description":"Webhook was set"}`.
**Код HTTP ответа Apps Script не передаёт** — всегда 200, признак ошибки
`ok: false` в JSON.

Проверка (тем же адресом, `action:"webhook-get"`):

```bash
curl -sS -X POST "<EXEC_URL>?route=admin" \
  -H "Content-Type: text/plain" \
  -d "{\"key\":\"$SECRET\",\"action\":\"webhook-get\"}"
```

Хорошо: `webhook.url` задан, `pending_update_count` маленький, нет
`last_error_message`.

Прямой вызов Bot API — если есть VPN/DPI до Telegram:

```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  --data-urlencode "url=<EXEC_URL>?route=telegram&key=$TELEGRAM_WEBHOOK_SECRET" \
  --data-urlencode "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
  --data-urlencode 'allowed_updates=["message","callback_query","my_chat_member"]'
```

Без `allowed_updates` Telegram сохранит прежний фильтр, а не поставит новый —
список здесь должен совпадать с `bot/http/telegram-admin.ts`.

## 4. Как это работает

```
Пользователь пишет боту (или жмёт inline-кнопку на /start)
  → Telegram делает POST на <EXEC_URL>?route=telegram&key=<секрет>
  → gas/entry.ts (doPost) → gas/router.ts → bot/http/telegram-webhook.ts
      сверяет секрет
      → команда (/start, /help, /reset, /about)? — ответ без записи в историю
      → иначе: история из Realtime Database (bot/{chat:tg:{chatId}}.json)
        → brain.answer()
        → пара вопрос/ответ в историю → sendMessage
  → Apps Script отвечает Telegram 200 (иначе приедет повтор)
```

История диалога живёт в Firebase Realtime Database (`/bot/chat:tg:{chatId}.json`,
TTL 24 часа в конверте `{value, expiresAt}`) — контекст сохраняется между
сообщениями; `/reset` очищает её сразу. Fail-open: без базы бот отвечает, просто
без контекста.

Один бот обслуживает неограниченное число чатов: ответ уходит в
`update.message.chat.id` — тот чат, откуда пришло сообщение.

## 5. Смена/снятие webhook

Перенести на другой URL или сменить секрет — просто вызвать setWebhook заново
(админ-маршрут из шага 3 или прямой вызов). Снять webhook можно только прямым
вызовом `deleteWebhook` — админ-маршрут его не делает:

```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/deleteWebhook"   # отключить
```

После смены `TELEGRAM_WEBHOOK_SECRET` в Script Properties перерегистрация
обязательна: иначе все запросы начнут получать 401/отказ.
