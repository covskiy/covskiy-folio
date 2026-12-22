// Генератор кейс-страниц works/<case>.html из scripts/works-data.json.
// Запуск: npm run gen:works (или node scripts/gen-works.mjs).
// Тексты и факты кейсов ведутся в works-data.json; works.html
// генератор НЕ трогает — карточки там правятся руками.
// Сгенерированные страницы коммитятся.
// figureNotes — необязательные заметки/промты будущих иллюстраций:
// попадают в разметку HTML-комментариями внутри фигур галереи.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(root, "scripts", "works-data.json"), "utf8"));

// ссылки «следующий проект» должны указывать на существующий кейс;
// тона плейсхолдеров — из палитры components/work-cover.css
const TONES = new Set(["linen", "bronze", "ink"]);
for (const [id, d] of Object.entries(data)) {
  if (!data[d.next]) throw new Error(`works-data.json: ${id}.next → неизвестный кейс "${d.next}"`);
  if (!TONES.has(d.tone)) {
    throw new Error(
      `works-data.json: ${id}.tone → "${d.tone}", ждётся один из: ${[...TONES].join(", ")}`,
    );
  }
  if (!Array.isArray(d.figures) || d.figures.length === 0 || d.figures.some((t) => !TONES.has(t))) {
    throw new Error(
      `works-data.json: ${id}.figures → непустой массив тонов (${[...TONES].join(", ")})`,
    );
  }
  if (
    d.figureNotes !== undefined &&
    (!Array.isArray(d.figureNotes) ||
      d.figureNotes.length !== d.figures.length ||
      d.figureNotes.some((n) => typeof n !== "string" || n.includes("--")))
  ) {
    throw new Error(
      `works-data.json: ${id}.figureNotes → массив строк той же длины, что figures, без «--» (ломает HTML-комментарий)`,
    );
  }
}

const mask = (text) => `<span class="line-mask"><span data-line>${text}</span></span>`;
const td = (text) => `<p class="case-td" data-work-detail-reveal>${mask(text)}</p>`;
const LINE = `<span class="case-line" data-work-detail-line aria-hidden="true"></span>`;
// строка таблицы: опциональные волосяные линии сверху/снизу
const tr = (cells, { top = false, bottom = false } = {}) =>
  `<div class="case-tr">${top ? LINE : ""}${cells}${bottom ? LINE : ""}</div>`;

const BACK_SVG = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10.5 3 5.5 8l5 5" stroke="currentColor" stroke-width="1.2"/></svg>`;
const LIVE_SVG = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" stroke="currentColor" stroke-width="1.2"/></svg>`;

const previewCell = (url) =>
  `<a class="case-live" href="${url}" target="_blank" rel="noopener noreferrer" data-work-detail-reveal><span class="line-mask"><span data-line>Открыть ${LIVE_SVG}</span></span></a>`;

// таблица деталей: Клиент / Год / (Превью, если есть) / Роль
const detailRows = (d) => {
  const rows = [tr(td("Клиент") + td(d.client), { top: true, bottom: true })];
  if (d.year) rows.push(tr(td("Год") + td(d.year), { bottom: true }));
  if (d.preview) rows.push(tr(td("Превью") + previewCell(d.preview), { bottom: true }));
  rows.push(
    tr(
      td("Роль") +
        `<ul class="case-scope">${d.scope.map((s) => `<li data-work-detail-reveal>${mask(s)}</li>`).join("")}</ul>`,
    ),
  );
  return rows.join("\n              ");
};

// «следующий проект» — на кейс-странице ссылка (не переключатель панелей):
// цвет перехода — paper кейсов
const nextLink = (d) =>
  `<a class="case-next-link" href="/works/${d.next}.html" data-work-detail-reveal data-transition-color="#faf9f6">${data[d.next].shortTitle}</a>`;

