import { existsSync } from "node:fs";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type { NodeData, SceneData } from "koma-js";
import type { KomaTypeLib, ProjectConfig, WebExportResult } from "../shared/ipc.js";
import { listProjectFiles, loadScene, openProject, resolveAssetDataUrl, resolveSafeProjectPath } from "./projectService.js";

const studioRequire = createRequire(import.meta.url);

/**
 * `app.asar` パスを `app.asar.unpacked` へ変換する（該当ファイルが存在する場合）
 */
export function resolveUnpackedPath(targetPath: string): string {
  if (targetPath.includes("app.asar") && !targetPath.includes("app.asar.unpacked")) {
    const unpacked = targetPath.replace(/app\.asar(?=[\\/]|$)/, "app.asar.unpacked");
    if (existsSync(unpacked)) {
      return unpacked;
    }
  }
  return targetPath;
}

/**
 * パッケージング済み Electron アプリ内でも `esbuild` バイナリを起動できるよう
 * `ESBUILD_BINARY_PATH` を `app.asar.unpacked` 側へ設定する
 */
export function ensureEsbuildBinaryPath(): void {
  if (process.env["ESBUILD_BINARY_PATH"]) return;
  const binRel = process.platform === "win32" ? "esbuild.exe" : "bin/esbuild";
  try {
    const esbuildPkgPath = studioRequire.resolve("esbuild/package.json");
    const esbuildRequire = createRequire(esbuildPkgPath);
    const pkgName = `@esbuild/${process.platform}-${process.arch}/package.json`;
    const pkgPath = esbuildRequire.resolve(pkgName);
    const candidate = resolveUnpackedPath(join(dirname(pkgPath), binRel));
    if (candidate !== join(dirname(pkgPath), binRel) && existsSync(candidate)) {
      process.env["ESBUILD_BINARY_PATH"] = candidate;
      return;
    }
  } catch {
    // fallback へ進む
  }

  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resourcesPath) {
    const fallback = join(
      resourcesPath,
      "app.asar.unpacked",
      "node_modules",
      `@esbuild/${process.platform}-${process.arch}`,
      binRel,
    );
    if (existsSync(fallback)) {
      process.env["ESBUILD_BINARY_PATH"] = fallback;
    }
  }
}

/** Studio が参照できる `koma` パッケージのルートディレクトリを探索する */
export function resolveKomaRoot(): string {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resourcesPath) {
    const packagedCandidate = join(resourcesPath, "koma");
    if (existsSync(join(packagedCandidate, "dist/index.js"))) {
      return packagedCandidate;
    }
  }

  let curr = import.meta.dirname;
  for (let i = 0; i < 8; i++) {
    const nmCandidate = join(curr, "node_modules/koma-js");
    if (existsSync(join(nmCandidate, "dist/index.js"))) {
      return nmCandidate;
    }
    const workspaceCandidate = join(curr, "packages/koma");
    if (existsSync(join(workspaceCandidate, "dist/index.js"))) {
      return workspaceCandidate;
    }
    const parent = resolve(curr, "..");
    if (parent === curr) break;
    curr = parent;
  }
  throw new Error("koma パッケージのビルド成果物（dist/index.js）が見つかりません。");
}

/** Studio が依存している `koma` パッケージの解決先（ユーザープロジェクトに node_modules が不要） */
function resolveKomaAliases(): Record<string, string> {
  const komaRoot = resolveKomaRoot();
  return {
    "koma-js": join(komaRoot, "dist/index.js"),
    "koma-js/tween": join(komaRoot, "dist/tween.js"),
    "koma-js/particles": join(komaRoot, "dist/particles.js"),
    "koma-js/tilemap": join(komaRoot, "dist/tilemap.js"),
    koma: join(komaRoot, "dist/index.js"),
    "koma/tween": join(komaRoot, "dist/tween.js"),
    "koma/particles": join(komaRoot, "dist/particles.js"),
    "koma/tilemap": join(komaRoot, "dist/tilemap.js"),
  };
}

/** Monaco Editor 補完用に `koma` パッケージの `.d.ts` と `package.json` を収集する */
export async function collectKomaTypeDefinitions(): Promise<KomaTypeLib[]> {
  const komaRoot = resolveKomaRoot();
  const libs: KomaTypeLib[] = [];

  const pkgPath = join(komaRoot, "package.json");
  if (existsSync(pkgPath)) {
    const pkgContent = await readFile(pkgPath, "utf-8");
    libs.push({
      filePath: "file:///node_modules/koma-js/package.json",
      content: pkgContent,
    });
  }

  const distDir = join(komaRoot, "dist");
  if (existsSync(distDir)) {
    const walk = async (dir: string, relBase: string): Promise<void> => {
      const entries = await readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = join(dir, entry.name);
        const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          await walk(full, rel);
        } else if (entry.name.endsWith(".d.ts")) {
          const content = await readFile(full, "utf-8");
          libs.push({
            filePath: `file:///node_modules/koma-js/dist/${rel}`,
            content,
          });
        }
      }
    };
    await walk(distDir, "");
  }

  libs.push({
    filePath: "file:///node_modules/@koma/studio-runtime.d.ts",
    content: [
      "/** 指定したシーン（例: \"scenes/stage2.scene.json\" または \"stage2\"）へ切り替える */",
      "declare function changeScene(scenePath: string): void;",
      "",
    ].join("\n"),
  });

  return libs;
}

