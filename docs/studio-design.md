# `koma` Studio（GUI側／デスクトップエンジン）設計ドキュメント

> 全体アーキテクチャについては [architecture.md](./architecture.md)、コードベース側の設計については [framework-design.md](./framework-design.md)、バージョニング方針については [versioning.md](./versioning.md) を参照。

---

## 1. 位置づけと技術スタック

* **位置づけ**: `koma` コアランタイム／フレームワークの上に乗る、ビジュアル統合開発環境（デスクトップアプリ）。
* **基盤技術**: **Electron** + **electron-vite** + **React** + **TypeScript**
  * エディタ UI、ファイル監視・操作、ビルド処理のすべてを `koma.js` と同じ **TypeScript** で統一できる。
  * OS を問わず内部ブラウザが Chromium で統一されるため、ゲームプレビューの描画（Canvas 2D / 将来 WebGL2・WebGPU）や Web Audio の挙動に差異が出ない。
  * **状態管理**: **Zustand** を採用し、4ペイン間の状態共有・選択ノードの差分更新・Phase 2 の Undo / Redo 履歴管理をシンプルに実装する。
  * **バンドルエンジン**: **esbuild** を採用し、ユーザーゲームのスクリプト（`scripts/*.ts`）を高速にバンドルする。

---

## 2. プロセス構成とセキュリティ境界（IPC 設計）

Electron のセキュリティベストプラクティスに従い、プロセス責務を厳格に分離する。

```text
packages/studio/
├── src/
│   ├── main/         # Electron メインプロセス（FS操作、ダイアログ、esbuild バンドル、Web書き出し）
│   ├── preload/      # 型付き IPC ブリッジ（contextBridge 経由で window.studioApi を公開）
│   └── renderer/     # React + Zustand UI（4ペイン画面、ビューポート、インスペクタ）
├── electron.vite.config.ts
└── package.json
```

* **レンダラー隔離**: `contextIsolation: true`、`nodeIntegration: false` を徹底し、React 側から Node.js API（`fs` 等）へ直接アクセスさせない。
* **型付き IPC（`window.studioApi`）**:
  * プロジェクト操作: `createProject()`, `openProjectDialog()`, `loadProject()`, `saveScene()`, `saveProjectConfig()`
  * アセット・スクリプト操作: `listProjectFiles()`, `importAsset()`, `createScript()`, `readTextFile()`, `writeTextFile()`
  * ビルド・書き出し: `bundlePreview(projectDir, sceneData)`, `exportWebBuild(projectDir, outDir)`

---

## 3. 画面構成と基本操作（4ペイン構成）

初心者が迷わず操作できるよう、シンプルな 4 ペイン構成を基本とする。

```text
┌──────────────────────────────────────────────────────────────┐
│ ツールバー: [▶ 再生 / ⏸ 一時停止 / ⏹ 停止]  [保存]  [書き出し] │
├──────────────┬───────────────────────────────┬───────────────┤
│ シーン階層    │                               │ インスペクタ   │
│ (Nodeツリー)  │     中央ビューポート           │ (選択中の設定) │
│              │   ・編集（配置・移動・ギズモ） │ ・x, y, angle │
│  Scene       │   ・再生（▶を押すとそのまま動く）│ ・画像/zIndex │
│   └ Player   │                               │ ・スクリプト   │
│     ├ Sprite │                               │               │
│     └ Camera ├───────────────────────────────┴───────────────┤
│              │ 下部パネル（タブ：アセット / コンソール）        │
│              │ ・画像・音・シーン一覧 / エラー・ログ表示       │
└──────────────┴───────────────────────────────────────────────┘
```

### 各パネルの役割
1. **左：シーン階層パネル**: `Scene` と `Node` の親子ツリーを表示し、標準ノード（`Node2D`, `Sprite`, `Shape2D`, `Text2D`, `Camera2D`, `UILayer`, `Collider2D`）の追加・削除・複製・リネーム・親子入れ替えを行う。
2. **中央：ビューポート**:
   * **編集モード**: 2D グリッド上でノードをクリック選択し、移動・拡大・回転（ギズモ操作）やパン／ズーム、アセットのドラッグ配置を行う（編集中はスクリプトを実行しない）。
   * **再生モード（▶ボタン）**: 後述のサンドボックス `<iframe>` 上で `koma` ランタイムを起動し、その場でテストプレイを行える（⏹ で即座に編集状態へ復帰）。
