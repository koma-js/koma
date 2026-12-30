---
sidebar_position: 6
---

# 拡張モジュール（Tween / Particles / TileMap）

必要な機能だけを取り込めるよう、拡張モジュールはサブパス `koma/*` として提供されています。

---

## 1. アニメーション補間（`koma/tween`）

`Tween` は `Node` を継承しているため、対象ノードの子として `add` すると親の破棄と同時に自動停止します。

```ts
import { Easing, Tween } from "koma-js/tween";

const tween = player.add(new Tween());
tween
  .to(player, { x: 400, y: 200 }, 0.6, { ease: Easing.outQuad })
  .wait(0.2)
  .parallel((g) => {
    g.to(player, { angle: 360 }, 0.4).to(player, { scaleX: 1.5, scaleY: 1.5 }, 0.4);
  })
  .call(() => console.log("完了！"));
```

* `repeat(count)`（`-1` で無限ループ）や `yoyo: true`（目標到達後に元へ戻る）にも対応しています。

---

## 2. パーティクル（`koma/particles`）

`ParticleSystem` は 1 粒ずつ `Node` を作らず、内部の配列プールで高速に一括更新・描画する `Node2D` です。

```ts
import { ParticleSystem } from "koma-js/particles";

const spark = scene.add(
  new ParticleSystem({
    shape: "circle",
    lifetime: [0.2, 0.5],
    speed: [80, 180],
    spread: 360,
    startSize: 6,
    endSize: 0,
    startColor: "#f9c74f",
    endColor: "#f9414400",
  }),
).pos(400, 300);

// 単発バースト（ヒットや爆発演出）
spark.burst(24);
```

* 連続放出したい場合は `emitting: true` と `emitRate`（1秒あたりの放出数）を指定します。
* `space: "world"`（既定）では放出済み粒子がその場に残り、`"local"` では親ノードに追従します。

---

## 3. タイルマップ（`koma/tilemap`）

`TileMap` は 2 次元配列データを一括描画し、座標変換と簡易的な壁判定を提供します。

```ts
import { TileMap } from "koma-js/tilemap";

const map = scene.add(
  new TileMap({
    tileWidth: 32,
    tileHeight: 32,
    colorMap: { 1: "#45475a", 2: "#585b70" }, // 画像なしの単色プロトタイピングも可能
    solidTiles: [1],
  }),
);

map.setData([
  [1, 1, 1, 1],
  [1, 0, 2, 1],
  [1, 1, 1, 1],
]);

// ワールド座標 (40, 40) が壁タイル内かどうかを判定
if (map.isSolidAt(40, 40)) {
  // 衝突処理
}
```

* スプライトシート画像を使う場合は `source: "tiles.png"`（と必要に応じて `columns`）を指定すると、タイル ID に応じて切り出し描画を行います。

