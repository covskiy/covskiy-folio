import { describe, expect, it, vi } from "vitest";
import { SyncPromise, runSync } from "../sync-promise";
import {
  AbortControllerShim,
  AbortSignalShim,
  HeadersShim,
  RequestShim,
  ResponseShim,
  URLSearchParamsShim,
  URLShim,
  installShims,
} from "../shims";

// Полифилы проверяются напрямую: в Node нативные классы на месте, и модуль
// ничего на globalThis не ставит — ставим в пустой объект, как в контексте vm.

describe("installShims: ставить только то, чего нет", () => {
  it("в пустой объект ставятся все полифилы", () => {
    const target: Record<string, unknown> = {};

    installShims(target);

    expect(target.URL).toBe(URLShim);
    expect(target.Headers).toBe(HeadersShim);
    expect(target.Request).toBe(RequestShim);
    expect(target.Response).toBe(ResponseShim);
    expect(target.AbortController).toBe(AbortControllerShim);
    expect(target.AbortSignal).toBe(AbortSignalShim);
  });

  it("существующее не трогается", () => {
    class Native {
      static marker = "native";
    }
    const target = { URL: Native };

    installShims(target);

    expect(target.URL).toBe(Native);
  });

  it("в Node модуль не подменяет нативные классы (импорт с побочным эффектом)", () => {
    expect(globalThis.URL).not.toBe(URLShim);
    expect(globalThis.Response).not.toBe(ResponseShim);
  });

  it("console без debug получает его поверх log; с debug — не трогается", () => {
    const log = vi.fn();
    const bare: { console: Partial<Console> } = { console: { log } };
    const debug = vi.fn();
    const full: { console: Partial<Console> } = { console: { log, debug } };

    installShims(bare);
    installShims(full);

    bare.console.debug?.("строка");
    expect(log).toHaveBeenCalledWith("строка");
    expect(full.console.debug).toBe(debug);
  });
});

describe("URLShim: абсолютный адрес", () => {
  const url = new URLShim("https://covskiy.example:8443/works/case.html?section=health&x=1#top");

  it("части адреса", () => {
    expect(url.protocol).toBe("https:");
    expect(url.host).toBe("covskiy.example:8443");
    expect(url.hostname).toBe("covskiy.example");
    expect(url.port).toBe("8443");
    expect(url.pathname).toBe("/works/case.html");
    expect(url.search).toBe("?section=health&x=1");
    expect(url.hash).toBe("#top");
    expect(url.href).toBe("https://covskiy.example:8443/works/case.html?section=health&x=1#top");
    expect(url.toString()).toBe(url.href);
  });

  it("origin — схема и хост с портом", () => {
    expect(url.origin).toBe("https://covskiy.example:8443");
    expect(new URLShim("http://localhost:5173/").origin).toBe("http://localhost:5173");
  });

  it("пустой путь при наличии хоста — «/»", () => {
    expect(new URLShim("https://script.google.com").pathname).toBe("/");
    expect(new URLShim("https://script.google.com").search).toBe("");
  });

  it("у data: нет origin — «null», и такой адрес не требует базы", () => {
    // Сборщик переписывает new URL("./файл", import.meta.url) в data:-адрес
    // с пустой базой (import.meta.url в IIFE — {}): выражение на уровне модуля
    // не должно ронить загрузку.
    const data = new URLShim("data:text/markdown;base64,IyBwZXJzb25h", "");

    expect(data.protocol).toBe("data:");
    expect(data.origin).toBe("null");
    expect(data.pathname).toBe("text/markdown;base64,IyBwZXJzb25h");
  });
});

