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

  constructor(zoom: number = 1) {
    super();
    this.zoom = zoom;
  }
}

