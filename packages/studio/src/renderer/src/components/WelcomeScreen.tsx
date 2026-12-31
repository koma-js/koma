import { KOMA_VERSION } from "koma-js";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { ProjectTemplateId, RecentProjectEntry } from "../../../shared/ipc.js";
import { useStudioStore } from "../stores/useStudioStore.js";

const TEMPLATE_OPTIONS: Array<{ id: ProjectTemplateId; label: string }> = [
  { id: "empty", label: "空のプロジェクト（最小構成）" },
  { id: "coin-game", label: "コイン収集ミニゲーム（Player / Coin / HUD）" },
  { id: "platformer-starter", label: "横スクロール基礎（TileMap / Camera2D）" },
];

/**
 * プロジェクトを開く前のスタート画面
 */
export function WelcomeScreen(): ReactNode {
  const setLoadedProject = useStudioStore((s) => s.setLoadedProject);
  const [projectName, setProjectName] = useState("my-koma-game");
  const [templateId, setTemplateId] = useState<ProjectTemplateId>("empty");
  const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void window.studioApi?.getRecentProjects().then((items) => {
      if (active) setRecentProjects(items);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!window.studioApi) return;
    setError(null);
    setBusy(true);
    try {
      const parentDir = await window.studioApi.selectDirectory("プロジェクトの作成先フォルダを選択");
      if (!parentDir) return;
      const loaded = await window.studioApi.createProject(parentDir, projectName, templateId);
      setLoadedProject(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenRecent = async (projectDir: string): Promise<void> => {
    if (!window.studioApi) return;
    setError(null);
    setBusy(true);
    try {
      const loaded = await window.studioApi.openProject(projectDir);
      setLoadedProject(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveRecent = async (projectDir: string): Promise<void> => {
    if (!window.studioApi) return;
    const next = await window.studioApi.removeRecentProject(projectDir);
    setRecentProjects(next);
  };

  const handleOpen = async (): Promise<void> => {
    if (!window.studioApi) return;
    setError(null);
    setBusy(true);
    try {
      const projectDir = await window.studioApi.selectDirectory(
        "koma.project.json があるフォルダを選択",
      );
      if (!projectDir) return;
      const loaded = await window.studioApi.openProject(projectDir);
      setLoadedProject(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "24px",
        background: "var(--bg-base)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "460px",
          padding: "28px",
          borderRadius: "10px",
          background: "var(--bg-panel)",
          border: "1px solid var(--border-color)",
        }}
      >
        <h1 style={{ margin: "0 0 6px", fontSize: "22px" }}>koma Studio</h1>
        <p style={{ margin: "0 0 20px", color: "var(--text-muted)" }}>
          2D ゲームビジュアル統合開発環境（koma runtime v{KOMA_VERSION}）
        </p>

        <form onSubmit={handleCreate} style={{ marginBottom: "18px" }}>
          <label
            htmlFor="new-project-name"
            style={{ display: "block", marginBottom: "6px", color: "var(--text-muted)" }}
          >
            新規プロジェクト名
          </label>
          <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
            <input
              id="new-project-name"
              className="input"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              disabled={busy}
            />
            <button type="submit" className="btn btn-primary" disabled={busy || !projectName.trim()}>
              新規作成
            </button>
          </div>
          <label
            htmlFor="new-project-template"
            style={{ display: "block", marginBottom: "4px", fontSize: "12px", color: "var(--text-muted)" }}
          >
            テンプレート
          </label>
          <select
            id="new-project-template"
            className="select"
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value as ProjectTemplateId)}
            disabled={busy}
          >
            {TEMPLATE_OPTIONS.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.label}
              </option>
            ))}
          </select>
        </form>

        <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "16px" }}>
          <button type="button" className="btn" style={{ width: "100%" }} onClick={handleOpen} disabled={busy}>
            既存のプロジェクトを開く...
          </button>
        </div>

        {recentProjects.length > 0 && (
          <div style={{ borderTop: "1px solid var(--border-color)", marginTop: "16px", paddingTop: "14px" }}>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px" }}>
              最近開いたプロジェクト
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "180px", overflowY: "auto" }}>
              {recentProjects.map((item) => (
                <div
                  key={item.projectDir}
                  style={{ display: "flex", alignItems: "center", gap: "6px" }}
                >
                  <button
                    type="button"
                    className="btn"
                    style={{
                      flex: 1,
                      textAlign: "left",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-start",
                      padding: "6px 10px",
                      overflow: "hidden",
                    }}
                    onClick={() => void handleOpenRecent(item.projectDir)}
                    disabled={busy}
                  >
                    <span style={{ fontWeight: 600 }}>{item.name}</span>
                    <span
                      style={{
                        fontSize: "11px",
                        color: "var(--text-muted)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        width: "100%",
                      }}
                    >
                      {item.projectDir}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    title="履歴から削除"
                    style={{ padding: "6px 8px", color: "var(--text-muted)" }}
                    onClick={() => void handleRemoveRecent(item.projectDir)}
                    disabled={busy}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p style={{ marginTop: "14px", color: "var(--danger)", marginBottom: 0 }}>{error}</p>
        )}
      </div>
    </main>
  );
}

