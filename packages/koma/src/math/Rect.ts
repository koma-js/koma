import { Vec2 } from "./Vec2.js";

/**
 * 2次元矩形領域（左上座標と幅・高さで表現する）
 */
export class Rect {
  constructor(
    public x: number = 0,
    public y: number = 0,
    public width: number = 0,
    public height: number = 0,
  ) {}

  /** 中心座標 (cx, cy) とサイズから矩形を生成する */
  static fromCenter(cx: number, cy: number, width: number, height: number): Rect {
    return new Rect(cx - width / 2, cy - height / 2, width, height);
  }

  /** 左端の X 座標 */
  get left(): number {
    return this.x;
  }

  /** 右端の X 座標 */
  get right(): number {
    return this.x + this.width;
  }

  /** 上端の Y 座標 */
  get top(): number {
    return this.y;
  }

  /** 下端の Y 座標 */
  get bottom(): number {
    return this.y + this.height;
  }

  /** 中心の X 座標 */
  get centerX(): number {
    return this.x + this.width / 2;
  }

  /** 中心の Y 座標 */
  get centerY(): number {
    return this.y + this.height / 2;
  }

  /** 中心座標を Vec2 として返す */
  get center(): Vec2 {
    return new Vec2(this.centerX, this.centerY);
  }

  /** 同じ値を持つ新しい Rect を複製する */
  clone(): Rect {
    return new Rect(this.x, this.y, this.width, this.height);
  }

  /** 指定した点 (px, py) が矩形の内部（境界含む）にあるか判定する */
  contains(px: number, py: number): boolean {
    return px >= this.left && px <= this.right && py >= this.top && py <= this.bottom;
  }

  /** 別の矩形と重なっているか（AABB 交差判定）を返す */
  intersects(other: Rect): boolean {
    return (
      this.left < other.right &&
      this.right > other.left &&
      this.top < other.bottom &&
      this.bottom > other.top
    );
  }
}

