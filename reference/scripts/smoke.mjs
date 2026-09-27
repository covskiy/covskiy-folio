// Смоук-тест ребилда: грузим preview, ждём интро, проверяем состояние и меню.
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const URL_ = process.argv[2] || "http://localhost:4199/";
const OUT = process.argv[3] || "smoke";
fs.mkdirSync(OUT, { recursive: true });

const candidates = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].filter((p) => p && fs.existsSync(p));

const browser = await puppeteer.launch({ executablePath: candidates[0], headless: true, protocolTimeout: 120000 });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + String(e).slice(0, 200)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200));
  });

  await page.goto(URL_, { waitUntil: "domcontentloaded", timeout: 30000 });
  await new Promise((r) => setTimeout(r, 12000)); // интро ~7-9 c + запас

  const state = await page.evaluate(() => ({
    title: document.title,
    headerOpacity: getComputedStyle(document.querySelector("[data-intro-header]")).opacity,
    menuEnabled: !document.querySelector("#menu-toggle")?.disabled,
    linesReady: document.querySelectorAll("[data-line-ready]").length,
    revealLines: document.querySelectorAll("[data-reveal-line]").length,
    hasHorizontalPin: !!document.querySelector("[data-horizontal-pin]"),
    pinScrollWidth: document.querySelector("[data-horizontal-track]")?.scrollWidth,
    innerWidth,
    bodyOverflowX: document.body.scrollWidth > innerWidth,
    yearStripY: (() => {
      const el = document.querySelector("[data-year-strip]");
      return el ? el.getBoundingClientRect().height : null;
    })(),
  }));
  await page.screenshot({ path: path.join(OUT, "home-after-intro.png") });

  // меню
  let menu = null;
  try {
    await page.click("#menu-toggle");
    await new Promise((r) => setTimeout(r, 1800));
    menu = await page.evaluate(() => ({
      open: document.querySelector("[data-menu]")?.hasAttribute("data-open"),
      clip: getComputedStyle(document.querySelector("[data-menu-panel]")).clipPath.slice(0, 40),
    }));
    await page.screenshot({ path: path.join(OUT, "menu-open.png") });
    await page.click("[data-menu-close]");
    await new Promise((r) => setTimeout(r, 1200));
  } catch (e) {
    menu = { error: String(e).slice(0, 150) };
  }

  console.error(JSON.stringify({ state, menu, errors }, null, 2));
} finally {
  await browser.close();
}
