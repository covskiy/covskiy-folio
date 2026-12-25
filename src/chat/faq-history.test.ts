// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearFaqHistory, loadFaqHistory, saveFaqHistory } from "./faq-history";

let store = new Map<string, string>();
let broken = false;

function installStorage(): void {
  store = new Map();
  broken = false;
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string): string | null => {
      if (broken) throw new Error("denied");
      return store.get(key) ?? null;
    },
    setItem: (key: string, value: string): void => {
      if (broken) throw new Error("denied");
      store.set(key, value);
    },
    removeItem: (key: string): void => {
      if (broken) throw new Error("denied");
      store.delete(key);
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("faq-history — история в sessionStorage", () => {
  it("сохраняет и восстанавливает реплики", () => {
    installStorage();
    const messages = [
      { role: "user" as const, content: "вопрос" },
      { role: "assistant" as const, content: "ответ" },
    ];
    saveFaqHistory(messages);
    expect(loadFaqHistory()).toEqual(messages);
    expect([...store.keys()]).toEqual(["faq-history"]);
  });

  it("капы: не больше 20 сообщений и 4000 символов на реплику", () => {
    installStorage();
    const messages = Array.from({ length: 25 }, (_, i) => ({
      role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `м${i}`.repeat(3000),
    }));
    saveFaqHistory(messages);
    const restored = loadFaqHistory();
    expect(restored).toHaveLength(20);
    expect(restored[0]?.content).toHaveLength(4000);
    expect(restored[19]?.content).toBe("м24".repeat(3000).slice(0, 4000));
  });

  it("битые данные при чтении отбрасываются", () => {
    installStorage();
    store.set("faq-history", "{oops");
    expect(loadFaqHistory()).toEqual([]);
    store.set(
      "faq-history",
      JSON.stringify([
        { role: "user", content: "ок" },
        { role: "system", content: "нет" },
        { role: "assistant", content: 42 },
        null,
      ]),
    );
    expect(loadFaqHistory()).toEqual([{ role: "user", content: "ок" }]);
  });

  it("«новый диалог» очищает ключ; недоступное хранилище не бросает", () => {
    installStorage();
    saveFaqHistory([{ role: "user", content: "вопрос" }]);
    clearFaqHistory();
    expect(loadFaqHistory()).toEqual([]);

    broken = true;
    expect(() => saveFaqHistory([{ role: "user", content: "вопрос" }])).not.toThrow();
    expect(loadFaqHistory()).toEqual([]);
    expect(() => clearFaqHistory()).not.toThrow();
  });
});
