---
title: Порядок регистрации JS и карта владения
kind: reference
status: actual
audience: site-maintainer
last-reviewed: 2026-12-08
---

# Порядок регистрации JS и карта владения

Документ описывает, **в каком порядке инициализируются скрипты** каждой
страницы, кто владелец каждой секции (какие спец-скрипты ей нужны) и как
этот порядок связан с фазами гейта (`src/anim/gate.ts`). Компаньоны:

- `AGENTS.md` — двухшаговый вход home и конвенции;
- `src/anim/README.md` — словарь `data-*`-хуков → модули-владельцы;
- `docs/site/specs/splash.md` — архитектура заставки, инварианты сцены.

> Документ синхронизирован с текущим проектом. После переписывания
> site map синхронизировать §4 и §5 — они меняются вместе с разметкой.

---

## 0. Шпаргалка

- **home — два чанка.** Статический (`home.ts`: стили, замок скролла,
  заставка — всё без GSAP) и динамический (`home-boot.ts`: GSAP, шапка,
  меню, история, прелоадер). Причина — заставка должна стартовать раньше
  бандла с библиотеками: Vite сливает все `<script type="module">` одного
  HTML в один чанк (подробно — AGENTS.md).
- **Все остальные страницы — один статический чанк.**
- Чьи reveal'ы обслуживают секцию — таблица §5. Общий цикл reveal'ов
  (в горизонтальной истории) обходит НЕ-спец-секции сам.
- Точка разворачивания/закрытия — `cleanups[]`, pagehide (§7).

---

## 1. Как читать документ

1. **Порядок шагов §3–§4 = порядок вызовов в коде.** Сверка — по ссылкам
   на файлы; строка кода — истина, если разошлись.
2. «Владелец» — модуль `src/anim/`; «хук» — `data-*`-атрибут в разметке.
   Полный словарь хуков — `src/anim/README.md`.
3. **Стартовые состояния задаёт CSS** (`components/anim.css` под
   `@media (scripting: enabled)`), модули их снимают. Без JS страница
   видна целиком; порядок инициализации на это не влияет.
4. Фазы гейта (§2) — очередь: подписчик, вставший ДО открытия фазы,
   выполнится при её открытии; вставший ПОСЛЕ — сразу микротаском.
   Поэтому порядок импортов внутри `home-boot.ts` не критичен, а порядок
   _фаз_ критичен всегда.

---

## 2. Фазы гейта — когда что может стартовать

Главный источник — `src/anim/gate.ts` (порт `kit/gate.js`). На home
тремя фазами управляет сама страница; на внутренних страницах все фазы
открываются сразу в `common.ts`.

```text
site-ready ──→ splash-leave ──→ твины hero ──→ intro-done ──→ page-ready
                    │                              (unlock)
                    └── (позже) splash-done ──→ шапка fade 2.5s
```

| Фаза           | Кто открывает                                       | Момент                                   | Кто ждёт и что делает                                         |
| -------------- | --------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------- |
| `site-ready`   | `home-boot.ts` (после `initPreloader`)              | прелоадер собрал хэнд-офф и готов играть | заставка: не уходит раньше этой фазы                          |
| `splash-leave` | `anim/splash`                                       | начало сдвига оверлея вверх              | прелоадер: `tl.play(0)` — хэнд-офф hero                       |
| `splash-done`  | `anim/splash`                                       | оверлей снят                             | прелоадер: шапка fade (на заставке её нет — splash.md §4.4)   |
| `intro-start`  | `initPreloader`                                     | сразу при сборке (маркер старта)         | —                                                             |
| `intro-done`   | `unlockOnce()` в прелоадере (или reduced/skip-путь) | слова hero доехали                       | `menu-icon`: морф split → full; unlocking-цепочка ниже        |
| `page-ready`   | `unlockOnce()` (тот же момент)                      | —                                        | `menu.ts`: включает бургер (`data-menu-toggle` снят disabled) |

Внутренние страницы: `common.ts` открывает `intro-start` → `intro-done`
→ `page-ready` **сразу** (шапка приезжает fade 0.8 s), заставки и
прелоадера там нет.

