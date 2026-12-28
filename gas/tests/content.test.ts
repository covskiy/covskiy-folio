import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createKnowledge } from "../../bot/brain/knowledge";
import { systemPrompt } from "../../bot/brain/prompt";
import { createLogger, type Logger } from "../../bot/log";
import { bundledPrompt, createBundledKnowledge, createBundledRead } from "../content";
import { URLShim } from "../shims";

// Контент сборки сверяется с файлами на диске: в Apps Script читаются те же
// справка и промт, что видит Vercel, — вторая версия контента не появляется.

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const FILES = [
  "bot/brain/knowledge.json",
  "bot/brain/prompts/00-persona.md",
  "bot/brain/prompts/10-rules.md",
  "bot/brain/prompts/20-knowledge.md",
];

function quietLog(): Logger {
  return createLogger({ out: { warn: () => {}, error: () => {} } });
}

describe("content: читатель из сборки", () => {
  it("отдаёт содержимое файла по пути от корня репозитория", () => {
    const read = createBundledRead();

    for (const path of FILES) {
      expect(read(new URL(`https://gas.invalid/${path}`))).toBe(
        readFileSync(resolve(ROOT, path), "utf8"),
      );
    }
  });

  it("тот же результат через URL-полифил: pathname не зависит от класса URL", () => {
    expect(
      createBundledRead()(
        new URLShim("https://gas.invalid/bot/brain/knowledge.json") as unknown as URL,
      ),
    ).toBe(readFileSync(resolve(ROOT, "bot/brain/knowledge.json"), "utf8"));
  });

  it("файла нет в сборке — видимая ошибка, а не пустой раздел промта", () => {
    expect(() =>
      createBundledRead()(new URL("https://gas.invalid/bot/brain/prompts/30-new.md")),
    ).toThrow(/не вшит/);
  });
});

describe("content: справка и промт — те же, что читаются с диска", () => {
  it("load() из сборки равен load() с диска: валидация и кэширование те же", () => {
    const bundled = createBundledKnowledge(quietLog()).load();
    const fromDisk = createKnowledge({ log: quietLog() }).load();

    expect(bundled).not.toBeNull();
    expect(bundled).toEqual(fromDisk);
  });

  it("промт из сборки равен системному: склейка, trim, подстановка справки", () => {
    const entries = createBundledKnowledge(quietLog()).load() ?? [];

    expect(bundledPrompt(entries)).toBe(systemPrompt(entries));
  });
});
