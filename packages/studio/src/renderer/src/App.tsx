import { type ReactNode, useCallback, useEffect } from "react";
import { BottomPanel } from "./components/BottomPanel.js";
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
  const markSaved = useStudioStore((s) => s.markSaved);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const duplicateNode = useStudioStore((s) => s.duplicateNode);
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

  // Ctrl+S / Ctrl+Z / Ctrl+Y ショートカット
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();

      if (key === "s") {
        e.preventDefault();
        void handleSave();
        return;
      }

      if (mode !== "edit") return;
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
  }, [handleSave, mode, undo, redo, duplicateNode, selectedNodeId, rootNode]);

  if (!projectDir || !rootNode) {
    return <WelcomeScreen />;
  }

  return (
    <div className="studio-shell">
      <Toolbar onSave={handleSave} />
      <div className="studio-workspace">
        <HierarchyPanel />

        {mode === "edit" ? <EditViewport /> : <PlayViewport />}

        <InspectorPanel />
        <BottomPanel />
      </div>
    </div>
  );
}
