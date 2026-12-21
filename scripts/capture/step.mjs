// Детерминированный автозахват анимации: «шаговое время» + кодирование
// ffmpeg на Windows (encode.mjs, каталог кадров задаёт SPLASH_FRAMES).
//
//   node scripts/capture/step.mjs [scene=works-card] [fps=60]
//
// Сцены: works-card — вьюпорт 2048×1536 (карточка 04 на /works, отношение 4:3);
// числовой аргумент — старый режим zoom для splash (1440×zoom × 900×zoom).
// DPR всегда 1: «2×» в захвате — это размер вьюпорта, не плотность.
//
// Почему шаг, а не замедление: на кадре 2048×1536 страница в software-рендере
// headless Chrome сама отрисовывает ~12 кадров/с, и при непрерывном времени
// (пусть и замедленном) длинные кадры дают провалы — анимация замирает и
// дёргается. Здесь время страницы полностью управляется захватом:
//   - rAF-отметка, performance.now и Date.now — величина vt, которую задаёт
//     захват (addInitScript, до любых скриптов страницы);
//   - setTimeout/setInterval — виртуальная очередь: на шаге выполняются
//     таймеры, наступившие к vt, затем ровно один кадр rAF-ов с отметкой vt;
//   - CSS-анимации и переходы — playbackRate 0 (CDP Animation) и seek на
//     vt − старт каждой анимации;
//   - после шага кадр снимается Page.captureScreenshot — отрисовка
//     следующего состояния начинается только после снятого кадра.
// Итог: кадр i ровно на t = i/fps, без дубликатов от спешки и без провалов.
//
// Для зацикливания после ухода заставки hero сначала держится LEAD_MS, затем
// на него наводится полноэкранный оверлат цвета --color-splash-surface:
// opacity идёт 0 → 1 за FADE_MS и держится до конца хвоста. Последний кадр
// совпадает с фоном первого, стык петли не виден.
import { createServer } from "node:http";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = fileURLToPath(new URL("../../.tmp/measure-dist", import.meta.url));
const FRAMES = fileURLToPath(new URL("../../.tmp/splash/screenshots", import.meta.url));
const SCENES = {
  "works-card": { width: 2048, height: 1536 },
  splash: { width: 1440, height: 900 },
};
const arg = process.argv[2] ?? "works-card";
// старый вызов step.mjs 2 120 продолжает работать как zoom для splash
const zoom = /^\d+(\.\d+)?$/.test(arg) ? Number(arg) : null;
const SCENE = zoom === null ? arg : "splash";
const preset = SCENES[SCENE];
if (!preset && zoom === null) throw new Error(`неизвестная сцена: ${SCENE}`);
const W = preset ? preset.width : 1440 * zoom;
const H = preset ? preset.height : 900 * zoom;
const FPS = Number(process.argv[3] ?? 60);
const DT = 1000 / FPS;
const LEAD_MS = 500; // пауза с чистым hero перед началом затенения
const FADE_MS = 1500; // затенение hero цветом старта заставки
const TAIL_MS = LEAD_MS + FADE_MS + 500; // 500 мс удержания чистого цвета для петли

/** Виртуальное время страницы: захват зовёт window.__step(vt). */
const stepClock = () => {
  let vt = 0;
  const epoch = Date.now();
  const rafQueue = new Map();
  let rafId = 0;
  const timers = new Map();
  let timerId = 0;
  window.requestAnimationFrame = (cb) => {
    const id = ++rafId;
    rafQueue.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    rafQueue.delete(id);
  };
  window.cancelRequestAnimationFrame = window.cancelAnimationFrame;
  performance.now = () => vt;
  Date.now = () => epoch + vt;
  window.setTimeout = (fn, ms = 0, ...args) => {
    const id = ++timerId;
    timers.set(id, { due: vt + Math.max(0, Number(ms) || 0), fn: () => fn(...args) });
    return id;
  };
  window.clearTimeout = (id) => {
    timers.delete(id);
  };
  window.setInterval = (fn, ms = 0, ...args) => {
    const id = ++timerId;
    const every = Math.max(1, Number(ms) || 1);
    timers.set(id, { due: vt + every, every, fn: () => fn(...args) });
    return id;
  };
  window.clearInterval = window.clearTimeout;
  window.requestIdleCallback = (cb) =>
    window.setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 50 }), 0);
  window.cancelIdleCallback = window.clearTimeout;
  window.__step = (t) => {
    vt = t;
    // таймеры, наступившие к vt, — по времени срабатывания (страховка от
    // бесконечной цепочки нулевых таймеров в одном шаге)
    for (let guard = 0; guard < 10000; guard++) {
      let next = null;
      for (const [id, tm] of timers) if (!next || tm.due < next.tm.due) next = { id, tm };
      if (!next || next.tm.due > vt) break;
      const { id, tm } = next;
      if (tm.every) tm.due += tm.every;
      else timers.delete(id);
      tm.fn();
    }
    const cbs = [...rafQueue.values()];
    rafQueue.clear();
    for (const cb of cbs) cb(vt);
  };
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};
const server = createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = normalize(join(ROOT, pathname));
  if (file !== ROOT && !file.startsWith(ROOT + sep)) {
    res.writeHead(403).end();
    return;
  }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const BASE = `http://127.0.0.1:${server.address().port}`;

