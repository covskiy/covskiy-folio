# constant-folio

Личное портфолио: Vite 8 + TypeScript + GSAP, без CMS и фреймворка. Один
репозиторий работает из WSL и из Windows; зависимости ставятся отдельно в каждой
среде (`node_modules` привязан к платформе).

## Структура

- `index.html`, `about.html`, `works.html`, `works/*.html` — страницы MPA.
  Корень каталога = URL, входы сборки собираются из файловой системы в
  `vite.config.ts`. `dev/*.html` — служебные страницы, в сборку не идут.
- `src/pages/styles.ts` — точка подключения стилей и шрифтов; `common.ts` —
  общий boot; `src/pages/<page>.ts` — логика страницы.
- `src/css/` — нативные каскадные слои `reset, constants, tokens, base,
components, pages`. Порядок объявлен в `layers.css`; классы — только для
  стилей, `data-*` — хуки для JS.
- `src/anim/` — анимационные модули; словарь хуков и конвенции —
  `src/anim/README.md`.
- `src/anim/splash/` — вступительная заставка главной: отдельный rAF-рантайм
  без GSAP и фиксированные данные сцены. Данные и геометрию не редактировать.
- `scripts/gen-works.mjs` + `scripts/works-data.json` — генератор страниц
  кейсов (`npm run gen:works`); сгенерированные `works/*.html` коммитятся.
- `docs/` — рабочие спецификации: `SPLASH.md`, `BOOT-ORDER.md`, `ASSETS.md`,
  `TESTING.md`, `CA-TRIGGER-JUMP.md`.
- `openpencil/` — исходники `.fig` и ТЗ на иллюстрации; `.agents/skills/` —
  локальные навыки агента.

## Правила

Рабочие правила — среда, команды, формат коммитов и жёсткие ограничения —
описаны в `AGENTS.md`.

## Команды

`npm run dev` · `npm run build` · `npm run typecheck` · `npm run lint` ·
`npm run format:check` · `npm run test` · `npm run test:e2e`.
