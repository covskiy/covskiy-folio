/** Трёхфазный гейт прелоадера (порт kit/gate.js): intro-start →
    intro-done → page-ready. Подписчики, вставшие ДО открытия фазы,
    стоят в очереди и выполняются при её открытии; вставшие ПОСЛЕ —
    сразу микротаском. Благодаря этому bootStory и разблокировка
    скролла не зависят от порядка инициализации модулей. */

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
  return { run, flush };
}

const introStart = makePhase();
const introDone = makePhase();
const pageReady = makePhase();

export const onIntroStart = introStart.run;
export const markIntroStart = introStart.flush;
export const onIntroDone = introDone.run;
export const markIntroDone = introDone.flush;
export const onPageReady = pageReady.run;
export const markPageReady = pageReady.flush;
