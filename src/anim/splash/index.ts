/**
 * Вступительная заставка home: политики показа и уход оверлея.
 *
 * Сцена сама живёт в ./motion (рантайм на rAF, без GSAP), шаги подъёма
 * строк — в ./rows. Здесь — решение «показывать или нет», портретный гейт,
 * ожидание готовности сайта и аварийное завершение.
 *
 * Уход — не fade, а вертикальный сдвиг слоя вверх: под уходящей заставкой
 * открывается фон hero, и хэнд-офф hero (слова заголовка) стартует одновременно
 * с уходом (фаза splash-leave) — слова поднимаются снизу навстречу уходящему
 * фону. Получается вертикальная смена слайдов, а не кроссфейд.
 *
 * Показы:
 *  - раз за сессию браузера (sessionStorage, ключ splash-seen); в dev и в
 *    проде одинаково: перезагрузка идёт без заставки;
 *  - ?splash=1 — принудительный показ мимо флага, ?splash=0 — принудительный
 *    пропуск (тот же skip-путь, что повторный визит); «1» сильнее «0»;
 *  - при prefers-reduced-motion заставки нет целиком;
 *  - на планшете в портрете заставка не стартует (экран закрыт notice'ом) и
 *    стартует после поворота в ландшафт.
 *
 * Возврат: () => void — teardown (отмена кадров, снятие слушателей, скрытие
 * оверлея).
 */
import {
  isSplashDone,
  markIntroDone,
  markPageReady,
  markSplashDone,
  markSplashLeave,
  onSiteReady,
} from "../gate";
import { prefersReducedMotion } from "../motion";
import { setScrollLocked } from "../scroll-lock";
import { tabletNoticeMq } from "../tablet-orientation-notice";
import { showHeroStatic } from "../hero-fallback";
import { startScene, stopScene } from "./motion";
import { showRows } from "./rows";
import { HOLD_MS, SKIP_SLIDE_MS, SLIDE_MS } from "./config";

/** Ключ флага «заставка уже показывалась» (sessionStorage). */
const SESSION_KEY = "splash-seen";
/**
 * Потолок ожидания, мс (от входа в ландшафт): если за это время сцена или
 * сайт не закончились — показываем финал и открываем страницу. Должен
 * перекрывать весь штатный хвост заставки: сцена 3.8 с + пауза HOLD_MS +
 * уход SLIDE_MS (≈5.6 с) — иначе в деградированном пути мягкий уход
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

/** ?splash=0 — принудительный пропуск мимо флага сессии (ниже `forced()`). */
function forcedOff(): boolean {
  return new URLSearchParams(location.search).get("splash") === "0";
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
  let slideId = 0;
  let mqHandler: ((e: MediaQueryListEvent) => void) | null = null;

  const overlay = (): HTMLElement | null =>
    document.querySelector<HTMLElement>("[data-intro-splash]");

  // Кнопка «Пропустить» — сосед оверлея (внутрь нельзя: оверлей помечен
  // aria-hidden, и кнопка выпала бы из дерева доступности). Показывается
  // только пока играет сцена — состоянием html[data-splash="play"].
  const skipBtn = document.querySelector<HTMLButtonElement>("[data-splash-skip]");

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

  /** Заставка уходит: слой оверлея сдвигается вверх на свою высоту
      (translateY(-100%)), под ним открывается фон hero. Одновременно с уходом
      (фаза splash-leave) стартует хэнд-офф hero: слова заголовка поднимаются
      снизу навстречу уходящему фону. Композиции не смешиваются — их разносит
      движущаяся граница, поэтому кадр смены читается как вертикальная смена
      слайдов, а не как кроссфейд.

      fast — короткий уход по клику «Пропустить»: длительность переопределяем
      инлайном, а transform меняем следующим кадром (смена transition и
      значения в одном кадре transition может не подхватить). */
  const slideOut = (fast = false): void => {
    if (stopped || ended) return;
    ended = true;
    window.clearTimeout(watchdogId);
    window.clearTimeout(holdId);
    const el = overlay();
    if (!el) {
      hideOverlay();
      markSplashLeave();
      markSplashDone();
      return;
    }
    const ms = fast ? SKIP_SLIDE_MS : SLIDE_MS;
    el.style.transitionDuration = `${ms}ms`;
    el.style.willChange = "transform";
    // Кнопка «Пропустить» на время ухода мертва (сцена уже прервана) —
    // убираем её, чтобы не звать нажатием в пустоту.
    skipBtn?.style.setProperty("display", "none");
    // Хэнд-офф hero стартует вместе с уходом — слова заголовка идут снизу
    // навстречу уходящему фону.
    markSplashLeave();
    requestAnimationFrame(() => {
      if (stopped) return;
      el.style.transform = "translateY(-100%)";
    });
    slideId = window.setTimeout(() => {
      hideOverlay();
      markSplashDone();
    }, ms);
  };

  /** Пропуск по кнопке: сцена обрывается на финальной композиции, дальше —
      короткий сдвиг вверх и штатный хэнд-офф hero.

      Эстафоту отдаём только когда сайт готов принять хэнд-офф: под оверлеем
      hero пуст (строки заголовка скрыты CSS'ом до прелоадера), и без этого
      ожидания пользователь увидел бы «дыру» вместо следующего слайда. */
  const skipSplash = (): void => {
    if (stopped || ended) return;
    window.clearTimeout(holdId);
    stopScene();
    showRows();
    onSiteReady(() => slideOut(true));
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
    markSplashLeave();
    markSplashDone();
    markIntroDone();
    markPageReady();
  };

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
      // слоган успели прочитать, и только потом уводим заставку вверх. И не
      // раньше, чем сайт готов принять хэнд-офф (фаза site-ready).
      holdId = window.setTimeout(() => {
        onSiteReady(() => slideOut());
      }, HOLD_MS);
    });
    watchdogId = window.setTimeout(forceEnd, WATCHDOG_MS);
  };

  const cleanup = (): void => {
    if (stopped) return;
    stopped = true;
    window.clearTimeout(watchdogId);
    window.clearTimeout(holdId);
    window.clearTimeout(slideId);
    if (mqHandler) tabletNoticeMq.removeEventListener("change", mqHandler);
    skipBtn?.removeEventListener("click", onSkip);
    skipBtn?.style.removeProperty("display");
    stopScene();
    hideOverlay();
    // Слой мог остаться на половине сдвига — вернуть его в исходное
    // состояние (иначе при следующем показе он уедет из-под экрана).
    const el = overlay();
    if (el) {
      el.style.transform = "";
      el.style.transitionDuration = "";
      el.style.willChange = "";
    }
  };

  // Повторный визит или ?splash=0 (если нет ?splash=1): заставки нет (и не
  // должно быть её вспышки — флаг ставит inline-скрипт в head ещё до первой
  // отрисовки). markSeen — идемпотентно: после пропуска перезагрузка в той же
  // вкладке тоже идёт без заставки.
  if (!forced() && (forcedOff() || seenInSession())) {
    markSeen();
    hideOverlay();
    markSplashLeave();
    markSplashDone();
    return cleanup;
  }

  // reduced-motion: заставки нет целиком, хэнд-офф стартует сразу.
  if (prefersReducedMotion()) {
    hideOverlay();
    markSplashLeave();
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
