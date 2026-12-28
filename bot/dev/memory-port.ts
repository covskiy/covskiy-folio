// Тип порта — контракт домена (store.ts); импорт только типа.
import type { StoragePort } from "../store.js";

/**
 * In-memory порт для локального dev (`npm run dev:function`) — вместо прежней
 * заглушки Upstash, которая подменяла глобальный fetch (tasks/07, §6): сборка
 * dev приходит с этим портом явно, сеть и env не нужны, ручные тесты не тратят
 * квоту настоящей базы. Это честный StoragePort с семантикой транспортов:
 * - срок живёт в записи, протухшее читается как отсутствующее;
 * - setNx пишет только в пустой (или протухший) ключ;
 * - incr стартует окно с первого попадания и не сдвигает его дальше.
 * История живёт в памяти процесса и умирает с рестартом адаптера.
 */

/** Зависимости — точки инъекции для тестов. */
export interface MemoryPortDeps {
  /** Часы для сроков; по умолчанию Date.now. */
  now?: () => number;
}

/** Запись — значение и срок, как конверт настоящего транспорта. */
interface Entry {
  value: string;
  expiresAt: number;
}

/**
 * Фабрика in-memory порта: записи — Map внутри замыкания инстанса.
 * @param {MemoryPortDeps} deps - Инъекция часов.
 * @returns {StoragePort} Порт: get/set/setNx/del/incr/ping; не отказывает.
 */
export function createMemoryPort(deps: MemoryPortDeps = {}): StoragePort {
  const now = deps.now ?? Date.now;
  const db = new Map<string, Entry>();

  // Живая запись или undefined: протухшая убирается при обращении.
  function alive(key: string): Entry | undefined {
    const entry = db.get(key);
    if (!entry) return undefined;
    if (now() >= entry.expiresAt) {
      db.delete(key);
      return undefined;
    }
    return entry;
  }

  return {
    async get(key: string): Promise<string | null> {
      return alive(key)?.value ?? null;
    },

    async set(key: string, value: string, ttlSeconds: number): Promise<void> {
      db.set(key, { value, expiresAt: now() + ttlSeconds * 1000 });
    },

    async setNx(key: string, value: string, ttlSeconds: number): Promise<boolean> {
      if (alive(key)) return false;
      db.set(key, { value, expiresAt: now() + ttlSeconds * 1000 });
      return true;
    },

    async del(key: string): Promise<void> {
      db.delete(key);
    },

    async incr(key: string, ttlSeconds: number): Promise<number | null> {
      // У живого счётчика expiresAt сохраняется: окно не скользит.
      const current = alive(key);
      const next = (Number(current?.value) || 0) + 1;
      db.set(key, {
        value: String(next),
        expiresAt: current?.expiresAt ?? now() + ttlSeconds * 1000,
      });
      return next;
    },

    async ping(): Promise<{ ok: true; latencyMs: number }> {
      return { ok: true, latencyMs: 0 };
    },
  };
}
