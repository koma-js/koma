import { KomaError } from "../core/errors.js";
import { clamp, lerp } from "./utils.js";

/**
 * RGBA 色表現（各成分は 0〜255、alpha は 0〜1）
 */
export class Color {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;

  constructor(r: number, g: number, b: number, a: number = 1) {
    this.r = Math.round(clamp(r, 0, 255));
    this.g = Math.round(clamp(g, 0, 255));
    this.b = Math.round(clamp(b, 0, 255));
    this.a = clamp(a, 0, 1);
  }

  /** よく使う色のプリセット */
  static readonly WHITE = new Color(255, 255, 255);
  static readonly BLACK = new Color(0, 0, 0);
  static readonly RED = new Color(255, 0, 0);
  static readonly GREEN = new Color(0, 255, 0);
  static readonly BLUE = new Color(0, 0, 255);
  static readonly TRANSPARENT = new Color(0, 0, 0, 0);

  /**
   * `Color` インスタンスまたは 16進カラーコード文字列を `Color` に変換する
   */
  static from(color: Color | string): Color {
    return color instanceof Color ? color : Color.fromHex(color);
  }

  /**
   * 16進カラーコード（例: "#ff00aa", "#f0a", "#ff00aa80"）から Color を生成する
   */
  static fromHex(hex: string): Color {
    const clean = hex.startsWith("#") ? hex.slice(1) : hex;

    // 3桁・4桁の短縮記法を6桁・8桁に展開する
    const normalized =
      clean.length === 3 || clean.length === 4
        ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
        : clean;

    if (normalized.length !== 6 && normalized.length !== 8) {
      throw new KomaError("INVALID_ARGUMENT", `不正な16進カラーコードです: "${hex}"`);
    }

    const r = Number.parseInt(normalized.slice(0, 2), 16);
    const g = Number.parseInt(normalized.slice(2, 4), 16);
    const b = Number.parseInt(normalized.slice(4, 6), 16);
    const a = normalized.length === 8 ? Number.parseInt(normalized.slice(6, 8), 16) / 255 : 1;

    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) || Number.isNaN(a)) {
      throw new KomaError("INVALID_ARGUMENT", `不正な16進カラーコードです: "${hex}"`);
    }

    return new Color(r, g, b, a);
  }

  /**
   * 別の色と線形補間した新しい Color を返す
   */
  lerp(target: Color, t: number): Color {
    return new Color(
      lerp(this.r, target.r, t),
      lerp(this.g, target.g, t),
      lerp(this.b, target.b, t),
      lerp(this.a, target.a, t),
    );
  }

  /**
   * 透明度だけを変更した新しい Color を返す
   */
  withAlpha(alpha: number): Color {
    return new Color(this.r, this.g, this.b, alpha);
  }

  /**
   * CSS の rgba(...) 文字列に変換する（Canvas 描画等で使用）
   */
  toCss(): string {
    return `rgba(${this.r}, ${this.g}, ${this.b}, ${this.a})`;
  }

  /**
   * 6桁の16進カラーコード（#rrggbb）に変換する
   */
  toHex(): string {
    const toHexByte = (v: number): string => v.toString(16).padStart(2, "0");
    return `#${toHexByte(this.r)}${toHexByte(this.g)}${toHexByte(this.b)}`;
  }
}

