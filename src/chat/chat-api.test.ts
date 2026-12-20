// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { getSessionId, renewSessionId } from "./chat-api";

const SECURE_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
let stored: string | null = null;
let byteSeed = 0;

/** Защищённый контекст — с randomUUID, http-страница — без него. */
const install = (randomUUID: (() => string) | undefined): void => {
  byteSeed = 0;
  stored = null;
  vi.stubGlobal("crypto", {
    randomUUID,
    getRandomValues: (bytes: Uint8Array): Uint8Array => {
      for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 17 + byteSeed) & 0xff;
      byteSeed++;
      return bytes;
    },
  });
  vi.stubGlobal("localStorage", {
    getItem: (): string | null => stored,
    setItem: (_key: string, value: string): void => {
      stored = value;
    },
  });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getSessionId — идентификатор сессии", () => {
  it("защищённый контекст: randomUUID, id сохраняется и переживает повторный вызов", () => {
    install(() => SECURE_ID);

    expect(getSessionId()).toBe(SECURE_ID);
    expect(getSessionId()).toBe(SECURE_ID);
    expect(stored).toBe(SECURE_ID);
  });

  it("http без randomUUID: uuid v4 из getRandomValues, формат и версия верные", () => {
    install(undefined);

    expect(getSessionId()).toBe("00112233-4455-4677-8899-aabbccddeeff");
    expect(stored).toBe("00112233-4455-4677-8899-aabbccddeeff");
  });

  it("http без randomUUID: повторный вызов читает сохранённый id", () => {
    install(undefined);
    const first = getSessionId();

    expect(getSessionId()).toBe(first);
  });

  it("новый диалог без randomUUID: sessionId меняется", () => {
    install(undefined);
    const first = getSessionId();

    const next = renewSessionId();
    expect(next).not.toBe(first);
    expect(stored).toBe(next);
  });

  it("localStorage недоступен: id всё равно создаётся", () => {
    install(undefined);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    });

    expect(getSessionId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
