---
sidebar_position: 2
---

# ノードツリーとライフサイクル

`koma.js` では、ゲームのすべての要素を **`Node` の親子ツリー** として組み立てます。

---

## 1. ツリーの組み立てと検索

`Scene` をルート（根）として、`node.add(child)` で子ノードを追加します。

```ts
import { Node, Scene, Sprite } from "koma-js";

const scene = new Scene("Main");
const player = scene.add(new Node("Player"));
const body = player.add(new Sprite("player.png"));

// 型指定で直接の子を取得
const sprite = player.getChild(Sprite);

// 名前と型を指定して子孫を再帰検索
const found = scene.getNode("Player");
```

* **更新順序のルール**: すべてのノードは **「親 → 子（追加順）」** の決定論的な順序で更新されます。親の移動後に子が計算されるため、1フレーム遅れが発生しません。
* **タグによる分類**: `node.addTag("enemy")` / `node.hasTag("enemy")` でグループ分けできます。

---

## 2. ハイブリッド API（関数フック ＋ クラス継承）

`Node` は **外部からの関数フック登録** と **サブクラスでのオーバーライド** の両方に対応しています。

| タイミング | 関数フック | クラス継承（`protected`） | 用途 |
| :--- | :--- | :--- | :--- |
| シーン組み込み直後（1回） | `node.onReady(fn)` | `ready()` | 初期設定、子ノード追加、Signal 購読 |
| 毎フレーム更新 | `node.onUpdate(fn)` | `update(dt)` | 入力判定、移動、ゲーム進行 |
| 固定間隔更新（既定 60Hz） | `node.onFixedUpdate(fn)` | `fixedUpdate(dt)` | FPS に依存しない物理・判定処理 |
| 描画フェーズ | `node.onRender(fn)` | `render(renderer)` | 独自の図形やカスタム描画 |
| 破棄時（1回） | `node.onDestroy(fn)` | `cleanup()` | 外部リソースの後片付け |

`Scene` にはシーン切り替え時のフックとして `onEnter(fn)` / `onExit(fn)`（クラス継承では `protected enter()` / `exit()`）もあります。

```ts
class Bullet extends Node {
  private life = 2.0;

  protected override update(dt: number) {
    this.life -= dt;
    if (this.life <= 0) {
      this.destroy();
    }
  }
}
```

---

## 3. 安全な `destroy()` と `dt` クランプ

* **遅延削除**: `update` ループ中に `node.destroy()` を呼んでも配列を即座に破壊せず、**フレーム末尾でまとめてツリーから外して `cleanup()` / `onDestroy` を実行** します。
* **`dt` の上限ガード**: ブラウザのタブ切り替え復帰などで極端に大きな経過時間が発生しても壁をすり抜けないよう、`Game` は既定で `dt` を最大 `0.1` 秒（`maxDeltaTime`）にクランプします。

---

## 4. ノード検索とタイマー

* **型・タグによる検索**:
  * `getChild(ctor)` / `getChildren(ctor?)`: 直接の子ノードから 1 件または全件を取得します。
  * `getNode(name, ctor?)`: 子孫から名前で 1 件検索します。
  * `getNodeByTag(tag, ctor?)` / `getNodesByTag(tag, ctor?)`: `"coin"` や `"enemy"` などのタグで 1 件または全件を再帰検索します。
* **タイマー（`Timer` / `after` / `every`）**:

```ts
import { Timer } from "koma-js";

// 関数フック形式：ノードが destroy() されると自動で停止
player.after(2.0, () => console.log("2秒後に1回だけ実行"));
player.every(1.5, () => spawnEnemy());

// ノード形式：pause() / resume() / timeLeft を使いたい場合
const timer = scene.add(new Timer({ duration: 1.0, repeat: true }));
timer.onTimeout.connect(() => console.log("1秒経過"));
```

