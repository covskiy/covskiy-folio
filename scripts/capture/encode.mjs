// Кодирование ролика из кадров шагового захвата (step.mjs): ffmpeg на Windows,
// вызывается напрямую (без WSL).
//
//   node scripts/capture/encode.mjs [fps=60] [codec=all|webm|mp4]
//
// Каталог кадров — .tmp/splash/screenshots (переопределяется SPLASH_FRAMES).
// Результат — .tmp/splash/<сцена>-<ширина>-<fps>.{webm,mp4}. Тиры кодируются
// из исходных PNG-кадров (не из уже сжатого master), поэтому resize через
// scale=lanczos не даёт двойной компрессии. Для works-card это 2048/1440/800.
//
// Почему вход image2, а не concat-список: демуксер concat округляет длительности
// до такта 1/25 с (40 мс), кадры идут пачками по 2–3 с одной меткой, и после
// fps=60 ролик «стоит и прыгает» (большие пакеты через 2–3 кадра, между ними
// 150–500 байт). image2 с -framerate даёт точные метки. Проверка результата —
// cadence.mjs.
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const FRAMES =
  process.env.SPLASH_FRAMES ??
  fileURLToPath(new URL("../../.tmp/splash/screenshots", import.meta.url));
const OUT = fileURLToPath(new URL("../../.tmp/splash", import.meta.url));
// путь к ffmpeg переопределяется переменной окружения FFMPEG
const FFMPEG =
  process.env.FFMPEG ??
  "C:/Users/Kup/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe";

const fps = Number(process.argv[2] ?? 60);
const codec = process.argv[3] ?? "all";
const meta = JSON.parse(await readFile(join(FRAMES, "meta.json"), "utf8"));
const W = meta.width ?? 1440 * meta.zoom;
const H = meta.height ?? 900 * meta.zoom;
const prefix = meta.scene === "works-card" ? "works-card" : "splash";
// все тиры одного отношения — resize из мастер-кадров, без перекодирования master
const widths = meta.scene === "works-card" ? [W, 1440, 800] : [W];
const input = [
  "-framerate",
  String(meta.fps),
  "-start_number",
  "0",
  "-i",
  join(FRAMES, "f%05d.png"),
];

await mkdir(OUT, { recursive: true });

const encode = (args, label) =>
  new Promise((resolve, reject) => {
    const t = Date.now();
    const r = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], {
      stdio: ["ignore", "ignore", "pipe"],
    });
    let err = "";
    r.stderr.on("data", (d) => {
      err += d;
    });
    r.on("error", reject);
    r.on("close", (code) => {
      if (code !== 0) reject(new Error(`${label}: exit=${code}\n${err}`));
      else resolve(((Date.now() - t) / 1000).toFixed(0));
    });
  });

for (const w of widths) {
  // fps=<fps> обязателен: без него ffmpeg берёт частоту выхода по умолчанию (25)
  const h = Math.round((w * H) / W);
  const filters = [...(w === W ? [] : [`scale=${w}:${h}:flags=lanczos`]), `fps=${fps}`];
  const base = [...input, "-vf", filters.join(",")];
  // 4:2:0 везде: карточка 400 CSS px, 4:4:4 здесь визуально не выигрывает
  const crf = w === W ? "20" : "22";
  if (codec === "all" || codec === "webm") {
    const s = await encode(
      [
        ...base,
        "-c:v",
        "libvpx-vp9",
        "-crf",
        crf,
        "-b:v",
        "0",
        "-pix_fmt",
        "yuv420p",
        "-row-mt",
        "1",
        "-deadline",
        "good",
        "-cpu-used",
        "2",
        "-g",
        String(fps * 2),
        "-an",
        join(OUT, `${prefix}-${w}-${fps}.webm`),
      ],
      `webm ${w}/${fps}`,
    );
    console.log(`webm ${w}/${fps}: ${s}s`);
  }
  if (codec === "all" || codec === "mp4") {
    const s = await encode(
      [
        ...base,
        "-c:v",
        "libx264",
        "-preset",
        "slow",
        "-crf",
        "15",
        "-tune",
        "animation",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        join(OUT, `${prefix}-${w}-${fps}.mp4`),
      ],
      `mp4 ${w}/${fps}`,
    );
    console.log(`mp4 ${w}/${fps}: ${s}s`);
  }
}
