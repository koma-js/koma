import { Color } from "../math/Color.js";
import { KomaError } from "./errors.js";
import { type ActivePlatformProvider, setActivePlatformProvider } from "./facades.js";
import { Loop } from "./Loop.js";
import type {
  AssetBackend,
  AudioBackend,
  ClockDriver,
  InputBackend,
  Platform,
  Renderer,
} from "./Platform.js";
import type { Scene } from "./Scene.js";
import { Signal } from "./Signal.js";

/** 実行環境に応じたデフォルト Platform ファクトリ（上位エントリポイントから登録される） */
type DefaultPlatformFactory = (width: number, height: number, canvas?: HTMLCanvasElement) => Platform;
let defaultPlatformFactory: DefaultPlatformFactory | null = null;

/** @internal */
export function setDefaultPlatformFactory(factory: DefaultPlatformFactory | null): void {
  defaultPlatformFactory = factory;
}

/** Game 生成時の設定オプション */
export interface GameOptions {
  /** ゲーム画面の幅（ピクセル）。デフォルト 800 */
  width?: number;
  /** ゲーム画面の高さ（ピクセル）。デフォルト 600 */
  height?: number;
  /** 描画先の Canvas 要素（省略時はブラウザ環境で自動生成） */
  canvas?: HTMLCanvasElement;
  /** 毎フレームの背景クリア色 */
  clearColor?: Color | string;
  /** 固定更新間隔（秒）。デフォルト 1/60 */
  fixedDeltaTime?: number;
  /** 1フレームの最大 dt（秒）。デフォルト 0.1 */
  maxDeltaTime?: number;
  /** デバッグオーバーレイ有効化フラグ */
  debug?: boolean;
  /** 実行環境バックエンドの差し替え（テスト用 Headless 等） */
  platform?: Partial<Platform>;
}

/** プラットフォーム未指定時に使う最小の無害フォールバック */
function createNoopPlatform(width: number, height: number): Platform {
  const renderer: Renderer = {
    width,
    height,
    beginFrame() {},
    endFrame() {},
    setCamera() {},
    resetCamera() {},
    drawSprite() {},
    drawRect() {},
    drawCircle() {},
    drawLine() {},
    drawText() {},
  };

  const input: InputBackend = {
    beginFrame() {},
    endFrame() {},
    isDown: () => false,
    isPressed: () => false,
    isReleased: () => false,
    mouseX: 0,
    mouseY: 0,
    isMouseDown: () => false,
    isMousePressed: () => false,
    isMouseReleased: () => false,
    dispose() {},
  };

  const audio: AudioBackend = {
    play() {},
    playBgm() {},
    pauseBgm() {},
    resumeBgm() {},
    stopBgm() {},
    setMasterVolume() {},
    dispose() {},
  };

  const assets: AssetBackend = {
    async load() {},
    async loadImage() {
      return undefined;
    },
    async loadAudio() {
      return undefined;
    },
    get: () => undefined,
    has: () => false,
    clear() {},
  };

  const clock: ClockDriver = {
    start() {},
    stop() {},
    now: () => Date.now(),
  };

  return { renderer, input, audio, assets, clock };
}

/**
 * `koma.js` ランタイムのエントリーポイント
 *
 * シーン管理、ゲームループ駆動、および Platform（Renderer / Input / Audio / Assets）の統合を担う。
 */
export class Game {
  readonly width: number;
  readonly height: number;
  debug: boolean;
  clearColor: Color | string;

  readonly platform: Platform;
  /** ゲームループや非同期処理で発生したエラーを受け取る通知窓口 */
  readonly onError = new Signal<(error: KomaError | Error) => void>();
  private readonly loop: Loop;
  private currentScene: Scene | null = null;
  private currentFps = 0;

