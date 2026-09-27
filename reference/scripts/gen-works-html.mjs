// Генератор works.html из scripts/works-data.json (извлечено из raw/works/rendered-dom.html).
// Запуск: node scripts/gen-works-html.mjs
import { readFileSync, writeFileSync } from "node:fs";

const data = JSON.parse(readFileSync("scripts/works-data.json", "utf8"));
// overview-тексты из ручной выжимки rendered-dom (в JSON не попали)
const overviews = {
  "evo-money":
    "A digital lending experience designed to make the borrowing process simpler, clearer, and more accessible for everyday financial needs.",
  "plant-tag":
    "A plant care app designed to help users keep track of their plants, care routines, reminders, and growing progress.",
  swisshaus:
    "An e-commerce website for a furniture brand, bringing together collections of tables, chairs, storage, and sofas with product details and an online shopping experience.",
  betahaus:
    "A website for a real estate and asset management company, presenting its projects, expertise, company information, and related content.",
  "profit-partners":
    "A financial services website covering investment management, wealth management, research, and other financial services, alongside company information and insights.",
};
for (const [id, d] of Object.entries(data)) d.overview = overviews[id];

const cats = {
  "evo-money": "Fintech — 2026",
  "plant-tag": "Lifestyle — 2025",
  swisshaus: "E-commerce — 2025",
  betahaus: "Real Estate — 2024",
  "profit-partners": "Financial Services — 2024",
};

