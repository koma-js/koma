<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/logo-horizontal-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./.github/assets/logo-horizontal-light.png" />
    <img src="./.github/assets/logo-horizontal-light.png" alt="koma.js" width="320" />
  </picture>
</p>

# koma.js

**「初心者でもかんたんに動かせる手軽さ」** と **「自分でコードを書いて動かす爽快感」** の両立を目指した、TypeScript / JavaScript 向けの 2D ゲームフレームワーク & デスクトップゲームエンジンです。

* **公式サイト・ドキュメント**: https://koma-js.github.io/koma/
* **プレイグラウンド**: https://koma-js.github.io/koma/playground
* **変更履歴**: [CHANGELOG.md](./CHANGELOG.md)

---

## 主な特徴

* **ハイブリッド API（関数フック ＋ クラス継承）**: `player.onUpdate((dt) => ...)` の手軽な関数フックと、`class Player extends Node2D` の構造化しやすいクラス継承の両方に対応しています。
* **ノードツリー型モデル**: 親子階層による直感的な構造と、「親 → 子（追加順）」の決定論的な更新順を採用しています。
* **型安全なイベント & 軽量衝突判定**: `Signal`（破棄時自動解除）と `Collider2D`（矩形 / 円、`layer` / `mask`）を標準提供しています。
* **サブパス拡張モジュール**: `koma/tween`（補間）、`koma/particles`（パーティクル）、`koma/tilemap`（タイルマップ）を Tree-shaking 対応のサブパスとして分離しています。
* **プラットフォーム抽象化**: ブラウザ（Canvas 2D / DOM / Web Audio）だけでなく、ヘッドレス環境（`createHeadlessPlatform`）で自動テストを実行できます。

---

## モノレポ構成

```text
koma-js/
├── packages/
│   ├── koma/       # 2D ゲームフレームワーク本体（TypeScript / Vite / Vitest）
│   └── studio/     # GUI ゲームエンジン（Electron / 準備中）
├── apps/
│   └── docs-web/   # 公式サイト・ガイド・API リファレンス（Docusaurus / TypeDoc）
├── changelogs/     # バージョンごとの詳細リリースノート
└── docs/           # 設計ドキュメント
```

---

## 開発コマンド（ローカル環境）

前提環境: Node.js 22+ / pnpm

```bash
# 依存パッケージのインストール
pnpm install

# サンプルゲームの起動（ブラウザで自動オープン）
pnpm examples

# 型チェック（koma ビルド含む）
pnpm typecheck

# ユニットテストの実行
pnpm test

# 全パッケージ・公式サイトのビルド
pnpm build
```

---

## ライセンス

[MIT License](./LICENSE)

