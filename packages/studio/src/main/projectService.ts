import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, basename, extname, isAbsolute, join, relative, resolve } from "node:path";
import { type NodeData, SCENE_FORMAT_VERSION, type SceneData } from "koma-js";
import {
  type LoadedProject,
  PROJECT_FORMAT_VERSION,
  type ProjectConfig,
  type ProjectFilesSnapshot,
  type ProjectTemplateId,
  type RecentProjectEntry,
} from "../shared/ipc.js";

const PROJECT_FILE_NAME = "koma.project.json";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
};

/**
 * プロジェクトディレクトリ配下の安全なパスに解決する（パストラバーサル防止）
 */
export function resolveSafeProjectPath(projectDir: string, relativePath: string): string {
  const root = resolve(projectDir);
  const target = resolve(root, relativePath);
  const rel = relative(root, target);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`プロジェクトディレクトリ外のパスにはアクセスできません: "${relativePath}"`);
  }
  return target;
}

/** スラッシュ区切りの相対パスへ正規化する */
function toPosixRelative(rootDir: string, fullPath: string): string {
  return relative(rootDir, fullPath).replace(/\\/g, "/");
}

/** 指定ディレクトリ配下のファイルを再帰的に収集する */
async function collectFiles(rootDir: string, subDir: string): Promise<string[]> {
  const targetDir = join(rootDir, subDir);
  if (!existsSync(targetDir)) return [];

  const result: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        result.push(toPosixRelative(rootDir, fullPath));
      }
    }
  };
  await walk(targetDir);
  result.sort();
  return result;
}

const SUPPORTED_ASSET_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".wav",
  ".mp3",
  ".ogg",
  ".ico",
  ".icns",
]);

/** 複数の画像・音声ファイルを `assets/` ディレクトリへ一括コピーする */
export async function importAssetFiles(
  projectDir: string,
  sourcePaths: string[],
): Promise<string[]> {
  const imported: string[] = [];
  for (const src of sourcePaths) {
    if (!src || !existsSync(src)) continue;
    const ext = extname(src).toLowerCase();
    if (!SUPPORTED_ASSET_EXTS.has(ext)) continue;
    imported.push(await importAssetFile(projectDir, src));
  }
  return imported;
}

/** プロジェクト内のシーン・スクリプト・アセット一覧を取得する */
export async function listProjectFiles(projectDir: string): Promise<ProjectFilesSnapshot> {
  const [scenes, scripts, assets, prefabs] = await Promise.all([
    collectFiles(projectDir, "scenes"),
    collectFiles(projectDir, "scripts"),
    collectFiles(projectDir, "assets"),
    collectFiles(projectDir, "prefabs"),
  ]);
  return { scenes, scripts, assets, prefabs };
}

