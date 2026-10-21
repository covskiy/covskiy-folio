# Lenis → ScrollSmoother — заметка анализа (не задача к исполнению)

> **Статус: артефакт анализа. К исполнению не готово, не запланировано и
> не согласовано.** Документ описывает, что было бы сломано при замене
> `lenis` на `ScrollSmoother` из GSAP, и почему на текущий момент
> замена выглядит невыгодной. Работы по нему не начинались, оценки
> сроков и объёма не даются.
>
> - Смежная задача (в работе, Шаги 2–3): [`SPLITTEXT-MIGRATION.md`](./SPLITTEXT-MIGRATION.md)
> - Журнал решений и грабли — `PROGRESS.md`
> - Инвентарь плагинов GSAP — `node_modules/gsap/` (версия 3.15.0)
>
> Метод анализа: официальные доки GSAP v3.15 (`gsap.com/docs/v3/Plugins/
ScrollSmoother/`), исходники `node_modules/gsap/src/ScrollSmoother.js`,
> разбор разметки и CSS проекта. Ничего в проекте не менялось.

---

## 1. Статус и условия пересмотра

Заметка лежит, пока держится хотя бы одно из условий:

1. `lenis` перестанет поддерживаться (последний релиз на момент анализа —
   1.3.26, пакет жив).
2. Понадобится `normalizeScroll` (прыжки адрес-бара на мобильных) или
   параллакс на `data-speed`/`data-lag`.
3. Решение по пин-истории потребует GSAP-родного скролла.

До срабатывания любого из условий — **не трогать**. Основание: замена
меняет модель скролла в самом важном механизме сайта (в проекте всё
скролл-скриптовое) ради ~5 KB и одной зависимости.

---

## 2. Предмет

`lenis@1.3.26` — плавный скролл. С 3.13 (апрель 2025) все плагины GSAP,
включая `ScrollSmoother`, стали бесплатными и лежат в уже подключённом
`gsap@3.15.0`. Формально — прямой дубликат.

---

## 3. Что стоит сейчас

Интеграция Lenis тонкая — намеренно:

| Файл                                 | Что делает                                                                                                                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/anim/lenis.ts`                  | `createLenis()`: `new Lenis({autoRaf:true})`, `lenis.on("scroll", ScrollTrigger.update)`, `stop()/start()`, `destroy()`; `safeRefresh()` — rAF-троттлинг `ScrollTrigger.refresh()` |
| `src/pages/common.ts`                | создание Lenis (не под `prefers-reduced-motion`), `onScrollLockChange(lenisApi.setScrollLocked)`, экспорт в `window.__anim` для отладки                                            |
| `src/anim/scroll-lock.ts`            | pub/sub замка: `overflow:hidden` на html/body + подписки; Lenis останавливается через подписчика                                                                                   |
| `src/anim/horizontal-story.ts:88`    | тач-свайп горизонтальной истории: `window.scrollBy(0, -self.deltaX)` — 1:1 с пальцем                                                                                               |
| `src/anim/works.ts:207`              | колесо трека works: `capture` + `stopPropagation`, чтобы Lenis не крутил страницу параллельно                                                                                      |
| `data-lenis-prevent` (кейс-страница) | внутренний скролл галереи без перехвата Lenis — нативная поддержка атрибута в Lenis 1.3+                                                                                           |

Ключевое свойство Lenis: он сглаживает **нативный** скролл (крутит
`window.scrollTo` сам), поэтому `window.scrollY` всегда совпадает с
видимой позицией контента. На этом стоят тема шапки и полоса прогресса
(`src/anim/header-theme.ts:95` — `window.scrollY / max`).

---

## 4. Что даёт ScrollSmoother

|                         |                                                                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Вес                     | `gsap/dist/ScrollSmoother.min.js` — 13.4 KB против `lenis/dist/lenis.min.js` — 18.7 KB (ScrollTrigger уже в бандле) → ~−5 KB, −1 зависимость |
| Связка со ScrollTrigger | встроенная: ручная `lenis.on("scroll", ScrollTrigger.update)` не нужна                                                                       |
| Блокировка скролла      | `paused(true)` — «пользователь не может даже тянуть скроллбар»                                                                               |
| Мобильный адрес-бар     | `normalizeScroll: true` — скролл в JS-потоке, адрес-бар не прыгает                                                                           |
| Параллакс               | `effects: true` + `data-speed` / `data-lag`                                                                                                  |
| API                     | `scrollTo()`, `scrollTop()`, `offset()`, `getVelocity()`                                                                                     |

---

## 5. Что придётся переделать

### 5.1 Прогресс и тема шапки (главное)

ScrollSmoother **transforms** контент: нативный скролл уезжает вперёд, а
картинка догоняет его за `smooth` (по умолчанию 0.8 с). Значит
`window.scrollY` начинает опережать видимую позицию → полоса прогресса
и перекраска шапки «уедут» вперёд. Под Lenis этого нет.

Чинится пересчётом от прогресса сглаживания, но это надо придумать и
проверить на всех четырёх страницах.

### 5.2 Разметка: контент-элемент

ScrollSmoother требует, чтобы весь скроллимый контент лежал в одном
элементе; обёртка (`position:fixed; overflow:hidden; height:100%`)
создаётся автоматически, а контенту плагин ставит
`overflow:visible; width:100%; boxSizing:border-box`.

Хорошая новость: все fixed-элементы проекта уже соседи контента
`.story` внутри `<body>` — их выносить за обёртку не нужно:

```html
<body>
  <header data-intro-header>            ← fixed (header.css:6)
  <dialog class="menu" data-menu>       ← fixed (menu.css:12)
  <div class="tablet-orientation-notice">← fixed (tablet-orientation-notice.css:10)
  <div class="splash" data-intro-splash> ← fixed (splash.css:26, home)
  <button class="splash-skip">           ← fixed (splash.css:102, home)
  <div class="story" …>                  ← контент
  <div class="page-transition">          ← fixed (transition.css:10)
