/**
 * Синхронный Promise — способ выполнить async-код обработчиков в рантайме без
 * цикла событий (Apps Script).
 *
 * Зачем. Рантайм V8 выполняет микрозадачи только после возврата `doGet`/`doPost`
 * (документация: «after the current call stack clears»), а ответ веб-маршрута
 * собирается из результата обработчика: каждый `await` уступил бы микрозадачу,
 * и на момент возврата результата ещё не было бы. Поэтому сборка `gas/`
 * понижает `async` до генераторов (цель `es2016`): помощник Vite берёт Promise
 * из глобала — `new Promise(...)` и `Promise.resolve(value).then(next, throw)`.
 * Если на время обработки запроса глобальным Promise станет эта реализация, у
 * которой `then` уже завершённого обещания вызывает колбэк сразу, вся цепочка
 * «лимитер → история → нейросеть → отправка» выполняется синхронно, в стеке
 * точки входа. Обработчики `bot/` при этом не меняются.
 *
 * Реализовано ровно то, что встречается в `bot/`: then/catch/finally,
 * resolve/reject/all/race. Ожидающих обещаний в синхронном мире не бывает (нет
 * таймеров и асинхронного I/O), но они поддержаны: колбэки откладываются до
 * завершения, как у нативного Promise.
 */

/** Состояние обещания. */
type State = "pending" | "fulfilled" | "rejected";

type Fulfillable<T> = (value: T | PromiseLike<T>) => void;
type Rejectable = (reason: unknown) => void;

function isSyncPromise(value: unknown): value is SyncPromise<unknown> {
  return value instanceof SyncPromise;
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as PromiseLike<unknown>).then === "function"
  );
}

/**
 * Promise, выполняющий колбэки сразу по завершении. Не заменяет глобальный
 * Promise сам — это делает runSync, на время одного запроса.
 */
export class SyncPromise<T> implements PromiseLike<T> {
  private state: State = "pending";
  private result: T | undefined;
  private failure: unknown;
  // Ожидающие: кто подписан до завершения этого обещания.
  private waiting: Array<(promise: SyncPromise<T>) => void> = [];

  constructor(executor: (resolve: Fulfillable<T>, reject: Rejectable) => void) {
    // Как у нативного: вторая попытка завершить и бросок после resolve игнорируются.
    let done = false;
    try {
      executor(
        (value) => {
          if (done) return;
          done = true;
          this.settleWith(value);
        },
        (reason) => {
          if (done) return;
          done = true;
          this.settleRejected(reason);
        },
      );
    } catch (error) {
      if (done) return;
      done = true;
      this.settleRejected(error);
    }
  }

  /** Состояние на сейчас. */
  get status(): State {
    return this.state;
  }

  /** Значение выполненного обещания; undefined, пока оно не выполнено. */
  get value(): T | undefined {
    return this.state === "fulfilled" ? this.result : undefined;
  }

  /** Причина отклонённого обещания. */
  get reason(): unknown {
    return this.failure;
  }

  private settleWith(outcome: T | PromiseLike<T>): void {
    if (this.state !== "pending") return;
    if (isSyncPromise(outcome)) {
      // Усыновление: завершение приходит из чужого обещания. Обёртки вместо
      // самих методов — иначе внутри них this потеряется.
      if (outcome.status === "pending") {
        outcome.waiting.push((source) => this.settleWith(source as SyncPromise<T>));
      } else if (outcome.status === "fulfilled") {
        // Через settleWith, а не сразу fulfill: значение само может быть обещанием.
        this.settleWith(outcome.value as T);
      } else {
        this.settleRejected(outcome.reason);
      }
      return;
    }
    if (isThenable(outcome)) {
      // Нативное или чужое thenable: в синхронном мире не встречается, но
      // контракт тот же — завершится, когда завершится оно.
      outcome.then(
        (value) => this.settleWith(value as T),
        (reason) => this.settleRejected(reason),
      );
      return;
    }
    this.settleFulfilled(outcome);
  }

  private settleFulfilled(value: T): void {
    if (this.state !== "pending") return;
    this.state = "fulfilled";
    this.result = value;
    this.flush();
  }

  private settleRejected(reason: unknown): void {
    if (this.state !== "pending") return;
    this.state = "rejected";
    this.failure = reason;
    this.flush();
  }

  private flush(): void {
    const waiters = this.waiting;
    this.waiting = [];
    for (const waiter of waiters) waiter(this);
  }

