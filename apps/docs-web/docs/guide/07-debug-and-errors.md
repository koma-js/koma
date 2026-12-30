---
sidebar_position: 7
---

# デバッグとエラーハンドリング

開発中の原因調査をスムーズにする視覚デバッグ機能と、エラーハンドリングの仕組みを説明します。

---

## 1. 視覚デバッグモード（`debug: true`）

`new Game({ debug: true })`（または実行中に `game.debug = true`）を有効にすると、画面上に以下のデバッグ情報がオーバーレイ表示されます。

* **HUD**: 現在の FPS とアクティブなノード数
* **`Node2D` の原点**: 各ノードの基準点と向きを表す十字マーカー
* **`Collider2D` の判定枠**: 矩形・円の当たり判定領域の可視化

---

## 2. エラーハンドリング（`game.onError` と `KomaError`）

`koma.js` のランタイムエラーは `[koma EXXXX]` 形式のコード付きエラー（`KomaError`）として発生します。
ループ内の例外や `Sprite` / `TileMap` の非同期画像ロード失敗は `game.onError` シグナルで一元的に受け取れます。

```ts
import { Game, KomaError } from "koma-js";

const game = new Game({ width: 800, height: 600 });

game.onError.connect((err) => {
  if (err instanceof KomaError) {
    console.error(`[${err.code}] ${err.message}`);
  } else {
    console.error(err);
  }
});
```

* `game.onError` にリスナーを接続していない場合は、そのまま例外スロー／`console.error` 出力が行われ、エラーがサイレントに握りつぶされない設計になっています。
* すべてのエラーコードの詳細は [エラーコード一覧](/docs/errors) を参照してください。

---

## 3. ヘッドレス実行による自動テスト

`Platform` 層が抽象化されているため、Vitest 等を使ってブラウザを開かずに Node.js 上でゲームロジックをテストできます。

```ts
import { Game, Node2D, Scene, createHeadlessPlatform } from "koma-js";

const platform = createHeadlessPlatform(800, 600);
const game = new Game({ platform });
const scene = new Scene();
const player = scene.add(new Node2D()).pos(0, 0);

player.onUpdate((dt) => {
  player.x += 100 * dt;
});

game.start(scene);
game.step(0.1); // 手動で 0.1 秒進める
// player.x === 10
```

