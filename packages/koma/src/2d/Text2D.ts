import type { Renderer, TextDrawStyle } from "../core/Platform.js";
import { Color } from "../math/Color.js";
import { Node2D } from "./Node2D.js";

/**
 * テキストを描画する 2D ノード
 */
export class Text2D extends Node2D {
  override readonly type: string = "Text2D";

  text: string;
  font: string;
  color: Color | string;
  align: "left" | "center" | "right";
  baseline: "top" | "middle" | "bottom";
  alpha: number;

  constructor(text: string = "", style: TextDrawStyle = {}) {
    super();
    this.text = text;
    this.font = style.font ?? "16px sans-serif";
    this.color = style.color ?? Color.WHITE;
    this.align = style.align ?? "left";
    this.baseline = style.baseline ?? "top";
    this.alpha = style.alpha ?? 1;
  }

  protected override render(renderer: Renderer): void {
    renderer.drawText(this.text, this.getWorldTransform(), {
      font: this.font,
      color: this.color,
      align: this.align,
      baseline: this.baseline,
      alpha: this.alpha,
    });
  }
}