describe("URLShim: относительный адрес и ошибки", () => {
  const base = "https://script.google.com/macros/s/deploy/exec";

  it("путь от корня приписывается к базе", () => {
    const url = new URLShim("/exec?route=admin", base);

    expect(url.href).toBe("https://script.google.com/exec?route=admin");
    expect(url.origin).toBe("https://script.google.com");
  });

  it("путь без корня приписывается к каталогу базы", () => {
    expect(new URLShim("telegram-setup", base).pathname).toBe("/macros/s/deploy/telegram-setup");
  });

  it("точечные сегменты нормализуются как у нативного URL", () => {
    // bot/brain строит new URL("./файл", import.meta.url); в сборке Apps Script
    // базой служит фиктивный адрес файла, и читатель опознаёт файл по pathname.
    // Без нормализации получался «каталог/./файл» — справка была недоступна.
    const file = "https://gas.invalid/bot/brain/prompt.ts";
    const relative = [
      "./knowledge.json",
      "./prompts/00-persona.md",
      "../rtdb.ts",
      "./prompts/../../x.md",
      "../../../x",
      "./",
      "..",
    ];

    for (const path of relative) {
      expect(new URLShim(path, file).pathname, path).toBe(new URL(path, file).pathname);
    }
  });

  it("без схемы и без базы — TypeError; база при абсолютном адресе не нужна", () => {
    expect(() => new URLShim("exec")).toThrow(TypeError);
    expect(() => new URLShim("не адрес", base)).not.toThrow();
    expect(new URLShim("https://a.example/x", "не база").href).toBe("https://a.example/x");
  });
});

describe("URLShim: searchParams", () => {
  it("get: первое значение, проценты раскодируются; нет параметра — null", () => {
    const params = new URLShim("https://a.example/p?a=1&b=%D0%B2%D0%BE%D0%BF%D1%80%D0%BE%D1%81&a=3")
      .searchParams;

    expect(params.get("a")).toBe("1");
    expect(params.get("b")).toBe("вопрос");
    expect(params.get("нет")).toBeNull();
    expect(params.has("a")).toBe(true);
  });

  it("пустой query — пустые параметры", () => {
    expect(new URLShim("https://a.example/p").searchParams.has("a")).toBe(false);
  });
});

describe("URLSearchParamsShim", () => {
  it("разбор: повторы, «+» как пробел, ключ без значения", () => {
    const params = new URLSearchParamsShim("?tag=one+two&tag=three&flag&a=%201");

    expect(params.getAll("tag")).toEqual(["one two", "three"]);
    expect(params.get("flag")).toBe("");
    expect(params.get("a")).toBe(" 1");
  });

  it("set заменяет, append добавляет, delete убирает", () => {
    const params = new URLSearchParamsShim("a=1&a=2&b=3");

    params.set("a", "9");
    params.append("c", "4");
    params.delete("b");

    expect(params.toString()).toBe("a=9&c=4");
    expect(params.has("b")).toBe(false);
  });
});

describe("HeadersShim", () => {
  it("get без учёта регистра", () => {
    const headers = new HeadersShim({ "X-Telegram-Bot-Api-Secret-Token": "секрет" });

    expect(headers.get("x-telegram-bot-api-secret-token")).toBe("секрет");
    expect(headers.get("X-TELEGRAM-BOT-API-SECRET-TOKEN")).toBe("секрет");
    expect(headers.get("нет")).toBeNull();
  });

  it("инициализация: рекорд, пары, другой Headers, массивы значений", () => {
    const fromRecord = new HeadersShim({ ETag: "e1", "Content-Type": "application/json" });
    const fromPairs = new HeadersShim([
      ["etag", "e1"],
      ["content-type", "application/json"],
    ]);
    const fromHeaders = new HeadersShim(fromRecord);
    const fromArrays = new HeadersShim({ ETag: "e1", "Set-Cookie": ["a=1", "b=2"] });

    for (const headers of [fromRecord, fromPairs, fromHeaders]) {
      expect(headers.get("etag")).toBe("e1");
      expect(headers.get("content-type")).toBe("application/json");
    }
    expect(fromArrays.get("set-cookie")).toBe("a=1, b=2");
  });

  it("set заменяет, append добавляет, delete убирает", () => {
    const headers = new HeadersShim();

    headers.append("X-A", "1");
    headers.append("X-A", "2");
    expect(headers.get("x-a")).toBe("1, 2");

    headers.set("X-A", "3");
    expect(headers.get("x-a")).toBe("3");

    headers.delete("x-a");
    expect(headers.has("X-A")).toBe(false);
  });

  it("forEach и итерация отдают пары имя-значение", () => {
    const headers = new HeadersShim({ A: "1", B: "2" });
    const seen: Array<[string, string]> = [];
    headers.forEach((value, name) => seen.push([name, value]));
    expect(seen).toEqual([
      ["a", "1"],
      ["b", "2"],
    ]);
    expect([...headers]).toEqual([
      ["a", "1"],
      ["b", "2"],
    ]);
  });
});

