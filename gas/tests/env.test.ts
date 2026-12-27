import { describe, expect, it } from "vitest";
import { configFromProperties, missingProperties } from "../env";

// Свойства скрипта → конфиг: имена переменных и парсинг те же, что у env,
// поэтому проверяется только подстановка источника.

describe("env: Script Properties → конфиг", () => {
  it("свойства читаются как env: слоты LLM, лимиты, секреты", () => {
    const config = configFromProperties(() => ({
      TELEGRAM_BOT_TOKEN: "123:abc",
      TELEGRAM_WEBHOOK_SECRET: "секрет",
      TELEGRAM_API_ROOT: "https://tg.test/",
      LLM_1_BASE_URL: "https://llm.test/v1/",
      LLM_1_MODEL: "model",
      LLM_1_API_KEY: "key",
      WEB_LLM_LIMIT_PER_HOUR: "7",
      HISTORY_TTL_SECONDS: "600",
      LOG_LEVEL: "DEBUG",
    }));

    expect(config.telegram.botToken).toBe("123:abc");
    expect(config.telegram.webhookSecret).toBe("секрет");
    expect(config.telegram.apiRoot).toBe("https://tg.test");
    expect(config.llm.providers).toEqual([
      expect.objectContaining({
        id: "provider-1",
        baseUrl: "https://llm.test/v1",
        model: "model",
        apiKey: "key",
      }),
    ]);
    expect(config.webLimit.llmPerHour).toBe(7);
    expect(config.history.ttlSeconds).toBe(600);
    expect(config.logLevel).toBe("debug");
  });

  it("пустые свойства деградируют как пустой env: без нейросети, без секрета", () => {
    const config = configFromProperties(() => ({}));

    expect(config.llm.providers).toEqual([]);
    expect(config.telegram.botToken).toBeUndefined();
    expect(config.telegram.webhookSecret).toBeUndefined();
  });

  it("опечатка в имени свойства не теряется молча — уходит в issues LLM", () => {
    const config = configFromProperties(() => ({ LLM_2_MODEL: "model" }));

    expect(config.llm.issues.join("; ")).toMatch(/LLM_2_/);
  });
});

describe("env: missingProperties", () => {
  it("отсутствующие и пустые свойства перечисляются, заполненные — нет", () => {
    const missing = missingProperties({ TELEGRAM_BOT_TOKEN: "token", LLM_1_API_KEY: "   " });

    expect(missing).not.toContain("TELEGRAM_BOT_TOKEN");
    expect(missing).toContain("LLM_1_API_KEY");
    expect(missing).toContain("RTDB_URL");
    expect(missing).toHaveLength(5);
  });
});
