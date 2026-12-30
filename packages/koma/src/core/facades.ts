import { KomaError } from "./errors.js";
import type {
  AssetBackend,
  AssetManifest,
  AudioBackend,
  AudioPlayOptions,
  InputBackend,
} from "./Platform.js";

/** 現在アクティブな Game が保持するバックエンド参照を解決するためのコンテキスト */
export interface ActivePlatformProvider {
  readonly input: InputBackend;
  readonly audio: AudioBackend;
  readonly assets: AssetBackend;
  readonly reportError?: (error: KomaError | Error) => void;
}

let activeProvider: ActivePlatformProvider | null = null;

/** @internal */
export function setActivePlatformProvider(provider: ActivePlatformProvider | null): void {
  activeProvider = provider;
}

/** @internal 非同期エラー等をアクティブな Game の onError（未登録時は console.error）へ通知する */
export function reportActiveError(error: KomaError | Error): void {
  if (activeProvider?.reportError) {
    activeProvider.reportError(error);
    return;
  }
  console.error(error.message);
}

function requireProvider(): ActivePlatformProvider {
  if (!activeProvider) {
    throw new KomaError(
      "NO_ACTIVE_GAME",
      "アクティブな Game インスタンスがありません。先に `new Game()` を生成してください。",
    );
  }
  return activeProvider;
}

/**
 * 統一入力ファサード（`import { input } from "koma"`）
 */
export const input = {
  isDown(key: string): boolean {
    return requireProvider().input.isDown(key);
  },
  isPressed(key: string): boolean {
    return requireProvider().input.isPressed(key);
  },
  isReleased(key: string): boolean {
    return requireProvider().input.isReleased(key);
  },
  get mouseX(): number {
    return requireProvider().input.mouseX;
  },
  get mouseY(): number {
    return requireProvider().input.mouseY;
  },
  isMouseDown(button?: number): boolean {
    return requireProvider().input.isMouseDown(button);
  },
  isMousePressed(button?: number): boolean {
    return requireProvider().input.isMousePressed(button);
  },
  isMouseReleased(button?: number): boolean {
    return requireProvider().input.isMouseReleased(button);
  },
};

/**
 * 統一音声ファサード（`import { audio } from "koma"`）
 */
export const audio = {
  play(key: string, options?: AudioPlayOptions): void {
    requireProvider().audio.play(key, options);
  },
  playBgm(key: string, options?: AudioPlayOptions): void {
    requireProvider().audio.playBgm(key, options);
  },
  pauseBgm(): void {
    requireProvider().audio.pauseBgm();
  },
  resumeBgm(): void {
    requireProvider().audio.resumeBgm();
  },
  stopBgm(): void {
    requireProvider().audio.stopBgm();
  },
  setMasterVolume(volume: number): void {
    requireProvider().audio.setMasterVolume(volume);
  },
};

/**
 * 統一アセットファサード（`import { assets } from "koma"`）
 */
export const assets = {
  load(manifest: AssetManifest): Promise<void> {
    return requireProvider().assets.load(manifest);
  },
  loadImage(path: string): Promise<unknown> {
    return requireProvider().assets.loadImage(path);
  },
  loadAudio(path: string): Promise<unknown> {
    return requireProvider().assets.loadAudio(path);
  },
  get<T = unknown>(key: string): T | undefined {
    return requireProvider().assets.get<T>(key);
  },
  has(key: string): boolean {
    return requireProvider().assets.has(key);
  },
};

