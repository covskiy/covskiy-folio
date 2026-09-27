// Диагностика состояния home после интро.
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const URL_ = process.argv[2] || "http://localhost:4199/";
const candidates = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].filter((p) => fs.existsSync(p));

const browser = await puppeteer.launch({ executablePath: candidates[0], headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + String(e).slice(0, 300)));
  page.on("console", (m) => m.type() === "error" && errors.push("console: " + m.text().slice(0, 300)));
  await page.goto(URL_, { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 13000));

  const diag = await page.evaluate(() => {
    const pick = (el) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        opacity: cs.opacity, visibility: cs.visibility, display: cs.display,
        rect: { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) },
        transform: cs.transform.slice(0, 60),
        fontSize: cs.fontSize,
        color: cs.color,
      };
    };
    const section = document.querySelector("[data-section='loading']");
    const h1 = document.querySelector("[data-name-heading]");
    const nameRow = document.querySelector("[data-name-row]");
    return {
      elementAtCenter: document.elementFromPoint(720, 450)?.tagName + "." + (document.elementFromPoint(720, 450)?.className || "").toString().slice(0, 40),
      nameRow: pick(nameRow),
      h1: pick(h1),
      nameLineText: pick(document.querySelector("[data-name-line-text]")),
      words: [...document.querySelectorAll(".word")].slice(0, 3).map(pick),
      overlay: pick(document.querySelector("[data-loading-base-overlay]")),
      heroYear: pick(document.querySelector("[data-hero-year]")),
      yearStart: pick(document.querySelector("[data-year-start-text]")),
      tagline: pick(document.querySelector("[data-loading-tagline]")),
      menu: pick(document.querySelector("[data-menu]")),
      menuPanel: pick(document.querySelector("[data-menu-panel]")),
      sectionChildren: [...section.children].map((el) => ({
        tag: el.tagName, attr: [...el.attributes].map((a) => a.name).filter((n) => n.startsWith("data-")).join(","),
        top: Math.round(el.getBoundingClientRect().top), h: Math.round(el.getBoundingClientRect().height),
        opacity: getComputedStyle(el).opacity,
      })),
      errors: window.__lastError || null,
    };
  });
  console.error(JSON.stringify(diag, null, 1));
  console.error("JS errors:", JSON.stringify(errors));
} finally {
  await browser.close();
}