  // Метод then — суть обещания; правило запрещает его «обычным» классам, чтобы
  // объект случайно не стал thenable. Здесь это и есть контракт.
  // oxlint-disable-next-line unicorn/no-thenable
  then<A = T, B = never>(
    onFulfilled?: ((value: T) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): SyncPromise<A | B> {
    const child = new SyncPromise<A | B>(() => {});
    const settleChild = (settled: SyncPromise<T>): void => {
      try {
        if (settled.status === "fulfilled") {
          child.settleWith(
            onFulfilled ? onFulfilled(settled.value as T) : (settled.value as A | B),
          );
        } else if (onRejected) {
          child.settleWith(onRejected(settled.reason));
        } else {
          child.settleRejected(settled.reason);
        }
      } catch (error) {
        child.settleRejected(error);
      }
    };
    if (this.status === "pending") this.waiting.push(settleChild);
    else settleChild(this);
    return child;
  }

  catch<B = never>(onRejected: (reason: unknown) => B | PromiseLike<B>): SyncPromise<T | B> {
    return this.then(undefined, onRejected);
  }

  finally(onFinally: () => void): SyncPromise<T> {
    return this.then<T, T>(
      (value) => {
        onFinally();
        return value;
      },
      (reason) => {
        onFinally();
        throw reason;
      },
    );
  }

  /** Выполненное значение (или то же обещание, если передано оно). */
  static resolve<T>(value: T | PromiseLike<T>): SyncPromise<T> {
    if (isSyncPromise(value)) return value as SyncPromise<T>;
    return new SyncPromise<T>((resolve) => resolve(value));
  }

  /** Отклонённое обещание. */
  static reject<T = never>(reason: unknown): SyncPromise<T> {
    return new SyncPromise<T>((_resolve, reject) => reject(reason));
  }

  /** Все завершены — массив значений в исходном порядке; первое отклонение побеждает. */
  static all<T>(items: Iterable<T | PromiseLike<T>>): SyncPromise<T[]> {
    return new SyncPromise<T[]>((resolve, reject) => {
      const values = Array.from(items) as Array<T | PromiseLike<T>>;
      // Дыры вместо new Array(length): позиция в результате — позиция в списке.
      const result: T[] = [];
      result.length = values.length;
      let pending = values.length;
      if (pending === 0) {
        resolve([]);
        return;
      }
      values.forEach((item, index) => {
        SyncPromise.resolve(item).then((value) => {
          result[index] = value;
          pending -= 1;
          if (pending === 0) resolve(result);
        }, reject);
      });
    });
  }

  /** Первое завершённое из списка. */
  static race<T>(items: Iterable<T | PromiseLike<T>>): SyncPromise<T> {
    return new SyncPromise<T>((resolve, reject) => {
      for (const item of items) {
        SyncPromise.resolve<T>(item).then(resolve, reject);
      }
    });
  }
}

/**
 * Прочитать результат обещания синхронно. Ожидание невозможно по построению:
 * обработчик обязан завершиться в стеке точки входа, иначе ответа не будет.
 * @param {PromiseLike<T>} promise - Результат обработчика.
 * @returns {T} Значение выполненного обещания.
 * @throws Причину отклонённого обещания; ошибку построения — если обещание
 *   оказалось нативным (код не понижен) или не завершилось.
 */
export function unwrapSync<T>(promise: PromiseLike<T>): T {
  if (!isSyncPromise(promise)) {
    throw new Error(
      "обработчик вернул нативный Promise: async не понижен до генераторов — проверьте цель сборки gas/ (es2016)",
    );
  }
  const settled = promise as SyncPromise<T>;
  if (settled.status === "pending") {
    throw new Error("обработчик не завершился синхронно: в Apps Script нет цикла событий");
  }
  if (settled.status === "rejected") throw settled.reason;
  return settled.value as T;
}

/**
 * Выполнить обработчик синхронно: на время вызова глобальный Promise —
 * синхронный, после — нативный восстановлен (в том числе при броске).
 * @param {() => PromiseLike<T>} run - Вызов обработчика; в сборке gas/ его async
 *   уже понижен до генератора и берёт Promise из глобала.
 * @returns {T} Результат обработчика.
 */
export function runSync<T>(run: () => PromiseLike<T>): T {
  const nativePromise = globalThis.Promise;
  globalThis.Promise = SyncPromise as unknown as PromiseConstructor;
  try {
    return unwrapSync(run());
  } finally {
    globalThis.Promise = nativePromise;
  }
}
