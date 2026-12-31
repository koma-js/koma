import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { NodeData, SceneData } from "koma-js";
import {
  IPC_CHANNELS,
  type ProjectConfig,
  type ProjectTemplateId,
  type StudioBridgeApi,
} from "../shared/ipc.js";

// contextBridge 経由でレンダラーへ型付き IPC API を公開する
const studioApi: StudioBridgeApi = {
  ping: () => "pong",
  selectDirectory: (title?: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.SELECT_DIRECTORY, title),
  createProject: (parentDir: string, projectName: string, templateId?: ProjectTemplateId) =>
    ipcRenderer.invoke(IPC_CHANNELS.CREATE_PROJECT, parentDir, projectName, templateId),
  openProject: (projectDir: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_PROJECT, projectDir),
  getRecentProjects: () => ipcRenderer.invoke(IPC_CHANNELS.GET_RECENT_PROJECTS),
  removeRecentProject: (projectDir: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.REMOVE_RECENT_PROJECT, projectDir),
  saveProjectConfig: (projectDir: string, config: ProjectConfig) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_PROJECT_CONFIG, projectDir, config),
  createScene: (projectDir: string, sceneName: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CREATE_SCENE, projectDir, sceneName),
  loadScene: (projectDir: string, relativePath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LOAD_SCENE, projectDir, relativePath),
  saveScene: (projectDir: string, relativePath: string, sceneData: SceneData) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_SCENE, projectDir, relativePath, sceneData),
  savePrefab: (projectDir: string, prefabName: string, nodeData: NodeData) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_PREFAB, projectDir, prefabName, nodeData),
  loadPrefab: (projectDir: string, relativePath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LOAD_PREFAB, projectDir, relativePath),
  listProjectFiles: (projectDir: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIST_PROJECT_FILES, projectDir),
  importAsset: (projectDir: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.IMPORT_ASSET, projectDir),
  importAssetFiles: (projectDir: string, sourcePaths: string[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.IMPORT_ASSET_FILES, projectDir, sourcePaths),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  createScript: (projectDir: string, className: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CREATE_SCRIPT, projectDir, className),
  readTextFile: (projectDir: string, relativePath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.READ_TEXT_FILE, projectDir, relativePath),
  writeTextFile: (projectDir: string, relativePath: string, content: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.WRITE_TEXT_FILE, projectDir, relativePath, content),
  resolveAssetDataUrl: (projectDir: string, relativePath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.RESOLVE_ASSET_DATA_URL, projectDir, relativePath),
  bundlePreview: (projectDir: string, sceneData: SceneData, debug: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.BUNDLE_PREVIEW, projectDir, sceneData, debug),
  exportWebBuild: (projectDir: string, outDir: string, sceneData?: SceneData) =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_WEB_BUILD, projectDir, outDir, sceneData),
  exportDesktopBuild: (projectDir: string, outDir: string, sceneData?: SceneData) =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_DESKTOP_BUILD, projectDir, outDir, sceneData),
  getKomaTypes: () => ipcRenderer.invoke(IPC_CHANNELS.GET_KOMA_TYPES),
  watchProject: (projectDir) => ipcRenderer.invoke(IPC_CHANNELS.WATCH_PROJECT, projectDir),
  unwatchProject: () => ipcRenderer.invoke(IPC_CHANNELS.UNWATCH_PROJECT),
  onFilesChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: { projectDir: string; changedPaths: string[] }) => {
      listener(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.FILES_CHANGED, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.FILES_CHANGED, handler);
    };
  },
};

contextBridge.exposeInMainWorld("studioApi", studioApi);
