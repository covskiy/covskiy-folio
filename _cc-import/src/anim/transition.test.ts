// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { internalTarget, routeColor } from "./transition";

/** jsdom по умолчанию поднимает страницу на http://localhost:3000 —
    абсолютные URL в тестах собираем из фактического origin, чтобы
    проверка origin у routeColor срабатывала предсказуемо. */
const origin = (): string => window.location.origin;

const setCurrent = (path: string): void => {
  window.history.replaceState({}, "", path);
};

const anchor = (html: string): HTMLAnchorElement => {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host.querySelector("a") as HTMLAnchorElement;
};

describe("routeColor — карта маршрутов", () => {
  it("«/» — цвет чернил (home)", () => {
    expect(routeColor(`${origin()}/`)).toBe("#262220");
  });

  it("/about.html — бумага", () => {
    expect(routeColor(`${origin()}/about.html`)).toBe("#faf9f6");
  });

  it("/works.html — крем", () => {
    expect(routeColor(`${origin()}/works.html`)).toBe("#edeae6");
  });

  it("/works/<slug> — бумага", () => {
    expect(routeColor(`${origin()}/works/some-case`)).toBe("#faf9f6");
  });

  it("чужой origin — фолбэк", () => {
    expect(routeColor("https://example.com/about")).toBe("#edeae6");
  });

  it("невалидная строка — фолбэк", () => {
    expect(routeColor("http://")).toBe("#edeae6");
  });

  it("неизвестный путь — фолбэк", () => {
    expect(routeColor(`${origin()}/unknown-page`)).toBe("#edeae6");
  });

  it("явный фолбэк подменяет дефолт", () => {
    expect(routeColor(`${origin()}/unknown`, "var(--color-menu)")).toBe("var(--color-menu)");
  });
});

describe("routeColor — консистентность TS и CSS", () => {
  // new URL("<литерал>", import.meta.url) vite переписывает как ссылку
  // на ассет — путь к CSS собираем без литерала в первом аргументе
  const here = dirname(fileURLToPath(new URL(import.meta.url)));
  const css = readFileSync(join(here, "../css/constants.css"), "utf8");

  const token = (name: string): string => {
    const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})`));
    if (!m) throw new Error(`токен --${name} не найден в constants.css`);
    return m[1];
  };

  it("значения карты совпадают с токенами палитры", () => {
    // проверяем и факт совпадения, и саму привязку маршрута к токену
    expect(routeColor(`${origin()}/`)).toBe(token("c-ink"));
    expect(routeColor(`${origin()}/about`)).toBe(token("c-paper"));
    expect(routeColor(`${origin()}/works`)).toBe(token("c-cream"));
  });

  it("хексы в карте — в нижнем регистре, как в constants.css", () => {
    for (const hex of ["#262220", "#faf9f6", "#edeae6"]) {
      expect(css.includes(hex)).toBe(true);
    }
  });
});

describe("internalTarget — перехват внутренних ссылок", () => {
  beforeEach(() => {
    setCurrent("/about.html");
  });

  it("хеш-ссылка — не цель", () => {
    expect(internalTarget(anchor('<a href="#top">x</a>'))).toBeNull();
  });

  it("target=_blank — не цель", () => {
    expect(internalTarget(anchor('<a href="/works.html" target="_blank">x</a>'))).toBeNull();
  });

  it("атрибут download — не цель", () => {
    expect(internalTarget(anchor('<a href="/works.html" download="cv.pdf">x</a>'))).toBeNull();
  });

  it("ссылка внутри <dialog> — не цель", () => {
    const host = document.createElement("div");
    host.innerHTML = "<dialog><a href='/works.html'>x</a></dialog>";
    const a = host.querySelector("a") as HTMLAnchorElement;
    expect(internalTarget(a)).toBeNull();
  });

  it("чужой origin — не цель", () => {
    expect(internalTarget(anchor("<a href='https://example.com/'>x</a>"))).toBeNull();
  });

  it("URL идентичен текущему — не цель", () => {
    expect(internalTarget(anchor("<a href='/about.html'>x</a>"))).toBeNull();
  });

  it("тот же pathname, другой hash — не цель", () => {
    setCurrent("/about.html#contacts");
    expect(internalTarget(anchor("<a href='/about.html#top'>x</a>"))).toBeNull();
  });

  it("внутренняя ссылка на другую страницу — URL с её href", () => {
    expect(internalTarget(anchor("<a href='/works.html'>x</a>"))?.href).toBe(
      `${origin()}/works.html`,
    );
  });

  it("относительный href резолвится от текущей страницы", () => {
    setCurrent("/works/some-case.html");
    expect(internalTarget(anchor("<a href='../about.html'>x</a>"))?.href).toBe(
      `${origin()}/about.html`,
    );
  });
});
