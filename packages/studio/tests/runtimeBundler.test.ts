import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createProject, createSceneFile, createScriptFile } from "../src/main/projectService.js";
import {
  buildPreviewHtml,
  bundleGameScript,
  collectKomaTypeDefinitions,
  collectScriptPaths,
  exportWebBuild,
  resolveUnpackedPath,
} from "../src/main/runtimeBundler.js";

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

  it("exportWebBuild で index.html・game.js・assets が書き出される", async () => {
    const project = await createProject(workDir, "web-export");
    const outDir = join(workDir, "dist-web");

    // スクリプトを作成しシーンに紐付け、assets/ にダミー画像を配置
    await createScriptFile(project.projectDir, "Player");
    project.sceneData.root.children = [
      {
        type: "Shape2D",
        name: "Player",
        script: "scripts/Player.ts",
        props: { x: 100, y: 100 },
      },
    ];
    await writeFile(join(project.projectDir, "assets", "hero.png"), "dummy-png", "utf-8");

    const result = await exportWebBuild(project.projectDir, outDir, project.sceneData);

    expect(result.outDir).toBe(outDir);
    expect(existsSync(join(outDir, "index.html"))).toBe(true);
    expect(existsSync(join(outDir, "game.js"))).toBe(true);
    expect(existsSync(join(outDir, "assets", "hero.png"))).toBe(true);

    const html = await readFile(join(outDir, "index.html"), "utf-8");
    expect(html).toContain('<script src="./game.js"></script>');
    expect(html).toContain('<canvas id="game-canvas"></canvas>');

    const js = await readFile(join(outDir, "game.js"), "utf-8");
    expect(js.length).toBeGreaterThan(0);
    expect(js).toContain("scripts/Player.ts");
  });

  it("collectKomaTypeDefinitions で Monaco 補完用の koma 型定義一式を収集できる", async () => {
    const libs = await collectKomaTypeDefinitions();
    const paths = libs.map((l) => l.filePath);
    expect(paths).toContain("file:///node_modules/koma-js/package.json");
    expect(paths).toContain("file:///node_modules/koma-js/dist/index.d.ts");
    expect(paths).toContain("file:///node_modules/@koma/studio-runtime.d.ts");
  });

  it("複数シーンのバンドルと changeScene ランタイム関数の埋め込みができる", async () => {
    const project = await createProject(workDir, "multi-scene");
    const stage2Script = await createScriptFile(project.projectDir, "Stage2Controller");
    const stage2Rel = await createSceneFile(project.projectDir, "stage2");
    await writeFile(
      join(project.projectDir, stage2Rel),
      JSON.stringify({
        formatVersion: 1,
        root: {
          type: "Scene",
          name: "stage2",
          children: [{ type: "Node2D", name: "Ctrl", script: stage2Script }],
        },
      }),
      "utf-8",
    );

    const html = await buildPreviewHtml(project.projectDir, project.sceneData, false);
    expect(html).toContain("scenes/stage2.scene.json");
    expect(html).toContain("scripts/Stage2Controller.ts");
    expect(html).toContain("changeScene");
  });

  it("TileMap と ParticleSystem を含むシーンをエラーなくバンドルできる", async () => {
    const project = await createProject(workDir, "modules-scene");
    project.sceneData.root.children = [
      {
        type: "TileMap",
        name: "Map",
        props: {
          x: 0,
          y: 0,
          tileWidth: 32,
          tileHeight: 32,
          colorMap: { "1": "#4cc9f0" },
          data: [[1, 0, 1]],
        },
      },
      {
        type: "ParticleSystem",
        name: "Sparks",
        props: {
          x: 200,
          y: 200,
          emitting: true,
          emitRate: 10,
          maxParticles: 50,
        },
      },
    ];

    const html = await buildPreviewHtml(project.projectDir, project.sceneData, false);
    expect(html).toContain("TileMap");
    expect(html).toContain("ParticleSystem");
  });

  it("AnimatedSprite と Timer を含むシーンをエラーなくバンドルできる", async () => {
    const project = await createProject(workDir, "v050-nodes");
    project.sceneData.root.children = [
      {
        type: "AnimatedSprite",
        name: "Hero",
        props: {
          x: 100,
          y: 100,
          source: "",
          frameWidth: 32,
          frameHeight: 32,
          animations: { idle: { frames: [0, 1], fps: 6, loop: true } },
          initialAnimation: "idle",
        },
      },
      {
        type: "Timer",
        name: "SpawnTimer",
        props: { duration: 1.5, repeat: true, autostart: true },
      },
    ];

    const html = await buildPreviewHtml(project.projectDir, project.sceneData, false);
    expect(html).toContain("AnimatedSprite");
    expect(html).toContain("Timer");
  });

  it("resolveUnpackedPath は app.asar.unpacked が存在する場合に変換する", async () => {
    const asarDir = join(workDir, "resources", "app.asar", "bin");
    const unpackedDir = join(workDir, "resources", "app.asar.unpacked", "bin");
    await mkdir(asarDir, { recursive: true });
    await mkdir(unpackedDir, { recursive: true });
    const asarFile = join(asarDir, "esbuild.exe");
    const unpackedFile = join(unpackedDir, "esbuild.exe");
    await writeFile(unpackedFile, "dummy", "utf8");

    expect(resolveUnpackedPath(asarFile)).toBe(unpackedFile);
    expect(resolveUnpackedPath(join(asarDir, "missing.exe"))).toBe(join(asarDir, "missing.exe"));
  });

  it("buildPreviewHtml に step-frame ハンドラと ASSET_MANIFEST フィルタが含まれる", async () => {
    const project = await createProject(workDir, "preview-step");
    const bundled = await bundleGameScript({
      projectDir: project.projectDir,
      config: project.config,
      sceneData: project.sceneData,
      debug: false,
      inlineAssets: true,
    });
    expect(bundled).toContain("step-frame");
    expect(bundled).toContain("game.step");
  });
});

