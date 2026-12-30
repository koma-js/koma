import type { Color } from "../math/Color.js";

/** 描画時の空間変換情報 */
export interface RenderTransform {
  x: number;
  y: number;
  angle: number;
  scaleX: number;
  scaleY: number;
}

/** スプライト描画オプション */
export interface SpriteDrawOptions {
  width?: number;
  height?: number;
  anchorX?: number;
  anchorY?: number;
  alpha?: number;
  flipX?: boolean;
  flipY?: boolean;
  /** ソース画像内の切り出し開始 X 座標（スプライトシート / タイルセット用） */
  srcX?: number;
  /** ソース画像内の切り出し開始 Y 座標 */
  srcY?: number;
  /** ソース画像内の切り出し幅 */
  srcW?: number;
  /** ソース画像内の切り出し高さ */
  srcH?: number;
}

/** 図形描画の共通スタイル */
export interface ShapeDrawStyle {
  fillColor?: Color | string;
  strokeColor?: Color | string;
  lineWidth?: number;
  alpha?: number;
}

/** テキスト描画スタイル */
export interface TextDrawStyle {
  font?: string;
  color?: Color | string;
  align?: "left" | "center" | "right";
  baseline?: "top" | "middle" | "bottom";
  alpha?: number;
}

/**
 * 描画バックエンドの抽象インターフェース
 *
 * 上位層（Node / 2D 等）はこのインターフェースのみに依存し、
 * Canvas 2D や WebGL2、Headless などの実装差し替えを可能にする。
 */
export interface Renderer {
  readonly width: number;
  readonly height: number;
  beginFrame(clearColor: Color | string): void;
  endFrame(): void;
  setCamera(x: number, y: number, zoom: number, angle: number): void;
  resetCamera(): void;
  drawSprite(image: unknown, transform: RenderTransform, options?: SpriteDrawOptions): void;
  drawRect(
    x: number,
    y: number,
    width: number,
    height: number,
    transform: RenderTransform,
    style: ShapeDrawStyle,
  ): void;
  drawCircle(radius: number, transform: RenderTransform, style: ShapeDrawStyle): void;
  drawLine(x1: number, y1: number, x2: number, y2: number, style: ShapeDrawStyle): void;
  drawText(text: string, transform: RenderTransform, style: TextDrawStyle): void;
}

/** 入力バックエンドの抽象インターフェース */
export interface InputBackend {
  beginFrame(): void;
  endFrame(): void;
  isDown(key: string): boolean;
  isPressed(key: string): boolean;
  isReleased(key: string): boolean;
  readonly mouseX: number;
  readonly mouseY: number;
  isMouseDown(button?: number): boolean;
  isMousePressed(button?: number): boolean;
  isMouseReleased(button?: number): boolean;
  dispose(): void;
}

/** 音声再生オプション */
export interface AudioPlayOptions {
  volume?: number;
  loop?: boolean;
  /** 再生速度・音程倍率（1 が等速、0 より大きい値） */
  playbackRate?: number;
}

/** 音声バックエンドの抽象インターフェース */
export interface AudioBackend {
  play(key: string, options?: AudioPlayOptions): void;
  playBgm(key: string, options?: AudioPlayOptions): void;
  pauseBgm(): void;
  resumeBgm(): void;
  stopBgm(): void;
  setMasterVolume(volume: number): void;
  dispose(): void;
}

/** アセット読み込みマニフェスト（キーとパスの対応表） */
export type AssetManifest = Record<string, string>;

/** アセット管理バックエンドの抽象インターフェース */
export interface AssetBackend {
  load(manifest: AssetManifest): Promise<void>;
  loadImage(path: string): Promise<unknown>;
  loadAudio(path: string): Promise<unknown>;
  get<T = unknown>(key: string): T | undefined;
  has(key: string): boolean;
  clear(): void;
}

/** フレーム駆動用クロックの抽象インターフェース */
export interface ClockDriver {
  start(onTick: (timestampMs: number) => void): void;
  stop(): void;
  now(): number;
}

/** 実行環境ごとのバックエンド一式 */
export interface Platform {
  renderer: Renderer;
  input: InputBackend;
  audio: AudioBackend;
  assets: AssetBackend;
  clock: ClockDriver;
}

