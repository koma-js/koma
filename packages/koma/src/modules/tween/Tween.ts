import { KomaError } from "../../core/errors.js";
import { Node } from "../../core/Node.js";
import { Signal } from "../../core/Signal.js";
import { Easing, type EasingFunction } from "../../math/easing.js";
import { clamp, lerp } from "../../math/utils.js";

/** 補間対象にできる数値プロパティのマップ */
export type TweenProps<T extends object> = {
  [K in keyof T as T[K] extends number ? K : never]?: number;
};

export interface TweenToOptions {
  /** イージング関数（デフォルトは `Easing.linear`） */
  ease?: EasingFunction;
  /** true にすると目標値到達後に元の値へ戻る（往復） */
  yoyo?: boolean;
}

interface TweenStep {
  reset(): void;
  /** 指定 dt を進め、ステップが完了したら残りの未使用 dt（>= 0）を返す。未完了なら null */
  tick(dt: number): number | null;
}

/** 単一ターゲットのプロパティ補間ステップ */
class ToStep<T extends object> implements TweenStep {
  private elapsed = 0;
  private initialized = false;
  private startValues: Array<[keyof T, number, number]> = [];
  private readonly ease: EasingFunction;
  private readonly yoyo: boolean;

  constructor(
    private readonly target: T,
    private readonly props: TweenProps<T>,
    private readonly duration: number,
    options: TweenToOptions = {},
  ) {
    if (duration < 0 || !Number.isFinite(duration)) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `Tween.to の duration は 0 以上の有限数である必要があります: ${duration}`,
      );
    }
    this.ease = options.ease ?? Easing.linear;
    this.yoyo = options.yoyo ?? false;
  }

  reset(): void {
    this.elapsed = 0;
    this.initialized = false;
    this.startValues = [];
  }

  private captureStartValues(): void {
    this.initialized = true;
    this.startValues = [];
    for (const [key, endVal] of Object.entries(this.props) as Array<[keyof T, number | undefined]>) {
      if (endVal === undefined) continue;
      const current = this.target[key];
      if (typeof current !== "number" || !Number.isFinite(current)) {
        throw new KomaError(
          "INVALID_ARGUMENT",
          `Tween の補間対象プロパティ "${String(key)}" が数値ではありません。`,
        );
      }
      this.startValues.push([key, current, endVal]);
    }
  }

  private applyProgress(rawProgress: number): void {
    const progress = clamp(rawProgress, 0, 1);
    const eased = this.ease(progress);
    for (const [key, start, end] of this.startValues) {
      (this.target[key] as number) = lerp(start, end, eased);
    }
  }

  tick(dt: number): number | null {
    if (!this.initialized) {
      this.captureStartValues();
    }

    if (this.duration === 0) {
      this.applyProgress(this.yoyo ? 0 : 1);
      return dt;
    }

    const totalDuration = this.yoyo ? this.duration * 2 : this.duration;
    this.elapsed += dt;

    if (this.elapsed < totalDuration) {
      const ratio = this.elapsed / this.duration;
      const progress = this.yoyo && ratio > 1 ? 2 - ratio : ratio;
      this.applyProgress(progress);
      return null;
    }

    const leftover = this.elapsed - totalDuration;
    this.applyProgress(this.yoyo ? 0 : 1);
    return leftover;
  }
}

/** 指定秒数の待機ステップ */
class WaitStep implements TweenStep {
  private elapsed = 0;

  constructor(private readonly duration: number) {
    if (duration < 0 || !Number.isFinite(duration)) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `Tween.wait の duration は 0 以上の有限数である必要があります: ${duration}`,
      );
    }
  }

  reset(): void {
    this.elapsed = 0;
  }

  tick(dt: number): number | null {
    this.elapsed += dt;
    if (this.elapsed < this.duration) {
      return null;
    }
    return this.elapsed - this.duration;
  }
}

/** 即時コールバック実行ステップ */
class CallStep implements TweenStep {
  private executed = false;

  constructor(private readonly fn: () => void) {}

  reset(): void {
    this.executed = false;
  }

  tick(dt: number): number | null {
    if (!this.executed) {
      this.executed = true;
      this.fn();
    }
    return dt;
  }
}

/** 複数ステップを同時に進める並列ステップ */
class ParallelStep implements TweenStep {
  private doneFlags: boolean[] = [];

  constructor(private readonly steps: TweenStep[]) {
    this.doneFlags = steps.map(() => false);
  }

  reset(): void {
    this.doneFlags = this.steps.map(() => false);
    for (const step of this.steps) {
      step.reset();
    }
  }

  tick(dt: number): number | null {
    let allDone = true;
    let minLeftover = dt;

    for (let i = 0; i < this.steps.length; i++) {
      if (this.doneFlags[i]) continue;
      const leftover = this.steps[i]!.tick(dt);
      if (leftover === null) {
        allDone = false;
      } else {
        this.doneFlags[i] = true;
        if (leftover < minLeftover) {
          minLeftover = leftover;
        }
      }
    }

    return allDone ? minLeftover : null;
  }
}

