import { describe, expect, it, vi } from "vitest";
import {
  Camera2D,
  Collider2D,
  Game,
  Node,
  Node2D,
  type Renderer,
  Scene,
  Shape2D,
  Sprite,
  Text2D,
  UILayer,
} from "../../src/index.js";

function createSpyRenderer() {
  const calls: string[] = [];
  const renderer: Renderer = {
    width: 800,
    height: 600,
    beginFrame() {
      calls.push("beginFrame");
    },
    endFrame() {
      calls.push("endFrame");
    },
    setCamera(x, y, zoom, angle) {
      calls.push(`setCamera(${x},${y},${zoom},${angle})`);
    },
    resetCamera() {
      calls.push("resetCamera");
    },
    drawSprite(_img, transform, options) {
      calls.push(`drawSprite(${transform.x},${transform.y},a=${options?.anchorX})`);
    },
    drawRect(_x, _y, _w, _h, transform) {
      calls.push(`drawRect(${transform.x},${transform.y})`);
    },
    drawCircle(radius, transform) {
      calls.push(`drawCircle(r=${radius},${transform.x},${transform.y})`);
    },
    drawLine() {
      calls.push("drawLine");
    },
    drawText(text, transform) {
      calls.push(`drawText(${text},${transform.x},${transform.y})`);
    },
  };
  return { renderer, calls };
}

describe("2d/Node2D", () => {
  it("親の移動・回転・スケールを反映したワールド座標を計算できる", () => {
    const parent = new Node2D().pos(100, 50).setScale(2);
    parent.angle = 90;

    const child = parent.add(new Node2D().pos(10, 0));
    expect(child.globalX).toBeCloseTo(100);
    expect(child.globalY).toBeCloseTo(70);
    expect(child.globalAngle).toBe(90);
    expect(child.globalScaleX).toBe(2);
  });

  it("間に非 Node2D が挟まっても親 Node2D の変換が伝播する", () => {
    const root2D = new Node2D().pos(50, 20);
    const holder = root2D.add(new Node("Holder"));
    const child2D = holder.add(new Node2D().pos(5, 10));

    expect(child2D.globalX).toBe(55);
    expect(child2D.globalY).toBe(30);
  });
});

describe("2d/Pipeline (zIndex, visible, Camera2D, UILayer)", () => {
  it("visible=false をスキップし、zIndex 昇順・Camera2D 適用・UILayer 最前面で描画する", () => {
    const { renderer, calls } = createSpyRenderer();
    const game = new Game({ platform: { renderer } });
    const scene = new Scene();

    const front = scene.add(Shape2D.rect(10, 10).pos(1, 0));
    front.zIndex = 10;

    const back = scene.add(Shape2D.circle(5).pos(2, 0));
    back.zIndex = -5;

    const hiddenParent = scene.add(new Node2D().pos(99, 99));
    hiddenParent.visible = false;
    hiddenParent.add(Shape2D.rect(20, 20).pos(1, 1));

    const player = scene.add(new Node2D().pos(300, 200));
    const cam = player.add(new Camera2D(2));
    cam.angle = 15;

    const ui = scene.add(new UILayer());
    ui.add(new Text2D("HP:100").pos(20, 10));

    game.start(scene);
    game.step(0.016);

    expect(calls).toEqual([
      "beginFrame",
      "setCamera(300,200,2,15)",
      "drawCircle(r=5,2,0)",
      "drawRect(1,0)",
      "resetCamera",
      "drawText(HP:100,20,10)",
      "endFrame",
    ]);
  });
});

describe("2d/Sprite", () => {
  it("プリロード済みアセットを中心アンカー (0.5, 0.5) で描画する", () => {
    const { renderer, calls } = createSpyRenderer();
    const dummyImage = { width: 32, height: 32 };
    const game = new Game({
      platform: {
        renderer,
        assets: {
          load: vi.fn(async () => {}),
          loadImage: vi.fn(async () => dummyImage),
          loadAudio: vi.fn(async () => undefined),
          get: <T = unknown>(key: string) => (key === "hero" ? (dummyImage as T) : undefined),
          has: (key: string) => key === "hero",
          clear() {},
        },
      },
    });

    const scene = new Scene();
    const sprite = scene.add(new Sprite("hero").pos(120, 80));
    expect(sprite.anchorX).toBe(0.5);
    expect(sprite.anchorY).toBe(0.5);

    game.start(scene);
    game.step(0.016);

    expect(calls).toContain("drawSprite(120,80,a=0.5)");
  });
});

