import { describe, expect, it, vi } from "vitest";
import { createFetch, installFetch, type UrlFetchParams, type UrlFetchResponse } from "../fetch";
import { HeadersShim, ResponseShim, URLShim } from "../shims";
import { SyncPromise, runSync } from "../sync-promise";

// Шим проверяется на фейковом UrlFetchApp: параметры запроса — что реально
// уходит в сеть, ответ — что видят транспорты bot/.

const ENDPOINT = "https://api.example.test/v1/chat/completions";

/** Фейковый ответ UrlFetchApp. */
function httpResponse(status: number, body = "", headers: Record<string, string | string[]> = {}) {
  const response: UrlFetchResponse = {
    getResponseCode: () => status,
    getAllHeaders: () => headers,
    getResponseText: () => body,
  };
  return response;
}

/** UrlFetchApp-фейк: каждый вызов пишется в calls, ответ даёт responder. */
function fakeUrlFetch(responder: (url: string, params: UrlFetchParams) => UrlFetchResponse) {
  const calls: Array<{ url: string; params: UrlFetchParams }> = [];
  const app = {
    fetch(url: string, params: UrlFetchParams): UrlFetchResponse {
      calls.push({ url, params });
      return responder(url, params);
    },
  };
  return { app, calls };
}

describe("fetch-шим: параметры запроса", () => {
  it("GET по умолчанию: метод, без payload и заголовков, muteHttpExceptions", async () => {
    const { app, calls } = fakeUrlFetch(() => httpResponse(200, "ok"));

    await createFetch(app)(ENDPOINT, { timeoutMs: 5000 });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(ENDPOINT);
    expect(calls[0].params).toEqual({
      method: "GET",
      muteHttpExceptions: true,
      timeoutSeconds: 5,
    });
  });

  it("POST со строкой: body → payload, заголовки плоским рекордом", async () => {
    const { app, calls } = fakeUrlFetch(() => httpResponse(200));

    await createFetch(app)(ENDPOINT, {
      method: "post",
      headers: { Authorization: "Bearer токен", "Content-Type": "application/json" },
      body: '{"model":"m"}',
      timeoutMs: 10_000,
    });

    expect(calls[0].params).toEqual({
      method: "POST",
      headers: { authorization: "Bearer токен", "content-type": "application/json" },
      payload: '{"model":"m"}',
      muteHttpExceptions: true,
      timeoutSeconds: 10,
    });
  });

  it("заголовки из Headers и из пар", async () => {
    const { app, calls } = fakeUrlFetch(() => httpResponse(200));

    await createFetch(app)(ENDPOINT, { headers: new Headers({ "if-match": "e1" }) });
    await createFetch(app)(ENDPOINT, { headers: [["X-Firebase-ETag", "true"]] });

    expect(calls[0].params.headers).toEqual({ "if-match": "e1" });
    expect(calls[1].params.headers).toEqual({ "x-firebase-etag": "true" });
  });

  it("timeoutMs → секунды вверх до целой; без поля — 60 с; потолок 36 000", async () => {
    const { app, calls } = fakeUrlFetch(() => httpResponse(200));
    const fetchShim = createFetch(app);

    await fetchShim(ENDPOINT, { timeoutMs: 5001 });
    await fetchShim(ENDPOINT);
    await fetchShim(ENDPOINT, { timeoutMs: 500 });

    expect(calls.map((call) => call.params.timeoutSeconds)).toEqual([6, 60, 1]);
  });

  it("адрес — строка или объект URL", async () => {
    const { app, calls } = fakeUrlFetch(() => httpResponse(200));

    await createFetch(app)(new URLShim(ENDPOINT));

    expect(calls[0].url).toBe(ENDPOINT);
  });
});

describe("fetch-шим: ответ", () => {
  it("статус, ok, тело и заголовки переходят в Response", async () => {
    const { app } = fakeUrlFetch(() =>
      httpResponse(200, '{"ok":true}', { ETag: "etag-1", "Content-Type": "application/json" }),
    );

    const response = await createFetch(app)(ENDPOINT);

    expect(response.status).toBe(200);
    expect(response.ok).toBe(true);
    expect(await response.text()).toBe('{"ok":true}');
    expect(await response.json()).toEqual({ ok: true });
    // Имена заголовков — как прислал сервер; чтение без учёта регистра.
    expect(response.headers.get("etag")).toBe("etag-1");
    expect(response.headers.get("CONTENT-TYPE")).toBe("application/json");
  });

  it("повторный заголовок массивом склеивается", async () => {
    const { app } = fakeUrlFetch(() => httpResponse(200, "", { "Set-Cookie": ["a=1", "b=2"] }));

    const response = await createFetch(app)(ENDPOINT);

    expect(response.headers.get("set-cookie")).toBe("a=1, b=2");
  });

  it("не-2xx приходит ответом, а не броском (muteHttpExceptions)", async () => {
    const { app } = fakeUrlFetch(() => httpResponse(412, '{"error":"precondition"}'));

    const response = await createFetch(app)(ENDPOINT, { method: "PUT" });

    expect(response.status).toBe(412);
    expect(response.ok).toBe(false);
    expect(await response.json()).toEqual({ error: "precondition" });
  });

  it("недоступная сеть — бросок UrlFetchApp проходит наружу, как отклонение fetch", () => {
    const { app } = fakeUrlFetch(() => {
      throw new Error("Address unavailable");
    });

    expect(() => createFetch(app)(ENDPOINT)).toThrow("Address unavailable");
  });
});

describe("fetch-шим в синхронном окне", () => {
  it("await fetch(...) завершается в том же стеке", async () => {
    const { app, calls } = fakeUrlFetch(() => httpResponse(200, "pong"));

    const read = runSync(() => {
      const pending = createFetch(app)(ENDPOINT);
      expect(pending).toBeInstanceOf(SyncPromise);
      return (pending as unknown as SyncPromise<ResponseShim>).then((response) => response.text());
    });

    expect(read).toBe("pong");
    expect(calls).toHaveLength(1);
  });
});

describe("installFetch: ставить только то, чего нет", () => {
  it("в пустой объект ставится fetch, существующий не трогается", async () => {
    const { app } = fakeUrlFetch(() => httpResponse(200, "ok"));
    const target: Record<string, unknown> = {};
    const native = vi.fn();
    const occupied = { fetch: native };

    installFetch(target, app);
    installFetch(occupied, app);

    expect(typeof target.fetch).toBe("function");
    await expect(
      (target.fetch as typeof fetch)(ENDPOINT, {
        headers: new HeadersShim({ A: "1" }) as unknown as Headers,
      }),
    ).resolves.toMatchObject({ status: 200 });
    expect(occupied.fetch).toBe(native);
  });
});
