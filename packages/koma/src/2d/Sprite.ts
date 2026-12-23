import type { Renderer } from "../core/Platform.js";
import { ImageSourceResolver } from "./imageResolver.js";
import { Node2D } from "./Node2D.js";

export interface SpriteOptions {
  width?: number;
  height?: number;
  anchorX?: number;
  anchorY?: number;
  alpha?: number;
  flipX?: boolean;
  flipY?: boolean;
}

/**
 * 画像（スプライト）を描画する 2D ノード
 *
 * - デフォルトの基準点（Anchor）は中心 `(0.5, 0.5)`。
 * - 文字列パスを指定した場合、プリロード済みアセットを参照するか自動で非同期ロードを行う。
 */
export class Sprite extends Node2D {
  override readonly type: string = "Sprite";

  source: string | unknown;
  width?: number;
  height?: number;
  anchorX: number;
  anchorY: number;
  alpha: number;
  flipX: boolean;
  flipY: boolean;

  private readonly imageResolver = new ImageSourceResolver();

  constructor(source: string | unknown, options: SpriteOptions = {}) {
    super();
    this.source = source;
    this.width = options.width;
    this.height = options.height;
    this.anchorX = options.anchorX ?? 0.5;
    this.anchorY = options.anchorY ?? 0.5;
    this.alpha = options.alpha ?? 1;
    this.flipX = options.flipX ?? false;
    this.flipY = options.flipY ?? false;
  }

  /** 基準点（Anchor）を設定する（0〜1、デフォルトは中心 0.5） */
  setAnchor(ax: number, ay: number = ax): this {
    this.anchorX = ax;
    this.anchorY = ay;
    return this;
  }

  protected override render(renderer: Renderer): void {
    const image = this.imageResolver.resolve(this.source, "スプライト画像");
    if (image === undefined) return;

    renderer.drawSprite(image, this.getWorldTransform(), {
      width: this.width,
      height: this.height,
      anchorX: this.anchorX,
      anchorY: this.anchorY,
      alpha: this.alpha,
      flipX: this.flipX,
      flipY: this.flipY,
    });
  }
}

