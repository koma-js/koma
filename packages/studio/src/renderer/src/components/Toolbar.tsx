import type { ReactNode } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";

export interface ToolbarProps {
  onSave: () => Promise<void>;
}

/**
 * 上部ツールバー（再生制御・保存・デバッグ・書き出し）
 */
export function Toolbar({ onSave }: ToolbarProps): ReactNode {
  const config = useStudioStore((s) => s.config);
  const isDirty = useStudioStore((s) => s.isDirty);
  const mode = useStudioStore((s) => s.mode);
  const isPaused = useStudioStore((s) => s.isPaused);
  const showDebug = useStudioStore((s) => s.showDebug);
  const setMode = useStudioStore((s) => s.setMode);
  const togglePause = useStudioStore((s) => s.togglePause);
  const toggleDebug = useStudioStore((s) => s.toggleDebug);
  const closeProject = useStudioStore((s) => s.closeProject);
  const addLog = useStudioStore((s) => s.addLog);

  return (
    <header className="studio-toolbar">
      <div className="studio-toolbar-group">
        <strong>{config?.name ?? "koma Studio"}</strong>
        {isDirty && <span style={{ color: "var(--warning)" }}>*未保存</span>}
        <button type="button" className="btn" onClick={closeProject} title="プロジェクトを閉じる">
          閉じる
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
          onClick={() => addLog("info", "Web 書き出し機能は後続タスクで実装されます。")}
        >
          Web 書き出し
        </button>
      </div>
    </header>
  );
}

