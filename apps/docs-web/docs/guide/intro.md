---
sidebar_position: 1
---

# はじめに（クイックスタート）

`koma.js` は、**「初心者でもかんたんに動かせる手軽さ」** と **「自分でコードを書いて動かす爽快感」** の両立を目指した TypeScript / JavaScript 向け 2D ゲームフレームワークです。

> 対応バージョン：`koma-js v0.5.0`

---

## インストール

```bash
pnpm add koma-js
# または npm install koma-js
```

---

## 最小のサンプルコード

`koma.js` は、数行で書ける **関数フック形式** と、構造化しやすい **クラス継承形式** の両方に対応しています。

import Tabs from "@theme/Tabs";
import TabItem from "@theme/TabItem";

<Tabs>
<TabItem value="hooks" label="関数フック形式（おすすめ）" default>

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

</TabItem>
<TabItem value="class" label="クラス継承形式">

```ts
import { Game, Node2D, Scene, Shape2D, input } from "koma-js";

class Player extends Node2D {
  protected override ready() {
    this.add(Shape2D.rect(36, 36, { fillColor: "#80ed99" }));
  }

  protected override update(dt: number) {
    if (input.isDown("ArrowRight")) this.x += 240 * dt;
    if (input.isDown("ArrowLeft")) this.x -= 240 * dt;
    if (input.isDown("ArrowDown")) this.y += 240 * dt;
    if (input.isDown("ArrowUp")) this.y -= 240 * dt;
  }
}

const game = new Game({ width: 800, height: 600, debug: true });
const scene = new Scene("Main");
scene.add(new Player()).pos(400, 300);

game.start(scene);
```

</TabItem>
</Tabs>

---

## サブパスモジュール

追加機能は必要なものだけをサブパスから import できます。

* `koma/tween` — 値や座標のアニメーション補間（`Tween`, `Easing`）
* `koma/particles` — パーティクルエフェクト（`ParticleSystem`）
* `koma/tilemap` — タイルマップ描画（`TileMap`）