// лента галереи: по фигуре-плейсхолдеру на тон из figures (первая — hero,
// по конвенции совпадает с tone карточки). Ленту ведёт anim/case-gallery.ts
const figuresLoop = (d) =>
  d.figures
    .map((t, i) => {
      const media = d.figureMedia?.[i];
      const comment = d.figureNotes ? `\n                <!-- ${d.figureNotes[i]} -->` : "";
      const state = media ? ` data-case-figure="${media.src ? "image" : "pending"}"` : "";
      // srcset/sizes — опциональные тиры десктопа; mobileSrcset — тиры
      // мобильного source (picture): на мобиле hero отдаётся портретным
      // кропом (4:5), на десктопе мастером 4:3 под object-fit: cover
      const srcsetAttrs = media?.srcset
        ? ` srcset="${media.srcset}"${media.sizes ? ` sizes="${media.sizes}"` : ""}`
        : "";
      // PNG-фолбэк (pngSrc / mobilePngSrc — минимальный тир): браузеру без
      // WebP источники маркируются type="image/webp", а <img> остаётся
      // без srcset — иначе фолбэк выбрал бы WebP-строки из srcset
      const png = media?.pngSrc;
      const webpType = png ? ` type="image/webp"` : "";
      const mobileSource = media?.mobileSrcset
        ? `<source media="(max-width: 767px)"${webpType} srcset="${media.mobileSrcset}"${media.mobileSizes ? ` sizes="${media.mobileSizes}"` : ""} />${media.mobilePngSrc ? `<source media="(max-width: 767px)" type="image/png" srcset="${media.mobilePngSrc}" />` : ""}`
        : "";
      const desktopSource = png && media.srcset ? `<source${webpType}${srcsetAttrs} />` : "";
      const image = media?.src
        ? `<picture>${mobileSource}${desktopSource}<img class="case-image" src="${png ?? media.src}"${png ? "" : srcsetAttrs} alt="${media.alt}" loading="lazy" decoding="async" /></picture>`
        : `<svg
                    class="work-cover work-cover--${t}"
                    viewBox="0 0 401 300"
                    preserveAspectRatio="none"
                    focusable="false"
                  >
                    <rect width="401" height="300"></rect>
                    <path d="M0 0L401 300"></path>
                  </svg>`;
      // figureMedia[].video — ролик в той же фигуре. <picture> остаётся
      // фоллбеком (reduced-motion / no-js / сбой загрузки); loop не ставим:
      // один проигрыш заканчивается стоп-кадром hero, как и скриншот.
      const video = media?.video
        ? `<video class="case-image case-video" data-case-video muted playsinline preload="none" poster="${media.video.poster}" aria-label="${media.video.alt ?? media.alt}">${media.video.sources
            .map(
              (s) =>
                `<source media="${s.media}" type="video/webm" src="${s.webm}" /><source media="${s.media}" type="video/mp4" src="${s.mp4}" />`,
            )
            .join("")}</video>`
        : "";
      const pending =
        media && !media.src
          ? `<div class="case-cover-pending"><span class="case-label">Иллюстрация готовится</span><p>${media.title ?? d.title}</p></div>`
          : "";
      const caption = media?.caption
        ? `<figcaption class="case-caption">${media.caption}</figcaption>`
        : "";
      const coverClass = media?.fit === "cover" ? " case-fig--cover" : "";
      return `<figure class="case-fig${coverClass}"${state}>${comment}
                <div class="case-fig-media">
                  ${image}${video}${pending}
                </div>${caption ? `\n                ${caption}` : ""}
              </figure>`;
    })
    .join("\n              ");

const caseSections = (d) =>
  (d.sections ?? [])
    .map(
      (section) => `<div class="case-row">
                <h2 class="case-label" data-work-detail-reveal>${mask(section.label)}</h2>
                <div class="case-body">
                  ${section.paragraphs.map((text) => `<p class="case-text" data-work-detail-reveal>${text}</p>`).join("\n                  ")}
                </div>
              </div>`,
    )
    .join("\n              ");

