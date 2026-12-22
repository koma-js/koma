import { Signal } from "../core/Signal.js";
import { Rect } from "../math/Rect.js";
import { clamp } from "../math/utils.js";
import { Node2D } from "./Node2D.js";
import { type Collider2DLike, registerColliderStepHandler } from "./pipeline2d.js";

export type ColliderShape =
  | { kind: "rect"; width: number; height: number }
  | { kind: "circle"; radius: number };

export interface Collider2DOptions {
  /** 自身が属する衝突レイヤー（ビットフラグ、デフォルト 1） */
  layer?: number;
  /** 衝突を検出する対象レイヤーのマスク（デフォルト 0xffffffff） */
  mask?: number;
  /** 判定の有効・無効（デフォルト true） */
  enabled?: boolean;
}

/**
 * 軽量な 2D 衝突判定（Trigger）ノード
 *
 * - 矩形（AABB）と円（Circle）の形状をサポートする。
 * - 固定ステップ更新ごとに判定し、`onEnter` / `onStay` / `onExit` シグナルを発火する。
 */
export class Collider2D extends Node2D implements Collider2DLike {
  override readonly type: string = "Collider2D";
  readonly isCollider2D = true as const;

  shape: ColliderShape;
  layer: number;
  mask: number;
  enabled: boolean;

  /** 他のコライダーと重なり始めた瞬間に発火する */
  readonly onEnter = new Signal<(other: Collider2D) => void>();
  /** 他のコライダーと重なり続けている間、毎固定ステップ発火する */
  readonly onStay = new Signal<(other: Collider2D) => void>();
  /** 他のコライダーと離れた瞬間に発火する */
  readonly onExit = new Signal<(other: Collider2D) => void>();

  /** 現在接触中のコライダー集合 */
  private readonly activeCollisions = new Set<Collider2D>();

  /** 現在いずれかのコライダーと接触中かどうか */
  get isColliding(): boolean {
    return this.activeCollisions.size > 0;
  }

  constructor(shape: ColliderShape, options: Collider2DOptions = {}) {
    super();
    this.shape = shape;
    this.layer = options.layer ?? 1;
    this.mask = options.mask ?? 0xffffffff;
    this.enabled = options.enabled ?? true;
  }

  /** 矩形（AABB）コライダーを生成する */
  static rect(width: number, height: number, options: Collider2DOptions = {}): Collider2D {
    return new Collider2D({ kind: "rect", width, height }, options);
  }

  /** 円形コライダーを生成する */
  static circle(radius: number, options: Collider2DOptions = {}): Collider2D {
    return new Collider2D({ kind: "circle", radius }, options);
  }

  /** ワールド座標系での矩形領域（AABB）を返す */
  getWorldRect(): Rect {
    const pos = this.globalPos;
    const sx = Math.abs(this.globalScaleX);
    const sy = Math.abs(this.globalScaleY);
    if (this.shape.kind === "rect") {
      return Rect.fromCenter(pos.x, pos.y, this.shape.width * sx, this.shape.height * sy);
    }
    const diameter = this.shape.radius * 2 * Math.max(sx, sy);
    return Rect.fromCenter(pos.x, pos.y, diameter, diameter);
  }

  /** 別の Collider2D と物理的に重なっているか判定する */
  intersects(other: Collider2D): boolean {
    if (this.shape.kind === "rect" && other.shape.kind === "rect") {
      return this.getWorldRect().intersects(other.getWorldRect());
    }
    if (this.shape.kind === "circle" && other.shape.kind === "circle") {
      return checkCircleCircle(this, other);
    }
    if (this.shape.kind === "rect" && other.shape.kind === "circle") {
      return checkRectCircle(this, other);
    }
    return checkRectCircle(other, this);
  }

  /** @internal */
  _updateCollisions(nextContacts: Set<Collider2D>): void {
    for (const prev of this.activeCollisions) {
      if (!nextContacts.has(prev)) {
        this.activeCollisions.delete(prev);
        this.onExit.emit(prev);
      }
    }

    for (const next of nextContacts) {
      if (this.activeCollisions.has(next)) {
        this.onStay.emit(next);
      } else {
        this.activeCollisions.add(next);
        this.onEnter.emit(next);
      }
    }
  }

  protected override cleanup(): void {
    this.activeCollisions.clear();
  }
}

function getWorldRadius(collider: Collider2D): number {
  if (collider.shape.kind !== "circle") return 0;
  const scale = Math.max(Math.abs(collider.globalScaleX), Math.abs(collider.globalScaleY));
  return collider.shape.radius * scale;
}

function checkCircleCircle(a: Collider2D, b: Collider2D): boolean {
  const posA = a.globalPos;
  const posB = b.globalPos;
  const rSum = getWorldRadius(a) + getWorldRadius(b);
  const dx = posB.x - posA.x;
  const dy = posB.y - posA.y;
  return dx * dx + dy * dy < rSum * rSum;
}

function checkRectCircle(rectCol: Collider2D, circleCol: Collider2D): boolean {
  const rect = rectCol.getWorldRect();
  const center = circleCol.globalPos;
  const radius = getWorldRadius(circleCol);

  const closestX = clamp(center.x, rect.left, rect.right);
  const closestY = clamp(center.y, rect.top, rect.bottom);
  const dx = center.x - closestX;
  const dy = center.y - closestY;
  return dx * dx + dy * dy < radius * radius;
}

// 2D パイプラインに衝突判定ステップを登録する
registerColliderStepHandler((rawColliders) => {
  const colliders = rawColliders as Collider2D[];
  const contactMap = new Map<Collider2D, Set<Collider2D>>();

  for (const c of colliders) {
    contactMap.set(c, new Set<Collider2D>());
  }

  for (let i = 0; i < colliders.length; i++) {
    const a = colliders[i]!;
    for (let j = i + 1; j < colliders.length; j++) {
      const b = colliders[j]!;
      const aWatchesB = (a.mask & b.layer) !== 0;
      const bWatchesA = (b.mask & a.layer) !== 0;
      if (!aWatchesB && !bWatchesA) continue;

      if (a.intersects(b)) {
        if (aWatchesB) contactMap.get(a)!.add(b);
        if (bWatchesA) contactMap.get(b)!.add(a);
      }
    }
  }

  for (const c of colliders) {
    if (c.isDestroyed) continue;
    c._updateCollisions(contactMap.get(c)!);
  }
});

