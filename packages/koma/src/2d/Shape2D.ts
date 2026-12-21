import type { Renderer, ShapeDrawStyle } from "../core/Platform.js";
import { Color } from "../math/Color.js";
import { Node2D } from "./Node2D.js";

export type Shape2DKind =
  | { kind: "rect"; width: number; height: number; anchorX: number; anchorY: number }
  | { kind: "circle"; radius: number };

export interface Shape2DOptions extends ShapeDrawStyle {
  anchorX?: number;
  anchorY?: number;
}

/**
 * 矩形や円などの基本図形を描画する 2D ノード
 */
export class Shape2D extends Node2D {
  override readonly type: string = "Shape2D";

  shape: Shape2DKind;
  fillColor?: Color | string;
  strokeColor?: Color | string;
  lineWidth: number;
  alpha: number;

  constructor(shape: Shape2DKind, style: ShapeDrawStyle = {}) {
    super();
    this.shape = shape;
    this.fillColor = style.fillColor ?? Color.WHITE;
    this.strokeColor = style.strokeColor;
    this.lineWidth = style.lineWidth ?? 1;
    this.alpha = style.alpha ?? 1;
  }

  /** 矩形ノードを生成する（デフォルトの基準点は中心 0.5, 0.5） */
  static rect(width: number, height: number, options: Shape2DOptions = {}): Shape2D {
    return new Shape2D(
      {
        kind: "rect",
        width,
        height,
        anchorX: options.anchorX ?? 0.5,
        anchorY: options.anchorY ?? 0.5,
      },
      options,
    );
  }

  /** 円ノードを生成する */
  static circle(radius: number, options: ShapeDrawStyle = {}): Shape2D {
    return new Shape2D({ kind: "circle", radius }, options);
  }

  protected override render(renderer: Renderer): void {
    const transform = this.getWorldTransform();
    const style: ShapeDrawStyle = {
      fillColor: this.fillColor,
      strokeColor: this.strokeColor,
      lineWidth: this.lineWidth,
      alpha: this.alpha,
    };

    if (this.shape.kind === "rect") {
      const offsetX = -this.shape.width * this.shape.anchorX;
      const offsetY = -this.shape.height * this.shape.anchorY;
      renderer.drawRect(offsetX, offsetY, this.shape.width, this.shape.height, transform, style);
    } else {
      renderer.drawCircle(this.shape.radius, transform, style);
    }
  }
}