await rm(FRAMES, { recursive: true, force: true });
await mkdir(FRAMES, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
  reducedMotion: "no-preference",
});
await ctx.addInitScript(stepClock);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const t0all = Date.now();

try {
  // прогрев кеша (тот же контекст — общий HTTP-кеш): страница без заставки
  const warm = await ctx.newPage();
  await warm.goto(`${BASE}/?splash=0`, { waitUntil: "load" });
  await sleep(5000);
  // декодирование картинок hero/заставки — до съёмки
  await warm
    .evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("img")].map((img) =>
          img.currentSrc ? img.decode().catch(() => {}) : null,
        ),
      ),
    )
    .catch(() => {});
  await sleep(1500);
  await warm.close();

  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  // CSS-анимации: id → { старт в виртуальном времени, имя }; seek на каждом шаге.
  // Домен включается ПОСЛЕ навигации: настройка до goto сбрасывается новым
  // документом, и переходы уходят в реальное время.
  const anims = new Map();
  let vt = 0;
  const seen = new Set();
  cdp.on("Animation.animationStarted", (a) => {
    seen.add(`${a.animation.type}:${a.animation.name || "-"}`);
    if (!anims.has(a.animation.id))
      anims.set(a.animation.id, { start: vt, name: a.animation.name || "-" });
  });
  const forget = (a) => anims.delete(a.animation?.id ?? a.animationId);
  cdp.on("Animation.animationCanceled", forget);
  cdp.on("Animation.animationFinished", forget);

  await page.goto(`${BASE}/?splash=1`, { waitUntil: "load" });
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0 });
  await page
    .addStyleTag({ content: "[data-splash-skip]{display:none !important}" })
    .catch(() => {});
  // Оверлат для петли: цвет берём из того же токена, что и поверхность
  // заставки. Управляем opacity вручную по vt — CSS-анимации здесь стоят.
  await page.evaluate(() => {
    const el = document.createElement("div");
    el.id = "__loop-overlay";
    Object.assign(el.style, {
      position: "fixed",
      inset: "0",
      zIndex: "9999",
      pointerEvents: "none",
      background: "var(--color-splash-surface)",
      opacity: "0",
    });
    document.body.appendChild(el);
  });
  const state = () => page.evaluate(() => document.documentElement.dataset.splash ?? "-");

  // шаги до старта сцены
  let phase = await state();
  for (let i = 0; i < FPS * 6 && phase !== "play"; i++) {
    vt += DT;
    await page.evaluate((t) => window.__step(t), vt);
    phase = await state();
  }
  if (phase !== "play") throw new Error(`заставка не стартовала: data-splash=${phase}`);

  const seek = async () => {
    const groups = new Map();
    for (const [id, { start }] of anims) {
      const cur = Math.max(0, vt - start);
      if (!groups.has(cur)) groups.set(cur, []);
      groups.get(cur).push(id);
    }
    for (const [currentTime, animations] of groups) {
      try {
        await cdp.send("Animation.seekAnimations", { animations, currentTime });
      } catch {
        for (const id of animations) anims.delete(id);
      }
    }
  };

  const frames = [];
  let done = false;
  let tDone = 0;
  let tail = 0;
  while (true) {
    // кадр i — время vt (старт сцены = кадр 0)
    await page.evaluate((t) => window.__step(t), vt);
    if (done) {
      // LEAD_MS держим hero открытым, затем затухание и удержание цвета
      const p = Math.max(0, Math.min(1, (vt - tDone - LEAD_MS) / FADE_MS));
      const opacity = p * p * (3 - 2 * p); //smoothstep: мягкий старт и финиш
      await page.evaluate((v) => {
        document.getElementById("__loop-overlay").style.opacity = String(v);
      }, opacity);
    }
    await sleep(12); // события Animation.domain успевают прийти до seek
    await seek();
    const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
    const file = `f${String(frames.length).padStart(5, "0")}.png`;
    await writeFile(join(FRAMES, file), Buffer.from(shot.data, "base64"));
    frames.push(file);
    if (done) {
      tail += DT;
      if (tail >= TAIL_MS) break;
    } else if ((await state()) === "-") {
      done = true;
      tDone = vt;
    }
    vt += DT;
  }

  await writeFile(
    join(FRAMES, "meta.json"),
    JSON.stringify(
      {
        scene: SCENE,
        width: W,
        height: H,
        fps: FPS,
        frames: frames.length,
        duration: frames.length / FPS,
        leadMs: LEAD_MS,
        fadeMs: FADE_MS,
        tailMs: TAIL_MS,
      },
      null,
      1,
    ),
  );
  console.log(
    `step capture ${SCENE} ${W}x${H} fps=${FPS}: frames=${frames.length} ${((Date.now() - t0all) / 1000).toFixed(0)}s wall ` +
      `(CSS animations: ${[...seen].join(", ") || "none"}; live=${anims.size})`,
  );
} finally {
  await browser.close();
  server.close();
}