/** `SceneData` 内で参照されている `script` パス一覧を重複なく収集する */
export function collectScriptPaths(node: NodeData, out: Set<string> = new Set()): string[] {
  if (node.script) {
    out.add(node.script);
  }
  for (const child of node.children ?? []) {
    collectScriptPaths(child, out);
  }
  return Array.from(out);
}

export interface BundleRuntimeOptions {
  projectDir: string;
  config: ProjectConfig;
  sceneData: SceneData;
  debug: boolean;
  /** true の場合、assets/ を Data URL マップとして埋め込む（iframe プレビュー用） */
  inlineAssets: boolean;
  /** true の場合、出力 JS を minify する（Web 書き出し用） */
  minify?: boolean;
}

/**
 * プロジェクトのシーンと `scripts/*.ts` をブラウザ実行可能な単一 JS バンドルへ変換する
 */
export async function bundleGameScript(options: BundleRuntimeOptions): Promise<string> {
  const { projectDir, config, sceneData, debug, inlineAssets } = options;
  const files = await listProjectFiles(projectDir);

  // プロジェクト内の全シーンを読み込み、マルチシーン遷移用マップを構築する
  const scenesMap: Record<string, SceneData> = {};
  for (const relScenePath of files.scenes) {
    try {
      scenesMap[relScenePath] = await loadScene(projectDir, relScenePath);
    } catch {
      // 読み込み不可なシーンは無視
    }
  }
  if (!scenesMap[config.entryScene]) {
    scenesMap[config.entryScene] = sceneData;
  }

  const scriptPathSet = new Set<string>(collectScriptPaths(sceneData.root));
  for (const sc of Object.values(scenesMap)) {
    collectScriptPaths(sc.root, scriptPathSet);
  }
  const scriptPaths = Array.from(scriptPathSet);

  // スクリプトファイルの存在チェック
  const validScripts: Array<{ relPath: string; absPath: string; varName: string }> = [];
  scriptPaths.forEach((relPath, idx) => {
    const absPath = resolveSafeProjectPath(projectDir, relPath);
    if (!existsSync(absPath)) {
      throw new Error(`参照されているスクリプトが見つかりません: "${relPath}"`);
    }
    validScripts.push({ relPath, absPath, varName: `__Script${idx}` });
  });

  // プレビュー用アセットマップの構築（Data URL 埋め込み。実行時読込可能な画像・音声のみ対象）
  const assetManifest: Record<string, string> = {};
  if (inlineAssets) {
    for (const assetPath of files.assets) {
      if (!/\.(png|jpe?g|webp|gif|svg|wav|mp3|ogg)$/i.test(assetPath)) continue;
      const dataUrl = await resolveAssetDataUrl(projectDir, assetPath);
      if (dataUrl) {
        assetManifest[assetPath] = dataUrl;
      }
    }
  }

  const importsCode = validScripts
    .map((s) => `import ${s.varName} from ${JSON.stringify(s.absPath)};`)
    .join("\n");

  const mapEntries = validScripts
    .map((s) => `  ${JSON.stringify(s.relPath)}: ${s.varName},`)
    .join("\n");

  const entrySource = `
import {
  Game,
  Node2D,
  assets,
  createDefaultNodeRegistry,
  deserializeScene,
} from "koma-js";
import { ParticleSystem } from "koma-js/particles";
import { TileMap } from "koma-js/tilemap";
${importsCode}

const SCRIPT_MAP = {
${mapEntries}
};

const PROJECT_CONFIG = ${JSON.stringify(config)};
const SCENE_DATA = ${JSON.stringify(sceneData)};
const SCENES_MAP = ${JSON.stringify(scenesMap)};
const ASSET_MANIFEST = ${JSON.stringify(assetManifest)};

function notifyParent(level, message) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ source: "koma-preview", level, message }, "*");
    }
  } catch {
    // 親ウィンドウ通信不可時は無視
  }
}

const origLog = console.log.bind(console);
const origWarn = console.warn.bind(console);
const origError = console.error.bind(console);
console.log = (...args) => {
  origLog(...args);
  notifyParent("info", args.map(String).join(" "));
};
console.warn = (...args) => {
  origWarn(...args);
  notifyParent("warn", args.map(String).join(" "));
};
console.error = (...args) => {
  origError(...args);
  notifyParent("error", args.map(String).join(" "));
};

function applyNodeProps(node, props) {
  if (!props) return;
  for (const [key, value] of Object.entries(props)) {
    if (value !== undefined && typeof node[key] !== "function") {
      try {
        node[key] = value;
      } catch {
        // getter のみのプロパティ等への代入は無視
      }
    }
  }
}

async function boot() {
  const canvas = document.getElementById("game-canvas");
  const game = new Game({
    width: PROJECT_CONFIG.width,
    height: PROJECT_CONFIG.height,
    clearColor: PROJECT_CONFIG.clearColor,
    canvas,
    debug: ${debug ? "true" : "false"},
  });

  game.onError.connect((err) => {
    notifyParent("error", err instanceof Error ? err.message : String(err));
  });

  if (Object.keys(ASSET_MANIFEST).length > 0) {
    try {
      await assets.load(ASSET_MANIFEST);
    } catch (err) {
      notifyParent("warn", "一部アセットの事前読み込みに失敗しました: " + (err instanceof Error ? err.message : String(err)));
    }
  }

  const registry = createDefaultNodeRegistry();
  registry.register({
    type: "TileMap",
    serialize: () => undefined,
    deserialize: (props) => {
      const src = typeof props.source === "string" ? props.source : "";
      const resolvedSrc = src && ASSET_MANIFEST[src] ? ASSET_MANIFEST[src] : src || undefined;
      const tileMap = new TileMap({
        tileWidth: typeof props.tileWidth === "number" ? props.tileWidth : 32,
        tileHeight: typeof props.tileHeight === "number" ? props.tileHeight : 32,
        source: resolvedSrc,
        columns: typeof props.columns === "number" ? props.columns : undefined,
        firstGid: typeof props.firstGid === "number" ? props.firstGid : 1,
        colorMap: (props.colorMap && typeof props.colorMap === "object"
          ? props.colorMap
          : undefined),
      });
      if (Array.isArray(props.data)) {
        tileMap.setData(props.data);
      }
      applyNodeProps(tileMap, props);
      return tileMap;
    },
  });
  registry.register({
    type: "ParticleSystem",
    serialize: () => undefined,
    deserialize: (props) => {
      const ps = new ParticleSystem({
        emitting: typeof props.emitting === "boolean" ? props.emitting : true,
        emitRate: typeof props.emitRate === "number" ? props.emitRate : 12,
        maxParticles: typeof props.maxParticles === "number" ? props.maxParticles : 150,
        lifetime: typeof props.lifetime === "number" ? props.lifetime : 1,
        speed: typeof props.speed === "number" ? props.speed : 80,
        angle: typeof props.emitAngle === "number" ? props.emitAngle : -90,
        spread: typeof props.spread === "number" ? props.spread : 45,
        gravityX: typeof props.gravityX === "number" ? props.gravityX : 0,
        gravityY: typeof props.gravityY === "number" ? props.gravityY : 120,
        startSize: typeof props.startSize === "number" ? props.startSize : 6,
        endSize: typeof props.endSize === "number" ? props.endSize : 1,
        startColor: typeof props.startColor === "string" ? props.startColor : "#f9e2af",
        endColor: typeof props.endColor === "string" ? props.endColor : "#f38ba8",
        shape: props.shape === "rect" ? "rect" : "circle",
        space: props.space === "local" ? "local" : "world",
      });
      applyNodeProps(ps, props);
      return ps;
    },
  });
  const buildScene = (targetData) =>
    deserializeScene(targetData, {
      registry,
      resolveScript: (scriptPath, data, baseNode) => {
        const ScriptClass = SCRIPT_MAP[scriptPath];
        if (!ScriptClass) {
          notifyParent("warn", "スクリプトが解決できませんでした: " + scriptPath);
          return;
        }
        const instance = new ScriptClass();
        if (data.name) instance.name = data.name;
        for (const tag of data.tags ?? []) {
          instance.addTag(tag);
        }
        applyNodeProps(instance, data.props);
        // 既存の描画・物理ノード（Shape2D / Sprite 等）に Node2D スクリプトを付けた場合は、
        // 見た目が消えないよう元のノードの変換をリセットして子ノードとして引き継ぐ
        if (
          baseNode instanceof Node2D &&
          instance instanceof Node2D &&
          !(instance instanceof baseNode.constructor) &&
          baseNode.type !== "Node2D"
        ) {
          baseNode.pos(0, 0);
          baseNode.angle = 0;
          baseNode.setScale(1, 1);
          instance.add(baseNode);
        }
        return instance;
      },
    });

  let savedScene = buildScene(SCENE_DATA);
  const resolveSceneData = (scenePath) => {
    if (SCENES_MAP[scenePath]) return SCENES_MAP[scenePath];
    const normalized = scenePath.replace(/^\\/+/, "");
    if (SCENES_MAP[normalized]) return SCENES_MAP[normalized];
    if (SCENES_MAP["scenes/" + normalized]) return SCENES_MAP["scenes/" + normalized];
    if (!normalized.endsWith(".json") && SCENES_MAP["scenes/" + normalized + ".scene.json"]) {
      return SCENES_MAP["scenes/" + normalized + ".scene.json"];
    }
    return null;
  };

  const changeScene = (scenePath) => {
    const nextData = resolveSceneData(String(scenePath));
    if (!nextData) {
      notifyParent("error", "遷移先シーンが見つかりません: " + scenePath);
      return;
    }
    const nextScene = buildScene(nextData);
    savedScene = nextScene;
    game.start(nextScene);
  };
  globalThis.changeScene = changeScene;

  game.start(savedScene);
  window.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "set-debug") {
      game.debug = Boolean(msg.value);
    } else if (msg.type === "set-paused") {
      if (msg.value) {
        game.stop();
      } else {
        game.start(savedScene);
      }
    } else if (msg.type === "step-frame") {
      game.stop();
      if (!savedScene.isActive) {
        savedScene._activate();
      }
      game.step(1 / 60);
    }
  });
}

boot().catch((err) => {
  notifyParent("error", err instanceof Error ? err.message : String(err));
});
`;

  // esbuild は初回インポート時に ESBUILD_BINARY_PATH を読み込むため、必ず動的 import より先に設定する
  ensureEsbuildBinaryPath();
  const esbuild = await import("esbuild");
  const result = await esbuild.build({
    stdin: {
      contents: entrySource,
      resolveDir: resolve(projectDir),
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: ["es2022"],
    alias: resolveKomaAliases(),
    minify: options.minify ?? false,
    sourcemap: false,
  });

  const output = result.outputFiles[0];
  if (!output) {
    throw new Error("esbuild のバンドル出力が生成されませんでした。");
  }
  return output.text;
}

/**
 * プレビュー再生用の自己完結型 HTML 文字列を生成する
 */
export async function buildPreviewHtml(
  projectDir: string,
  sceneData: SceneData,
  debug: boolean,
): Promise<string> {
  const project = await openProject(projectDir);
  const bundledJs = await bundleGameScript({
    projectDir,
    config: project.config,
    sceneData,
    debug,
    inlineAssets: true,
  });

  const safeJs = bundledJs.replace(/<\/script>/gi, "<\\/script>");
  return `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.config.name} - Preview</title>
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #0b0b12;
        display: grid;
        place-items: center;
        overflow: hidden;
      }
      canvas {
        max-width: 100%;
        max-height: 100%;
        width: auto !important;
        height: auto !important;
        object-fit: contain;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
      }
    </style>
  </head>
  <body>
    <canvas id="game-canvas"></canvas>
    <script>${safeJs}</script>
  </body>
</html>`;
}

/**
 * Web（HTML5）配布用ファイル一式（index.html + game.js + assets/）を指定フォルダへ書き出す
 */
export async function exportWebBuild(
  projectDir: string,
  outDir: string,
  overrideSceneData?: SceneData,
): Promise<WebExportResult> {
  const project = await openProject(projectDir);
  const sceneData = overrideSceneData ?? project.sceneData;
  const targetDir = resolve(outDir);

  await mkdir(targetDir, { recursive: true });

  const bundledJs = await bundleGameScript({
    projectDir,
    config: project.config,
    sceneData,
    debug: false,
    inlineAssets: false,
    minify: true,
  });

  const html = `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${project.config.name}</title>
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #0b0b12;
        display: grid;
        place-items: center;
        overflow: hidden;
      }
      canvas {
        max-width: 100%;
        max-height: 100%;
        width: auto !important;
        height: auto !important;
        object-fit: contain;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
      }
    </style>
  </head>
  <body>
    <canvas id="game-canvas"></canvas>
    <script src="./game.js"></script>
  </body>
</html>
`;

  await writeFile(join(targetDir, "game.js"), bundledJs, "utf8");
  await writeFile(join(targetDir, "index.html"), html, "utf8");

  const exportedFiles = ["index.html", "game.js"];
  const assetsSrcDir = join(projectDir, "assets");
  if (existsSync(assetsSrcDir)) {
    const files = await listProjectFiles(projectDir);
    if (files.assets.length > 0) {
      await cp(assetsSrcDir, join(targetDir, "assets"), { recursive: true });
      exportedFiles.push(...files.assets);
    }
  }

  return {
    outDir: targetDir,
    exportedFiles,
  };
}
