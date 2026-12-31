import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { join } from "node:path";
import type { NodeData, SceneData } from "koma-js";
import { IPC_CHANNELS, type ProjectConfig, type ProjectTemplateId } from "../shared/ipc.js";
import { exportDesktopBuild } from "./desktopExporter.js";
import { startWatchingProject, stopWatchingProject } from "./fileWatcher.js";
import {
  createProject,
  createSceneFile,
  createScriptFile,
  importAssetFile,
  importAssetFiles,
  listProjectFiles,
  loadPrefabFile,
  loadRecentProjects,
  loadScene,
  openProject,
  readProjectTextFile,
  recordRecentProject,
  removeRecentProject,
  resolveAssetDataUrl,
  savePrefabFile,
  saveProjectConfig,
  saveScene,
  writeProjectTextFile,
} from "./projectService.js";
import { buildPreviewHtml, collectKomaTypeDefinitions, exportWebBuild } from "./runtimeBundler.js";

function getRecentProjectsFilePath(): string {
  return join(app.getPath("userData"), "recent-projects.json");
}

/**
 * Studio 用 IPC ハンドラ一式を登録する
 */
export function registerIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.SELECT_DIRECTORY, async (_event, title?: string) => {
    const win = BrowserWindow.getFocusedWindow();
    const options: Electron.OpenDialogOptions = {
      title: title ?? "フォルダを選択",
      properties: ["openDirectory", "createDirectory"],
    };
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0] ?? null;
  });

  ipcMain.handle(
    IPC_CHANNELS.CREATE_PROJECT,
    async (
      _event,
      parentDir: string,
      projectName: string,
      templateId?: ProjectTemplateId,
    ) => {
      const loaded = await createProject(parentDir, projectName, templateId);
      await recordRecentProject(getRecentProjectsFilePath(), {
        projectDir: loaded.projectDir,
        name: loaded.config.name,
      });
      return loaded;
    },
  );

  ipcMain.handle(IPC_CHANNELS.OPEN_PROJECT, async (_event, projectDir: string) => {
    const loaded = await openProject(projectDir);
    await recordRecentProject(getRecentProjectsFilePath(), {
      projectDir: loaded.projectDir,
      name: loaded.config.name,
    });
    return loaded;
  });

  ipcMain.handle(IPC_CHANNELS.GET_RECENT_PROJECTS, async () =>
    loadRecentProjects(getRecentProjectsFilePath()),
  );

  ipcMain.handle(IPC_CHANNELS.REMOVE_RECENT_PROJECT, async (_event, projectDir: string) =>
    removeRecentProject(getRecentProjectsFilePath(), projectDir),
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_PROJECT_CONFIG,
    async (_event, projectDir: string, config: ProjectConfig) =>
      saveProjectConfig(projectDir, config),
  );

  ipcMain.handle(
    IPC_CHANNELS.LOAD_SCENE,
    async (_event, projectDir: string, relativePath: string) =>
      loadScene(projectDir, relativePath),
  );

  ipcMain.handle(
    IPC_CHANNELS.CREATE_SCENE,
    async (_event, projectDir: string, sceneName: string) =>
      createSceneFile(projectDir, sceneName),
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_SCENE,
    async (_event, projectDir: string, relativePath: string, sceneData: SceneData) =>
      saveScene(projectDir, relativePath, sceneData),
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_PREFAB,
    async (_event, projectDir: string, prefabName: string, nodeData: NodeData) =>
      savePrefabFile(projectDir, prefabName, nodeData),
  );

  ipcMain.handle(
    IPC_CHANNELS.LOAD_PREFAB,
    async (_event, projectDir: string, relativePath: string) =>
      loadPrefabFile(projectDir, relativePath),
  );

  ipcMain.handle(IPC_CHANNELS.LIST_PROJECT_FILES, async (_event, projectDir: string) =>
    listProjectFiles(projectDir),
  );

  ipcMain.handle(IPC_CHANNELS.IMPORT_ASSET, async (_event, projectDir: string) => {
    const win = BrowserWindow.getFocusedWindow();
    const options: Electron.OpenDialogOptions = {
      title: "アセットファイルを選択",
      properties: ["openFile"],
      filters: [
        {
          name: "画像・音声アセット",
          extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg", "wav", "mp3", "ogg"],
        },
      ],
    };
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    const sourcePath = result.filePaths[0];
    if (result.canceled || !sourcePath) return null;
    return importAssetFile(projectDir, sourcePath);
  });

  ipcMain.handle(
    IPC_CHANNELS.IMPORT_ASSET_FILES,
    async (_event, projectDir: string, sourcePaths: string[]) =>
      importAssetFiles(projectDir, sourcePaths),
  );

  ipcMain.handle(
    IPC_CHANNELS.CREATE_SCRIPT,
    async (_event, projectDir: string, className: string) =>
      createScriptFile(projectDir, className),
  );

  ipcMain.handle(
    IPC_CHANNELS.READ_TEXT_FILE,
    async (_event, projectDir: string, relativePath: string) =>
      readProjectTextFile(projectDir, relativePath),
  );

  ipcMain.handle(
    IPC_CHANNELS.WRITE_TEXT_FILE,
    async (_event, projectDir: string, relativePath: string, content: string) =>
      writeProjectTextFile(projectDir, relativePath, content),
  );

  ipcMain.handle(
    IPC_CHANNELS.RESOLVE_ASSET_DATA_URL,
    async (_event, projectDir: string, relativePath: string) =>
      resolveAssetDataUrl(projectDir, relativePath),
  );

  ipcMain.handle(
    IPC_CHANNELS.BUNDLE_PREVIEW,
    async (_event, projectDir: string, sceneData: SceneData, debug: boolean) =>
      buildPreviewHtml(projectDir, sceneData, debug),
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPORT_WEB_BUILD,
    async (_event, projectDir: string, outDir: string, sceneData?: SceneData) =>
      exportWebBuild(projectDir, outDir, sceneData),
  );

  ipcMain.handle(
    IPC_CHANNELS.EXPORT_DESKTOP_BUILD,
    async (_event, projectDir: string, outDir: string, sceneData?: SceneData) =>
      exportDesktopBuild(projectDir, outDir, sceneData),
  );

  ipcMain.handle(IPC_CHANNELS.GET_KOMA_TYPES, async () => collectKomaTypeDefinitions());

  ipcMain.handle(IPC_CHANNELS.WATCH_PROJECT, async (_event, projectDir: string) => {
    startWatchingProject(projectDir, (changedPaths) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC_CHANNELS.FILES_CHANGED, {
            projectDir,
            changedPaths,
          });
        }
      }
    });
  });

  ipcMain.handle(IPC_CHANNELS.UNWATCH_PROJECT, async () => {
    stopWatchingProject();
  });
}

