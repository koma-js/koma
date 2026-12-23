import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  Camera2D,
  Collider2D,
  Color,
  createDefaultNodeRegistry,
  deserializeScene,
  KomaError,
  Node2D,
  parseScene,
  SCENE_FORMAT_VERSION,
  Scene,
  SceneLoader,
  serializeScene,
  Shape2D,
  Sprite,
  stringifyScene,
  Text2D,
  UILayer,
} from "../../src/index.js";
import { _resetWarnOnce } from "../../src/core/errors.js";

describe("core/Serialization", () => {
  beforeEach(() => {
    _resetWarnOnce();
  });

  it("Scene と標準 2D ノード一式を JSON へ往復シリアライズ・デシリアライズできる", () => {
    const scene = new Scene("MainScene");
    scene.addTag("level1");

    const player = scene.add(new Node2D("Player")).pos(120, 240);
    player.angle = 45;
    player.setScale(1.5, 2);
    player.zIndex = 10;
    player.addTag("hero");

    const sprite = player.add(
      new Sprite("assets/hero.png", { width: 64, height: 64, anchorX: 0, flipX: true, alpha: 0.8 }),
    );
    sprite.name = "HeroSprite";

    player.add(new Camera2D(1.5));
    player.add(Collider2D.rect(32, 48, { layer: 0b01, mask: 0b10 }));

    const ui = scene.add(new UILayer());
    ui.add(new Text2D("SCORE: 100", { font: "20px sans-serif", color: Color.fromHex("#ffcc00") })).pos(
      20,
      10,
    );
    ui.add(Shape2D.circle(12, { fillColor: Color.fromHex("#4cc9f0"), lineWidth: 2 }));

    const json = stringifyScene(scene);
    const restored = parseScene(json);

    expect(restored).toBeInstanceOf(Scene);
    expect(restored.name).toBe("MainScene");
    expect(restored.hasTag("level1")).toBe(true);

    const restoredPlayer = restored.getNode("Player", Node2D);
    expect(restoredPlayer).not.toBeNull();
    expect(restoredPlayer!.x).toBe(120);
    expect(restoredPlayer!.y).toBe(240);
    expect(restoredPlayer!.angle).toBe(45);
    expect(restoredPlayer!.scaleX).toBe(1.5);
    expect(restoredPlayer!.scaleY).toBe(2);
    expect(restoredPlayer!.zIndex).toBe(10);
    expect(restoredPlayer!.hasTag("hero")).toBe(true);

    const restoredSprite = restoredPlayer!.getChild(Sprite);
    expect(restoredSprite).not.toBeNull();
    expect(restoredSprite!.source).toBe("assets/hero.png");
    expect(restoredSprite!.width).toBe(64);
    expect(restoredSprite!.anchorX).toBe(0);
    expect(restoredSprite!.flipX).toBe(true);
    expect(restoredSprite!.alpha).toBe(0.8);

    const restoredCam = restoredPlayer!.getChild(Camera2D);
    expect(restoredCam?.zoom).toBe(1.5);

    const restoredCollider = restoredPlayer!.getChild(Collider2D);
    expect(restoredCollider?.layer).toBe(0b01);
    expect(restoredCollider?.mask).toBe(0b10);

    const restoredUI = restored.getChild(UILayer);
    expect(restoredUI).not.toBeNull();
    const restoredText = restoredUI!.getChild(Text2D);
    expect(restoredText?.text).toBe("SCORE: 100");
  });

  it("formatVersion が 1 で出力され、未対応バージョンや不正データで SERIALIZATION_ERROR (E1004) が投げられる", () => {
    const scene = new Scene("Empty");
    const data = serializeScene(scene);
    expect(data.formatVersion).toBe(SCENE_FORMAT_VERSION);
    expect(data.formatVersion).toBe(1);

    expect(() => deserializeScene({ formatVersion: 99, root: data.root })).toThrowError(KomaError);
    try {
      deserializeScene({ formatVersion: 99, root: data.root });
    } catch (err) {
      expect((err as KomaError).code).toBe("SERIALIZATION_ERROR");
      expect((err as KomaError).errorId).toBe("E1004");
    }

    expect(() => parseScene("{ invalid json")).toThrowError(KomaError);
    expect(() =>
      deserializeScene({ formatVersion: 1, root: { type: "Node2D" } }),
    ).toThrowError(KomaError);
    expect(() =>
      deserializeScene({ formatVersion: 1, root: { type: "UnknownCustomNode" } }),
    ).toThrowError(KomaError);
  });

  it("カスタムノードの登録と resolveScript フックが機能する", () => {
    class Enemy extends Node2D {
      override readonly type = "Enemy";
      hp = 100;
    }

    const registry = createDefaultNodeRegistry();
    registry.register<Enemy>({
      type: "Enemy",
      serialize: (node) => ({ x: node.x, y: node.y, hp: node.hp }),
      deserialize: (props) => {
        const enemy = new Enemy();
        enemy.x = typeof props.x === "number" ? props.x : 0;
        enemy.y = typeof props.y === "number" ? props.y : 0;
        enemy.hp = typeof props.hp === "number" ? props.hp : 100;
        return enemy;
      },
    });

    const scene = new Scene();
    const enemy = scene.add(new Enemy()).pos(50, 80);
    enemy.hp = 250;

    const data = serializeScene(scene, registry);
    data.root.children![0]!.script = "scripts/Enemy.ts";

    const resolvedPaths: string[] = [];
    const restored = deserializeScene(data, {
      registry,
      resolveScript: (scriptPath) => {
        resolvedPaths.push(scriptPath);
      },
    });

    const restoredEnemy = restored.getChild(Enemy);
    expect(restoredEnemy).not.toBeNull();
    expect(restoredEnemy!.hp).toBe(250);
    expect(resolvedPaths).toEqual(["scripts/Enemy.ts"]);

    // 未登録ノードをシリアライズしようとすると KomaError
    expect(() => SceneLoader.serializeNode(enemy)).toThrowError(KomaError);
  });

  it("Sprite.source が文字列以外のとき警告を出力して安全にシリアライズする", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const scene = new Scene();
    scene.add(new Sprite({ fakeImage: true }));

    const data = serializeScene(scene);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(data.root.children?.[0]?.props?.source).toBeUndefined();

    warnSpy.mockRestore();
  });
});
