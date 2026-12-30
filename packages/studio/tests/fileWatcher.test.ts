import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createProjectWatcher,
  isIgnoredWatchPath,
  startWatchingProject,
  stopWatchingProject,
} from "../src/main/fileWatcher.js";

describe("fileWatcher", () => {
  const tempDirs: string[] = [];

  const createTempProject = (): string => {
    const dir = mkdtempSync(join(tmpdir(), "koma-watch-test-"));
    mkdirSync(join(dir, "scripts"), { recursive: true });
    mkdirSync(join(dir, "assets"), { recursive: true });
    mkdirSync(join(dir, "scenes"), { recursive: true });
    tempDirs.push(dir);
    return dir;
  };

  afterEach(() => {
    stopWatchingProject();
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("ignores hidden, temp, and build directories", () => {
    expect(isIgnoredWatchPath(".git/index")).toBe(true);
    expect(isIgnoredWatchPath(".koma/cache.json")).toBe(true);
    expect(isIgnoredWatchPath("node_modules/koma-js/index.js")).toBe(true);
    expect(isIgnoredWatchPath("scripts/Player.ts.tmp")).toBe(true);
    expect(isIgnoredWatchPath("scripts/Player.ts~")).toBe(true);
    expect(isIgnoredWatchPath("scripts/Player.ts")).toBe(false);
    expect(isIgnoredWatchPath("assets/hero.png")).toBe(false);
  });

  it("batches and notifies changed relative paths after debounce", async () => {
    const dir = createTempProject();
    const batches: string[][] = [];

    const watcher = createProjectWatcher(
      dir,
      (paths) => {
        batches.push(paths);
      },
      60,
    );

    try {
      writeFileSync(join(dir, "scripts/Player.ts"), "export class Player {}\n", "utf8");
      writeFileSync(join(dir, "assets/note.txt"), "hi\n", "utf8");

      await new Promise((resolve) => setTimeout(resolve, 250));

      expect(batches.length).toBeGreaterThanOrEqual(1);
      const allPaths = batches.flat();
      expect(allPaths).toContain("scripts/Player.ts");
      expect(allPaths).toContain("assets/note.txt");
    } finally {
      watcher.close();
    }
  });

  it("stops previous watcher when startWatchingProject or stopWatchingProject is called", async () => {
    const dir1 = createTempProject();
    const dir2 = createTempProject();
    const batches1: string[][] = [];
    const batches2: string[][] = [];

    startWatchingProject(dir1, (p) => batches1.push(p), 50);
    startWatchingProject(dir2, (p) => batches2.push(p), 50);

    writeFileSync(join(dir1, "scripts/Old.ts"), "export {};\n", "utf8");
    writeFileSync(join(dir2, "scripts/New.ts"), "export {};\n", "utf8");

    await new Promise((resolve) => setTimeout(resolve, 220));
    expect(batches1).toHaveLength(0);
    expect(batches2.flat()).toContain("scripts/New.ts");

    stopWatchingProject();
    batches2.length = 0;
    writeFileSync(join(dir2, "scripts/AfterStop.ts"), "export {};\n", "utf8");
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(batches2).toHaveLength(0);
  });
});