---

## 3. Граф входа страниц

### 3.1 home (`index.html`)

```text
index.html
  ├─ inline-скрипт в <head> (до первой отрисовки)
  │    scrollRestoration manual + scrollTo(0,0);
  │    флаг сессии «splash-seen» → <html data-splash="skip">
  │    (?splash=1 — принудительный показ мимо флага)
  │
  ├─ home.ts ── статический чанк, БЕЗ GSAP
  │    ├─ ./styles (слои CSS + шрифты)
  │    ├─ css/pages/home.css, css/pages/splash.css
  │    ├─ setScrollLocked(true)                ← замок с первой строки
  │    ├─ startSplash()                        ← сцена на rAF, без GSAP
  │    └─ void import("./home-boot")           ← ДИНАМИЧЕСКИЙ чанк
  │         .catch → showHeroStatic() + замок снят   (аварийный путь)
  │
  └─ home-boot.ts
       ├─ import "./common"                    ← каркас, см. 3.2
       ├─ initPreloader({ onScrollUnlock })    ← владелец хэнд-оффа
       │      onScrollUnlock → (если не портрет: замок снят) → bootStory()
       ├─ markSiteReady()
       └─ [портрет 768–1024: интро приблизит ландшафт → startIntro()
           + startSplash() заново — notice-модуль держит скролл]

splash (rAF): сцена → splash-leave (сдвиг слоя вверх) → splash-done
                    │                                  │
                    ▼                                  ▼
       прелоадер: слова hero снизу            шапка fade (2.5 s)
       → тэглайн → мета → UNLOCK
                    │
                    ▼
       bootStory(): initHorizontalStory → цикл reveal'ов панелей
                    → work-hover → phone-scene → phone-screen → service-bg
                    → format-story → footer-reveal → safeRefresh
```

### 3.2 Ветки `common.ts` (внутри `import "./common"`)

```text
gsap.registerPlugin(ScrollTrigger, Observer, SplitText)
ScrollTrigger.config({ ignoreMobileResize: true })
aria-current по header-nav    ← до data-year
data-year подстановка
reduced?
  ├─ да:  Lenis НЕ создаётся (нативный скролл)
  └─ нет: createLenis({ startScrollLocked: page==="home" })
initTabletOrientationNotice() ← после Lenis: notice наследует замок
НЕ-home: markIntroStart/Done + markPageReady (+ шапка fade 0.8 s)
initFrom/ToUnderlines
initPageTransitions
initFullscreenMenu
[data-section='loading'] есть?
   ├─ да (home): setSplit() + onIntroDone → morphIntroToFull()
   └─ нет:       setFullState()
header → initHeaderTheme + initHeaderScrollProgress
         + initHeaderChapter (лейбл главы, тот же fan-out)
[DEV] window.__anim
pagehide → cleanups   ← только общий boot; page-скрипты имеют свой слушатель
```

Особенность home: иконка меню стартует в split-состоянии — предикат
смотрит на существование первой секции истории (`data-section='loading'`).
При переименовании первой секции этот предикат надо перевязать
(например, на `body.dataset.page === "home"`).

### 3.3 about / works / кейс — один чанк

```text
<page>.html
  └─ <page>.ts — один статический чанк
       ├─ ./styles → ./common          ← гейты открыты сразу (см. §2)
       ├─ css/pages/<page>.css
       ├─ (about) initHorizontalStory → initAboutHero → reveal-циклы
       │           → initScrollImageReveals (портрет) → safeRefresh
       ├─ (works) initWorksPage (см. §6)
       └─ (кейс)  initWorkDetailPage (см. §6)
```

---

## 4. Home: пошаговый порядок инициализации

Нумерация по времени, а не по чтению кода. Колонка «Ожидает» — критична:
переставлять шаги нельзя, пока не пересмотрены зависимости.