describe("2d/Collider2D", () => {
  it("矩形・円の衝突判定と onEnter / onStay / onExit のライフサイクルが正しく発火する", () => {
    const game = new Game({ fixedDeltaTime: 0.02 });
    const scene = new Scene();

    const events: string[] = [];
    const a = scene.add(Collider2D.rect(20, 20).pos(0, 0));
    const b = scene.add(Collider2D.circle(10).pos(15, 0));

    a.onEnter.connect(() => events.push("enter"));
    a.onStay.connect(() => events.push("stay"));
    a.onExit.connect(() => events.push("exit"));

    game.start(scene);

    // 1回目: 重なっているため enter
    game.step(0.02);
    // 2回目: 重なり続けているため stay
    game.step(0.02);
    // 離す
    b.pos(100, 0);
    // 3回目: 離れたため exit
    game.step(0.02);

    expect(events).toEqual(["enter", "stay", "exit"]);
  });

  it("layer / mask による衝突フィルタリングが機能する", () => {
    const game = new Game({ fixedDeltaTime: 0.02 });
    const scene = new Scene();

    const onEnterA = vi.fn();
    const a = scene.add(Collider2D.rect(20, 20, { layer: 0b01, mask: 0b10 }).pos(0, 0));
    // b の layer は 0b01 なので、a の mask (0b10) に一致しない
    scene.add(Collider2D.rect(20, 20, { layer: 0b01, mask: 0b01 }).pos(5, 0));
    // c の layer は 0b10 なので一致する
    const c = scene.add(Collider2D.rect(20, 20, { layer: 0b10, mask: 0b01 }).pos(5, 0));

    a.onEnter.connect(onEnterA);

    game.start(scene);
    game.step(0.02);

    expect(onEnterA).toHaveBeenCalledTimes(1);
    expect(onEnterA).toHaveBeenCalledWith(c);
  });
});

describe("2d/DebugOverlay & Sprite Error Handling", () => {
  it("debug: true のとき Collider2D 枠・Node2D 原点・FPS/ノード数 HUD が描画される", () => {
    const drawRect = vi.fn();
    const drawCircle = vi.fn();
    const drawLine = vi.fn();
    const drawText = vi.fn();

    const renderer: Renderer = {
      width: 800,
      height: 600,
      beginFrame() {},
      endFrame() {},
      setCamera() {},
      resetCamera() {},
      drawSprite() {},
      drawRect,
      drawCircle,
      drawLine,
      drawText,
    };

    const game = new Game({ debug: true, fixedDeltaTime: 0.02, platform: { renderer } });
    const scene = new Scene();
    const box = scene.add(new Node2D().pos(100, 100));
    box.add(Collider2D.rect(30, 30));
    scene.add(Collider2D.circle(15).pos(110, 100)); // 接触状態になる

    game.start(scene);
    game.step(0.02);

    // Collider2D 矩形枠（接触中なので #ff595e）+ HUD 背景
    expect(drawRect).toHaveBeenCalledWith(
      -15,
      -15,
      30,
      30,
      expect.objectContaining({ x: 100, y: 100 }),
      expect.objectContaining({ strokeColor: "#ff595e" }),
    );
    expect(drawCircle).toHaveBeenCalledWith(
      15,
      expect.objectContaining({ x: 110, y: 100 }),
      expect.objectContaining({ strokeColor: "#ff595e" }),
    );
    // Node2D の原点十字（2本）
    expect(drawLine).toHaveBeenCalledTimes(2);
    // HUD テキスト（FPS と Nodes）
    expect(drawText).toHaveBeenCalledWith(
      "FPS: 50 | Nodes: 3",
      expect.anything(),
      expect.anything(),
    );

    // debug をオフにすると追加のデバッグ描画が止まる
    drawLine.mockClear();
    drawText.mockClear();
    game.debug = false;
    game.step(0.02);
    expect(drawLine).not.toHaveBeenCalled();
    expect(drawText).not.toHaveBeenCalled();
  });

  it("Sprite の画像ロード失敗時に分かりやすいエラーログを出力する", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const game = new Game({
      platform: {
        assets: {
          async load() {},
          async loadImage() {
            throw new Error("404 Not Found");
          },
          async loadAudio() {
            return undefined;
          },
          get: () => undefined,
          has: () => false,
          clear() {},
        },
      },
    });

    const scene = new Scene();
    scene.add(new Sprite("missing.png"));
    game.start(scene);
    game.step(0.016);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy.mock.calls[0]?.[0]).toContain('missing.png');
    errorSpy.mockRestore();
  });
});


