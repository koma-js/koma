import { Node2D } from "../../2d/Node2D.js";
import { KomaError } from "../../core/errors.js";
import type { Renderer, RenderTransform } from "../../core/Platform.js";
import { Signal } from "../../core/Signal.js";
import { Color } from "../../math/Color.js";
import { clamp, degToRad, lerp, randomRange } from "../../math/utils.js";

export type ParticleShape = "circle" | "rect";
export type ParticleSpace = "world" | "local";
export type NumberRange = number | readonly [number, number];

export interface ParticleEmitterOptions {
  /** 同時に存在できる最大パーティクル数（デフォルト 200） */
  maxParticles?: number;
  /** 連続放出を有効にするか（デフォルト false。`burst()` のみの場合は false で可） */
  emitting?: boolean;
  /** 1秒あたりの連続放出数（デフォルト 10） */
  emitRate?: number;
  /** パーティクルの寿命（秒、または `[min, max]`） */
  lifetime?: NumberRange;
  /** 初速（px/秒、または `[min, max]`） */
  speed?: NumberRange;
  /** 放出基準角（度数法、0度は右方向 +X。デフォルト 0） */
  angle?: number;
  /** 放出角度の拡散幅（度数法、360 で全方向。デフォルト 360） */
  spread?: number;
  /** X 方向の重力加速度（px/秒²） */
  gravityX?: number;
  /** Y 方向の重力加速度（px/秒²） */
  gravityY?: number;
  /** 生成時のサイズ（円の半径または矩形の一辺） */
  startSize?: number;
  /** 消滅時のサイズ */
  endSize?: number;
  /** 生成時の色 */
  startColor?: Color | string;
  /** 消滅時の色（省略時は `startColor` の透明度 0） */
  endColor?: Color | string;
  /** 描画形状（デフォルト `"circle"`） */
  shape?: ParticleShape;
  /** 座標空間（`"world"` なら親が動いても放出済み粒子はその場に留まる） */
  space?: ParticleSpace;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  lifetime: number;
  startSize: number;
  endSize: number;
  startColor: Color;
  endColor: Color;
}

function resolveRange(range: NumberRange): number {
  if (typeof range === "number") return range;
  return randomRange(range[0], range[1]);
}

/**
 * 大量のパーティクルを内部配列プールで一括更新・描画する 2D ノード
 *
 * - 1 粒ずつ `Node` を生成せず固定長の配列プールを再利用するため軽量に動作する。
 */
export class ParticleSystem extends Node2D {
  override readonly type: string = "ParticleSystem";

  emitting: boolean;
  emitRate: number;
  lifetime: NumberRange;
  speed: NumberRange;
  angleOffset: number;
  spread: number;
  gravityX: number;
  gravityY: number;
  startSize: number;
  endSize: number;
  startColor: Color | string;
  endColor?: Color | string;
  shape: ParticleShape;
  space: ParticleSpace;

  /** 連続放出が停止中かつすべてのパーティクルが消滅した瞬間に発火する */
  readonly onFinished = new Signal<() => void>();

  private readonly pool: Particle[];
  private _activeCount = 0;
  private emitAccumulator = 0;
  private hadActiveParticles = false;

  constructor(options: ParticleEmitterOptions = {}) {
    super("ParticleSystem");

    const maxParticles = options.maxParticles ?? 200;
    if (!Number.isInteger(maxParticles) || maxParticles <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `ParticleSystem の maxParticles は 1 以上の整数である必要があります: ${maxParticles}`,
      );
    }

    this.emitting = options.emitting ?? false;
    this.emitRate = options.emitRate ?? 10;
    this.lifetime = options.lifetime ?? [0.4, 0.8];
    this.speed = options.speed ?? [50, 120];
    this.angleOffset = options.angle ?? 0;
    this.spread = options.spread ?? 360;
    this.gravityX = options.gravityX ?? 0;
    this.gravityY = options.gravityY ?? 0;
    this.startSize = options.startSize ?? 6;
    this.endSize = options.endSize ?? 0;
    this.startColor = options.startColor ?? Color.WHITE;
    this.endColor = options.endColor;
    this.shape = options.shape ?? "circle";
    this.space = options.space ?? "world";

