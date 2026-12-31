import { KomaError } from "../core/errors.js";
import type { AssetBackend, AssetManifest, ClockDriver, Platform } from "../core/Platform.js";
import { Canvas2DRenderer } from "./Canvas2DRenderer.js";
import { DOMInput } from "./DOMInput.js";
import { WebAudio } from "./WebAudio.js";

const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".aac", ".flac", ".webm"]);

function isAudioPath(path: string): boolean {
  const lower = path.toLowerCase();
  if (lower.startsWith("data:audio/")) return true;
  const cleanPath = lower.split("?")[0] ?? "";
  for (const ext of AUDIO_EXTENSIONS) {
    if (cleanPath.endsWith(ext)) return true;
  }
  return false;
}

/** ブラウザ環境向けアセット管理バックエンド（Image / AudioBuffer の読み込みとキャッシュ） */
export class BrowserAssets implements AssetBackend {
  private readonly store = new Map<string, unknown>();
  private getAudioContext?: () => AudioContext | null;

  /** WebAudio の AudioContext 取得関数を紐づける（音声デコード用） */
  setAudioContextProvider(provider: () => AudioContext | null): void {
    this.getAudioContext = provider;
  }

  async load(manifest: AssetManifest): Promise<void> {
    const entries = Object.entries(manifest);
    await Promise.all(
      entries.map(async ([key, path]) => {
        const asset =
          isAudioPath(path) || isAudioPath(key)
            ? await this.loadAudio(path)
            : await this.loadImage(path);
        this.store.set(key, asset);
      }),
    );
  }

  async loadImage(path: string): Promise<HTMLImageElement> {
    const cached = this.store.get(path);
    if (cached) return cached as HTMLImageElement;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new KomaError("ASSET_LOAD_FAILED", `画像の読み込みに失敗しました: "${path}"`));
      element.src = path;
    });
    this.store.set(path, img);
    return img;
  }

  async loadAudio(path: string): Promise<AudioBuffer> {
    const cached = this.store.get(path);
    if (cached) return cached as AudioBuffer;

    const response = await fetch(path);
    if (!response.ok) {
      throw new KomaError(
        "ASSET_LOAD_FAILED",
        `音声ファイルの読み込みに失敗しました (${response.status}): "${path}"`,
      );
    }
    const arrayBuffer = await response.arrayBuffer();
    const ctx = this.getAudioContext?.();
    if (!ctx) {
      throw new KomaError(
        "AUDIO_DECODE_FAILED",
        `音声をデコードするための AudioContext が利用できません: "${path}"`,
      );
    }
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    this.store.set(path, audioBuffer);
    return audioBuffer;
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

/** `requestAnimationFrame` を用いたブラウザ用クロックドライバ */
export class BrowserClock implements ClockDriver {
  private rafId: number | null = null;
  private running = false;

  start(onTick: (timestampMs: number) => void): void {
    if (this.running) return;
    this.running = true;

    const frame = (timestampMs: number): void => {
      if (!this.running) return;
      onTick(timestampMs);
      if (this.running) {
        this.rafId = requestAnimationFrame(frame);
      }
    };
    this.rafId = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  now(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  }
}

export interface BrowserPlatformOptions {
  width?: number;
  height?: number;
  canvas?: HTMLCanvasElement;
}

/**
 * ブラウザ実行用の Platform 一式（Canvas2DRenderer / DOMInput / WebAudio / BrowserAssets / BrowserClock）を生成する
 */
export function createBrowserPlatform(options: BrowserPlatformOptions = {}): Platform {
  const width = options.width ?? 800;
  const height = options.height ?? 600;

  let canvas = options.canvas;
  if (!canvas) {
    canvas = document.createElement("canvas");
    document.body.appendChild(canvas);
  }

  const renderer = new Canvas2DRenderer(canvas, width, height);
  const input = new DOMInput(canvas, width, height);
  const assets = new BrowserAssets();
  const audio = new WebAudio(assets);
  assets.setAudioContextProvider(() => audio.ensureContext());
  const clock = new BrowserClock();

  return { renderer, input, audio, assets, clock };
}

