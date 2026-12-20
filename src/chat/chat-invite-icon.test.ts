import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CHAT_INVITE_ICON_CHAT,
  CHAT_INVITE_ICON_HEAD,
  CHAT_INVITE_ICON_VIEWBOX,
} from "./chat-invite-icon";

/** Глиф «Нейросправка»: константы в TS — единственный источник для кода,
    файлы в src/assets/chat-invite/ — для SVG-редактора (README папки).
    Тест падает, если файл поправили, а viewBox и d в константы не перенесли. */

const assets = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/chat-invite");

const readGlyph = (name: "head" | "chat"): { viewBox: string; d: string } => {
  const svg = readFileSync(resolve(assets, `${name}.svg`), "utf8");
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1];
  const d = / d="([^"]+)"/.exec(svg)?.[1];
  if (!viewBox || !d) throw new Error(`${name}.svg: нет viewBox или d`);
  return { viewBox, d };
};

describe("глиф «Нейросправка» — константы и источники", () => {
  it("head.svg: viewBox и d совпадают с константами", () => {
    const source = readGlyph("head");

    expect(source.viewBox).toBe(CHAT_INVITE_ICON_VIEWBOX);
    expect(source.d).toBe(CHAT_INVITE_ICON_HEAD);
  });

  it("chat.svg: viewBox и d совпадают с константами", () => {
    const source = readGlyph("chat");

    expect(source.viewBox).toBe(CHAT_INVITE_ICON_VIEWBOX);
    expect(source.d).toBe(CHAT_INVITE_ICON_CHAT);
  });

  it("кадр общий: морф идёт в одной системе координат", () => {
    expect(readGlyph("head").viewBox).toBe(readGlyph("chat").viewBox);
  });
});
