import { describe, expect, it } from "vitest";
import {
  clamp,
  Color,
  degToRad,
  Easing,
  lerp,
  radToDeg,
  randomInt,
  randomRange,
  Rect,
  Vec2,
} from "../../src/index.js";

describe("math/utils", () => {
  it("clamp は値を範囲内に制限する", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it("lerp は2値間を線形補間する", () => {
    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(lerp(10, 20, 1)).toBe(20);
  });

  it("degToRad / radToDeg は度数法と弧度法を相互変換する", () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI);
    expect(radToDeg(Math.PI / 2)).toBeCloseTo(90);
  });

  it("randomRange / randomInt は指定範囲内の値を返す", () => {
    for (let i = 0; i < 30; i++) {
      const r = randomRange(10, 20);
      expect(r).toBeGreaterThanOrEqual(10);
      expect(r).toBeLessThan(20);

      const n = randomInt(1, 3);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(3);
    }
  });
});

describe("math/Vec2", () => {
  it("基本演算（加算・減算・スカラー倍・内積）が正しく計算される", () => {
    const a = new Vec2(3, 4);
    const b = new Vec2(1, 2);

    expect(a.add(b).equals(new Vec2(4, 6))).toBe(true);
    expect(a.sub(b).equals(new Vec2(2, 2))).toBe(true);
    expect(a.scale(2).equals(new Vec2(6, 8))).toBe(true);
    expect(a.dot(b)).toBe(11);
  });

  it("長さ・正規化・距離・回転・補間が正しく計算される", () => {
    const v = new Vec2(3, 4);
    expect(v.length()).toBe(5);
    expect(v.lengthSquared()).toBe(25);

    const norm = v.normalize();
    expect(norm.x).toBeCloseTo(0.6);
    expect(norm.y).toBeCloseTo(0.8);
    expect(Vec2.zero().normalize().equals(Vec2.zero())).toBe(true);

    expect(new Vec2(0, 0).distanceTo(new Vec2(3, 4))).toBe(5);

    const rotated = new Vec2(1, 0).rotate(90);
    expect(rotated.x).toBeCloseTo(0);
    expect(rotated.y).toBeCloseTo(1);

    const fromAngle = Vec2.fromAngle(90);
    expect(fromAngle.x).toBeCloseTo(0);
    expect(fromAngle.y).toBeCloseTo(1);

    expect(new Vec2(0, 0).lerp(new Vec2(10, 20), 0.5).equals(new Vec2(5, 10))).toBe(true);
  });
});

describe("math/Rect", () => {
  it("境界座標・中心座標・内包判定・交差判定が正しく動作する", () => {
    const r1 = Rect.fromCenter(100, 100, 40, 20);
    expect(r1.left).toBe(80);
    expect(r1.right).toBe(120);
    expect(r1.top).toBe(90);
    expect(r1.bottom).toBe(110);
    expect(r1.center.equals(new Vec2(100, 100))).toBe(true);

    expect(r1.contains(100, 100)).toBe(true);
    expect(r1.contains(80, 90)).toBe(true);
    expect(r1.contains(79, 100)).toBe(false);

    const r2 = new Rect(110, 100, 20, 20);
    const r3 = new Rect(120, 100, 20, 20);
    expect(r1.intersects(r2)).toBe(true);
    expect(r1.intersects(r3)).toBe(false);
  });
});

describe("math/Color", () => {
  it("値域クランプ・Hex変換・CSS変換・補間が正しく動作する", () => {
    const clamped = new Color(300, -10, 128, 1.5);
    expect(clamped.r).toBe(255);
    expect(clamped.g).toBe(0);
    expect(clamped.b).toBe(128);
    expect(clamped.a).toBe(1);

    const c6 = Color.fromHex("#ff8000");
    expect(c6.toCss()).toBe("rgba(255, 128, 0, 1)");
    expect(c6.toHex()).toBe("#ff8000");

    const c3 = Color.fromHex("#f0a");
    expect(c3.r).toBe(255);
    expect(c3.g).toBe(0);
    expect(c3.b).toBe(170);

    const c8 = Color.fromHex("#00ff0080");
    expect(c8.a).toBeCloseTo(128 / 255);

    expect(() => Color.fromHex("#12345")).toThrow();

    const mixed = Color.BLACK.lerp(Color.WHITE, 0.5);
    expect(mixed.r).toBe(128);
    expect(mixed.withAlpha(0.5).a).toBe(0.5);

    expect(Color.from(Color.RED)).toBe(Color.RED);
    expect(Color.from("#00ff00").g).toBe(255);
  });
});

describe("math/Easing", () => {
  it("各イージング関数が境界値 t=0 / t=1 で期待通りの値を返す", () => {
    expect(Easing.linear(0.5)).toBe(0.5);
    for (const fn of Object.values(Easing)) {
      expect(fn(0)).toBeCloseTo(0);
      expect(fn(1)).toBeCloseTo(1);
    }
    expect(Easing.outQuad(0.5)).toBeGreaterThan(0.5);
    expect(Easing.inQuad(0.5)).toBeLessThan(0.5);
  });
});

