# constant-folio

Личное портфолио. Vite + TypeScript + GSAP, пишется с нуля.

## Структура

- `*.html` в корне — страницы MPA (корень = URL-структура); логика и стили —
  в `src/`: общий boot `src/pages/common.ts`, page-модули `src/pages/*.ts`,
  слоёный CSS в `src/css/` (reset → tokens → base → components → pages).
- `reference/` — статичный слепок rebuild-а khanhnguyen.design
  (разметка + исходники JS/CSS) как эталон для нейросети и сверки приёмов.

## Правила

- `reference/` — **только чтение**: не редактировать и ничего из неё не
  импортировать. В сборку она не попадает (`tsconfig` включает только `src`),
  в git не коммитится — это перестроенный чужой сайт, публиковать нельзя.
