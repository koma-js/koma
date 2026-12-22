import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  Color,
  Game,
  input,
  KOMA_ERRORS,
  KomaError,
  Node,
  Scene,
  Sprite,
} from "../../src/index.js";
import { WebAudio } from "../../src/backends/WebAudio.js";
import { _resetWarnOnce } from "../../src/core/errors.js";
import { setActivePlatformProvider } from "../../src/core/facades.js";

describe("core/KomaError", () => {
  beforeEach(() => {
    _resetWarnOnce();
  });

  it("errorId と code を持ち、[koma EXXXX] 形式でフォーマットされる", () => {
    const err = new KomaError("ASSET_LOAD_FAILED", '画像が見つかりません: "hero.png"');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(KomaError);
    expect(err.name).toBe("KomaError");
    expect(err.code).toBe("ASSET_LOAD_FAILED");
    expect(err.errorId).toBe(KOMA_ERRORS.ASSET_LOAD_FAILED);
    expect(err.message).toBe('[koma E2001] 画像が見つかりません: "hero.png"');
  });

  it("Game 未生成でファサードを呼ぶと NO_ACTIVE_GAME (E1001) が投げられる", () => {
    setActivePlatformProvider(null);
    let caught: unknown;
    try {
      input.isDown("Space");
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(KomaError);
    expect((caught as KomaError).code).toBe("NO_ACTIVE_GAME");
    expect((caught as KomaError).errorId).toBe("E1001");
  });

  it("Node の循環参照や Game / Color の不正引数で適切な KomaError が投げられる", () => {
    const parent = new Node("Parent");
    const child = parent.add(new Node("Child"));

    expect(() => child.add(parent)).toThrowError(KomaError);
    try {
      child.add(parent);
    } catch (e) {
      expect((e as KomaError).code).toBe("INVALID_NODE_OPERATION");
      expect((e as KomaError).errorId).toBe("E1002");
    }

    expect(() => new Game({ width: 0, height: 600 })).toThrowError(KomaError);
    expect(() => Color.fromHex("zzzzzz")).toThrowError(KomaError);
  });

  it("game.onError にリスナーがある場合はループ内の例外を通知し、未接続時はそのままスローする", () => {
    const game = new Game();
    const scene = new Scene();
    const boom = scene.add(new Node("Boom"));
    boom.onUpdate(() => {
      throw new Error("update boom");
    });
    game.start(scene);

    // 未接続時は従来通りスローされる
    expect(() => game.step(0.016)).toThrow("update boom");

    // 接続後は onError に通知され、クラッシュしない
    const errors: Error[] = [];
    game.onError.connect((err) => errors.push(err));
    expect(() => game.step(0.016)).not.toThrow();
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toBe("update boom");
  });

  it("Sprite の非同期ロード失敗も game.onError に通知される", async () => {
    const game = new Game({
      platform: {
        assets: {
          async load() {},
          async loadImage() {
            throw new Error("404");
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
    const received: Error[] = [];
    game.onError.connect((err) => received.push(err));

    const scene = new Scene();
    scene.add(new Sprite("missing.png"));
    game.start(scene);
    game.step(0.016);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(received).toHaveLength(1);
    expect(received[0]).toBeInstanceOf(KomaError);
    expect((received[0] as KomaError).errorId).toBe("E2001");
  });

  it("WebAudio の未ロードキー再生と getNode の型不一致は初回のみ console.warn を出力する", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const audio = new WebAudio();
    audio.play("unloaded_se");
    audio.play("unloaded_se");
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]?.[0]).toContain("unloaded_se");

    class CustomNode extends Node {}
    const root = new Node("Root");
    root.add(new Node("Target"));
    expect(root.getNode("Target", CustomNode)).toBeNull();
    expect(root.getNode("Target", CustomNode)).toBeNull();
    expect(warnSpy).toHaveBeenCalledTimes(2);
    expect(warnSpy.mock.calls[1]?.[0]).toContain("Target");

    warnSpy.mockRestore();
  });
});
