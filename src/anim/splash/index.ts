/**
 * Вступительная заставка home: политики показа и fade оверлея.
 *
 * Сцена сама живёт в ./motion (рантайм на rAF, без GSAP), шаги подъёма
 * строк — в ./rows. Здесь — решение «показывать или нет», портретный гейт,
 * ожидание готовности сайта и аварийное завершение.
 *
 * Показы:
 *  - раз за сессию браузера (sessionStorage, ключ splash-seen); в dev и в
 *    проде одинаково: перезагрузка идёт без заставки, принудительный показ —
 *    по ?splash=1;
 *  - при prefers-reduced-motion заставки нет целиком;
 *  - на планшете в портрете заставка не стартует (экран закрыт notice'ом) и
 *    стартует после поворота в ландшафт.
 *
 * Возврат: () => void — teardown (отмена кадров, снятие слушателей, скрытие
 * оверлея).
 */
import { isSplashDone, markIntroDone, markPageReady, markSplashDone, onSiteReady } from "../gate";
import { prefersReducedMotion } from "../motion";
import { setScrollLocked } from "../scroll-lock";
import { tabletNoticeMq } from "../tablet-orientation-notice";
import { showHeroStatic } from "../hero-fallback";
import { startScene, stopScene } from "./motion";
import { showRows } from "./rows";
import { FADE_MS, HOLD_MS, SKIP_FADE_MS } from "./config";

/** Ключ флага «заставка уже показывалась» (sessionStorage). */
const SESSION_KEY = "splash-seen";
/**
 * Потолок ожидания, мс (от входа в ландшафт): если за это время сцена или
 * сайт не закончились — показываем финал и открываем страницу. Должен
 * перекрывать весь штатный хвост заставки: сцена 3.8 с + пауза HOLD_MS +
 * fade FADE_MS (≈5.3 с) — иначе в деградированном пути мягкий уход
 * обрывался бы на полпути.
 */
const WATCHDOG_MS = 9000;

/** Заставка уже показывалась в этой сессии браузера? */
function seenInSession(): boolean {
  try {
    return sessionStorage.getItem(SESSION_KEY) !== null;
  } catch {
    // приватный режим / sandboxed iframe: хранилища нет — считаем, что не
    // видели, и показываем заставку как при первом визите
    return false;
  }
}

/** Запомнить показ. Ошибка хранилища не мешает сцене. */
function markSeen(): void {
  try {
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    // хранилище недоступно — заставка покажется и на следующем визите
  }
}

/** ?splash=1 — принудительный показ мимо флага сессии. */
function forced(): boolean {
  return new URLSearchParams(location.search).get("splash") === "1";
}

/** Заставка уже запущена (сцена идёт или ждёт ландшафта). */
let started = false;

