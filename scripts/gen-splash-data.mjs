// Перенос данных сцены заставки из эталона ./intro (только чтение).
// Запуск: npm run gen:splash (или node scripts/gen-splash-data.mjs).
//
// ВНИМАНИЕ: скрипт требует каталог ./intro — репозиторий-эталон. После
// переноса и документирования (docs/SPLASH.md) эталон удалён, и скрипт
// неработоспособен: данные лежат в src/anim/splash/*.ts и правятся не
// должны (перегенерация геометрии возможна только при восстановлении
// эталона).
//
// Копирует сгенерированные в эталоне файлы данных (paths, motion-tracks,
// dash) в src/anim/splash/ как TypeScript с типами. Данные в эталоне
// генерируются из Inkscape/SVGator (npm run paths/tracks/dash) — здесь
// только копия. Скрипт не входит в сборку; результат его работы коммитится.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const intro = join(root, "intro", "src");
const out = join(root, "src", "anim", "splash");

if (!existsSync(intro)) {
  console.error(
    "[gen:splash] нет каталога intro/ — репозиторий-эталон удалён после переноса.\n" +
      "             Данные сцены лежат в src/anim/splash/*.ts и руками не правятся.\n" +
      "             Подробности — docs/SPLASH.md.",
  );
  process.exit(1);
}

const read = (name) => readFileSync(join(intro, name), "utf8");

/** Вырезает блок между маркерами. */
const block = (src, start, end) => {
  const from = src.indexOf(start);
  const to = src.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`маркеры не найдены: ${start}`);
  return src.slice(from, to + end.length);
};

// ── paths.ts ────────────────────────────────────────────────────────────────
const pathsSrc = read("paths.js");
const morphs = block(pathsSrc, "export const MORPHS = [", "\n];");
writeFileSync(
  join(out, "paths.ts"),
  `/**
 * Данные морфинга: пары «каретка → буква» в координатах viewBox.
 *
 * ФИКСИРОВАННАЯ КОПИЯ из эталона ./intro (src/paths.js) — тот же файл,
 * который там генерируется командой \`npm run paths\`. Перегенерация
 * возможна только в ./intro: там же живут инструменты (prepare-paths) и
 * исходный SVG. Здесь данные не правятся руками.
 *
 * Контракт пары:
 *   id    — label целевого пути (буква);
 *   caret — label прямоугольника-каретки в слое placeholder_layer;
 *   from, to — path data с ОДИНАКОВОЙ структурой (те же команды, то же
 *              число точек, то же направление обхода), поэтому рантайм
 *              интерполирует их поэлементно.
 *
 * Составные буквы (o, e_2, e_3 — внешний + внутренний контур) сохраняют
 * разбивку на subpath: структура описывает несколько контуров сразу.
 */

export interface MorphPair {
  /** label целевого пути (буквы) */
  id: string;
  /** label прямоугольника-каретки */
  caret: string;
  /** стартовое состояние (каретка) */
  from: string;
  /** финальное состояние (буква) */
  to: string;
}

export const MORPHS: MorphPair[] = ${morphs.slice("export const MORPHS = ".length)};
`,
  "utf8",
);

// ── motion-tracks.ts ────────────────────────────────────────────────────────
const tracksSrc = read("motion-tracks.js");
let tracks = block(tracksSrc, "export const MOTION_TRACKS = {", "\n};");
tracks = tracks
  .replace(/^\s*\/\/ отпечаток пары from\/to из paths\.js: ловит устаревшую траекторию\n/m, "")
  .replace(/^\s*fingerprint: '[^']*',\n/gm, "");
writeFileSync(
  join(out, "motion-tracks.ts"),
  `/**
 * Нелинейные траектории морфинга — ФИКСИРОВАННАЯ КОПИЯ из эталона ./intro
 * (src/motion-tracks.js), там он генерируется командой \`npm run tracks\`.
 * Перегенерация возможна только в ./intro.
 *
 * Траектории есть у половин обеих «m» (letter_m1b, letter_m1a,
 * letter_m_2a, letter_m_2b) и у буквы «r» (letter_r): в SVGator точки шли
 * не по прямой между кареткой и контуром буквы.
 *
 * Контракт:
 *  - \`to\` берётся из ./paths.ts и остаётся последним состоянием;
 *  - \`from\` здесь — СТАРТОВОЕ состояние вместо from из paths.ts: тот же
 *    прямоугольник-каретка, но вершины разложены по периметру так, как в
 *    экспорте SVGator (поэлементная пришивка ломала бы авторские силуэты);
 *  - \`times\` — прогресс, на котором кадр должен быть показан: 0 = каретка,
 *    1 = буква; строго возрастают. Это НЕ равномерные времена автора: кадры
 *    ретаймированы под целевой ритм ref(t) = 1 − (1 − t)^p;
 *  - \`frames\` — кадры: те же числа, что в from/to (их количество задаёт
 *    пара), поэтому литералы (команды и разделители) у пары и кадров общие.
 */

export interface MotionTrack {
  /** стартовое состояние: каретка с раскладкой вершин из экспорта */
  from: number[];
  /** прогресс показа кадра (0 = каретка, 1 = буква) */
  times: number[];
  /** ключевые кадры траектории */
  frames: number[][];
}

export const MOTION_TRACKS: Record<string, MotionTrack> = ${tracks.slice("export const MOTION_TRACKS = ".length)};
`,
  "utf8",
);

// ── dash.ts ─────────────────────────────────────────────────────────────────
const dashSrc = read("dash.js");
let dash = block(dashSrc, "export const DASH = {", "\n};");
dash = dash
  .replace(/^  trajectory: '[^']*',\n/m, "")
  .replace(/^  fingerprint: '[^']*',\n/m, "")
  .replace(/^  caretFingerprint: '[^']*',\n/m, "");
writeFileSync(
  join(out, "dash.ts"),
  `/**
 * Данные полёта дефиса — ФИКСИРОВАННАЯ КОПИЯ из эталона ./intro
 * (src/dash.js), там он генерируется командой \`npm run dash\`.
 * Перегенерация возможна только в ./intro.
 *
 *   length     — длина петли дефиса в единицах viewBox; рантайм ставит
 *                stroke-dasharray = [w, length − w], тогда на петле виден
 *                ровно один отрезок-«дефис» длиной w;
 *   restOffset — stroke-dashoffset в покое (= w): видимый отрезок занимает
 *                последние w единиц петли, а они геометрически совпадают с
 *                дефисом, поэтому «прилетевший» stroke неотличим от него;
 *   dash       — геометрия самого дефиса (w — ширина, h — высота);
 *   triggers   — доля пути петли, на которой дефис проходит центр каретки:
 *                рост каретки начинается, когда полёт доходит до этой доли.
 *                Ключи идут в порядке прохождения (не по x: e_1 прорастает
 *                последним).
 */

export interface DashData {
  /** длина петли (единицы viewBox) */
  length: number;
  /** смещение покоя (ширина дефиса) */
  restOffset: number;
  /** геометрия дефиса */
  dash: { d: string; w: number; h: number };
  /** триггеры роста кареток: доля пути петли */
  triggers: Record<string, number>;
}

export const DASH: DashData = ${dash.slice("export const DASH = ".length)};
`,
  "utf8",
);

console.log("paths.ts, motion-tracks.ts, dash.ts — перенесены");
