import { afterEach, describe, expect, it, vi } from "vitest";
import { SPARKS_CONFIG, type SparkProfile, type SparksConfig } from "./config";
import { createSparkSystem } from "./system";
import { createTrajectory } from "./trajectory";

const origin = { x: 55, y: 56 };
const profile = SPARKS_CONFIG.profiles.mobile;

/** Минимальный Canvas 2D: собирает вызовы arc() с краской и alpha на момент вызова. */
function fakeCtx() {
  const arcs: Array<{ x: number; y: number; r: number; color: string; alpha: number }> = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: "",
    beginPath: () => undefined,
    arc(x: number, y: number, r: number) {
      arcs.push({ x, y, r, color: ctx.fillStyle, alpha: ctx.globalAlpha });
    },
    fill: () => undefined,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, arcs };
}

const withRandom = (value: number) => vi.spyOn(Math, "random").mockReturnValue(value);

afterEach(() => vi.restoreAllMocks());

describe("SparkSystem — чистые частицы", () => {
  it("emit: создаёт ровно count искр и запоминает тип траектории", () => {
    // Arrange
    const rng = withRandom(0.5);
    const system = createSparkSystem();

    // Act
    system.emit(origin, 7, profile, SPARKS_CONFIG);

    // Assert
    expect(system.aliveCount()).toBe(7);
    expect(system.sparks).toHaveLength(7);
    expect(system.lastKind).toBe("sinwave");
    expect(rng).toHaveBeenCalled();
  });

  it("update: удаляет искры по истечении lifetime и держит шлейф не длиннее tail.length", () => {
    // Arrange
    withRandom(0.5); // lifetimeMul = 1.0 → lifetime === profile.lifetime
    const system = createSparkSystem();
    system.emit(origin, 3, profile, SPARKS_CONFIG);

    // Act
    system.update(0.1);

    // Assert
    expect(system.aliveCount()).toBe(3);
    expect(system.sparks[0].history.length).toBe(1);

    // Act: прогреть шлейф дольше config.tail.length шагов
    for (let i = 0; i < 20; i++) system.update(0.05);

    // Assert
    expect(system.sparks[0].history.length).toBeLessThanOrEqual(SPARKS_CONFIG.tail.length);

    // Act: перешагнуть lifetime
    system.update(profile.lifetime);

    // Assert
    expect(system.aliveCount()).toBe(0);
  });

  it("clear: мгновенно сбрасывает все искры", () => {
    // Arrange
    withRandom(0.5);
    const system = createSparkSystem();
    system.emit(origin, 5, profile, SPARKS_CONFIG);

    // Act
    system.clear();

    // Assert
    expect(system.aliveCount()).toBe(0);
    expect(system.sparks).toHaveLength(0);
  });

  it("draw: не рисует искры выше cullLineY", () => {
    // Arrange
    withRandom(0.5);
    const system = createSparkSystem();
    system.emit(origin, 4, profile, SPARKS_CONFIG);
    const { ctx, arcs } = fakeCtx();

    // Act — отсечка выше всех искр (в SVG y растёт вниз)
    system.draw(ctx, 1000, profile);

    // Assert
    expect(arcs).toHaveLength(0);
  });

  it("draw: рисует шлейф и три слоя (glow → core → center) для живой искры", () => {
    // Arrange
    withRandom(0.5);
    const system = createSparkSystem();
    system.emit(origin, 1, profile, SPARKS_CONFIG);
    system.update(0.05); // одна точка истории для шлейфа
    const { ctx, arcs } = fakeCtx();

    // Act
    system.draw(ctx, 0, profile);

    // Assert: 1 точка шлейфа + 3 слоя = 4 круга
    expect(arcs).toHaveLength(4);
    expect(arcs[1].color).toBe(profile.glowColor);
    expect(arcs[2].color).toBe(profile.coreColor);
    expect(arcs[3].color).toBe(profile.centerColor);
    expect(ctx.globalAlpha).toBe(1);
  });
});

describe("createTrajectory — выбор и параметры", () => {
  it("rng=0 → spiral с минимальными speedMul/brightnessMul", () => {
    // Arrange / Act
    const result = createTrajectory({
      baseSpeed: 30,
      origin,
      params: SPARKS_CONFIG.trajectory.params,
      ranges: SPARKS_CONFIG.trajectory.ranges,
      mix: SPARKS_CONFIG.trajectory.mix,
      rng: () => 0,
    });

    // Assert
    expect(result.trajectory.kind).toBe("spiral");
    expect(result.speedMul).toBe(SPARKS_CONFIG.trajectory.ranges.speedMin);
    expect(result.brightnessMul).toBe(SPARKS_CONFIG.trajectory.ranges.brightnessMin);
  });

  it("rng=0.9 → sinwave, шаг вверх по y", () => {
    // Arrange
    const result = createTrajectory({
      baseSpeed: 30,
      origin,
      params: SPARKS_CONFIG.trajectory.params,
      ranges: SPARKS_CONFIG.trajectory.ranges,
      mix: SPARKS_CONFIG.trajectory.mix,
      rng: () => 0.9,
    });
    const startY = result.trajectory.pos.y;

    // Act
    result.trajectory.step(0.05);

    // Assert
    expect(result.trajectory.kind).toBe("sinwave");
    expect(result.trajectory.pos.y).toBeLessThan(startY);
  });

  it("профили: mobile/tablet/desktop различаются по emitCount", () => {
    // Arrange
    const config: SparksConfig = SPARKS_CONFIG;
    const profiles: SparkProfile[] = [
      config.profiles.mobile,
      config.profiles.tablet,
      config.profiles.desktop,
    ];

    // Act / Assert
    expect(profiles.map((p) => p.emitCount)).toEqual([30, 40, 65]);
  });
});
