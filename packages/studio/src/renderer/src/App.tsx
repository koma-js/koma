import { type ReactNode, useCallback, useEffect } from "react";
import { BottomPanel } from "./components/BottomPanel.js";
import { CodeEditorPane } from "./components/CodeEditorPane.js";
import { EditViewport } from "./components/EditViewport.js";
import { HierarchyPanel } from "./components/HierarchyPanel.js";
import { InspectorPanel } from "./components/InspectorPanel.js";
import { PlayViewport } from "./components/PlayViewport.js";
import { Toolbar } from "./components/Toolbar.js";
import { WelcomeScreen } from "./components/WelcomeScreen.js";
import { useStudioStore } from "./stores/useStudioStore.js";
import { toSceneData } from "./types/editor.js";

/**
 * `koma` Studio のルートコンポーネント（スタート画面 ↔ 4ペインエディタ）
 */
export function App(): ReactNode {
  const projectDir = useStudioStore((s) => s.projectDir);
  const scenePath = useStudioStore((s) => s.scenePath);
  const rootNode = useStudioStore((s) => s.rootNode);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const mode = useStudioStore((s) => s.mode);
  const openScripts = useStudioStore((s) => s.openScripts);
  const activeCenterTab = useStudioStore((s) => s.activeCenterTab);
  const setActiveCenterTab = useStudioStore((s) => s.setActiveCenterTab);
  const closeScriptTab = useStudioStore((s) => s.closeScriptTab);
  const markScriptSaved = useStudioStore((s) => s.markScriptSaved);
  const markSaved = useStudioStore((s) => s.markSaved);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const duplicateNode = useStudioStore((s) => s.duplicateNode);
  const addLog = useStudioStore((s) => s.addLog);

  const handleSaveScene = useCallback(async (): Promise<void> => {
    if (!projectDir || !scenePath || !rootNode || !window.studioApi) return;
    try {
      const sceneData = toSceneData(rootNode);
      await window.studioApi.saveScene(projectDir, scenePath, sceneData);
      markSaved();
      addLog("info", `シーンを保存しました: ${scenePath}`);
    } catch (err) {
      addLog("error", `保存に失敗しました: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [projectDir, scenePath, rootNode, markSaved, addLog]);

  const handleSaveScript = useCallback(
    async (scriptPath: string): Promise<void> => {
      if (!projectDir || !window.studioApi) return;
      const tab = useStudioStore.getState().openScripts.find((t) => t.path === scriptPath);
      if (!tab) return;
      try {
        await window.studioApi.writeTextFile(projectDir, scriptPath, tab.content);
        markScriptSaved(scriptPath, tab.content);
        addLog("info", `スクリプトを保存しました: ${scriptPath}`);
      } catch (err) {
        addLog(
          "error",
          `スクリプトの保存に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    },
    [projectDir, markScriptSaved, addLog],
  );

  // Ctrl+S / Ctrl+Z / Ctrl+Y / Ctrl+D ショートカット
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();

      if (key === "s") {
        e.preventDefault();
        if (activeCenterTab !== "viewport" && mode === "edit") {
          void handleSaveScript(activeCenterTab);
        } else {
          void handleSaveScene();
        }
        return;
      }

      if (mode !== "edit" || activeCenterTab !== "viewport") return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }

      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      } else if (key === "d" && selectedNodeId && rootNode && selectedNodeId !== rootNode.editorId) {
        e.preventDefault();
        duplicateNode(selectedNodeId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleSaveScene,
    handleSaveScript,
    activeCenterTab,
    mode,
    undo,
    redo,
    duplicateNode,
    selectedNodeId,
    rootNode,
  ]);

  if (!projectDir || !rootNode) {
    return <WelcomeScreen />;
  }

  const showScriptEditor = mode === "edit" && activeCenterTab !== "viewport";

  return (
    <div className="studio-shell">
      <Toolbar onSave={handleSaveScene} />
      <div className="studio-workspace">
        <HierarchyPanel />

        <div
          className="pane pane-center"
          style={{
            display: "flex",
            flexDirection: "column",
            minWidth: 0,
            minHeight: 0,
          }}
        >
          {openScripts.length > 0 && mode === "edit" && (
            <div
              style={{
                display: "flex",
                gap: "4px",
                padding: "4px 8px",
                background: "var(--bg-panel)",
                borderBottom: "1px solid var(--border-color)",
                overflowX: "auto",
              }}
            >
              <button
                type="button"
                className={`btn ${activeCenterTab === "viewport" ? "btn-primary" : ""}`}
                onClick={() => setActiveCenterTab("viewport")}
              >
                ビューポート
              </button>
              {openScripts.map((tab) => {
                const dirty = tab.content !== tab.savedContent;
                const active = activeCenterTab === tab.path;
                return (
                  <div
                    key={tab.path}
                    style={{ display: "flex", alignItems: "center", gap: "2px" }}
                  >
                    <button
                      type="button"
                      className={`btn ${active ? "btn-primary" : ""}`}
                      onClick={() => setActiveCenterTab(tab.path)}
                    >
                      {tab.path.split("/").pop()} {dirty ? "●" : ""}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: "2px 6px" }}
                      onClick={() => closeScriptTab(tab.path)}
                      title="タブを閉じる"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pane-center-slot">
            {mode === "play" ? (
              <PlayViewport />
            ) : showScriptEditor ? (
              <CodeEditorPane scriptPath={activeCenterTab} onSaveScript={handleSaveScript} />
            ) : (
              <EditViewport />
            )}
          </div>
        </div>

        <InspectorPanel />
        <BottomPanel />
      </div>
    </div>
  );
}
