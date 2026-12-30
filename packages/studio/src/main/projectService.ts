import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, extname, isAbsolute, join, relative, resolve } from "node:path";
import { type NodeData, SCENE_FORMAT_VERSION, type SceneData } from "koma-js";
import {
  type LoadedProject,
  PROJECT_FORMAT_VERSION,
  type ProjectConfig,
  type ProjectFilesSnapshot,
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

/** 新規プロジェクトのテンプレート一式を生成して開く */
export async function createProject(
  parentDir: string,
  rawName: string,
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

  const initialScene: SceneData = {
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
  };

  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  await writeFile(
    join(projectDir, config.entryScene),
    `${JSON.stringify(initialScene, null, 2)}\n`,
    "utf8",
  );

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

