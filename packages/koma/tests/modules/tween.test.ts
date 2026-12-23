import { describe, expect, it, vi } from "vitest";
import { Game, KomaError, Node2D, Scene } from "../../src/index.js";
import { Easing, Tween } from "../../src/modules/tween/index.js";

describe("modules/tween", () => {
  it("to / wait / call の順次チェーンが正しいタイミングとイージングで実行される", () => {
    const game = new Game({ maxDeltaTime: 10 });
    const scene = new Scene();
    const target = scene.add(new Node2D().pos(0, 0));

    const called = vi.fn();
    const completed = vi.fn();

    const tween = target.add(new Tween());
    tween
      .to(target, { x: 100 }, 1.0, { ease: Easing.linear })
      .wait(0.5)
      .to(target, { y: 50 }, 0.5)
      .call(called);
    tween.onComplete.connect(completed);

    game.start(scene);

    // 0.5秒経過: x が 50 に補間
    game.step(0.5);
    expect(target.x).toBeCloseTo(50);
    expect(target.y).toBe(0);

    // さらに 0.5秒経過: x が 100 到達、wait 開始
    game.step(0.5);
    expect(target.x).toBeCloseTo(100);
    expect(target.y).toBe(0);

    // さらに 0.5秒経過: wait 完了、次の to 開始直後
    game.step(0.5);
    expect(target.y).toBeCloseTo(0);
    expect(called).not.toHaveBeenCalled();

    // さらに 0.5秒経過: y が 50 到達、call & onComplete 発火
    game.step(0.5);
    expect(target.y).toBeCloseTo(50);
    expect(called).toHaveBeenCalledTimes(1);
    expect(completed).toHaveBeenCalledTimes(1);
    expect(tween.isCompleted).toBe(true);
  });

  it("parallel() で複数プロパティを同時に補間できる", () => {
    const game = new Game({ maxDeltaTime: 10 });
    const scene = new Scene();
    const a = scene.add(new Node2D().pos(0, 0));
    const b = scene.add(new Node2D().pos(10, 10));

    const tween = scene.add(new Tween());
    tween.parallel((g) => {
      g.to(a, { x: 100 }, 1.0).to(b, { y: 110 }, 0.5);
    });

    game.start(scene);
    game.step(0.5);
    expect(a.x).toBeCloseTo(50);
    expect(b.y).toBeCloseTo(110);
    expect(tween.isCompleted).toBe(false);

    game.step(0.5);
    expect(a.x).toBeCloseTo(100);
    expect(tween.isCompleted).toBe(true);
  });

  it("yoyo と repeat が正しく動作する", () => {
    const game = new Game({ maxDeltaTime: 10 });
    const scene = new Scene();
    const node = scene.add(new Node2D().pos(0, 0));
    const completed = vi.fn();

    const tween = node.add(new Tween());
    tween.to(node, { x: 100 }, 0.5, { yoyo: true }).repeat(1);
    tween.onComplete.connect(completed);

    game.start(scene);

    // 1回目往路 (0.5s) -> x=100
    game.step(0.5);
    expect(node.x).toBeCloseTo(100);

    // 1回目復路 (0.5s) -> x=0
    game.step(0.5);
    expect(node.x).toBeCloseTo(0);
    expect(completed).not.toHaveBeenCalled();

    // 2回目往復 (1.0s) -> 完了
    game.step(0.5);
    expect(node.x).toBeCloseTo(100);
    game.step(0.5);
    expect(node.x).toBeCloseTo(0);
    expect(completed).toHaveBeenCalledTimes(1);
  });

  it("pause / resume / restart と親破棄時の自動停止が機能する", () => {
    const game = new Game({ maxDeltaTime: 10 });
    const scene = new Scene();
    const node = scene.add(new Node2D().pos(0, 0));

    const tween = node.add(new Tween()).to(node, { x: 100 }, 1.0);
    game.start(scene);

    game.step(0.2);
    expect(node.x).toBeCloseTo(20);

    tween.pause();
    game.step(0.5);
    expect(node.x).toBeCloseTo(20);

    tween.resume();
    game.step(0.3);
    expect(node.x).toBeCloseTo(50);

    // 親が破棄されたら Tween も破棄される
    node.destroy();
    game.step(0.1);
    expect(tween.isDestroyed).toBe(true);
  });

  it("不正な duration や repeat 回数に対して KomaError(INVALID_ARGUMENT) を投げる", () => {
    const node = new Node2D();
    const tween = new Tween();

    expect(() => tween.to(node, { x: 10 }, -1)).toThrowError(KomaError);
    expect(() => tween.wait(-0.5)).toThrowError(KomaError);
    expect(() => tween.repeat(-2)).toThrowError(KomaError);
  });
});

