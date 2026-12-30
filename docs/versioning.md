# `koma.js` バージョニング・リリース運用ガイド

> リポジトリ構成については [architecture.md](./architecture.md)、現在の進捗については [tasks.md](./work/tasks.md) を参照してください。

---

## 1. 基本方針（セマンティックバージョニング）

Git タグおよびパッケージのバージョンには **セマンティックバージョニング（SemVer: `vMAJOR.MINOR.PATCH`）** を採用します。

| 桁 | 例 | 上げるタイミング（`0.x.y` 開発初期） |
| :--- | :--- | :--- |
| **PATCH**（末尾 +1） | `v0.1.0` → `v0.1.1` | バグ修正、パフォーマンス改善、ドキュメントやテスト補強など後方互換を保った修正・安定化 |
| **MINOR**（真ん中 +1） | `v0.1.0` → `v0.2.0` | 新機能の追加（`modules/` 追加など）、大きな区切り、または開発中の仕様変更を含むリリース |
| **MAJOR**（先頭 +1） | `v0.x.y` → `v1.0.0` | 公開 API が安定し、後方互換性を約束して正式公開（npm リリース等）するとき |

---

## 2. モノレポにおけるバージョニング戦略

`koma-js` は `packages/koma`（ライブラリ）、`packages/studio`（デスクトップアプリ）、`apps/docs-web`（Web サイト）の 3 つをモノレポで管理しています。それぞれの配布形態が異なるため、**段階的に運用を切り替えます**。

### 段階的方針
1. **`apps/docs-web`（Web サイト）はバージョニングしない**
   * `main` の更新に合わせて随時デプロイする運用のため、専用のバージョン番号やタグは付けません。
   * サイト上で「対応バージョン：`koma v0.x`」のように対象バージョンを明記します。
2. **開発初期（現在〜 `studio` 本格配布前）：統一バージョニング**
   * 管理をシンプルに保つため、リポジトリ全体で `v0.1.0` → `v0.2.0` の統一タグを運用します。
3. **`packages/studio` の配布開始後：独立バージョニングへ移行**
   * `koma-js`（npm パッケージ）と `studio`（Electron アプリの `.exe` / `.app` 配布）でリリース周期が分かれるため、本体は `v0.x.y`、Studio は `studio@v0.x.y` のプレフィックス付きタグで独立管理します。

---

## 3. 具体的なマイルストーンとタグ付けの目安

| バージョン | 目安となる区切り |
| :--- | :--- |
| **`v0.1.0`** | フレームワーク（`packages/koma`）MVP 完成（付与済み） |
| **`v0.1.x`** | MVP のバグ修正、エラーメッセージ改善、`debug: true` オーバーレイ等の小改善 |
| **`v0.2.0`** | エラーハンドリング基盤（`KomaError`・エラーコード体系・`game.onError`・警告出力）整備 |
| **`v0.3.0`** | `packages/koma/src/modules/`（`Tween`, `ParticleSystem`, `TileMap` 等）およびサブパス `exports` 実装完了 |
| **`v0.4.0`** | `SceneLoader` / `NodeRegistry` 等のシリアライズ境界実装完了 |
| **`studio@v0.1.0`** | `packages/studio`（Electron 製 GUI エンジン）MVP 完成（この節目から独立タグ運用へ移行） |

### タグを打つ手順（3ステップ）
1. `packages/koma/package.json` の `"version"` と `packages/koma/src/index.ts` の `KOMA_VERSION`（`studio` の場合は `packages/studio/package.json` の `"version"`）を次のバージョンへ更新し、`changelogs/<package>/v<major>/v<version>.md` とルートの `CHANGELOG.md` を追記してコミットする。
2. `main` ブランチで GitHub Actions の CI（`typecheck` / `test` / `build`）が通過したことを確認する。
3. 該当コミットに対して注釈付きタグを作成して push する。
   ```bash
   git tag -a v0.2.0 -m "release: v0.2.0"
   git push origin v0.2.0
   ```

---

## 4. Git タグ以外のバージョニング対象と更新タイミング

| 対象 | 場所・形式 | 導入・更新タイミング |
| :--- | :--- | :--- |
| **パッケージの `version`** | `packages/koma/package.json` の `"version"`<br>将来の `packages/studio/package.json` | Git タグを打つ**直前**のリリース準備コミットで更新する。 |
| **ランタイム定数** | `packages/koma/src/index.ts` の `KOMA_VERSION` | `package.json` の `"version"` と同じタイミングで揃えて更新する。 |
| **データ形式バージョン** | `*.scene.json` / `koma.project.json` の `"formatVersion": 1`（整数連番） | シリアライズ境界／Studio 保存機能を実装するときに `1` で導入。過去の JSON が読めなくなる**破壊的構造変更時のみ** `+1` する。 |
| **リリースノート** | `CHANGELOG.md`（一覧）<br>`changelogs/<package>/v<major>/v<version>.md`（詳細）<br>および GitHub Releases | Git タグを打つ**直前のリリース準備コミット**でファイルを作成・追記し、タグ push 後に GitHub Releases へ「概要＋主な変更点＋詳細リンク」を記載して公開する。 |
| **ドキュメント対象表記** | `apps/docs-web/` 内の対応バージョン表示 | `docs-web` 初期構築時、およびマイナー／メジャーリリース（`v0.2.0` 等）のタイミングで更新する。 |

### GitHub Releases 記載テンプレート
* **Release title**:
  * 統一タグ運用中（`v0.x`）: `koma.js - v<version>`（例：`koma.js - v0.1.1`）
  * 独立タグ移行後: `koma - v<version>` / `koma Studio - v<version>`
* **Release notes**:
  タグ時点のファイルへリンクするため、ブランチ（`main`）ではなく**タグ名（例：`v0.1.1`）の URL** を貼ります。

```markdown
## 概要
（このリリースの位置づけを 1〜2 行で記載）

## 主な変更点
- （カテゴリや機能ごとに 3〜6 個の箇条書きで具体的に記載）

## 詳細な変更内容
詳細なリリースノートは以下を参照してください。
👉 [changelogs/v0/v0.1.1.md](https://github.com/koma-js/koma/blob/v0.1.1/changelogs/v0/v0.1.1.md)
```

