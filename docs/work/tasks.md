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
- [x] `Signal`（型付きイベント・破棄時の自動解除）
- [x] `Node`（親子ツリー、ライフサイクル、`destroy()` 遅延削除、型/名前取得）
- [x] `Scene`（`onEnter` / `onExit`、ルート管理）
- [x] `Loop` / `Game`（固定/可変フレーム更新、`dt` 上限クランプ、`step(dt)` 対応）
- [x] `Platform / Backend` 抽象と `input` / `audio` / `assets` ファサード

### 3. 2D モジュール（`packages/koma/src/2d/`）
- [x] `Node2D`（ローカル/ワールド座標、度数法 `angle`、スケール、`zIndex`）
- [x] `Sprite`, `Shape2D`, `Text2D`
- [x] `Camera2D`, `UILayer`
- [x] `Collider2D`（AABB / 円、`onEnter` / `onStay` / `onExit`、`layer` / `mask`）

### 4. バックエンド実装（`packages/koma/src/backends/`）
- [x] `Headless` バックエンド（テスト用仮想入力・仮想時間・ダミー描画）
- [x] `Canvas2DRenderer`
- [x] `DOMInput`
- [x] `WebAudio`

### 5. 公開窓口・テスト・サンプル
- [x] `packages/koma/src/index.ts` からの公開 API 整理
- [x] `packages/koma/tests/` でのヘッドレスユニットテスト一式
- [x] `packages/koma/examples/` での最小サンプルゲーム動作確認（関数フック版・クラス継承版）

---

## `v0.1.1` パッチ改善（完了済み）
- [x] `debug: true` / `game.debug` による視覚デバッグオーバーレイ（FPS・ノード数 HUD、`Collider2D` 枠、`Node2D` 原点十字）
- [x] `Sprite` 画像ロード失敗時のエラーログ改善とサンプルゲームのデバッグ切替対応

---

## `v0.2.0` エラーハンドリング整備（完了済み）
> 設計仕様は [error-handling.md](../error-handling.md) を参照してください。

- [x] `packages/koma/src/core/errors.ts` の実装（`KomaError`, `errorId` / `code` 定義テーブル、`warnOnce` 等）
- [x] 既存 `throw new Error` 箇所の `KomaError` 置き換え（`facades.ts`, `Node.ts`, `Color.ts`, `Canvas2DRenderer.ts`, `BrowserPlatform.ts`, `Game.ts`）
- [x] サイレント失敗箇所の警告追加（`WebAudio.ts`, `Node.ts` の `getNode`）
- [x] `Game` / `Loop` への `game.onError`（`Signal`）組み込みと `Sprite.ts` のエラー連携
- [x] エラーハンドリングのユニットテスト追加および `typecheck` / `test` / `build` 通過確認

---

## `v0.3.0` 拡張モジュール実装（完了済み）
> 設計仕様は [modules-design.md](../modules-design.md) を参照してください。

- [x] 拡張モジュールの機能洗い出し・設計（[modules-design.md](../modules-design.md)）
- [x] 共通基盤の整備（`SpriteDrawOptions` 切り出し、`Color.from`、非同期画像ロードヘルパー、`math/easing.ts`）
- [x] サブパス `exports` とマルチエントリビルド設定（`vite.config.ts`, `package.json`）
- [x] `Tween` モジュール（`koma/tween`）の実装・テスト
- [x] `ParticleSystem` モジュール（`koma/particles`）の実装・テスト
- [x] `TileMap` モジュール（`koma/tilemap`）＋ `Canvas2DRenderer` 切り出し描画の実装・テスト
- [x] `typecheck` / `test` / `build` 通過確認・リリース準備

---

