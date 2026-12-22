import { createBrowserPlatform } from "./backends/BrowserPlatform.js";
import { createHeadlessPlatform } from "./backends/Headless.js";
import { setDefaultPlatformFactory } from "./core/Game.js";

// ブラウザ環境では Canvas 2D / DOM / WebAudio、Node.js 環境では Headless をデフォルトにする
setDefaultPlatformFactory((width, height, canvas) => {
  if (typeof document !== "undefined") {
    return createBrowserPlatform({ width, height, canvas });
  }
  return createHeadlessPlatform(width, height);
});

/** koma.js バージョン */
export const KOMA_VERSION = "0.1.0";

// バックエンド実装
export * from "./backends/index.js";

// 2D モジュール
export * from "./2d/index.js";

// コアランタイム
export * from "./core/index.js";

// 数学ユーティリティ
export * from "./math/index.js";