3. **右：インスペクタ**: 選択中ノードのプロパティ（`name`, `tags`, `x`, `y`, `angle`, `scaleX`, `scaleY`, `zIndex`, `visible`, 種別固有設定, `script` 等）を GUI で編集する。
4. **下：アセット / コンソール**: プロジェクト内の素材・シーン・スクリプト一覧、およびビルドエラーや実行時の `game.onError` / `console.log` を表示する。

---

## 4. GUIとコードの連携・プレビュー実行方式

### 4.1 プレビュー再生のサンドボックス分離（`<iframe>`）
* 「▶ 再生」時は Studio の React 画面内に直接ゲームをマウントせず、**プレビュー専用のサンドボックス `<iframe>` 内** で実行する。
* **メリット**:
  * ユーザーのスクリプト内の無限ループ・タイマー・`AudioContext`・`window` イベントが Studio 本体の UI を破壊しない。
  * 「⏹ 停止」時に `<iframe>` を破棄するだけで全リソースが完全にクリーンアップされる。
  * Web（HTML5）書き出し時の実行モデルとほぼ同じ環境でテストできる。

### 4.2 「1ノード＝1スクリプト」と共通文法
* ノードの `script` フィールド（例：`scripts/Player.ts`）にスクリプトパスを紐づける。
* 書くコードはフレームワーク側と 100% 共通の文法（`export default class Player extends Node2D`）とし、GUI で学んだ知識がコードベース開発でもそのまま活きるようにする。
* 再生・書き出し時は `esbuild` で `scripts/*.ts` をバンドルし、`SceneLoader` の `resolveScript` フック経由で該当ノードへ適用する。

### 4.3 内蔵エディタ ＋ 外部エディタ（Phase 2）
* **内蔵エディタ**: Electron 内に **Monaco Editor** を組み込み、`koma` の型定義（`.d.ts`）を読み込んだ状態で入力補完付きのスクリプト編集をアプリ内で完結できるようにする。
* **外部エディタ併用**: 実体はローカルファイルのため、VS Code 等の外部エディタでの編集もサポートし、ファイル監視（File Watcher）で変更を自動反映する。

---

## 5. プロジェクト形式・データ仕様・書き出し

### 5.1 プロジェクトフォルダ構成
コードベース開発（`npm install koma` で既存 JS/TS プロジェクトに組み込む形式）とは意図的にプロジェクト形式を分け、GUI エディタが管理しやすい透明性の高いフォルダ構造とする。

```text
my-game/
├── koma.project.json   # ゲーム名、解像度（800x600等）、開始シーン等の設定
├── scenes/             # GUIで作ったシーン定義（main.scene.json 等 / SceneData 形式）
├── scripts/            # 開発者が書いたスクリプト（Player.ts 等）
└── assets/             # 画像・音声・フォント等の素材
```

### 5.2 `koma.project.json` スキーマ（`formatVersion: 1`）
```json
{
  "formatVersion": 1,
  "name": "my-game",
  "width": 800,
  "height": 600,
  "clearColor": "#1a1a2e",
  "entryScene": "scenes/main.scene.json"
}
```
* シーンファイル（`*.scene.json`）は `koma` 本体の `SceneData`（`formatVersion: 1`, `root: NodeData`）をそのまま利用する。
* Studio の編集状態では各ノードに一時的な識別子（`editorId`）を付与してツリー管理し、保存時は純粋な `SceneData` へシリアライズする。

### 5.3 書き出し（配布）
1. **Web（HTML5）書き出し【最優先】**: `index.html` ＋ バンドル済み JS ＋ `scenes/` ＋ `assets/` 一式を出力し、GitHub Pages や itch.io 等へすぐ公開できるようにする。
2. **デスクトップアプリ書き出し（Phase 3）**: Web 出力物を薄い Electron ランナー（`main.js` + `package.json`）に同梱し、`@electron/packager` を用いて Windows（`.exe` 入りフォルダ）/ macOS（`.app`）の実行可能パッケージとして書き出す。

