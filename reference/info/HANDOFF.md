# HANDOFF — итерация 1: khanhnguyen.design (для новой сессии)

> Читай вместе с PLAN.md (методология) и sites/khanhnguyen-design/notes/animations.md
> (карта поведения с реальными параметрами). Этот файл — «где мы сейчас и что дальше».

## Проект вкратце

Учимся делать сайты уровня Awwwards: реверсим публичные ресурсы сайта-мишени,
каталогизируем и воссоздаём визуально-поведенческую оболочку на своём стеке
(vite MPA + HTML + GSAP). Только обучение, ничего не публикуем. Итерация 1 —
https://khanhnguyen.design/ (Astro v6.3.1 + Tailwind v4 + GSAP/ScrollTrigger/
Observer + Lenis + SplitType; sourcemaps нет; WebGL только в переходах и
галерее кейсов).

## Инфраструктура (важно!)

- Прокси: byeDPI пользователя (docker-контейнер, иногда перезапускают). **socks5
  :8734 для этого домена флакует**, рабочий канал — **http-мост :8735**:
  `SOCKS5_PROXY=http://127.0.0.1:8735 node tools/shot.mjs ...` (первый переход
  через мост может зависнуть — ретраить).
- Был Cloudflare-бан за серию headless-заходов (снят 2026-09-26). Этикет: уже
  скачанное не перезапрашивать (raw/ — главный источник), app-страницы оригинала
  не открывать, прямые GET ассетов — ок (см. tools/fetch-assets.mjs).
- **Медиа скачаны (71/71)** → raw/khanhnguyen.design/_astro/. Лог:
  catalog/asset-fetch.json. Сессия 5 докачала pp-4..8.webp — галерея
  profit-partners полная (hero + pp-1..8).
- Инструменты: tools/fetch-assets.mjs, har-capture, catalog, shot.mjs, lib.mjs.
- rebuild: `cd rebuild && npm run dev` / `npx vite build && npx vite preview
  --port 4199`; смоук scripts/smoke.mjs (успешный = errors: []).
