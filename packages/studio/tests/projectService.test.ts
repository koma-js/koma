import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createProject,
  createSceneFile,
  createScriptFile,
  importAssetFile,
  importAssetFiles,
  listProjectFiles,
  loadPrefabFile,
  loadRecentProjects,
  openProject,
  readProjectTextFile,
  recordRecentProject,
  removeRecentProject,
  resolveAssetDataUrl,
  resolveSafeProjectPath,
  savePrefabFile,
  saveScene,
} from "../src/main/projectService.js";

describe("studio/projectService", () => {
  let workDir: string;

  beforeEach(async () => {
    workDir = await mkdtemp(join(tmpdir(), "koma-studio-test-"));
  });

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  it("新規プロジェクトを作成し、openProject で再読み込みできる", async () => {
    const created = await createProject(workDir, "my-game");
    expect(created.config.name).toBe("my-game");
    expect(created.config.formatVersion).toBe(1);
    expect(created.sceneData.root.type).toBe("Scene");
    expect(created.files.scenes).toEqual(["scenes/main.scene.json"]);

    const reopened = await openProject(created.projectDir);
    expect(reopened.config).toEqual(created.config);
    expect(reopened.sceneData).toEqual(created.sceneData);
  });

  it("シーン保存・スクリプト生成・アセット取り込みが正しく動作する", async () => {
    const project = await createProject(workDir, "demo");

    // シーン保存
    project.sceneData.root.name = "UpdatedScene";
    await saveScene(project.projectDir, project.scenePath, project.sceneData);
    const reloaded = await openProject(project.projectDir);
    expect(reloaded.sceneData.root.name).toBe("UpdatedScene");

    // スクリプト生成
    const scriptRel = await createScriptFile(project.projectDir, "Player");
    expect(scriptRel).toBe("scripts/Player.ts");
    const scriptContent = await readProjectTextFile(project.projectDir, scriptRel);
    expect(scriptContent).toContain("export default class Player extends Node2D");

    // アセット取り込みと Data URL 変換
    const srcImg = join(workDir, "hero.png");
    await writeFile(srcImg, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const assetRel = await importAssetFile(project.projectDir, srcImg);
    expect(assetRel).toBe("assets/hero.png");

    const dataUrl = await resolveAssetDataUrl(project.projectDir, assetRel);
    expect(dataUrl?.startsWith("data:image/png;base64,")).toBe(true);

    const files = await listProjectFiles(project.projectDir);
    expect(files.scripts).toEqual(["scripts/Player.ts"]);
    expect(files.assets).toEqual(["assets/hero.png"]);
  });

  it("パストラバーサルや不正なクラス名を拒否する", async () => {
    const project = await createProject(workDir, "safe");
    expect(() => resolveSafeProjectPath(project.projectDir, "../outside.txt")).toThrow();
    await expect(createScriptFile(project.projectDir, "123Invalid")).rejects.toThrow();
  });

  it("createSceneFile で新規シーンを作成し、重複や不正名を拒否する", async () => {
    const project = await createProject(workDir, "scenes-demo");
    const rel = await createSceneFile(project.projectDir, "stage1");
    expect(rel).toBe("scenes/stage1.scene.json");

    const files = await listProjectFiles(project.projectDir);
    expect(files.scenes).toContain("scenes/stage1.scene.json");

    await expect(createSceneFile(project.projectDir, "stage1")).rejects.toThrow();
    await expect(createSceneFile(project.projectDir, "bad/name")).rejects.toThrow();
  });

  it("savePrefabFile と loadPrefabFile でプレハブを保存・読込し一覧に含まれる", async () => {
    const project = await createProject(workDir, "prefab-demo");
    const rel = await savePrefabFile(project.projectDir, "Enemy", {
      type: "Shape2D",
      name: "Enemy",
      props: { x: 10, y: 20 },
      children: [{ type: "Collider2D", name: "Hitbox" }],
    });
    expect(rel).toBe("prefabs/Enemy.prefab.json");

    const files = await listProjectFiles(project.projectDir);
    expect(files.prefabs).toEqual(["prefabs/Enemy.prefab.json"]);

    const loaded = await loadPrefabFile(project.projectDir, rel);
    expect(loaded.name).toBe("Enemy");
    expect(loaded.children).toHaveLength(1);
  });

  it("createProject のテンプレート（coin-game / platformer-starter）でシーンとスクリプトが生成される", async () => {
    const coinProj = await createProject(workDir, "coin-tpl", "coin-game");
    expect(coinProj.files.scripts).toEqual(["scripts/Coin.ts", "scripts/Player.ts"]);
    expect(coinProj.sceneData.root.children?.some((c) => c.name === "HUD")).toBe(true);

    const platProj = await createProject(workDir, "plat-tpl", "platformer-starter");
    expect(platProj.files.scripts).toEqual(["scripts/PlatformPlayer.ts"]);
    expect(platProj.sceneData.root.children?.some((c) => c.type === "TileMap")).toBe(true);
  });

  it("recentProjects の記録・先頭移動・上限・削除が正しく動作する", async () => {
    const recentPath = join(workDir, "recent.json");
    expect(await loadRecentProjects(recentPath)).toEqual([]);

    await recordRecentProject(recentPath, { projectDir: join(workDir, "a"), name: "A" }, 2);
    await recordRecentProject(recentPath, { projectDir: join(workDir, "b"), name: "B" }, 2);
    await recordRecentProject(recentPath, { projectDir: join(workDir, "c"), name: "C" }, 2);

    let list = await loadRecentProjects(recentPath);
    expect(list.map((i) => i.name)).toEqual(["C", "B"]);

    // 既存エントリを再度開くと先頭へ移動する
    await recordRecentProject(recentPath, { projectDir: join(workDir, "b"), name: "B" }, 2);
    list = await loadRecentProjects(recentPath);
    expect(list.map((i) => i.name)).toEqual(["B", "C"]);

    const afterRemove = await removeRecentProject(recentPath, join(workDir, "b"));
    expect(afterRemove.map((i) => i.name)).toEqual(["C"]);
  });

  it("importAssetFiles で複数アセットを一括取り込みし非対応拡張子を除外する", async () => {
    const project = await createProject(workDir, "asset-batch");
    const pngPath = join(workDir, "hero.png");
    const wavPath = join(workDir, "jump.wav");
    const txtPath = join(workDir, "notes.txt");
    await writeFile(pngPath, "png-dummy", "utf8");
    await writeFile(wavPath, "wav-dummy", "utf8");
    await writeFile(txtPath, "ignore", "utf8");

    const imported = await importAssetFiles(project.projectDir, [pngPath, wavPath, txtPath]);
    expect(imported).toEqual(["assets/hero.png", "assets/jump.wav"]);

    const files = await listProjectFiles(project.projectDir);
    expect(files.assets).toEqual(["assets/hero.png", "assets/jump.wav"]);
  });
});

