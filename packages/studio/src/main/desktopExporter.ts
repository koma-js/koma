import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { SceneData } from "koma-js";
import type { DesktopExportResult } from "../shared/ipc.js";
import { openProject, resolveSafeProjectPath } from "./projectService.js";
import { exportWebBuild, resolveUnpackedPath } from "./runtimeBundler.js";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);

function sanitizePackageName(name: string): string {
  const ascii = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii || "koma-game";
}

function sanitizeExecutableName(name: string): string {
  const cleaned = name.trim().replace(/[<>:"/\\|?*]+/g, "_");
  return cleaned || "koma-game";
}

/**
 * デスクトップアプリ書き出し用の Electron ステージングディレクトリを構築する
 * （Web 書き出し成果物 + Electron ランナー main.js + package.json）
 */
export async function prepareDesktopAppSource(
  projectDir: string,
  stageDir: string,
  overrideSceneData?: SceneData,
): Promise<{ appName: string; packageName: string; iconPath?: string }> {
  const project = await openProject(projectDir);
  await exportWebBuild(projectDir, stageDir, overrideSceneData);

  const appName = sanitizeExecutableName(project.config.name);
  const packageName = sanitizePackageName(project.config.name);

  let iconPath: string | undefined;
  let windowIconRel: string | undefined;
  if (project.config.icon) {
    const candidate = resolveSafeProjectPath(projectDir, project.config.icon);
    if (existsSync(candidate)) {
      iconPath = candidate;
      windowIconRel = project.config.icon.replace(/\\/g, "/");
    }
  }

  const mainJs = `const { app, BrowserWindow } = require("electron");
const { join } = require("node:path");

function createWindow() {
  const win = new BrowserWindow({
    width: ${Math.max(64, Math.round(project.config.width))},
    height: ${Math.max(64, Math.round(project.config.height))},
    useContentSize: true,
    title: ${JSON.stringify(project.config.name)},
    autoHideMenuBar: true,
    ${windowIconRel ? `icon: join(__dirname, ${JSON.stringify(windowIconRel)}),` : ""}
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  void win.loadFile(join(__dirname, "index.html"));
}

void app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
`;

  const pkgJson = {
    name: packageName,
    version: "1.0.0",
    private: true,
    main: "main.js",
  };

  await writeFile(join(stageDir, "main.js"), mainJs, "utf8");
  await writeFile(join(stageDir, "package.json"), `${JSON.stringify(pkgJson, null, 2)}\n`, "utf8");

  return { appName, packageName, iconPath };
}

/**
 * `@electron/packager` を用いてデスクトップ実行可能パッケージ（.exe / .app フォルダ）を書き出す
 */
export async function exportDesktopBuild(
  projectDir: string,
  outDir: string,
  overrideSceneData?: SceneData,
): Promise<DesktopExportResult> {
  const targetOutDir = resolve(outDir);
  const stageDir = await mkdtemp(join(tmpdir(), "koma-desktop-stage-"));
  const packagerTmpDir = await mkdtemp(join(tmpdir(), "koma-ep-tmp-"));

  try {
    const { appName, iconPath } = await prepareDesktopAppSource(
      projectDir,
      stageDir,
      overrideSceneData,
    );
    const electronVersion = process.versions.electron || "35.0.0";
    const packagerPath = resolveUnpackedPath(require.resolve("@electron/packager"));
    const packagerIcon =
      iconPath &&
      ((process.platform === "win32" && /\.ico$/i.test(iconPath)) ||
        (process.platform === "darwin" && /\.icns$/i.test(iconPath)) ||
        (process.platform === "linux" && /\.png$/i.test(iconPath)))
        ? iconPath
        : undefined;
    const optionsJson = JSON.stringify({
      dir: stageDir,
      out: targetOutDir,
      name: appName,
      electronVersion,
      ...(packagerIcon ? { icon: packagerIcon } : {}),
      overwrite: true,
      quiet: true,
    });

    // Electron Main プロセス内の asar fs パッチや既存 temp 残骸による EBUSY を避けるため、
    // process.noAsar = true + 独立した TEMP/TMP を持つ ELECTRON_RUN_AS_NODE=1 子プロセスで実行する
    const runnerScript = [
      `process.noAsar = true;`,
      `const { packager } = require(${JSON.stringify(packagerPath)});`,
      `const opts = JSON.parse(process.argv[1]);`,
      `packager(opts).then((paths) => { process.stdout.write(JSON.stringify(paths)); }).catch((err) => { console.error(err); process.exit(1); });`,
    ].join("\n");

    const { stdout } = await execFileAsync(
      process.execPath,
      ["-e", runnerScript, optionsJson],
      {
        env: {
          ...process.env,
          ELECTRON_RUN_AS_NODE: "1",
          TEMP: packagerTmpDir,
          TMP: packagerTmpDir,
        },
        maxBuffer: 10 * 1024 * 1024,
      },
    );

    const parsed = JSON.parse(stdout.trim() || "[]") as string[];
    return {
      outDir: targetOutDir,
      appPaths: parsed.map((p) => String(p)),
    };
  } finally {
    await rm(stageDir, { recursive: true, force: true });
    await rm(packagerTmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
