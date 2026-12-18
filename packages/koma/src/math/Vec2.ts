import { degToRad, lerp } from "./utils.js";

/**
 * 2次元ベクトル（座標や速度・大きさの表現に使用する）
 */
export class Vec2 {
  constructor(
    public x: number = 0,
    public y: number = 0,
  ) {}

  /** ゼロベクトル (0, 0) を生成する */
  static zero(): Vec2 {
    return new Vec2(0, 0);
  }

  /** 単位ベクトル (1, 1) を生成する */
  static one(): Vec2 {
    return new Vec2(1, 1);
  }

  /** 指定した角度（度数法）の単位方向ベクトルを生成する（0度は右方向 +X） */
  static fromAngle(degrees: number): Vec2 {
    const rad = degToRad(degrees);
    return new Vec2(Math.cos(rad), Math.sin(rad));
  }

  /** 同じ座標を持つ新しい Vec2 を複製する */
  clone(): Vec2 {
    return new Vec2(this.x, this.y);
  }

  /** 自身の座標を書き換える（メソッドチェーン対応） */
  set(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  /** 別のベクトルを加算した新しい Vec2 を返す */
  add(other: Vec2): Vec2 {
    return new Vec2(this.x + other.x, this.y + other.y);
  }

  /** 別のベクトルを減算した新しい Vec2 を返す */
  sub(other: Vec2): Vec2 {
    return new Vec2(this.x - other.x, this.y - other.y);
  }

  /** スカラー倍した新しい Vec2 を返す */
  scale(factor: number): Vec2 {
    return new Vec2(this.x * factor, this.y * factor);
  }

  /** 内積を計算する */
  dot(other: Vec2): number {
    return this.x * other.x + this.y * other.y;
  }

  /** ベクトルの長さの2乗を返す（平方根計算を避けたい比較時に有効） */
  lengthSquared(): number {
    return this.x * this.x + this.y * this.y;
  }

  /** ベクトルの長さを返す */
  length(): number {
    return Math.hypot(this.x, this.y);
  }

  /** 長さ1に正規化した新しい Vec2 を返す（ゼロベクトルの場合は (0, 0)） */
  normalize(): Vec2 {
    const len = this.length();
    if (len === 0) return Vec2.zero();
    return new Vec2(this.x / len, this.y / len);
  }

  /** 別の座標までの距離を返す */
  distanceTo(other: Vec2): number {
    return Math.hypot(other.x - this.x, other.y - this.y);
  }

  /** 指定した角度（度数法）だけ回転させた新しい Vec2 を返す */
  rotate(degrees: number): Vec2 {
    const rad = degToRad(degrees);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return new Vec2(this.x * cos - this.y * sin, this.x * sin + this.y * cos);
  }

  /** 別のベクトルとの線形補間結果を返す */
  lerp(target: Vec2, t: number): Vec2 {
    return new Vec2(lerp(this.x, target.x, t), lerp(this.y, target.y, t));
  }

  /** 他のベクトルと値が等しいか判定する */
  equals(other: Vec2): boolean {
    return this.x === other.x && this.y === other.y;
  }
}

