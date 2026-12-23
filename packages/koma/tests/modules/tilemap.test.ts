import { describe, expect, it } from "vitest";
import { createHeadlessPlatform, Game, KomaError, Scene } from "../../src/index.js";
import { TileMap } from "../../src/modules/tilemap/index.js";

describe("modules/tilemap", () => {
  it("setData / getTile / setTile と座標変換（worldToTile / tileToWorld）が正しく動作する", () => {
    const map = new TileMap({ tileWidth: 32, tileHeight: 16 }).pos(100, 50);
    map.setData([
      [1, 0, 2],
      [0, 1, 0],
    ]);

    expect(map.rows).toBe(2);
    expect(map.cols).toBe(3);
    expect(map.getTile(0, 0)).toBe(1);
    expect(map.getTile(2, 0)).toBe(2);
    expect(map.getTile(99, 99)).toBe(0);

    map.setTile(1, 0, 3);
    expect(map.getTile(1, 0)).toBe(3);

    // ワールド座標 (100 + 40, 50 + 20) -> col=1, row=1
    expect(map.worldToTile(140, 70)).toEqual({ col: 1, row: 1 });
    expect(map.tileToWorld(1, 1).x).toBe(132);
    expect(map.tileToWorld(1, 1).y).toBe(66);
    expect(map.tileToWorld(1, 1, true).x).toBe(148);
    expect(map.tileToWorld(1, 1, true).y).toBe(74);
  });

  it("isSolidTile / isSolidAt で壁タイル判定ができる", () => {
    const map = new TileMap({
      tileWidth: 32,
      tileHeight: 32,
      solidTiles: [1],
    }).setData([
      [1, 0],
      [0, 2],
    ]);

    expect(map.isSolidAt(10, 10)).toBe(true);
    expect(map.isSolidAt(40, 10)).toBe(false);
    expect(map.isSolidAt(40, 40)).toBe(false);

    map.setSolidTiles([1, 2]);
    expect(map.isSolidAt(40, 40)).toBe(true);
  });

  it("colorMap による単色タイル描画で 0 をスキップして描画する", () => {
    const platform = createHeadlessPlatform();
    const game = new Game({ platform });
    const scene = new Scene();

    const map = scene.add(
      new TileMap({
        tileWidth: 16,
        tileHeight: 16,
        colorMap: { 1: "#ff0000", 2: "#00ff00" },
      }).setData([
        [1, 0],
        [0, 2],
      ]),
    );

    game.start(scene);
    platform.renderer.clearLog();
    game.step(0.016);

    const rects = platform.renderer.drawCalls.filter((c) => c.type === "drawRect");
    expect(rects).toHaveLength(2);
    expect(map.rows).toBe(2);
  });

  it("タイルシート画像から切り出し座標を計算して drawSprite を呼ぶ", () => {
    const platform = createHeadlessPlatform();
    const game = new Game({ platform });
    const scene = new Scene();

    const sheetMock = { width: 64, height: 64 };
    platform.assets.register("tiles.png", sheetMock);

    scene.add(
      new TileMap({
        tileWidth: 32,
        tileHeight: 32,
        source: "tiles.png",
      }).setData([
        [1, 2],
        [3, 4],
      ]),
    );

    game.start(scene);
    platform.renderer.clearLog();
    game.step(0.016);

    const sprites = platform.renderer.drawCalls.filter((c) => c.type === "drawSprite");
    expect(sprites).toHaveLength(4);

    // タイルID 4 (index=3, columns=2) -> col=1 (srcX=32), row=1 (srcY=32)
    const fourthOpts = sprites[3]?.args[2] as { srcX: number; srcY: number; srcW: number; srcH: number };
    expect(fourthOpts.srcX).toBe(32);
    expect(fourthOpts.srcY).toBe(32);
    expect(fourthOpts.srcW).toBe(32);
    expect(fourthOpts.srcH).toBe(32);
  });

  it("不正な tileWidth / tileHeight に対して KomaError(INVALID_ARGUMENT) を投げる", () => {
    expect(() => new TileMap({ tileWidth: 0, tileHeight: 32 })).toThrowError(KomaError);
    expect(() => new TileMap({ tileWidth: 32, tileHeight: -10 })).toThrowError(KomaError);
  });
});

