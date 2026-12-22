# `koma.js` エラーハンドリング設計ドキュメント

> 全体アーキテクチャについては [architecture.md](./architecture.md)、フレームワーク設計については [framework-design.md](./framework-design.md) を参照してください。

---

## 1. 基本方針

初心者が「なぜ動かないのか」で詰まるのを防ぎつつ、将来の `koma Studio`（コンソールパネル）や `apps/docs-web/`（エラー解説ページ）と連携できる統一的なエラー体系を整備する。

1. **統一エラークラス `KomaError` の導入**: すべての明示的エラーを `KomaError` に統一し、エラーナンバー（`errorId`）と文字列コード（`code`）の両方を保持させる。
2. **メッセージ形式の統一**: `[koma E1001] <原因と対処が分かる説明>` の形式で出力する。
3. **深刻度に応じた 2 段階の扱い**: 契約違反は即座に `throw` し、実行時の軽微なミスや非同期ロード失敗はゲームを止めすぎないよう警告・通知に留める。
4. **`Game` 側のエラー通知窓口（`game.onError`）**: ゲームループ内や非同期処理のエラーを一元的に受け取れる `Signal` を提供する。

---

## 2. `KomaError` とエラーコード体系

`packages/koma/src/core/errors.ts` に `KomaError extends Error` を定義し、定義テーブルから `errorId` と `code` を一意に紐づける。

### エラーナンバーのカテゴリ分類
一度割り当てたエラーナンバーは、将来のドキュメントリンク（`apps/docs-web/`）や検索性のために**別の意味へ再利用しない**。

| レンジ | カテゴリ | 代表的な `errorId` / `code` | 発生例 |
| :--- | :--- | :--- | :--- |
| **`E1xxx`** | コア・Game・Node | `E1001` / `NO_ACTIVE_GAME` | `Game` 未生成で `input` / `audio` / `assets` を参照 |
| | | `E1002` / `INVALID_NODE_OPERATION` | 破棄済みノードへの `add`、自己追加、循環参照 |
| | | `E1003` / `RUNTIME_ERROR` | ループ内（`update` / `render` 等）での実行時例外 |
| **`E2xxx`** | アセット・音声 | `E2001` / `ASSET_LOAD_FAILED` | 画像・音声ファイルの読み込み失敗（404 等） |
| | | `E2002` / `AUDIO_DECODE_FAILED` | `AudioContext` 不在または音声デコード失敗 |
| **`E3xxx`** | 描画・バックエンド | `E3001` / `RENDERER_INIT_FAILED` | Canvas 2D コンテキスト取得失敗 |
| **`E4xxx`** | 引数・数学 | `E4001` / `INVALID_ARGUMENT` | `Color.fromHex` の不正形式、幅・高さ `<= 0` 等 |

### 出力例
```text
[koma E2001] 画像の読み込みに失敗しました: "assets/player.png"
```
プログラム側では `err instanceof KomaError` のうえで `err.errorId === "E2001"` および `err.code === "ASSET_LOAD_FAILED"` の両方で判定できる。

---

## 3. 深刻度による振る舞いの使い分け

### A. 契約違反・続行不能（`throw new KomaError(...)`）
そのまま進めても必ず破綻する操作は即座に例外を投げる。
* `Game` 未生成でのファサード利用（`E1001`）
* 破棄済みノードへの `add()`、自分自身の追加、循環参照（`E1002`）
* `Canvas2DRenderer` での 2D コンテキスト取得失敗（`E3001`）
* `Color.fromHex` の不正入力、`Game` サイズ（幅・高さ `<= 0`）などの不正引数（`E4001`）

### B. ソフトエラー・気づき支援（`console.warn` / `error` ＋ 継続）
ゲーム全体を即座にクラッシュさせるよりも、原因をコンソールへ示しつつ動作を継続する方が開発しやすいケース。
* `Sprite` の自動画像ロード失敗（同じパスでログが毎フレーム出ないよう 1 回のみ `console.error` 出力、`game.onError` にも通知可能）
* `WebAudio.play()` / `playBgm()` で未ロードまたは存在しないキーを指定したとき（同じキーごとに初回のみ `console.warn` を出し無音の原因を知らせる）
* `Node.getNode(name, ctor)` で名前は一致したが型が異なる場合の `console.warn`

---

## 4. `Game` 側のエラー通知窓口（`game.onError`）

`requestAnimationFrame` 内で毎フレーム実行される処理は外側の `try / catch` で捕捉できないため、`Game` に `Signal` ベースのエラー窓口を設ける。

```ts
const game = new Game({ width: 800, height: 600 });

game.onError.connect((error) => {
  // 例: Studio のコンソールパネルへ赤字表示する、独自のエラー画面を出す
  console.error(error.message);
});
```

### 動作ルール
* `Loop` 内の `onFixedUpdate` / `onUpdate` / `onRender` で例外が発生した場合、`onError` にリスナーが登録されていれば `onError.emit(error)` で通知する。
* **握りつぶし防止**: `onError` に誰も接続されていない場合は、従来通り例外をスロー（またはコンソールへ出力）し、開発中にエラーを見落とさないようにする。

---

## 5. 実装対象（`v0.2.0` スコープ）
1. `packages/koma/src/core/errors.ts` の新設（`KomaError`, `KomaErrorCode`, `KOMA_ERRORS` 定義テーブル、`warnOnce` 等の補助）
2. 既存 `throw new Error` 箇所の `KomaError` 置き換え（`facades.ts`, `Node.ts`, `Color.ts`, `Canvas2DRenderer.ts`, `BrowserPlatform.ts`, `Game.ts`）
3. サイレント失敗箇所の警告追加（`WebAudio.ts`, `Node.ts` の `getNode`）
4. `Game` / `Loop` への `game.onError` 組み込みと `Sprite.ts` のエラー連携
5. ユニットテストの追加（`KomaError` の `errorId`/`code` 検証、`game.onError` の発火・未接続時スロー、`WebAudio` / `getNode` の警告テスト）