</body>
```

По докам ScrollSmoother: «position: fixed should be outside the wrapper»
— здесь это выполняется по умолчанию.

Плохая новость: `content` надо указать **явно** — дефолт ScrollSmoother
берёт `_body.children[0]`, а у нас это `<header>` (капкан). Плюс
проверить, что `.story` терпит навязанный `width:100%` (у него
`padding-left` под рельс шапки, `panel.css:5`).

### 5.3 Тач 1:1 в горизонтальной истории

`window.scrollBy(0, -self.deltaX)` (`horizontal-story.ts:88`) под
transform-скроллом даёт «рывок» нативного скролла и догоняющую
анимацию — жесть отстанет от пальца. Нужно `smoother.scrollTo(pos,
false)` (мгновенно), то есть переписать и перепроверить жест.

### 5.4 Внутренний скролл кейс-страницы

`data-lenis-prevent` — нативная поддержка атрибута в Lenis 1.3+. У
ScrollSmoother аналога нет: нужен `stopPropagation` на колесе (как уже
сделано в `works.ts`) плюс `ScrollTrigger.scrollerProxy` для корректных
start/end внутренних триггеров.

### 5.5 Замок скролла

Свой `overflow:hidden` на html/body (`scroll-lock.ts`) конфликтует с тем,
что ScrollSmoother управляет высотой body. Правильный инструмент —
`smoother.paused(true)`; иначе при разблокировке возможен прыжок.

### 5.6 Пины и `containerAnimation`

ScrollTrigger умеет пины внутри трансформируемого контента (демо
ScrollSmoother с `pin: true`), но наша горизонтальная история — пин трека
с `containerAnimation` внутри smooth-контента — требует отдельной
проверки (пины + transform + `pinType`).

### 5.7 `normalizeScroll` и тач

Главный мобильный плюс ScrollSmoother уводит touch-скролл в JS-поток —
конфликтует с нашим тач-управлением горизонталкой и works-треком.
Включать его — отдельный риск, отдельным решением.

### 5.8 Отклонение от эталона

Эталон (`reference/package.json`) использует `lenis` — замена будет
осознанным отклонением, его надо зафиксировать в `PROGRESS.md` по
конвенции репозитория.

---

## 6. Вердикт

**Оставить Lenis.** Причины:

1. Замена меняет модель скролла (нативный → transform) и ломает то, на
   чём держится шапка (тема + прогресс) и тач-управление горизонталкой.
2. Выигрыш — ~5 KB и одна зависимость; функционального прироста нет
   (в отличие от миграции на `SplitText`, где плагин даёт маски,
   `autoSplit` и a11y).
3. Lenis жив и интегрирован тонко: 5 строк в `lenis.ts` + 3 точки.

Риск миграции (пины, тач, прогресс, внутренний скролл) многократно
перевешивает выигрыш.

---

## 7. Смежная находка: самописные «плагины» в проекте

Не сторонние дубли, но та же идея — что в проекте написано руками, а в
GSAP есть плагин. Проверено: **заменять нечего**.

| Наш код                                                                                  | Плагин-кандидат   | Вердикт                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/anim/splash/dash-flight.ts` — полёт дефиса по петле, свой rAF + `stroke-dashoffset` | DrawSVG           | не нужен: `stroke-dashoffset` — обычное CSS-свойство, GSAP твинит его без плагина; сцена заставки намеренно **без GSAP** (двухшаговый вход, `docs/SPLASH.md`) → менять нельзя |
| `src/anim/splash/caret-grow.ts` — рост кареток                                           | —                 | та же rAF-сцена, GSAP не вносим                                                                                                                                               |
| `src/anim/menu-icon.ts` — морф иконки, attr-твины `width`/`x` у `<rect>`                 | MorphSVG, DrawSVG | не нужен: это rect'ы, а не пути; attr-твины — обычный GSAP                                                                                                                    |
| `src/anim/image-reveal.ts` — шторка через `clip-path: inset()`                           | —                 | плагина нет                                                                                                                                                                   |
| `src/anim/underline.ts` — стейт-машина подчёркиваний на CSS                              | —                 | плагина нет, CSS быстрее                                                                                                                                                      |
| `src/anim/works.ts` — виртуальный скролл трека (`addDelta`)                              | —                 | у ScrollSmoother виртуального скролла нет; в эталоне был Lenis virtualScroll → наш код заменяет то, чего в GSAP нет                                                           |

