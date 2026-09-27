// Проверка WebGL-галереи кейсов: мобайл 390, reduced-motion, resize.
// Запуск: node scripts/check-gallery.mjs [baseUrl]
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://localhost:4199";
const candidates = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].filter((p) => p && fs.existsSync(p));

const browser = await puppeteer.launch({ executablePath: candidates[0], headless: true, protocolTimeout: 120000 });
const results = {};
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text().slice(0, 200)));

  // ——— мобайл 390: канвас скрыт, лупа нет, нативный скролл ———
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/works/evo-money.html`, { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 3000));
  results.mobile = await page.evaluate(() => {
    const canvas = document.querySelector("[data-gallery-webgl-canvas]");
    return {
      canvasDisplay: getComputedStyle(canvas).display,
      clones: document.querySelectorAll("[data-gallery-loop-repeat]").length,
      heroVisible: getComputedStyle(document.querySelector("[data-work-detail-hero-image]")).opacity,
      overflowX: document.body.scrollWidth > innerWidth,
    };
  });
  // нативный скролл панели до конца
  await page.evaluate(() => {
    const section = document.querySelector("[data-work-detail-panel]");
    section.scrollTop = section.scrollHeight;
  });
  await new Promise((r) => setTimeout(r, 600));
  results.mobileScroll = await page.evaluate(() => {
    const section = document.querySelector("[data-work-detail-panel]");
    const next = [...document.querySelectorAll(".wdc-next--mobile a")].at(-1);
    return {
      scrolledToBottom: section.scrollTop > 1000,
      nextLinkVisible: !!next && next.getBoundingClientRect().top < innerHeight,
    };
  });

  // ——— reduced motion: опыт не инициализируется, картинки видны ———
  await page.setViewport({ width: 1440, height: 900 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto(`${BASE}/works/evo-money.html`, { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 2500));
  results.reduced = await page.evaluate(() => ({
    clones: document.querySelectorAll("[data-gallery-loop-repeat]").length,
    heroVisible: getComputedStyle(document.querySelector("[data-work-detail-hero-image]")).opacity,
    revealsVisible: [...document.querySelectorAll("[data-work-detail-reveal]")].every(
      (el) => getComputedStyle(el).opacity === "1",
    ),
  }));

  // ——— resize при открытой панели: канвас пересчитывается ———
  await page.emulateMediaFeatures([]);
  await page.goto(`${BASE}/works.html`, { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 2500));
  await page.evaluate(() => document.querySelector('[data-works-card-link][href="#work-evo-money"]').click());
  await new Promise((r) => setTimeout(r, 2500));
  const sizeBefore = await page.evaluate(() => {
    const c = document.querySelector('[data-work-detail-id="evo-money"] [data-gallery-webgl-canvas]');
    return [c.width, c.height];
  });
  await page.setViewport({ width: 1100, height: 800 });
  await new Promise((r) => setTimeout(r, 1200));
  const sizeAfter = await page.evaluate(() => {
    const c = document.querySelector('[data-work-detail-id="evo-money"] [data-gallery-webgl-canvas]');
    return [c.width, c.height];
  });
  results.resize = { sizeBefore, sizeAfter, resized: sizeBefore.join("x") !== sizeAfter.join("x") };

  // закрытие панели по Escape после ресайза
  await page.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 3000));
  results.escapeClose = await page.evaluate(() => ({
    panelHidden: getComputedStyle(document.querySelector('[data-work-detail-id="evo-money"]')).visibility === "hidden",
    clones: document.querySelectorAll('[data-work-detail-id="evo-money"] [data-gallery-loop-repeat]').length,
  }));

  results.errors = errors;
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
