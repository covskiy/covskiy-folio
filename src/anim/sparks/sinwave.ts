/** Траектория «синусоида»: несущая движется по направлению запуска,
    точка колеблется перпендикулярно по синусу. */

/** Параметры синусоиды: несущая движется прямо, точка колеблется перпендикулярно. */
export type SinWaveConfig = {
  /** Амплитуда колебания перпендикулярно направлению (SVG-юниты). */
  amplitude: number;
  /** Частота колебания (рад/сек). */
  frequency: number;
  /** Единичный вектор движения несущей (нормализуется в конструкторе). */
  direction: { dx: number; dy: number };
  /** Скорость несущей (SVG-юниты/сек). */
  speed: number;
  /** Начальная фаза синуса (рад). */
  phase: number;
};

type Vec2 = { x: number; y: number };

export class SinWaveTrajectory {
  readonly kind = "sinwave" as const;

  private readonly config: SinWaveConfig;
  private readonly ndx: number;
  private readonly ndy: number;
  private readonly perpX: number;
  private readonly perpY: number;
  private carrierX: number;
  private carrierY: number;
  private t: number;
  private posX: number;
  private posY: number;

  constructor(origin: Vec2, config: SinWaveConfig) {
    this.config = config;
    const len = Math.sqrt(config.direction.dx ** 2 + config.direction.dy ** 2);
    if (len === 0) {
      this.ndx = 0;
      this.ndy = -1;
    } else {
      this.ndx = config.direction.dx / len;
      this.ndy = config.direction.dy / len;
    }
    this.perpX = -this.ndy;
    this.perpY = this.ndx;
    this.carrierX = origin.x;
    this.carrierY = origin.y;
    this.t = 0;

    const offset = config.amplitude * Math.sin(config.frequency * this.t + config.phase);
    this.posX = this.carrierX + this.perpX * offset;
    this.posY = this.carrierY + this.perpY * offset;
  }

  step(dt: number): void {
    const { speed, frequency, phase, amplitude } = this.config;
    this.carrierX += this.ndx * speed * dt;
    this.carrierY += this.ndy * speed * dt;
    const offset = amplitude * Math.sin(frequency * this.t + phase);
    this.posX = this.carrierX + this.perpX * offset;
    this.posY = this.carrierY + this.perpY * offset;
    this.t += dt;
  }

  get pos(): Vec2 {
    return { x: this.posX, y: this.posY };
  }
}
