# khanhnguyen-rebuild

Учебный ребилд сайта [khanhnguyen.design](https://khanhnguyen.design/) на своём
стеке: **vite (MPA) + чистый HTML/CSS + GSAP** (ScrollTrigger, Observer,
SplitType, Lenis). Цель — научиться воспроизводить визуальную и поведенческую
оболочку сайтов уровня Awwwards: горизонтальные «книжные» истории с пином,
виртуальный горизонтальный драйв, оверлей-панели кейсов с клон-полётом обложки,
полноэкранное меню, page transitions, WebGL-галерея с волновым дисторшном.

Это учебный проект. **Публиковать его нельзя** — см. раздел про копирайт ниже.

## Запуск

```bash
npm ci
npm run dev            # дев-сервер
npm run build          # прод-сборка в dist/
npm run preview -- --port 4199   # проверка сборки
```

Node 18+. Скрипты проверок (`scripts/smoke.mjs`, `scripts/check-final.mjs`,
`scripts/check-gallery.mjs`) используют puppeteer-core с локальным Edge/Chrome
и ожидают работающий preview на `http://localhost:4199`.

## Структура

```
index.html about.html works.html   страницы MPA
works/                             5 кейсов (генерируются — см. ниже)
src/js/kit/                        переиспользуемые модули (story, menu, transition,
                                   gallery-webgl, works, about, preloader…)
src/js/pages/                      точки входа: home.js, common.js (внутр. страницы)
src/styles/                        tokens.css + base.css
public/astro/                      МЕДИА ОРИГИНАЛА — под копирайтом, заменить!
scripts/gen-works-html.mjs         генератор works.html + works/*.html
scripts/works-data.json            данные кейсов (источник истины для works)
scripts/smoke.mjs, check-*.mjs     смоук и чек-листы поведения
vite.config.js                     входы works/* генерируются из файловой системы
```

Разметку works-страниц править **только через генератор**
(`node scripts/gen-works-html.mjs` после правки `works-data.json` или самого
генератора), не руками в HTML — иначе при регенерации правки потеряются.

## Архитектура

### Две ветки инициализации

Каждая страница — самостоятельный модульный `<script type="module">`. Ветки две:

- **`index.html` → `src/js/pages/home.js`** — полный сценарий: прелоадер
  держит скролл, по завершении поднимает горизонтальную историю и панельные
  модули.
- **все остальные (`about.html`, `works.html`, `works/*.html`) →
  `src/js/pages/common.js`** — без прелоадера, страница готова сразу; меню,
  переходы, Lenis, шапка, подчёркивания инициализируются одинаково в обеих
  ветках.

```mermaid
flowchart LR
    A[home.js] --> B[initPreloader] -- onScrollUnlock --> C[bootStory]
    C --> D[horizontal-story.js<br/>пин + мастер-таймлайн]
    C --> E[панельные модули<br/>about / work / services /<br/>clients / footer]
    D -- containerAnimation --> E
    F[common.js] --> G[works.js / about.js<br/>по наличию секций]
```

### Жизненный цикл и зачистка

- **`gate.js`** — трёхфазный барьер `intro-start → intro-done → page-ready`
  (pub/sub с очередью: подписчики до фазы ждут, после — выполняются в
  микротаске). Через него активируется кнопка меню и доезжает бургер.
- **Cleanup-протокол**: каждый модуль возвращает `destroy()`. Точка входа
  собирает функции в массив и запускает их на `pagehide` (гвард `persisted`,
  `once: true`) — семантика один в один с оригиналом; это критично для
  WebGL-переходов и корректного bfcache-восстановления.

### Home — одна горизонтальная «книга»

Ключевая идея макета: `[data-horizontal-story]` оборачивает **все** панели
(loading → about → more-work → work → services → clients → footer).

- **`horizontal-story.js`** — один ScrollTrigger-пин с scroll 0,
  `end = overflow трека + 100vh`; фаза-пауза more-work стоит `+100vh` в
  мастер-таймлайне. Возвращает `containerAnimation` — этот же мастер-таймлайн
  передаётся reveal'ам панелей (ScrollTrigger `containerAnimation`).
- **Панельные модули** (`home-about.js`, `home-work.js`, `home-services.js`,
  `home-clients.js`, `home-footer.js`) владеют поведением своих панелей
  (хиверы services, превью-стек в more-work, dimmed-интересы клиентов и т.д.).
- **Брейкпоинт**: ≥768px — горизонтальный пин; <768px — трек превращается в
  вертикальную колонку (нативный скролл), more-work пинится отдельно
  (`gsap.matchMedia`, пересборка на resize с дебаунсом 150ms).

### About — вторая история

Тот же `horizontal-story.js`, но 5 панелей (портрет → introduce → philosophy
→ career → lifestyle) + `about.js` поверх: split-имя, career-таблица,
lifestyle-хобби.

### Works — виртуальный горизонтальный драйв и панели кейсов

`works.js` содержит два режима:

- **Страница works** (`initWorksPage`): колесо → `addDelta(×1.05)` → lerp →
  `translate3d` трека; 3D-наклон карточек от скорости и позиции (lean =
  `sign·0.5·(1−exp(−|v/ref|·0.95))`). Пять оверлей-панелей: клон обложки летит
  в hero-слот, каскад reveal'ов, линии таблиц, закрытие с обратным полётом к
  карточке; Escape и next-link переключение между кейсами.
- **Кейс-страницы** (`initWorkDetailPage`, `variant="page"` в генераторе):
  секция `h-dvh overflow-y-auto`, reveal-таймлайн, WebGL-галерея.

### WebGL-галерея (`gallery-webgl.js`)

- **`createLoopContent`** — бесконечный луп: клоны детей контента
  (`aria-hidden`), remeasure по ResizeObserver.
- **`createVirtualLoop`** — колесо по панели → виртуальный скролл с wrap →
  `translate3d` контента; сглаженная скорость уходит в событие `app-scroll`.
- **`createGalleryWebGL`** — WebGL2: ортопроекция в пикселях, волна в
  вершинном шейдере от скорости скролла, cover-fit текстуры; картинки
  прячутся после первого кадра (без вспышки). Нет WebGL2 → warn и нативная
  галерея. **`initGalleryExperience`** собирает всё вместе; не стартует при
  reduced-motion и <768px.

### Системные модули (src/js/kit/)

| Модуль | Роль |
|---|---|
| `lenis-setup.js` | единая точка создания Lenis (`autoRaf`) + `ScrollTrigger.update`; `safeRefresh` — rAF-троттлинг refresh |
| `gate.js` | фазы интро (intro-start/done, page-ready) |
| `preloader.js` | слот-машина года → handoff → hero; держит скролл до завершения |
| `menu.js` | `<dialog id="fullscreen-menu">`: клип-ревил панели, хэндофф темы шапки, Escape/inert/focus, диссолв-переход по клику пункта |
| `menu-icon.js` | морф бургера: split → full (после интро) → collapsed (меню открыто) |
| `header-theme.js` | тема шапки по секциям + прогресс-линия на рейле |
| `transition.js` | WebGL-диссолв: `initPageTransitions` перехватывает клики, `routeColor` (нормализует `.html`), `coverThenNavigate`; входной фазы нет — новая страница появляется сразу |
| `scroll-lock.js` | глобальный флаг блокировки скролла + подписка на изменения |
| `lines.js` | примитив line-reveal (маски, stagger, параллельные блоки) |
| `scroll-reveals.js`, `image-reveal.js`, `underline.js` | декларативные reveal'ы по `data-*`-атрибутам |
| `motion.js` | `prefersReducedMotion()`, масштаб мобайла |

### Соглашения

- **`data-*`-атрибуты — API разметки**: `[data-horizontal-story]`,
  `[data-horizontal-panel]`, `[data-menu]`, `[data-work-detail-panel]`,
  `[data-line]`, `[data-reveal-*]` и т.д. JS ищет именно их.
- **Параметры анимаций** собраны в `CFG`-объекты в начале модулей (easing,
  duration, stagger выверены по оригиналу — менять осторожно).
- **Reduced-motion**: каждый модуль проверяет `prefersReducedMotion()` —
  reveal'ы мгновенные, WebGL и драйв не стартуют.
- **Отладка**: на home доступно `window.__kw = { gsap, ScrollTrigger }`;
  скрипты `scripts/check-*.mjs` и `scripts/smoke.mjs` — поведенческие
  проверки против preview на `:4199`.

## ⚠️ Копирайтные ресурсы — что заменить в первую очередь

Всё нижеперечисленное скачано с оригинального сайта и принадлежит его автору
(Khanh Nguyen) и указанным компаниям. До любой публикации (портфолио, демо,
соцсети) это нужно заменить на своё или получить разрешение. Код (`src/`) —
свой: логика анимаций воспроизведена по наблюдаемому поведению и написана с
нуля, его замена не требуется.

### 1. `public/astro/` — вся медиа-графика оригинала (71 файл, ~29M)

| Группа | Файлы | Где используется |
|---|---|---|
| Портреты | `home-portrait.webp`, `about-portrait.webp` | hero на home, about |
| Обложки кейсов | `*-thumbnail-16-9.webp`, `*-thumbnail-free-size.webp` (evo-money, plant-tag, swisshaus, betahaus, pp) | сетка works, hero-слоты панелей |
| Галереи кейсов | `evo-money-1..9`, `plant-tag-1..8`, `swisshaus-1..9`, `betahaus-1..9`, `pp-1..8` | WebGL-галереи кейсов и панелей |
| Секция services | `product-design.webp`, `digital-experiences.webp`, `art-direction.webp`, `development.webp` | фоновые картинки карточек Chapter III |
| Видео | `thework-desktop.mp4`, `thework-mobile.mp4` | панель more-work на home |
| Логотипы клиентов | `trusting-social.svg`, `vietnamwork.svg`, `autonomous.svg`, `ven.svg`, `glass-egg.svg` | Chapter IV (клиенты) — **плюс это чужие товарные знаки** |
| Favicon | `favicon.png` | |

Порядок замены: проще всего — свои изображения с теми же именами файлов
(тогда разметку трогать не придётся) или заменить содержимое `public/astro/`
и поправить пути в HTML/`works-data.json`.

### 2. Тексты

Имя «Khanh Nguyen», био («Independent designer based in Vietnam…»), описания
кейсов, названия проектов (EVO Money, Plant Tag, Swiss Haus, Betahaus, Profit
Partners), контакты (email, ссылки на соцсети) — контент оригинала. Для
демо-версии заменить на вымышленные/свои; юридически имена клиентов и их
логотипы — самые чувствительные элементы.

### 3. Шрифты — замены лицензионно чистые, но отличаются от оригинала

Оригинал использует коммерческие шрифты литейки Pangram Pangram
(**PP Neue Montreal**, **PP Editorial Old**) — в репозитории их НЕТ и быть не
должно без купленной лицензии. В качестве подставных используются:

- **Archivo** (`@fontsource/archivo`, 400/500) — вместо PP Neue Montreal (SIL OFL);
- **Playfair Display** (`@fontsource/playfair-display`, 400) — вместо PP Editorial Old (SIL OFL).

Обе замены — открытые лицензии, можно оставлять. Из-за подстановки кап-высоты
serif и переносы строк отличаются от оригинала (осознанный компромисс). Для
точного соответствия оригиналу лицензии PP покупаются отдельно.

## Статус

Итерация 1 закрыта (2026-09-27): все 7 страниц + 5 кейсов + меню + переходы +
WebGL-галерея; финальный чек-лист поведения и свип 1440/768/390 пройдены.
Известные упрощения (тач-драг на десктопе не сделан, текстовое лого KN™,
подставные шрифты) зафиксированы в рабочей документации исходного проекта.
