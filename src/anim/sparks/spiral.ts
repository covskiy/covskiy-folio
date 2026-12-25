/** Траектория «спираль»: точка на окружности, центр которой движется
    по направлению запуска. Шаг и скорость — в секундах и SVG-юнитах. */

/** Параметры спирали: точка на окружности, центр которой движется прямолинейно. */
export type SpiralConfig = {
  /** Радиус окружности (SVG-юниты). */
  radius: number;
  /** Единичный вектор движения центра (нормализуется в конструкторе). */
  direction: { dx: number; dy: number };
  /** Скорость смещения центра (SVG-юниты/сек). */
  speed: number;
  /** Угловая скорость вращения точки на окружности (рад/сек). */
  angularSpeed: number;
  /** `true` — по часовой стрелке, `false` — против. */
  clockwise: boolean;
};

type Vec2 = { x: number; y: number };

export class SpiralTrajectory {
  readonly kind = "spiral" as const;

  private readonly config: SpiralConfig;
  private readonly ndx: number;
  private readonly ndy: number;
  private centerX: number;
  private centerY: number;
  private t: number;
  private posX: number;
  private posY: number;

  constructor(origin: Vec2, config: SpiralConfig) {
    this.config = config;
    const len = Math.sqrt(config.direction.dx ** 2 + config.direction.dy ** 2);
    if (len === 0) {
      this.ndx = 0;
      this.ndy = -1;
    } else {
      this.ndx = config.direction.dx / len;
      this.ndy = config.direction.dy / len;
    }
    this.centerX = origin.x;
    this.centerY = origin.y;
    this.t = 0;
    this.posX = this.centerX + config.radius;
    this.posY = this.centerY;
  }

  step(dt: number): void {
    const { speed, angularSpeed, radius, clockwise } = this.config;
    this.centerX += this.ndx * speed * dt;
    this.centerY += this.ndy * speed * dt;
    const dir = clockwise ? -1 : 1;
    const angle = this.t * dir;
    this.posX = this.centerX + radius * Math.cos(angle);
    this.posY = this.centerY + radius * Math.sin(angle);
    this.t += angularSpeed * dt;
  }

  get pos(): Vec2 {
    return { x: this.posX, y: this.posY };
  }
}
