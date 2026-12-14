# src/anim — анимационные модули

Каждый модуль отвечает за свою секцию или фазу; его контракт и протокол
cleanup описаны в шапке файла. Ниже — словарь `data-*`-хуков и список
модулей. Точные тайминги и геометрия живут в коде и CSS, не в этой справке.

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
  модули убирают твины и matchMedia, SplitText — сплиты, стейт-машины —
  слушатели и dataset.
- **Параметры не менять по одному**: duration/stagger/ease сняты с
  оригинала один в один; часть значений связана формулами.

## Словарь data-*

| Хук                                                                                                  | Где                                                                                                  | Владелец                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-intro-header`                                                                                  | `<header>` всех страниц                                                                              | common.ts — fade 0.8s (на home с шага 3 — прелоадер, 2.5s)                                                                                                                                  |
| `data-reveal-line`                                                                                   | текстовые блоки reveal'ов                                                                            | reveals.ts (+`data-reveal-horizontal-start` — оверрайд старта в пине)                                                                                                                       |
| `data-line`                                                                                          | строка внутри `.line-mask`                                                                           | lines.ts (ручные маски), footer-reveal.ts                                                                                                                                                   |
| `data-line-ready`                                                                                    | состояние, ставит JS                                                                                 | CSS-правило снимает opacity (anim.css)                                                                                                                                                      |
| `data-reveal-image-shell` / `-overlay` / `data-reveal-image`                                         | обложки works, портрет about, слоты будущего изображения главы 04 home                               | image-reveal.ts                                                                                                                                                                             |
| `data-to-link-underline` / `data-from-link-underline`                                                | текстовые ссылки                                                                                     | underline.ts (CSS-стейт-машина, keyframes в anim.css)                                                                                                                                       |
| `data-underline-phase` / `data-underline-filled`                                                     | состояния, ставит JS                                                                                 | anim.css читает (анимация ::after)                                                                                                                                                          |
| `data-name-heading` / `data-name-line-text`                                                          | слова заголовков: about-имя, футер «Связаться» (+ hero home с шага 3)                                | about-hero.ts, footer-reveal.ts (строки скрыты CSS)                                                                                                                                         |
| `data-char-line-heading`                                                                             | заголовок футера                                                                                     | footer-reveal.ts                                                                                                                                                                            |
| `data-footer-contact`                                                                                | блок контактов футера                                                                                | footer-reveal.ts (открывает в хвост слов; иконки копий — popcorn-вход со строками значений, в onComplete ставит `data-icons-ready`)                                                         |
| `data-icons-ready`                                                                                   | [data-footer-contact], состояние, ставит JS                                                          | footer.css читает: включает CSS transform-отклик иконок (hover-масштаб, вдавливание, пульс копирования) после входа                                                                         |
| `data-section="loading"`                                                                             | hero home (он же прелоадер)                                                                          | preloader.ts                                                                                                                                                                                |
| `data-loading-tagline` / `data-hero-meta`                                                            | тэглайн и мета hero                                                                                  | preloader.ts (строки скрыты CSS)                                                                                                                                                            |
| `data-intro-splash`                                                                                  | оверлей вступительной заставки home (fixed, z-100, aria-hidden)                                      | splash/index.ts (показ, уход вверх) + splash.css                                                                                                                                            |
| `data-intro-splash-word`                                                                             | контейнер SVG-морфа слова «E-commerce»                                                               | splash/motion.ts (поиск слоя g12 по label)                                                                                                                                                  |
| `data-intro-splash-row="2"/"3a"/"3b"`                                                                | строки 2–3 заставки (HTML-текст)                                                                     | splash/rows.ts (подъём) + splash.css (кегль, отступы)                                                                                                                                       |
| `data-intro-splash-step="0"/"1"`                                                                     | шаг подъёма строк: 0 — «РАЗРАБОТКА», 1 — блок строки 3                                               | splash/rows.ts                                                                                                                                                                              |
| `data-splash="skip"` / `data-splash="play"`                                                          | состояние заставки на `<html>`: пропуск (повторный визит) / сцена                                    | inline-скрипт в index.html + splash/index.ts                                                                                                                                                |
| `data-splash-skip`                                                                                   | кнопка «Пропустить» заставки (сосед оверлея — оверлей `aria-hidden`)                                 | splash/index.ts (обрыв сцены) + splash.css                                                                                                                                                  |
| `data-work-list`, `data-work-item-index`, `data-work-item-text-wrap`, `data-work-item-arrow`         | список главы 02 home (список — носитель `data-reveal-horizontal-start`, оверрайд старта CA-триггера) | work-hover.ts; старт-состояние списка — pages/home.css (scripting)                                                                                                                          |
| `data-work-line` / `data-work-hover-line`                                                            | линии-разделители / hover-линии пунктов                                                              | work-hover.ts (CSS-старт под scripting)                                                                                                                                                     |
| `data-work-preview`, `data-work-placeholder`, `data-work-image`                                      | слот hover-превью главы 02                                                                           | work-hover.ts                                                                                                                                                                               |
| `data-phone-scene` / `-stage` / `-rig` / `-float` / `-phone` / `-shadow` / `-shadow-core` / `-clock` | сцена телефона PWA-слайда главы 03 home (слои stage/rig/float/phone)                                 | phone-scene.ts (интро, fade, tilt, покачивание, часы статус-бара); демка экрана — phone-screen.ts                                                                                           |
| `data-ps-submit`                                                                                     | кнопка «Передать показания» экрана телефона                                                          | phone-screen.ts (стейт-машина idle/sending/accepted, reset по линии ухода сцены)                                                                                                            |
| `data-ps-value-electric` / `-water`, `data-ps-delta-electric` / `-water`                             | значения и дельты карточек экрана                                                                    | phone-screen.ts (count-up по отправке, восстановление стартовых, дельты — от «прошлого месяца» в модуле)                                                                                    |
| `data-ps-state`                                                                                      | состояние демки экрана, ставит JS                                                                    | home.css читает (прогресс-полоска, вспышка значений, подскок дельты)                                                                                                                        |
| `data-service-item`                                                                                  | карточка услуги главы 03 home (article, пункты 02–05)                                                | service-bg.ts                                                                                                                                                                               |
| `data-service-bg-reveal`                                                                             | слой фона карточки услуги (clip-path wipe)                                                           | service-bg.ts                                                                                                                                                                               |
| `data-service-bg-media="desktop"/"mobile"`                                                           | картинка фона карточки: два варианта под геометрию                                                   | service-bg.ts + pages/home.css (переключение по брейкпоинту)                                                                                                                                |
| `data-career-row` / `-toggle` / `-details`                                                           | строки опыта about: строка / кнопка-крошки / обёртка описания                                        | career-accordion.ts (аккордеон: состояние `data-career-open` на строке + aria-expanded, анимация — CSS; свёрнутость — pages/about.css под scripting)                                        |
| `data-faq-item` / `-toggle` / `-details` / `-open`                                                   | пары «вопрос–ответ» главы 05 home: пара / кнопка-вопрос / обёртка ответа / состояние                 | faq-accordion.ts (мобильный аккордеон: `data-faq-open` на паре + aria-expanded, анимация — CSS; свёрнутость — pages/home.css, scripting+мобайл)                                             |
| `data-format-item` / `data-format-desc`                                                              | карточка формата главы 04 home / описание мобильной сцены                                            | format-story.ts                                                                                                                                                                             |
| `data-horizontal-story` / `-pin` / `-track` / `-panel`                                               | home и about: story, обёртки пина/трекa, панели-кадры                                                | horizontal-story.ts + panel.css (пин, тач-свайп, touch-action pan-y)                                                                                                                        |
| `data-horizontal-arrow` / `-track`                                                                   | стрелка-приглашение «Листай страницу ↓» hero home (петля-маска из двух глифов)                       | horizontal-story.ts: петля до первого скролла, потом флип в →; ↓ на самом верху, петля не возобновляется (десктоп)                                                                          |
| `data-year`                                                                                          | год в hero/футере                                                                                    | common.ts                                                                                                                                                                                   |
| `data-header-bg` / `-text` / `-border`                                                               | секции всех страниц (значения — var()-токены)                                                        | header-theme.ts (тема шапки, хит-тест на скролле)                                                                                                                                           |
| `data-theme-ready`                                                                                   | состояние, ставит JS                                                                                 | header-theme.ts (на `<header>` после первой темы); header.css включает transition                                                                                                           |
| `data-header-scroll-progress`                                                                        | полоса прогресса в шапке                                                                             | header-theme.ts (scaleY рельс / scaleX мобайл)                                                                                                                                              |
| `data-header-label` / `data-header-chapter`                                                          | панели home («III · Услуги»; hero без атрибута — лейбл пуст) / слот текста в `<header>`              | header-chapter.ts (лейбл главы в мобильном топ-баре; хит-тест общий с header-theme)                                                                                                         |
| `data-menu` / `data-menu-panel`                                                                      | `<dialog>` меню / клип-панель ревила                                                                 | menu.ts                                                                                                                                                                                     |
| `data-menu-toggle`                                                                                   | кнопка бургера (disabled до page-ready)                                                              | menu.ts (включение), menu-icon.ts (морф)                                                                                                                                                    |
| `data-menu-icon-bar="lower"/"upper"`                                                                 | rect'ы бургера                                                                                       | menu-icon.ts (split/full/collapsed, attr-твины)                                                                                                                                             |
| `data-menu-close`                                                                                    | кнопка «Закрыть» (десктоп; на мобиле закрытие бургером)                                              | menu.ts                                                                                                                                                                                     |
| `data-nav-item`                                                                                      | пункты меню                                                                                          | menu.ts (aria-current по маршруту)                                                                                                                                                          |
| `data-menu-num` / `data-menu-text`                                                                   | блоки пункта «номер + текст» (reveal параллельно)                                                    | menu.ts                                                                                                                                                                                     |
| `data-social-link`                                                                                   | соцссылки меню                                                                                       | menu.ts (stagger 0.1)                                                                                                                                                                       |
| `data-page-transition`                                                                               | шторка перехода между страницами                                                                     | transition.ts (cover 0.85s power1.in, pagehide-сброс безусловно)                                                                                                                            |
| `data-transition-color`                                                                              | ссылки с явным цветом шторки                                                                         | transition.ts (иначе цвет из карты маршрутов)                                                                                                                                               |
| `data-work-detail-panel` / `-variant="page"` / `-id`                                                 | секция кейс-страницы works/<case>.html                                                               | works-detail.ts (reveal-таймлайн загрузки)                                                                                                                                                  |
| `data-work-detail-back` / `-line` / `-reveal`                                                        | ссылка «Назад» / линии таблицы / reveal-элементы кейса                                               | works-detail.ts; старт-состояние — pages/works-case.css (scripting)                                                                                                                         |
| `data-lenis-gallery-content`                                                                         | лента галереи кейса (fade 0.72 @0.04)                                                                | works-detail.ts; смены фигур — CSS sticky-stack (works-case.css)                                                                                                                            |
| `data-lenis-prevent`                                                                                 | секция кейса, окно чата: внутренний скролл без перехвата Lenis                                       | lenis (нативная поддержка атрибута)                                                                                                                                                         |
| `data-works-viewport` / `-track` / `-card` / `-card-transform`                                       | трек works + карточки (transform-слой — 3D-наклон)                                                   | works.ts — initTrackDrive (wheel ×1.05, lean, тач 1:1)                                                                                                                                      |
| `data-works-title` / `-count`                                                                        | заголовок и счётчик works                                                                            | works.ts — каскад по загрузке (0.45 / i·0.2 / 1.0)                                                                                                                                          |
| `data-chat-invite`                                                                                   | плашка-приглашение чата (fixed, home, десктоп)                                                       | chat-window.ts (DOM, клик — разворачивает окно), chat-invite.ts (слои темы, въезд с панелью главы 02); `data-ready` ставит chat-invite.ts — плашка видима                                   |
| `data-chat-invite-icon`                                                                              | глиф-ассистент в подписи каждого слоя плашки                                                         | chat-invite.ts (hover/focus: морф «голова» → «окно чата»); chat-window.ts снимает морф при открытии окна                                                                                    |
| `data-chat-open`                                                                                     | `[data-chat-invite]`, состояние, ставит JS                                                           | chat-window.ts (окно открыто); chat-home.css читает: плашка скрыта                                                                                                                          |
| `data-chat-busy`                                                                                     | `[data-chat-window]`, состояние, ставит JS                                                           | chat-window.ts (запрос в полёте); chat-window.css читает: отправка и ячейки шапки приглушены                                                                                                |
| `data-chat-window`                                                                                   | окно диалога (`<section id="chat-window">`, fixed; `hidden` — закрыто, `inert` — сворачивается)      | chat-window.ts (DOM, диалог), chat-window-motion.ts (развернуть / свернуть); подъём над экранной клавиатурой — `translate` из `--chat-keyboard-lift` (chat-keyboard.ts), твин им не владеет |
| `data-chat-window-head` / `data-chat-window-glyph`                                                   | шапка окна / глиф ассистента в ней                                                                   | chat-window-motion.ts (перекраска линии; глиф в акценте, при сворачивании морф в «голову» плашки)                                                                                           |
| `data-chat-window-progress`                                                                          | линия ожидания под шапкой (aria-hidden)                                                              | chat-log-motion.ts (`startChatProgress`: растёт от правого края, пока ответ в полёте)                                                                                                       |
| `data-chat-window-body`                                                                              | тело окна — лента и форма, всегда полного размера                                                    | chat-window-motion.ts (подъезжает снизу при разворачивании, уходит вниз при закрытии)                                                                                                       |
| `data-chat-window-log`                                                                               | лента сообщений (`role="log"`, `aria-live="polite"`)                                                 | chat-window.ts (реплики, чипсы); chat-log-motion.ts (догон конца, показ строк ответа)                                                                                                       |
| `data-chat-window-rail` / `data-chat-window-rail-thumb`                                              | рельс позиции: трек на правом поле ленты / бегунок (aria-hidden)                                     | chat-log-motion.ts (`initChatRail`: слушает скролл и resize ленты; бегунок — scaleY и сдвиг)                                                                                                |
| `data-chat-window-form` / `data-chat-window-input` / `data-chat-window-send`                         | форма отправки, поле (maxlength 2000), кнопка «Отправить»                                            | chat-window.ts; chat-log-motion.ts (стрелка кнопки — петля-маска на отправке)                                                                                                               |
| `data-chat-window-help` / `-new` / `-close`                                                          | ячейки шапки: помощь / новый диалог / закрыть                                                        | chat-window.ts; chat-log-motion.ts (оборот иконки «новый диалог», шторка сброса ленты)                                                                                                      |

Таблица растёт вместе с фазами.

Движение окна чата (причал плашки и диалог) — архитектура, инварианты и
рецепты проверок: `docs/site/specs/chat-motion.md`.

## Модули

- `motion.ts` — prefersReducedMotion, mobileScale (0.86 < 768px)
- `gate.ts` — фазы интро: intro-start → intro-done → page-ready, плюс
  site-ready (сайт готов принять хэнд-офф), splash-leave (заставка уходит
  вверх — хэнд-офф hero) и splash-done (оверлей снят — шапка)
- `scroll-lock.ts` — overflow-замок html/body + pub/sub
- `lenis.ts` — createLenis (autoRaf + ScrollTrigger.update), safeRefresh
- `lines.ts` — SplitText + маски: revealLines / hideLines (дефолты §1)
- `split.ts` — WORD_DELIMITER: разделитель слов SplitText (пробел + разрез
  по дефису). Слово в сплите — атомарный inline-block, без разрыва по
  дефису раскладка сплита ≠ естественная и текст прыгает при revert'е
- `reveals.ts` — initScrollLineReveals: ScrollTrigger once, matchMedia 768,
  в пине containerAnimation «left 80%», вертикально «top 80%»
- `image-reveal.ts` — playImageReveal / initScrollImageReveals (§2)
- `underline.ts` — стейт-машина подчёркиваний (без GSAP)
- `container-start.ts` — «элемент уже на линии старта CA-триггера»
  (первый кадр истории): раскрывать немедленно
- `footer-reveal.ts` — слова заголовка футера + контакт в хвост слов;
  иконки копий — popcorn-вход со строками значений, после входа ставит
  data-icons-ready (CSS hover/пульс копирования — footer.css)
- `about-hero.ts` — слова имени about + label/intro
- `preloader.ts` — хэнд-офф hero: слова заголовка → тэглайн → мета; старт
  по фазе `splash-leave` (заставка уходит вверх — hero идёт снизу навстречу);
  шапка — отдельным твином по фазе `splash-done` (на заставке её нет);
  reduced пропускает интро целиком, но гейты открывает
- `splash/*` — вступительная заставка home: сцена на rAF без GSAP (морф
  «E-commerce», полёт дефиса, рост кареток, подъём строк 2–3) + политики
  показа (сессия, reduced-motion, портретный гейт, watchdog) + уход слоя
  вверх (transform, без GSAP) с фазой `splash-leave`. Данные —
  фиксированные, генератора в репозитории нет; архитектура, инварианты
  и проверки — `docs/site/specs/splash.md`. Предупреждения о
  нарушенных инвариантах — через `splash/warn.ts`: только в dev, в проде
  консоль у посетителя чистая
- `horizontal-story.ts` — пин + трек home и about: x 0 → −overflow,
  scrub, ease none; containerAnimation для reveal'ов панелей; мобайл
  вертикален; тач-свайп влево-вправо ведёт скролл 1:1 (Observer, без
  инерции); пересборка по fonts.ready / load / resize
- `work-hover.ts` — глава 02: reveal списка, hover-линии, затемнение
  соседей, слот превью; reduced не инициализирует интерактив
- `phone-scene.ts` — CSS 3D-телефон слайда PWA (глава 03 home): интро
  (всплытие ребром → пауза → разворот back.out), наклон двумя вкладами —
  за курсором (десктоп, quickTo, лимиты 8°/12°) и крен по скорости
  скролла (везде: на таче указателя нет, крен — единственный источник;
  до 14° по диагонали плюс сдвиг телефона, скролл вниз → левый верхний
  угол отходит; возврат в ноль — экспоненциальное затухание ~1с). Сглаженный
  наклон публикуется в `--tilt-x`/`--tilt-y` из `onUpdate` твина — по ним
  едет блик стекла, слой блика живёт внутри экрана и обрезан его кромкой
  (home.css). idle-покачивание; одна точка старта — интро и
  волна просыпаются вместе на линии входа («left 75%» / «top 75%»),
  волна идёт с нулевой точки (покой = 0, в DOM до старта трансформа
  нет); сброс — по линии полного ухода сцены из вьюпорта (возврат —
  только при уходе назад, уход вперёд не сбрасывает; назад телефон
  стоит собранным и неподвижным, пока линия входа не пройдена
  вперёд); reduced и no-JS — статичный финальный кадр (CSS-дефолт)
- `phone-screen.ts` — демка экрана телефона (кнопка «Передать
  показания»): стейт-машина idle → sending → accepted → idle атрибутом
  data-ps-state, вся анимация — CSS (progress-шторка по кнопке, вспышка
  значений, подскок дельты); JS — клики, count-up чисел, дельты от базы
  «прошлого месяца», рестор стартового кадра по линии ухода сцены.
  Сцена под aria-hidden — клики зрячие, клавиатурой не водятся;
  reduced-motion не инициализируется
- `service-bg.ts` — фон карточек услуг (глава 03 home): десктоп —
  раскрытие по ховеру (clip-path wipe снизу вверх, картинка парит
  yPercent 6 → −3, закрытие → −9), мобилка — появление по скроллу
  (autoAlpha + scale 1.2, toggleActions «play reverse play reverse»);
  0.8s power3.out; у каждой карточки два
  варианта картинки (desktop/mobile) — ветки matchMedia выбирают свой;
  reduced: ховер открывает мгновенно, на мобиле фон виден сразу
- `format-story.ts` — мобильные сцены форматов (глава 04 home): CSS
  закрепляет заголовок и задаёт перекрытие описания с изображением,
  GSAP scrub ведёт описание снизу вверх; reduced и no-JS — статичный
  поток заголовок → медиа → текст
- `menu-icon.ts` — морф бургера: split/full/collapsed через attr-твины
- `menu.ts` — fullscreen-меню `<dialog>`: клип-ревил панели, stagger
  пунктов, Escape, inert тела (кроме шапки), скролл-лок, тема меню
- `transition.ts` — переходы «покрыть → уйти»: шторка цвета маршрута,
  перехват внутренних кликов, pagehide-сброс безусловно (bfcache)
- `header-theme.ts` — тема шапки по секциям (data-header-*) + линия
  прогресса скролла; плавность — CSS transition из header.css
- `header-chapter.ts` — лейбл текущей главы в мобильном топ-баре
  (data-header-label → data-header-chapter); хит-тест общий с
  header-theme (sectionUnder), смена текста — WAAPI-подъём (первый
  выезд и reduced — мгновенно), ≥768px слот скрыт CSS
- `works-detail.ts` — кейс-страница works/<case>: reveal-таймлайн
  загрузки (порт initWorkDetailPage); разметка генерируется
  scripts/gen-works.mjs из scripts/works-data.json. Смены фигур
  галереи при скролле — CSS sticky-stack (без JS и без GSAP)
- `works.ts` — страница works: каскад reveal'ов по загрузке (title
  0.45 / карточки i·0.2 / count 1.0) + виртуальный драйв трека
  (wheel → addDelta ×1.05, visualLerp, 3D-lean по скорости; тач-свайп
  1:1 без инерции; wheel в capture-фазе с edge-passthrough к футеру)
