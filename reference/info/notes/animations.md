# Карта анимаций и поведения — khanhnguyen.design

Источник: разбор beautified-чанков (`notes/chunks/`, фаза 4). Параметры —
фактические значения из бандлов. Системное имя `g` = gsap, `b/v/x` = ScrollTrigger,
`S` = SplitType.

## 0. Системные принципы

- GSAP core + ScrollTrigger + Observer (`setup.*`, 114 КБ) + **SplitType** (MIT,
  общий чанк `index.CFpC6n-h`) + Lenis. three.js нет — WebGL только руками
  (шейдер переходов).
- Мобильный множитель времени: `innerWidth < 768 ? 0.86 : 1` — все длительности
  и stagger'ы умножаются на него.
- `prefers-reduced-motion`: у каждой системы ветка мгновенного показа.
- Гигиена: `force3D`, `willChange` с clearProps по onComplete, `gsap.context`,
  cleanup на `pagehide` (без bfcache), rAF-троттлинг `ScrollTrigger.refresh()`.
- Развилка 768px через `gsap.matchMedia`: десктопные reveal'ы внутри пина
  висят на `containerAnimation` со `start: "left 80%"`, мобильные — `start: "top 80%"`.
- Все scroll-reveal'ы: ScrollTrigger `once: true`.

## 1. Line reveal (lineReveal + initScrollLineReveals) — «фирменный» приём

- Каждая строка оборачивается в маску (`span` display:block, overflow:hidden,
  width:100%, contain:paint).
- Источник строк: приоритет у `[data-line]` из разметки; иначе SplitType
  `types: "lines"` (с последующим revert DOM после анимации).
- Дефолты: `yPercent: 102 → 0, staggerEach: 0.07, duration: 1.7, ease: "power3.out"`,
  между блоками `gapBetweenBlocks: 0.2` (или `parallelBlocks: true` — одновременно).
- Reveal-out (уход со страницы/меню): `stagger: { each, from: "end" }`, затем
  блоку `opacity: 0`.
- В вызовах часто переопределяют: `staggerEach: 0.12–0.2`, `duration: 1`,
  `gapBetweenBlocks: 0`.

## 2. Изображения (initScrollImageReveals)

- Структура: `[data-reveal-image-shell]` → `[data-reveal-image-overlay]` +
  `[data-reveal-image]`.
- Reveal: overlay `clip-path: inset(0 100% 0 0)` → `inset(0 0 0 0)` через
  объектный твін `right: 100 → 0` (duration 0.7, power2.out, onUpdate); картинка
  `xPercent: -10 → 0` с задержкой 0.2.
- onComplete — полный сброс состояний (анимация воспроизводима).

## 3. Подчёркивания ссылок (initLinkUnderline) — без GSAP

- CSS-анимации `underline-fill-forward` / `underline-clear-forward` на `::after`;
  JS — стейт-машина: `data-underline-phase = fill|clear|idle`,
  `data-underline-filled = true|false`, синхронизация по `animationend`.
- Триггеры: pointerenter/leave, focusin/out. Режимы `data-to-link-underline`
  (появляется при ховере) и `data-from-link-underline` (исчезает).
- Работает и без hover-устройств (fallback мгновенным состоянием).

## 4. Тема шапки (headerTheme)

- Секции декларируют `data-header-bg`, `data-header-text`, `data-header-border`.
- На скролле — геометрический хит-тест: какая секция под центром шапки
  (приоритет `data-work-detail-panel`), её цвета пишутся в CSS-переменные
  `--header-bg/text/border`, SVG-прямоугольники бургера перекрашиваются.
- Плавность: CSS `transition 0.5s ease-out` (не GSAP); fade самой шапки при
  смене темы — 0.8s power3.out.

## 5. Бургер (menuIconBars)

- Два `<rect>` 32×2. Состояния: split (16/16 со сдвигом), full (32/32), collapsed (0).
- Open-морф split→full: `attr`-твины, 2.0s, power2.out. Close: 0.7s power2.inOut
  в collapsed. Reduced-motion — мгновенно.

## 6. Прелоадер (Loading, главная)

- Год-счётчик: 2013 → текущий год, «слот-машина» `[data-year-strip]`
  (`y: -N*cellHeight`), 2.85s power4.inOut.
- Стартовые цифры года: chars через SplitType, 1.7s / stagger 0.07 /
  power4.inOut / yPercent 102.