- **Генератор страниц works**: `node scripts/gen-works-html.mjs` регенерирует
  works.html + works/*.html (5 кейсов) из scripts/works-data.json (данные
  извлечены из raw/works/rendered-dom.html). Править разметку works — в
  генераторе, не руками в HTML.
- Правило RPM: **не больше одного субагента параллельно** (и субагент-визуал
  может быть недоступен по провайдеру — тогда смотрим кадры сами).

## ГЛАВНОЕ открытие сессии 2 (архитектура home)

Домашняя страница — ОДНА горизонтальная «книга»: `[data-horizontal-story]`
оборачивает ВСЕ панели (пин с scroll 0, end `+= track overflow + 100vh`,
пауза-фаза more-work внутри мастер-таймлайна = +100vh скролла). Панели:
loading → home-about → more-work → home-work → services (w-max) → home-clients
→ footer. **About — ВТОРАЯ такая же история** (5 панелей: hero-портрет →
introduce → philosophy → career → lifestyle), высота пин-спейсера 5260px = orig.

Системные координаты: --scale = 100vw/144 (мобайл /39), --vg = 4.8u; метки глав
left-32 = 128px, правые колонки right-16 = 64px. Трек home = 11004px, спейсер
11364 — совпадает с оригиналом.

## Что сделано за сессию 3 (2026-09-26, ночь)

1. **Меню перестроено по чанку FullscreenMenu**: `<dialog id="fullscreen-menu">`
   (show/close, z-90 под шапкой z-110); клип-ревил панели 0.88 power3.out,
   закрытие — клип обратно 0.58 @0.08 power3.in + **без scaleX панели** (в
   оригинале его нет, closeDuration 0.28 — это мёртвая активная линия);
   пункты — блоки (номер+текст) параллельно, старт 0.14+i*0.15, 0.7s power2.out;
   Close @0.12; соцссылки @0.22+i*0.1; Escape (capture), main inert, focus
   close/toggle, active-пункт по pathname (в проде [data-nav-active-line]
   НЕ существует — подтверждено по всем rendered-dom, подсветка только opacity);
   хэндофф темы шапки на время меню (#2e2b28/#f3eee8/#5a524d, восстановление);
   клик по пункту = диссолв цветом меню (#2e2b28 fallback) → мгновенное
   закрытие → location.assign.
2. **Иконка бургера — 3 полоски** (статичная средняя y=15 + upper y=8 / lower
   y=22, обе 32): split(16/16) старт home-интро → морф в full 2s power2.out по
   гейту; открытие меню → collapsed 0.7s (остаётся средняя линия = аффорданс
   закрытия в шапке на мобиле); закрытие → full 0.7s; внутренние страницы —
   сразу full. CSS: progress-линия шапки — десктоп scaleY у ЛЕВОГО края рельса
   (left-0 в оригинале, не справа), мобайл scaleX под топ-баром; ячейка тоггла
   md: 64×64 c border-b, иконка центрирована.
3. **Переходы**: подтверждено по initPageTransitions-чанку — входной фазы
   диссолва НЕТ (uProgress 1.5 = прозрачно → −0.75 = накрыто; только cover
   перед уходом, новая страница появляется сразу). routeColor нормализует
   .html-суффиксы (rebuild MPA vs чистые пути orig).
4. **works.html полностью** (по чанку works.astro + rendered-dom): сетка
   5 карточек (evo-money, plant-tag, swisshaus, betahaus, profit-partners) с
   реальными обложками; десктоп — виртуальный горизонтальный драйв (wheel →
   addDelta ×1.05, visualLerp 0.14/0.2, lean = sign·0.5·(1−exp(−|v/ref|·0.95)),
   3D-наклон карточек rotationY/rotationX/z/scale по параметрам Se/Ce, клампы
   11/3.5/48); reveal'ы по таймингам чанка (title 0.45, карточки i·0.2, count
   1.0, длительность 0.9); **5 оверлей-панелей** с полным циклом: клон обложки
   летит в hero-слот (expo.inOut 1.15 @0.08), каскад reveal-элементов (0.86 /
   staggerEach 0.045, шаг 0.08 между стартами), линии таблицы scaleX (0.9
   power3.out stagger 0.045 @0.78), вторичные картинки галереи (@1.24), Escape,
   переключение next-link (crossfade 0.42/0.5 + ревилы), закрытие с обратным
   полётом клона (выбор картинки по перекрытию с обёрткой галереи). Lenis:
   data-lenis-prevent на панелях (их внутренний скролл нативный).
5. **about.html полностью** (по чанку about.astro): вторая горизонтальная
   история; имя — SplitType words (1.7 / stagger 0.2 / power3.out / origin
   50% 100%, @0.2), label+intro синхронизированы формулой чанка (старт = конец
   слов − (1.7ms−0.4ms+0.2+0.13·(n−1))); портрет — десктоп сразу, мобайл по
   вьюпорту/скроллу; philosophy — ревил с scale 0.7; career-таблица — ревил
   (1.02 / 0.1) + линии scaleX с точной синхронизацией (duration_i = d + P_i·0.1
   − i·0.1, где P_i — индекс последней строки ряда); lifestyle — lead
   (staggerEach 0.2) + футеры, хобби-превью: scale 0→1 (0.45 power3.out),
   z-стек, скрытие с задержкой 240ms, сброс при уходе панели; интересы
   dimmed 35% → hover полные.
6. **Кейсы /works/*.html — 5 шт** (генератор, variant="page"): секция
   relative h-dvh overflow-y-auto (не fixed), Back — ссылка на / (цвет
   перехода #262220), Next — ссылка на маршрут следующего кейса (#faf9f6);
   reveal-таймлайн M() из _slug_-чанка: gallery wrapper fade 0.72 @0.04, линии
   0.9 @0.08, каскад reveal от 0, back 0.9 @0.08, delay 0.12; pre-reveal CSS
   .work-detail-page-initial (opacity 0, reduced-motion — 1).
7. **Мобайл 390 свип** всех страниц: без JS-ошибок и overflow-x; меню 68px
   (6.8·scale), close скрыт, активный пункт подсвечен; works-карточки стекаются
   вертикально; about-история работает; кейс — галерея раскрывается.
8. Смоук чистый (errors: []), пин 11004/спейсер 11364 не изменились;
   контрольная серия rebuild-v3-1440 совпадает с rebuild-1440 (s02 — тот же
   класс таймингового артефакта ±100–900px, что и раньше).

## Что сделано за сессию 4 (2026-09-27)

1. **WebGL-галерея кейсов — полностью** (порт чанка workDetailPanel.CqkmY_CQ.js,
   параметры один в один). Новый модуль `rebuild/src/js/kit/gallery-webgl.js`:
   - **createLoopContent** — бесконечный луп: клоны детей `[data-lenis-gallery-content]`
     (`data-gallery-loop-repeat`, aria-hidden, tabindex -1), span = offsetTop первого
     клона − оригинала, клонов ≥ ceil(2·viewportH/span), remeasure/destroy.
   - **createVirtualLoop** — wheel на панели → addDelta(deltaY·1.05) → lerp 0.14 →
     wrap по span → transform translate3d(0,−p,0) контента; сглаженная скорость
     (0.28) уходит в событие `app-scroll` {detail:{delta}} на window. Reset на
     window load + первый rAF; ResizeObserver → rAF-remeasure. (В оригинале колесо
     нормализует Lenis в режиме wrapper — здесь свой listener, поведение то же.)
   - **createGalleryWebGL** — WebGL2: ортопроекция в пикселях, квад-сеть 32
     сегмента TRIANGLE_STRIP, текстуры img[data-gallery-texture] (CLAMP/LINEAR,
     FLIP_Y, кэш по src), плоскости по [data-gallery-webgl]-фигурам (позиции минус
     translate контента), MutationObserver пересобирает при добавлении клонов.
     Вершинный шейдер — волна sin(globalX/vw·π) · sign(uScroll)·|uScroll|^1.15 ·
     min(vw,vh) · 0.38; uScroll: кламп ±0.11, +0.009·delta от app-scroll, затухание
     ×0.9/кадр. Фрагментный — cover-fit UV. dpr ≤ 2, cull вне вьюпорта, рендер на
     gsap.ticker. Картинки прячутся (opacity 0) — либо сразу (панели), либо после
     первого кадра (deferTextureImageHide на кейс-страницах, без вспышки). Нет
     WebGL2 → warn, нативная галерея продолжает работать.
   - **initGalleryExperience(panel, {reduced, deferTextureImageHide})** — всё
     вместе; noop при reduced или < 768px.
2. **Интеграция**: генератор добавляет `<canvas class="wdc-gallery-canvas"
   data-gallery-webgl-canvas>` во все панели и кейс-страницы (+CSS: absolute
   inset-0 z-10, hidden → md:block). works.js: открытие панели — init опыта перед
   таймлайном, канвас fade-in 0.22 @1.18, hero остаётся 0 при активном канвасе;
   закрытие — канвас fade-out 0.28 @0, выбор клона по логике чанка (hero виден /
   лучший перекрытый ≥0.5 / без клона при прокрученной галерее), fade-in обёртки
   карточки (0.12/0.24/0.45 по случаю), destroy опыта в finish (клоны снимаются,
   transform чистится); переключение — destroy старого опыта, init нового, канвас
   fade-in 0.24 @0.44, hero = 0 при канвасе. Кейс-страницы — init сразу
   (deferTextureImageHide: true), teardown в cleanup.
3. **Проверено** (скрипт scripts/check-gallery.mjs + смоук): луп + волна визуально
   на кейсе и в панели; полный open→scroll→close и switch (клоны 10→0,
   transform очищен, карточка восстановлена); мобайл 390 — канвас скрыт, лупа нет,
   нативный скролл до Next; reduced-motion — опыт не стартует, все reveal'ы видны;
   resize при открытой панели — канвас пересчитан (688×900→518×800); Escape —
   закрытие с зачисткой; смоук /, /works.html, /works/evo-money.html — errors: [];
   pin 11004 не тронут.

### ВАЖНО про тестирование анимаций (грабли сессии 4)

In-app браузер ZCode в окклюдированной вкладке НЕ тикает rAF
(document.visibilityState = "visible", но rAF = 0 кадров) → GSAP-таймлайны и
ticker-коллбеки «замерзают», состояние выглядит как баг кода (без ошибок!).
Приёмы: скриншоты форсируют кадр (pump: несколько tab.screenshot() с паузами),
либо тестировать puppeteer-скриптами (headless рендерит постоянно). Если таймлайн
«завис» — сначала проверить rAF, потом код.

## Что сделано за сессию 5 (2026-09-27) — итерация 1 ЗАКРЫТА

1. **Докачаны pp-4..8.webp** (tools/fetch-assets.mjs, один сеанс через мост,
   5×200 OK ~96-180KB) → sync-assets → public/astro. Галерея profit-partners
   полная: проверено живым DOM — 9 фигур (hero + pp-1..8) + клоны лупа (18
   texture-нод, 9 уникальных src), канвас активен, 0 ошибок/4xx.
2. **НАЙДЕН и ПОЧИНЕН реальный баг сборки**: works/profit-partners.html НЕ
   входил в vite build (rollupOptions.input — рукописный список; dev-сервер
   отдаёт любой .html, поэтому смоуки молча пропускали). vite.config.js теперь
   генерирует входы works/* из файловой системы — новые кейсы от генератора
   автоматически попадают в dist. Проверено: все 5 кейсов в dist.
3. **Финальный чек-лист поведения** (rebuild/scripts/check-final.mjs, всё
   зелёное):
   - меню на кейс-странице: фокус → Close, Tab-цикл (14 нажатий) никогда не
     попадает в inert main, Escape → закрытие + фокус на toggle;
   - works resize 1440→1024→390: драйв перемеряется, на мобайле transform
     снят, карточки стекаются; живой ресайз 390→1024 без перезагрузки — драйв
     снова работает; about resize: спейсер 5260→3225→мобайл column/unpinned;
   - **bfcache подтверждён живьём**: home → works через меню → back — страница
     восстановилась из bfcache (проба на window выжила), пин 11004, тикер
     работает. Семантика pagehide сверена с оригинальным чанком — один в один
     (`once: true` + `n.persisted ||` cleanup);
   - свип всех 8 страниц (test E в check-final): маркеры на месте, 0 ошибок.
4. **Грабля puppeteer**: setViewport с isMobile:true ПЕРЕЗАГРУЖАЕТ страницу
   (свежая мобильная загрузка, не живой ресайз) — поэтому translate3d(0,0,0)
   на works-390 это init applyTrack(), а не артефакт; живой ресайз тестировать
   сменой только width/height.
5. **Финальный свип** compare/rebuild-final-*: home 1440/768/390 + about/
   works/case-evo/case-pp на 1440 и 390 (48+ кадров). Спейсеры совпадают с
   оригиналом (home 11364, about 5260); визуальные пары s00/s02/s05 и мобайл —
   совпадение в пределах принятых упрощений; s02 — тот же класс таймингового
   артефакта ±100–900px.

## Известные упрощения и мелкие расхождения (принято)

- **WebGL-галерея кейсов реализована (сессия 4)**: тач-драг на десктопе не
  сделан (только wheel — как у драйва works); в оригинале Lenis добавляет на
  тач-события нормализацию, поведение на тач-десктопе может чуть отличаться.
- Драг трека works на тач-десктопе не реализован (только wheel); на мобайле —
  нативный вертикальный скролл (как в orig).
- Лого KN™ — текст, а не SVG-монограмма (в orig — paths).
- Кап-высоты serif ниже оригинала (Playfair vs PP Editorial Old); переносы
  строк отличаются (Archivo vs PP Neue Montreal).
- Ранние reveal'ы после more-work ±100–900px скролла (линейное допущение
  ScrollTrigger на нелинейном мастере) — так же у оригинала.

## Ховеры services (Chapter III) — проверено и починено (сессия 3)

Симптом: клип-анимация фона карточек менялась (по computed style), но визуально
ничего не происходило. Причина: `[data-service-bg-reveal] { z-index: -1 }` при
ОТСУТСТВИИ stacking context у секции — слой падал ПОД фон панели (трек
`[data-horizontal-track]` создаёт SC через transform, фон секции красится
позже). В оригинале секция services — `relative z-1` (stacking context), поэтому
там `-z-1` работает. Фикс: `.services { z-index: 1 }` в base.css.
Параметры ховера сверены с чанком Services один в один: клипы h/v/O
(inset(100% 0 0 0) / inset(0) / inset(0 0 100% 0)), duration 0.8 power3.out,
yPercent покой 6 → открытие −3 → закрытие −9; проверено живым ховером всех 4
карточек (клип раскрывается, media −3, соседи скрыты; кадры
rebuild/smoke/services-fix-*.png).

## Статус: итерация 1 ЗАКРЫТА (2026-09-27)

Объём итерации выполнен полностью: 7/7 страниц + 5 кейсов + панели + меню +
переходы + WebGL-галерея + финальный чек-лист поведения + свип 1440/768/390
(compare/rebuild-final-*) + полная галерея profit-partners. Критерий из
PLAN.md §9 (визуальное совпадение на 3 вьюпортах + чек-лист поведения)
выполнен в пределах принятых упрощений (список выше).

Кандидаты на будущее (за пределами итерации 1):
1. kit/: вынести в shared переиспользуемые модули preloader/меню/переходы
   (сейчас часть логики размазана по pages/*.js) — по задумке PLAN.md §8.
2. Итерация 2: выбрать следующий сайт-мишень (методология в PLAN.md).
3. Опционально для итерации 1: тач-драг галереи/драйва works на тач-десктопе.

### Запуск rebuild

```
cd sites/khanhnguyen-design/rebuild
npm run dev        # или: npx vite build && npx vite preview --port 4199
```
Контрольные кадры: `node tools/shot.mjs --url http://localhost:4199/ --out
sites/khanhnguyen-design/compare --slug rebuild-v3 --viewports 1440x900 --steps 5
--no-proxy --intro-wait 11000` (шаги скролла = scrollHeight/5 — совпадают с
orig-серией). Страницы: /, /about.html, /works.html, /works/<case>.html.