    this.pool = Array.from({ length: maxParticles }, (): Particle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      age: 0,
      lifetime: 1,
      startSize: 1,
      endSize: 0,
      startColor: Color.WHITE,
      endColor: Color.TRANSPARENT,
    }));
  }

  /** 現在アクティブなパーティクル数 */
  get activeCount(): number {
    return this._activeCount;
  }

  /** プールの上限数 */
  get maxParticles(): number {
    return this.pool.length;
  }

  /**
   * 指定した個数のパーティクルを即座に放出する（爆発・ヒット演出用）
   */
  burst(count: number): void {
    if (count < 0 || !Number.isFinite(count)) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `ParticleSystem.burst の count は 0 以上である必要があります: ${count}`,
      );
    }
    const targetCount = Math.floor(count);
    for (let i = 0; i < targetCount; i++) {
      if (!this.spawnOne()) break;
    }
  }

  /** すべてのアクティブなパーティクルを消去する */
  clear(): void {
    for (const p of this.pool) {
      p.active = false;
    }
    this._activeCount = 0;
    this.emitAccumulator = 0;
    this.hadActiveParticles = false;
  }

  private spawnOne(): boolean {
    for (const p of this.pool) {
      if (p.active) continue;

      const life = Math.max(0.001, resolveRange(this.lifetime));
      const spd = resolveRange(this.speed);
      const halfSpread = this.spread / 2;
      const baseAngle = this.space === "world" ? this.globalAngle + this.angleOffset : this.angleOffset;
      const emitAngleDeg = baseAngle + randomRange(-halfSpread, halfSpread);
      const rad = degToRad(emitAngleDeg);

      const startCol = Color.from(this.startColor);
      const endCol =
        this.endColor !== undefined ? Color.from(this.endColor) : startCol.withAlpha(0);

      const origin = this.space === "world" ? this.globalPos : { x: 0, y: 0 };

      p.active = true;
      p.x = origin.x;
      p.y = origin.y;
      p.vx = Math.cos(rad) * spd;
      p.vy = Math.sin(rad) * spd;
      p.age = 0;
      p.lifetime = life;
      p.startSize = this.startSize;
      p.endSize = this.endSize;
      p.startColor = startCol;
      p.endColor = endCol;

      this._activeCount++;
      this.hadActiveParticles = true;
      return true;
    }
    return false;
  }

  protected override update(dt: number): void {
    if (this.emitting && this.emitRate > 0) {
      this.emitAccumulator += dt * this.emitRate;
      while (this.emitAccumulator >= 1) {
        this.emitAccumulator -= 1;
        this.spawnOne();
      }
    }

    let alive = 0;
    for (const p of this.pool) {
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.lifetime) {
        p.active = false;
        continue;
      }

      p.vx += this.gravityX * dt;
      p.vy += this.gravityY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      alive++;
    }

    this._activeCount = alive;
    if (!this.emitting && this.hadActiveParticles && alive === 0) {
      this.hadActiveParticles = false;
      this.onFinished.emit();
    }
  }

  protected override render(renderer: Renderer): void {
    if (this._activeCount === 0) return;

    const origin = this.space === "local" ? this.globalPos : { x: 0, y: 0 };

    for (const p of this.pool) {
      if (!p.active) continue;

      const t = clamp(p.age / p.lifetime, 0, 1);
      const size = lerp(p.startSize, p.endSize, t);
      if (size <= 0) continue;

      const color = p.startColor.lerp(p.endColor, t);
      if (color.a <= 0) continue;

      const transform: RenderTransform = {
        x: origin.x + p.x,
        y: origin.y + p.y,
        angle: 0,
        scaleX: 1,
        scaleY: 1,
      };

      if (this.shape === "circle") {
        renderer.drawCircle(size, transform, { fillColor: color });
      } else {
        renderer.drawRect(-size / 2, -size / 2, size, size, transform, { fillColor: color });
      }
    }
  }
}

