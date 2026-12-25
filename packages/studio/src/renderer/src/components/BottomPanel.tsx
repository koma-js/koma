import { type ReactNode, useState } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";

/**
 * 下部ペイン：アセット一覧 / コンソールログ タブパネル
 */
export function BottomPanel(): ReactNode {
  const projectDir = useStudioStore((s) => s.projectDir);
  const scenePath = useStudioStore((s) => s.scenePath);
  const rootNode = useStudioStore((s) => s.rootNode);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const isDirty = useStudioStore((s) => s.isDirty);
  const files = useStudioStore((s) => s.files);
  const logs = useStudioStore((s) => s.logs);
  const setFiles = useStudioStore((s) => s.setFiles);
  const setLoadedScene = useStudioStore((s) => s.setLoadedScene);
  const instantiateNodeData = useStudioStore((s) => s.instantiateNodeData);
  const openScriptTab = useStudioStore((s) => s.openScriptTab);
  const addLog = useStudioStore((s) => s.addLog);
  const clearLogs = useStudioStore((s) => s.clearLogs);

  const [tab, setTab] = useState<"assets" | "console">("assets");
  const [sceneName, setSceneName] = useState("stage1");
  const [scriptName, setScriptName] = useState("Player");

  const handleImportAsset = async (): Promise<void> => {
    if (!projectDir || !window.studioApi) return;
    try {
      const added = await window.studioApi.importAsset(projectDir);
      if (!added) return;
      const nextFiles = await window.studioApi.listProjectFiles(projectDir);
      setFiles(nextFiles);
      addLog("info", `アセットを追加しました: ${added}`);
    } catch (err) {
      addLog("error", err instanceof Error ? err.message : String(err));
    }
  };

  const handleCreateScript = async (): Promise<void> => {
    if (!projectDir || !window.studioApi || !scriptName.trim()) return;
    try {
      const added = await window.studioApi.createScript(projectDir, scriptName);
      const nextFiles = await window.studioApi.listProjectFiles(projectDir);
      setFiles(nextFiles);
      const content = await window.studioApi.readTextFile(projectDir, added);
      openScriptTab(added, content);
      addLog("info", `スクリプトを作成しました: ${added}`);
    } catch (err) {
      addLog("error", err instanceof Error ? err.message : String(err));
    }
  };

  const handleOpenScript = async (scriptPath: string): Promise<void> => {
    if (!projectDir || !window.studioApi) return;
    try {
      const content = await window.studioApi.readTextFile(projectDir, scriptPath);
      openScriptTab(scriptPath, content);
    } catch (err) {
      addLog("error", err instanceof Error ? err.message : String(err));
    }
  };

  const handleSwitchScene = async (targetScenePath: string): Promise<void> => {
    if (!projectDir || !window.studioApi || targetScenePath === scenePath) return;
    if (
      isDirty &&
      !window.confirm("未保存のシーン変更があります。保存せずに別シーンへ切り替えますか？")
    ) {
      return;
    }
    try {
      const sceneData = await window.studioApi.loadScene(projectDir, targetScenePath);
      setLoadedScene(targetScenePath, sceneData);
      addLog("info", `シーンを切り替えました: ${targetScenePath}`);
    } catch (err) {
      addLog("error", err instanceof Error ? err.message : String(err));
    }
  };

  const handleCreateScene = async (): Promise<void> => {
    if (!projectDir || !window.studioApi || !sceneName.trim()) return;
    try {
      const added = await window.studioApi.createScene(projectDir, sceneName);
      const nextFiles = await window.studioApi.listProjectFiles(projectDir);
      setFiles(nextFiles);
      addLog("info", `シーンを作成しました: ${added}`);
      if (
        !isDirty ||
        window.confirm("未保存のシーン変更があります。保存せずに新しいシーンへ切り替えますか？")
      ) {
        const sceneData = await window.studioApi.loadScene(projectDir, added);
        setLoadedScene(added, sceneData);
      }
    } catch (err) {
      addLog("error", err instanceof Error ? err.message : String(err));
    }
  };

  const handleInstantiatePrefab = async (prefabPath: string): Promise<void> => {
    if (!projectDir || !rootNode || !window.studioApi) return;
    try {
      const nodeData = await window.studioApi.loadPrefab(projectDir, prefabPath);
      const parentId = selectedNodeId ?? rootNode.editorId;
      instantiateNodeData(parentId, nodeData);
      addLog("info", `プレハブを配置しました: ${prefabPath}`);
    } catch (err) {
      addLog("error", `プレハブ配置に失敗しました: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <section className="pane pane-bottom">
      <div className="pane-header">
        <div style={{ display: "flex", gap: "6px" }}>
          <button
            type="button"
            className={`btn ${tab === "assets" ? "btn-primary" : ""}`}
            onClick={() => setTab("assets")}
          >
            アセット / スクリプト
          </button>
          <button
            type="button"
            className={`btn ${tab === "console" ? "btn-primary" : ""}`}
            onClick={() => setTab("console")}
          >
            コンソール ({logs.length})
          </button>
        </div>

        {tab === "assets" ? (
          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <input
              className="input"
              style={{ width: "120px" }}
              value={scriptName}
              onChange={(e) => setScriptName(e.target.value)}
              placeholder="Player"
            />
            <button type="button" className="btn" onClick={() => void handleCreateScript()}>
              + スクリプト作成
            </button>
            <button type="button" className="btn" onClick={() => void handleImportAsset()}>
              + アセット追加
            </button>
          </div>
        ) : (
          <button type="button" className="btn" onClick={clearLogs}>
            クリア
          </button>
        )}
      </div>

      <div className="pane-body">
        {tab === "assets" ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "12px" }}>
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                  marginBottom: "4px",
                }}
              >
                <div className="inspector-section-title" style={{ marginBottom: 0 }}>
                  Scenes（クリックで切替）
                </div>
                <div style={{ display: "flex", gap: "4px" }}>
                  <input
                    className="input"
                    style={{ width: "90px", padding: "2px 6px", fontSize: "12px" }}
                    value={sceneName}
                    onChange={(e) => setSceneName(e.target.value)}
                    placeholder="stage1"
                  />
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "2px 6px", fontSize: "12px" }}
                    onClick={() => void handleCreateScene()}
                  >
                    + シーン作成
                  </button>
                </div>
              </div>
              {files.scenes.map((f) => {
                const isActive = f === scenePath;
                return (
                  <div
                    key={f}
                    onClick={() => void handleSwitchScene(f)}
                    style={{
                      padding: "2px 4px",
                      cursor: isActive ? "default" : "pointer",
                      borderRadius: "3px",
                      color: isActive ? "var(--text-primary)" : "var(--accent)",
                      fontWeight: isActive ? 600 : 400,
                    }}
                    title={isActive ? "現在編集中のシーン" : "このシーンに切り替える"}
                  >
                    {f} {isActive ? "(編集中)" : ""}
                  </div>
                );
              })}
            </div>
            <div>
              <div className="inspector-section-title">Scripts（クリックで編集）</div>
              {files.scripts.length === 0 ? (
                <div style={{ color: "var(--text-muted)" }}>（なし）</div>
              ) : (
                files.scripts.map((f) => (
                  <div
                    key={f}
                    onClick={() => void handleOpenScript(f)}
                    style={{
                      padding: "2px 4px",
                      cursor: "pointer",
                      borderRadius: "3px",
                      color: "var(--accent)",
                    }}
                    title="内蔵コードエディタで開く"
                  >
                    {f}
                  </div>
                ))
              )}
            </div>
            <div>
              <div className="inspector-section-title">Prefabs（クリックで配置）</div>
              {(files.prefabs ?? []).length === 0 ? (
                <div style={{ color: "var(--text-muted)" }}>（なし）</div>
              ) : (
                (files.prefabs ?? []).map((f) => (
                  <div
                    key={f}
                    onClick={() => void handleInstantiatePrefab(f)}
                    style={{
                      padding: "2px 4px",
                      cursor: "pointer",
                      borderRadius: "3px",
                      color: "var(--accent)",
                    }}
                    title="クリックしてシーンにインスタンス配置"
                  >
                    {f}
                  </div>
                ))
              )}
            </div>
            <div>
              <div className="inspector-section-title">Assets（ビューポートへ D&D 配置）</div>
              {files.assets.length === 0 ? (
                <div style={{ color: "var(--text-muted)" }}>（なし）</div>
              ) : (
                files.assets.map((f) => {
                  const isImage = /\.(png|jpe?g|webp|gif|svg)$/i.test(f);
                  return (
                    <div
                      key={f}
                      draggable={isImage}
                      onDragStart={(e) => {
                        if (!isImage) return;
                        e.dataTransfer.setData("application/x-koma-asset", f);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      title={isImage ? "ビューポートにドラッグして Sprite として配置" : f}
                      style={{
                        padding: "2px 4px",
                        borderRadius: "3px",
                        cursor: isImage ? "grab" : "default",
                      }}
                    >
                      {f}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : logs.length === 0 ? (
          <div style={{ color: "var(--text-muted)" }}>ログはありません。</div>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              style={{
                fontFamily: "monospace",
                padding: "2px 0",
                color:
                  entry.level === "error"
                    ? "var(--danger)"
                    : entry.level === "warn"
                      ? "var(--warning)"
                      : "var(--text-main)",
              }}
            >
              [{entry.timestamp}] [{entry.level.toUpperCase()}] {entry.message}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