// ── Общая обвязка страницы: шапка, меню, планшетный notice ──
// Синхронизирована с works.html (там комментарии — источник правды);
// правки шапки/меню делать в ОБОИХ местах или перенести в генератор.
const CHROME = `
    <!-- data-intro-header: шапка доезжает fade'ом 0.8s (common.ts) -->
    <header data-intro-header>
      <a class="header-logo" href="/" aria-label="Covskiy — home">
        <!-- Контурная наковальня (контур favicon.svg): currentColor,
             чтобы перекрашиваться красками шапки по секциям. -->
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M7 10H6a4 4 0 0 1-4-4a1 1 0 0 1 1-1h4m0 0a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1a7 7 0 0 1-7 7H8a1 1 0 0 1-1-1zm2 7v5m6-5v5M5 20a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1"
          />
        </svg>
      </a>

      <button
        class="menu-toggle"
        data-menu-toggle
        type="button"
        disabled
        aria-expanded="false"
        aria-label="Открыть меню"
      >
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect y="15" width="32" height="2" fill="currentColor"></rect>
          <rect data-menu-icon-bar="lower" y="22" width="32" height="2" fill="currentColor"></rect>
          <rect data-menu-icon-bar="upper" y="8" width="32" height="2" fill="currentColor"></rect>
        </svg>
      </button>

      <span class="rail-text">Folio — Edition</span>
      <!-- До fullscreen-меню (Фаза 4) имя в рельсе — путь на home -->
      <a class="rail-name" href="/">Covskiy<span class="rail-name-tm"> TM</span></a>
      <span class="rail-year">© 2026</span>
      <div class="rail-progress" data-header-scroll-progress aria-hidden="true"></div>
    </header>

    <!-- Полноэкранное меню: <dialog> без JS просто не открывается.
         Владелец — anim/menu.ts, стили — components/menu.css; тоггл
         выше disabled до page-ready. -->
    <dialog class="menu" data-menu aria-label="Навигация по сайту">
      <div class="menu-reveal" data-menu-panel>
        <button
          class="menu-close"
          type="button"
          data-menu-close
          data-from-link-underline
          aria-label="Закрыть меню"
        >
          <span data-line>Закрыть</span>
        </button>
        <div class="menu-band">
          <div class="menu-band-inner">
            <nav class="menu-nav" aria-label="Разделы">
              <a data-nav-item href="/">
                <span class="menu-num" data-menu-num><span data-line>01.</span></span>
                <span class="menu-text" data-menu-text><span data-line>Главная</span></span>
              </a>
              <a data-nav-item href="/about.html">
                <span class="menu-num" data-menu-num><span data-line>02.</span></span>
                <span class="menu-text" data-menu-text><span data-line>Обо мне</span></span>
              </a>
              <a data-nav-item href="/works.html">
                <span class="menu-num" data-menu-num><span data-line>03.</span></span>
                <span class="menu-text" data-menu-text><span data-line>Работы</span></span>
              </a>
              <a data-nav-item href="/works.html#contact">
                <span class="menu-num" data-menu-num><span data-line>04.</span></span>
                <span class="menu-text" data-menu-text><span data-line>Контакты</span></span>
              </a>
            </nav>
            <nav class="menu-social" aria-label="Контакты">
              <a
                data-social-link
                data-to-link-underline
                href="https://t.me/devCovskiy"
                target="_blank"
                rel="noreferrer"
              >
                <span data-line>Telegram — @devCovskiy</span>
              </a>
              <a data-social-link data-to-link-underline href="mailto:covskiy@yandex.ru">
                <span data-line>covskiy@yandex.ru</span>
              </a>
            </nav>
          </div>
        </div>
      </div>
    </dialog>

    <!-- Планшетный notice «поверните экран»: показывает CSS по media-query
         (768–1024px, portrait); замок скролла держит
         anim/tablet-orientation-notice.ts. -->
    <div class="tablet-orientation-notice" role="status" aria-live="polite">
      <div class="tablet-orientation-notice-inner">
        <div class="tablet-orientation-notice-icon" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <path
              d="M13 12H35C36.6569 12 38 13.3431 38 15V33C38 34.6569 36.6569 36 35 36H13C11.3431 36 10 34.6569 10 33V15C10 13.3431 11.3431 12 13 12Z"
              stroke="currentColor"
              stroke-width="2"
            ></path>
            <path
              d="M17 8L13 12L17 16"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            ></path>
            <path
              d="M31 40L35 36L31 32"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            ></path>
          </svg>
        </div>
        <p class="tablet-orientation-notice-title">Поверните экран</p>
        <p class="tablet-orientation-notice-text">
          Для лучшего просмотра поверните планшет горизонтально.
        </p>
      </div>
    </div>
`;

