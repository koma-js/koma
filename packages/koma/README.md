# koma-js

**「初心者でもかんたんに動かせる手軽さ」** と **「自分でコードを書いて動かす爽快感」** の両立を目指した、TypeScript / JavaScript 向け 2D ゲームフレームワークです。

- **公式サイト / ガイド / プレイグラウンド**: https://koma-js.github.io/koma/
- **GitHub リポジトリ**: https://github.com/koma-js/koma

---

## 主な特徴

- **ハイブリッド API**：数行で試せる **関数フック形式**（`onUpdate` / `onReady`）と、大規模化しやすい **クラス継承形式**（`class Player extends Node2D`）の両方に対応
- **決定論的なノードツリー**：`Scene` / `Node` ツリーは「親 → 子（追加順）」で更新され、`destroy()` はフレーム末尾に安全に遅延実行
- **型付きイベント `Signal`**：文字列イベントではなく型安全な `Signal` を提供し、リスナー側 `Node` の破棄時に自動購読解除
- **2D 標準ノード一式**：`Node2D`, `Sprite`, `AnimatedSprite`, `Shape2D`, `Text2D`, `Camera2D`（`screenToWorld` / `shake` 対応）, `UILayer`, `Collider2D`
- **タイマー & 拡張モジュール**：`Timer` / `node.after()` / `node.every()` に加え、ツリーシェイクしやすい `koma-js/tween`・`koma-js/particles`・`koma-js/tilemap` を用意
- **ヘッドレス実行・テスト対応**：`createHeadlessPlatform()` + `game.step(dt)` により、ブラウザなし（Vitest / Node.js）でゲームロジックをテスト可能

---

## インストール

```bash
npm install koma-js
# または
pnpm add koma-js
```

---

## クイックスタート

### 関数フック形式

```ts
import { Game, Scene, Shape2D, input } from "koma-js";

const game = new Game({ width: 800, height: 600, debug: true });
const scene = new Scene("Main");

const player = scene.add(Shape2D.rect(36, 36, { fillColor: "#4cc9f0" })).pos(400, 300);

player.onUpdate((dt) => {
  if (input.isDown("ArrowRight")) player.x += 240 * dt;
  if (input.isDown("ArrowLeft")) player.x -= 240 * dt;
  if (input.isDown("ArrowDown")) player.y += 240 * dt;
  if (input.isDown("ArrowUp")) player.y -= 240 * dt;
});

game.start(scene);
```

### クラス継承形式

```ts
import { Game, Node2D, Scene, Shape2D, input } from "koma-js";

class Player extends Node2D {
  speed = 240;

  protected override ready(): void {
    this.add(Shape2D.rect(36, 36, { fillColor: "#4cc9f0" }));
  }

  protected override update(dt: number): void {
    if (input.isDown("ArrowRight")) this.x += this.speed * dt;
    if (input.isDown("ArrowLeft")) this.x -= this.speed * dt;
  }
}

const game = new Game({ width: 800, height: 600 });
const scene = new Scene("Main");
scene.add(new Player()).pos(400, 300);
game.start(scene);
```

---

## サブパスエクスポート

| インポートパス | 主な内容 |
| :--- | :--- |
| `koma-js` | コア（`Game`, `Scene`, `Node`, `Timer`, `Signal`, `SceneLoader`, `KomaError`）・2D（`Node2D`, `Sprite`, `AnimatedSprite`, `Shape2D`, `Text2D`, `Camera2D`, `UILayer`, `Collider2D`）・数学（`Vec2`, `Rect`, `Color`）・バックエンド |
| `koma-js/tween` | `Tween`, `Easing` |
| `koma-js/particles` | `ParticleSystem` |
| `koma-js/tilemap` | `TileMap` |

---

## ビジュアルエディタ：`koma Studio`

GUI 上でシーン配置・内蔵 Monaco エディタでのスクリプト記述・プレハブ管理・Web／デスクトップアプリ書き出しまで行える専用エディタ **`koma Studio`** も配布しています。

- [ダウンロード・ガイド](https://koma-js.github.io/koma/download)

---

## ライセンス

MIT
