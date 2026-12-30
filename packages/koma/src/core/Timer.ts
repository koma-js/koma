import { KomaError } from "./errors.js";
import { Node } from "./Node.js";
import { Signal } from "./Signal.js";

export interface TimerOptions {
  /** 発火までの待機時間（秒、0 より大きい値） */
  duration?: number;
  /** true の場合は発火後も繰り返し実行する（デフォルト false） */
  repeat?: boolean;
  /** シーン組み込み時に自動で計測開始するか（デフォルト true） */
  autostart?: boolean;
}

/**
 * 指定秒数の経過で `onTimeout` シグナルを発火するタイマーノード
 *
 * - 1回限りの遅延実行（`repeat: false`）と定期実行（`repeat: true`）の両方に対応する。
 * - `destroy()` されると自動で計測が停止し、ツリーから外れる。
 */
export class Timer extends Node {
  override readonly type: string = "Timer";

  /** 設定時間経過時に発火するシグナル */
  readonly onTimeout = new Signal<() => void>();

  duration: number;
  repeat: boolean;
  autostart: boolean;

  private _running = false;
  private _manualStateSet = false;
  private elapsed = 0;

  constructor(options: TimerOptions | number = {}) {
    super("Timer");
    const opts: TimerOptions = typeof options === "number" ? { duration: options } : options;
    const dur = opts.duration ?? 1;
    if (!Number.isFinite(dur) || dur <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `Timer の duration は 0 より大きい数値である必要があります: ${dur}`,
      );
    }
    this.duration = dur;
    this.repeat = opts.repeat ?? false;
    this.autostart = opts.autostart ?? true;
  }

  /** 現在計測中かどうか */
  get running(): boolean {
    return this._running;
  }

  /** 次の発火までの残り時間（秒） */
  get timeLeft(): number {
    return Math.max(0, this.duration - this.elapsed);
  }

  /** 経過時間をリセットして計測を開始する（`duration` を渡すと待機時間も更新する） */
  start(duration?: number): this {
    if (duration !== undefined) {
      if (!Number.isFinite(duration) || duration <= 0) {
        throw new KomaError(
          "INVALID_ARGUMENT",
          `Timer の duration は 0 より大きい数値である必要があります: ${duration}`,
        );
      }
      this.duration = duration;
    }
    this.elapsed = 0;
    this._running = true;
    this._manualStateSet = true;
    return this;
  }

  /** 計測を停止し経過時間をリセットする */
  stop(): this {
    this._running = false;
    this._manualStateSet = true;
    this.elapsed = 0;
    return this;
  }

  /** 経過時間を保持したまま一時停止する */
  pause(): this {
    this._running = false;
    this._manualStateSet = true;
    return this;
  }

  /** 一時停止中の計測を再開する */
  resume(): this {
    this._running = true;
    this._manualStateSet = true;
    return this;
  }

  protected override ready(): void {
    if (this.autostart && !this._manualStateSet) {
      this._running = true;
    }
  }

  protected override update(dt: number): void {
    if (!this._running) return;
    if (!Number.isFinite(this.duration) || this.duration <= 0) return;

    this.elapsed += dt;
    if (this.repeat) {
      while (this.elapsed >= this.duration) {
        this.elapsed -= this.duration;
        this.onTimeout.emit();
        if (!this._running || this.isDestroyed) break;
      }
    } else if (this.elapsed >= this.duration) {
      this._running = false;
      this.elapsed = 0;
      this.onTimeout.emit();
    }
  }
}
