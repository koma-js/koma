import { KomaError } from "../core/errors.js";
import { assets, reportActiveError } from "../core/facades.js";
import type { Renderer } from "../core/Platform.js";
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

  private loadingStarted = false;
  private loadedImage: unknown = undefined;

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

  /** 画像リソースを解決する（未ロードなら非同期ロードを開始） */
  private resolveImage(): unknown {
    if (typeof this.source !== "string") {
      return this.source;
    }
    if (this.loadedImage !== undefined) {
      return this.loadedImage;
    }
    if (assets.has(this.source)) {
      this.loadedImage = assets.get(this.source);
      return this.loadedImage;
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      const targetPath = this.source;
      void assets.loadImage(targetPath).then(
        (img) => {
          this.loadedImage = img;
        },
        (err) => {
          const error =
            err instanceof KomaError
              ? err
              : new KomaError(
                  "ASSET_LOAD_FAILED",
                  `スプライト画像の読み込みに失敗しました: "${targetPath}" (${err instanceof Error ? err.message : String(err)})`,
                  { cause: err },
                );
          reportActiveError(error);
        },
      );
    }
    return undefined;
  }

  protected override render(renderer: Renderer): void {
    const image = this.resolveImage();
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

