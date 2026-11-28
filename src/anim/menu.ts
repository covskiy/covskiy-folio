import gsap from "gsap";
import { prefersReducedMotion } from "./motion";
import { setScrollLocked } from "./scroll-lock";
import { morphToCollapsed, morphToFull } from "./menu-icon";
import { revealLines, hideLines } from "./lines";
import { initToUnderlines } from "./underline";
import { applyTheme, type HeaderTheme } from "./header-theme";
import { setTransitionColor, routeColor, coverThenNavigate } from "./transition";
import { scrollToStoryPanel } from "./horizontal-story";
import { smoothScrollTo } from "./lenis";
import { onIntroDone } from "./gate";

/** Полноэкранное меню <dialog> (порт kit/menu.js). Параметры — из
    notes/animations.md §9 и чанка FullscreenMenu эталона, целиком:
    открытие — клип панели inset(0 100% 0 0) → inset(0) 0.88s
    power3.out; пункты — line-reveal 0.7s power2.out, staggerEach 0.07,
    старт 0.14 + i·0.15 (блоки «номер + текст» параллельно), Close —
    0.12, соцссылки — 0.22 + i·0.1; закрытие — клип обратно 0.58s
    (delay 0.08, power3.in), строки гаснут одновременно через
    hideLines. Только клип: scaleX 0.28s из описания §9 в kit-порте
    отсутствует (решение Фазы 4 — следуем kit).

    Отличия от эталона (решения Фазы 4, см. PROGRESS.md):
    - menu.show(), не showModal: шапка (z-110) остаётся сверху —
      на мобиле меню закрывают бургером. Модальность вручную: inert
      на всё тело, кроме header и dialog (у нас футер вне main, эталонный
      инерт только main оставлял бы его табом), Escape, скролл-лок.
    - состояния пунктов — aria-current (стилит menu.css);
      data-nav-active эталона не заводим.
    - активный пункт закрывает меню без reload.
    - цвет cover для ссылок меню реально передаётся в шторку (в
      эталоне вычислен, но потерян); соцстаггер берётся из CFG
      верхнего уровня (там читался несуществующий CFG.lines.…).
    - клик по внутренней ссылке во время раскрытия не глотается:
      шторка стартует сразу (pendingNav), меню гаснет под ней.

    Хуки: [data-menu], [data-menu-panel], [data-menu-toggle] (кнопка
    disabled в разметке — включается по page-ready: на home после
    интро, на внутренних сразу, гейт уже открыт), [data-menu-close],
    [data-nav-item], [data-menu-num]/[data-menu-text] (блоки пункта),
    [data-social-link]; строки — ручные [data-line]. */

const CFG = {
  // базовый конфиг line-reveal внутри меню
  lines: {
    yPercent: 102,
    staggerEach: 0.07,
    duration: 1,
    ease: "power2.out",
    gapBetweenBlocks: 0.15,
  },
  socialBlockStagger: 0.1,
  itemsDuration: 0.7,
  itemsEase: "power2.out",
  itemOffset: 0.14, // старт пунктов: 0.14 + i * 0.15
  closeOffset: 0.12, // старт кнопки Close
  socialOffset: 0.22, // старт соцссылок: 0.22 + i * 0.1
  clipOpenDuration: 0.88,
  clipCloseDuration: 0.58,
  clipCloseDelay: 0.08,
  clipCloseFinish: 0.66,
};

// палитра, в которую перекрашивается шапка, пока меню открыто
const HEADER_MENU_THEME: HeaderTheme = {
  bg: "var(--color-menu)",
  text: "var(--color-milk)",
  border: "var(--color-line-dark)",
};

/** Маршрут без хеша и суффиксов: /index.html → / (vite-MPA). Нужен
    и ссылкой-якорем «/#…» — там маршрут важен, хеш не имеет значения. */
export function currentPath(): string {
  const raw = window.location.pathname.replace(/\.html$/, "").replace(/\/$/, "");
  return raw === "/index" ? "/" : raw || "/";
}

/** Хеши, забранные отдельными пунктами меню (href «/#…», сейчас один —
    #contact): на них «Главная» не претендует, активен пункт с совпавшим
    хешем. */
