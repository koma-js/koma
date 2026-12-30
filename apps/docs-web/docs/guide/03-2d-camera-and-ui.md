---
sidebar_position: 3
---

# 2D 描画・カメラ・UI レイヤー

画面上に画像・図形・文字を表示し、カメラや画面固定 UI を構成する方法を説明します。

---

## 1. 座標系と `Node2D`

空間上に配置するノードはすべて `Node2D` を継承します。

* **軸の向き**: 右が `+X`、下が `+Y` です。
* **角度の単位**: すべて **度数法（0〜360度：`angle`）** で扱います。
* **ローカル座標とワールド座標**:
  * `node.x` / `node.y` は親から見た相対座標です。
  * 親の移動・回転・拡大率を反映したワールド座標は `node.globalX` / `node.globalY`（または `node.globalPos`）で取得できます。

```ts
const parent = scene.add(new Node2D().pos(100, 100));
parent.angle = 90;

// 親が 90度回転しているため、ワールド座標は (100, 120) になる
const child = parent.add(new Node2D().pos(20, 0));
```

---

## 2. 描画ノード（`Sprite` / `Shape2D` / `Text2D`）

* **`Sprite`**: 画像を描画します。デフォルトの基準点（Anchor）は **中心 `(0.5, 0.5)`** です（`setAnchor(0, 0)` で左上基準にも変更可能）。
* **`Shape2D`**: 外部画像なしで矩形（`Shape2D.rect(w, h, style)`）や円（`Shape2D.circle(r, style)`）を描画します。
* **`Text2D`**: テキスト（`new Text2D("SCORE: 0", { font, color })`）を描画します。

### 描画順と表示制御
* **`zIndex`**: 値が小さいほど奥、大きいほど手前に描画されます。
* **`visible`**: `false` にすると、そのノードと子孫すべての描画がスキップされます。

---

## 3. カメラ追従（`Camera2D`）と画面固定 UI（`UILayer`）

`Camera2D` をキャラクターの子ノードとして `add` するだけで、自動的にカメラが追従します。
スコア表示や HP バーなどカメラの影響を受けずに画面固定したいノードは `UILayer` の配下に配置します。

```ts
import { Camera2D, Shape2D, Text2D, UILayer } from "koma-js";

// プレイヤーにカメラを追従させる（ズーム 1.5 倍）
const player = scene.add(Shape2D.rect(36, 36, { fillColor: "#4cc9f0" })).pos(400, 300);
player.add(new Camera2D(1.5));

// UILayer 配下はカメラ位置に関係なく画面左上に固定表示される
const ui = scene.add(new UILayer());
const scoreText = ui.add(new Text2D("SCORE: 0")).pos(20, 20);
```

---

## 4. スプライトシートアニメーションとカメラ座標変換

```ts
import { AnimatedSprite, Camera2D, input } from "koma-js";

// スプライトシートからコマ送りアニメーションを再生
const hero = scene.add(
  new AnimatedSprite("assets/hero_sheet.png", {
    frameWidth: 32,
    frameHeight: 32,
    animations: {
      idle: { frames: [0, 1], fps: 6, loop: true },
      attack: { frames: [2, 3, 4], fps: 12, loop: false },
    },
    initialAnimation: "idle",
  }),
);
hero.onFinished.connect((name) => {
  if (name === "attack") hero.play("idle");
});

// カメラ座標変換 & シェイク演出
const cam = hero.add(new Camera2D(1.5));
const worldPos = cam.screenToWorld(input.mouseX, input.mouseY, 800, 600);
cam.shake(8, 0.25); // 強度 8px で 0.25 秒揺らす
```

