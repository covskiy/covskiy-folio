import { describe, expect, it, vi } from "vitest";
import { SyncPromise, runSync, unwrapSync } from "../sync-promise";

// Синхронный Promise — основа запуска async-обработчиков в Apps Script. Часы и
// таймеры не нужны: всё проверяется порядком вызовов в одном стеке.

describe("SyncPromise: колбэки выполненного и отклонённого обещания", () => {
  it("then выполненного обещания вызывается сразу, до следующей строки", () => {
    const onFulfilled = vi.fn();

    new SyncPromise<number>((resolve) => resolve(1)).then(onFulfilled);

    expect(onFulfilled).toHaveBeenCalledTimes(1);
    expect(onFulfilled).toHaveBeenCalledWith(1);
  });

  it("цепочка then завершается синхронно, unwrapSync читает результат", () => {
    const result = new SyncPromise<number>((resolve) => resolve(1))
      .then((value) => value + 1)
      .then((value) => `n=${value}`);

    expect(unwrapSync(result)).toBe("n=2");
  });

  it("отклонение минует onFulfilled и приходит в onRejected и catch", () => {
    const onFulfilled = vi.fn();
    const onRejected = vi.fn();
    const failure = new Error("сбой");

    const rejected = new SyncPromise<number>((_resolve, reject) => reject(failure));
    rejected.then(onFulfilled, onRejected);
    const caught = rejected.catch((reason) => `поймано: ${(reason as Error).message}`);

    expect(onFulfilled).not.toHaveBeenCalled();
    expect(onRejected).toHaveBeenCalledWith(failure);
    expect(unwrapSync(caught)).toBe("поймано: сбой");
  });

  it("бросок в executor отклоняет обещание", () => {
    const failure = new Error("в executor");
    const promise = new SyncPromise<number>(() => {
      throw failure;
    });

    expect(promise.status).toBe("rejected");
    expect(promise.reason).toBe(failure);
  });

  it("бросок в колбэке отклоняет дочернее обещание, причина идёт дальше по цепочке", () => {
    const failure = new Error("в колбэке");
    const onRejected = vi.fn();

    new SyncPromise<number>((resolve) => resolve(1))
      .then(() => {
        throw failure;
      })
      .then(undefined, onRejected);

    expect(onRejected).toHaveBeenCalledWith(failure);
  });

  it("вторая попытка завершить игнорируется — как у нативного Promise", () => {
    let resolve: (value: number) => void = () => {};
    let reject: (reason: unknown) => void = () => {};

    const promise = new SyncPromise<number>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    resolve(1);
    resolve(2);
    reject(new Error("поздно"));

    expect(promise.status).toBe("fulfilled");
    expect(promise.value).toBe(1);
  });

  it("finally вызывается на обоих путях и не меняет результат", () => {
    const onFinally = vi.fn();

    const kept = new SyncPromise<number>((resolve) => resolve(5)).finally(onFinally);
    const failed = new SyncPromise<number>((_resolve, reject) => reject(new Error("сбой"))).finally(
      onFinally,
    );

    expect(onFinally).toHaveBeenCalledTimes(2);
    expect(unwrapSync(kept)).toBe(5);
    expect(kept.status).toBe("fulfilled");
    expect(failed.status).toBe("rejected");
  });
});

describe("SyncPromise: ожидающие обещания", () => {
  it("подписка до завершения откладывается, завершение будит всех по порядку", () => {
    const order: string[] = [];
    let resolve: (value: number) => void = () => {};

    const pending = new SyncPromise<number>((res) => {
      resolve = res;
    });
    pending.then((value) => {
      order.push(`первый: ${value}`);
    });
    pending.then((value) => {
      order.push(`второй: ${value}`);
    });

    expect(order).toEqual([]);
    expect(pending.status).toBe("pending");

    resolve(42);

    expect(order).toEqual(["первый: 42", "второй: 42"]);
  });

  it("resolve обещанием усыновляет его состояние, а не кладёт его в значение", () => {
    const inner = new SyncPromise<string>((resolve) => resolve("внутри"));

    const outer = new SyncPromise<string>((resolve) => resolve(inner));

    expect(outer.status).toBe("fulfilled");
    expect(outer.value).toBe("внутри");
  });

  it("resolve ожидающим обещанием завершается вместе с ним", () => {
    let resolveInner: (value: string) => void = () => {};
    const inner = new SyncPromise<string>((resolve) => {
      resolveInner = resolve;
    });

    const outer = new SyncPromise<string>((resolve) => resolve(inner));
    expect(outer.status).toBe("pending");

    resolveInner("позже");

    expect(outer.status).toBe("fulfilled");
    expect(outer.value).toBe("позже");
  });

  it("unwrapSync: ожидающее обещание — ошибка построения, не зависание", () => {
    const pending = new SyncPromise<number>(() => {});

    expect(() => unwrapSync(pending)).toThrow(/не завершился синхронно/);
  });
});