## `v0.4.0` データシリアライズ境界実装
- [x] `KOMA_ERRORS` への `SERIALIZATION_ERROR` (`E1004`) 追加
- [x] `packages/koma/src/core/serialization.ts` 実装（`SceneData`, `NodeData`, `NodeRegistry`, `SceneLoader` / `serializeScene` / `deserializeScene`）
- [x] `packages/koma/src/2d/serialization2d.ts` 実装（`Node2D`, `Sprite`, `Shape2D`, `Text2D`, `Camera2D`, `UILayer`, `Collider2D` のコーデック）
- [x] `packages/koma/src/index.ts` からの公開 API 整備
- [x] シリアライズ／デシリアライズのユニットテスト追加および `typecheck` / `test` / `build` 通過確認

---

## `apps/docs-web/` 公式サイト・ドキュメント構築（完了済み）
> 設計仕様は [docs-web-design.md](../docs-web-design.md) を参照してください。

- [x] `apps/docs-web/` への Docusaurus（TypeScript / React）環境構築
- [x] TypeDoc（`typedoc` + `typedoc-plugin-markdown`）による API リファレンス自動生成設定
- [x] トップページ・ガイド・エラーコード一覧（`E1001`〜`E4001`）・ダウンロード案内ページの作成
- [x] `docs-web` ビルド確認および CI ワークフロー更新（`pnpm -r build` に統合済み）
- [x] ローカル全文検索（日本語対応）の導入
- [x] ガイドページの拡充（ノードツリー、2D 描画/カメラ/UI、当たり判定/Signal、拡張モジュール、デバッグ/エラー処理）
- [x] サイト内ライブデモ / プレイグラウンドの実装（`koma` / `tween` / `particles` / `tilemap`）
- [x] リリースノート（`changelogs/`）の掲載とナビゲーション整備
- [x] `docs-web` 全体のビルド・動作確認

---

## `packages/studio/`（`koma` Studio）Phase 1 MVP 実装（完了済み）
> 設計仕様は [studio-design.md](../studio-design.md) を参照してください。

- [x] `koma` Studio 詳細設計（[studio-design.md](../studio-design.md)）
- [x] `packages/studio/` 環境構築（`electron-vite` + React + TypeScript + Zustand + `esbuild`）
- [x] Main / Preload プロセスと型付き IPC（プロジェクト新規作成／開く／保存、アセット・スクリプト管理）
- [x] 4ペイン UI・Zustand ストア（ツールバー、シーン階層、インスペクタ、アセット／コンソール）
- [x] 2D 編集ビューポート（グリッド、パン／ズーム、クリック選択、ドラッグ移動）
- [x] プレビュー再生機能（サンドボックス `<iframe>` + `esbuild` + `SceneLoader` `resolveScript` 連携）
- [x] Web（HTML5）書き出し機能と動作確認
- [x] `typecheck` / `test` / `build` 通過確認・リリース準備

---

## `packages/studio/`（`koma` Studio）Phase 2 DX 強化（完了済み）
- [x] Undo / Redo（`useStudioStore` 履歴スタック、ドラッグ操作まとめ、`Ctrl+Z` / `Ctrl+Y`・ツールバーボタン）
- [x] シーン階層の操作強化（ドラッグ＆ドロップ親子移動・並び替え、ダブルクリックリネーム、複製 `Ctrl+D`）
- [x] 2D 編集ビューポート強化（選択中ノードの拡大・回転ギズモ、アセットパネルからの画像ドロップ配置）
- [x] 内蔵コードエディタ（Monaco Editor 組み込み、`koma` `.d.ts` 型補完、タブ切替・`Ctrl+S` 保存）
- [x] 外部エディタ連携（Main プロセス File Watcher による変更監視・自動リロード通知）
- [x] スクリプト公開プロパティのインスペクタ編集（プリミティブ初期値の抽出・`NodeData` 保存・実行時反映）
- [x] Phase 2 ユニットテスト追加および `typecheck` / `test` / `build` 通過確認

---

## `packages/studio/`（`koma` Studio）Phase 3 配布拡張（完了済み）
- [x] シーン新規作成・シーン切り替え UI（`+ シーン作成`、一覧クリックでの切替・未保存確認）
- [x] プロジェクト設定ダイアログ（`name` / `width` / `height` / `clearColor` / `entryScene` の GUI 編集・保存）
- [x] マルチシーンランタイム連携（全シーンのバンドル、`changeScene(scenePath)` 提供とプレビュー／Web 書き出し対応）
- [x] デスクトップアプリ（`.exe` / `.app`）書き出し（`@electron/packager` によるランナーパッケージング・ツールバー出力）
- [x] Phase 3 ユニットテスト追加および `typecheck` / `test` / `build` 通過確認

