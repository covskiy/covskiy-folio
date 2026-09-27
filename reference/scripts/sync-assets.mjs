// Копирование скачанных ассетов оригинала из raw в rebuild/public/astro,
// чтобы vite отдавал их по /astro/... (источник истины — raw-зеркало).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const srcDir = path.join(root, "raw/khanhnguyen.design/_astro");
const outDir = path.join(root, "rebuild/public/astro");

if (!fs.existsSync(srcDir)) {
  console.error("нет raw/khanhnguyen.design/_astro — сначала tools/fetch-assets.mjs");
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
let copied = 0;
for (const f of fs.readdirSync(srcDir)) {
  const s = path.join(srcDir, f);
  if (!fs.statSync(s).isFile()) continue;
  fs.copyFileSync(s, path.join(outDir, f));
  copied += 1;
}
console.log(`скопировано ${copied} файлов -> rebuild/public/astro`);
