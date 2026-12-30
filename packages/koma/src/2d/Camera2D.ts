import { degToRad } from "../math/utils.js";
import { Vec2 } from "../math/Vec2.js";
import { Node2D } from "./Node2D.js";
import type { Camera2DLike } from "./pipeline2d.js";

/**
 * 2D 描画の視点（位置・ズーム・回転）を制御するカメラノード
 *
 * `player.add(new Camera2D())` のように子ノードとして追加するだけで自動追従できる。
 */
export class Camera2D extends Node2D implements Camera2DLike {
  override readonly type: string = "Camera2D";
  readonly isCamera2D = true as const;

  /** ズーム倍率（1 が等倍、2 で2倍拡大） */
  zoom = 1;
  /** このカメラが有効かどうか */
  active = true;

  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeRemaining = 0;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;

  constructor(zoom: number = 1) {
    super();
    this.zoom = zoom;
  }

  override get globalX(): number {
    return super.globalX + this.shakeOffsetX;
  }

  override get globalY(): number {
    return super.globalY + this.shakeOffsetY;
  }

  /**
   * カメラを一定時間ランダムに揺らす（被弾・爆発演出向け）
   */
  shake(intensity: number, duration: number = 0.3): this {
    this.shakeIntensity = Math.max(0, intensity);
    this.shakeDuration = Math.max(0, duration);
    this.shakeRemaining = this.shakeDuration;
    if (this.shakeRemaining <= 0 || this.shakeIntensity <= 0) {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
    return this;
  }

  /**
   * スクリーン座標（Canvas 左上基準）をワールド座標へ変換する
   */
  screenToWorld(
    screenX: number,
    screenY: number,
    viewportWidth: number = 800,
    viewportHeight: number = 600,
  ): Vec2 {
    const safeZoom = this.zoom !== 0 ? this.zoom : 1;
    const dx = (screenX - viewportWidth / 2) / safeZoom;
    const dy = (screenY - viewportHeight / 2) / safeZoom;
    const rad = degToRad(this.globalAngle);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return new Vec2(
      this.globalX + (dx * cos - dy * sin),
      this.globalY + (dx * sin + dy * cos),
    );
  }

  /**
   * ワールド座標をスクリーン座標（Canvas 左上基準）へ変換する
   */
  worldToScreen(
    worldX: number,
    worldY: number,
    viewportWidth: number = 800,
    viewportHeight: number = 600,
  ): Vec2 {
    const dx = worldX - this.globalX;
    const dy = worldY - this.globalY;
    const rad = -degToRad(this.globalAngle);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = (dx * cos - dy * sin) * this.zoom;
    const ry = (dx * sin + dy * cos) * this.zoom;
    return new Vec2(viewportWidth / 2 + rx, viewportHeight / 2 + ry);
  }

  protected override update(dt: number): void {
    if (this.shakeRemaining <= 0) {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      return;
    }
    this.shakeRemaining = Math.max(0, this.shakeRemaining - dt);
    const ratio = this.shakeDuration > 0 ? this.shakeRemaining / this.shakeDuration : 0;
    const mag = this.shakeIntensity * ratio;
    const angle = Math.random() * Math.PI * 2;
    this.shakeOffsetX = Math.cos(angle) * mag;
    this.shakeOffsetY = Math.sin(angle) * mag;
  }
}