- Последовательность: цифры → стрип → базовый overlay `scaleX 0→1` (1.1s
  power2.inOut, origin 0% 100%, цвет #3A3632) → метка handoff (перекрытие 0.42s) →
  year-row уезжает вверх (1.78s power4.inOut) → journey-line reveal → имя:
  words 1.7s / stagger 0.2 / power3.out / origin «50% 100%» → теглайн →
  футер-мета (parallelBlocks) → шапка fade 2.5s / delay 0.5 / power3.out →
  gate «page ready» (разблокирует скролл и меню).
- Возврат с внутренней страницы того же origin — интро пропускается.
- Resize: `invalidate()` + восстановление времени; часы: `en-GB`,
  `Asia/Ho_Chi_Minh`, обновление 30 с.

## 7. Переходы страниц (initPageTransitions) — кастомный WebGL-диссолв

- Фиксированный canvas (z-120, pointer-events:none), сырой WebGL: value-noise
  (масштаб 5.0, edge 0.185), `uProgress 1.5 → -0.75`, 0.85s power1.in.
- Цвет — из `data-transition-color` ссылки или карты маршрутов:
  `/` → #262220, `/about` → #faf9f6, `/works` → #edeae6, кейсы → #faf9f6.
- Перехват кликов: только внутренние, левая кнопка, без модификаторов, не в
  dialog, не hash-only; после диссолва — `location.assign`.

## 8. Горизонтальная история (initHorizontalScroll, главная)

- Десктоп: один master-timeline (ease none) + ScrollTrigger pin
  `[data-horizontal-pin]`, `start: "top top"`, `end: "+=(track overflow + 100vh)"`,
  `scrub`, anticipatePin 1, invalidateOnRefresh, fastScrollEnd, refreshPriority 1.
- Трек: `x: 0 → -(scrollWidth - viewport)`.
- Сцена «More work» внутри трека: rect (`data-more-work-rect`, ~249×140 ед.)
  `scale 0 → coverScale` (cover вьюпорта + 8px), тексты more/work съезжаются
  навстречу (геометрический расчёт, якорь 0.35), потом трек докручивается.
- Мобайл: пин отдельной секции (`end += её высота`), rect ~85×152, more/work
  расходятся по `y ±k`, `xPercent: -50`.
- JS-реализация scale-системы: `ед = innerWidth/144` (десктоп), `/39` (мобайл).
- Резайз: debounce 150ms + пересборка после `document.fonts.ready`; прогресс
  пина сохраняется и восстанавливается.

## 9. Меню (FullscreenMenu)

- Открытие: контейнер `clip-path inset(0 100% 0 0) → inset(0 0 0 0)` 0.88s
  (power3.out); пункты — line reveal 0.7s power2.out, staggerEach 0.07, старт с
  offset 0.5; соцблок stagger 0.1.
- Закрытие: panel `scaleX → 0` 0.28s power2.in + клип обратно 0.58s (delay 0.08,
  power3.in).
- Палитра меню: bg #2e2b28, text #f3eee8, border #5a524d. Активный пункт —
  линия `scaleX`-анимация; скролл заблокирован на время меню.

## 10. Секции

- **Work (главная)**: hover превью — линия `scaleX 0.45s power3.out`;
  hover-line пункта — `scaleX 0→1` 1s power3.out (enter), `→0` 0.3s (leave);
  текст пункта — line reveal 1s / staggerEach 0.12; список — линии scaleX 1,
  stagger 0.12. Появление пункта в пине: `start "left 100%", end "right 0%"`.
- **Clients**: строки — yPercent 102→0, 1.7s power3.out, staggerEach 0.15;
  смена активной строки — 0.45s / 0.8s power3.out (scale/yPercent/opacity);
  scrub-подсветка `start "top center", end "bottom center"`.
- **Services**: фон пункта — clip-path + картинка `yPercent −3` (open) / `−9`
  (close); scrub-появление: `autoAlpha 1` + `scale 1.2`,
  `toggleActions: "play reverse play reverse"`.
- **About**: reveal-группа на стандартных системах (lines + image shell),
  `containerAnimation`, start "left 80%".
- **Footer**: «Next chapter» — words yPercent→0, 1s power3.out; пары строк —
  1s power3.out; триггеры `left 60%` (в пине) / `top 70%`.
- **Home bootstrap**: Lenis со `startScrollLocked: true` → unlock по intro-gate;
  блокировки через overflow html/body + подписчики.
