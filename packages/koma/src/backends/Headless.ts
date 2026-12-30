import type {
  AssetBackend,
  AssetManifest,
  AudioBackend,
  AudioPlayOptions,
  ClockDriver,
  InputBackend,
  Platform,
  Renderer,
  RenderTransform,
  ShapeDrawStyle,
  SpriteDrawOptions,
  TextDrawStyle,
} from "../core/Platform.js";
import type { Color } from "../math/Color.js";

/**
 * フレーム単位のキー・マウス状態（Down / Pressed / Released）を管理する共通ヘルパー
 *
 * `HeadlessInput` と `DOMInput` の双方で同じフレーム遷移ロジックを共有する。
 */
export class InputStateTracker {
  private readonly currentDown = new Set<string>();
  private readonly prevDown = new Set<string>();
  private readonly pendingDown = new Set<string>();
  private readonly pendingUp = new Set<string>();

  private readonly currentMouseDown = new Set<number>();
  private readonly prevMouseDown = new Set<number>();
  private readonly pendingMouseDown = new Set<number>();
  private readonly pendingMouseUp = new Set<number>();

  mouseX = 0;
  mouseY = 0;

  pressKey(key: string): void {
    this.pendingDown.add(key);
    this.pendingUp.delete(key);
  }

  releaseKey(key: string): void {
    this.pendingUp.add(key);
    this.pendingDown.delete(key);
  }

  pressMouse(button: number = 0): void {
    this.pendingMouseDown.add(button);
    this.pendingMouseUp.delete(button);
  }

  releaseMouse(button: number = 0): void {
    this.pendingMouseUp.add(button);
    this.pendingMouseDown.delete(button);
  }

  /** すべての押下状態をリセットする（フォーカス喪失時などに使用） */
  resetAll(): void {
    this.currentDown.clear();
    this.prevDown.clear();
    this.pendingDown.clear();
    this.pendingUp.clear();
    this.currentMouseDown.clear();
    this.prevMouseDown.clear();
    this.pendingMouseDown.clear();
    this.pendingMouseUp.clear();
  }

  /** フレーム開始時に保留中の入力イベントを現在状態へ反映する */
  beginFrame(): void {
    for (const key of this.pendingDown) {
      this.currentDown.add(key);
    }
    for (const key of this.pendingUp) {
      this.currentDown.delete(key);
    }
    this.pendingDown.clear();
    this.pendingUp.clear();

    for (const btn of this.pendingMouseDown) {
      this.currentMouseDown.add(btn);
    }
    for (const btn of this.pendingMouseUp) {
      this.currentMouseDown.delete(btn);
    }
    this.pendingMouseDown.clear();
    this.pendingMouseUp.clear();
  }

  /** フレーム終了時に現在状態を前フレーム状態として記録する */
  endFrame(): void {
    this.prevDown.clear();
    for (const key of this.currentDown) {
      this.prevDown.add(key);
    }
    this.prevMouseDown.clear();
    for (const btn of this.currentMouseDown) {
      this.prevMouseDown.add(btn);
    }
  }

  isDown(key: string): boolean {
    return this.currentDown.has(key);
  }

  isPressed(key: string): boolean {
    return this.currentDown.has(key) && !this.prevDown.has(key);
  }

  isReleased(key: string): boolean {
    return !this.currentDown.has(key) && this.prevDown.has(key);
  }

  isMouseDown(button: number = 0): boolean {
    return this.currentMouseDown.has(button);
  }

  isMousePressed(button: number = 0): boolean {
    return this.currentMouseDown.has(button) && !this.prevMouseDown.has(button);
  }

  isMouseReleased(button: number = 0): boolean {
    return !this.currentMouseDown.has(button) && this.prevMouseDown.has(button);
  }
}

export interface HeadlessDrawCall {
  type: string;
  args: unknown[];
}

/** 描画コマンドを配列に記録するヘッドレス描画バックエンド */
export class HeadlessRenderer implements Renderer {
  readonly drawCalls: HeadlessDrawCall[] = [];

  constructor(
    public readonly width: number = 800,
    public readonly height: number = 600,
  ) {}

  clearLog(): void {
    this.drawCalls.length = 0;
  }

  beginFrame(clearColor: Color | string): void {
    this.drawCalls.push({ type: "beginFrame", args: [clearColor] });
  }

  endFrame(): void {
    this.drawCalls.push({ type: "endFrame", args: [] });
  }

  setCamera(x: number, y: number, zoom: number, angle: number): void {
    this.drawCalls.push({ type: "setCamera", args: [x, y, zoom, angle] });
  }

  resetCamera(): void {
    this.drawCalls.push({ type: "resetCamera", args: [] });
  }

  drawSprite(image: unknown, transform: RenderTransform, options?: SpriteDrawOptions): void {
    this.drawCalls.push({ type: "drawSprite", args: [image, transform, options] });
  }

  drawRect(
    x: number,
    y: number,
    width: number,
    height: number,
    transform: RenderTransform,
    style: ShapeDrawStyle,
  ): void {
    this.drawCalls.push({ type: "drawRect", args: [x, y, width, height, transform, style] });
  }

  drawCircle(radius: number, transform: RenderTransform, style: ShapeDrawStyle): void {
    this.drawCalls.push({ type: "drawCircle", args: [radius, transform, style] });
  }

