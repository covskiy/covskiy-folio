/** Трёхфазный gate прелоадера: intro-start → intro-done → page-ready.
    Подписчики до фазы встают в очередь, после — выполняются микротаском. */
function makePhase() {
  let done = false;
  const queue = [];
  const run = (fn) => {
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