describe("RequestShim", () => {
  it("method по умолчанию GET, в верхнем регистре; url и заголовки на месте", () => {
    const get = new RequestShim("https://a.example/exec");
    const post = new RequestShim("https://a.example/exec", {
      method: "post",
      headers: { "Content-Type": "text/plain" },
      body: '{"text":"вопрос"}',
    });

    expect(get.method).toBe("GET");
    expect(post.method).toBe("POST");
    expect(post.url).toBe("https://a.example/exec");
    expect(post.headers.get("content-type")).toBe("text/plain");
  });

  it("text — тело; без тела пустая строка; json разбирает тело", async () => {
    const post = new RequestShim("https://a.example/exec", { method: "POST", body: '{"a":1}' });

    await expect(post.text()).resolves.toBe('{"a":1}');
    await expect(post.json()).resolves.toEqual({ a: 1 });
    await expect(new RequestShim("https://a.example/exec").text()).resolves.toBe("");
    await expect(new RequestShim("https://a.example/exec").json()).rejects.toThrow();
  });
});

describe("ResponseShim", () => {
  it("ok только для 2xx; статус вне 200–599 — RangeError", () => {
    expect(new ResponseShim("{}").status).toBe(200);
    expect(new ResponseShim("{}").ok).toBe(true);
    expect(new ResponseShim("{}", { status: 299 }).ok).toBe(true);
    expect(new ResponseShim("{}", { status: 300 }).ok).toBe(false);
    expect(new ResponseShim("нет", { status: 404 }).ok).toBe(false);
    expect(() => new ResponseShim("{}", { status: 199 })).toThrow(RangeError);
  });

  it("Response.json: тело — JSON, Content-Type из init выигрывает", async () => {
    const created = ResponseShim.json({ ok: true }, { status: 201 });
    const custom = ResponseShim.json({ ok: false }, { headers: { "content-type": "text/plain" } });

    await expect(created.text()).resolves.toBe('{"ok":true}');
    expect(created.status).toBe(201);
    expect(created.headers.get("Content-Type")).toBe("application/json");
    expect(custom.headers.get("Content-Type")).toBe("text/plain");
    await expect(custom.json()).resolves.toEqual({ ok: false });
  });
});

describe("полифилы в синхронном окне", () => {
  it("text/json у Request и Response выполняются сразу — обработчик читает их без микрозадач", () => {
    const request = new RequestShim("https://a.example/exec", {
      method: "POST",
      body: '{"text":"вопрос"}',
    });
    const response = ResponseShim.json({ ok: true, text: "ответ" });

    const read = runSync(() => {
      expect(request.json()).toBeInstanceOf(SyncPromise);
      expect(response.text()).toBeInstanceOf(SyncPromise);
      return response.json();
    });

    expect(read).toEqual({ ok: true, text: "ответ" });
  });
});

describe("AbortSignalShim / AbortControllerShim", () => {
  it("timeout даёт сигнал, который не прерывается и не бросает", () => {
    const signal = AbortSignalShim.timeout(5000);

    expect(signal.aborted).toBe(false);
    expect(() => signal.throwIfAborted()).not.toThrow();
    const listener = (): void => {};
    signal.addEventListener("abort", listener);
    signal.removeEventListener("abort", listener);
    expect(signal.dispatchEvent()).toBe(false);
  });

  it("abort() контроллера ничего не будит — сигнала некому слушать", () => {
    const controller = new AbortControllerShim();

    expect(() => controller.abort()).not.toThrow();
    expect(controller.signal.aborted).toBe(false);
  });
});
