import { describe, expect, it, vi } from "vitest";
import { Game, input, Node, Scene, Signal } from "../../src/index.js";

describe("core/Signal", () => {
  it("connect / emit / once / clear が正しく動作する", () => {
    const sig = new Signal<(value: number) => void>();
    const received: number[] = [];

    const unsub = sig.connect((v) => received.push(v));
    sig.once((v) => received.push(v * 10));

    sig.emit(2);
    sig.emit(3);
    expect(received).toEqual([2, 20, 3]);

    unsub();
    sig.emit(4);
    expect(received).toEqual([2, 20, 3]);

    sig.connect((v) => received.push(v));
    sig.clear();
    expect(sig.size).toBe(0);
  });

  it("owner（Node）が destroy されると Signal の接続が自動解除される", () => {
    const sig = new Signal<(msg: string) => void>();
    const listenerNode = new Node("Listener");
    const calls: string[] = [];

    sig.connect((msg) => calls.push(msg), listenerNode);
    sig.emit("before");
    expect(calls).toEqual(["before"]);

    listenerNode.destroy();
    sig.emit("after");
    expect(calls).toEqual(["before"]);
    expect(sig.size).toBe(0);
  });
});

describe("core/Node & Scene", () => {
  it("関数フックとクラス継承の両方（ハイブリッドAPI）が順番に実行される", () => {
    const log: string[] = [];

    class Player extends Node {
      protected override ready() {
        log.push("class:ready");
      }
      protected override update(dt: number) {
        log.push(`class:update:${dt}`);
      }
    }

    const game = new Game();
    const scene = new Scene();
    const player = scene.add(new Player("Player"));

    // サブクラスでオーバーライドしつつ、外部フックも追加登録する
    player.onReady(() => log.push("hook:ready"));
    player.onUpdate((dt) => log.push(`hook:update:${dt}`));

    game.start(scene);
    game.step(0.05);

    expect(log).toEqual([
      "class:ready",
      "hook:ready",
      "class:update:0.05",
      "hook:update:0.05",
    ]);
  });

  it("更新順が「親 → 子（追加順）」で固定される", () => {
    const order: string[] = [];
    const game = new Game();
    const scene = new Scene("Root");

    const parent = scene.add(new Node("Parent"));
    const childA = parent.add(new Node("ChildA"));
    const childB = parent.add(new Node("ChildB"));
    const grandChild = childA.add(new Node("GrandChild"));

    scene.onUpdate(() => order.push("Root"));
    parent.onUpdate(() => order.push("Parent"));
    childA.onUpdate(() => order.push("ChildA"));
    grandChild.onUpdate(() => order.push("GrandChild"));
    childB.onUpdate(() => order.push("ChildB"));

    game.start(scene);
    game.step(0.016);

    expect(order).toEqual(["Root", "Parent", "ChildA", "GrandChild", "ChildB"]);
  });

  it("onUpdate 中の destroy() はフレーム末尾に遅延削除され、ループを破壊しない", () => {
    const log: string[] = [];
    const game = new Game();
    const scene = new Scene();

    const first = scene.add(new Node("First"));
    const second = scene.add(new Node("Second"));

    first.onUpdate(() => {
      log.push("first:update");
      first.destroy();
      // destroy() 直後でもフレーム末尾まではまだツリーに残っている
      expect(first.isDestroyed).toBe(false);
    });
    first.onDestroy(() => log.push("first:destroy"));
    second.onUpdate(() => log.push("second:update"));

    game.start(scene);
    game.step(0.016);

    expect(first.isDestroyed).toBe(true);
    expect(scene.children.length).toBe(1);
    expect(log).toEqual(["first:update", "second:update", "first:destroy"]);
  });

  it("getChild / getNode で型安全にノードを取得でき、循環参照はエラーになる", () => {
    class MarkerNode extends Node {}

    const root = new Node("Root");
    const marker = root.add(new MarkerNode("Target"));
    const nested = marker.add(new Node("Nested"));

    expect(root.getChild(MarkerNode)).toBe(marker);
    expect(root.getNode("Nested")).toBe(nested);
    expect(root.getNode("Target", MarkerNode)).toBe(marker);
    expect(() => nested.add(root)).toThrow();
  });
});

describe("core/Game & Loop", () => {
  it("dt の上限クランプと固定タイムステップが正しく動作する", () => {
    const updateDts: number[] = [];
    const fixedDts: number[] = [];

    const game = new Game({ fixedDeltaTime: 0.02, maxDeltaTime: 0.05 });
    const scene = new Scene();
    const node = scene.add(new Node());
    node.onUpdate((dt) => updateDts.push(dt));
    node.onFixedUpdate((dt) => fixedDts.push(dt));

    game.start(scene);
    // 1.0秒を渡しても maxDeltaTime (0.05) にクランプされ、fixedUpdate は 2回 (0.02 * 2) 走る
    game.step(1.0);

    expect(updateDts).toEqual([0.05]);
    expect(fixedDts).toEqual([0.02, 0.02]);
  });

  it("changeScene で onExit / onEnter が発火し、input ファサードがバックエンドに委譲される", () => {
    const events: string[] = [];
    const isDownMock = vi.fn((key: string) => key === "ArrowRight");

    const game = new Game({
      platform: {
        input: {
          beginFrame() {},
          endFrame() {},
          isDown: isDownMock,
          isPressed: () => false,
          isReleased: () => false,
          mouseX: 0,
          mouseY: 0,
          isMouseDown: () => false,
          isMousePressed: () => false,
          isMouseReleased: () => false,
          dispose() {},
        },
      },
    });

    const scene1 = new Scene("S1");
    scene1.onEnter(() => events.push("S1:enter"));
    scene1.onExit(() => events.push("S1:exit"));

    const scene2 = new Scene("S2");
    scene2.onEnter(() => events.push("S2:enter"));

    game.start(scene1);
    expect(input.isDown("ArrowRight")).toBe(true);
    expect(isDownMock).toHaveBeenCalledWith("ArrowRight");

    game.changeScene(scene2);
    expect(events).toEqual(["S1:enter", "S1:exit", "S2:enter"]);
  });
});
