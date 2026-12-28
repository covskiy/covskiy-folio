import { describe, expect, it } from "vitest";
import { createMemoryPort } from "../dev/memory-port";

// Часы инжектированы: срок жизни и окно счётчика проверяются переводом часов,
// без ожиданий. Сети и env нет — порт целиком в памяти.

const NOW = 1_700_000_000_000;

/** Порт с управляемыми часами. */
function makePort() {
  let clock = NOW;
  const port = createMemoryPort({ now: () => clock });
  return {
    port,
    tick: (ms: number): void => {
      clock += ms;
    },
  };
}

describe("memory-port: get / set — срок жизни записи", () => {
  it("запись читается до срока и исчезает после", async () => {
    const { port, tick } = makePort();

    await port.set("chat:tg:1", "история", 60);
    await expect(port.get("chat:tg:1")).resolves.toBe("история");

    tick(60_000);
    await expect(port.get("chat:tg:1")).resolves.toBeNull();
  });

  it("повторная запись обновляет значение и срок", async () => {
    const { port, tick } = makePort();

    await port.set("k", "первое", 60);
    tick(30_000);
    await port.set("k", "второе", 60);
    tick(30_000);

    await expect(port.get("k")).resolves.toBe("второе");
  });

  it("нет ключа → null; del → null", async () => {
    const { port } = makePort();

    await expect(port.get("нет-такого")).resolves.toBeNull();

    await port.set("k", "v", 60);
    await port.del("k");
    await expect(port.get("k")).resolves.toBeNull();
  });
});

describe("memory-port: setNx — только в пустой ключ", () => {
  it("пустой → true и записывает; занят → false, значение не тронуто", async () => {
    const { port } = makePort();

    await expect(port.setNx("tg:seen:1", "1", 3600)).resolves.toBe(true);
    await expect(port.setNx("tg:seen:1", "новее", 3600)).resolves.toBe(false);
    await expect(port.get("tg:seen:1")).resolves.toBe("1");
  });

  it("протухший ключ считается пустым → true", async () => {
    const { port, tick } = makePort();

    await port.setNx("k", "старое", 60);
    tick(60_000);

    await expect(port.setNx("k", "новое", 60)).resolves.toBe(true);
    await expect(port.get("k")).resolves.toBe("новое");
  });
});

describe("memory-port: incr — окно стартует с первого попадания", () => {
  it("счёт растёт 1, 2, 3 в пределах окна", async () => {
    const { port } = makePort();

    await expect(port.incr("rate:web:hour", 3600)).resolves.toBe(1);
    await expect(port.incr("rate:web:hour", 3600)).resolves.toBe(2);
    await expect(port.incr("rate:web:hour", 3600)).resolves.toBe(3);
  });

  it("окно не скользит: счёт живёт ровно ttl от первого попадания, дальше — с единицы", async () => {
    const { port, tick } = makePort();

    await port.incr("rate:tg:1", 60);
    tick(50_000);
    await expect(port.incr("rate:tg:1", 60)).resolves.toBe(2);
    // Если бы окно сдвинулось вторым попаданием, счётчик дожил бы до 110 с.
    tick(10_000);
    await expect(port.incr("rate:tg:1", 60)).resolves.toBe(1);
  });

  it("бакеты независимы", async () => {
    const { port } = makePort();

    await port.incr("rate:tg:1", 60);
    await port.incr("rate:tg:1", 60);

    await expect(port.incr("rate:tg:2", 60)).resolves.toBe(1);
  });
});

describe("memory-port: ping", () => {
  it("всегда ok — база в памяти", async () => {
    await expect(createMemoryPort().ping()).resolves.toEqual({ ok: true, latencyMs: 0 });
  });
});
