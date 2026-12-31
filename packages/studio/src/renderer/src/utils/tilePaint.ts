import { degToRad } from "koma-js";
import type { ResolvedViewportNode } from "./viewport2d.js";

export interface TileCell {
  row: number;
  col: number;
}

/**
 * ワールド座標を TileMap のローカルセル座標（row, col）へ変換する
 */
export function worldToTileCell(
  worldX: number,
  worldY: number,
  tileMapItem: Pick<
    ResolvedViewportNode,
    "worldX" | "worldY" | "worldAngle" | "worldScaleX" | "worldScaleY"
  >,
  tileWidth: number,
  tileHeight: number,
): TileCell | null {
  if (tileWidth <= 0 || tileHeight <= 0) return null;
  if (Math.abs(tileMapItem.worldScaleX) < 1e-6 || Math.abs(tileMapItem.worldScaleY) < 1e-6) {
    return null;
  }

  const rad = -degToRad(tileMapItem.worldAngle);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = worldX - tileMapItem.worldX;
  const dy = worldY - tileMapItem.worldY;

  const localX = (dx * cos - dy * sin) / tileMapItem.worldScaleX;
  const localY = (dx * sin + dy * cos) / tileMapItem.worldScaleY;

  const col = Math.floor(localX / tileWidth);
  const row = Math.floor(localY / tileHeight);
  if (row < 0 || col < 0) return null;
  return { row, col };
}

/**
 * タイル配列の指定セルを書き換えた新しい 2 次元配列を返す（必要に応じて自動拡張）
 */
export function paintTileCell(
  rawData: unknown,
  row: number,
  col: number,
  tileId: number,
): number[][] {
  const source = Array.isArray(rawData) ? rawData : [];
  let maxCols = 0;
  for (const r of source) {
    if (Array.isArray(r) && r.length > maxCols) {
      maxCols = r.length;
    }
  }

  const grid: number[][] = source.map((r) => {
    const rowArr = Array.isArray(r) ? r : [];
    const normalized = Array.from({ length: maxCols }, (_, c) => Number(rowArr[c] ?? 0) || 0);
    return normalized;
  });

  if (row < 0 || col < 0) return grid;

  const normalizedId = Math.max(0, Math.floor(tileId));
  const outOfBounds = row >= grid.length || col >= maxCols;
  if (outOfBounds && normalizedId === 0) {
    return grid;
  }

  const nextCols = Math.max(maxCols, col + 1);
  if (nextCols > maxCols) {
    for (const r of grid) {
      while (r.length < nextCols) r.push(0);
    }
  }
  while (grid.length <= row) {
    grid.push(Array.from({ length: nextCols }, () => 0));
  }

  const targetRow = grid[row];
  if (targetRow) {
    targetRow[col] = normalizedId;
  }
  return grid;
}

/**
 * colorMap と既存タイル配列からパレット候補の正のタイル ID 一覧を昇順で返す
 */
export function collectTilePaletteIds(colorMap: unknown, rawData: unknown): number[] {
  const ids = new Set<number>();

  if (colorMap && typeof colorMap === "object" && !Array.isArray(colorMap)) {
    for (const key of Object.keys(colorMap as Record<string, unknown>)) {
      const n = Number(key);
      if (Number.isInteger(n) && n > 0) ids.add(n);
    }
  }

  if (Array.isArray(rawData)) {
    for (const r of rawData) {
      if (!Array.isArray(r)) continue;
      for (const cell of r) {
        const n = Number(cell);
        if (Number.isInteger(n) && n > 0) ids.add(n);
      }
    }
  }

  if (ids.size === 0) ids.add(1);
  return Array.from(ids).sort((a, b) => a - b);
}
