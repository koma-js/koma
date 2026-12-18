# `koma.js` フレームワーク（コードベース側）設計ドキュメント

> 全体アーキテクチャについては [architecture.md](./architecture.md) を参照。

---

## 1. APIの書き味とエントリーポイント（ハイブリッド型）

初心者でも数行で動かせる **関数フック形式** と、中〜大規模で構造化しやすい **クラス継承形式** の両方をサポートする。裏側の実体は同じクラス群であり、状況に応じて混在・移行できる。

### 関数フック形式（手軽な記述）
```ts
import { Game, Scene, Sprite, input } from "koma";

const game = new Game({ width: 800, height: 600 });
const scene = new Scene();

const player = scene.add(new Sprite("player.png"));
player.pos(100, 300);

player.onUpdate((dt) => {
  if (input.isDown("ArrowRight")) {
    player.x += 200 * dt;
  }
});

game.start(scene);
```

### クラス継承形式（構造化・整理）
```ts
class Player extends Sprite {
  onUpdate(dt: number) {
    if (input.isDown("ArrowRight")) {
      this.x += 200 * dt;
    }
  }
}

class MainScene extends Scene {
  onEnter() {
    const player = this.add(new Player("player.png"));
    player.pos(100, 300);
  }
}

new Game({ width: 800, height: 600 }).start(new MainScene());
```
※ サブクラスで `onUpdate(dt)` をオーバーライドしつつ、外部から `.onUpdate(fn)` を登録した場合も両方順番に実行される。

---

## 2. ライフサイクル設計

### `Node` のライフサイクル
| メソッド / フック | タイミング | 主な用途 |
| :--- | :--- | :--- |
| **`onReady()`** | アクティブなシーンのツリーに組み込まれた直後（**1回のみ**） | 初期設定、シグナルの購読 |
| **`onUpdate(dt)`** | 毎フレーム（`dt` は経過秒数） | 入力判定、移動、アニメーション、ゲーム進行 |
| **`onFixedUpdate(dt)`** | 固定間隔ごと（例：60Hz。任意） | FPSに左右されない物理挙動・当たり判定 |
| **`onRender(renderer)`** | 描画フェーズ（任意・カスタム描画用） | 独自の図形・描画コマンド発行 |
| **`onDestroy()`** | `destroy()` でツリーから外れるとき（**1回のみ**） | 後片付け、外部リスナーやタイマーの解除 |

### `Scene` のライフサイクル
* **`onEnter()`**: そのシーンに切り替わったとき（開始時）
* **`onExit()`**: 別のシーンへ切り替わるとき（終了時）

### 実行ルール（安全性と予測可能性）
1. **実行順は「親 → 子（追加順）」で固定**: 親の更新後に子が動くため、親子間の座標の1フレーム遅れを防ぐ。
2. **遅延削除（安全な `destroy()`）**: `onUpdate` ループ中に `destroy()` が呼ばれても配列を即座に破壊せず、フレーム末尾でまとめてツリーから外す。
3. **`dt` の上限ガード**: タブ切り替え復帰時などの極端な `dt` による壁すり抜けを防ぐため、`dt` の最大値（例：0.1秒）をクランプする。

---

## 3. ノード階層と座標系

### 基本クラス階層（浅い継承 ＋ ツリー合成）
```text
Node（座標を持たない基本単位：親子管理・ライフサイクル・シグナル・名前/タグ）
 ├── Scene（ツリーのルート・シーン管理）
 ├── Timer 等（位置が不要な機能ノード）
 └── Node2D（2D座標・回転・拡大率・描画順を持つ）
      ├── Sprite（画像描画）
      ├── Text2D / Shape2D（文字・図形描画）
      ├── Collider2D（当たり判定）
      └── Camera2D（カメラ・ズーム）
```
* 将来 3D を追加する際は `Node` の配下に `Node3D` を追加する。

