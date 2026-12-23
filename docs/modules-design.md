# `koma.js` 拡張モジュール（`src/modules/`）設計ドキュメント

> 全体アーキテクチャについては [architecture.md](./architecture.md)、フレームワーク基本設計については [framework-design.md](./framework-design.md) を参照。

---

## 1. モジュール分割・公開方針

### 1.1 サブパス `exports`（Tree-shaking 対応）
基本セット（`core` + `math` + `2d` + `backends`）は引き続き `"koma"` から import し、拡張モジュールは必要なものだけを取り込めるようサブパスで分離します。

| サブパス | エントリポイント | 主な公開 API |
| :--- | :--- | :--- |
| **`koma/tween`** | `src/modules/tween/index.ts` | `Tween`, `Easing` |
| **`koma/particles`** | `src/modules/particles/index.ts` | `ParticleSystem`, `ParticleEmitterOptions` |
| **`koma/tilemap`** | `src/modules/tilemap/index.ts` | `TileMap`, `TileSet` |

### 1.2 依存方向と設計原則
* **一方向依存の維持**: 各モジュールは `core/`・`2d/`・`math/` のみに依存し、モジュール同士（例：`tilemap` ↔ `particles`）や `backends/` には直接依存しません。
* **描画の抽象化**: 描画はすべて `Renderer` インターフェース経由で行います（`TileMap` のタイル切り出し描画のため、`SpriteDrawOptions` にソース矩形 `srcX`, `srcY`, `srcW`, `srcH` を追加します）。
* **エラー処理の統一**: 不正な引数や設定不備は [error-handling.md](./error-handling.md) に従い `KomaError`（`INVALID_ARGUMENT` 等）または `warnOnce` で通知します。

### 1.3 ビルド設定（`vite.config.ts` / `package.json`）
* `vite.config.ts` の `build.lib.entry` を複数エントリオブジェクトに変更し、`dist/index.js`, `dist/tween.js`, `dist/particles.js`, `dist/tilemap.js`（および対応する `.d.ts`）を出力します。
* `packages/koma/package.json` の `"exports"` に各サブパスを定義します。

---

## 2. `Tween` モジュール（`koma/tween`）

移動・回転・拡大縮小・透明度などのアニメーション補間を簡潔に記述するためのモジュールです。

### 2.1 設計方針
* **`Tween extends Node`**: シーンや対象ノードの子として `add` する設計とし、親ノードの `destroy()` 時に自動停止・破棄され、`Game` の `dt` クランプの恩恵もそのまま受けます。
* **順次実行＋並列実行**: `.to(...)` や `.wait(...)` をメソッドチェーンでつなぐと順番に再生され、`.parallel(...)` で同時実行も可能です。

### 2.2 機能一覧と API イメージ
* **イージング関数（`Easing`）**:
  * `linear`, `inQuad`, `outQuad`, `inOutQuad`, `inCubic`, `outCubic`, `inOutCubic`, `outBack`, `outBounce`
* **タイムライン操作**:
  * `to(target, props, duration, options?)`: 指定プロパティを目標値へ補間
  * `wait(duration)`: 指定秒数だけ待機
  * `call(fn)`: 任意のコールバックをタイムライン上で実行
  * `parallel(steps)`: 複数の補間ステップを同時に開始
* **制御・ループ・通知**:
  * `repeat(count)`（`-1` で無限ループ）、`yoyo` オプション（往復）
  * `pause()`, `resume()`, `stop()`
  * `readonly onComplete = new Signal<() => void>()`

```ts
import { Tween, Easing } from "koma/tween";

const tween = player.add(new Tween());
tween
  .to(player, { x: 400, y: 200 }, 0.6, { ease: Easing.outQuad })
  .wait(0.2)
  .to(player, { alpha: 0 }, 0.3)
  .call(() => player.destroy());
```

---

## 3. `ParticleSystem` モジュール（`koma/particles`）

[architecture.md](./architecture.md) の「大量オブジェクト対策」に従い、1 粒ずつ `Node` にせず内部配列で高速処理する専用 `Node2D` です。