  drawLine(x1: number, y1: number, x2: number, y2: number, style: ShapeDrawStyle): void {
    this.drawCalls.push({ type: "drawLine", args: [x1, y1, x2, y2, style] });
  }

  drawText(text: string, transform: RenderTransform, style: TextDrawStyle): void {
    this.drawCalls.push({ type: "drawText", args: [text, transform, style] });
  }
}

/** テスト用の仮想入力を注入できるヘッドレス入力バックエンド */
export class HeadlessInput implements InputBackend {
  private readonly tracker = new InputStateTracker();

  pressKey(key: string): void {
    this.tracker.pressKey(key);
  }

  releaseKey(key: string): void {
    this.tracker.releaseKey(key);
  }

  setMousePosition(x: number, y: number): void {
    this.tracker.mouseX = x;
    this.tracker.mouseY = y;
  }

  pressMouse(button: number = 0): void {
    this.tracker.pressMouse(button);
  }

  releaseMouse(button: number = 0): void {
    this.tracker.releaseMouse(button);
  }

  beginFrame(): void {
    this.tracker.beginFrame();
  }

  endFrame(): void {
    this.tracker.endFrame();
  }

  isDown(key: string): boolean {
    return this.tracker.isDown(key);
  }

  isPressed(key: string): boolean {
    return this.tracker.isPressed(key);
  }

  isReleased(key: string): boolean {
    return this.tracker.isReleased(key);
  }

  get mouseX(): number {
    return this.tracker.mouseX;
  }

  get mouseY(): number {
    return this.tracker.mouseY;
  }

  isMouseDown(button: number = 0): boolean {
    return this.tracker.isMouseDown(button);
  }

  isMousePressed(button: number = 0): boolean {
    return this.tracker.isMousePressed(button);
  }

  isMouseReleased(button: number = 0): boolean {
    return this.tracker.isMouseReleased(button);
  }

  dispose(): void {
    this.tracker.resetAll();
  }
}

/** 再生履歴を記録するヘッドレス音声バックエンド */
export class HeadlessAudio implements AudioBackend {
  readonly playedSounds: Array<{ key: string; options?: AudioPlayOptions }> = [];
  currentBgm: string | null = null;
  bgmPaused = false;
  masterVolume = 1;

  play(key: string, options?: AudioPlayOptions): void {
    this.playedSounds.push({ key, options });
  }

  playBgm(key: string, _options?: AudioPlayOptions): void {
    this.currentBgm = key;
    this.bgmPaused = false;
  }

  pauseBgm(): void {
    if (this.currentBgm) {
      this.bgmPaused = true;
    }
  }

  resumeBgm(): void {
    if (this.currentBgm) {
      this.bgmPaused = false;
    }
  }

  stopBgm(): void {
    this.currentBgm = null;
    this.bgmPaused = false;
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = volume;
  }

  dispose(): void {
    this.playedSounds.length = 0;
    this.currentBgm = null;
    this.bgmPaused = false;
  }
}

/** メモリ上にアセットを保持するヘッドレスアセットバックエンド */
export class HeadlessAssets implements AssetBackend {
  private readonly store = new Map<string, unknown>();

  /** テスト用にアセットを直接登録する */
  register(key: string, asset: unknown): void {
    this.store.set(key, asset);
  }

  async load(manifest: AssetManifest): Promise<void> {
    for (const [key, path] of Object.entries(manifest)) {
      if (!this.store.has(key)) {
        this.store.set(key, { path });
      }
    }
  }

  async loadImage(path: string): Promise<unknown> {
    if (!this.store.has(path)) {
      this.store.set(path, { path, kind: "image" });
    }
    return this.store.get(path);
  }

  async loadAudio(path: string): Promise<unknown> {
    if (!this.store.has(path)) {
      this.store.set(path, { path, kind: "audio" });
    }
    return this.store.get(path);
  }

  get<T = unknown>(key: string): T | undefined {
    return this.store.get(key) as T | undefined;
  }

  has(key: string): boolean {
    return this.store.has(key);
  }

  clear(): void {
    this.store.clear();
  }
}

/** 手動で時刻を進められるヘッドレスクロック */
export class HeadlessClock implements ClockDriver {
  private currentTimeMs = 0;
  private tickCallback: ((timestampMs: number) => void) | null = null;

  start(onTick: (timestampMs: number) => void): void {
    this.tickCallback = onTick;
    onTick(this.currentTimeMs);
  }

  stop(): void {
    this.tickCallback = null;
  }

  now(): number {
    return this.currentTimeMs;
  }

  /** 指定ミリ秒だけ仮想時間を進めてティックを発火する */
  advance(deltaMs: number): void {
    this.currentTimeMs += deltaMs;
    this.tickCallback?.(this.currentTimeMs);
  }
}

export interface HeadlessPlatform extends Platform {
  renderer: HeadlessRenderer;
  input: HeadlessInput;
  audio: HeadlessAudio;
  assets: HeadlessAssets;
  clock: HeadlessClock;
}

/**
 * テスト・Node.js 実行向けのヘッドレス Platform 一式を生成する
 */
export function createHeadlessPlatform(
  width: number = 800,
  height: number = 600,
): HeadlessPlatform {
  return {
    renderer: new HeadlessRenderer(width, height),
    input: new HeadlessInput(),
    audio: new HeadlessAudio(),
    assets: new HeadlessAssets(),
    clock: new HeadlessClock(),
  };
}

