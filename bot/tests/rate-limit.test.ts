import { describe, expect, it, vi } from "vitest";
import { createRateLimiter } from "../rate-limit";
import { createConfig } from "../config";
import type { Logger } from "../log";

// Лимитер — шов между платформами: счётчик и пороги приходят инъекцией.
// Сети и store нет: incr — Map со счётчиками, вызовы записывает.

/** Счётчик на Map: возвращает значение после инкремента, ключи и TTL — в журнал. */
function fakeIncr(maxValue = Number.POSITIVE_INFINITY) {
  const values = new Map<string, number>();
  const incr = vi.fn(async (key: string, _ttl: number): Promise<number | null> => {
    const next = (values.get(key) ?? 0) + 1;
    values.set(key, next);
    return Math.min(next, maxValue);
  });
  return { incr, values };
}

function makeLog(): Logger {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    warnThrottled: vi.fn(),
  };
}

const CONFIG = createConfig({ RATE_LIMIT_MAX: "3", RATE_LIMIT_WINDOW_SECONDS: "60" });

describe("createRateLimiter: бакетный режим (Vercel, dev)", () => {
  it("в пределах порога → ok:true, llm:true; ключ rate:{bucket} с окном из config", async () => {
    const { incr } = fakeIncr();
    const hit = createRateLimiter({ incr, config: CONFIG, log: makeLog() });

    const verdict = await hit("web:203.0.113.1");

    expect(verdict).toEqual({ ok: true, llm: true });
    expect(incr).toHaveBeenCalledWith("rate:web:203.0.113.1", 60);
  });

  it("счётчик выше порога → ok:false, llm:true, предупреждение троттлится", async () => {
    const log = makeLog();
    const hit = createRateLimiter({ incr: fakeIncr().incr, config: CONFIG, log });

    const fourth = await hit("tg:42")
      .then(() => hit("tg:42"))
      .then(() => hit("tg:42"))
      .then(() => hit("tg:42"));

    expect(fourth).toEqual({ ok: false, llm: true });
    expect(log.warnThrottled).toHaveBeenCalledWith(
      "rate-limit",
      "exceeded",
      "лимит исчерпан: tg:42",
    );
  });

  it("бакеты независимы: web и tg не делят окно", async () => {
    const { incr } = fakeIncr();
    const hit = createRateLimiter({ incr, config: CONFIG, log: makeLog() });

    await hit("web:1");
    await hit("web:1");
    await hit("web:1");
    const web = await hit("web:1");
    const tg = await hit("tg:1");

    expect(web.ok).toBe(false);
    expect(tg.ok).toBe(true);
  });

  it("fail-open: счётчик недоступен (null) → ok:true, llm:true, без предупреждения", async () => {
    const log = makeLog();
    const hit = createRateLimiter({
      incr: async () => null,
      config: CONFIG,
      log,
    });

    expect(await hit("web:1")).toEqual({ ok: true, llm: true });
    expect(log.warnThrottled).not.toHaveBeenCalled();
  });
});

describe("createRateLimiter: общий счётчик веб-справки (Apps Script)", () => {
  const GLOBAL = createConfig({
    RATE_LIMIT_MAX: "3",
    RATE_LIMIT_WINDOW_SECONDS: "60",
    WEB_LLM_LIMIT_PER_HOUR: "2",
    WEB_LIMIT_PER_DAY: "4",
  });

  function globalLimiter() {
    const { incr, values } = fakeIncr();
    const log = makeLog();
    const hit = createRateLimiter({ incr, config: GLOBAL, log, webGlobalCounter: true });
    return { hit, incr, values, log };
  }

  it("в пределах обоих порогов → ok:true, llm:true; счётчики часа и суток, не бакет", async () => {
    const { hit, incr } = globalLimiter();

    const verdict = await hit("web:203.0.113.1");

    expect(verdict).toEqual({ ok: true, llm: true });
    expect(incr).toHaveBeenCalledWith("rate:web:hour", 3_600);
    expect(incr).toHaveBeenCalledWith("rate:web:day", 86_400);
    expect(incr).not.toHaveBeenCalledWith("rate:web:203.0.113.1", expect.anything());
  });

  it("часовой порог исчерпан → llm:false, ok:true (деградация, не отказ)", async () => {
    const { hit, log } = globalLimiter();

    const first = await hit("web:1");
    const second = await hit("web:2");
    const third = await hit("web:3");

    expect(first).toEqual({ ok: true, llm: true });
    expect(second).toEqual({ ok: true, llm: true });
    // Третий вопрос в часе: бакеты разные, счётчик общий — нейросеть уже не зовётся
    expect(third).toEqual({ ok: true, llm: false });
    expect(log.warnThrottled).toHaveBeenCalledWith(
      "rate-limit",
      "web-hour",
      "часовой порог нейросети исчерпан — отвечаю по справке",
    );
  });

  it("суточный порог исчерпан → ok:false (отказ), и это главнее часового", async () => {
    const { hit, log } = globalLimiter();

    for (let i = 0; i < 4; i++) await hit("web:1");
    const fifth = await hit("web:1");

    expect(fifth).toEqual({ ok: false, llm: false });
    expect(log.warnThrottled).toHaveBeenCalledWith(
      "rate-limit",
      "web-day",
      "суточный порог веб-справки исчерпан",
    );
  });

  it("fail-open: оба счётчика недоступны → ok:true, llm:true", async () => {
    const log = makeLog();
    const hit = createRateLimiter({
      incr: async () => null,
      config: GLOBAL,
      log,
      webGlobalCounter: true,
    });

    expect(await hit("web:1")).toEqual({ ok: true, llm: true });
    expect(log.warnThrottled).not.toHaveBeenCalled();
  });

  it("Telegram и в этом режиме остаётся пороговым на чат: ключ rate:tg:{chatId}", async () => {
    const { hit, incr } = globalLimiter();

    await hit("tg:42");

    expect(incr).toHaveBeenCalledWith("rate:tg:42", 60);
    expect(incr).not.toHaveBeenCalledWith("rate:web:hour", expect.anything());
  });
});