const BACK_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true"><path d="M10.5 3 5.5 8l5 5" stroke="currentColor" stroke-width="1.2"/></svg>`;
const LIVE_SVG = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true"><path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10" stroke="currentColor" stroke-width="1.2"/></svg>`;

const mask = (text, cls = "") => `<span class="wdc-mask${cls ? " " + cls : ""}"><span data-line>${text}</span></span>`;
// в extracted src лежит "/_astro/<file>" — в rebuild ассеты лежат в /astro/
const astroSrc = (src) => src.replace(/^\/_astro\//, "");

const card = (id, num, d) => `<article class="works-card" data-works-card data-works-project-id="${id}" role="listitem">
          <div class="works-card-inner" data-works-card-inner>
            <div class="works-card-transform" data-works-card-transform>
              <a class="works-card-link" href="#work-${id}" data-works-card-link aria-controls="work-detail-${id}">
                <div class="works-card-media" data-reveal-image-shell data-works-card-media>
                  <div class="works-card-shade" data-reveal-image-overlay aria-hidden="true"></div>
                  <div class="works-card-image" data-reveal-image data-works-card-image>
                    <img src="/astro/${astroSrc(d.figures[0].src)}" alt="" loading="lazy" decoding="async" width="${d.figures[0].w}" height="${d.figures[0].h}">
                  </div>
                </div>
              </a>
              <div class="works-card-caption">
                <p class="works-card-num" data-reveal-line>${num}.</p>
                <div class="works-card-meta">
                  <p class="works-card-cat" data-reveal-line>${cats[id]}</p>
                  <p class="works-card-name" data-reveal-line>${d.title}</p>
                </div>
              </div>
            </div>
          </div>
        </article>`;

const tr = (cells, { top = false, bottom = false } = {}) => `<div class="wdc-tr">
              ${top ? `<span class="wdc-line" data-work-detail-line aria-hidden="true"></span>` : ""}
              ${cells}
              ${bottom ? `<span class="wdc-line" data-work-detail-line aria-hidden="true"></span>` : ""}
            </div>`;
const td = (text) => `<p class="wdc-td" data-work-detail-reveal>${mask(text)}</p>`;

const panel = (id, d, { variant = "overlay" } = {}) => {
  const isPage = variant === "page";
  const figures = d.figures
    .map(
      (f) => `<figure class="wdc-fig" data-gallery-item>
            <div class="wdc-fig-media" data-gallery-webgl><img src="/astro/${astroSrc(f.src)}" alt="" data-gallery-texture${f.hero ? " data-work-detail-hero-image" : ""} loading="lazy" decoding="async" width="${f.w}" height="${f.h}"></div>
          </figure>`,
    )
    .join("\n        ");
  const back = isPage
    ? `<a class="wdc-back" href="/" data-work-detail-back data-transition-color="#262220">
            <span class="wdc-back-line" data-line>${BACK_SVG} Back</span>
          </a>`
    : `<button type="button" class="wdc-back" data-work-detail-close data-from-link-underline>
            <span class="wdc-back-line" data-line>${BACK_SVG} Back</span>
          </button>`;
  const nextLink = isPage
    ? `<a class="wdc-next-link" href="/works/${d.next.id}.html" data-work-detail-reveal data-transition-color="#faf9f6">${mask(d.next.label)}</a>`
    : `<a class="wdc-next-link" href="#work-${d.next.id}" data-work-detail-next-link data-work-detail-reveal data-transition-color="#faf9f6">${mask(d.next.label)}</a>`;
  const pageAttrs = isPage
    ? `data-work-detail-variant="page"`
    : `data-work-detail-variant="overlay" aria-hidden="true" inert`;
  const sectionClass = isPage ? "wdc wdc--page work-detail-page-initial" : "wdc";
  return `<section class="${sectionClass}" id="work-detail-${id}" data-section="work-detail" data-work-detail-panel data-lenis-prevent data-work-detail-id="${id}" ${pageAttrs} data-header-bg="#faf9f6" data-header-text="#2e2b28" data-header-border="#b8b3ac" aria-label="${d.title} — project details">
      <div class="wdc-copy" data-work-detail-copy>
        <div class="wdc-head">
          ${back}
          <h1 class="wdc-title" data-work-detail-reveal>${mask(d.title)}</h1>
        </div>
        <div class="wdc-info">
          <div class="wdc-row">
            <p class="wdc-label" data-work-detail-reveal>${mask("Overview")}</p>
            <p class="wdc-text" data-work-detail-reveal>${d.overview}</p>
          </div>
          <div class="wdc-row">
            <p class="wdc-label" data-work-detail-reveal>${mask("Details")}</p>
            <div class="wdc-table">
              ${tr(td("Client") + td(d.client), { top: true, bottom: true })}
              ${tr(td("Year") + td(d.year), { bottom: true })}
              ${tr(
                td("Preview") +
                  `<a class="wdc-live" href="${d.preview}" target="_blank" rel="noopener noreferrer" data-work-detail-reveal><span class="wdc-mask-inline"><span data-line>See It Live ${LIVE_SVG}</span></span></a>`,
                { bottom: true },
              )}
              ${tr(td("Scope") + `<ul class="wdc-scope">${d.scope.map((s) => `<li data-work-detail-reveal>${mask(s)}</li>`).join("")}</ul>`)}
            </div>
          </div>
        </div>
        <div class="wdc-next wdc-next--desktop">
          <div class="wdc-next-label">
            <p class="wdc-label" data-work-detail-reveal>${mask("Next projects")}</p>
          </div>
          ${nextLink}
        </div>
      </div>
      <div class="wdc-gallery" data-work-detail-gallery aria-label="Project gallery">
        <canvas class="wdc-gallery-canvas" data-gallery-webgl-canvas aria-hidden="true"></canvas>
        <div class="wdc-gallery-content" data-lenis-gallery-content>
        ${figures}
        </div>
        <div class="wdc-next wdc-next--mobile">
          <p class="wdc-label" data-work-detail-reveal>${mask("Next projects")}</p>
          ${nextLink}
        </div>
      </div>
    </section>`;
};

const ids = Object.keys(data);
const cards = ids.map((id, i) => card(id, String(i + 1).padStart(2, "0"), data[id])).join("\n        ");
const panels = ids.map((id) => panel(id, data[id])).join("\n    ");

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width" />
    <link rel="icon" href="data:," />
    <title>Khanh Nguyen — Independent Designer</title>
  </head>
  <body>

    <div id="dissolve-mount"></div>
    <header class="site-header" data-intro-header>
      <button id="menu-toggle" type="button" aria-expanded="false" aria-label="Open menu">
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect y="15" width="32" height="2" fill="currentColor"></rect>
          <rect data-menu-icon-bar="lower" y="22" width="32" height="2" fill="currentColor"></rect>
          <rect data-menu-icon-bar="upper" y="8" width="32" height="2" fill="currentColor"></rect>
        </svg>
      </button>
      <span class="rail-text">Folio — Edition</span>
      <span class="rail-name">Khanhnguyen™</span>
      <span class="rail-year">©2026</span>
      <div class="rail-progress" data-header-scroll-progress aria-hidden="true"></div>
    </header>
    <dialog id="fullscreen-menu" class="menu" data-menu aria-label="Site navigation">
      <div class="menu-reveal" data-menu-panel>
        <button type="button" class="menu-close" data-menu-close data-from-link-underline aria-label="Close menu"><span data-line>Close</span></button>
        <div class="menu-band">
          <div class="menu-band-inner">
            <nav class="menu-nav" aria-label="Primary">
              <a data-nav-item href="/"><span class="menu-num"><span data-line>01.</span></span><span class="menu-text"><span data-line>Home</span></span></a>
              <a data-nav-item href="/about.html"><span class="menu-num"><span data-line>02.</span></span><span class="menu-text"><span data-line>About</span></span></a>
              <a data-nav-item href="/works.html"><span class="menu-num"><span data-line>03.</span></span><span class="menu-text"><span data-line>Works</span></span></a>
              <a data-nav-item href="mailto:kennguyen02587@gmail.com"><span class="menu-num"><span data-line>04.</span></span><span class="menu-text"><span data-line>Contact</span></span></a>
            </nav>
            <nav class="menu-social" aria-label="Social">
              <a data-social-link data-to-link-underline href="https://www.instagram.com/khanh_nguyen_des/" target="_blank" rel="noreferrer"><span data-line>Instagram</span></a>
              <a data-social-link data-to-link-underline href="https://www.behance.net/kennguyen034b8/" target="_blank" rel="noreferrer"><span data-line>Behance</span></a>
              <a data-social-link data-to-link-underline href="https://www.linkedin.com/in/khanh-nguyen-6b47a3177/" target="_blank" rel="noreferrer"><span data-line>Linkedin</span></a>
            </nav>
          </div>
        </div>
      </div>
    </dialog>
    <main>
      <section class="works-page" data-section="works-all" data-header-bg="#edeae6" data-header-text="#2e2b28" data-header-border="#b8b3ac" aria-label="All work">
        <div class="works-stage" data-works-stage>
          <header class="works-head">
            <h1 class="works-title" data-animate="works-title" data-reveal-line><span class="line-mask"><span data-line>All work</span></span></h1>
            <p class="works-count" data-animate="works-count" data-reveal-line aria-label="5 projects"><span class="line-mask"><span data-line>(5)</span></span></p>
          </header>
          <div class="works-viewport" data-works-viewport>
            <div class="works-track" data-works-track role="list" aria-label="Project gallery">
        ${cards}
              <div class="works-track-spacer" aria-hidden="true"></div>
            </div>
          </div>
        </div>
    ${panels}
      </section>
    </main>
    <script type="module" src="/src/js/pages/common.js"></script>
  </body>
</html>
`;
writeFileSync("works.html", html);
console.log("works.html written,", html.length, "bytes");

