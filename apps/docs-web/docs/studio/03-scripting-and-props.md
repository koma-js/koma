---
sidebar_position: 3
---

# スクリプト編集と公開プロパティ

`koma Studio` では、ノードに TypeScript スクリプトをアタッチしてゲームロジックを実装できます。

---

## スクリプトの作成とアタッチ

1. 下部ペインの入力欄にクラス名（例：`Player`）を入力し、**「+ スクリプト作成」** をクリックします。`scripts/Player.ts` が生成され、中央ペインのコードエディタが開きます。
2. シーン階層で対象ノードを選択し、右ペイン（インスペクタ）の **「スクリプト」** ドロップダウンから `scripts/Player.ts` を選択します。
3. **「編集」** ボタンまたは下部ペイン `Scripts` 一覧のクリックでいつでもコードタブを開けます。

:::info 描画ノードにスクリプトを付けた場合
`Shape2D` や `Sprite` に `Node2D` を継承したスクリプトをアタッチした場合、再生時には元の描画ノードがスクリプトインスタンスの子ノードとして自動的に引き継がれるため、見た目を保ったまま動きを追加できます。
:::

---

## 内蔵コードエディタ（Monaco Editor）

中央ペイン上部のタブから **「ビューポート」** と各スクリプトタブを切り替えられます。

- **オフライン型補完**: `koma` および `koma/tween` / `koma/particles` / `koma/tilemap` の `.d.ts` 型定義が自動登録されており、完全オフラインで入力補完と型チェックが効きます。
- **自動インポート補完**: 未インポートのシンボル（例：`Camera2D`、`Vec2`、`Easing` など）を入力して補完候補を選ぶと、ファイル先頭に `import { ... } from "koma-js";` が自動で挿入されます。
- **保存**: `Ctrl+S`（またはタブバーの保存操作）でファイルへ保存します。

---

## 外部エディタ連携（VS Code など）

プロジェクトフォルダを VS Code などの外部エディタで同時に開いて編集することもできます。

- Main プロセスの File Watcher がプロジェクト内の変更を監視しており、外部で保存すると下部ペインのファイル一覧が自動更新されます。
- Studio 側で同じスクリプトタブを開いている場合、**未保存の編集がなければ自動で最新内容にリロード**されます（未保存の編集がある場合は上書きせず、コンソールへ警告を表示します）。

---

## スクリプト公開プロパティのインスペクタ編集

スクリプトのデフォルトエクスポートクラス直下に **プリミティブ型（`number` / `string` / `boolean`）の公開フィールド** を定義すると、右ペインのインスペクタに **「スクリプトプロパティ」** セクションとして自動表示されます。

```ts
import { Node2D, input } from "koma-js";

export default class Player extends Node2D {
  speed = 200;
  label: string = "Hero";
  canJump = true;

  private internalTimer = 0; // private / protected / static / readonly は表示されません

  protected override update(dt: number): void {
    if (input.isDown("ArrowRight")) this.x += this.speed * dt;
  }
}
```

- インスペクタで変更した値はシーンファイル（`*.scene.json`）の `NodeData.props` に保存されます。
- プレビュー再生・Web 書き出し・デスクトップアプリ書き出し時に、スクリプトのインスタンスへ自動的に反映されます。
