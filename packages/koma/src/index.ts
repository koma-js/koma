import { register2DCodecs } from "./2d/serialization2d.js";
import { createBrowserPlatform } from "./backends/BrowserPlatform.js";
import { createHeadlessPlatform } from "./backends/Headless.js";
import { setDefaultPlatformFactory } from "./core/Game.js";
import type { Scene } from "./core/Scene.js";
import {
  type DeserializeOptions,
  NodeRegistry,
  registerCoreCodecs,
  type SceneData,
  SceneLoader,
} from "./core/serialization.js";

// ブラウザ環境では Canvas 2D / DOM / WebAudio、Node.js 環境では Headless をデフォルトにする
setDefaultPlatformFactory((width, height, canvas) => {
  if (typeof document !== "undefined") {
    return createBrowserPlatform({ width, height, canvas });
  }
  return createHeadlessPlatform(width, height);
});

/** koma.js バージョン */
export const KOMA_VERSION = "0.3.0";

/** コアおよび 2D 標準ノードが登録済みの `NodeRegistry` を生成する */
export function createDefaultNodeRegistry(): NodeRegistry {
  return register2DCodecs(registerCoreCodecs(new NodeRegistry()));
}

/** `Scene` ツリーを JSON 互換の `SceneData` へシリアライズする */
export function serializeScene(
  scene: Scene,
  registry: NodeRegistry = createDefaultNodeRegistry(),
): SceneData {
  return SceneLoader.serializeScene(scene, registry);
}

/** `SceneData` から `Scene` ツリーを復元する */
export function deserializeScene(data: SceneData, options: DeserializeOptions = {}): Scene {
  return SceneLoader.deserializeScene(data, {
    ...options,
    registry: options.registry ?? createDefaultNodeRegistry(),
  });
}

/** `Scene` を JSON 文字列へ変換する */
export function stringifyScene(
  scene: Scene,
  registry: NodeRegistry = createDefaultNodeRegistry(),
  space: number = 2,
): string {
  return SceneLoader.stringifyScene(scene, registry, space);
}

/** JSON 文字列から `Scene` ツリーを復元する */
export function parseScene(json: string, options: DeserializeOptions = {}): Scene {
  return SceneLoader.parseScene(json, {
    ...options,
    registry: options.registry ?? createDefaultNodeRegistry(),
  });
}

// バックエンド実装
export * from "./backends/index.js";

// 2D モジュール
export * from "./2d/index.js";

// コアランタイム
export * from "./core/index.js";

// 数学ユーティリティ
export * from "./math/index.js";