function buildTemplateAssets(templateId: ProjectTemplateId): {
  scene: SceneData;
  scripts: Record<string, string>;
} {
  if (templateId === "coin-game") {
    return {
      scene: {
        formatVersion: SCENE_FORMAT_VERSION,
        root: {
          type: "Scene",
          name: "MainScene",
          children: [
            {
              type: "Shape2D",
              name: "Player",
              script: "scripts/Player.ts",
              props: {
                shape: { kind: "rect", width: 40, height: 40, anchorX: 0.5, anchorY: 0.5 },
                fillColor: "#4cc9f0",
                x: 400,
                y: 300,
                speed: 240,
              },
              children: [
                {
                  type: "Collider2D",
                  name: "PlayerCollider",
                  props: { shape: { kind: "rect", width: 40, height: 40, anchorX: 0.5, anchorY: 0.5 } },
                },
              ],
            },
            {
              type: "Shape2D",
              name: "Coin",
              tags: ["coin"],
              script: "scripts/Coin.ts",
              props: {
                shape: { kind: "circle", radius: 14 },
                fillColor: "#f9e2af",
                x: 200,
                y: 220,
              },
              children: [
                {
                  type: "Collider2D",
                  name: "CoinCollider",
                  props: { shape: { kind: "circle", radius: 14 } },
                },
              ],
            },
            {
              type: "UILayer",
              name: "HUD",
              children: [
                {
                  type: "Text2D",
                  name: "ScoreLabel",
                  props: { text: "SCORE: 0", font: "20px sans-serif", color: "#ffffff", x: 16, y: 16 },
                },
              ],
            },
          ],
        },
      },
      scripts: {
        "scripts/Player.ts": `import { Shape2D, input, clamp } from "koma-js";

export default class Player extends Shape2D {
  speed = 240;

  onUpdate(dt: number): void {
    const move = input.axis2D("ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown");
    this.x = clamp(this.x + move.x * this.speed * dt, 24, 776);
    this.y = clamp(this.y + move.y * this.speed * dt, 24, 576);
  }
}
`,
        "scripts/Coin.ts": `import { Collider2D, Shape2D, Text2D, randRange } from "koma-js";

export default class Coin extends Shape2D {
  private score = 0;

  onReady(): void {
    const col = this.children.find((c): c is Collider2D => c instanceof Collider2D);
    col?.onEnter.on(() => {
      this.score += 1;
      this.x = randRange(60, 740);
      this.y = randRange(60, 540);
      const label = this.scene?.getNode("ScoreLabel");
      if (label instanceof Text2D) {
        label.text = \`SCORE: \${this.score}\`;
      }
    });
  }
}
`,
      },
    };
  }

  if (templateId === "platformer-starter") {
    return {
      scene: {
        formatVersion: SCENE_FORMAT_VERSION,
        root: {
          type: "Scene",
          name: "MainScene",
          children: [
            {
              type: "TileMap",
              name: "Stage",
              props: {
                x: 0,
                y: 440,
                tileWidth: 40,
                tileHeight: 40,
                columns: 4,
                colorMap: { "1": "#6c7086", "2": "#a6e3a1" },
                data: [
                  [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
                  [0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0],
                  [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
                  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
                ],
              },
            },
            {
              type: "Shape2D",
              name: "Player",
              script: "scripts/PlatformPlayer.ts",
              props: {
                shape: { kind: "rect", width: 32, height: 48, anchorX: 0.5, anchorY: 1 },
                fillColor: "#4cc9f0",
                x: 160,
                y: 520,
                moveSpeed: 220,
              },
              children: [
                {
                  type: "Camera2D",
                  name: "MainCamera",
                  props: { active: true, smoothing: 0.15 },
                },
              ],
            },
          ],
        },
      },
      scripts: {
        "scripts/PlatformPlayer.ts": `import { Shape2D, input } from "koma-js";

export default class PlatformPlayer extends Shape2D {
  moveSpeed = 220;
  private vy = 0;
  private readonly floorY = 520;

  onUpdate(dt: number): void {
    const dir = (input.isDown("ArrowRight") ? 1 : 0) - (input.isDown("ArrowLeft") ? 1 : 0);
    this.x += dir * this.moveSpeed * dt;

    if (this.y >= this.floorY && input.isJustPressed("Space")) {
      this.vy = -420;
    }
    this.vy += 980 * dt;
    this.y += this.vy * dt;
    if (this.y >= this.floorY) {
      this.y = this.floorY;
      this.vy = 0;
    }
  }
}
`,
      },
    };
  }

  return {
    scene: {
      formatVersion: SCENE_FORMAT_VERSION,
      root: {
        type: "Scene",
        name: "MainScene",
        children: [
          {
            type: "Shape2D",
            name: "Player",
            props: {
              shape: { kind: "rect", width: 40, height: 40, anchorX: 0.5, anchorY: 0.5 },
              fillColor: "#4cc9f0",
              x: 400,
              y: 300,
            },
          },
        ],
      },
    },
    scripts: {},
  };
}

/** 新規プロジェクトのテンプレート一式を生成して開く */
export async function createProject(
  parentDir: string,
  rawName: string,
  templateId: ProjectTemplateId = "empty",
): Promise<LoadedProject> {
  const trimmedName = rawName.trim();
  if (!trimmedName || /[\\/:*?"<>|]/.test(trimmedName)) {
    throw new Error(`不正なプロジェクト名です: "${rawName}"`);
  }

  const projectDir = resolve(parentDir, trimmedName);
  const configPath = join(projectDir, PROJECT_FILE_NAME);
  if (existsSync(configPath)) {
    throw new Error(`既にプロジェクトが存在します: "${projectDir}"`);
  }

  await mkdir(join(projectDir, "scenes"), { recursive: true });
  await mkdir(join(projectDir, "scripts"), { recursive: true });
  await mkdir(join(projectDir, "assets"), { recursive: true });

  const config: ProjectConfig = {
    formatVersion: PROJECT_FORMAT_VERSION,
    name: trimmedName,
    width: 800,
    height: 600,
    clearColor: "#1a1a2e",
    entryScene: "scenes/main.scene.json",
  };

  const { scene: initialScene, scripts } = buildTemplateAssets(templateId);

  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  await writeFile(
    join(projectDir, config.entryScene),
    `${JSON.stringify(initialScene, null, 2)}\n`,
    "utf8",
  );
  for (const [relScriptPath, content] of Object.entries(scripts)) {
    const target = resolveSafeProjectPath(projectDir, relScriptPath);
    await writeFile(target, content, "utf8");
  }

  const files = await listProjectFiles(projectDir);
  return {
    projectDir,
    config,
    scenePath: config.entryScene,
    sceneData: initialScene,
    files,
  };
}

/** 既存プロジェクトを読み込む */
export async function openProject(projectDir: string): Promise<LoadedProject> {
  const root = resolve(projectDir);
  const configPath = join(root, PROJECT_FILE_NAME);
  if (!existsSync(configPath)) {
    throw new Error(`"${PROJECT_FILE_NAME}" が見つかりません: "${root}"`);
  }

  const configRaw = await readFile(configPath, "utf8");
  const config = JSON.parse(configRaw) as ProjectConfig;
  if (config.formatVersion !== PROJECT_FORMAT_VERSION) {
    throw new Error(
      `未対応のプロジェクト形式バージョンです: ${String(config.formatVersion)}`,
    );
  }

  const sceneData = await loadScene(root, config.entryScene);
  const files = await listProjectFiles(root);
  return {
    projectDir: root,
    config,
    scenePath: config.entryScene,
    sceneData,
    files,
  };
}

/** `koma.project.json` を保存する */
export async function saveProjectConfig(
  projectDir: string,
  config: ProjectConfig,
): Promise<void> {
  const target = resolveSafeProjectPath(projectDir, PROJECT_FILE_NAME);
  await writeFile(target, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

/** シーン JSON ファイルを読み込む */
export async function loadScene(projectDir: string, relativePath: string): Promise<SceneData> {
  const target = resolveSafeProjectPath(projectDir, relativePath);
  const raw = await readFile(target, "utf8");
  return JSON.parse(raw) as SceneData;
}

/** シーン JSON ファイルを保存する */
export async function saveScene(
  projectDir: string,
  relativePath: string,
  sceneData: SceneData,
): Promise<void> {
  const target = resolveSafeProjectPath(projectDir, relativePath);
  await mkdir(resolve(target, ".."), { recursive: true });
  await writeFile(target, `${JSON.stringify(sceneData, null, 2)}\n`, "utf8");
}

/** 指定ファイルを `assets/` へコピーして相対パスを返す */
export async function importAssetFile(
  projectDir: string,
  sourceFilePath: string,
): Promise<string> {
  const fileName = basename(sourceFilePath);
  const relPath = `assets/${fileName}`;
  const target = resolveSafeProjectPath(projectDir, relPath);
  await mkdir(join(projectDir, "assets"), { recursive: true });
  await copyFile(sourceFilePath, target);
  return relPath;
}

/** `scripts/<ClassName>.ts` のテンプレートを生成する */
export async function createScriptFile(
  projectDir: string,
  rawClassName: string,
): Promise<string> {
  const className = rawClassName.trim().replace(/\.ts$/, "");
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(className)) {
    throw new Error(`スクリプトのクラス名は英数字とアンダースコアのみ使用できます: "${rawClassName}"`);
  }

  const relPath = `scripts/${className}.ts`;
  const target = resolveSafeProjectPath(projectDir, relPath);
  if (existsSync(target)) {
    throw new Error(`同名のスクリプトが既に存在します: "${relPath}"`);
  }

  await mkdir(join(projectDir, "scripts"), { recursive: true });
  const template = `import { Node2D, input } from "koma-js";

export default class ${className} extends Node2D {
  speed = 200;

  protected override update(dt: number): void {
    if (input.isDown("ArrowRight")) this.x += this.speed * dt;
    if (input.isDown("ArrowLeft")) this.x -= this.speed * dt;
  }
}
`;
  await writeFile(target, template, "utf8");
  return relPath;
}

/** `scenes/<SceneName>.scene.json` の新規シーンファイルを生成する */
export async function createSceneFile(
  projectDir: string,
  rawSceneName: string,
): Promise<string> {
  const sceneName = rawSceneName
    .trim()
    .replace(/\.scene\.json$/i, "")
    .replace(/\.json$/i, "");
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(sceneName)) {
    throw new Error(
      `シーン名は英数字・アンダースコア・ハイフンのみ使用できます: "${rawSceneName}"`,
    );
  }

  const relPath = `scenes/${sceneName}.scene.json`;
  const target = resolveSafeProjectPath(projectDir, relPath);
  if (existsSync(target)) {
    throw new Error(`同名のシーンが既に存在します: "${relPath}"`);
  }

  const initialScene: SceneData = {
    formatVersion: SCENE_FORMAT_VERSION,
    root: {
      type: "Scene",
      name: sceneName,
      children: [],
    },
  };
  await mkdir(join(projectDir, "scenes"), { recursive: true });
  await writeFile(target, `${JSON.stringify(initialScene, null, 2)}\n`, "utf8");
  return relPath;
}

/** `prefabs/<Name>.prefab.json` としてノードサブツリーを保存する */
export async function savePrefabFile(
  projectDir: string,
  rawPrefabName: string,
  nodeData: NodeData,
): Promise<string> {
  const base = rawPrefabName
    .trim()
    .replace(/\.prefab\.json$/i, "")
    .replace(/\.json$/i, "")
    .replace(/[^A-Za-z0-9_-]+/g, "_");
  const prefabName = base && /^[A-Za-z_]/.test(base) ? base : `Prefab_${base || "Node"}`;

  const relPath = `prefabs/${prefabName}.prefab.json`;
  const target = resolveSafeProjectPath(projectDir, relPath);
  await mkdir(join(projectDir, "prefabs"), { recursive: true });
  await writeFile(target, `${JSON.stringify(nodeData, null, 2)}\n`, "utf8");
  return relPath;
}

/** プレハブ JSON ファイルを読み込む */
export async function loadPrefabFile(projectDir: string, relativePath: string): Promise<NodeData> {
  const target = resolveSafeProjectPath(projectDir, relativePath);
  const raw = await readFile(target, "utf8");
  return JSON.parse(raw) as NodeData;
}

/** プロジェクト内のテキストファイルを読み込む */
export async function readProjectTextFile(
  projectDir: string,
  relativePath: string,
): Promise<string> {
  const target = resolveSafeProjectPath(projectDir, relativePath);
  return readFile(target, "utf8");
}

/** プロジェクト内のテキストファイルを書き込む */
export async function writeProjectTextFile(
  projectDir: string,
  relativePath: string,
  content: string,
): Promise<void> {
  const target = resolveSafeProjectPath(projectDir, relativePath);
  await mkdir(resolve(target, ".."), { recursive: true });
  await writeFile(target, content, "utf8");
}

/** アセットファイルを編集ビューポート表示用の Data URL として読み込む */
export async function resolveAssetDataUrl(
  projectDir: string,
  relativePath: string,
): Promise<string | null> {
  const target = resolveSafeProjectPath(projectDir, relativePath);
  if (!existsSync(target)) return null;

  const ext = extname(target).toLowerCase();
  const mime = MIME_BY_EXT[ext] ?? "application/octet-stream";
  const buf = await readFile(target);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

function isSameDir(a: string, b: string): boolean {
  const ra = resolve(a);
  const rb = resolve(b);
  return process.platform === "win32" ? ra.toLowerCase() === rb.toLowerCase() : ra === rb;
}

/** 最近開いたプロジェクト履歴を読み込む */
export async function loadRecentProjects(recentFilePath: string): Promise<RecentProjectEntry[]> {
  if (!existsSync(recentFilePath)) return [];
  try {
    const raw = await readFile(recentFilePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentProjectEntry =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.projectDir === "string" &&
        typeof item.name === "string" &&
        typeof item.lastOpenedAt === "string",
    );
  } catch {
    return [];
  }
}

/** 最近開いたプロジェクト履歴にエントリを追加（先頭へ移動し最大件数を維持） */
export async function recordRecentProject(
  recentFilePath: string,
  entry: { projectDir: string; name: string },
  maxEntries = 10,
): Promise<RecentProjectEntry[]> {
  const resolvedDir = resolve(entry.projectDir);
  const current = await loadRecentProjects(recentFilePath);
  const next: RecentProjectEntry[] = [
    {
      projectDir: resolvedDir,
      name: entry.name,
      lastOpenedAt: new Date().toISOString(),
    },
    ...current.filter((item) => !isSameDir(item.projectDir, resolvedDir)),
  ].slice(0, Math.max(1, maxEntries));

  await mkdir(dirname(recentFilePath), { recursive: true });
  await writeFile(recentFilePath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

/** 最近開いたプロジェクト履歴から指定ディレクトリを除外する */
export async function removeRecentProject(
  recentFilePath: string,
  projectDir: string,
): Promise<RecentProjectEntry[]> {
  const current = await loadRecentProjects(recentFilePath);
  const next = current.filter((item) => !isSameDir(item.projectDir, projectDir));
  await mkdir(dirname(recentFilePath), { recursive: true });
  await writeFile(recentFilePath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

