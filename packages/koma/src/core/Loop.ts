import type { ClockDriver } from "./Platform.js";

export interface LoopCallbacks {
  onFixedUpdate: (fixedDt: number) => void;
  onUpdate: (dt: number) => void;
  onAfterUpdate: () => void;
  onRender: () => void;
}

export interface LoopOptions {
  /** 固定更新間隔（秒）。デフォルトは 1 / 60 秒 */
  fixedDeltaTime?: number;
  /** 1フレームあたりの最大経過時間（秒）。極端な dt による壁すり抜けを防ぐ */
  maxDeltaTime?: number;
}

/**
 * ゲームループの時間制御・ステップ実行を担当するクラス
 */
export class Loop {
  readonly fixedDeltaTime: number;
  readonly maxDeltaTime: number;

  private readonly clock: ClockDriver;
  private readonly callbacks: LoopCallbacks;
  private running = false;
  private accumulator = 0;
  private lastTimestampMs: number | null = null;

  constructor(clock: ClockDriver, callbacks: LoopCallbacks, options: LoopOptions = {}) {
    this.clock = clock;
    this.callbacks = callbacks;
    this.fixedDeltaTime = options.fixedDeltaTime ?? 1 / 60;
    this.maxDeltaTime = options.maxDeltaTime ?? 0.1;
  }

  /** ループが自動実行中かどうか */
  get isRunning(): boolean {
    return this.running;
  }

  /** クロックによる自動ループを開始する */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestampMs = null;

    this.clock.start((timestampMs) => {
      if (!this.running) return;
      if (this.lastTimestampMs === null) {
        this.lastTimestampMs = timestampMs;
        return;
      }
      const rawDt = Math.max(0, (timestampMs - this.lastTimestampMs) / 1000);
      this.lastTimestampMs = timestampMs;
      this.step(rawDt);
    });
  }

  /** 自動ループを停止する */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.lastTimestampMs = null;
    this.clock.stop();
  }

  /**
   * 1フレーム分の更新と描画を手動で進める（ヘッドレス・テスト実行でも使用）
   */
  step(rawDt: number): void {
    const dt = Math.min(Math.max(0, rawDt), this.maxDeltaTime);

    this.accumulator += dt;
    while (this.accumulator >= this.fixedDeltaTime) {
      this.callbacks.onFixedUpdate(this.fixedDeltaTime);
      this.accumulator -= this.fixedDeltaTime;
    }

    this.callbacks.onUpdate(dt);
    this.callbacks.onAfterUpdate();
    this.callbacks.onRender();
  }
}

