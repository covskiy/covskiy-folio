import { describe, expect, it } from "vitest";
import { planGet, planPost, SECRET_HEADER, type GasEvent } from "../router";

// Роутер — чистая функция «событие → план»: без обработчиков и рантайма.
// События собираются как их разбирает Apps Script: parameter/parameters из query.

const EXEC = "https://script.google.com/macros/s/deploy/exec";
const SECRET = "test-secret";

function event(query: string, body?: string): GasEvent {
  const params = new URLSearchParams(query);
  return {
    queryString: query,
    parameter: Object.fromEntries(params),
    parameters: Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])),
    ...(body === undefined ? {} : { postData: { contents: body, type: "text/plain" } }),
  };
}

const admin = (action: unknown, key: unknown = SECRET): GasEvent =>
  event("route=admin", JSON.stringify({ key, action }));

describe("planGet: только бутстрап веб-справки", () => {
  it("без route и с route=web → GET к webchat по адресу приложения", () => {
    const expected = {
      kind: "handle",
      request: { route: "web", url: EXEC, method: "GET", headers: {} },
    };

    expect(planGet(event(""), EXEC)).toEqual(expected);
    expect(planGet(event("route=web"), EXEC)).toEqual(expected);
  });

  it("любой другой маршрут на GET — 404", () => {
    for (const query of ["route=telegram&key=k", "route=admin", "route=unknown"]) {
      expect(planGet(event(query), EXEC)).toEqual({
        kind: "reject",
        status: 404,
        error: "Not Found",
      });
    }
  });
});

describe("planPost: веб-справка", () => {
  it("без route → POST к webchat с телом как есть (валидирует обработчик)", () => {
    expect(planPost(event("", '{"text":"вопрос","history":[]}'), EXEC)).toEqual({
      kind: "handle",
      request: {
        route: "web",
        url: EXEC,
        method: "POST",
        headers: {},
        body: '{"text":"вопрос","history":[]}',
      },
    });
  });

  it("без тела → пустая строка", () => {
    const plan = planPost({ queryString: "" }, EXEC);
    expect(plan).toMatchObject({ kind: "handle", request: { route: "web", body: "" } });
  });
});

describe("planPost: Telegram — ключ из URL переносится в заголовок секрета", () => {
  it("route=telegram&key=… → POST апдейта с заголовком секрета", () => {
    expect(planPost(event(`route=telegram&key=${SECRET}`, '{"update_id":1}'), EXEC)).toEqual({
      kind: "handle",
      request: {
        route: "telegram",
        url: `${EXEC}?route=telegram`,
        method: "POST",
        headers: { [SECRET_HEADER]: SECRET },
        body: '{"update_id":1}',
      },
    });
  });

  it("без ключа заголовка нет — обработчик ответит 401", () => {
    const plan = planPost(event("route=telegram", "{}"), EXEC);

    expect(plan).toMatchObject({ kind: "handle", request: { route: "telegram", headers: {} } });
  });

  it("ключ раскодируется из query (символы & = +)", () => {
    const plan = planPost(event("route=telegram&key=a%26b%3Dc%2Bd", "{}"), EXEC);

    expect(plan).toMatchObject({
      request: { headers: { [SECRET_HEADER]: "a&b=c+d" } },
    });
  });
});

describe("planPost: админ — {key, action} из тела", () => {
  it("действия → метод и section прежнего /api/telegram-setup", () => {
    const cases: Array<[string, { method: "GET" | "POST"; url: string; body?: string }]> = [
      ["health", { method: "GET", url: `${EXEC}?section=health` }],
      ["prompt", { method: "GET", url: `${EXEC}?section=prompt` }],
      ["webhook-get", { method: "GET", url: EXEC }],
      ["webhook-set", { method: "POST", url: EXEC, body: "{}" }],
    ];
    for (const [action, expected] of cases) {
      expect(planPost(admin(action), EXEC)).toEqual({
        kind: "handle",
        request: { route: "admin", headers: { [SECRET_HEADER]: SECRET }, ...expected },
      });
    }
  });

  it("ключ отсутствует — заголовка нет: обработчик отвечает 404 (маршрут скрыт)", () => {
    const plan = planPost(admin("health", undefined), EXEC);

    expect(plan).toMatchObject({ kind: "handle", request: { route: "admin", headers: {} } });
  });

  it("тело не JSON → 400 Invalid JSON", () => {
    expect(planPost(event("route=admin", "не json"), EXEC)).toEqual({
      kind: "reject",
      status: 400,
      error: "Invalid JSON",
    });
  });

  it("неизвестное или отсутствующее действие → 400 с именем действия", () => {
    for (const action of ["reboot", undefined, 42, "constructor", "__proto__"]) {
      expect(planPost(admin(action), EXEC)).toEqual({
        kind: "reject",
        status: 400,
        error: `Неизвестное действие: ${String(action)}`,
      });
    }
  });
});

describe("planPost: прочее", () => {
  it("неизвестный маршрут → 404", () => {
    expect(planPost(event("route=unknown", "{}"), EXEC)).toEqual({
      kind: "reject",
      status: 404,
      error: "Not Found",
    });
  });

  it("без разобранного parameter маршрут читается из queryString", () => {
    const plan = planPost(
      { queryString: "route=telegram&key=k", postData: { contents: "{}" } },
      EXEC,
    );

    expect(plan).toMatchObject({
      request: { route: "telegram", headers: { [SECRET_HEADER]: "k" } },
    });
  });
});