| Шаг | Что происходит                                                                                    | Владелец                       | Ожидает                      |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------------------- |
| 1   | inline-скрипт: сброс скролла, флаг `data-splash`                                                  | `<head>` (inline)              | ничего (до первой отрисовки) |
| 2   | стили, шрифты, замок скролла                                                                      | `home.ts` + `styles.ts`        | ничего                       |
| 3   | старт сцены заставки (rAF, без GSAP)                                                              | `anim/splash`                  | ничего, сцена самодостаточна |
| 4   | динамический import `home-boot.ts`                                                                | `home.ts`                      | загрузка чанка               |
| 5   | каркас (плагины, Lenis, меню, шапка-тема, переходы)                                               | `common.ts`                    | GSAP-бандл                   |
| 6   | сборка хэнд-оффа hero (SplitText по `data-name-line-text`)                                        | `initPreloader`                | шаг 5                        |
| 7   | открытие `site-ready` (заставке можно уходить)                                                    | `home-boot` (markSiteReady)    | шаг 6                        |
| 8   | портрет-гейт: 768–1024 portrait — всё отложено до ландшафта                                       | `home-boot`                    | —                            |
| 9   | сцена заставки доигрывает; `splash-leave` — оверлей уходит вверх                                  | `anim/splash`                  | `site-ready`                 |
| 10  | `tl.play(0)`: слова `data-name-line-text` снизу, тэглайн, мета                                    | `initPreloader`                | `splash-leave`               |
| 11  | `splash-done`: шапка fade 2.5 s (заставка снята)                                                  | `initPreloader` (onSplashDone) | `splash-leave`               |
| 12  | UNLOCK: finalizeDom (headerBg → forge) + `intro-done` + `page-ready` + замок снят → `bootStory()` | `initPreloader`                | шаг 10 (по длине nameTl)     |
| 13  | пин истории + служебные панели (см. §5)                                                           | `bootStory`                    | шаг 12                       |

Reduced-motion: шаги 8–13 сжаты — `initPreloader` идёт по skip-ветке
(`finalizeDom` + гейты + разблокировка сразу), сцены нет.

Аварийный путь (чанк не пришёл): `home.ts` → `showHeroStatic()` +
`setScrollLocked(false)` — снимает стартовые скрытия hero/шапки;
reveal-модули в этом сценарии не заводятся вовсе. Селекторы fallback —
`anim/hero-fallback.ts`: меняя hero-секцию, обновить их подбор.

---

## 5. Секции ↔ спец-скрипты (главный справочник)

Формат: панель горизонтальной истории или секция отдельной страницы.
Флаг ⚠ — секция нестандартная: инициализатор не из общего цикла, или их
больше одного. «Общий цикл» = `initScrollLineReveals`; картинки — общий
`initScrollImageReveals`.

### home (горизонтальная история, `data-horizontal-story`)