describe("SyncPromise: статические методы", () => {
  it("resolve: обещание возвращается как есть, значение — заворачивается", () => {
    const same = new SyncPromise<number>((resolve) => resolve(1));

    expect(SyncPromise.resolve(same)).toBe(same);
    expect(unwrapSync(SyncPromise.resolve(3))).toBe(3);
  });

  it("reject отклоняет с переданной причиной", () => {
    const failure = new Error("причина");

    expect(SyncPromise.reject<number>(failure).reason).toBe(failure);
  });

  it("all: массив значений в исходном порядке, синхронно", () => {
    const all = SyncPromise.all<number | string>([
      new SyncPromise<number>((resolve) => resolve(1)),
      SyncPromise.resolve("два"),
      3,
    ]);

    expect(unwrapSync(all)).toEqual([1, "два", 3]);
  });

  it("all: пустой список → []", () => {
    expect(unwrapSync(SyncPromise.all([]))).toEqual([]);
  });

  it("all: первое отклонение побеждает, причина — его", () => {
    const failure = new Error("второй упал");
    const all = SyncPromise.all([
      new SyncPromise<number>((resolve) => resolve(1)),
      new SyncPromise<number>((_resolve, reject) => reject(failure)),
      new SyncPromise<number>((_resolve, reject) => reject(new Error("третий"))),
    ]);

    expect(all.status).toBe("rejected");
    expect(all.reason).toBe(failure);
  });

  it("race: побеждает первое завершённое", () => {
    const race = SyncPromise.race([
      new SyncPromise<number>(() => {}),
      new SyncPromise<number>((resolve) => resolve(9)),
    ]);

    expect(unwrapSync(race)).toBe(9);
  });
});

describe("runSync: окно синхронного Promise", () => {
  it("внутри окна глобальный Promise — синхронный, после окна восстановлен нативный", () => {
    const native = globalThis.Promise;
    let inside: unknown;

    runSync(() => {
      inside = globalThis.Promise;
      return new SyncPromise<number>((resolve) => resolve(1));
    });

    expect(inside).toBe(SyncPromise);
    expect(globalThis.Promise).toBe(native);
  });

  it("бросок обработчика восстанавливает Promise и пробрасывает причину", () => {
    const native = globalThis.Promise;
    const failure = new Error("обработчик упал");

    expect(() =>
      runSync(
        () =>
          new SyncPromise<number>(() => {
            throw failure;
          }),
      ),
    ).toThrow(failure);
    expect(globalThis.Promise).toBe(native);
  });

  it("внутри окна нативный синтаксис new Promise + then работает синхронно", () => {
    // Так устроен пониженный async: помощник Vite делает new Promise(...)
    // и Promise.resolve(value).then(next, throw) — без единого await.
    const order: string[] = [];

    const value = runSync(() => {
      const promise = new Promise<number>((resolve) => {
        order.push("executor");
        resolve(7);
      });
      return promise.then((next) => {
        order.push("then");
        return next * 2;
      });
    });

    expect(order).toEqual(["executor", "then"]);
    expect(value).toBe(14);
  });

  it("нативный Promise на выходе обработчика — ошибка с подсказкой про цель сборки", () => {
    expect(() => runSync(async () => 1)).toThrow(/es2016/);
  });
});

// ── Контракт с помощником Vite ─────────────────────────────────────
// Перенесено из выходного файла сборки gas/ (Vite 8, цель es2016): если
// помощник сменит форму, здесь это видно раньше, чем в Apps Script.
type Gen = Generator<unknown, unknown, unknown>;

function asyncGeneratorStep(
  gen: Gen,
  resolve: (value: unknown) => void,
  reject: (reason: unknown) => void,
  next: (value: unknown) => void,
  thrower: (reason: unknown) => void,
  key: "next" | "throw",
  arg?: unknown,
): void {
  try {
    const info = gen[key](arg as never);
    const value = info.value;
    if (info.done) resolve(value);
    else Promise.resolve(value).then(next, thrower);
  } catch (error) {
    reject(error);
  }
}

function asyncToGenerator(fn: () => Gen): () => PromiseLike<unknown> {
  return function run(): PromiseLike<unknown> {
    return new Promise((resolve, reject) => {
      const gen = fn();
      function next(value: unknown): void {
        asyncGeneratorStep(gen, resolve, reject, next, thrower, "next", value);
      }
      function thrower(reason: unknown): void {
        asyncGeneratorStep(gen, resolve, reject, next, thrower, "throw", reason);
      }
      next(undefined);
    });
  };
}

describe("контракт с помощником Vite: пониженный async выполняется синхронно", () => {
  // Пониженный async без await — генератор без yield, ровно так выдаёт Vite.
  // oxlint-disable eslint/require-yield
  it("await и try/catch внутри runSync — результат на месте", () => {
    const inner = asyncToGenerator(function* () {
      return "внутри";
    });
    const outer = asyncToGenerator(function* () {
      try {
        const value = yield inner();
        return `${value}!`;
      } catch {
        return "поймано";
      }
    });

    expect(runSync(() => outer())).toBe("внутри!");
  });

  it("отклонение вложенного async ловится try/catch внешнего", () => {
    const failing = asyncToGenerator(function* () {
      throw new Error("нейросеть недоступна");
    });
    const outer = asyncToGenerator(function* () {
      try {
        return yield failing();
      } catch (error) {
        return `dumb: ${(error as Error).message}`;
      }
    });

    expect(runSync(() => outer())).toBe("dumb: нейросеть недоступна");
  });

  it("цикл с await: несколько шагов подряд в одном стеке", () => {
    const fetchOne = asyncToGenerator(function* () {
      return 10;
    });
    const sum = asyncToGenerator(function* () {
      let total = 0;
      for (let index = 0; index < 3; index++) {
        total += (yield fetchOne()) as number;
      }
      return total;
    });

    expect(runSync(() => sum())).toBe(30);
  });

  it("Promise.all из трёх пониженных async завершается в том же стеке", () => {
    const probe = asyncToGenerator(function* () {
      return "ok";
    });
    const all = asyncToGenerator(function* () {
      return yield Promise.all([probe(), probe(), probe()]);
    });

    expect(runSync(() => all())).toEqual(["ok", "ok", "ok"]);
  });
});
