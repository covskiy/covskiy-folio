import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Bot } from "../assembly";
import { createRouter } from "../dev/router";

// Роутер dev-адаптера — чистая функция над собранным ботом: обработчики
// подменяются фейками напрямую, моки модулей не нужны.

type Handler = (request: Request) => Promise<Response>;

const marker =
  (name: string): Handler =>
  async (request) =>
    Response.json({ handler: name, url: request.url });

// Логгер — подменённый: проверяем запись об ошибке роутера и не сыплем
// console.error в вывод тестов.
const fakeLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  warnThrottled: vi.fn(),
};

function makeHarness(): {
  route: ReturnType<typeof createRouter>;
  bot: Bot;
  error: ReturnType<typeof vi.fn>;
} {
  const error = vi.fn<(scope: string, message: string) => void>();
  const bot: Bot = {
    webchat: vi.fn(marker("webchat")),
    telegramWebhook: vi.fn(marker("telegram")),
    telegramAdmin: vi.fn(marker("admin")),
  };
  return { route: createRouter(bot, { ...fakeLogger, error }), bot, error };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("роутер dev-адаптера (пути функции Vercel)", () => {
  it("неизвестный путь → 404 JSON, обработчики не вызываются", async () => {
    const { route, bot } = makeHarness();

    const response = await route(new Request("http://localhost/api/other"));

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ ok: false, error: "Not Found" });
    expect(bot.webchat).not.toHaveBeenCalled();
    expect(bot.telegramWebhook).not.toHaveBeenCalled();
    expect(bot.telegramAdmin).not.toHaveBeenCalled();
  });

  it.each([
    ["/api/faq", "webchat", "webchat"],
    ["/api/telegram", "telegramWebhook", "telegram"],
    ["/api/telegram-setup", "telegramAdmin", "admin"],
  ] as const)("%s → бот.%s", async (path, key, name) => {
    const { route, bot } = makeHarness();
    const request = new Request(`http://localhost${path}`);

    const response = await route(request);

    await expect(response.json()).resolves.toEqual({
      handler: name,
      url: `http://localhost${path}`,
    });
    expect(bot[key]).toHaveBeenCalledTimes(1);
    expect(bot[key]).toHaveBeenCalledWith(request);
  });

  it("бросок обработчика → контрактный 500 JSON и запись в лог, а не платформенная ошибка", async () => {
    const { route, bot, error } = makeHarness();
    vi.mocked(bot.webchat).mockImplementationOnce(async () => {
      throw new Error("boom");
    });

    const response = await route(new Request("http://localhost/api/faq"));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ ok: false, error: "Internal Error" });
    // Причина — в логе с контекстом пути и метода; тело ответа деталей не раскрывает
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith("router", "GET /api/faq: boom");
  });
});