### 3.1 設計方針
* **`ParticleSystem extends Node2D`**: 配列プールでパーティクル状態（座標・速度・寿命・サイズ・色・透明度）を一括更新・一括描画します。
* **座標空間の選択**: `space: "world" | "local"` を持ち、`"world"`（デフォルト）では親が移動しても放出済みパーティクルが空間に留まります。

### 3.2 機能一覧と API イメージ
* **放出制御**:
  * 連続放出: `emitting: boolean`, `emitRate: number`（1秒あたりの放出数）
  * 単発放出: `burst(count: number)`（爆発・ヒット演出用）
  * 上限管理: `maxParticles`（デフォルト `200`）
* **エミッタ設定（`ParticleEmitterOptions`）**:
  * `lifetime`: `[min, max]` または固定秒数
  * `speed`: `[min, max]`
  * `angle` / `spread`: 放出基準角（度数法）と拡散幅（度数法）
  * `gravityX` / `gravityY`: 重力加速度
  * `startSize` / `endSize`: 寿命に応じたサイズ補間
  * `startColor` / `endColor`: 寿命に応じた色・透明度補間
  * `shape`: `"circle"` | `"rect"`
* **状態・イベント**:
  * `get activeCount(): number`
  * `readonly onFinished = new Signal<() => void>()`（`emitting = false` かつ全パーティクル消滅時）

```ts
import { ParticleSystem } from "koma/particles";

const spark = scene.add(new ParticleSystem({
  shape: "circle",
  lifetime: [0.2, 0.5],
  speed: [80, 180],
  spread: 360,
  startColor: "#f9c74f",
  endColor: "#f9414400",
})).pos(player.x, player.y);

spark.burst(20);
```

---

## 4. `TileMap` モジュール（`koma/tilemap`）

2 次元配列のマップデータを高速に描画し、簡易的な壁・床判定を提供する専用 `Node2D` です。

### 4.1 設計方針
* **`TileMap extends Node2D`**: 各タイルを個別の `Sprite` ノードにせず、2 次元配列（`number[][]`）を保持して `render()` 内で一括描画します。
* **外部画像なしでも使える柔軟性**: タイルセット画像（スプライトシート）からの切り出し描画に加え、プロトタイピング用にタイル ID ごとの単色矩形カラー（`colorMap`）でも描画できるようにします。

### 4.2 機能一覧と API イメージ
* **タイルセット定義（`TileSet`）**:
  * `tileWidth` / `tileHeight`: 1 タイルのピクセルサイズ
  * `source?`: タイルシート画像パスまたは画像オブジェクト
  * `columns?`: タイルシートの横方向タイル数（未指定時は画像幅から自動算出）
  * `colorMap?`: `Record<number, Color | string>`（画像を使わない簡易描画用）
  * `solidTiles?`: `number[]`（通行不可として扱うタイル ID 一覧）
* **マップ操作・座標変換**:
  * `setData(grid: number[][])` / `getTile(col, row)` / `setTile(col, row, tileId)`（`0` または負数は空タイル）
  * `worldToTile(wx, wy): { col: number; row: number }`
  * `tileToWorld(col, row): Vec2`
* **簡易衝突判定**:
  * `isSolidTile(col, row): boolean`
  * `isSolidAt(wx, wy): boolean`（ワールド座標が壁タイル内かを判定）
* **基盤側の最小拡張（`Platform.ts` / `Canvas2DRenderer.ts`）**:
  * `SpriteDrawOptions` に `srcX?: number; srcY?: number; srcW?: number; srcH?: number;` を追加し、`Canvas2DRenderer.drawSprite` でソース領域指定の `drawImage` に対応します。

```ts
import { TileMap } from "koma/tilemap";

const map = scene.add(new TileMap({
  tileWidth: 32,
  tileHeight: 32,
  colorMap: { 1: "#45475a" },
  solidTiles: [1],
}));

map.setData([
  [1, 1, 1, 1],
  [1, 0, 0, 1],
  [1, 1, 1, 1],
]);
```

