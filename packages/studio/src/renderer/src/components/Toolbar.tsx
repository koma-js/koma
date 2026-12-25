import { type ReactNode, useState } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";
import { toSceneData } from "../types/editor.js";
import { ProjectSettingsModal } from "./ProjectSettingsModal.js";

export interface ToolbarProps {
  onSave: () => Promise<void>;
}

/**
 * 上部ツールバー（再生制御・保存・デバッグ・書き出し）
 */
export function Toolbar({ onSave }: ToolbarProps): ReactNode {
  const projectDir = useStudioStore((s) => s.projectDir);
  const rootNode = useStudioStore((s) => s.rootNode);
  const config = useStudioStore((s) => s.config);
  const isDirty = useStudioStore((s) => s.isDirty);
  const mode = useStudioStore((s) => s.mode);
  const isPaused = useStudioStore((s) => s.isPaused);
  const showDebug = useStudioStore((s) => s.showDebug);
  const setMode = useStudioStore((s) => s.setMode);
  const togglePause = useStudioStore((s) => s.togglePause);
  const toggleDebug = useStudioStore((s) => s.toggleDebug);
  const closeProject = useStudioStore((s) => s.closeProject);
  const canUndo = useStudioStore((s) => s.past.length > 0);
  const canRedo = useStudioStore((s) => s.future.length > 0);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const addLog = useStudioStore((s) => s.addLog);
  const [exporting, setExporting] = useState<"web" | "desktop" | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleExportWeb = async (): Promise<void> => {
    if (!projectDir || !rootNode || !window.studioApi) return;
    setExporting("web");
    try {
      const outDir = await window.studioApi.selectDirectory("Web (HTML5) 書き出し先フォルダを選択");
      if (!outDir) return;
      const result = await window.studioApi.exportWebBuild(
        projectDir,
        outDir,
        toSceneData(rootNode),
      );
      addLog(
        "info",
        `Web 書き出しが完了しました: ${result.outDir} (${result.exportedFiles.length} ファイル)`,
      );
    } catch (err) {
      addLog("error", `Web 書き出しに失敗しました: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(null);
    }
  };

  const handleExportDesktop = async (): Promise<void> => {
    if (!projectDir || !rootNode || !window.studioApi) return;
    setExporting("desktop");
    addLog("info", "デスクトップアプリの書き出しを開始します（初回は Electron バイナリ取得のため時間がかかる場合があります）...");
    try {
      const outDir = await window.studioApi.selectDirectory("デスクトップアプリ (.exe / .app) 書き出し先フォルダを選択");
      if (!outDir) return;
      const result = await window.studioApi.exportDesktopBuild(
        projectDir,
        outDir,
        toSceneData(rootNode),
      );
      addLog(
        "info",
        `デスクトップアプリ書き出しが完了しました: ${result.appPaths.join(", ")}`,
      );
    } catch (err) {
      addLog(
        "error",
        `デスクトップアプリ書き出しに失敗しました: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <header className="studio-toolbar">
      <div className="studio-toolbar-group">
        <strong>{config?.name ?? "koma Studio"}</strong>
        {isDirty && <span style={{ color: "var(--warning)" }}>*未保存</span>}
        <button type="button" className="btn" onClick={closeProject} title="プロジェクトを閉じる">
          閉じる
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => setSettingsOpen(true)}
          title="プロジェクト設定 (koma.project.json)"
        >
          設定
        </button>
      </div>

      <div className="studio-toolbar-group">
        {mode === "edit" ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setMode("play")}
          >
            ▶ 再生
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={togglePause}>
              {isPaused ? "▶ 再開" : "⏸ 一時停止"}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setMode("edit")}
            >
              ⏹ 停止
            </button>
          </>
        )}
      </div>

      <div className="studio-toolbar-group">
        <button
          type="button"
          className="btn"
          disabled={!canUndo || mode !== "edit"}
          onClick={undo}
          title="元に戻す (Ctrl+Z)"
        >
          ↶ 元に戻す
        </button>
        <button
          type="button"
          className="btn"
          disabled={!canRedo || mode !== "edit"}
          onClick={redo}
          title="やり直す (Ctrl+Y)"
        >
          ↷ やり直す
        </button>
        <button type="button" className="btn" onClick={() => void onSave()}>
          保存 (Ctrl+S)
        </button>
        <button
          type="button"
          className={`btn ${showDebug ? "btn-primary" : ""}`}
          onClick={toggleDebug}
        >
          デバッグ枠: {showDebug ? "ON" : "OFF"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={exporting !== null}
          onClick={() => void handleExportWeb()}
        >
          {exporting === "web" ? "書き出し中..." : "Web 書き出し"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={exporting !== null}
          onClick={() => void handleExportDesktop()}
          title="Windows (.exe) / macOS (.app) 実行可能パッケージを出力"
        >
          {exporting === "desktop" ? "書き出し中..." : "アプリ書き出し"}
        </button>
      </div>

      <ProjectSettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </header>
  );
}

