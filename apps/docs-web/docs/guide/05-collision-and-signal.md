---
sidebar_position: 5
---

# 当たり判定と Signal イベント

ノード間の連携を疎結合に保つ `Signal` と、軽量な 2D 当たり判定 `Collider2D` の使い方を説明します。

---

## 1. 型付きイベント（`Signal`）

文字列ベースのイベント名ではなく、型安全な `Signal` を使ってイベントを定義・購読します。

```ts
import { Node2D, Signal } from "koma-js";

class Player extends Node2D {
  readonly onDamaged = new Signal<(amount: number) => void>();

  takeDamage(amount: number) {
    this.onDamaged.emit(amount);
  }
}
```

### 破棄時の自動解除（メモリリーク防止）
`connect(listener, owner)` の第 2 引数にリスナー側の `Node` を渡しておくと、そのノードが `destroy()` されたときに自動で購読が解除されます。

```ts
player.onDamaged.connect((amount) => {
  hpBar.width -= amount;
}, hpBar); // hpBar が destroy() されたら自動解除
```

---

## 2. 2D 衝突判定（`Collider2D`）

`Collider2D` は **矩形（AABB）** と **円（Circle）** をサポートする軽量な Trigger 判定ノードです。固定ステップ更新ごとに判定され、`onEnter` / `onStay` / `onExit` の各 `Signal` が発火します。

```ts
import { Collider2D, Shape2D } from "koma-js";

const player = scene.add(Shape2D.rect(32, 32)).pos(100, 300);
const hitbox = player.add(Collider2D.rect(32, 32));

const coin = scene.add(Shape2D.circle(12)).pos(200, 300);
const coinCollider = coin.add(Collider2D.circle(12));
coinCollider.addTag("coin");

hitbox.onEnter.connect((other) => {
  if (other.hasTag("coin")) {
    other.parent?.destroy();
  }
}, hitbox);
```

### `layer` / `mask` によるフィルタリング
ビットフラグを使って衝突対象を絞り込めます（例：味方弾が味方に当たらないようにする）。

```ts
const LAYER_PLAYER = 0b001;
const LAYER_ENEMY  = 0b010;
const LAYER_COIN   = 0b100;

// 敵とコインにだけ反応するプレイヤー判定
const playerCol = Collider2D.rect(32, 32, {
  layer: LAYER_PLAYER,
  mask: LAYER_ENEMY | LAYER_COIN,
});
```

