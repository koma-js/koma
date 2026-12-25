import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prepareDesktopAppSource } from "../src/main/desktopExporter.js";
import { createProject, createScriptFile, saveProjectConfig } from "../src/main/projectService.js";

describe("studio/desktopExporter", () => {
  let workDir: string;

  beforeEach(async () => {
    workDir = await mkdtemp(join(tmpdir(), "koma-desktop-test-"));
  });

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true });
  });

  it("prepareDesktopAppSource で Electron ランナー一式（index.html / game.js / main.js / package.json）を生成できる", async () => {
    const project = await createProject(workDir, "My Game");
    const scriptRel = await createScriptFile(project.projectDir, "Player");
    project.sceneData.root.children = [
      { type: "Node2D", name: "Player", script: scriptRel },
    ];

    const stageDir = join(workDir, "stage");
    const info = await prepareDesktopAppSource(project.projectDir, stageDir, project.sceneData);

    expect(info.appName).toBe("My Game");
    expect(info.packageName).toBe("my-game");
    expect(existsSync(join(stageDir, "index.html"))).toBe(true);
    expect(existsSync(join(stageDir, "game.js"))).toBe(true);
    expect(existsSync(join(stageDir, "main.js"))).toBe(true);
    expect(existsSync(join(stageDir, "package.json"))).toBe(true);

    const mainJs = await readFile(join(stageDir, "main.js"), "utf8");
    expect(mainJs).toContain("BrowserWindow");
    expect(mainJs).toContain("width: 800");
    expect(mainJs).toContain("height: 600");
    expect(mainJs).toContain('win.loadFile(join(__dirname, "index.html"))');

    const pkg = JSON.parse(await readFile(join(stageDir, "package.json"), "utf8")) as {
      name: string;
      main: string;
    };
    expect(pkg.name).toBe("my-game");
    expect(pkg.main).toBe("main.js");
  });

  it("ProjectConfig.icon が指定されている場合は iconPath を解決して返す", async () => {
    const project = await createProject(workDir, "Icon Game");
    await writeFile(join(project.projectDir, "assets", "app.ico"), "dummy-ico", "utf8");
    await saveProjectConfig(project.projectDir, {
      ...project.config,
      icon: "assets/app.ico",
    });

    const stageDir = join(workDir, "stage-icon");
    const info = await prepareDesktopAppSource(project.projectDir, stageDir, project.sceneData);
    expect(info.iconPath).toBe(join(project.projectDir, "assets", "app.ico"));
  });
});
