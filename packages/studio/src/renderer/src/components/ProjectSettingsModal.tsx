import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import type { ProjectConfig } from "../../../shared/ipc.js";
import { useStudioStore } from "../stores/useStudioStore.js";

export interface ProjectSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * プロジェクト設定（koma.project.json）を GUI から編集・保存するモーダルダイアログ
 */
export function ProjectSettingsModal({ isOpen, onClose }: ProjectSettingsModalProps): ReactNode {
  const projectDir = useStudioStore((s) => s.projectDir);
  const config = useStudioStore((s) => s.config);
  const files = useStudioStore((s) => s.files);
  const setConfig = useStudioStore((s) => s.setConfig);
  const addLog = useStudioStore((s) => s.addLog);

  const [name, setName] = useState("");
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [clearColor, setClearColor] = useState("#1a1a2e");
  const [entryScene, setEntryScene] = useState("scenes/main.scene.json");
  const [icon, setIcon] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !config) return;
    setName(config.name);
    setWidth(config.width);
    setHeight(config.height);
    setClearColor(config.clearColor);
    setEntryScene(config.entryScene);
    setIcon(config.icon ?? "");
  }, [isOpen, config]);

  if (!isOpen || !config || !projectDir) return null;

  const sceneOptions = files.scenes.includes(entryScene)
    ? files.scenes
    : [entryScene, ...files.scenes];

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!window.studioApi) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      addLog("warn", "プロジェクト名を入力してください。");
      return;
    }
    const safeWidth = Math.max(64, Math.round(Number(width) || 800));
    const safeHeight = Math.max(64, Math.round(Number(height) || 600));

    const nextConfig: ProjectConfig = {
      formatVersion: config.formatVersion,
      name: trimmedName,
      width: safeWidth,
      height: safeHeight,
      clearColor: clearColor.trim() || "#1a1a2e",
      entryScene,
      icon: icon.trim() || undefined,
    };

    setSaving(true);
    try {
      await window.studioApi.saveProjectConfig(projectDir, nextConfig);
      setConfig(nextConfig);
      addLog("info", "プロジェクト設定を保存しました。");
      onClose();
    } catch (err) {
      addLog(
        "error",
        `プロジェクト設定の保存に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>プロジェクト設定</span>
          <button type="button" className="btn" style={{ padding: "2px 8px" }} onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className="modal-body">
            <div className="inspector-row">
              <span className="inspector-label">プロジェクト名</span>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="inspector-row">
              <span className="inspector-label">画面幅 (px)</span>
              <input
                type="number"
                min={64}
                step={1}
                className="input"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
              />
            </div>
            <div className="inspector-row">
              <span className="inspector-label">画面高さ (px)</span>
              <input
                type="number"
                min={64}
                step={1}
                className="input"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
              />
            </div>
            <div className="inspector-row">
              <span className="inspector-label">背景色</span>
              <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(clearColor) ? clearColor : "#1a1a2e"}
                  onChange={(e) => setClearColor(e.target.value)}
                  style={{ width: "36px", height: "28px", padding: 0, border: "none" }}
                />
                <input
                  className="input"
                  value={clearColor}
                  onChange={(e) => setClearColor(e.target.value)}
                />
              </div>
            </div>
            <div className="inspector-row">
              <span className="inspector-label">開始シーン</span>
              <select
                className="select"
                value={entryScene}
                onChange={(e) => setEntryScene(e.target.value)}
              >
                {sceneOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="inspector-row">
              <span className="inspector-label">アイコン</span>
              <select
                className="select"
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                title="Windows: .ico / macOS: .icns 推奨"
              >
                <option value="">（デフォルト）</option>
                {files.assets
                  .filter((a) => /\.(ico|icns|png)$/i.test(a))
                  .map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose} disabled={saving}>
              キャンセル
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "保存中..." : "保存"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
