# `koma.js` 開発・設計 チャット引き継ぎ書

> このドキュメントは、新しいチャットセッションで `koma.js` の設計・開発をスムーズに再開するための引き継ぎ書です。

---

## 1. プロジェクトの目的・コンセプト
* **名称**: `koma.js`
* **ターゲット**: 個人開発者・ゲーム制作初心者
* **コア価値**: **「初心者でも迷わず作れる手軽さ」と「自分でコードを書いて動かす爽快感・達成感」の両立**
* **対象次元**: 初期は **2D**、将来的に **3D** への拡張も視野に入れる
* **フレームワークとエンジンの定義・分離**:
  * **フレームワーク（コードベース側）**: コードだけで開発するためのライブラリ／ランタイム（GUIに依存しない）
  * **エンジン（GUI側）**: Electron製のデスクトップ統合開発ソフト（共通コアを裏側で利用）
  * 両者は分離して設計・開発を進め、接点は「共通コア」と「シリアライズ境界（データ／コードの対称性）」のみに絞る。

---

## 2. 作成済みの設計ドキュメント
新しいチャットでは、まず以下の3つのドキュメントを参照してください。

1. [architecture.md](./architecture.md) — 全体アーキテクチャ（4層構造、マイクロカーネル＋モジュール分離、ノードツリー型、Renderer抽象、TypeScript方針）
2. [framework-design.md](./framework-design.md) — コードベース側（フレームワーク）の詳細設計（ハイブリッドAPI、ライフサイクル、座標系、`input`/`audio`/`assets`、`Signal`、`Collider2D`、描画パイプライン、ディレクトリ構成、シリアライズ境界、デバッグ支援）
3. [studio-design.md](./studio-design.md) — GUI側（デスクトップエンジン `koma` Studio）の詳細設計（Electron、4ペイン画面構成、Monaco Editor＋外部エディタ併用、プロジェクト形式、Web書き出し優先）

---

## 3. 合意済みの主な設計判断（決定事項）
* **開発言語**: TypeScript（JS/TS両方で快適な補完体験を提供）
* **オブジェクトモデル**: **ノードツリー型**（Unity型の空箱＋横並びコンポーネントではなく、`Node` / `Node2D` の浅い継承 ＋ 子ノード・フックによるコンポジション）
* **密結合・追跡困難への対策**: 固有ロジックは Node 自身に書き、汎用機能のみ合成／ノード間の連携は型付き `Signal` で疎結合化／更新順は「親→子（登録順）」で固定
* **APIの書き味**: **ハイブリッド型**（`player.onUpdate((dt) => ...)` の関数フック形式と、`class Player extends Sprite` のクラス継承形式の両対応）
* **座標系・単位**: 角度は **度数法（`angle`）**、スプライトのデフォルト原点は **中心 `(0.5, 0.5)`**
* **描画バックエンド**: 抽象 `Renderer` を介し、初期実装は **Canvas 2D**（将来 WebGL2 / WebGPU / 3D を追加可能）
* **プラットフォーム抽象化**: `input` / `audio` / `assets` / `Clock` / `Storage` 等を `Platform / Backend` 層で隔離し、ブラウザ・デスクトップGUI・ヘッドレス自動テストに対応
* **GUI基盤**: **Electron**（プロジェクト形式はコードベース側と意図的に分離し、Web(HTML5)書き出しを最優先）
* **リポジトリ・パッケージ管理**: **pnpm（pnpm workspaces）によるモノレポ構成**（`packages/koma`、`packages/studio`、`apps/docs-web` を同居させつつ、パッケージ間の依存方向は厳格に分離）

---

## 4. 現在のワークスペース状態
* 設計ドキュメントの作成まで完了。
* ルートのモノレポ設定（`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`）や `packages/koma/` 以下のソースコード、ビルド環境（Vite / Vitest）などは **未作成**。

---

## 5. 次のステップ（再開時のアクション）
新しいチャットでは、以下から進める想定です。

1. **モノレポ基盤とフレームワーク側 MVP の環境構築・実装**:
   * ルートの `pnpm` ワークスペース設定および `packages/koma/` の TypeScript + Vite（ライブラリモード）+ Vitest セットアップ
   * `packages/koma/src/core/`（`Game`, `Loop`, `Scene`, `Node`, `Signal`, `Platform` 抽象）と `packages/koma/src/math/`（`Vec2` 等）の実装
   * `packages/koma/src/2d/`（`Node2D`, `Sprite`, `Camera2D`, `Collider2D`）と `packages/koma/src/backends/`（`Canvas2DRenderer`, `DOMInput`, `WebAudio`, `Headless`）の実装
   * `packages/koma/examples/` での最小サンプル動作確認およびヘッドレスでのユニットテスト