### 5.4 マルチシーン切替支援・プロジェクト設定（Phase 3）
- **シーン作成・切替**: `CREATE_SCENE` IPC により `scenes/<name>.scene.json` を新規作成し、下パネルの `SCENES` 一覧から編集シーンを切り替えられる（未保存変更がある場合は確認）。
- **プロジェクト設定**: モーダル UI から `koma.project.json` の `name` / `width` / `height` / `clearColor` / `entryScene` を編集・保存する。
- **ランタイムシーン遷移**: `bundleGameScript` がプロジェクト内の全 `scenes/*.scene.json` と参照スクリプトを `SCENES_MAP` として一括バンドルし、`changeScene(scenePath: string)`（`globalThis` 公開＋Monaco 型定義提供）を通じてスクリプトから別シーンへ遷移できるようにする。

### 5.5 拡張モジュール・プレハブ・配布整備（Phase 4）
- **拡張モジュールノード**: `TileMap` / `ParticleSystem` をエディタの標準追加ノードとして扱い、インスペクタ編集・2D ビューポート簡易表示・`runtimeBundler` の `NodeRegistry` 登録に対応する。
- **プレハブ（テンプレート再利用）**: 任意のノードサブツリーを `prefabs/<name>.prefab.json` として保存し、下パネルからシーンへ再配置できる。
- **アイコン設定 & Studio 本体配布**: `ProjectConfig.icon` による書き出しアプリアイコン指定と、Studio 自体のインストーラ／配布パッケージ生成設定を整備する。

### 5.6 制作体験・ビジュアル編集強化（Phase 5）
- **TileMap ビジュアルペイント**: `TileMap` 選択時に 2D ビューポートをタイルブラシモードへ切り替え、パレット選択・クリック＆ドラッグ配置・右クリック消去（1 ストローク単位の Undo/Redo）に対応する。
- **ウェルカム画面強化**: `userData` 配下の履歴ファイルで「最近開いたプロジェクト」を永続化してワンクリック起動できるようにし、新規作成時のスターターテンプレート（空プロジェクト／コイン収集／プラットフォーマー基礎）を選択可能にする。
- **アセット管理＆プレビュー**: `Assets` パネルへの OS からのドラッグ＆ドロップ取り込み、画像サムネイル表示、音声試聴再生を提供する。
- **`AnimatedSprite` 再生プレビュー**: 編集ビューポートおよびインスペクタ上で `animations` 定義に従ったコマ送り再生プレビューを行えるようにする。
- **プレビュー＆コンソールデバッグ補助**: 一時停止中の 1 フレーム送り（`step-frame`）と、コンソールログのレベル別フィルタ（`INFO` / `WARN` / `ERROR`）を追加する。

---

## 6. 段階的な実装ロードマップ

| フェーズ | 主なスコープ |
| :--- | :--- |
| **Phase 1（Studio MVP）** | `electron-vite` + React + Zustand 基盤、新規作成／開く／保存、4ペイン UI、階層ノード追加／削除、インスペクタ編集、2D 編集ビューポート（選択・ドラッグ移動・パン・ズーム）、▶ 再生（`<iframe>` + `esbuild` + `SceneLoader`）、Web（HTML5）書き出し |
| **Phase 2（DX 強化）** | 内蔵 Monaco Editor（`koma` `.d.ts` 補完）、Undo / Redo、回転・拡大ギズモ、階層ドラッグ＆ドロップ、File Watcher 外部エディタ連携、スクリプト公開プロパティのインスペクタ編集 |
| **Phase 3（配布拡張）** | デスクトップアプリ（`.exe` / `.app`）書き出し、マルチシーン切替支援 |
| **Phase 4（モジュール・プレハブ・配布整備）** | `TileMap` / `ParticleSystem` 対応、プレハブ保存／配置、書き出しアイコン設定、Studio 本体配布パッケージング |
| **Phase 5（制作体験・ビジュアル編集強化）** | TileMap ブラシ編集、最近のプロジェクト＆テンプレート作成、アセット D&D／サムネイル／音声試聴、`AnimatedSprite` プレビュー、1フレーム送り＆コンソールフィルタ |
