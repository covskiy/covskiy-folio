import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const skippedDirectories = new Set([
  ".agents",
  ".firebase",
  ".gas-dist",
  ".git",
  ".tmp",
  ".vercel",
  ".zcode",
  "dist",
  "test-results",
]);

const requiredDocsFrontMatter = ["title", "kind", "status", "audience", "last-reviewed"];
const oldRootReferences = [
  "docs/ASSETS.md",
  "docs/BOOT-ORDER.md",
  "docs/CA-TRIGGER-JUMP.md",
  "docs/SPLASH.md",
  "docs/TESTING.md",
  "docs/architecture.md",
  "docs/deploy.md",
  "docs/diagnosis.md",
  "docs/local-dev.md",
  "docs/manual.md",
  "docs/telegram-webhook-runbook.md",
  "docs/telegram.md",
];
const oldRelativeDocs = [
  "ASSETS.md",
  "BOOT-ORDER.md",
  "CA-TRIGGER-JUMP.md",
  "SPLASH.md",
  "TESTING.md",
  "vercel.json",
  "api/bot.ts",
];

function walk(directory, files = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      // node_modules — по префиксу, а не по точному имени: платформенная копия
      // каталога (node_modules_win, паттерн .gitignore *_win/) несёт свои README,
      // и обход даёт сотни ложных «нет файла».
      if (entry.name.startsWith("node_modules") || skippedDirectories.has(entry.name)) {
        continue;
      }
      walk(path.join(directory, entry.name), files);
    } else if (entry.name.endsWith(".md")) {
      files.push(path.join(directory, entry.name));
    }
  }
  return files;
}

function toPosix(value) {
  return value.split(path.sep).join("/");
}

function relativeToRoot(file) {
  return toPosix(path.relative(root, file));
}

function isExternal(url) {
  return (
    /^(?:[a-z]+:)?\/\//i.test(url) ||
    /^[a-z]+:/i.test(url) ||
    url.startsWith("#") ||
    url.startsWith("/") ||
    url.startsWith("mailto:") ||
    url.startsWith("tel:")
  );
}

function splitSuffix(url) {
  const hashIndex = url.indexOf("#");
  const queryIndex = url.indexOf("?");
  let cut = -1;
  if (hashIndex >= 0) cut = hashIndex;
  if (queryIndex >= 0 && (cut < 0 || queryIndex < cut)) cut = queryIndex;
  return cut >= 0
    ? { targetPath: url.slice(0, cut), suffix: url.slice(cut) }
    : { targetPath: url, suffix: "" };
}

function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_~«»"']/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

function headingsFor(file) {
  const text = readFileSync(file, "utf8");
  const headings = new Set();
  const duplicates = new Map();
  let inFence = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^(?:#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    const base = slugify(match[1]);
    const count = duplicates.get(base) || 0;
    duplicates.set(base, count + 1);
    headings.add(count === 0 ? base : `${base}-${count}`);
  }
  return headings;
}

function stripFences(text) {
  const output = [];
  let inFence = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      output.push("");
      continue;
    }
    output.push(inFence ? "" : line);
  }
  return output.join("\n");
}

function checkFrontMatter(file, errors) {
  const docsRoot = path.join(root, "docs") + path.sep;
  if (!file.startsWith(docsRoot)) return;
  const text = readFileSync(file, "utf8");
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) {
    errors.push(`${relativeToRoot(file)}: нет front matter`);
    return;
  }
  const keys = new Set(
    match[1]
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Za-z0-9_-]+):/)?.[1])
      .filter(Boolean),
  );
  for (const key of requiredDocsFrontMatter) {
    if (!keys.has(key)) errors.push(`${relativeToRoot(file)}: во front matter нет поля ${key}`);
  }
}

const errors = [];
const markdownFiles = walk(root);

for (const file of markdownFiles) checkFrontMatter(file, errors);

for (const file of markdownFiles) {
  const source = relativeToRoot(file);
  const text = stripFences(readFileSync(file, "utf8"));
  const linkRe = /(!?\[[^\]]*\]\()(<[^>]+>|[^)\s]+)([^)]*\))/g;
  let match;
  while ((match = linkRe.exec(text))) {
    let rawUrl = match[2];
    if (rawUrl.startsWith("<") && rawUrl.endsWith(">")) rawUrl = rawUrl.slice(1, -1);
    if (!rawUrl || isExternal(rawUrl)) continue;

    const { targetPath, suffix } = splitSuffix(rawUrl);
    if (!targetPath) {
      if (suffix.startsWith("#")) {
        const anchor = decodeURIComponent(suffix.slice(1));
        if (anchor && !headingsFor(file).has(anchor)) {
          errors.push(`${source}: нет якоря #${anchor} в ${source}`);
        }
      }
      continue;
    }

    let targetFile;
    if (targetPath.startsWith("docs/")) {
      targetFile = path.resolve(root, targetPath);
    } else {
      targetFile = path.resolve(path.dirname(file), targetPath);
    }
    const alternateTarget = path.resolve(root, targetPath);
    if (!existsSync(targetFile) && !existsSync(alternateTarget)) {
      errors.push(`${source}: нет файла ${targetPath}`);
      continue;
    }
    if (!existsSync(targetFile) && existsSync(alternateTarget)) targetFile = alternateTarget;

    if (suffix.startsWith("#") && targetFile.endsWith(".md")) {
      const anchor = decodeURIComponent(suffix.slice(1));
      if (anchor && !headingsFor(targetFile).has(anchor)) {
        errors.push(`${source}: нет якоря #${anchor} в ${relativeToRoot(targetFile)}`);
      }
    }
  }

  // Catch stale repo-wide names even when they are inline code, not clickable links.
  for (const oldReference of oldRootReferences) {
    if (text.includes(oldReference)) errors.push(`${source}: устаревшая ссылка ${oldReference}`);
  }
  if (source.startsWith("docs/") || source === "README.md" || source === "AGENTS.md") {
    for (const oldReference of oldRelativeDocs) {
      if (text.includes(oldReference)) errors.push(`${source}: устаревшая ссылка ${oldReference}`);
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join("\n"));
  console.error(`\nDocs check failed: ${errors.length} problem(s).`);
  process.exit(1);
}

console.log(`Docs check passed: ${markdownFiles.length} markdown file(s).`);
