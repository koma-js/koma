---
sidebar_position: 1
---

# エラーコード一覧

`koma.js` では、エラーの原因と対処をすぐ特定できるよう **`KomaError`** により `[koma EXXXX]` 形式でエラー番号と文字列コードを付与しています。

```ts
import { KomaError } from "koma-js";

game.onError.connect((err) => {
  if (err instanceof KomaError) {
    console.error(err.errorId, err.code, err.message);
  }
});
```

---

## `E1xxx`：コア・Game・Node

| エラー番号 | コード | 主な原因と対処 |
| :--- | :--- | :--- |
| **`E1001`** | `NO_ACTIVE_GAME` | `new Game()` を生成する前に `input` / `audio` / `assets` ファサードを呼び出しました。先に `new Game()` を実行してください。 |
| **`E1002`** | `INVALID_NODE_OPERATION` | 破棄済み（`destroy()` 済み）ノードへの `add()`、自分自身の追加、先祖ノードの追加（循環参照）を行いました。 |
| **`E1003`** | `RUNTIME_ERROR` | ゲームループ内の `update` / `render` 等で予期しない例外が発生しました。`game.onError` またはコンソールのスタックトレースを確認してください。 |
| **`E1004`** | `SERIALIZATION_ERROR` | `SceneLoader` での JSON パース失敗、非対応の `formatVersion`、未登録ノード型（`NodeRegistry` 未登録）またはルートが `Scene` でない場合に発生します。 |

---

## `E2xxx`：アセット・音声

| エラー番号 | コード | 主な原因と対処 |
| :--- | :--- | :--- |
| **`E2001`** | `ASSET_LOAD_FAILED` | 画像や音声ファイルの読み込みに失敗しました（ファイルパスのスペルミスや 404 エラー等）。パスと配置場所を確認してください。 |
| **`E2002`** | `AUDIO_DECODE_FAILED` | `AudioContext` が利用できない、または音声データのデコードに失敗しました。対応フォーマット（`.mp3`, `.wav`, `.ogg` 等）か確認してください。 |

---

## `E3xxx`：描画・バックエンド

| エラー番号 | コード | 主な原因と対処 |
| :--- | :--- | :--- |
| **`E3001`** | `RENDERER_INIT_FAILED` | `Canvas2DRenderer` で `getContext("2d")` の取得に失敗しました。有効な `<canvas>` 要素が渡されているか確認してください。 |

---

## `E4xxx`：引数・数学

| エラー番号 | コード | 主な原因と対処 |
| :--- | :--- | :--- |
| **`E4001`** | `INVALID_ARGUMENT` | `Color.fromHex()` に不正なカラー文字列を渡した、または `new Game()` に `0` 以下の `width` / `height` を渡した場合に発生します。 |
