import { KOMA_VERSION } from "koma-js";
import { type FormEvent, type ReactNode, useState } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";

/**
 * プロジェクトを開く前のスタート画面
 */
export function WelcomeScreen(): ReactNode {
  const setLoadedProject = useStudioStore((s) => s.setLoadedProject);
  const [projectName, setProjectName] = useState("my-koma-game");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!window.studioApi) return;
    setError(null);
    setBusy(true);
    try {
      const parentDir = await window.studioApi.selectDirectory("プロジェクトの作成先フォルダを選択");
      if (!parentDir) return;
      const loaded = await window.studioApi.createProject(parentDir, projectName);
      setLoadedProject(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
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
          <div style={{ display: "flex", gap: "8px" }}>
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
        </form>

        <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "16px" }}>
          <button type="button" className="btn" style={{ width: "100%" }} onClick={handleOpen} disabled={busy}>
            既存のプロジェクトを開く...
          </button>
        </div>

        {error && (
          <p style={{ marginTop: "14px", color: "var(--danger)", marginBottom: 0 }}>{error}</p>
        )}
      </div>
    </main>
  );
}