Плагины GSAP 3.13+, которых в проекте нет и которые ничего бы не
заменили: Draggable, Inertia, Flip, MotionPath, Physics2D/PhysicsProps,
CustomEase, TextPlugin, Pixi, Easel, MorphSVG, DrawSVG, ScrollTo,
ScrambleText, CSSRulePlugin. Каждый модуль проекта написан под задачу
эталона и под неё подходит.

---

## 8. Приложение: инвентарь зависимостей и дубликатов

| Пакет                        | Что делает       | Дубликат в GSAP 3.13+ | Статус                                                     |
| ---------------------------- | ---------------- | --------------------- | ---------------------------------------------------------- |
| `gsap@3.15.0`                | ядро             | —                     | в работе                                                   |
| `split-type@0.3.4`           | разбиение текста | `SplitText`           | миграция в работе, см. `SPLITTEXT-MIGRATION.md` (Шаги 2–3) |
| `lenis@1.3.26`               | плавный скролл   | `ScrollSmoother`      | **оставляем**, см. §6                                      |
| `@fontsource-variable/onest` | шрифт            | —                     | дубликата нет                                              |
| `@fontsource/russo-one`      | шрифт            | —                     | дубликата нет                                              |

devDependencies (vite, oxlint, oxfmt, husky, lint-staged, typescript,
@types/node) — аналогов в GSAP нет.

---

## 9. Источники

- `gsap.com/docs/v3/Plugins/ScrollSmoother/` — конфиг, методы, предостережение
  про `position: fixed` вне обёртки.
- `node_modules/gsap/src/ScrollSmoother.js` — дефолт `content`
  (`_body.children[0]`), стили обёртки и контента.
- `node_modules/lenis/dist/lenis.min.js`, `node_modules/gsap/dist/
ScrollSmoother.min.js` — вес бандла.