### 座標系・単位のルール
* **ローカル座標とワールド座標**:
  * `node.x` / `node.y` は親から見た相対座標（ローカル座標）。
  * ワールド座標は `node.globalX` / `node.globalY`（または `globalPos`）で取得する。
* **軸の向き**: 右方向が `+X`、下方向が `+Y`。
* **角度の単位**: 直感性を優先し、API上は **度数法（0〜360度：`angle`）** を基本とする。
* **スプライトの基準点（Anchor）**: デフォルトを **中心 `(0.5, 0.5)`** とし、回転や当たり判定とのズレを防ぐ（必要に応じ `(0, 0)` 等へ変更可能）。
* **カメラとUI**: `player.add(new Camera2D())` で自動追従でき、カメラの影響を受けない画面固定UI用のレイヤー（`UILayer` 等）を提供する。

### ノードの取得ルール
1. **変数・プロパティでの保持（基本）**: `const hitbox = player.add(new Collider2D(...))` のように追加時に参照を保持し、型安全に直接アクセスする。
2. **型指定での子ノード取得**: `this.getChild(Collider2D)` のように直接の子から型で取得する。
3. **名前取得**: 将来のGUI連携等に備えつつ、実行時型チェック（例：`getNode("Hitbox", Collider2D)`）や将来の型定義自動生成で安全性を担保する。

---

## 4. `input` / `audio` / `assets` の抽象化

開発者は統一されたファサード（`import { input, audio, assets } from "koma"`）を通じてアクセスする。実体は `Game` インスタンスごとに保持し、裏側の `Platform / Backend` 層を差し替えることで、ブラウザ・デスクトップGUI・ヘッドレス自動テストで同じコードがそのまま動く。

### 入力（`input`）
* `input.isDown(key)`: 押されている間ずっと `true`
* `input.isPressed(key)`: 押した最初の1フレームだけ `true`
* `input.isReleased(key)`: 離した瞬間だけ `true`
* マウス／ポインター（`mousePos`, `isMousePressed` 等）および将来のアクションマッピングに対応。

### アセット（`assets`）
* **自動ロード**: `new Sprite("player.png")` のようにパス指定するだけで裏で非同期ロードし、準備でき次第描画する。
* **プリロード**: `await assets.load({ ... })` でゲーム開始前に一括ロードし、プレイ中は `assets.get(key)` で同期的に取得する。

### 音声（`audio`）
* **SEとBGMの分離**: `audio.play(...)`（重ね再生可能な効果音）と `audio.playBgm(...)`（ループ・切り替え管理）。
* **Autoplay Policy 対策**: ブラウザの自動再生制限に対し、最初のユーザー操作を検知して `AudioContext` を自動アンロックする。

---

## 5. イベント（`Signal`）と衝突判定（`Collider2D`）

### 型付きイベント（`Signal`）
ノード間の密結合と文字列タイポを防ぐため、型安全な `Signal` を採用する。
```ts
class Player extends Node2D {
  readonly onDamaged = new Signal<(amount: number) => void>();
}

// 購読側
player.onDamaged.connect((amount) => {
  hpBar.value -= amount;
  audio.play("hit");
});
```
* `Node` が `destroy()` された際、そのノードに紐づく接続を自動解除し、メモリリークや破棄後の誤発火を防ぐ。

### 軽量衝突判定（`Collider2D`）
* 初期は高速で扱いやすい **矩形（AABB）と円（Circle）** を標準提供する。
* `onEnter` / `onStay` / `onExit` のシグナル、`tag` や衝突マスク（`layer` / `mask`）により、重なり判定（Trigger）や基本的な当たり判定を簡潔に記述できる。
* 本格的な剛体物理演算が必要になった場合は、コアを肥大化させず外部物理エンジン連携モジュールをプラグインとして追加できる構造とする。

---

## 6. 描画パイプライン（`Renderer` 抽象）

将来の WebGL2 / WebGPU / 3D 拡張に対応できるよう、ノード側は具体的な描画API（Canvas 2D 等）を知らず、抽象的な `Renderer` インターフェースのみを利用する。

