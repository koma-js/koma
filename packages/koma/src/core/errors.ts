/**
 * `koma.js` の統一エラーコードとエラーナンバー定義テーブル
 *
 * - `E1xxx`: コア・Game・Node
 * - `E2xxx`: アセット・音声
 * - `E3xxx`: 描画・バックエンド
 * - `E4xxx`: 引数・数学
 *
 * 一度割り当てたエラーナンバーは再利用しない。
 */
export const KOMA_ERRORS = {
  /** Game インスタンス未生成のまま input / audio / assets ファサードを参照した場合 */
  NO_ACTIVE_GAME: "E1001",
  /** 破棄済みノードへの子追加・自己追加・循環参照など不正なツリー操作を行った場合 */
  INVALID_NODE_OPERATION: "E1002",
  /** ゲームループ内の update / render 等で予期しない実行時例外が発生した場合 */
  RUNTIME_ERROR: "E1003",
  /** シーン／ノードのシリアライズ・デシリアライズに失敗した場合 */
  SERIALIZATION_ERROR: "E1004",
  /** 画像・音声ファイルの読み込み（通信エラーや 404 等）に失敗した場合 */
  ASSET_LOAD_FAILED: "E2001",
  /** AudioContext の取得または音声データのデコードに失敗した場合 */
  AUDIO_DECODE_FAILED: "E2002",
  /** Canvas 2D コンテキスト等、描画バックエンドの初期化に失敗した場合 */
  RENDERER_INIT_FAILED: "E3001",
  /** Color.fromHex の不正文字列や Game サイズ（0以下）など引数が不正な場合 */
  INVALID_ARGUMENT: "E4001",
} as const;

/** エラーの意味を表す文字列コード */
export type KomaErrorCode = keyof typeof KOMA_ERRORS;

/** 不変のエラーナンバー（例: "E1001"） */
export type KomaErrorId = (typeof KOMA_ERRORS)[KomaErrorCode];

export interface KomaErrorOptions {
  cause?: unknown;
}

/**
 * `koma.js` の統一エラークラス
 *
 * `[koma E1001] ...` 形式でフォーマットされ、`errorId` と `code` の両方で判別できる。
 */
export class KomaError extends Error {
  readonly code: KomaErrorCode;
  readonly errorId: KomaErrorId;

  constructor(code: KomaErrorCode, message: string, options?: KomaErrorOptions) {
    const errorId = KOMA_ERRORS[code];
    super(`[koma ${errorId}] ${message}`, options);
    this.name = "KomaError";
    this.code = code;
    this.errorId = errorId;
  }
}

const warnedKeys = new Set<string>();

/**
 * 同じキーに対して 1 回だけ警告を出力する（毎フレームのログスパム防止）
 */
export function warnOnce(key: string, message: string): void {
  if (warnedKeys.has(key)) return;
  warnedKeys.add(key);
  console.warn(`[koma] ${message}`);
}

/** @internal テスト間で warnOnce の履歴をリセットする */
export function _resetWarnOnce(): void {
  warnedKeys.clear();
}
