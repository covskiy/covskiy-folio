# src/anim — анимационные модули (Фаза 3)

Порты kit-модулей эталона (`reference/src/js/kit/`): семантика, параметры
и протокол cleanup — оттуда; имена — свои. Правила чтения эталона — в
TODO.md («Как читать kit-модули эталона»), карта значений словами —
`reference/info/notes/animations.md`.

## Конвенции

- **`data-*` — JS-хуки**, классы — только стили (AGENTS.md). Словарь
  хуков — таблица ниже; точный контракт модуля — в его шапке.
- **Стартовые состояния задаёт CSS, не JS.** Всё стартовое скрытие живёт
  в `src/css/components/anim.css` внутри `@media (scripting: enabled)`:
  JS выключен — страница целиком видима (правило Фазы 3), JS включён —
  контент спрятан до старта модулей (нет FOUC). Модули снимают состояние
  атрибутами (`data-line-ready`) и `gsap.set`.
- **reduced-motion гейтит весь вход анимаций**: каждый модуль ветвится
  через `prefersReducedMotion()` (motion.ts) — мгновенный показ, ноль
  твинов; Lenis под reduce не создаётся вовсе.
- **Teardown**: каждый инициализатор возвращает `() => void`; page-скрипт
  собирает их в `cleanups[]`, `pagehide` без `persisted` прогоняет все
  (bfcache-протокол: возврат по bfcache состояние не трогает). GSAP-
  модули убирают твины и matchMedia, SplitType — сплиты, стейт-машины —
  слушатели и dataset.
- **Параметры не менять по одному**: duration/stagger/ease сняты с
  оригинала один в один; часть значений связана формулами.

## Словарь data-*

| Хук                 | Где                     | Владелец                                                   |
| ------------------- | ----------------------- | ---------------------------------------------------------- |
| `data-intro-header` | `<header>` всех страниц | common.ts — fade 0.8s (на home с шага 3 — прелоадер, 2.5s) |
| `data-line-ready`   | состояние, ставит JS    | CSS-правило снимает opacity (anim.css)                     |
| `data-year`         | год в hero/футере       | common.ts                                                  |

Таблица растёт вместе с шагами 2–5.

## Модули

- `motion.ts` — prefersReducedMotion, mobileScale (0.86 < 768px)
- `gate.ts` — три фазы интро: intro-start → intro-done → page-ready
- `scroll-lock.ts` — overflow-замок html/body + pub/sub
- `lenis.ts` — createLenis (autoRaf + ScrollTrigger.update), safeRefresh