// ——— кейс-страницы /works/<id>.html (variant="page") ———
for (const id of ids) {
  const d = data[id];
  const caseHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width" />
    <link rel="icon" href="data:," />
    <title>Khanh Nguyen — Independent Designer</title>
  </head>
  <body>

    <div id="dissolve-mount"></div>
    <header class="site-header" data-intro-header>
      <button id="menu-toggle" type="button" aria-expanded="false" aria-label="Open menu">
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect y="15" width="32" height="2" fill="currentColor"></rect>
          <rect data-menu-icon-bar="lower" y="22" width="32" height="2" fill="currentColor"></rect>
          <rect data-menu-icon-bar="upper" y="8" width="32" height="2" fill="currentColor"></rect>
        </svg>
      </button>
      <span class="rail-text">Folio — Edition</span>
      <span class="rail-name">Khanhnguyen™</span>
      <span class="rail-year">©2026</span>
      <div class="rail-progress" data-header-scroll-progress aria-hidden="true"></div>
    </header>
    <dialog id="fullscreen-menu" class="menu" data-menu aria-label="Site navigation">
      <div class="menu-reveal" data-menu-panel>
        <button type="button" class="menu-close" data-menu-close data-from-link-underline aria-label="Close menu"><span data-line>Close</span></button>
        <div class="menu-band">
          <div class="menu-band-inner">
            <nav class="menu-nav" aria-label="Primary">
              <a data-nav-item href="/"><span class="menu-num"><span data-line>01.</span></span><span class="menu-text"><span data-line>Home</span></span></a>
              <a data-nav-item href="/about.html"><span class="menu-num"><span data-line>02.</span></span><span class="menu-text"><span data-line>About</span></span></a>
              <a data-nav-item href="/works.html"><span class="menu-num"><span data-line>03.</span></span><span class="menu-text"><span data-line>Works</span></span></a>
              <a data-nav-item href="mailto:kennguyen02587@gmail.com"><span class="menu-num"><span data-line>04.</span></span><span class="menu-text"><span data-line>Contact</span></span></a>
            </nav>
            <nav class="menu-social" aria-label="Social">
              <a data-social-link data-to-link-underline href="https://www.instagram.com/khanh_nguyen_des/" target="_blank" rel="noreferrer"><span data-line>Instagram</span></a>
              <a data-social-link data-to-link-underline href="https://www.behance.net/kennguyen034b8/" target="_blank" rel="noreferrer"><span data-line>Behance</span></a>
              <a data-social-link data-to-link-underline href="https://www.linkedin.com/in/khanh-nguyen-6b47a3177/" target="_blank" rel="noreferrer"><span data-line>Linkedin</span></a>
            </nav>
          </div>
        </div>
      </div>
    </dialog>
    <main>
    ${panel(id, d, { variant: "page" })}
    </main>
    <script type="module" src="/src/js/pages/common.js"></script>
  </body>
</html>
`;
  writeFileSync(`works/${id}.html`, caseHtml);
  console.log(`works/${id}.html written,`, caseHtml.length, "bytes");
}
