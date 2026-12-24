import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createProject, createScriptFile } from "../src/main/projectService.js";
import { buildPreviewHtml, collectScriptPaths } from "../src/main/runtimeBundler.js";

describe("studio/runtimeBundler", () => {
  let workDir: string;

  beforeEach(async () => {
    workDir = await mkdtemp(join(tmpdir(), "koma-bundler-test-"));
  });

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  it("SceneData 内の script パスを重複なく収集できる", () => {
    const paths = collectScriptPaths({
      type: "Scene",
      children: [
        { type: "Node2D", script: "scripts/Player.ts" },
        {
          type: "Node2D",
          script: "scripts/Enemy.ts",
          children: [{ type: "Node2D", script: "scripts/Player.ts" }],
        },
      ],
    });
    expect(paths).toEqual(["scripts/Player.ts", "scripts/Enemy.ts"]);
  });

  it("esbuild でスクリプト付きプロジェクトを自己完結型プレビュー HTML にバンドルできる", async () => {
    const project = await createProject(workDir, "play-demo");
    const scriptRel = await createScriptFile(project.projectDir, "Player");
    project.sceneData.root.children = [
      {
        type: "Node2D",
        name: "Player",
        script: scriptRel,
        props: { x: 100, y: 200 },
      },
    ];

    // ダミー画像アセットも作成して Data URL 埋め込みを確認
    await writeFile(join(project.projectDir, "assets/icon.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const html = await buildPreviewHtml(project.projectDir, project.sceneData, true);
    expect(html).toContain("<canvas id=\"game-canvas\"></canvas>");
    expect(html).toContain("scripts/Player.ts");
    expect(html).toContain("data:image/png;base64,");
  });

  it("存在しないスクリプトが指定されている場合はエラーになる", async () => {
    const project = await createProject(workDir, "missing-script");
    project.sceneData.root.children = [
      { type: "Node2D", name: "Broken", script: "scripts/Missing.ts" },
    ];
    await expect(
      buildPreviewHtml(project.projectDir, project.sceneData, false),
    ).rejects.toThrow(/Missing\.ts/);
  });
});

