// Каденс содержимого ролика: файл раскодируется ffmpeg-ом в серые кадры 480×360,
// для каждого кадра считается, сколько пикселей изменилось относительно
// предыдущего. В окне непрерывного движения ряд не должен содержать нулей:
// ноль внутри движения — повторённый кадр (ролик «стоит и прыгает»).
//
//   node scripts/capture/cadence.mjs <file> [from=0] [to=8.9]      (секунды)
//
// Ошибку «дублей нет, всё ровно» выдаёт измерение через <video>.currentTime в
// headless Chrome: seek там не срабатывает (currentTime остаётся 0) — годится
// только прямое декодирование.
import { spawnSync } from "node:child_process";

const FFMPEG =
  process.env.FFMPEG ??
  "C:/Users/Kup/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe";
const [file, fromArg, toArg] = process.argv.slice(2);
if (!file) {
  console.error("usage: node scripts/capture/cadence.mjs <file> [from] [to]");
  process.exit(2);
}
const W = 480;
const H = 360; // карточка /works — 4:3
const TH = 6; // порог изменения пикселя (после сжатия с потерями)

const r = spawnSync(
  FFMPEG,
  [
    "-hide_banner",
    "-nostdin",
    "-i",
    file,
    "-vf",
    `scale=${W}:${H}:flags=area,format=gray,showinfo`,
    "-f",
    "rawvideo",
    "-",
  ],
  { maxBuffer: 1 << 30 },
);
if (r.status !== 0) {
  console.error(r.stderr.toString().split("\n").slice(-5).join("\n"));
  process.exit(1);
}
const times = [...r.stderr.toString().matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]);
const n = Math.floor(r.stdout.length / (W * H));
const changed = [0];
for (let i = 1; i < n; i++) {
  let c = 0;
  for (let k = 0; k < W * H; k++) {
    if (Math.abs(r.stdout[i * W * H + k] - r.stdout[(i - 1) * W * H + k]) > TH) c++;
  }
  changed.push(c);
}
const fps = (n - 1) / (times.at(-1) - times[0]);
const from = Number(fromArg ?? 0);
const to = Number(toArg ?? times.at(-1));
// ≤ 45 пикселей — шум сжатия: такой кадр считается повторённым
const NOISE = 45;
const frames = changed
  .map((c, i) => ({ c, i }))
  .filter(({ i }) => times[i] >= from && times[i] <= to);
const repeats = frames.filter(({ c }) => c <= NOISE).length;
console.log(
  `${file}: ${fps.toFixed(2)} fps, ${n} кадров; в [${from}, ${to}] повторённых кадров (≤${NOISE} пикселей): ${repeats} из ${frames.length}`,
);
console.log(frames.map(({ c, i }) => `${i}:${c}`).join(" "));
