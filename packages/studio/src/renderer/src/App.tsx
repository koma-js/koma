import { type ReactNode, useCallback, useEffect } from "react";
import { BottomPanel } from "./components/BottomPanel.js";
import { HierarchyPanel } from "./components/HierarchyPanel.js";
import { InspectorPanel } from "./components/InspectorPanel.js";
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
  const config = useStudioStore((s) => s.config);
  const mode = useStudioStore((s) => s.mode);
  const markSaved = useStudioStore((s) => s.markSaved);
  const addLog = useStudioStore((s) => s.addLog);

  const handleSave = useCallback(async (): Promise<void> => {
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

  // Ctrl+S / Cmd+S で保存
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  if (!projectDir || !rootNode) {
    return <WelcomeScreen />;
  }

  return (
    <div className="studio-shell">
      <Toolbar onSave={handleSave} />
      <div className="studio-workspace">
        <HierarchyPanel />

        <main className="pane pane-center">
          <div className="pane-header">
            <span>
              ビューポート ({config?.width ?? 800}x{config?.height ?? 600}) —{" "}
              {mode === "play" ? "再生中" : "編集モード"}
            </span>
          </div>
          <div
            className="pane-body"
            style={{
              display: "grid",
              placeItems: "center",
              color: "var(--text-muted)",
            }}
          >
            <div>
              {mode === "play"
                ? "プレビュー再生機能（iframe + esbuild）は次々タスクで実装されます。"
                : "2D 編集ビューポート（グリッド・選択・ドラッグ移動）は次タスクで実装されます。"}
            </div>
          </div>
        </main>

        <InspectorPanel />
        <BottomPanel />
      </div>
    </div>
  );
}
