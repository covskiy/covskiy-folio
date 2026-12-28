---
title: Деплой — GitHub → Firebase Hosting + Apps Script → Telegram webhook
kind: how-to
status: actual
audience: owner
last-reviewed: 2026-12-28
---

# Деплой: GitHub → Firebase Hosting + Apps Script → Telegram webhook

Пошагово от нуля до работающего продакшена. Команды — из корня проекта.

Две независимые половины:

- **Статика** (`dist/`) — Firebase Hosting, проект `covskiy-folio`, публикует
  GitHub Action `.github/workflows/deploy-hosting.yml`.
- **Бэкенд** (веб-справка, Telegram-бот, хранилище) — веб-приложение Google Apps
  Script `covskiy-folio-bot` + Realtime Database в том же проекте Firebase.

## 0. Предпосылки

- Аккаунты [GitHub](https://github.com) и [Google](https://accounts.google.com)
  (Firebase тариф Spark, Apps Script бесплатный аккаунт).
- Node.js 20+ локально; `firebase-tools` для ручных операций с хостингом;
  `@google/clasp` 3.4.1 для выкладки Apps Script.
- Домен `covskiy.ru` (DNS у reg.ru) привязан к Firebase Hosting; `www.covskiy.ru`
  перенаправляет на apex (301, настраивается в консоли Firebase).

## 1. Репозиторий и GitHub

```bash
git init -b main                # если репо ещё не инициализирован
git add .
git commit -m "feat: сайт и бот на Firebase Hosting + Apps Script"
```

Создать репо и запушить — на github.com вручную (`git remote add origin …` →
`git push -u origin main`) или через GitHub CLI.

Переменные репозитория (Settings → Secrets and variables → Actions):

| Имя                                      | Тип        | Что это                                                                              |
| ---------------------------------------- | ---------- | ------------------------------------------------------------------------------------ |
| `FIREBASE_SERVICE_ACCOUNT_COVSKIY_FOLIO` | секрет     | ключ сервис-аккаунта с ролями Hosting Admin, API Keys Viewer, Service Usage Consumer |
| `VITE_BOT_ENDPOINT`                      | переменная | URL `/exec` рабочего деплоя Apps Script, запекается в статику на сборке              |

URL деплоя не тайна, поэтому `VITE_BOT_ENDPOINT` — обычная переменная, не секрет.

## 2. Статика: Firebase Hosting

Конфиг — `firebase.json`, проект — `.firebaserc` (`covskiy-folio`):

- `public: dist`, `trailingSlash: false`;
- редиректы `/about` → `/about.html` и `/works` → `/works.html` (308);
- заголовки кэша, безопасности и `X-Robots-Tag` (см. «Тонкие настройки» ниже);
- `404.html` подхватывается Hosting автоматически и отдаётся со статусом 404;
- HSTS Hosting ставит сам (`max-age=31556926; includeSubDomains; preload`),
  в конфиге его нет.

Локальная проверка без деплоя: `firebase emulators:start --only hosting`.

GitHub Action `.github/workflows/deploy-hosting.yml`:

- push в `main` → `npm ci` → `npm run build` с
  `env: VITE_BOT_ENDPOINT: ${{ vars.VITE_BOT_ENDPOINT }}` → публикация канала
  `live`;
- `pull_request` в `main` → preview-канал (`pr<номер>-<ветка>`), живёт 7 дней,
  URL пишется в check и комментарием в PR.

Свой домен и SSL добавляются в консоли Firebase (Hosting → Add custom domain);
CAA должен разрешать `pki.goog` и `letsencrypt.org`. Preview-канал серверно
помечает `X-Robots-Tag: noindex`.

## 3. Бэкенд: Google Apps Script

Исходники — `gas/` (`entry.ts`, `router.ts`, `fetch.ts`, `shims.ts`, `env.ts`,
`content.ts`, `appsscript.json`, `build.config.ts`), ядро — `bot/`.
Точка входа веб-приложения — `doGet`/`doPost`, один URL `/exec`, маршрут
выбирается по `?route=`:

| Запрос                                                    | Маршрут    | Что делает                                       | Защита        |
| --------------------------------------------------------- | ---------- | ------------------------------------------------ | ------------- |
| GET `/exec`                                               | `web`      | бутстрап: чипсы и текст помощи                   | —             |
| POST `/exec`, `text/plain`, `{text, history}`             | `web`      | ответ «мозга»                                    | общий счётчик |
| POST `/exec?route=telegram&key=<TELEGRAM_WEBHOOK_SECRET>` | `telegram` | апдейт бота                                      | ключ в URL    |
| POST `/exec?route=admin`, `{key, action}`                 | `admin`    | `health`, `prompt`, `webhook-get`, `webhook-set` | ключ в теле   |
| прочее                                                    | —          | 404 JSON                                         | —             |

**Код HTTP-ответа Apps Script не передаёт:** браузер всегда видит 200, признак
ошибки — поле `ok: false` в JSON. POST от браузера — только `text/plain`
(preflight `OPTIONS` не обслуживается).

### 3.1 Скрипт, `.clasp.json` и сборка

Рабочий standalone-скрипт `covskiy-folio-bot`:

- scriptId `1fdUWxUNyENIOyMPlbCMtLVge6QrK7fHbbIejnKboTE7ZzG9u_5XELmz6`;
- `.clasp.json` лежит **в корне репозитория**, `rootDir: ".gas-dist"`;
- `clasp` 3.4.1 запускать из каноничного пути `C:/IT/merge/covskiy-folio`
  (регистр `C:\it\...` ломает проверку symlink в `clasp create`);
- скрипт без GCP-проекта: `clasp logs` и запуск `scripts.run` через API не
  работают, логи Executions смотреть в редакторе Apps Script.

Сборка: `npm run bot:build` (`vite build --config gas/build.config.ts` +
`node scripts/check-gas-bundle.mjs`) собирает `.gas-dist/Code.js` и копирует
`gas/appsscript.json`. Контент (`knowledge.json`, `prompts/*.md`) вшивается в
бандл — отдельной загрузки файлов нет.

Выкладка (из корня):

```bash
npm run bot:build
npx @google/clasp push --force                 # манифест меняется → --force обязателен
npx @google/clasp list-deployments             # найти текущий deploymentId
npx @google/clasp create-deployment --versionNumber N --description "…"
# либо обновить существующий деплой, не меняя URL:
# npx @google/clasp update-deployment <deploymentId> --versionNumber N
```

`clasp push` обновляет код скрипта, но **не меняет working-деплой**: нужно
явно создать или обновить деплой. При создании нового деплоя его ID (а значит
и URL `/exec`) меняется — обнови `VITE_BOT_ENDPOINT` в репозитории и выпусти
статику заново.

### 3.2 Script Properties и база

Настройки задаются в редакторе Apps Script (Project Settings → Script
Properties), **не** в хостинге:

| Свойство                  | Назначение                                                             |
| ------------------------- | ---------------------------------------------------------------------- |
| `TELEGRAM_BOT_TOKEN`      | токен от @BotFather                                                    |
| `TELEGRAM_WEBHOOK_SECRET` | секрет URL вебхука и админ-запросов                                    |
| `RTDB_URL`                | `https://covskiy-folio-default-rtdb.europe-west1.firebasedatabase.app` |
| `LLM_1_BASE_URL`          | база OpenAI-совместимого API первого слота                             |
| `LLM_1_MODEL`             | имя модели                                                             |
| `LLM_1_API_KEY`           | ключ первого слота                                                     |
| `WEB_LLM_LIMIT_PER_HOUR`  | `20` — часовой порог нейросети веб-справки                             |
| `WEB_LIMIT_PER_DAY`       | `1500` — суточный предохранитель                                       |

Остальные параметры (таймауты, `HISTORY_*`, `LOG_LEVEL`, …) по умолчанию в
`bot/config.ts`; полный список — [env.md](env.md) и `.env.example`.

Rules Realtime Database закрыты (`{".read": false, ".write": false}`): из Apps
Script ходят серверным OAuth-токеном со скоупом `firebase.database`. Ключи —
`/bot/{key}.json` (плоские, прежние имена `chat:tg:*`, `tg:seen:*`, `rate:*`),
срок жизни лежит в конверте `{value, expiresAt}`. Протухшее удаляется при
чтении, остальное чистит суточный триггер `cleanup`; триггер ставится один раз
вручную из редактора Apps Script функцией `installTriggers` (программно через
`clasp` недоступно). Без `RTDB_URL` скрипт работает fail-open, без истории.

## 4. Webhook Telegram

После рабочего деплоя зарегистрируй вебхук через админ-маршрут: запрос к
`script.google.com` уходит с машины, а Bot API вызывает сам Apps Script
(прямой доступ к `api.telegram.org` из локальной сети обычно заблокирован).

```bash
# из корня репозитория; секрет читается из .env.local и не печатается
SECRET=$(sed -n 's/^TELEGRAM_WEBHOOK_SECRET=//p' .env.local | head -n1 | sed -e 's/\r$//' -e 's/^"//' -e 's/"$//')

# регистрация (action = webhook-set)
curl -sS -X POST "<URL_ДЕПЛОЯ>/exec?route=admin" \
  -H "Content-Type: text/plain" \
  -d "{\"key\":\"$SECRET\",\"action\":\"webhook-set\"}"

# диагностика (action = webhook-get)
curl -sS -X POST "<URL_ДЕПЛОЯ>/exec?route=admin" \
  -H "Content-Type: text/plain" \
  -d "{\"key\":\"$SECRET\",\"action\":\"webhook-get\"}"
```

Проверка: в ответе `webhook.url` = `<URL_ДЕПЛОЯ>/exec?route=telegram&key=***`,
`pending_update_count` маленький, `last_error_message` отсутствует. Подробности
и варианты — [telegram-webhook-runbook.md](../bot/telegram-webhook-runbook.md).

## 5. Проверка продакшена

- `https://covskiy.ru/` — сайт открывается; «Нейросправка» появляется только
  после клика по приглашению, ответ приходит с `/exec`.
- `GET <URL_ДЕПЛОЯ>/exec` → `{"ok":true,"service":"webchat","chips":[…],"help":"…"}`.
- `POST <URL_ДЕПЛОЯ>/exec` (`text/plain`, `{"text":"как связаться","history":[]}`)
  → `{"ok":true,"text":"…","mode":"llm"|"dumb"}`.
- `POST <URL_ДЕПЛОЯ>/exec?route=admin` с `action:"health"` → `llm`, `redis`
  (RTDB), `telegram`.
- Написать боту `/start` → приветствие; вопрос → ответ.
- Логи: редактор Apps Script → Executions (`clasp logs` не работает);
  при необходимости временно поставить `LOG_LEVEL=debug` в Script Properties.

## Тонкие настройки Firebase Hosting

`firebase.json` задаёт:

- `/**` — `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, `X-Frame-Options: DENY`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`,
  `Cache-Control: no-cache`;
- `/assets/**` — `public, max-age=31536000, immutable` (ассеты Vite хешируются);
- `/images/**` и `/favicon.svg` — `public, max-age=3600` (файлы из `public/`
  без хеша, `immutable` им нельзя);
- `/assets/portrait-hero-*` и `/assets/portrait-about-*` — `X-Robots-Tag:
  noimageindex, noindex`;
- `/about.html`, `/works.html`, `/works/**`, `/404.html` — `X-Robots-Tag:
  noindex, nofollow`.

Заголовки применяются из всех подходящих правил по порядку объявления; HSTS
Hosting ставит сам и перекрывает значение из конфига. CSP пока не включаем: в
HTML есть инлайн-`<script>` и инлайн-`style=`, плюс GSAP ставит инлайн-стили.

`public/robots.txt` (попадает в `dist/`): `Allow: /`, закрыты файлы портретов.
Путь `/api/` в `robots.txt` не закрыт — в проде его нет, а dev/e2e используют
same-origin `/api/faq`. **Не** закрываем неглавные HTML в `robots.txt`: краулер
тогда не загрузит страницу и не увидит `noindex`. Двойная защита (`meta
name="robots"` в `<head>` + `X-Robots-Tag`) нужна, чтобы запрет работал и на
другой статике, не только на Firebase. На главной стоит `<meta name="robots"
content="noimageindex, max-image-preview: none">`.

Проверка после деплоя:

```bash
curl -I https://covskiy.ru/                      # 200, без x-robots-tag
curl -I https://covskiy.ru/about.html            # x-robots-tag: noindex, nofollow
curl -I https://covskiy.ru/does-not-exist        # 404, наша страница
curl -I https://www.covskiy.ru/                  # 301 → https://covskiy.ru/
curl https://covskiy.ru/robots.txt
```

Когда страницы будут готовы к публикации, снять запрет можно, убрав `meta` и
соответствующие правила `X-Robots-Tag` (и обновив `robots.txt`, если меняется
статус портретов).

## Обычный цикл разработки

```bash
git add . && git commit -m "…" && git push
# → Action пересоберёт статику и выпустит live; PR получают preview-канал
```

Обновил справку (`bot/brain/knowledge.json`) или промт
(`bot/brain/prompts/*.md`)? Один `git push` статику **не** обновит: контент
вшит в Apps Script. Нужно `npm run bot:build` → `clasp push --force` → обновить
рабочий деплой (`clasp create-deployment` / `update-deployment`), а при смене
URL деплоя — поправить `VITE_BOT_ENDPOINT` и выпустить статику.

Правка Script Properties (пороги, LLM, секреты) применяется без нового деплоя
Apps Script, на следующем исполнении.

## Если что-то не так

| Симптом                               | Где смотреть                                                                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Сайт открывается, справка не отвечает | `VITE_BOT_ENDPOINT` в vars репозитория и в бандле (`src/chat/chat-api.ts`); URL рабочего деплоя Apps Script |
| 401 / `ok:false` на вебхуке           | совпадает ли `key` в URL с `TELEGRAM_WEBHOOK_SECRET` в Script Properties                                    |
| `ok:false` на `/exec`                 | HTTP-код всегда 200 — смотреть поле `ok` и `error` в JSON, логи Executions                                  |
| Бот молчит                            | `action:"webhook-get"` → `last_error_message`; логи Executions                                              |
| Чат отвечает «офлайн-справка»         | `action:"health"` → `llm`; свойства `LLM_1_*` заданы?                                                       |
| Бот не помнит контекст                | `RTDB_URL` задан? `action:"health"` → `redis`; warn-логи `[store]`                                          |
| Сборка упала                          | `npm run build && npm run typecheck && npm run bot:build` локально; лог шага сборки в Action                |
