import { describe, expect, it, vi } from "vitest";
import { createHeadlessPlatform, Game, KomaError, Scene } from "../../src/index.js";
import { ParticleSystem } from "../../src/modules/particles/index.js";

describe("modules/particles", () => {
  it("burst() でパーティクルが放出され、寿命後に onFinished が発火する", () => {
    const platform = createHeadlessPlatform();
    const game = new Game({ platform, maxDeltaTime: 10 });
    const scene = new Scene();

    const particles = scene.add(
      new ParticleSystem({
        maxParticles: 10,
        lifetime: 0.5,
        speed: 100,
        shape: "circle",
        startColor: "#ff0000",
      }),
    );
    const finished = vi.fn();
    particles.onFinished.connect(finished);

    game.start(scene);

    // 上限 10 に対して 15 個要求しても 10 個まで
    particles.burst(15);
    expect(particles.activeCount).toBe(10);

    // 0.25秒経過: まだ生存しており、drawCircle が 10 回呼ばれる
    platform.renderer.clearLog();
    game.step(0.25);
    expect(particles.activeCount).toBe(10);
    expect(platform.renderer.drawCalls.filter((c) => c.type === "drawCircle")).toHaveLength(10);
    expect(finished).not.toHaveBeenCalled();

    // さらに 0.3秒経過: 寿命 0.5s を超えて全消滅し onFinished 発火
    game.step(0.3);
    expect(particles.activeCount).toBe(0);
    expect(finished).toHaveBeenCalledTimes(1);
  });

  it("emitting=true と emitRate で連続放出され、rect 形状の描画も行える", () => {
    const platform = createHeadlessPlatform();
    const game = new Game({ platform, maxDeltaTime: 10 });
    const scene = new Scene();

    const particles = scene.add(
      new ParticleSystem({
        emitting: true,
        emitRate: 10,
        lifetime: 1.0,
        shape: "rect",
      }),
    );

    game.start(scene);
    platform.renderer.clearLog();
    // 0.5秒で 10 * 0.5 = 5 個放出
    game.step(0.5);

    expect(particles.activeCount).toBe(5);
    expect(platform.renderer.drawCalls.filter((c) => c.type === "drawRect")).toHaveLength(5);
  });

  it("space='world' と 'local' で親移動時の描画位置が正しく切り替わる", () => {
    const platform = createHeadlessPlatform();
    const game = new Game({ platform, maxDeltaTime: 10 });
    const scene = new Scene();

    const worldPs = scene.add(
      new ParticleSystem({ lifetime: 1.0, speed: 0, startSize: 10, space: "world" }),
    ).pos(100, 100);
    const localPs = scene.add(
      new ParticleSystem({ lifetime: 1.0, speed: 0, startSize: 10, space: "local" }),
    ).pos(100, 100);

    game.start(scene);
    worldPs.burst(1);
    localPs.burst(1);

    // 親を (200, 200) へ移動
    worldPs.pos(200, 200);
    localPs.pos(200, 200);

    platform.renderer.clearLog();
    game.step(0.1);

    const circles = platform.renderer.drawCalls.filter((c) => c.type === "drawCircle");
    expect(circles).toHaveLength(2);
    const firstTransform = circles[0]?.args[1] as { x: number; y: number };
    const secondTransform = circles[1]?.args[1] as { x: number; y: number };
    // world は放出時の (100, 100) に留まり、local は現在の親位置 (200, 200) に追従する
    expect(firstTransform.x).toBeCloseTo(100);
    expect(secondTransform.x).toBeCloseTo(200);
  });

  it("不正な maxParticles や burst 引数に対して KomaError を投げる", () => {
    expect(() => new ParticleSystem({ maxParticles: 0 })).toThrowError(KomaError);
    const ps = new ParticleSystem();
    expect(() => ps.burst(-5)).toThrowError(KomaError);
  });
});