export function startSplash(): () => void {
  // Идемпотентность: точку входа зовёт и home-boot (после поворота в
  // ландшафт) — второй вызов не должен начинать сцену заново.
  if (started) return () => {};
  started = true;

  let stopped = false;
  let ended = false;
  let watchdogId = 0;
  let holdId = 0;
  let fadeId = 0;
  let mqHandler: ((e: MediaQueryListEvent) => void) | null = null;

  const overlay = (): HTMLElement | null =>
    document.querySelector<HTMLElement>("[data-intro-splash]");

  /** Состояние заставки на <html>: "play" — сцена идёт (шапка не кликабельна),
      атрибут снимается вместе с оверлеем. */
  const setSplashState = (value: "play" | null): void => {
    if (value === null) delete document.documentElement.dataset.splash;
    else document.documentElement.dataset.splash = value;
  };

  /** Снять оверлей и вернуть шапку к кликам. */
  const hideOverlay = (): void => {
    const el = overlay();
    if (el) el.style.display = "none";
    setSplashState(null);
  };

  /** Заставка уходит: сперва fade оверлея, и только когда он снят — фаза
      splash-done: хэнд-офф hero (слова, тэглайн, шапка) стартует на пустом
      тёмном экране. Перекрытия нет: оба экрана не читаются одновременно.

      fast — короткий уход по клику «Пропустить»: длительность переопределяем
      инлайном, а прозрачность меняем следующим кадром (смена transition и
      значения в одном кадре transition может не подхватить). */
  const fadeOut = (fast = false): void => {
    if (stopped || ended) return;
    ended = true;
    window.clearTimeout(watchdogId);
    window.clearTimeout(holdId);
    const el = overlay();
    if (!el) {
      hideOverlay();
      markSplashDone();
      return;
    }
    if (fast) {
      el.style.transitionDuration = `${SKIP_FADE_MS}ms`;
      requestAnimationFrame(() => {
        el.style.opacity = "0";
      });
    } else {
      el.style.opacity = "0";
    }
    fadeId = window.setTimeout(
      () => {
        hideOverlay();
        markSplashDone();
      },
      fast ? SKIP_FADE_MS : FADE_MS,
    );
  };

  /** Пропуск по кнопке: сцена обрывается на финальной композиции, дальше —
      короткий fade и штатный хэнд-офф hero.

      Эстафоту отдаём только когда сайт готов принять хэнд-офф: под оверлеем
      hero пуст (строки заголовка скрыты CSS'ом до прелоадера), и без этого
      ожидания пользователь увидел бы «дыру» вместо следующего слайда. */
  const skipSplash = (): void => {
    if (stopped || ended) return;
    window.clearTimeout(holdId);
    stopScene();
    showRows();
    onSiteReady(() => fadeOut(true));
  };

  /** Аварийное завершение: сцена или сайт не дошли — показываем финал. */
  const forceEnd = (): void => {
    if (stopped || ended) return;
    ended = true;
    stopScene();
    showRows();
    hideOverlay();
    showHeroStatic();
    if (!tabletNoticeMq.matches) setScrollLocked(false);
    markSplashDone();
    markIntroDone();
    markPageReady();
  };

  // Кнопка «Пропустить» — сосед оверлея (внутрь нельзя: оверлей помечен
  // aria-hidden, и кнопка выпала бы из дерева доступности). Показывается
  // только пока играет сцена — состоянием html[data-splash="play"].
  const skipBtn = document.querySelector<HTMLButtonElement>("[data-splash-skip]");
  const onSkip = (): void => skipSplash();
  skipBtn?.addEventListener("click", onSkip);

  const begin = (): void => {
    if (stopped || isSplashDone()) return;
    markSeen();
    setScrollLocked(true);
    // Шапка над оверлеем (z 110 > 100) — на время сцены она не кликабельна.
    // Атрибут снимается вместе с оверлеем (hideOverlay): иначе шапка
    // осталась бы мёртвой для клика после заставки.
    setSplashState("play");
    startScene(() => {
      // Строки поднялись — держим финальную композицию (HOLD_MS), чтобы
      // слоган успели прочитать, и только потом гасим заставку. И не раньше,
      // чем сайт готов принять хэнд-офф (фаза site-ready).
      holdId = window.setTimeout(() => {
        onSiteReady(() => fadeOut());
      }, HOLD_MS);
    });
    watchdogId = window.setTimeout(forceEnd, WATCHDOG_MS);
  };

  const cleanup = (): void => {
    if (stopped) return;
    stopped = true;
    window.clearTimeout(watchdogId);
    window.clearTimeout(holdId);
    window.clearTimeout(fadeId);
    if (mqHandler) tabletNoticeMq.removeEventListener("change", mqHandler);
    skipBtn?.removeEventListener("click", onSkip);
    stopScene();
    hideOverlay();
  };

  // Повторный визит в сессии: заставки нет (и не должно быть её вспышки —
  // флаг ставит inline-скрипт в head ещё до первой отрисовки).
  if (!forced() && seenInSession()) {
    hideOverlay();
    markSplashDone();
    return cleanup;
  }

  // reduced-motion: заставки нет целиком, хэнд-офф стартует сразу.
  if (prefersReducedMotion()) {
    hideOverlay();
    markSplashDone();
    return cleanup;
  }

  // Планшет в портрете: экран закрыт notice'ом — заставка ждёт ландшафта.
  if (tabletNoticeMq.matches) {
    mqHandler = (e: MediaQueryListEvent): void => {
      if (e.matches) return;
      if (mqHandler) tabletNoticeMq.removeEventListener("change", mqHandler);
      mqHandler = null;
      // Старт сцены и перевзвод замка — после всех слушателей события:
      // notice при повороте снимает замок, микротаск ставит его обратно.
      queueMicrotask(begin);
    };
    tabletNoticeMq.addEventListener("change", mqHandler);
    return cleanup;
  }

  begin();
  return cleanup;
}
