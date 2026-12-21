import { Node } from "../core/Node.js";
import type { RenderTransform } from "../core/Platform.js";
import type { Scene } from "../core/Scene.js";
import { degToRad } from "../math/utils.js";
import { Vec2 } from "../math/Vec2.js";
import { ensureScene2DPipeline } from "./pipeline2d.js";

/**
 * 2D 空間上の位置・回転・スケール・描画順を持つノード
 *
 * - `x` / `y` は親から見たローカル座標（右方向 +X、下方向 +Y）。
 * - `angle` は度数法（0〜360度）。
 * - `globalX` / `globalY` 等で親の変換を反映したワールド座標を取得できる。
 */
export class Node2D extends Node {
  override readonly type: string = "Node2D";

  /** 親から見たローカル X 座標 */
  x = 0;
  /** 親から見たローカル Y 座標 */
  y = 0;
  /** 回転角（度数法） */
  angle = 0;
  /** X 方向の拡大率 */
  scaleX = 1;
  /** Y 方向の拡大率 */
  scaleY = 1;
  /** 描画順（小さいほど奥、大きいほど手前） */
  zIndex = 0;
  /** 表示フラグ（false の場合は自身と子孫の描画をスキップする） */
  visible = true;

  /** ローカル座標をまとめて設定する（メソッドチェーン対応） */
  pos(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  /** 拡大率をまとめて設定する（sy 省略時は縦横同率） */
  setScale(sx: number, sy: number = sx): this {
    this.scaleX = sx;
    this.scaleY = sy;
    return this;
  }

  /** 直近の Node2D 祖先を返す（間に通常の Node が挟まっていてもスキップして辿る） */
  private getParent2D(): Node2D | null {
    let curr = this.parent;
    while (curr) {
      if (curr instanceof Node2D) {
        return curr;
      }
      curr = curr.parent;
    }
    return null;
  }

  /** ワールド座標（Vec2）を計算して返す */
  get globalPos(): Vec2 {
    const parent2D = this.getParent2D();
    if (!parent2D) {
      return new Vec2(this.x, this.y);
    }

    const parentTransform = parent2D.getWorldTransform();
    const scaledX = this.x * parentTransform.scaleX;
    const scaledY = this.y * parentTransform.scaleY;
    const rad = degToRad(parentTransform.angle);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    return new Vec2(
      parentTransform.x + (scaledX * cos - scaledY * sin),
      parentTransform.y + (scaledX * sin + scaledY * cos),
    );
  }

  /** ワールド X 座標 */
  get globalX(): number {
    return this.globalPos.x;
  }

  /** ワールド Y 座標 */
  get globalY(): number {
    return this.globalPos.y;
  }

  /** ワールド回転角（度数法） */
  get globalAngle(): number {
    const parent2D = this.getParent2D();
    return parent2D ? parent2D.globalAngle + this.angle : this.angle;
  }

  /** ワールド X 拡大率 */
  get globalScaleX(): number {
    const parent2D = this.getParent2D();
    return parent2D ? parent2D.globalScaleX * this.scaleX : this.scaleX;
  }

  /** ワールド Y 拡大率 */
  get globalScaleY(): number {
    const parent2D = this.getParent2D();
    return parent2D ? parent2D.globalScaleY * this.scaleY : this.scaleY;
  }

  /** 描画バックエンドに渡すワールド変換情報一式を返す */
  getWorldTransform(): RenderTransform {
    const pos = this.globalPos;
    const parent2D = this.getParent2D();
    if (!parent2D) {
      return {
        x: pos.x,
        y: pos.y,
        angle: this.angle,
        scaleX: this.scaleX,
        scaleY: this.scaleY,
      };
    }
    const parentTransform = parent2D.getWorldTransform();
    return {
      x: pos.x,
      y: pos.y,
      angle: parentTransform.angle + this.angle,
      scaleX: parentTransform.scaleX * this.scaleX,
      scaleY: parentTransform.scaleY * this.scaleY,
    };
  }

  /** @internal */
  override _attachToScene(scene: Scene): void {
    // 2D ノードがシーンに組み込まれた時点で 2D 描画・衝突パイプラインを有効化する
    ensureScene2DPipeline(scene);
    super._attachToScene(scene);
  }
}

