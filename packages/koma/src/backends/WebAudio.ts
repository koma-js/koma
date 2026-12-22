import { warnOnce } from "../core/errors.js";
import type { AssetBackend, AudioBackend, AudioPlayOptions } from "../core/Platform.js";
import { clamp } from "../math/utils.js";

/**
 * Web Audio API を用いた音声バックエンド
 *
 * - 効果音（SE）の重ね再生と BGM のループ・切り替え管理を分離して提供する。
 * - ブラウザの Autoplay Policy 対策として、最初のユーザー操作時に AudioContext を自動アンロックする。
 */
export class WebAudio implements AudioBackend {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmGain: GainNode | null = null;
  private masterVolume = 1;
  private readonly assets?: AssetBackend;

  private readonly unlockHandler = (): void => {
    const context = this.ensureContext();
    if (context && context.state === "suspended") {
      void context.resume();
    }
  };

  constructor(assets?: AssetBackend) {
    this.assets = assets;
    if (typeof window !== "undefined") {
      window.addEventListener("pointerdown", this.unlockHandler, { passive: true });
      window.addEventListener("keydown", this.unlockHandler, { passive: true });
    }
  }

  /** AudioContext とマスターゲインを遅延初期化する */
  ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === "undefined") return null;

    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.masterVolume;
    this.masterGain.connect(this.ctx.destination);
    return this.ctx;
  }

  private resolveBuffer(key: string): AudioBuffer | undefined {
    const raw = this.assets?.get<unknown>(key);
    if (typeof AudioBuffer !== "undefined" && raw instanceof AudioBuffer) {
      return raw;
    }
    return undefined;
  }

  play(key: string, options: AudioPlayOptions = {}): void {
    const buffer = this.resolveBuffer(key);
    if (!buffer) {
      warnOnce(
        `audio:missing:${key}`,
        `音声 "${key}" が未ロードまたは見つからないため再生をスキップしました。`,
      );
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = options.loop ?? false;

    const gain = ctx.createGain();
    gain.gain.value = clamp(options.volume ?? 1, 0, 1);

    source.connect(gain);
    gain.connect(this.masterGain);
    source.start(0);
  }

  playBgm(key: string, options: AudioPlayOptions = {}): void {
    this.stopBgm();

    const buffer = this.resolveBuffer(key);
    if (!buffer) {
      warnOnce(
        `audio:missing:${key}`,
        `BGM "${key}" が未ロードまたは見つからないため再生をスキップしました。`,
      );
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = options.loop ?? true;

    const gain = ctx.createGain();
    gain.gain.value = clamp(options.volume ?? 1, 0, 1);

    source.connect(gain);
    gain.connect(this.masterGain);
    source.start(0);

    this.bgmSource = source;
    this.bgmGain = gain;
  }

  stopBgm(): void {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch {
        // 既に停止している場合は無視する
      }
      this.bgmSource.disconnect();
      this.bgmSource = null;
    }
    if (this.bgmGain) {
      this.bgmGain.disconnect();
      this.bgmGain = null;
    }
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = clamp(volume, 0, 1);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
    }
  }

  dispose(): void {
    this.stopBgm();
    if (typeof window !== "undefined") {
      window.removeEventListener("pointerdown", this.unlockHandler);
      window.removeEventListener("keydown", this.unlockHandler);
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

