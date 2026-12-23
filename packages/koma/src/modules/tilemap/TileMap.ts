import { ImageSourceResolver } from "../../2d/imageResolver.js";
import { Node2D } from "../../2d/Node2D.js";
import { KomaError } from "../../core/errors.js";
import type { Renderer, RenderTransform } from "../../core/Platform.js";
import type { Color } from "../../math/Color.js";
import { Vec2 } from "../../math/Vec2.js";

/** タイルセットおよびマップ設定 */
export interface TileSetOptions {
  /** 1 タイルの幅（ピクセル、1以上） */
  tileWidth: number;
  /** 1 タイルの高さ（ピクセル、1以上） */
  tileHeight: number;
  /** タイルシート画像パスまたは画像オブジェクト */
  source?: string | unknown;
  /** タイルシートの横方向タイル数（未指定時は画像幅から自動算出） */
  columns?: number;
  /** タイルシートの開始タイル ID（デフォルト 1。0以下は空タイル） */
  firstGid?: number;
  /** 画像を使わない簡易描画用のタイル ID → 色マップ */
  colorMap?: Record<number, Color | string>;
  /** 通行不可として扱うタイル ID 一覧 */
  solidTiles?: number[];
}

export interface TileCoord {
  col: number;
  row: number;
}

/**
 * 2次元配列のタイルマップを高速管理・描画する 2D ノード
 *
 * - タイルを 1 つずつ `Sprite` ノードにせず、2次元配列データとして保持し一括描画する。
 * - 画像切り出し描画に加え、単色矩形（`colorMap`）によるプロトタイピングにも対応する。
 */
export class TileMap extends Node2D {
  override readonly type: string = "TileMap";

  readonly tileWidth: number;
  readonly tileHeight: number;
  source?: string | unknown;
  columns?: number;
  firstGid: number;
  colorMap: Record<number, Color | string>;

  private grid: number[][] = [];
  private solidSet: Set<number>;
  private readonly imageResolver = new ImageSourceResolver();

  constructor(options: TileSetOptions) {
    super("TileMap");

    if (!Number.isFinite(options.tileWidth) || options.tileWidth <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `TileMap の tileWidth は 0 より大きい値である必要があります: ${options.tileWidth}`,
      );
    }
    if (!Number.isFinite(options.tileHeight) || options.tileHeight <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `TileMap の tileHeight は 0 より大きい値である必要があります: ${options.tileHeight}`,
      );
    }

    this.tileWidth = options.tileWidth;
    this.tileHeight = options.tileHeight;
    this.source = options.source;
    this.columns = options.columns;
    this.firstGid = options.firstGid ?? 1;
    this.colorMap = options.colorMap ? { ...options.colorMap } : {};
    this.solidSet = new Set(options.solidTiles ?? []);
  }

  /** マップの行数 */
  get rows(): number {
    return this.grid.length;
  }

  /** マップの列数（先頭行基準） */
  get cols(): number {
    return this.grid[0]?.length ?? 0;
  }

  /**
   * 2次元配列のタイルデータを設定する（0 または負数は空タイル）
   */
  setData(grid: readonly (readonly number[])[]): this {
    this.grid = grid.map((row) => [...row]);
    return this;
  }

  /** 指定座標 (col, row) のタイル ID を取得する（範囲外は 0） */
  getTile(col: number, row: number): number {
    if (row < 0 || row >= this.grid.length) return 0;
    const rowData = this.grid[row];
    if (!rowData || col < 0 || col >= rowData.length) return 0;
    return rowData[col] ?? 0;
  }

  /** 指定座標 (col, row) のタイル ID を書き換える */
  setTile(col: number, row: number, tileId: number): this {
    if (row < 0 || row >= this.grid.length) return this;
    const rowData = this.grid[row];
    if (!rowData || col < 0 || col >= rowData.length) return this;
    rowData[col] = tileId;
    return this;
  }

  /** 通行不可とするタイル ID 一覧を設定する */
  setSolidTiles(tileIds: readonly number[]): this {
    this.solidSet = new Set(tileIds);
    return this;
  }

  /** ワールド座標 (wx, wy) をタイル座標 (col, row) に変換する */
  worldToTile(wx: number, wy: number): TileCoord {
    const t = this.getWorldTransform();
    const sx = t.scaleX !== 0 ? t.scaleX : 1;
    const sy = t.scaleY !== 0 ? t.scaleY : 1;
    const localX = (wx - t.x) / sx;
    const localY = (wy - t.y) / sy;

    return {
      col: Math.floor(localX / this.tileWidth),
      row: Math.floor(localY / this.tileHeight),
    };
  }

  /** タイル座標 (col, row) をワールド座標へ変換する（centered=true でタイル中心） */
  tileToWorld(col: number, row: number, centered: boolean = false): Vec2 {
    const t = this.getWorldTransform();
    const offsetX = centered ? this.tileWidth * 0.5 : 0;
    const offsetY = centered ? this.tileHeight * 0.5 : 0;
    return new Vec2(
      t.x + (col * this.tileWidth + offsetX) * t.scaleX,
      t.y + (row * this.tileHeight + offsetY) * t.scaleY,
    );
  }

  /** 指定タイル座標が通行不可（Solid）か判定する */
  isSolidTile(col: number, row: number): boolean {
    const tileId = this.getTile(col, row);
    return tileId > 0 && this.solidSet.has(tileId);
  }

  /** 指定したワールド座標が通行不可タイル上にあるか判定する */
  isSolidAt(wx: number, wy: number): boolean {
    const { col, row } = this.worldToTile(wx, wy);
    return this.isSolidTile(col, row);
  }

  protected override render(renderer: Renderer): void {
    if (this.grid.length === 0) return;

    const baseTransform = this.getWorldTransform();
    const image =
      this.source !== undefined
        ? this.imageResolver.resolve(this.source, "タイルセット画像")
        : undefined;

    let sheetCols = this.columns ?? 0;
    if (image !== undefined && sheetCols <= 0) {
      const imgWidth = (image as { width?: number }).width ?? 0;
      if (imgWidth > 0) {
        sheetCols = Math.floor(imgWidth / this.tileWidth);
      }
    }

    for (let row = 0; row < this.grid.length; row++) {
      const rowData = this.grid[row]!;
      for (let col = 0; col < rowData.length; col++) {
        const tileId = rowData[col]!;
        if (tileId <= 0) continue;

        const tileTransform: RenderTransform = {
          x: baseTransform.x + col * this.tileWidth * baseTransform.scaleX,
          y: baseTransform.y + row * this.tileHeight * baseTransform.scaleY,
          angle: baseTransform.angle,
          scaleX: baseTransform.scaleX,
          scaleY: baseTransform.scaleY,
        };

        if (image !== undefined && sheetCols > 0) {
          const index = tileId - this.firstGid;
          if (index < 0) continue;
          const srcX = (index % sheetCols) * this.tileWidth;
          const srcY = Math.floor(index / sheetCols) * this.tileHeight;

          renderer.drawSprite(image, tileTransform, {
            srcX,
            srcY,
            srcW: this.tileWidth,
            srcH: this.tileHeight,
            width: this.tileWidth,
            height: this.tileHeight,
            anchorX: 0,
            anchorY: 0,
          });
        } else {
          const fillColor = this.colorMap[tileId];
          if (fillColor !== undefined) {
            renderer.drawRect(0, 0, this.tileWidth, this.tileHeight, tileTransform, { fillColor });
          }
        }
      }
    }
  }
}