function claimedHashes(menu: HTMLDialogElement): Set<string> {
  const hashes = new Set<string>();
  for (const a of menu.querySelectorAll<HTMLAnchorElement>("a[data-nav-item]")) {
    const href = a.getAttribute("href");
    if (href?.startsWith("/#")) hashes.add(href.slice(1));
  }
  return hashes;
}

/** Активный пункт по pathname/hash. /index.html и / — один дом;
    /about.html-суффиксы срезаются (vite-MPA). Хеши глав home
    (#home-services и пр.), которые не забрал ни один пункт, считаются
    «Главной»: deep-link в середину страницы — та же страница, а не
    «нигде» (с hash-sync «Главная» иначе не подсвечивалась бы никогда).
    claimed — набор забранных хешей; без него (старый контракт, тесты)
    «Главная» активна только при пустом/служебном хеше. */
export function matchesLocation(href: string, claimed?: ReadonlySet<string>): boolean {
  const path = currentPath();
  const hash = window.location.hash;
  if (href === "/") {
    if (path !== "/") return false;
    if (!claimed) return hash === "" || hash === "#" || hash === "#site-top";
    return !claimed.has(hash);
  }
  if (href.startsWith("/#")) return path === "/" && hash === href.slice(1);
  if (href.startsWith("/")) {
    // href нормализуем тем же проходом, что и pathname (vite-MPA с суффиксами)
    const target = href.replace(/\.html$/, "").replace(/\/$/, "") || "/";
    return path === target;
  }
  return false;
}

