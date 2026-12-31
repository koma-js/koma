import type { NodeData, SceneData } from "koma-js";

/** `koma.project.json` の現行フォーマットバージョン */
export const PROJECT_FORMAT_VERSION = 1 as const;

/** `koma.project.json` の設定データ */
export interface ProjectConfig {
  formatVersion: number;
  name: string;
  width: number;
  height: number;
  clearColor: string;
  entryScene: string;
  /** 書き出し時のアプリアイコン相対パス（例: "assets/icon.ico" / "assets/icon.icns"） */
  icon?: string;
}

/** 新規プロジェクト作成時のテンプレート種別 */
export type ProjectTemplateId = "empty" | "coin-game" | "platformer-starter";

/** 最近開いたプロジェクトの履歴エントリ */
export interface RecentProjectEntry {
  projectDir: string;
  name: string;
  lastOpenedAt: string;
}

/** プロジェクト内のファイル一覧スナップショット（プロジェクトルートからの相対パス） */
export interface ProjectFilesSnapshot {
  scenes: string[];
  scripts: string[];
  assets: string[];
  prefabs?: string[];
}

/** 読み込み済みプロジェクト一式 */
export interface LoadedProject {
  projectDir: string;
  config: ProjectConfig;
  scenePath: string;
  sceneData: SceneData;
  files: ProjectFilesSnapshot;
}

/** Web（HTML5）書き出し結果サマリー */
export interface WebExportResult {
  outDir: string;
  exportedFiles: string[];
}

/** デスクトップアプリ書き出し結果サマリー */
export interface DesktopExportResult {
  outDir: string;
  appPaths: string[];
}

/** Monaco Editor 登録用の koma 型定義ファイル */
export interface KomaTypeLib {
  filePath: string;
  content: string;
}

/** IPC チャンネル名定義 */
export const IPC_CHANNELS = {
  SELECT_DIRECTORY: "studio:select-directory",
  CREATE_PROJECT: "studio:create-project",
  OPEN_PROJECT: "studio:open-project",
  GET_RECENT_PROJECTS: "studio:get-recent-projects",
  REMOVE_RECENT_PROJECT: "studio:remove-recent-project",
  SAVE_PROJECT_CONFIG: "studio:save-project-config",
  CREATE_SCENE: "studio:create-scene",
  LOAD_SCENE: "studio:load-scene",
  SAVE_SCENE: "studio:save-scene",
  SAVE_PREFAB: "studio:save-prefab",
  LOAD_PREFAB: "studio:load-prefab",
  LIST_PROJECT_FILES: "studio:list-project-files",
  IMPORT_ASSET: "studio:import-asset",
  IMPORT_ASSET_FILES: "studio:import-asset-files",
  CREATE_SCRIPT: "studio:create-script",
  READ_TEXT_FILE: "studio:read-text-file",
  WRITE_TEXT_FILE: "studio:write-text-file",
  RESOLVE_ASSET_DATA_URL: "studio:resolve-asset-data-url",
  BUNDLE_PREVIEW: "studio:bundle-preview",
  EXPORT_WEB_BUILD: "studio:export-web-build",
  EXPORT_DESKTOP_BUILD: "studio:export-desktop-build",
  GET_KOMA_TYPES: "studio:get-koma-types",
  WATCH_PROJECT: "studio:watch-project",
  UNWATCH_PROJECT: "studio:unwatch-project",
  FILES_CHANGED: "studio:files-changed",
} as const;

export interface FilesChangedEvent {
  projectDir: string;
  changedPaths: string[];
}

/** Preload 経由で Renderer へ公開する型付き Studio API */
export interface StudioBridgeApi {
  ping(): string;
  selectDirectory(title?: string): Promise<string | null>;
  createProject(
    parentDir: string,
    projectName: string,
    templateId?: ProjectTemplateId,
  ): Promise<LoadedProject>;
  openProject(projectDir: string): Promise<LoadedProject>;
  getRecentProjects(): Promise<RecentProjectEntry[]>;
  removeRecentProject(projectDir: string): Promise<RecentProjectEntry[]>;
  saveProjectConfig(projectDir: string, config: ProjectConfig): Promise<void>;
  createScene(projectDir: string, sceneName: string): Promise<string>;
  loadScene(projectDir: string, relativePath: string): Promise<SceneData>;
  saveScene(projectDir: string, relativePath: string, sceneData: SceneData): Promise<void>;
  savePrefab(projectDir: string, prefabName: string, nodeData: NodeData): Promise<string>;
  loadPrefab(projectDir: string, relativePath: string): Promise<NodeData>;
  listProjectFiles(projectDir: string): Promise<ProjectFilesSnapshot>;
  importAsset(projectDir: string): Promise<string | null>;
  importAssetFiles(projectDir: string, sourcePaths: string[]): Promise<string[]>;
  getPathForFile(file: File): string;
  createScript(projectDir: string, className: string): Promise<string>;
  readTextFile(projectDir: string, relativePath: string): Promise<string>;
  writeTextFile(projectDir: string, relativePath: string, content: string): Promise<void>;
  resolveAssetDataUrl(projectDir: string, relativePath: string): Promise<string | null>;
  bundlePreview(projectDir: string, sceneData: SceneData, debug: boolean): Promise<string>;
  exportWebBuild(
    projectDir: string,
    outDir: string,
    sceneData?: SceneData,
  ): Promise<WebExportResult>;
  exportDesktopBuild(
    projectDir: string,
    outDir: string,
    sceneData?: SceneData,
  ): Promise<DesktopExportResult>;
  getKomaTypes(): Promise<KomaTypeLib[]>;
  watchProject(projectDir: string): Promise<void>;
  unwatchProject(): Promise<void>;
  onFilesChanged(listener: (event: FilesChangedEvent) => void): () => void;
}