### 毎フレームの描画フロー
1. **収集（Collect）**: シーンツリーを走査し、描画可能なノードを収集する（`visible = false` のノードとその子孫はスキップ）。
2. **ソート（Sort）**: `zIndex` の昇順（小さいほど奥、大きいほど手前）で安定ソートする。
3. **描画実行（Draw）**: アクティブな `Camera2D` の変換を適用して描画コマンドを発行する。`UILayer` 配下のノードはカメラ変換をリセットして最前面に描画する。

### `Renderer` の最小命令セット
* `beginFrame(clearColor)` / `endFrame()`
* `setCamera(x, y, zoom, angle)` / `resetCamera()`
* `drawSprite(image, transform, options)`
* `drawRect(...)` / `drawCircle(...)` / `drawLine(...)`
* `drawText(text, transform, style)`

---

## 7. モジュール分割とパッケージ構成

マイクロカーネル構造（`core/` に依存せず、`2d/` や `modules/` が `core/` の上に載る構造）を採用しつつ、利用者の import 体験はシンプルに保つ。

### 利用者からの import
* 基本セット（`core` + `2d` + `input` + `audio`）は `"koma"` の1箇所から import 可能にする。
* 大きめの拡張機能（`TileMap`、`ParticleSystem`、将来の3D等）は `"koma/tilemap"` のようなサブパスで分離し、Tree-shaking を効かせる。

### 内部ディレクトリ構成案（モノレポ内の `packages/koma/`）
```text
packages/koma/
├── src/
│   ├── core/       # マイクロカーネル（Game, Loop, Scene, Node, Signal, Platform抽象）
│   ├── math/       # Vec2, Rect, Color, lerp, 乱数ユーティリティ
│   ├── 2d/         # Node2D, Sprite, Camera2D, Shape2D, Text2D, Collider2D
│   ├── backends/   # Canvas2DRenderer, WebAudio, DOMInput, Headless(テスト用)
│   ├── modules/    # TileMap, ParticleSystem, Tween 等
│   └── index.ts    # "koma" としての公開窓口
├── tests/          # ユニットテスト（ヘッドレス実行含む）
└── examples/       # サンプルゲーム
```

### 推奨ツールチェイン
* **パッケージマネージャー**: pnpm（pnpm workspaces によるモノレポ管理）
* **言語**: TypeScript（strict モード）
* **開発サーバー / ビルド**: Vite（ライブラリモード）
* **テスト**: Vitest

---

## 8. データシリアライズ境界

コードベース開発とGUI開発を分離しつつ、将来GUIで作ったシーンデータを共通コアでそのまま実行できるよう、以下の最小ルールを定める。

1. **明示的な型名（`type`）**: ビルド時の minify によるクラス名変更の影響を受けないよう、標準ノードには `"Node2D"`, `"Sprite"` 等の不変の型識別子を持たせる。
2. **ノード登録表（Registry）**: JSON形式のシーンデータから実際の `Node` ツリーを復元する変換器（`SceneLoader` / `NodeRegistry`）を用意する（通常のコードベース開発では意識不要）。
3. **相対パス／識別子での外部参照**: 画像や音声、スクリプト等の外部リソースはデータ上ではパス文字列で保持し、復元時に `assets` 経由で解決する。

---

## 9. デバッグ支援・DX（開発体験）

1. **視覚的デバッグモード（`debug: true`）**:
   * `Collider2D` の当たり判定枠、`Node2D` の原点（アンカー）と向き、FPS・アクティブノード数を画面上にオーバーレイ表示する。
2. **具体的なエラーメッセージ**:
   * アセット読み込み失敗時のパス提示や、破棄済みノード操作時の警告など、原因と対処が分かるメッセージを出力する。
3. **ヘッドレス実行**:
   * `Platform / Backend` 層の分離により、ブラウザを開かずに Node.js 上で `game.step(dt)` を回してロジックの自動テストを行える。