  constructor(options: GameOptions = {}) {
    const width = options.width ?? 800;
    const height = options.height ?? 600;
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `Game の幅・高さは正の数値である必要があります (width=${width}, height=${height})。`,
      );
    }
    this.width = width;
    this.height = height;
    this.clearColor = options.clearColor ?? Color.fromHex("#1a1a2e");
    this.debug = options.debug ?? false;

    const fallback = defaultPlatformFactory
      ? defaultPlatformFactory(this.width, this.height, options.canvas)
      : createNoopPlatform(this.width, this.height);
    this.platform = {
      renderer: options.platform?.renderer ?? fallback.renderer,
      input: options.platform?.input ?? fallback.input,
      audio: options.platform?.audio ?? fallback.audio,
      assets: options.platform?.assets ?? fallback.assets,
      clock: options.platform?.clock ?? fallback.clock,
    };

    this.loop = new Loop(
      this.platform.clock,
      {
        onFixedUpdate: (fixedDt) => {
          this.runSafely(() => {
            this.currentScene?._stepFixedUpdate(fixedDt);
          });
        },
        onUpdate: (dt) => {
          this.runSafely(() => {
            if (dt > 0) {
              const instantFps = 1 / dt;
              this.currentFps =
                this.currentFps === 0 ? instantFps : this.currentFps * 0.9 + instantFps * 0.1;
            }
            this.platform.input.beginFrame();
            this.currentScene?._stepUpdate(dt);
          });
        },
        onAfterUpdate: () => {
          this.runSafely(() => {
            this.currentScene?._flushDestroyQueue();
            this.platform.input.endFrame();
          });
        },
        onRender: () => {
          this.runSafely(() => {
            const { renderer } = this.platform;
            renderer.beginFrame(this.clearColor);
            this.currentScene?._stepRender(renderer, this.debug);
            if (this.debug && this.currentScene) {
              this.renderDebugHud(renderer, this.currentScene);
            }
            renderer.endFrame();
          });
        },
      },
      {
        fixedDeltaTime: options.fixedDeltaTime,
        maxDeltaTime: options.maxDeltaTime,
      },
    );

    // ファサード（input / audio / assets）の参照先を自身に設定する
    setActivePlatformProvider(this.createPlatformProvider());
  }

  /** 現在実行中のシーン */
  get scene(): Scene | null {
    return this.currentScene;
  }

  /** ループが自動実行中かどうか */
  get isRunning(): boolean {
    return this.loop.isRunning;
  }

  /**
   * 指定したシーンでゲームを開始する
   */
  start(scene: Scene): this {
    setActivePlatformProvider(this.createPlatformProvider());
    this.changeScene(scene);
    this.loop.start();
    return this;
  }

  /**
   * 現在のシーンを切り替える
   */
  changeScene(nextScene: Scene): void {
    if (this.currentScene === nextScene) return;
    this.currentScene?._deactivate();
    this.currentScene = nextScene;
    this.currentScene._activate();
  }

  /**
   * 1フレーム分を手動で進める（ヘッドレス環境やテスト用）
   */
  step(dt: number = 1 / 60): void {
    setActivePlatformProvider(this.createPlatformProvider());
    this.loop.step(dt);
  }

  /**
   * ゲームループを停止し、バックエンドリソースを解放する
   */
  stop(): void {
    this.loop.stop();
    this.currentScene?._deactivate();
    this.platform.input.dispose();
    this.platform.audio.dispose();
  }

  /** デバッグ用 HUD（FPS・アクティブノード数）を画面左上に描画する */
  private renderDebugHud(renderer: Renderer, scene: Scene): void {
    renderer.resetCamera();
    const fps = Math.round(this.currentFps);
    const nodeCount = scene._countActiveNodes();
    const label = `FPS: ${fps} | Nodes: ${nodeCount}`;

    renderer.drawRect(
      0,
      0,
      190,
      26,
      { x: 8, y: 8, angle: 0, scaleX: 1, scaleY: 1 },
      { fillColor: "#000000", alpha: 0.65 },
    );
    renderer.drawText(
      label,
      { x: 16, y: 21, angle: 0, scaleX: 1, scaleY: 1 },
      { font: "12px monospace", color: "#a6e3a1", align: "left", baseline: "middle" },
    );
  }

  private createPlatformProvider(): ActivePlatformProvider {
    return {
      input: this.platform.input,
      audio: this.platform.audio,
      assets: this.platform.assets,
      reportError: (error) => {
        if (this.onError.size > 0) {
          this.onError.emit(error);
        } else {
          console.error(error.message);
        }
      },
    };
  }

  private runSafely(fn: () => void): void {
    try {
      fn();
    } catch (err) {
      const error =
        err instanceof Error
          ? err
          : new KomaError("RUNTIME_ERROR", String(err), { cause: err });
      if (this.onError.size > 0) {
        this.onError.emit(error);
      } else {
        throw error;
      }
    }
  }
}

