import { KomaError } from "../core/errors.js";
import type {
  Renderer,
  RenderTransform,
  ShapeDrawStyle,
  SpriteDrawOptions,
  TextDrawStyle,
} from "../core/Platform.js";
import { Color } from "../math/Color.js";
import { degToRad } from "../math/utils.js";

function toCssColor(color: Color | string): string {
  return color instanceof Color ? color.toCss() : color;
}

export interface Canvas2DRendererOptions {
  /** 高 DPI（Retina 等）に合わせて内部解像度をスケーリングするか（デフォルト true） */
  pixelRatio?: number;
}

/**
 * HTML5 Canvas 2D API を用いた描画バックエンド
 */
export class Canvas2DRenderer implements Renderer {
  readonly width: number;
  readonly height: number;
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly dpr: number;

  constructor(
    canvas: HTMLCanvasElement,
    width: number = 800,
    height: number = 600,
    options: Canvas2DRendererOptions = {},
  ) {
    this.canvas = canvas;
    this.width = width;
    this.height = height;

    const defaultDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    this.dpr = options.pixelRatio ?? defaultDpr;

    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    const context = this.canvas.getContext("2d");
    if (!context) {
      throw new KomaError(
        "RENDERER_INIT_FAILED",
        "Canvas 2D コンテキスト（getContext('2d')）の取得に失敗しました。",
      );
    }
    this.ctx = context;
  }

  beginFrame(clearColor: Color | string): void {
    this.resetCamera();
    this.ctx.fillStyle = toCssColor(clearColor);
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  endFrame(): void {
    // Canvas 2D は即時描画のため特別なフラッシュ処理は不要
  }

  setCamera(x: number, y: number, zoom: number, angle: number): void {
    this.resetCamera();
    this.ctx.translate(this.width / 2, this.height / 2);
    this.ctx.scale(zoom, zoom);
    if (angle !== 0) {
      this.ctx.rotate(-degToRad(angle));
    }
    this.ctx.translate(-x, -y);
  }

  resetCamera(): void {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private applyNodeTransform(transform: RenderTransform): void {
    this.ctx.translate(transform.x, transform.y);
    if (transform.angle !== 0) {
      this.ctx.rotate(degToRad(transform.angle));
    }
    if (transform.scaleX !== 1 || transform.scaleY !== 1) {
      this.ctx.scale(transform.scaleX, transform.scaleY);
    }
  }

  drawSprite(image: unknown, transform: RenderTransform, options: SpriteDrawOptions = {}): void {
    const source = image as CanvasImageSource & { width?: number; height?: number };
    const drawWidth = options.width ?? options.srcW ?? source.width ?? 0;
    const drawHeight = options.height ?? options.srcH ?? source.height ?? 0;
    if (drawWidth <= 0 || drawHeight <= 0) return;

    const anchorX = options.anchorX ?? 0.5;
    const anchorY = options.anchorY ?? 0.5;

    this.ctx.save();
    this.applyNodeTransform(transform);
    if (options.flipX || options.flipY) {
      this.ctx.scale(options.flipX ? -1 : 1, options.flipY ? -1 : 1);
    }
    if (options.alpha !== undefined) {
      this.ctx.globalAlpha *= options.alpha;
    }

    const dx = -drawWidth * anchorX || 0;
    const dy = -drawHeight * anchorY || 0;
    if (
      options.srcX !== undefined &&
      options.srcY !== undefined &&
      options.srcW !== undefined &&
      options.srcH !== undefined
    ) {
      this.ctx.drawImage(
        source,
        options.srcX,
        options.srcY,
        options.srcW,
        options.srcH,
        dx,
        dy,
        drawWidth,
        drawHeight,
      );
    } else {
      this.ctx.drawImage(source, dx, dy, drawWidth, drawHeight);
    }
    this.ctx.restore();
  }

  drawRect(
    x: number,
    y: number,
    width: number,
    height: number,
    transform: RenderTransform,
    style: ShapeDrawStyle,
  ): void {
    this.ctx.save();
    this.applyNodeTransform(transform);
    if (style.alpha !== undefined) {
      this.ctx.globalAlpha *= style.alpha;
    }

    if (style.fillColor !== undefined) {
      this.ctx.fillStyle = toCssColor(style.fillColor);
      this.ctx.fillRect(x, y, width, height);
    }
    if (style.strokeColor !== undefined) {
      this.ctx.strokeStyle = toCssColor(style.strokeColor);
      this.ctx.lineWidth = style.lineWidth ?? 1;
      this.ctx.strokeRect(x, y, width, height);
    }
    this.ctx.restore();
  }

  drawCircle(radius: number, transform: RenderTransform, style: ShapeDrawStyle): void {
    this.ctx.save();
    this.applyNodeTransform(transform);
    if (style.alpha !== undefined) {
      this.ctx.globalAlpha *= style.alpha;
    }

    this.ctx.beginPath();
    this.ctx.arc(0, 0, radius, 0, Math.PI * 2);

    if (style.fillColor !== undefined) {
      this.ctx.fillStyle = toCssColor(style.fillColor);
      this.ctx.fill();
    }
    if (style.strokeColor !== undefined) {
      this.ctx.strokeStyle = toCssColor(style.strokeColor);
      this.ctx.lineWidth = style.lineWidth ?? 1;
      this.ctx.stroke();
    }
    this.ctx.restore();
  }

  drawLine(x1: number, y1: number, x2: number, y2: number, style: ShapeDrawStyle): void {
    this.ctx.save();
    if (style.alpha !== undefined) {
      this.ctx.globalAlpha *= style.alpha;
    }
    this.ctx.strokeStyle = toCssColor(style.strokeColor ?? style.fillColor ?? Color.WHITE);
    this.ctx.lineWidth = style.lineWidth ?? 1;
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
    this.ctx.restore();
  }

  drawText(text: string, transform: RenderTransform, style: TextDrawStyle): void {
    this.ctx.save();
    this.applyNodeTransform(transform);
    if (style.alpha !== undefined) {
      this.ctx.globalAlpha *= style.alpha;
    }
    if (style.font) {
      this.ctx.font = style.font;
    }
    if (style.align) {
      this.ctx.textAlign = style.align;
    }
    if (style.baseline) {
      this.ctx.textBaseline = style.baseline;
    }
    this.ctx.fillStyle = toCssColor(style.color ?? Color.WHITE);
    this.ctx.fillText(text, 0, 0);
    this.ctx.restore();
  }
}

