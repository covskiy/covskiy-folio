/** Трёхфазный гейт прелоадера (порт kit/gate.js): intro-start →
    intro-done → page-ready. Подписчики, вставшие ДО открытия фазы,
    стоят в очереди и выполняются при её открытии; вставшие ПОСЛЕ —
    сразу микротаском. Благодаря этому bootStory и разблокировка
    скролла не зависят от порядка инициализации модулей.

    Три фазы вступительной заставки:
    - site-ready — сайт (чанк с GSAP) поднялся, прелоадер готов принять
      хэнд-офф: заставка не уходит раньше этой фазы;
    - splash-leave — заставка УХОДИТ (начался сдвиг слоя вверх): хэнд-офф
      hero стартует одновременно с уходом, слова заголовка поднимаются
      снизу навстречу уходящему фону;
    - splash-done — оверлей заставки снят: на этом фоне приходит шапка
      (на заставке её нет — правило docs/SPLASH.md §4.4). */

function makePhase() {
  let done = false;
  const queue: Array<() => void> = [];
  const run = (fn: () => void) => {
    if (done) {
      queueMicrotask(fn);
      return;
    }
    queue.push(fn);
  };
  const flush = () => {
    if (done) return;
    done = true;
    for (const fn of queue) fn();
    queue.length = 0;
  };
  return { run, flush, isDone: () => done };
}

const introStart = makePhase();
const introDone = makePhase();
const pageReady = makePhase();
const siteReady = makePhase();
const splashLeave = makePhase();
const splashDone = makePhase();

export const onIntroStart = introStart.run;
export const markIntroStart = introStart.flush;
export const onIntroDone = introDone.run;
export const markIntroDone = introDone.flush;
export const onPageReady = pageReady.run;
export const markPageReady = pageReady.flush;
export const onSiteReady = siteReady.run;
export const markSiteReady = siteReady.flush;
/** Заставка начала уходить: хэнд-офф hero стартует вместе со сдвигом слоя
    вверх (прелоадер слушает эту фазу). */
export const onSplashLeave = splashLeave.run;
export const markSplashLeave = splashLeave.flush;
/** Оверлей заставки снят: шапка приходит на этом фоне. */
export const onSplashDone = splashDone.run;
export const markSplashDone = splashDone.flush;
/** Фаза splash-done уже открыта: сцене это нужно, чтобы не стартовать
    позже watchdog'а (страховка гонки «watchdog раньше сцены»). */
export const isSplashDone = splashDone.isDone;
