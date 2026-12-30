import { KomaError } from "../core/errors.js";
import type { Renderer } from "../core/Platform.js";
import { Signal } from "../core/Signal.js";
import { ImageSourceResolver } from "./imageResolver.js";
import { Node2D } from "./Node2D.js";
import type { SpriteOptions } from "./Sprite.js";

/** スプライトシート上の 1 アニメーション定義 */
export interface SpriteAnimation {
  /** スプライトシート上のフレーム番号配列（0 始まり、左上から右方向・下方向順） */
  frames: readonly number[];
  /** 1 秒あたりのコマ数（デフォルト 10） */
  fps?: number;
  /** ループ再生するか（デフォルト true） */
  loop?: boolean;
}

export interface AnimatedSpriteOptions extends SpriteOptions {
  /** 1 コマの幅（px、1 以上） */
  frameWidth: number;
  /** 1 コマの高さ（px、1 以上） */
  frameHeight: number;
  /** スプライトシートの横方向コマ数（未指定時は画像幅から自動算出） */
  columns?: number;
  /** アニメーション名 → 定義のマップ */
  animations?: Record<string, SpriteAnimation>;
  /** 初期再生するアニメーション名 */
  initialAnimation?: string;
}

/**
 * スプライトシート画像をフレーム分割してコマ送り再生する 2D ノード
 */
export class AnimatedSprite extends Node2D {
  override readonly type: string = "AnimatedSprite";

  /** 非ループアニメーションが末尾まで再生し終えたときに発火する */
  readonly onFinished = new Signal<(name: string) => void>();

  source: string | unknown;
  frameWidth: number;
  frameHeight: number;
  columns?: number;
  width?: number;
  height?: number;
  anchorX: number;
  anchorY: number;
  alpha: number;
  flipX: boolean;
  flipY: boolean;
  animations: Record<string, SpriteAnimation>;

  private _currentAnimation: string | null = null;
  private _currentFrameIndex = 0;
  private _playing = false;
  private elapsed = 0;
  private readonly imageResolver = new ImageSourceResolver();

  constructor(source: string | unknown, options: AnimatedSpriteOptions) {
    super();
    if (!Number.isFinite(options.frameWidth) || options.frameWidth <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `AnimatedSprite の frameWidth は 0 より大きい値である必要があります: ${options.frameWidth}`,
      );
    }
    if (!Number.isFinite(options.frameHeight) || options.frameHeight <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `AnimatedSprite の frameHeight は 0 より大きい値である必要があります: ${options.frameHeight}`,
      );
    }

    this.source = source;
    this.frameWidth = options.frameWidth;
    this.frameHeight = options.frameHeight;
    this.columns = options.columns;
    this.width = options.width;
    this.height = options.height;
    this.anchorX = options.anchorX ?? 0.5;
    this.anchorY = options.anchorY ?? 0.5;
    this.alpha = options.alpha ?? 1;
    this.flipX = options.flipX ?? false;
    this.flipY = options.flipY ?? false;
    this.animations = {};

    if (options.animations) {
      for (const [name, anim] of Object.entries(options.animations)) {
        this.addAnimation(name, anim);
      }
    }

    if (options.initialAnimation) {
      this.play(options.initialAnimation);
    }
  }

  /** 現在再生中（または選択中）のアニメーション名 */
  get currentAnimation(): string | null {
    return this._currentAnimation;
  }

  /** 再生中アニメーション内の現在インデックス */
  get currentFrameIndex(): number {
    return this._currentFrameIndex;
  }

  /** 現在表示中のスプライトシート上のフレーム番号 */
  get currentFrame(): number {
    if (!this._currentAnimation) return 0;
    const anim = this.animations[this._currentAnimation];
    if (!anim || anim.frames.length === 0) return 0;
    return anim.frames[this._currentFrameIndex] ?? 0;
  }

  /** アニメーション再生中かどうか */
  get playing(): boolean {
    return this._playing;
  }

  /** アニメーションを登録・更新する */
  addAnimation(name: string, anim: SpriteAnimation): this {
    this.animations[name] = {
      frames: [...anim.frames],
      fps: anim.fps ?? 10,
      loop: anim.loop ?? true,
    };
    return this;
  }

  /** 指定したアニメーションを再生する */
  play(name: string, options: { restart?: boolean } = {}): this {
    const anim = this.animations[name];
    if (!anim) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `AnimatedSprite にアニメーション "${name}" が定義されていません。`,
      );
    }
    if (this._currentAnimation !== name || options.restart) {
      this._currentAnimation = name;
      this._currentFrameIndex = 0;
      this.elapsed = 0;
    }
    this._playing = true;
    return this;
  }

  /** 再生を停止して先頭フレームに戻す */
  stop(): this {
    this._playing = false;
    this._currentFrameIndex = 0;
    this.elapsed = 0;
    return this;
  }

  /** 現在のフレームを保持したまま一時停止する */
  pause(): this {
    this._playing = false;
    return this;
  }

  /** 一時停止中のアニメーションを再開する */
  resume(): this {
    if (this._currentAnimation) {
      this._playing = true;
    }
    return this;
  }

  protected override update(dt: number): void {
    if (!this._playing || !this._currentAnimation) return;
    const anim = this.animations[this._currentAnimation];
    if (!anim || anim.frames.length === 0) return;

    const fps = anim.fps ?? 10;
    if (!Number.isFinite(fps) || fps <= 0) return;
    const frameDuration = 1 / fps;

    this.elapsed += dt;
    while (this.elapsed >= frameDuration) {
      this.elapsed -= frameDuration;
      if (this._currentFrameIndex + 1 < anim.frames.length) {
        this._currentFrameIndex++;
      } else if (anim.loop ?? true) {
        this._currentFrameIndex = 0;
      } else {
        this._playing = false;
        this.elapsed = 0;
        this.onFinished.emit(this._currentAnimation);
        break;
      }
    }
  }

  protected override render(renderer: Renderer): void {
    const image = this.imageResolver.resolve(this.source, "アニメーションスプライト画像");
    if (image === undefined) return;

    const imgWidth =
      typeof (image as { width?: unknown }).width === "number"
        ? (image as { width: number }).width
        : 0;
    const cols =
      this.columns && this.columns > 0
        ? this.columns
        : imgWidth > 0
          ? Math.max(1, Math.floor(imgWidth / this.frameWidth))
          : 1;

    const frame = Math.max(0, this.currentFrame);
    const col = frame % cols;
    const row = Math.floor(frame / cols);

    renderer.drawSprite(image, this.getWorldTransform(), {
      width: this.width ?? this.frameWidth,
      height: this.height ?? this.frameHeight,
      anchorX: this.anchorX,
      anchorY: this.anchorY,
      alpha: this.alpha,
      flipX: this.flipX,
      flipY: this.flipY,
      srcX: col * this.frameWidth,
      srcY: row * this.frameHeight,
      srcW: this.frameWidth,
      srcH: this.frameHeight,
    });
  }
}
