import { describe, expect, it, vi } from "vitest";
import {
  assets,
  audio,
  Canvas2DRenderer,
  Color,
  createHeadlessPlatform,
  Game,
  input,
  Node,
  Scene,
  Shape2D,
} from "../../src/index.js";

describe("backends/Headless", () => {
  it("HeadlessInput の isPressed / isDown / isReleased がフレーム境界で正確に遷移する", () => {
    const platform = createHeadlessPlatform();
    const game = new Game({ platform });
    const scene = new Scene();

    const states: Array<{ down: boolean; pressed: boolean; released: boolean }> = [];
    const probe = scene.add(new Node());
    probe.onUpdate(() => {
      states.push({
        down: input.isDown("Space"),
        pressed: input.isPressed("Space"),
        released: input.isReleased("Space"),
      });
    });

    game.start(scene);

    // フレーム1: キー押下
    platform.input.pressKey("Space");
    game.step(0.016);

    // フレーム2: 押し続け
    game.step(0.016);

    // フレーム3: キーを離す
    platform.input.releaseKey("Space");
    game.step(0.016);

    // フレーム4: 離した後の通常状態
    game.step(0.016);

    expect(states).toEqual([
      { down: true, pressed: true, released: false },
      { down: true, pressed: false, released: false },
      { down: false, pressed: false, released: true },
      { down: false, pressed: false, released: false },
    ]);
  });

  it("HeadlessClock の advance() で Game ループが駆動し、Audio / Assets / Renderer が連携する", async () => {
    const platform = createHeadlessPlatform(640, 480);
    const game = new Game({ platform });
    const scene = new Scene();

    await assets.load({ hit: "sounds/hit.wav" });
    scene.add(Shape2D.rect(20, 20).pos(100, 100));
    scene.onUpdate(() => {
      audio.play("hit");
    });

    game.start(scene);
    // 1回目 advance(16): loop.start() 内の初回基準時刻(0ms)との差分 16ms で 1ステップ実行
    platform.clock.advance(16);

    expect(platform.audio.playedSounds).toHaveLength(1);
    expect(platform.audio.playedSounds[0]?.key).toBe("hit");
    expect(platform.renderer.drawCalls.some((c) => c.type === "drawRect")).toBe(true);
  });
});

describe("backends/Canvas2DRenderer", () => {
  it("Canvas 2D コンテキストに対してカメラ変換・図形描画命令を正しく発行する", () => {
    const ctxMock = {
      setTransform: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      rotate: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fillText: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      globalAlpha: 1,
      font: "",
      textAlign: "left",
      textBaseline: "top",
    };

    const canvasMock = {
      width: 0,
      height: 0,
      style: { width: "", height: "" },
      getContext: vi.fn(() => ctxMock),
    } as unknown as HTMLCanvasElement;

    const renderer = new Canvas2DRenderer(canvasMock, 800, 600, { pixelRatio: 2 });
    expect(canvasMock.width).toBe(1600);
    expect(canvasMock.height).toBe(1200);

    renderer.beginFrame(Color.BLACK);
    expect(ctxMock.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(ctxMock.fillRect).toHaveBeenCalledWith(0, 0, 800, 600);

    renderer.setCamera(400, 300, 2, 90);
    expect(ctxMock.translate).toHaveBeenCalledWith(400, 300);
    expect(ctxMock.scale).toHaveBeenCalledWith(2, 2);
    expect(ctxMock.rotate).toHaveBeenCalledWith(-Math.PI / 2);

    renderer.drawCircle(15, { x: 10, y: 20, angle: 0, scaleX: 1, scaleY: 1 }, { fillColor: "#ff0000" });
    expect(ctxMock.arc).toHaveBeenCalledWith(0, 0, 15, 0, Math.PI * 2);
    expect(ctxMock.fill).toHaveBeenCalled();

    const imgMock = { width: 128, height: 128 };
    renderer.drawSprite(
      imgMock,
      { x: 50, y: 60, angle: 0, scaleX: 1, scaleY: 1 },
      { srcX: 32, srcY: 0, srcW: 32, srcH: 32, width: 32, height: 32, anchorX: 0, anchorY: 0 },
    );
    expect(ctxMock.drawImage).toHaveBeenCalledWith(imgMock, 32, 0, 32, 32, 0, 0, 32, 32);
  });

  it("HeadlessAudio で playbackRate と pauseBgm / resumeBgm が動作する", () => {
    const platform = createHeadlessPlatform();
    new Game({ platform });

    audio.play("coin", { volume: 0.8, playbackRate: 1.25 });
    expect(platform.audio.playedSounds[0]).toEqual({
      key: "coin",
      options: { volume: 0.8, playbackRate: 1.25 },
    });

    audio.playBgm("bgm_main", { playbackRate: 1.0 });
    expect(platform.audio.currentBgm).toBe("bgm_main");
    expect(platform.audio.bgmPaused).toBe(false);

    audio.pauseBgm();
    expect(platform.audio.bgmPaused).toBe(true);

    audio.resumeBgm();
    expect(platform.audio.bgmPaused).toBe(false);

    audio.stopBgm();
    expect(platform.audio.currentBgm).toBeNull();
  });
});