const casePage = (id, d) => `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <title>Covskiy™ — ${d.title}</title>
    <meta
      name="description"
      content="${d.description}"
    />
  </head>

  <body data-page="works-case">
${CHROME}
    <div class="story">
      <main>
        <!-- Кейс (variant="page"): секция со ВНУТРЕННИМ
             скроллом (data-lenis-prevent гасит перехват Lenis), reveal-
             таймлайн ведёт anim/works-detail.ts, стили —
             pages/works-case.css. Заголовок/обзор/next-link — без ручных
             масок: строки режет SplitType (переносы длинных названий). -->
        <section
          class="case-page"
          data-section="work-detail"
          data-work-detail-panel
          data-work-detail-variant="page"
          data-work-detail-id="${id}"
          data-header-bg="var(--color-paper)"
          data-header-text="var(--color-ink)"
          data-header-border="var(--color-line-light)"
          data-lenis-prevent
          aria-label="${d.title} — кейс"
        >
          <div class="case-copy">
            <div class="case-head">
              <!-- Back ведёт на список работ: карточки живут там, а не на home -->
              <a
                class="case-back"
                href="/works.html"
                data-work-detail-back
                data-transition-color="#edeae6"
              >
                <span class="line-mask"><span data-line>${BACK_SVG} Назад</span></span>
              </a>
              <h1 class="case-title" data-work-detail-reveal>${d.title}</h1>${d.subtitle ? `\n              <p class="case-subtitle" data-work-detail-reveal>${d.subtitle}</p>` : ""}
            </div>

            <div class="case-info">
              <div class="case-row">
                <p class="case-label" data-work-detail-reveal>${mask("Обзор")}</p>
                <p class="case-text" data-work-detail-reveal>${d.overview}</p>
              </div>
              <div class="case-row">
                <p class="case-label" data-work-detail-reveal>${mask("Детали")}</p>
                <div class="case-table">
              ${detailRows(d)}
                </div>
              </div>${d.sections ? `\n              ${caseSections(d)}` : ""}
            </div>
          </div>

          <div class="case-gallery" data-work-detail-gallery aria-label="Галерея кейса">
            <!-- Лента галереи: фигуры-плейсхолдеры по тонам figures из
                 works-data.json (components/work-cover.css), hero — первой.
                 Обёртку ведёт reveal-таймлайн (fade 0.72 @0.04), ленту —
                 case-gallery.ts (scrub по внутреннему скроллу секции);
                 WebGL-волна — опционально в самом конце. -->
            <div class="case-gallery-content" data-lenis-gallery-content>
              ${figuresLoop(d)}
            </div>

            <!-- «Следующий проект» — после ленты, в хвосте галереи:
                 не мелькает в копи-колонке во время просмотра слайдов,
                 переход — по желанию после полного просмотра. Именно
                 sibling галереи-ленты (не внутри неё): sticky-фигуры
                 ограничены content-box gallery-content и на максимальном
                 скролле освободят место этому блоку. -->
            <div class="case-next">
              <p class="case-label" data-work-detail-reveal>${mask("Следующий проект")}</p>
              ${nextLink(d)}
            </div>
          </div>
        </section>
      </main>
    </div>

    <!-- Шторка перехода между страницами: цвет пишет transition.ts -->
    <div class="page-transition" data-page-transition></div>

    <script type="module" src="/src/pages/works-case.ts"></script>
  </body>
</html>
`;

mkdirSync(join(root, "works"), { recursive: true });
for (const [id, d] of Object.entries(data)) {
  const file = join(root, "works", `${id}.html`);
  writeFileSync(file, casePage(id, d));
  console.log(`works/${id}.html written, ${casePage(id, d).length} bytes`);
}
