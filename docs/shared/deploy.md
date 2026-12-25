---
title: Деплой — GitHub → Vercel → Telegram webhook
kind: how-to
status: actual
audience: owner
last-reviewed: 2026-12-08
---

# Деплой: GitHub → Vercel → Telegram webhook

Пошагово от нуля до работающего продакшена. Команды — из корня проекта.

## 0. Предпосылки

- Аккаунты [GitHub](https://github.com) и [Vercel](https://vercel.com) (Hobby-план бесплатен).
- Node.js 20+ локально.

## 1. Репозиторий на GitHub

```bash
git init -b main                # если репо ещё не инициализирован
git add .
git commit -m "initial: vite mpa + vercel function (webchat + telegram bot)"
```

Создать репо и запушить — либо на github.com вручную (New repository → … →
`git remote add origin …` → `git push -u origin main`), либо через GitHub CLI:

```bash
gh repo create covskiy-folio --private --source=. --push
```

## 2. Проект на Vercel

```bash
npx vercel login                # авторизация через браузер
```

Дальше — рекомендуемый путь (автодеплой на каждый push):

1. [vercel.com/new](https://vercel.com/new) → Import Git Repository → выбрать `covskiy-folio`.
2. Framework Preset определится сам (**Vite**), Build Command `npm run build`
   (`tsc --noEmit && vite build`), Output `dist`.
3. **Deploy** — первый деплой можно сделать сразу, переменные добавим следом.

Альтернатива без дашборда: `npx vercel link` → `npx vercel --prod`.

## 3. Переменные окружения

На Vercel (Project → Settings → Environment Variables) или через CLI:

```bash
# Слот 1 — Cloudflare Workers AI (OpenAI-совместимый /ai/v1)
npx vercel env add LLM_1_ID production           # cloudflare
npx vercel env add LLM_1_BASE_URL production     # https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1
npx vercel env add LLM_1_API_KEY production      # API token с доступом к Workers AI
npx vercel env add LLM_1_MODEL production        # @cf/meta/llama-3.1-8b-instruct (сверять каталог)
# Слот 2 — запасной OpenAI-совместимый endpoint (опционально)
npx vercel env add LLM_2_ID production           # backup
npx vercel env add LLM_2_BASE_URL production     # https://api.groq.com/openai/v1
npx vercel env add LLM_2_API_KEY production
npx vercel env add LLM_2_MODEL production        # llama-3.3-70b-versatile
npx vercel env add TELEGRAM_BOT_TOKEN production  # токен от @BotFather
npx vercel env add TELEGRAM_WEBHOOK_SECRET production
```

Базу Upstash Redis удобнее создать через Vercel Marketplace (Project → Storage →
Create Database → Upstash Redis, план Free): интеграция сама инжектит пять
переменных `KV_*` / `REDIS_URL` во все окружения — добавлять ничего руками не
нужно, store.ts берёт из них пару `KV_REST_API_URL/TOKEN`. Если база создана
напрямую на upstash.com — добавь пару `UPSTASH_REDIS_REST_URL/TOKEN` командами
`vercel env add` выше (код понимает оба семейства, приоритет у `UPSTASH_*`).
Без Redis бот работает, но без памяти диалога (stateless, fail-open).

После добавления переменных сделай **Redeploy** (Deployments → ⋯ → Redeploy),
чтобы они попали в работающую функцию.

> Env запекается в деплой: любые правки переменных (дашборд или CLI) требуют
> Redeploy. `.env.local` наверх **не синхронизируется** — значения задаются
> дашбордом или `vercel env add`; `vercel env pull` работает только в обратную
> сторону и перезаписывает файл.

> Секретные значения не должны попадать в git: в репозитории только `.env.example`.

## 4. Webhook Telegram

После деплоя у проекта есть URL вида `https://covskiy-folio.vercel.app`.
Регистрируем webhook через админ-маршрут на Vercel — прямого доступа к
api.telegram.org не нужно (у части провайдеров он заблокирован):

```bash
curl -X POST https://covskiy-folio.vercel.app/api/telegram-setup \
  -H "x-telegram-bot-api-secret-token: $TELEGRAM_WEBHOOK_SECRET"
# {"ok":true,"result":true,"description":"Webhook was set"}
```

Маршрут сам подставит `url` вебхука (из origin запроса) и `secret_token`
(из env Vercel). Диагностика — тем же адресом методом GET (`getWebhookInfo`):
`url` задан, `last_error_message` отсутствует.

Альтернатива — прямые вызовы Bot API (нужен VPN/DPI до Telegram):
см. [telegram.md](../bot/telegram.md).

Подробности про бота — [telegram.md](../bot/telegram.md).

## 5. Проверка продакшена

- `https://<project>.vercel.app/` — открывается сайт; чат в правом нижнем углу
  отвечает (бейдж «офлайн-справка», если LLM ещё не настроен).
- `https://<project>.vercel.app/api/faq` (GET) →
  `{"ok":true,"service":"webchat","chips":[…]}` (chips — темы, помеченные
  `chip: true` в справке).
- Написать боту в Telegram `/start` → приветствие; вопрос → ответ.
- Логи функции: `npx vercel logs <deployment-url>` или дашборд → Observability.

## Тонкие настройки Vercel

`vercel.json` помимо трёх rewrites на `/api/bot` задаёт:

- `trailingSlash: false` — каноничный путь без завершающего слеша (иначе `/about.html` и `/about.html/` отдаются как дубли).
- `headers`:
  - `/(.*)` — `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`;
  - `/assets/(.*)` — `public, max-age=31536000, immutable` (ассеты Vite хешируются);
  - `/images/(.*)` и `/favicon.svg` — `public, max-age=3600` (файлы из `public/` без хеша, `immutable` им нельзя);
  - `/assets/portrait-hero-(.*)` и `/assets/portrait-about-(.*)` — `X-Robots-Tag: noimageindex, noindex`;
  - `/about.html`, `/works.html`, `/works/(.*)`, `/404.html` — `X-Robots-Tag: noindex, nofollow`.
- CSP пока не включаем: в HTML есть инлайн-`<script>` и инлайн-`style=`, плюс GSAP ставит инлайн-стили.

`public/robots.txt` (попадает в `dist/` при сборке): `Allow: /`, `Disallow: /api/`,
`Disallow: /assets/portrait-hero-`, `Disallow: /assets/portrait-about-`.
**Не** закрываем неглавные HTML в `robots.txt`: по документации Google и Яндекса
краулер тогда не загрузит страницу и не увидит на ней `noindex`, а URL всё равно
может появиться в выдаче по внешним ссылкам. Двойная защита (`meta name="robots"`
в `<head>` + `X-Robots-Tag`) нужна, чтобы запрет работал и на другой статике,
не только на Vercel. На главной стоит `<meta name="robots" content="noimageindex, max-image-preview: none">`:
главная индексируется, но её изображения — нет.

`404.html` в корне `dist/` Vercel подхватывает **автоматически** и отдаёт со
статусом `404` для всех путей, не совпавших с файлом и не начинающихся с `/api`.
Редирект на `/404.html` дал бы `308`, а rewrite — `200` (soft 404), поэтому
ничего дополнительного в `vercel.json` для 404 не требуется.

Проверка после деплоя:

```bash
curl -I https://covskiy-folio.vercel.app/                      # 200, без x-robots-tag
curl -I https://covskiy-folio.vercel.app/about.html            # x-robots-tag: noindex, nofollow
curl -I https://covskiy-folio.vercel.app/assets/portrait-hero-720-*.webp
# x-robots-tag: noimageindex, noindex + cache-control: immutable
curl -I https://covskiy-folio.vercel.app/does-not-exist        # 404, наша страница
curl https://covskiy-folio.vercel.app/robots.txt
```

Vercel сам ставит `x-robots-tag: noindex` на preview и сгенерированные
production-URL; наши правила этот заголовок не снимают. Когда страницы будут
готовы к публикации, снять запрет можно, убрав `meta` и соответствующие правила
`X-Robots-Tag` (и обновив `robots.txt`, если меняется статус портретов).

## Обычный цикл разработки

```bash
git add . && git commit -m "…" && git push
# → Vercel собирает и деплоит автоматически; PR'ы получают preview-URL
```

Обновил справку в `bot/brain/knowledge.json` (или промт в `bot/brain/prompts/*.md`) — просто
пуш: сайт и бот отвечают по-новому.

## Если что-то не так

| Симптом                                        | Где смотреть                                                                                                            |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 401 на webhook                                 | совпадает ли `TELEGRAM_WEBHOOK_SECRET` с secret_token в setWebhook                                                      |
| 500 на /api/* (`ERR_MODULE_NOT_FOUND` в логах) | забыли `.js` в относительном импорте `api/`/`bot/` (см. «Грабли платформы» в [architecture.md](../bot/architecture.md)) |
| TS2688 в логах сборки                          | шум транслятора Vercel (transpile-only) — на работу не влияет                                                           |
| Бот молчит                                     | `GET /api/telegram-setup` → `last_error_message`; логи функции в дашборде                                               |
| Чат отвечает «офлайн-справка»                  | env `LLM_*` заданы? redeploy после добавления? endpoint доступен?                                                       |
| Сборка упала                                   | вкладка Build в Vercel: локально повторяется `npm run build && npm run typecheck`                                       |
