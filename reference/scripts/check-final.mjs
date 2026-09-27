// Финальный чек-лист поведения (сессия 5):
//   A. меню на кейс-странице — фокус, Tab-цикл вне inert main, Escape, возврат фокуса
//   B. works.html — resize 1440 → 1024 → 390 (драйв пересчитывается, на мобайле
//      transform снят, без overflow-x)
//   C. about.html — resize 1440 → 768 → 390 (пин перестроен, мобайл-колонка)
//   D. навигация home → works через меню и назад: pagehide-cleanup / bfcache,
//      home функционален после возврата
// Запуск: node scripts/check-final.mjs [baseUrl]
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://localhost:4199";
const candidates = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].filter((p) => p && fs.existsSync(p));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: candidates[0], headless: true, protocolTimeout: 120000 });
const results = {};
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text().slice(0, 200)));

  // ——— A. меню на кейс-странице: фокус и Tab-цикл ———
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/works/evo-money.html`, { waitUntil: "domcontentloaded" });
  await sleep(2500);
  await page.click("#menu-toggle");
  await sleep(1600);
  results.menuCase = await page.evaluate(() => {
    const menu = document.querySelector("[data-menu]");
    const main = document.querySelector("main");
    const inMain = () => main.contains(document.activeElement) && !main.hasAttribute("inert");
    return {
      open: menu.open,
      ariaExpanded: document.querySelector("#menu-toggle").getAttribute("aria-expanded"),
      mainInert: main.hasAttribute("inert"),
      focusOnClose: document.activeElement === menu.querySelector("[data-menu-close]"),
    };
  });
  // Tab-цикл: 14 нажатий должны обойтись без попадания в main
  await page.keyboard.press("Tab");
  const tabCycle = [];
  for (let i = 0; i < 13; i++) {
    tabCycle.push(
      await page.evaluate(() => {
        const main = document.querySelector("main");
        const a = document.activeElement;
        return {
          tag: a.tagName.toLowerCase(),
          where: a.closest("[data-menu]") ? "menu" : a.closest("[data-intro-header]") ? "header" : a === document.body ? "body" : main.contains(a) ? "main!" : "other",
        };
      }),
    );
    await page.keyboard.press("Tab");
    await sleep(40);
  }
  results.menuTabCycle = {
    neverInMain: tabCycle.every((t) => t.where !== "main!"),
    last: tabCycle.at(-1),
  };
  await page.keyboard.press("Escape");
  await sleep(1400);
  results.menuEscape = await page.evaluate(() => {
    const menu = document.querySelector("[data-menu]");
    return {
      closed: !menu.open,
      ariaExpanded: document.querySelector("#menu-toggle").getAttribute("aria-expanded"),
      focusOnToggle: document.activeElement === document.querySelector("#menu-toggle"),
      mainInertGone: !document.querySelector("main").hasAttribute("inert"),
    };
  });

  // ——— B. works.html: resize-свип ———
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/works.html`, { waitUntil: "domcontentloaded" });
  await sleep(3000);
  const driveAt = async () => {
    await page.mouse.wheel({ deltaY: 800 });
    await sleep(500);
    return page.evaluate(() => ({
      transform: document.querySelector("[data-works-track]").style.transform,
      overflowX: document.body.scrollWidth > innerWidth,
    }));
  };
  results.works1440 = await driveAt();
  await page.setViewport({ width: 1024, height: 768 });
  await sleep(1200);
  results.works1024 = await driveAt();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await sleep(1500);
  results.works390 = await page.evaluate(() => ({
    transform: document.querySelector("[data-works-track]").style.transform || "(none)",
    overflowX: document.body.scrollWidth > innerWidth,
    cardsVisible: [...document.querySelectorAll("[data-works-card]")].every((c) => {
      const r = c.getBoundingClientRect();
      return r.width > 0 && r.left < innerWidth && r.right > 0;
    }),
  }));

  // ——— C. about.html: resize-свип ———
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/about.html`, { waitUntil: "domcontentloaded" });
  await sleep(3000);
  const aboutState = () =>
    page.evaluate(() => {
      const story = document.querySelector("[data-horizontal-story]");
      const pin = story.querySelector("[data-horizontal-pin]");
      const track = story.querySelector("[data-horizontal-track]");
      const spacer = pin.parentElement.classList.contains("pin-spacer") ? pin.parentElement : null;
      return {
        pinned: !!spacer,
        spacerH: spacer ? spacer.offsetHeight : 0,
        trackW: track.scrollWidth,
        trackFlex: getComputedStyle(track).flexDirection,
        overflowX: document.body.scrollWidth > innerWidth,
      };
    });
  results.about1440 = await aboutState();
  await page.setViewport({ width: 768, height: 900 });
  await sleep(1800);
  results.about768 = await aboutState();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await sleep(1800);
  results.about390 = await aboutState();

  // ——— D. home → works через меню → назад (pagehide / bfcache) ———
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(11500); // прелоадер + интро
  results.homeReady = await page.evaluate(() => ({
    pinScrollWidth: document.querySelector("[data-horizontal-track]")?.scrollWidth,
    menuEnabled: !document.querySelector("#menu-toggle").disabled,
  }));
  await page.evaluate(() => (window.__bfcacheProbe = "alive"));
  await page.click("#menu-toggle");
  await sleep(1600);
  await page.evaluate(() => document.querySelector('[data-menu] a[data-nav-item][href="/works.html"]').click());
  await sleep(3500); // диссолв + переход
  results.afterNav = await page.evaluate(() => ({
    path: location.pathname,
    probeGone: window.__bfcacheProbe === undefined,
  }));
  await page.goBack({ waitUntil: "domcontentloaded" });
  await sleep(4000);
  results.afterBack = await page.evaluate(() => ({
    path: location.pathname,
    bfcacheRestored: window.__bfcacheProbe === "alive",
    pinScrollWidth: document.querySelector("[data-horizontal-track]")?.scrollWidth,
    menuEnabled: !document.querySelector("#menu-toggle").disabled,
  }));
  // скролл после возврата: история должна реагировать
  await page.mouse.wheel({ deltaY: 1200 });
  await sleep(900);
  results.afterBackScroll = await page.evaluate(() => {
    const track = document.querySelector("[data-horizontal-track]");
    return { trackX: getComputedStyle(track).transform !== "none" };
  });

  // ——— E. все страницы грузятся без ошибок (в т.ч. все кейсы есть в dist) ———
  const pageChecks = [
    ["/", "[data-horizontal-track]"],
    ["/about.html", "[data-horizontal-track]"],
    ["/works.html", "[data-works-track]"],
    ...["evo-money", "plant-tag", "swisshaus", "betahaus", "profit-partners"].map(
      (slug) => [`/works/${slug}.html`, "[data-work-detail-panel]"],
    ),
  ];
  results.pages = {};
  for (const [path, marker] of pageChecks) {
    const errs = [];
    const onPage = (e) => errs.push(String(e).slice(0, 150));
    page.on("pageerror", onPage);
    await page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 30000 });
    await sleep(2200);
    page.off("pageerror", onPage);
    results.pages[path] = {
      marker: await page.evaluate((m) => !!document.querySelector(m), marker),
      errors: errs,
    };
  }

  results.errors = errors;
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
