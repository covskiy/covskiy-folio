// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { isExternal, matchesLocation } from "./menu";

/** jsdom: location.href прямым присваиванием не меняется («not
    implemented») — только replaceState. */
const setCurrent = (path: string): void => {
  window.history.replaceState({}, "", path);
};

const anchor = (html: string): HTMLAnchorElement => {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host.querySelector("a") as HTMLAnchorElement;
};

describe("matchesLocation — активный пункт меню", () => {
  describe("текущая страница «/»", () => {
    beforeEach(() => {
      setCurrent("/");
    });

    it("href «/» — истинен при пустом hash", () => {
      expect(matchesLocation("/")).toBe(true);
    });

    it("href «/» — истинен при hash «#»", () => {
      setCurrent("/#");
      expect(matchesLocation("/")).toBe(true);
    });

    it("href «/» — истинен при hash «#site-top»", () => {
      setCurrent("/#site-top");
      expect(matchesLocation("/")).toBe(true);
    });

    it("href «/» — ложен при другом hash", () => {
      setCurrent("/#contacts");
      expect(matchesLocation("/")).toBe(false);
    });

    it("хук на секцию «/#site-top» — истинен на корне с этим hash", () => {
      setCurrent("/#site-top");
      expect(matchesLocation("/#site-top")).toBe(true);
    });

    it("хук на секцию с чужим hash — ложен", () => {
      setCurrent("/#site-top");
      expect(matchesLocation("/#contacts")).toBe(false);
    });

    it("/index.html эквивалентен «/»", () => {
      setCurrent("/index.html");
      expect(matchesLocation("/")).toBe(true);
    });
  });

  describe("с набором забранных хешей (deep-link в главы home)", () => {
    beforeEach(() => {
      setCurrent("/");
    });

    it("hash главы, не забранный пунктом, — «Главная» активна", () => {
      setCurrent("/#home-services");
      expect(matchesLocation("/", new Set(["#contact"]))).toBe(true);
    });

    it("hash, забранный пунктом («#contact»), — активен он, а не «Главная»", () => {
      setCurrent("/#contact");
      const claimed = new Set(["#contact"]);
      expect(matchesLocation("/", claimed)).toBe(false);
      expect(matchesLocation("/#contact", claimed)).toBe(true);
    });

    it("пустой hash — «Главная» активна и с набором", () => {
      expect(matchesLocation("/", new Set(["#contact"]))).toBe(true);
    });

    it("без набора hash главы — старый контракт: «Главная» не активна", () => {
      setCurrent("/#home-services");
      expect(matchesLocation("/")).toBe(false);
    });
  });

  describe("текущая страница /about.html", () => {
    beforeEach(() => {
      setCurrent("/about.html");
    });

    it("href «/about» истинен", () => {
      expect(matchesLocation("/about")).toBe(true);
    });

    it("href «/about.html» истинен (суффикс срезается)", () => {
      expect(matchesLocation("/about.html")).toBe(true);
    });

    it("href «/» ложен", () => {
      expect(matchesLocation("/")).toBe(false);
    });

    it("href «/works» ложен", () => {
      expect(matchesLocation("/works")).toBe(false);
    });

    it("хеш текущей страницы не делает корень активным", () => {
      setCurrent("/about.html#contacts");
      expect(matchesLocation("/")).toBe(false);
      expect(matchesLocation("/about")).toBe(true);
    });
  });

  it("href без ведущего «/» — не активный пункт", () => {
    setCurrent("/about.html");
    expect(matchesLocation("about")).toBe(false);
  });
});

describe("isExternal — неперехватываемые ссылки", () => {
  beforeEach(() => {
    setCurrent("/about.html");
  });

  it("mailto: — внешняя", () => {
    expect(isExternal(anchor("<a href='mailto:x@y.z'>x</a>"))).toBe(true);
  });

  it("target=_blank — внешняя", () => {
    expect(isExternal(anchor("<a href='/works.html' target='_blank'>x</a>"))).toBe(true);
  });

  it("атрибут download — внешняя", () => {
    expect(isExternal(anchor("<a href='/works.html' download>x</a>"))).toBe(true);
  });

  it("абсолютный http чужого origin — внешняя", () => {
    expect(isExternal(anchor("<a href='https://example.com/'>x</a>"))).toBe(true);
  });

  it("абсолютный своего origin — внутренняя", () => {
    expect(isExternal(anchor("<a href='http://localhost:3000/about.html'>x</a>"))).toBe(false);
  });

  it("относительный href — внутренняя", () => {
    expect(isExternal(anchor("<a href='/about.html'>x</a>"))).toBe(false);
  });

  it("href, не спарсившийся как URL, — внутренняя (не глотаем)", () => {
    // пробел в хосте делает строку невалидным URL — new URL кидает
    expect(isExternal(anchor("<a href='http://ex ample.com/'>x</a>"))).toBe(false);
  });
});
