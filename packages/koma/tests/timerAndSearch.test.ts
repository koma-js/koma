import { describe, expect, it, vi } from "vitest";
import {
  Game,
  Node,
  Node2D,
  Scene,
  SceneLoader,
  Timer,
  createDefaultNodeRegistry,
  createHeadlessPlatform,
} from "../src/index.js";

function stepMany(game: Game, totalSec: number, dt = 0.05): void {
  const count = Math.round(totalSec / dt);
  for (let i = 0; i < count; i++) {
    game.step(dt);
  }
}

describe("Node search & Timer", () => {
  it("getChildren / getNodeByTag / getNodesByTag で型・タグ検索ができる", () => {
    const scene = new Scene("Main");
    const group = scene.add(new Node("Group"));
    const c1 = group.add(new Node2D("Coin1").addTag("coin"));
    const c2 = scene.add(new Node2D("Coin2").addTag("coin"));
    const enemy = scene.add(new Node("Enemy").addTag("enemy"));

    expect(scene.getChildren()).toHaveLength(3);
    expect(scene.getChildren(Node2D)).toEqual([c2]);
    expect(scene.getNodeByTag("coin")).toBe(c1);
    expect(scene.getNodesByTag("coin")).toEqual([c1, c2]);
    expect(scene.getNodesByTag("enemy", Node2D)).toEqual([]);
    expect(scene.getNodesByTag("enemy", Node)).toEqual([enemy]);
  });

  it("Node.after と Node.every が経過時間に応じて発火し、destroy で自動停止する", () => {
    const game = new Game({ platform: createHeadlessPlatform() });
    const scene = new Scene("Main");
    const node = scene.add(new Node("Worker"));

    const afterFn = vi.fn();
    const everyFn = vi.fn();
    node.after(0.5, afterFn);
    node.every(0.25, everyFn);

    game.start(scene);
    stepMany(game, 0.2);
    expect(afterFn).toHaveBeenCalledTimes(0);
    expect(everyFn).toHaveBeenCalledTimes(0);

    stepMany(game, 0.35); // total 0.55s -> after 1回, every 2回
    expect(afterFn).toHaveBeenCalledTimes(1);
    expect(everyFn).toHaveBeenCalledTimes(2);

    node.destroy();
    stepMany(game, 1.0);
    expect(afterFn).toHaveBeenCalledTimes(1);
    expect(everyFn).toHaveBeenCalledTimes(2);
  });

  it("Timer ノードが one-shot / repeat / pause / resume / シリアライズで正しく動作する", () => {
    const game = new Game({ platform: createHeadlessPlatform() });
    const scene = new Scene("Main");
    const timer = scene.add(new Timer({ duration: 0.4, repeat: true }));

    const hits: number[] = [];
    timer.onTimeout.connect(() => hits.push(1));

    game.start(scene);
    stepMany(game, 0.9); // 2回発火（残り 0.1s 経過）
    expect(hits).toHaveLength(2);
    expect(timer.timeLeft).toBeCloseTo(0.3, 5);

    timer.pause();
    stepMany(game, 1.0);
    expect(hits).toHaveLength(2);

    timer.resume();
    stepMany(game, 0.35); // 0.1 + 0.35 = 0.45 -> 3回目発火
    expect(hits).toHaveLength(3);

    const data = SceneLoader.serializeScene(scene, createDefaultNodeRegistry());
    const restored = SceneLoader.deserializeScene(data, {
      registry: createDefaultNodeRegistry(),
    });
    const restoredTimer = restored.getChild(Timer);
    expect(restoredTimer).not.toBeNull();
    expect(restoredTimer?.duration).toBe(0.4);
    expect(restoredTimer?.repeat).toBe(true);
  });
});