| Секция                          | Спец-скрипты                                                                   | Когда стартует                                                                                                                                                                                                            | Ключевые хуки                                                                                                                                                                                                                                                   | Примечание                                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. `loading` (hero + прелоадер) | ⚠ `preloader.ts`                                                               | по `splash-leave`                                                                                                                                                                                                         | `data-name-line-text` ×3, `data-loading-tagline`, `data-hero-meta`                                                                                                                                                                                              | общий цикл reveal'ов секцию **скипает** (`if panel.dataset.section === "loading" continue`); header-bg: `transparent` → `finalizeDom` переписывает на `forge` |
| 2. `home-works`                 | ⚠ `work-hover.ts` (в дополнение к циклу)                                       | строка списка — reveal по `containerAnimation «left 80%»`; hover-логика — при армировании                                                                                                                                 | `data-work-list`, `-item-index`, `-item-text-wrap`, `-item-arrow`, `data-work-line`, `-hover-line`, `data-work-preview`, `-placeholder`, `data-work-image`                                                                                                      | стартовое скрытие списка — CSS в home.css (scripting)                                                                                                         |
| 3. `home-services`              | ⚠ **три**: `phone-scene.ts` + `phone-screen.ts` + `service-bg.ts` + общий цикл | сцена телефона: линия входа `«left 75%»` (интро + наклон + часы); экран-демка: клик «Передать показания» (phone-screen.ts), рестор значений по линии ухода; фон карточек: hover (десктоп) / скролл (мобайл)               | `data-phone-scene` и слои `-stage/-rig/-float/-phone/-shadow…`, `data-phone-clock`; `data-ps-submit`, `data-ps-value-electric/-water`, `data-ps-delta-electric/-water`, `data-ps-state`; `data-service-item`, `data-service-bg-reveal`, `data-service-bg-media` | телефон — своя линия входа отдельно от reveal'ов текста; демка экрана живёт от тех же линий (клики всегда, рестор — уход сцены)                               |
| 4. `home-formats`               | ⚠ **три**: `format-story.ts` + `image-reveal.ts` (общий) + общий цикл          | общий цикл — `containerAnimation «left 80%»`; мобильная сцена — sticky-заголовок с изображением + scrub описания (`«top top»` → `«bottom bottom»`); image-reveal — `containerAnimation «left 80%»` (шторка слева-направо) | `data-format-item`, `data-format-desc`, `data-reveal-image-shell`/`-overlay`/`data-reveal-image`                                                                                                                                                                | один `.format-media` на всех брейкпоинтах; мобильный слот 4:5, десктоп тянет его по кадру; выравнивание рядов — subgrid (фолбэк flex)                         |
| 5. `home-faq`                   | — общий цикл                                                                   | `«left 80%»`                                                                                                                                                                                                              | `data-reveal-line`                                                                                                                                                                                                                                              |                                                                                                                                                               |
| 6. `home-footer` (футер)        | ⚠ `footer-reveal.ts` + общий цикл                                              | footer-where: `«left 100%»` через `data-reveal-horizontal-start` (раньше дефолт 80 %); слова «Связаться» + контакт — в хвост слов                                                                                         | `data-reveal-line` (footer-where), `data-char-line-heading`, `data-name-line-text`, `data-footer-contact`, ручные маски `data-line`                                                                                                                             | футер — кадр истории; внутри `main` роли contentinfo нет, задаётся `role="contentinfo"`                                                                       |

На home image-reveal есть — один вызов `initScrollImageReveals` на секции
home-formats: слоты будущего изображения главы 04
(`data-reveal-image-shell` в карточках). Слоты work-preview/service-bg
остаются у своих владельцев (см. выше).

### about (горизонтальная история)

| Секция            | Спец-скрипты                                                                         | Когда стартует                                                                                                                   | Ключевые хуки                                                                                                                                                                    | Примечание                                                                   |
| ----------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1. `about-hero`   | ⚠ `about-hero.ts` (первый кадр: имя + био), портрет — `image-reveal.ts` (общий)      | по загрузке, сразу (гейты уже открыты); портрет — по `containerAnimation`, первый кадр раскрывается сразу (`container-start.ts`) | `data-name-heading` + `data-name-line-text` («Covskiy»), `data-reveal-line` ×4 (label, затем интро и две колонки био параллельно — parallelBlocks), shell/overlay/image портрета | формулу хвоста label не менять по одному числу (about-hero.ts, шапка модуля) |
| 2. `about-career` | — НЕТ reveal'ов (осознанное решение: маскам в семантическую таблицу садиться некуда) | —                                                                                                                                | `<table>` без хуков                                                                                                                                                              | Единственная панель без JS-инициализации                                     |
| 3. `about-footer` | ⚠ `footer-reveal.ts` + общий цикл                                                    | footer-where — `data-reveal-horizontal-start=«left 100%»`; вертикальный фолбэк `«top 95%»`                                       | как у home-footer                                                                                                                                                                | дублирует home-footer по поведению                                           |

Image-reveal на about: один вызов `initScrollImageReveals(document.body)`
— портрет hero; новые картинки подхватываются им же.

### works.html (вертикальный документ, истории нет)

| Секция         | Спец-скрипты                                                                                     | Когда стартует                            | Примечание                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `works`        | ⚠ `works.ts → initWorksPage` (два хозяина в одном: каскад по загрузке + виртуальный драйв трека) | каскад — сразу; драйв — слушает wheel/тач | ScrollTrigger-стартов НЕТ: драйв не создаёт скролла, привязываться не к чему — поэтому reveal'ы секции сняты, играет каскад |
| `works-footer` | общий цикл + `footer-reveal.ts`                                                                  | `«top 95%»` вертикально                   | обычный вертикальный футер                                                                                                  |

