// Одноразовый генератор стабов внутренних страниц ребилда.
import fs from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const headerMarkup = `
    <div id="dissolve-mount"></div>
    <header class="site-header" data-intro-header>
      <button id="menu-toggle" type="button" aria-expanded="false" aria-label="Open menu">
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect data-menu-icon-bar="lower" y="15" width="16" height="2" fill="currentColor"></rect>
          <rect data-menu-icon-bar="upper" x="16" y="8" width="16" height="2" fill="currentColor"></rect>
        </svg>
      </button>
      <span class="rail-text">Folio — Edition</span>
      <span class="rail-name">Portfolio&trade;</span>
      <span class="rail-year">&copy;2026</span>
    </header>
    <div class="menu" data-menu aria-label="Site navigation">
      <div data-menu-panel>
        <button type="button" data-menu-close data-from-link-underline>Close</button>
        <nav class="menu-nav" aria-label="Primary">
          <a data-nav-item href="/"><span class="menu-num">01.</span><span class="menu-text"><span data-line>Home</span></span></a>
          <a data-nav-item href="/about.html"><span class="menu-num">02.</span><span class="menu-text"><span data-line>About</span></span></a>
          <a data-nav-item href="/works.html"><span class="menu-num">03.</span><span class="menu-text"><span data-line>Works</span></span></a>
          <a data-nav-item href="/#contact"><span class="menu-num">04.</span><span class="menu-text"><span data-line>Contact</span></span></a>
        </nav>
        <nav class="menu-social" aria-label="Social">
          <a data-to-link-underline href="https://www.instagram.com">Instagram</a>
          <a data-to-link-underline href="https://www.behance.net">Behance</a>
          <a data-to-link-underline href="https://www.linkedin.com">Linkedin</a>
        </nav>
      </div>
    </div>`;

const page = (title, active, body) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width" />
    <link rel="icon" href="data:," />
    <title>${title} — Rebuild</title>
  </head>
  <body>
${headerMarkup}
    <main>
      <section class="panel panel--paper" data-header-bg="#faf9f6" data-header-text="#262220" aria-label="${title}">
        <div class="section-pad" style="min-height: 100vh; justify-content: center; display: flex; flex-direction: column; gap: var(--spacing)">
          <p class="section-label" data-reveal-line>${active}</p>
          ${body}
          <p><a data-to-link-underline href="/">← Home</a></p>
        </div>
      </section>
    </main>
    <script type="module" src="/src/js/pages/common.js"></script>
  </body>
</html>
`;

const worksList = `
          <ul style="list-style: none; font-size: var(--list-fs); font-family: var(--font-serif); text-transform: uppercase">
            <li data-reveal-line><a data-to-link-underline href="/works/evo-money.html">EVO Money</a></li>
            <li data-reveal-line><a data-to-link-underline href="/works/plant-tag.html">Plant Tag</a></li>
            <li data-reveal-line><a data-to-link-underline href="/works/swisshaus.html">Swiss Haus</a></li>
            <li data-reveal-line><a data-to-link-underline href="/works/betahaus.html">Betahaus</a></li>
          </ul>`;

const stub = (paragraph) => `<p data-reveal-line style="max-width: 40ch; font-size: var(--text-xl)">${paragraph}</p>`;

const pages = {
  "about.html": ["About", "About", stub("Independent designer crafting digital products, brand experiences, and thoughtful interactions.")],
  "works.html": ["Works", "Selected work", worksList],
  "works/evo-money.html": ["EVO Money", "01 — EVO Money", stub("Case study placeholder — structure and behavior to be rebuilt in a follow-up iteration.")],
  "works/plant-tag.html": ["Plant Tag", "02 — Plant Tag", stub("Case study placeholder — structure and behavior to be rebuilt in a follow-up iteration.")],
  "works/swisshaus.html": ["Swiss Haus", "03 — Swiss Haus", stub("Case study placeholder — structure and behavior to be rebuilt in a follow-up iteration.")],
  "works/betahaus.html": ["Betahaus", "04 — Betahaus", stub("Case study placeholder — structure and behavior to be rebuilt in a follow-up iteration.")],
};

for (const [file, [title, active, body]] of Object.entries(pages)) {
  const target = join(root, file);
  fs.mkdirSync(dirname(target), { recursive: true });
  fs.writeFileSync(target, page(title, active, body));
  console.error("ok:", file);
}
