// Проверка сборки Apps Script: читает .gas-dist/ и сверяет с gas/appsscript.json.
// Логика — в gas/check-bundle.ts (покрыта тестами); здесь только файлы и вывод.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { checkGasBundle } from "../gas/check-bundle.ts";

const root = process.cwd();
const outDir = path.join(root, ".gas-dist");
const codeFile = path.join(outDir, "Code.js");
const read = (file) => readFileSync(file, "utf8");

if (!existsSync(codeFile)) {
  console.error(`Нет ${path.relative(root, codeFile)} — соберите: npm run bot:build`);
  process.exit(1);
}

const code = read(codeFile);
const errors = checkGasBundle({
  code,
  files: readdirSync(outDir),
  manifest: read(path.join(outDir, "appsscript.json")),
  expectedManifest: read(path.join(root, "gas", "appsscript.json")),
});

if (errors.length > 0) {
  console.error(errors.join("\n"));
  console.error(`\nApps Script bundle check failed: ${errors.length} problem(s).`);
  process.exit(1);
}

const size = (Buffer.byteLength(code) / 1024).toFixed(1);
console.log(
  `Apps Script bundle check passed: Code.js ${size} kB, ${code.split("\n").length} lines.`,
);
