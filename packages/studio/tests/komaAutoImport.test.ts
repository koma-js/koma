import { describe, expect, it } from "vitest";
import { collectKomaTypeDefinitions } from "../src/main/runtimeBundler.js";
import {
  buildAutoImportEdit,
  extractKomaExportSymbols,
  isSymbolImported,
} from "../src/renderer/src/utils/komaAutoImport.js";

describe("studio/komaAutoImport", () => {
  it("packages/koma の .d.ts から公開シンボルを自動抽出できる", async () => {
    const libs = await collectKomaTypeDefinitions();
    const symbols = extractKomaExportSymbols(libs);

    const camera = symbols.find((s) => s.name === "Camera2D" && s.module === "koma-js");
    const tween = symbols.find((s) => s.name === "Tween" && s.module === "koma-js/tween");
    const particles = symbols.find(
      (s) => s.name === "ParticleSystem" && s.module === "koma-js/particles",
    );
    const tilemap = symbols.find((s) => s.name === "TileMap" && s.module === "koma-js/tilemap");
    const nodeData = symbols.find((s) => s.name === "NodeData" && s.module === "koma-js");

    expect(camera?.kind).toBe("class");
    expect(tween?.kind).toBe("class");
    expect(particles?.kind).toBe("class");
    expect(tilemap?.kind).toBe("class");
    expect(nodeData?.kind).toBe("type");
  });

  it("既存の import { ... } from 'koma' にシンボルを追記できる", async () => {
    const libs = await collectKomaTypeDefinitions();
    const symbols = extractKomaExportSymbols(libs);
    const camera = symbols.find((s) => s.name === "Camera2D" && s.module === "koma-js")!;

    const code = 'import { Node2D } from "koma-js";\n\nexport default class Player extends Node2D {}\n';
    const edit = buildAutoImportEdit(code, camera);

    expect(edit).not.toBeNull();
    expect(edit!.range.startLineNumber).toBe(1);
    expect(edit!.text).toBe(", Camera2D");
  });

  it("すでに import 済みのシンボルは重複追加しない", async () => {
    const libs = await collectKomaTypeDefinitions();
    const symbols = extractKomaExportSymbols(libs);
    const camera = symbols.find((s) => s.name === "Camera2D" && s.module === "koma-js")!;

    const code = 'import { Node2D, Camera2D } from "koma-js";\n';
    expect(isSymbolImported(code, "Camera2D", "koma-js")).toBe(true);
    expect(buildAutoImportEdit(code, camera)).toBeNull();
  });

  it("別モジュール（koma/tween）の import がない場合は最後の import の次の行に新規挿入する", async () => {
    const libs = await collectKomaTypeDefinitions();
    const symbols = extractKomaExportSymbols(libs);
    const tween = symbols.find((s) => s.name === "Tween" && s.module === "koma-js/tween")!;

    const code = 'import { Node2D } from "koma-js";\n\nexport default class Player extends Node2D {}\n';
    const edit = buildAutoImportEdit(code, tween);

    expect(edit).not.toBeNull();
    expect(edit!.range.startLineNumber).toBe(2);
    expect(edit!.range.startColumn).toBe(1);
    expect(edit!.text).toBe('import { Tween } from "koma-js/tween";\n');
  });
});
