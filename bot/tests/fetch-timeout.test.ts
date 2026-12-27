import { describe, expect, it } from "vitest";
import { withTimeout } from "../fetch-timeout";

// Шов «timeoutMs рядом с signal»: нативный fetch читает таймаут из signal,
// шим fetch в Apps Script — из поля timeoutMs. Оба должны быть в одном init.

describe("withTimeout", () => {
  it("таймаут 1200 мс → init с signal и timeoutMs, прочие поля сохранены", () => {
    const init = withTimeout({ method: "POST", body: "тело" }, 1_200);

    expect(init.timeoutMs).toBe(1_200);
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.method).toBe("POST");
    expect(init.body).toBe("тело");
  });

  it("исходный init не мутирует: signal и timeoutMs появляются в копии", () => {
    const source = { method: "GET" };
    const init = withTimeout(source, 50);

    expect(source).not.toHaveProperty("timeoutMs");
    expect(source).not.toHaveProperty("signal");
    expect(init).not.toBe(source);
  });

  it("signal живой: после таймаута абортится (нативный fetch это и использует)", async () => {
    // AbortSignal.timeout живёт на внутренних таймерах Node, не на фейках
    // vitest — ждём настоящее срабатывание с коротким таймаутом.
    const init = withTimeout({}, 20);
    const aborted = new Promise<void>((resolve) => {
      init.signal.addEventListener("abort", () => resolve());
    });
    const guard = new Promise<never>((_resolve, reject) => {
      setTimeout(() => reject(new Error("signal не абортится за 2 с")), 2_000);
    });

    await Promise.race([aborted, guard]);
    expect(init.signal.aborted).toBe(true);
  });
});