function refreshActiveItems(menu: HTMLDialogElement): void {
  const claimed = claimedHashes(menu);
  for (const a of menu.querySelectorAll<HTMLAnchorElement>("a[data-nav-item]")) {
    const href = a.getAttribute("href");
    if (href && matchesLocation(href, claimed)) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

/** Внешняя ссылка (target/download/не-http(s)) — не перехватываем. */
export function isExternal(a: HTMLAnchorElement): boolean {
  const href = a.getAttribute("href") ?? "";
  if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return true;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return false;
  }
  return (
    (url.protocol !== "http:" && url.protocol !== "https:") || url.origin !== window.location.origin
  );
}

export function initFullscreenMenu(): () => void {
  const menu = document.querySelector<HTMLDialogElement>("[data-menu]");
  const panel = menu?.querySelector<HTMLElement>("[data-menu-panel]");
  const toggle = document.querySelector<HTMLButtonElement>("[data-menu-toggle]");
  const closeBtn = menu?.querySelector<HTMLButtonElement>("[data-menu-close]");
  const header = document.querySelector<HTMLElement>("[data-intro-header]");
  if (!menu || !panel || !toggle) return () => {};

  const offUnderlines = initToUnderlines(panel);
  let open = false;
  let busy = false; // защита от двойного клика во время анимации
  // переход уже запланирован — ввод меню игнорируется до ухода со страницы
  let pendingNav = false;
  let tl: gsap.core.Timeline | null = null;
  let savedHeaderTheme: Record<"bg" | "text" | "border", string> | null = null;
  let inerted: Element[] = [];

  // модальность без showModal: инертим всё тело, кроме шапки (бургер —
  // закрытие на мобиле) и самого меню
  const lockPage = () => {
    inerted = [...document.body.children].filter((el) => !el.matches("header, dialog"));
    for (const el of inerted) el.setAttribute("inert", "");
  };
  const unlockPage = () => {
    for (const el of inerted) el.removeAttribute("inert");
    inerted = [];
  };

  const lineEls = () => [...panel.querySelectorAll<HTMLElement>("[data-line]")];
  const itemBlocks = (a: HTMLAnchorElement) =>
    [
      a.querySelector<HTMLElement>("[data-menu-num]"),
      a.querySelector<HTMLElement>("[data-menu-text]"),
    ].filter((el): el is HTMLElement => el !== null);

  const saveHeaderTheme = () => {
    if (!header) return;
    savedHeaderTheme = {
      bg: header.style.getPropertyValue("--header-bg"),
      text: header.style.getPropertyValue("--header-text"),
      border: header.style.getPropertyValue("--header-border"),
    };
    applyTheme(header, HEADER_MENU_THEME);
  };
  const restoreHeaderTheme = () => {
    if (!header || !savedHeaderTheme) return;
    const { bg, text, border } = savedHeaderTheme;
    for (const [name, value] of [
      ["--header-bg", bg],
      ["--header-text", text],
      ["--header-border", border],
    ] as const) {
      if (value) header.style.setProperty(name, value);
      else header.style.removeProperty(name);
    }
    savedHeaderTheme = null;
  };

  const onKeydown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && menu.open && !pendingNav) {
      e.preventDefault();
      hide({ force: true });
    }
  };

  const show = () => {
    if (open || busy) return;
    open = true;
    busy = true;
    refreshActiveItems(menu);
    if (!menu.open) menu.show();
    toggle.setAttribute("aria-expanded", "true");
    setScrollLocked(true);
    morphToCollapsed();
    saveHeaderTheme();
    lockPage();
    document.addEventListener("keydown", onKeydown, true);

    const finish = () => {
      busy = false;
      closeBtn?.focus({ preventScroll: true });
    };

    if (prefersReducedMotion()) {
      // CSS-старт панели — закрытый клип: ставим финальное значение
      // явно (clearProps, как в эталоне, вернул бы CSS-клип и меню
      // осталось бы невидимым)
      gsap.set(panel, { clipPath: "inset(0 0% 0 0)" });
      gsap.set(lineEls(), { opacity: 1, clearProps: "transform" });
      finish();
      return;
    }
    gsap.set(panel, { clipPath: "inset(0 100% 0 0)" });
    tl?.kill();
    const t = (tl = gsap.timeline({ defaults: { ease: "power3.out" }, onComplete: finish }));
    t.to(panel, { clipPath: "inset(0 0% 0 0)", duration: CFG.clipOpenDuration }, 0);
    // пункты: блоки (номер + текст) параллельно, старт 0.14 + i * 0.15
    menu.querySelectorAll<HTMLAnchorElement>("a[data-nav-item]").forEach((a, i) => {
      const blocks = itemBlocks(a);
      if (blocks.length)
        t.add(
          revealLines(blocks, {
            ...CFG.lines,
            duration: CFG.itemsDuration,
            ease: CFG.itemsEase,
            parallelBlocks: true,
            revertOnComplete: false,
          }),
          CFG.itemOffset + i * CFG.lines.gapBetweenBlocks,
        );
    });
    if (closeBtn)
      t.add(
        revealLines([closeBtn], {
          ...CFG.lines,
          duration: CFG.itemsDuration,
          ease: CFG.itemsEase,
          revertOnComplete: false,
        }),
        CFG.closeOffset,
      );
    menu.querySelectorAll<HTMLAnchorElement>("[data-social-link]").forEach((s, i) => {
      t.add(
        revealLines([s], {
          ...CFG.lines,
          duration: CFG.itemsDuration,
          ease: CFG.itemsEase,
          revertOnComplete: false,
        }),
        CFG.socialOffset + i * CFG.socialBlockStagger,
      );
    });
  };

  const hide = ({
    immediate = false,
    force = false,
    onDone,
  }: { immediate?: boolean; force?: boolean; onDone?: () => void } = {}) => {
    if (!open || (busy && !force)) return;
    busy = true;
    open = false;
    toggle.setAttribute("aria-expanded", "false");
    const finish = () => {
      if (menu.open) menu.close();
      restoreHeaderTheme();
      unlockPage();
      document.removeEventListener("keydown", onKeydown, true);
      setScrollLocked(false);
      // гигиена перед следующим открытием (как te() в оригинале)
      gsap.set(panel, { clearProps: "clipPath" });
      gsap.set(lineEls(), { opacity: 0, clearProps: "transform,willChange" });
      busy = false;
      toggle.focus({ preventScroll: true });
      onDone?.();
    };

    if (immediate || prefersReducedMotion()) {
      // при force убиваем недоигравший таймлайн раскрытия: его
      // onComplete не нужен — busy сбросит finish самого hide
      tl?.kill();
      morphToFull();
      gsap.set(lineEls(), { opacity: 1, clearProps: "transform" });
      finish();
      return;
    }
    morphToFull();
    tl?.kill();
    tl = gsap.timeline({ defaults: { ease: "power3.in" }, onComplete: finish });
    // строки гаснут одновременно (fade, 1s power2.out) — экран уже уходит под клип
    tl.add(hideLines(lineEls(), { ...CFG.lines, parallelBlocks: true }), 0);
    tl.to(
      panel,
      { clipPath: "inset(0 100% 0 0)", duration: CFG.clipCloseDuration },
      CFG.clipCloseDelay,
    );
    tl.call(restoreHeaderTheme, [], CFG.clipCloseFinish);
  };

  const toggleClick = () => {
    // переход уже запланирован: закрытие открыло бы open=false и
    // отложенный forced-immediate-hide вышел бы по guard — переход бы
    // не случился
    if (pendingNav) return;
    if (menu.open) hide();
    else show();
  };
  toggle.addEventListener("click", toggleClick);
  for (const btn of menu.querySelectorAll("[data-menu-close]"))
    btn.addEventListener("click", () => {
      if (!pendingNav) hide({ force: true });
    });
  menu.addEventListener("close", () => {
    document.removeEventListener("keydown", onKeydown, true);
  });

  // ссылки меню: "#" — просто закрыть; активная — закрыть без reload
  // (решение Фазы 4); внутренние — шторка цветом маршрута, меню гаснет
  // под ней мгновенно; внешние (mailto и пр.) — мимо перехвата;
  // якорь «/#…» — не переход, а скролл к цели на своей странице
  // (scrollToStoryPanel, «Контакты» → слайд/футер контактов).
  // Клик во время раскрытия не глотается: шторка цвета маршрута стартует
  // сразу, раскрытие доигрывает под ней и гаснет при полном покрытии.
  // После фиксации намерения (pendingNav) ввод меню игнорируется;
  // активный пункт/"#"/Close/Escape во время раскрытия закрывают меню
  // силой (force), обходя busy
  for (const a of menu.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    a.addEventListener("click", (e) => {
      const href = a.getAttribute("href") ?? "";
      if (href === "#" || href === "") {
        e.preventDefault();
        hide({ force: true });
        return;
      }
      if (isExternal(a)) return;
      // Якорь (/#…): нативный переход не годится. На home цель живёт
      // внутри transformed-контейнера пина (hash-скролл её не находит) —
      // ведём историю к панели сами, прогоном по расстоянию (reveal'ы
      // панелей честно отстреляют по пути). На вертикальных страницах
      // (works/about — свои футеры с id="contact") — плавный скролл к
      // своим контактам, без переезда на home. Цели нет (вдруг ссылку
      // сняли) — дальше общий поток: шторка и внутренний переезд.
      if (href.startsWith("/#")) {
        const anchorTarget = document.getElementById(href.slice(2));
        if (anchorTarget) {
          const story = document.querySelector<HTMLElement>("[data-horizontal-story]");
          e.preventDefault();
          // хеш фиксируем сразу: пункт станет активным (matchesLocation),
          // URL честно отдаёт «мы на контактах» даже при перезагрузке
          history.replaceState(null, "", href.slice(1));
          refreshActiveItems(menu);
          hide({
            force: true,
            onDone: () => {
              // скролллок к этому месту снят (finish до onDone)
              if (!story || !scrollToStoryPanel(story, anchorTarget)) {
                smoothScrollTo(anchorTarget);
              }
            },
          });
          return;
        }
      }
      e.preventDefault();
      if (matchesLocation(href, claimedHashes(menu))) {
        hide({ force: true });
        return;
      }
      if (open && !pendingNav) {
        pendingNav = true;
        setTransitionColor(a.dataset.transitionColor ?? routeColor(href, "var(--color-menu)"));
        coverThenNavigate(() =>
          hide({ immediate: true, force: true, onDone: () => window.location.assign(a.href) }),
        );
      }
    });
  }

  const refresh = () => refreshActiveItems(menu);
  window.addEventListener("hashchange", refresh);
  window.addEventListener("popstate", refresh);
  refreshActiveItems(menu);

  // тоггл разблокируется гейтом page-ready: home — после интро
  // (прелоадер), внутренние страницы — микротаском (гейт уже открыт)
  onIntroDone(() => {
    toggle.disabled = false;
  });

  return () => {
    offUnderlines();
    window.removeEventListener("hashchange", refresh);
    window.removeEventListener("popstate", refresh);
    document.removeEventListener("keydown", onKeydown, true);
    tl?.kill();
    if (menu.open) menu.close();
    setScrollLocked(false);
  };
}