### works/<case>.html (кейс: meter-reading, print-pipeline, this-site)

| Секция                   | Спец-скрипты                                                   | Когда стартует | Примечание                                                                                                                                                                               |
| ------------------------ | -------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-work-detail-panel` | ⚠ `works-detail.ts`: reveal-таймлайн загрузки страницы целиком | по загрузке    | секция скроллится **внутри** (`data-lenis-prevent`); смена фигур галереи — CSS sticky-stack (без JS); разметка сгенерирована `scripts/gen-works.mjs`, данные — `scripts/works-data.json` |

### Прочие

- `dev/palette.html` → `palette.ts` — dev-страница свотчей, вне
  прод-навигации; расписывать не требуется.

---

## 6. Отклонения от «обычного» порядка — сводка

1. **home против всех**: двойной чанк, сцена до GSAP, гейты играют
   через прелоадер, шапка приезжает позже всех.
2. **Внутренние страницы**: гейты открыты сразу, шапка fade 0.8 s,
   история и модули стартуют синхронно с boot.
3. **works**: reveal-циклы заменены каскадом по загрузке (драйв трека
   не скроллит страницу).
4. **Кейс**: скролл у страницы внутренний; Lenis его не перехватывает
   (`data-lenis-prevent`).
5. **Первый кадр истории ≠ reveal по scroll**: обязательно либо спец-скрипт
   (loading/about-hero), либо страховка `container-start.ts` (первый кадр
   уже на линии старта — CA-триггер сам не выстрелит, раскрываем сразу).

---

## 7. Teardown — протокол pagehide / bfcache

Каждый инициализатор возвращает `() => void`; page-скрипт собирает их в
`cleanups[]` и прогоняет на `pagehide`, **кроме** возврата из bfcache
(`e.persisted` — состояние не трогает: страница оживает как была).
Структура:

```text
home:        splash stop (pagehide в home.ts) + common-cleanups + home-boot-cleanups
внутренние:  common-cleanups + <page>.ts cleanups
             (pagehide-сброс шторки transition.ts — безусловно, сам модуль)
```

`initPreloader` / splash-модули имеют свои watchdog и reset-пути
(повторный визит в сессии — `data-splash="skip"` оверлей скрыт ещё в
inline-скрипте) — контракт в `docs/site/specs/splash.md`.

---

## 8. Рецепт правки: замена/перемещение слайда

Чек-лист при замене секции в `site map`:

1. **Разметка**: носители хуков (см. колонку «Ключевые хуки» §5) едут
   вместе с секцией; `data-horizontal-panel` и `data-section` не терять.
2. **data-header-\***: тема секции (bg/text/border) — под её фон.
   Трюк «transparent → (finalizeDom) непрозрачный» существует только
   у hero-прелоадера на home.
3. **Спец-скрипты boot**: если секция получает собственный
   инициализатор как первый кадр — не забыть скип в общем цикле
   reveal'ов (`home-boot.ts`), и наоборот.
4. **Стартовые скрытия** (`components/anim.css`): хуки уехавшей секции
   чистить; `[data-name-line-text]`, `[data-reveal-line]`,
   `[data-reveal-image]` — общие, их не трогать.
5. **Аварийный fallback** (только home): селекторы в
   `anim/hero-fallback.ts` — пополнить `show()` новыми хуками, убрать
   уехавшие.
6. **Предикат меню-иконки** в `common.ts` — при переименовании первой
   секции home перевязать (сейчас ищет `data-section='loading'`).
7. **Словарь хуков** `src/anim/README.md` + таблица §5 — обновить вместе
   с разметкой. Коммит этого рецепта становится примером для §8.

---

## 9. Связные документы

- `AGENTS.md` — конвенции входа страниц и CSS.
- `src/anim/README.md` — словарь хуков и модулей.
- `docs/site/specs/splash.md` — контракт фаз и инвариантов заставки.
- `docs/site/assets.md` — подготовка и экспорт изображений.
- `docs/site/known-issues/ca-trigger-jump.md` — известная грабля с CA-триггером.
