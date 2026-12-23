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

## 4. バージョニング・更新タイミング・ビルド手順

### 更新タイミング
* **公開サイトへの反映（デプロイ）**: `docs-web` 自体はバージョニングせず、`main` ブランチへのマージに合わせて GitHub Pages 等へ随時更新・デプロイする（[versioning.md](./versioning.md) 参照）。
* **API リファレンス（`docs/api/`）**: `packages/koma/src/` の JSDoc コメントからビルド時に自動生成されるため、手作業での更新は不要（`docs/api/` は Git 管理対象外）。
* **ガイド・エラーコード一覧**: 新機能やエラーコードを追加・変更した PR と同時、またはリリース直後に追記・更新する。
* **バージョン表記（`v0.4.0` 等）**: `koma` の新しいバージョンタグを出すタイミングで `docusaurus.config.ts` と `docs/guide/intro.md` 等の表記を更新する。

### ビルド・ローカル確認コマンド
ルートディレクトリから以下を実行する：

```powershell
# 1. API リファレンス（docs/api/）のみ生成
pnpm --filter @koma/docs-web docs:api

# 2. 本番用ビルド（TypeDoc 生成 + Docusaurus 静的ビルド → build/ に出力）
pnpm --filter @koma/docs-web build

# 3. ビルド済みサイトのローカルプレビュー（http://localhost:3000/koma/）
pnpm --filter @koma/docs-web serve --port 3000

# 4. 記事執筆用の開発サーバー（ホットリロード対応）
pnpm --filter @koma/docs-web dev
```

### CI 連携
* `.github/workflows/ci.yml` の `pnpm build`（全ワークスペースビルド）により、PR・`main` プッシュ時に `docs-web` のビルド検証も自動実行される。
