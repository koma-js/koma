import { Node } from "../core/Node.js";
import type { Scene } from "../core/Scene.js";
import { ensureScene2DPipeline, type UILayerLike } from "./pipeline2d.js";

/**
 * カメラ変換の影響を受けず、画面最前面に固定表示される UI 用レイヤーノード
 */
export class UILayer extends Node implements UILayerLike {
  override readonly type: string = "UILayer";
  readonly isUILayer = true as const;

  /** 表示フラグ（false の場合は配下の UI ノードも描画されない） */
  visible = true;

  /** @internal */
  override _attachToScene(scene: Scene): void {
    ensureScene2DPipeline(scene);
    super._attachToScene(scene);
  }
}

