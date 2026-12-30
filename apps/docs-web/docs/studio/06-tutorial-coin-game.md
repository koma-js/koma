---
sidebar_position: 6
---

# チュートリアル：コイン収集ミニゲームを作ろう

`koma Studio` を使って、**「プレイヤーを矢印キーで操作し、画面内のコインを集めてスコアを伸ばすミニゲーム」** を最初から最後まで作るハンズオンです。

---

## Step 1：新規プロジェクトを作成する

1. `koma Studio` を起動し、スタート画面で **「新規プロジェクト作成」** をクリックします。
2. 保存先フォルダを選び、プロジェクト名を `coin-dash` にして作成します。

---

## Step 2：プレイヤーと移動スクリプトを作る

1. 左ペイン（シーン階層）で `Shape2D` を選び **「＋追加」** をクリックします。
2. インスペクタで名前を `Player` に変更し、`X: 400`, `Y: 300`, 塗り色を `#4cc9f0` に設定します。
3. `Player` を選択した状態で、`Collider2D` を **「＋追加」** します（`Player` の子ノードになります）。
4. 下部ペインでクラス名に `Player` と入力し、**「+ スクリプト作成」** をクリックします。
5. 開いた `scripts/Player.ts` を次のように編集して `Ctrl+S` で保存します。

```ts
import { Collider2D, Node2D, Text2D, input } from "koma-js";

export default class Player extends Node2D {
  speed = 240;
  private score = 0;

  protected override ready(): void {
    const collider = this.getChild(Collider2D);
    if (!collider) return;

    collider.onEnter.connect((other) => {
      const target = other.parent;
      if (!target || !target.hasTag("coin")) return;

      target.destroy();
      this.score += 10;

      const label = this.scene?.getNode("ScoreLabel", Text2D);
      if (label) {
        label.text = `SCORE: ${this.score}`;
      }
    }, this);
  }

  protected override update(dt: number): void {
    if (input.isDown("ArrowRight")) this.x += this.speed * dt;
    if (input.isDown("ArrowLeft")) this.x -= this.speed * dt;
    if (input.isDown("ArrowDown")) this.y += this.speed * dt;
    if (input.isDown("ArrowUp")) this.y -= this.speed * dt;
  }
}
```

6. シーン階層で `Player` を選択し、右ペインの **「スクリプト」** から `scripts/Player.ts` を選びます。
   - インスペクタの「スクリプトプロパティ」に `speed` が表示されるので、好みの速さに調整できます。

---

## Step 3：コインを作ってプレハブで増やす

1. シーン階層のルート `MainScene` を選択し、`Shape2D` を **「＋追加」** します。
2. インスペクタで名前を `Coin`、タグを `coin`、形状を **円 (circle)**（半径 `14`）、塗り色を `#f9e2af` に設定します。
3. `Coin` を選択した状態で `Collider2D` を **「＋追加」** し、形状を **円 (circle)** に合わせます。
4. `Coin` を選択した状態でシーン階層上部の **「プレハブ化」** をクリックします（`prefabs/Coin.prefab.json` が保存されます）。
5. 下部ペインの `Prefabs` に表示された `prefabs/Coin.prefab.json` を数回クリックしてコインを増やし、2D 編集ビューポート上でドラッグして好きな位置へ散らします。

---

## Step 4：スコア表示 UI を追加する

1. ルート `MainScene` を選択し、`UILayer` を **「＋追加」** します。
2. `UILayer` を選択した状態で `Text2D` を **「＋追加」** し、名前を `ScoreLabel`、`X: 16`, `Y: 16`、文字列を `SCORE: 0` に設定します。

---

## Step 5：保存してプレイ＆書き出し！

1. ツールバーの **「保存 (Ctrl+S)」** でシーンを保存します。
2. **「▶ 再生」** をクリックし、矢印キーで `Player` を動かしてコインが取れ、スコア表示が更新されることを確認します。
3. 遊べるようになったら、ツールバーの **「Web 書き出し」** または **「アプリ書き出し」** から配布用ファイル一式を出力してみましょう！
