import { KomaError } from "../core/errors.js";
import { assets, reportActiveError } from "../core/facades.js";

/**
 * 文字列パスまたは画像オブジェクトから画像リソースを解決する共通ヘルパー
 *
 * `Sprite` と `TileMap` で共通利用し、プリロード済み参照および非同期自動ロード＋エラー報告を担う。
 */
export class ImageSourceResolver {
  private loadingKey: string | null = null;
  private loadedImage: unknown = undefined;

  /**
   * ソースに対応する画像が利用可能であれば返し、未ロードのパスであれば非同期ロードを1回だけ開始する
   */
  resolve(source: string | unknown, contextLabel: string = "画像"): unknown {
    if (typeof source !== "string") {
      return source;
    }

    if (this.loadingKey === source && this.loadedImage !== undefined) {
      return this.loadedImage;
    }

    if (assets.has(source)) {
      this.loadingKey = source;
      this.loadedImage = assets.get(source);
      return this.loadedImage;
    }

    if (this.loadingKey !== source) {
      this.loadingKey = source;
      this.loadedImage = undefined;
      void assets.loadImage(source).then(
        (img) => {
          if (this.loadingKey === source) {
            this.loadedImage = img;
          }
        },
        (err) => {
          const error =
            err instanceof KomaError
              ? err
              : new KomaError(
                  "ASSET_LOAD_FAILED",
                  `${contextLabel}の読み込みに失敗しました: "${source}" (${err instanceof Error ? err.message : String(err)})`,
                  { cause: err },
                );
          reportActiveError(error);
        },
      );
    }

    return undefined;
  }
}