/**
 * `parallel()` 内で並列ステップを組み立てるためのビルダー
 */
export class TweenBuilder {
  /** @internal */
  readonly _steps: TweenStep[] = [];

  /** 指定プロパティを目標値へ補間するステップを追加する */
  to<T extends object>(
    target: T,
    props: TweenProps<T>,
    duration: number,
    options?: TweenToOptions,
  ): this {
    this._steps.push(new ToStep(target, props, duration, options));
    return this;
  }

  /** 指定秒数だけ待機するステップを追加する */
  wait(duration: number): this {
    this._steps.push(new WaitStep(duration));
    return this;
  }

  /** コールバック関数を実行するステップを追加する */
  call(fn: () => void): this {
    this._steps.push(new CallStep(fn));
    return this;
  }
}

/**
 * プロパティ補間アニメーションを管理するノード
 *
 * - `Node` を継承しているため、親ノードが `destroy()` されると自動で破棄される。
 * - `.to()` / `.wait()` / `.call()` をチェーンすると順番に再生され、`.parallel()` で同時実行もできる。
 */
export class Tween extends Node {
  override readonly type: string = "Tween";

  /** すべてのステップ（および繰り返し）が完了したときに発火する */
  readonly onComplete = new Signal<() => void>();

  private readonly steps: TweenStep[] = [];
  private currentIndex = 0;
  private repeatCount = 0;
  private remainingRepeats = 0;
  private playing = true;
  private completed = false;

  constructor(name: string = "Tween") {
    super(name);
  }

  /** 現在再生中（一時停止や完了でない）かどうか */
  get isPlaying(): boolean {
    return this.playing && !this.completed && this.steps.length > 0;
  }

  /** 再生が完了しているかどうか */
  get isCompleted(): boolean {
    return this.completed;
  }

  /** 指定プロパティを目標値へ補間するステップを末尾に追加する */
  to<T extends object>(
    target: T,
    props: TweenProps<T>,
    duration: number,
    options?: TweenToOptions,
  ): this {
    this.steps.push(new ToStep(target, props, duration, options));
    this.completed = false;
    return this;
  }

  /** 指定秒数だけ待機するステップを末尾に追加する */
  wait(duration: number): this {
    this.steps.push(new WaitStep(duration));
    this.completed = false;
    return this;
  }

  /** 任意のコールバックを実行するステップを末尾に追加する */
  call(fn: () => void): this {
    this.steps.push(new CallStep(fn));
    this.completed = false;
    return this;
  }

  /**
   * 複数の補間・待機ステップを同時に実行する並列グループを追加する
   */
  parallel(build: (group: TweenBuilder) => void): this {
    const builder = new TweenBuilder();
    build(builder);
    if (builder._steps.length > 0) {
      this.steps.push(new ParallelStep(builder._steps));
      this.completed = false;
    }
    return this;
  }

  /**
   * 追加の繰り返し回数を設定する（`0` で 1 回のみ再生、`1` で 2 回再生、`-1` で無限ループ）
   */
  repeat(count: number): this {
    if (!Number.isInteger(count) || count < -1) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `Tween.repeat の count は -1 以上の整数である必要があります: ${count}`,
      );
    }
    this.repeatCount = count;
    this.remainingRepeats = count;
    return this;
  }

  /** 一時停止する */
  pause(): this {
    this.playing = false;
    return this;
  }

  /** 一時停止から再開する */
  resume(): this {
    this.playing = true;
    return this;
  }

  /** 再生を停止して先頭状態へリセットする */
  stop(): this {
    this.playing = false;
    this.resetSteps();
    return this;
  }

  /** 最初から再生し直す */
  restart(): this {
    this.resetSteps();
    this.remainingRepeats = this.repeatCount;
    this.completed = false;
    this.playing = true;
    return this;
  }

  private resetSteps(): void {
    this.currentIndex = 0;
    for (const step of this.steps) {
      step.reset();
    }
  }

  protected override update(dt: number): void {
    if (!this.playing || this.completed || this.steps.length === 0) return;

    let remainingDt = dt;
    while (remainingDt >= 0 && this.currentIndex < this.steps.length) {
      const step = this.steps[this.currentIndex]!;
      const leftover = step.tick(remainingDt);
      if (leftover === null) {
        return;
      }

      this.currentIndex++;
      remainingDt = leftover;

      // 全ステップ完了時の繰り返し判定
      if (this.currentIndex >= this.steps.length) {
        if (this.remainingRepeats === -1 || this.remainingRepeats > 0) {
          if (this.remainingRepeats > 0) {
            this.remainingRepeats--;
          }
          this.resetSteps();
          if (remainingDt === 0) {
            return;
          }
        } else {
          this.completed = true;
          this.playing = false;
          this.onComplete.emit();
          return;
        }
      }
    }
  }
}

