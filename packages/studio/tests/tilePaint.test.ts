import { describe, expect, it } from "vitest";
import { collectTilePaletteIds, paintTileCell, worldToTileCell } from "../src/renderer/src/utils/tilePaint.js";

describe("tilePaint", () => {
  it("worldToTileCell converts world coordinates with offset, scale, and rotation", () => {
    const item = {
      worldX: 100,
      worldY: 50,
      worldAngle: 0,
      worldScaleX: 1,
      worldScaleY: 1,
    };
    expect(worldToTileCell(140, 90, item, 32, 32)).toEqual({ row: 1, col: 1 });
    expect(worldToTileCell(95, 60, item, 32, 32)).toBeNull();

    const rotated = {
      worldX: 0,
      worldY: 0,
      worldAngle: 90,
      worldScaleX: 2,
      worldScaleY: 2,
    };
    // 90度回転・2倍スケール時、ワールド (0, 64) はローカル (32, 0) に相当
    expect(worldToTileCell(0, 64, rotated, 32, 32)).toEqual({ row: 0, col: 1 });
  });

  it("paintTileCell paints and auto-expands grid, and skips expansion when erasing out-of-bounds", () => {
    const base = [
      [1, 0],
      [0, 1],
    ];
    const painted = paintTileCell(base, 2, 3, 2);
    expect(painted).toEqual([
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 0, 2],
    ]);
    // 元の配列は破壊されない
    expect(base).toEqual([
      [1, 0],
      [0, 1],
    ]);

    const erased = paintTileCell(base, 0, 0, 0);
    expect(erased).toEqual([
      [0, 0],
      [0, 1],
    ]);

    const noExpand = paintTileCell(base, 5, 5, 0);
    expect(noExpand).toEqual(base);
  });

  it("collectTilePaletteIds merges colorMap keys and existing grid IDs", () => {
    expect(collectTilePaletteIds({ "1": "#fff", "3": "#f00" }, [[0, 2, 1]])).toEqual([1, 2, 3]);
    expect(collectTilePaletteIds({}, [])).toEqual([1]);
  });
});
