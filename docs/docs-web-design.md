# `apps/docs-web`（公式サイト・ドキュメント）設計ドキュメント

> 全体アーキテクチャについては [architecture.md](./architecture.md)、バージョニング方針については [versioning.md](./versioning.md) を参照してください。

---

## 1. 位置づけと技術選定
* **位置づけ**: `koma.js` を利用するユーザー向けの公式サイト・ドキュメント・エラー解説・`koma Studio` ダウンロード案内サイト（リポジトリルートの `docs/` は開発者向け設計書として分離）。
* **技術選定**: **Docusaurus（TypeScript / React ベース）**
  * React（`.tsx`）で独自 UI 部品やブラウザ上で動くデモ（`<canvas>` + `koma`）を記述できる。
  * サイドバー、コードコピー、タブ切替（`@theme/Tabs`）、ダークモード、日本語対応が充実している。
  * TypeDoc（`typedoc` + `typedoc-plugin-markdown`）との連携実績が豊富。

---

## 2. サイト構成（情報設計）
1. **トップページ（`/`）**:
   * コンセプト紹介（初心者にも簡単 × コーディングの爽快感）、特徴カード、クイックスタート／Studio ダウンロードへの導線
2. **ガイド（`/docs/guide/`）**:
   * はじめに / セットアップ（`pnpm add koma` 〜 Vite 起動）
   * 最初のゲームを作る（移動・当たり判定・コイン集め）
   * 基本概念（`Scene` / `Node` ツリー、ハイブリッド API、座標系・角度）
   * 入力・音声・アセット（`input` / `audio` / `assets`）
   * イベント（`Signal`）と衝突判定（`Collider2D`）
   * 拡張モジュール（`koma/tween`, `koma/particles`, `koma/tilemap`）
   * デバッグ（`debug: true`）とシリアライズ（`SceneLoader`）
3. **API リファレンス（`/docs/api/`）**:
   * `typedoc` ＋ `typedoc-plugin-markdown` により `packages/koma/src/` の JSDoc から自動生成
   * エントリポイント：`src/index.ts`, `src/modules/tween/index.ts`, `src/modules/particles/index.ts`, `src/modules/tilemap/index.ts`
4. **エラーコード一覧（`/docs/errors/`）**:
   * `E1001`〜`E1004`、`E2001`〜`E2002`、`E3001`、`E4001` の発生原因と対処法
5. **ダウンロード（`/download`）**:
   * `koma Studio`（GUI エンジン）の案内・将来の GitHub Releases 配布導線（初期は Coming Soon / 開発ロードマップ表示）

---

## 3. ディレクトリ構成案（`apps/docs-web/`）
```text
apps/docs-web/
├── docs/
│   ├── guide/            # 手書きガイド・チュートリアル
│   ├── errors/           # エラーコード解説（E1001〜E4001）
│   └── api/              # TypeDoc で自動生成される API リファレンス（生成対象）
├── src/
│   ├── pages/            # トップページ (index.tsx) / ダウンロードページ (download.tsx)
│   ├── components/       # デモ用コンポーネント等
│   └── css/              # カスタムテーマスタイル
├── static/               # ファビコン・OGP画像等
├── docusaurus.config.ts  # サイト設定（日本語ロケール・GitHub Pages設定等）
├── sidebars.ts           # サイドバー構成
├── typedoc.json          # TypeDoc 自動生成設定
├── tsconfig.json
└── package.json
```

---

## 4. バージョニング・CI・デプロイ方針
* **バージョン表記**: [versioning.md](./versioning.md) の通り、`docs-web` 自体はバージョニングせず、ナビバーやサイト上に「対応バージョン：`koma v0.4.0`」を表示して `main` 更新に合わせて随時更新する。
* **CI 連携**: `.github/workflows/ci.yml` で `pnpm build`（または `docs-web` ビルド確認）が通ることを検証する。
* **公開先**: GitHub Pages（`https://koma-js.github.io/koma/` 等）への自動デプロイを想定。
