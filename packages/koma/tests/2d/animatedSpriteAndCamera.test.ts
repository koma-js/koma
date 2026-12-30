import { describe, expect, it, vi } from "vitest";
import {
  AnimatedSprite,
  Camera2D,
  Game,
  Scene,
  SceneLoader,
  createDefaultNodeRegistry,
  createHeadlessPlatform,
} from "../../src/index.js";

function stepMany(game: Game, totalSec: number, dt = 0.05): void {
  const count = Math.round(totalSec / dt);
  for (let i = 0; i < count; i++) {
    game.step(dt);
  }
}

describe("2d/AnimatedSprite & Camera2D", () => {
  it("AnimatedSprite がコマ送り・非ループ終了シグナル・シリアライズに対応する", () => {
    const game = new Game({ platform: createHeadlessPlatform() });
    const scene = new Scene("Main");
    const anim = scene.add(
      new AnimatedSprite("sheet.png", {
        frameWidth: 32,
        frameHeight: 32,
        columns: 4,
        animations: {
          walk: { frames: [0, 1, 2, 3], fps: 10, loop: true },
          attack: { frames: [4, 5], fps: 10, loop: false },
        },
        initialAnimation: "walk",
      }),
    );

    const finished: string[] = [];
    anim.onFinished.connect((name) => finished.push(name));

    game.start(scene);
    expect(anim.currentFrame).toBe(0);
    stepMany(game, 0.2); // 0.2s @ 10fps = 2コマ進み -> frame 2
    expect(anim.currentFrame).toBe(2);

    anim.play("attack");
    expect(anim.currentFrame).toBe(4);
    stepMany(game, 0.25); // 2コマ経過で非ループ完了
    expect(anim.playing).toBe(false);
    expect(finished).toEqual(["attack"]);

    const data = SceneLoader.serializeScene(scene, createDefaultNodeRegistry());
    const restored = SceneLoader.deserializeScene(data, {
      registry: createDefaultNodeRegistry(),
    });
    const restoredAnim = restored.getChild(AnimatedSprite);
    expect(restoredAnim).not.toBeNull();
    expect(restoredAnim?.frameWidth).toBe(32);
    expect(restoredAnim?.currentAnimation).toBe("attack");
  });

  it("AnimatedSprite がソース画像から正しい srcX / srcY を切り出して描画する", () => {
    const platform = createHeadlessPlatform();
    const drawSpy = vi.spyOn(platform.renderer, "drawSprite");
    const game = new Game({ platform });
    const scene = new Scene("Main");

    const dummyImg = { width: 128, height: 64 };
    const anim = scene.add(
      new AnimatedSprite(dummyImg, {
        frameWidth: 32,
        frameHeight: 32,
        animations: { idle: { frames: [5], fps: 10 } },
        initialAnimation: "idle",
      }),
    );
    expect(anim.currentFrame).toBe(5);

    game.start(scene);
    game.step(0.016);
    expect(drawSpy).toHaveBeenCalled();
    const opts = drawSpy.mock.calls[0]?.[2];
    expect(opts?.srcX).toBe(32); // 5 % 4 = 1 -> 1 * 32
    expect(opts?.srcY).toBe(32); // floor(5 / 4) = 1 -> 1 * 32
    expect(opts?.srcW).toBe(32);
    expect(opts?.srcH).toBe(32);
  });

  it("Camera2D の screenToWorld / worldToScreen が相互変換し、shake が時間経過で収束する", () => {
    const game = new Game({ platform: createHeadlessPlatform() });
    const scene = new Scene("Main");
    const cam = scene.add(new Camera2D(2)).pos(100, 50) as Camera2D;
    cam.angle = 90;

    const screenPt = cam.worldToScreen(150, 50, 800, 600);
    const roundTrip = cam.screenToWorld(screenPt.x, screenPt.y, 800, 600);
    expect(roundTrip.x).toBeCloseTo(150, 5);
    expect(roundTrip.y).toBeCloseTo(50, 5);

    cam.angle = 0;
    cam.shake(20, 0.2);
    game.start(scene);
    game.step(0.05);
    const distDuring = Math.hypot(cam.globalX - 100, cam.globalY - 50);
    expect(distDuring).toBeLessThanOrEqual(20);

    stepMany(game, 0.25);
    expect(cam.globalX).toBeCloseTo(100, 5);
    expect(cam.globalY).toBeCloseTo(50, 5);
  });
});