---

## `packages/studio/`（`koma` Studio）Phase 4 モジュール・プレハブ・配布整備（完了済み）
- [x] Studio Phase 4：拡張モジュール対応（`TileMap` / `ParticleSystem` の追加・インスペクタ編集・ビューポート表示・ランタイム登録）
- [x] Studio Phase 4：プレハブ（`prefabs/*.prefab.json` の保存・一覧からのインスタンス配置）機能
- [x] Studio Phase 4：書き出しアプリアイコン設定（`ProjectConfig.icon`）
- [x] Studio Phase 4：`koma Studio` 本体の配布パッケージング設定・ワークフロー整備
- [x] Studio Phase 4：ユニットテスト追加および `typecheck` / `test` / `build` 通過確認

---

## ドキュメント拡充（`apps/docs-web`）（完了済み）
- [x] `docs/studio/` 基礎ページ作成（`intro.md`: 概要・導入・4ペイン構成、`02-scene-and-viewport.md`: 階層操作・2D ビューポート）
- [x] `docs/studio/` スクリプト＆拡張機能ページ作成（`03-scripting-and-props.md`、`04-modules-and-prefabs.md`、`05-multiscene-and-export.md`）
- [x] 実践チュートリアル作成（コイン収集ミニゲームのステップバイステップガイド）
- [x] サイドバー・ナビバー（「Studio」タブ追加）・`/download` ページの最新化
- [x] `apps/docs-web` のビルド・リンク切れ確認

---

## 完了済みフェーズ：`koma-js`（`packages/koma`）`v0.5.0` 機能拡充＆npm テスト公開準備
- [x] コア機能拡充（`Node.getChildren` / `getNodesByTag` / `getNodeByTag`、`Timer` ノード＆ `after` / `every` ヘルパー）
- [x] 2D 機能拡充（`AnimatedSprite` スプライトシート再生・`NodeCodec` 対応、`Camera2D` の `screenToWorld` / `worldToScreen` / `shake`）
- [x] オーディオ補強（`AudioPlayOptions.playbackRate`、`WebAudio.pauseBgm` / `resumeBgm`）
- [x] npm 公開準備（パッケージ名を `koma-js` へ統一、`packages/koma/README.md`・`package.json` メタデータ整備、`pnpm pack` 検証）
- [x] `v0.5.0` ユニットテスト追加および全ワークスペース `typecheck` / `test` / `build` 通過確認
- [x] Studio / `docs-web` の `v0.5.0` 対応（`AnimatedSprite` / `Timer` の Studio 対応、ガイド追記）

---

## 現在のフェーズ：`packages/studio/`（`koma` Studio）Phase 5 制作体験・ビジュアル編集強化
- [x] Studio Phase 5：TileMap ビジュアルペイント編集（2D ビューポートでのパレット選択・クリック＆ドラッグ配置・右クリック消去・Undo/Redo）
- [x] Studio Phase 5：ウェルカム画面強化（最近開いたプロジェクト履歴の永続化＆一覧表示、新規作成テンプレート選択）
- [x] Studio Phase 5：アセット管理・プレビュー強化（OS からの D&D 取り込み、画像サムネイル表示、音声試聴再生）
- [ ] Studio Phase 5：`AnimatedSprite` の編集ビューポート／インスペクタ上でのアニメ再生プレビュー
- [ ] Studio Phase 5：プレビュー 1 フレーム送り（Step）＆コンソールログのレベル別フィルタ
- [ ] Studio Phase 5：ユニットテスト追加および `typecheck` / `test` / `build` 通過確認

---

## 今後のフェーズ
- [ ] `koma-js` `v1.0.0` 正式リリースに向けた API 安定化

