# `koma.js` タスク管理

> 全体の設計方針・引き継ぎ概要は [handoff.md](./handoff.md) を参照してください。

---

## 完了済み

### 設計・リポジトリ整理
- [x] 全体アーキテクチャ設計（[architecture.md](../architecture.md)）
- [x] フレームワーク詳細設計（[framework-design.md](../framework-design.md)）
- [x] `koma` Studio（GUIエンジン）詳細設計（[studio-design.md](../studio-design.md)）
- [x] モノレポ方針・`pnpm` 採用の確定と設計書反映
- [x] `docs/work/` への引き継ぎ書・タスク管理ファイルの分離

### 環境構築（モノレポ基盤・`packages/koma`）
- [x] ルート設定（`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`）
- [x] `packages/koma` の TypeScript（strict）+ Vite（ライブラリモード）+ Vitest 環境構築
- [x] `packages/studio/` と `apps/docs-web/` のディレクトリ作成（`.gitkeep` 配置）
- [x] `pnpm typecheck` / `pnpm build` / `pnpm test` のスモークテスト通過確認

---

## 次のステップ：フレームワーク（`packages/koma`）MVP 実装

### 1. 数学ユーティリティ（`packages/koma/src/math/`）
- [x] `Vec2`, `Rect`, `Color` 等の実装
- [x] 補間（`lerp` 等）・角度変換・乱数ユーティリティの実装

### 2. コアランタイム（`packages/koma/src/core/`）
- [ ] `Signal`（型付きイベント・破棄時の自動解除）
- [ ] `Node`（親子ツリー、ライフサイクル、`destroy()` 遅延削除、型/名前取得）
- [ ] `Scene`（`onEnter` / `onExit`、ルート管理）
- [ ] `Loop` / `Game`（固定/可変フレーム更新、`dt` 上限クランプ、`step(dt)` 対応）
- [ ] `Platform / Backend` 抽象と `input` / `audio` / `assets` ファサード

### 3. 2D モジュール（`packages/koma/src/2d/`）
- [ ] `Node2D`（ローカル/ワールド座標、度数法 `angle`、スケール、`zIndex`）
- [ ] `Sprite`, `Shape2D`, `Text2D`
- [ ] `Camera2D`, `UILayer`
- [ ] `Collider2D`（AABB / 円、`onEnter` / `onStay` / `onExit`、`layer` / `mask`）

### 4. バックエンド実装（`packages/koma/src/backends/`）
- [ ] `Headless` バックエンド（テスト用仮想入力・仮想時間・ダミー描画）
- [ ] `Canvas2DRenderer`
- [ ] `DOMInput`
- [ ] `WebAudio`

### 5. 公開窓口・テスト・サンプル
- [ ] `packages/koma/src/index.ts` からの公開 API 整理
- [ ] `packages/koma/tests/` でのヘッドレスユニットテスト一式
- [ ] `packages/koma/examples/` での最小サンプルゲーム動作確認

---

## 今後のフェーズ（MVP 後）
- [ ] `packages/koma/src/modules/`（`TileMap`, `ParticleSystem`, `Tween` 等）とサブパス `exports`
- [ ] `apps/docs-web/`（ドキュメント・API 仕様 Web サイト）の環境構築・構築
- [ ] `packages/studio/`（Electron 製 GUI エンジン）の環境構築・構築

