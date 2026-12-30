import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";
import { findEditorNode } from "../types/editor.js";
import { extractScriptProperties, type ScriptPropDef } from "../utils/scriptProps.js";

function numProp(props: Record<string, unknown>, key: string, fallback: number = 0): number {
  const val = props[key];
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function strProp(props: Record<string, unknown>, key: string, fallback: string = ""): string {
  const val = props[key];
  return typeof val === "string" ? val : fallback;
}

function boolProp(props: Record<string, unknown>, key: string, fallback: boolean = true): boolean {
  const val = props[key];
  return typeof val === "boolean" ? val : fallback;
}

/**
 * 右ペイン：選択中ノードのプロパティ編集インスペクタ
 */
export function InspectorPanel(): ReactNode {
  const projectDir = useStudioStore((s) => s.projectDir);
  const rootNode = useStudioStore((s) => s.rootNode);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const files = useStudioStore((s) => s.files);
  const openScripts = useStudioStore((s) => s.openScripts);
  const updateNodeMeta = useStudioStore((s) => s.updateNodeMeta);
  const updateNodeProps = useStudioStore((s) => s.updateNodeProps);
  const openScriptTab = useStudioStore((s) => s.openScriptTab);
  const addLog = useStudioStore((s) => s.addLog);

  const handleOpenSelectedScript = async (scriptPath: string): Promise<void> => {
    if (!projectDir || !window.studioApi || !scriptPath) return;
    try {
      const content = await window.studioApi.readTextFile(projectDir, scriptPath);
      openScriptTab(scriptPath, content);
    } catch (err) {
      addLog("error", err instanceof Error ? err.message : String(err));
    }
  };

  const node = findEditorNode(rootNode, selectedNodeId);
  const openScriptTabEntry = node?.script
    ? openScripts.find((t) => t.path === node.script)
    : undefined;
  const [scriptSource, setScriptSource] = useState<string>("");

  useEffect(() => {
    if (!projectDir || !node?.script) {
      setScriptSource("");
      return;
    }
    if (openScriptTabEntry) {
      setScriptSource(openScriptTabEntry.content);
      return;
    }
    if (!window.studioApi) {
      setScriptSource("");
      return;
    }
    let cancelled = false;
    void window.studioApi
      .readTextFile(projectDir, node.script)
      .then((content) => {
        if (!cancelled) setScriptSource(content);
      })
      .catch(() => {
        if (!cancelled) setScriptSource("");
      });
    return () => {
      cancelled = true;
    };
  }, [projectDir, node?.script, openScriptTabEntry, files]);

  const scriptPropDefs: ScriptPropDef[] = useMemo(
    () => (node?.script && scriptSource ? extractScriptProperties(scriptSource) : []),
    [node?.script, scriptSource],
  );

  if (!node) {
    return (
      <aside className="pane pane-right">
        <div className="pane-header">
          <span>インスペクタ</span>
        </div>
        <div className="pane-body" style={{ color: "var(--text-muted)" }}>
          ノードを選択してください。
        </div>
      </aside>
    );
  }

  const is2D =
    node.type !== "Node" &&
    node.type !== "Scene" &&
    node.type !== "UILayer" &&
    node.type !== "Timer";
  const shapeObj = (node.props["shape"] ?? {}) as Record<string, unknown>;

  const renderNumberRow = (label: string, key: string, fallback: number = 0, step: number = 1) => (
    <div className="inspector-row" key={key}>
      <span className="inspector-label">{label}</span>
      <input
        type="number"
        step={step}
        className="input"
        value={numProp(node.props, key, fallback)}
        onChange={(e) => updateNodeProps(node.editorId, { [key]: Number(e.target.value) || 0 })}
      />
    </div>
  );

  return (
    <aside className="pane pane-right">
      <div className="pane-header">
        <span>インスペクタ ({node.type})</span>
      </div>
      <div className="pane-body">
        <div className="inspector-section">
          <div className="inspector-section-title">基本情報</div>
          <div className="inspector-row">
            <span className="inspector-label">名前</span>
            <input
              className="input"
              value={node.name}
              onChange={(e) => updateNodeMeta(node.editorId, { name: e.target.value })}
            />
          </div>
          <div className="inspector-row">
            <span className="inspector-label">タグ</span>
            <input
              className="input"
              placeholder="coin, enemy"
              value={node.tags.join(", ")}
              onChange={(e) =>
                updateNodeMeta(node.editorId, {
                  tags: e.target.value
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div className="inspector-row">
            <span className="inspector-label">スクリプト</span>
            <div style={{ display: "flex", gap: "4px", width: "100%" }}>
              <select
                className="select"
                value={node.script ?? ""}
                onChange={(e) =>
                  updateNodeMeta(node.editorId, { script: e.target.value || undefined })
                }
              >
                <option value="">（なし）</option>
                {files.scripts.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {node.script && (
                <button
                  type="button"
                  className="btn"
                  style={{ whiteSpace: "nowrap" }}
                  onClick={() => void handleOpenSelectedScript(node.script!)}
                >
                  編集
                </button>
              )}
            </div>
          </div>
        </div>

        {node.script && scriptPropDefs.length > 0 && (
          <div className="inspector-section">
            <div className="inspector-section-title">スクリプトプロパティ</div>
            {scriptPropDefs.map((def) => {
              const currentVal = node.props[def.name];
              if (def.type === "number") {
                const val =
                  typeof currentVal === "number" && Number.isFinite(currentVal)
                    ? currentVal
                    : (def.defaultValue as number);
                return (
                  <div className="inspector-row" key={def.name}>
                    <span className="inspector-label">{def.name}</span>
                    <input
                      type="number"
                      step="any"
                      className="input"
                      value={val}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        updateNodeProps(node.editorId, {
                          [def.name]: Number.isFinite(parsed) ? parsed : 0,
                        });
                      }}
                    />
                  </div>
                );
              }
              if (def.type === "boolean") {
                const val =
                  typeof currentVal === "boolean"
                    ? currentVal
                    : (def.defaultValue as boolean);
                return (
                  <div className="inspector-row" key={def.name}>
                    <span className="inspector-label">{def.name}</span>
                    <input
                      type="checkbox"
                      checked={val}
                      onChange={(e) =>
                        updateNodeProps(node.editorId, { [def.name]: e.target.checked })
                      }
                    />
                  </div>
                );
              }
              const val =
                typeof currentVal === "string"
                  ? currentVal
                  : (def.defaultValue as string);
              return (
                <div className="inspector-row" key={def.name}>
                  <span className="inspector-label">{def.name}</span>
                  <input
                    className="input"
                    value={val}
                    onChange={(e) =>
                      updateNodeProps(node.editorId, { [def.name]: e.target.value })
                    }
                  />
                </div>
              );
            })}
          </div>
        )}

        {is2D && (
          <div className="inspector-section">
            <div className="inspector-section-title">Transform (2D)</div>
            {renderNumberRow("X", "x", 0)}
            {renderNumberRow("Y", "y", 0)}
            {renderNumberRow("Angle (度)", "angle", 0)}
            {renderNumberRow("Scale X", "scaleX", 1, 0.1)}
            {renderNumberRow("Scale Y", "scaleY", 1, 0.1)}
            {renderNumberRow("zIndex", "zIndex", 0)}
            <div className="inspector-row">
              <span className="inspector-label">表示 (visible)</span>
              <input
                type="checkbox"
                checked={boolProp(node.props, "visible", true)}
                onChange={(e) => updateNodeProps(node.editorId, { visible: e.target.checked })}
              />
            </div>
          </div>
        )}

        {node.type === "Sprite" && (
          <div className="inspector-section">
            <div className="inspector-section-title">Sprite</div>
            <div className="inspector-row">
              <span className="inspector-label">画像ソース</span>
              <select
                className="select"
                value={strProp(node.props, "source")}
                onChange={(e) => updateNodeProps(node.editorId, { source: e.target.value })}
              >
                <option value="">（未選択）</option>
                {files.assets.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            {renderNumberRow("Anchor X", "anchorX", 0.5, 0.1)}
            {renderNumberRow("Anchor Y", "anchorY", 0.5, 0.1)}
            {renderNumberRow("Alpha", "alpha", 1, 0.1)}
          </div>
        )}

        {node.type === "Shape2D" && (
          <div className="inspector-section">
            <div className="inspector-section-title">Shape2D</div>
            <div className="inspector-row">
              <span className="inspector-label">形状</span>
              <select
                className="select"
                value={strProp(shapeObj, "kind", "rect")}
                onChange={(e) => {
                  const kind = e.target.value;
                  updateNodeProps(node.editorId, {
                    shape:
                      kind === "circle"
                        ? { kind: "circle", radius: 20 }
                        : { kind: "rect", width: 40, height: 40, anchorX: 0.5, anchorY: 0.5 },
                  });
                }}
              >
                <option value="rect">矩形 (rect)</option>
                <option value="circle">円 (circle)</option>
              </select>
            </div>
            {shapeObj["kind"] === "circle" ? (
              <div className="inspector-row">
                <span className="inspector-label">半径</span>
                <input
                  type="number"
                  className="input"
                  value={numProp(shapeObj, "radius", 20)}
                  onChange={(e) =>
                    updateNodeProps(node.editorId, {
                      shape: { kind: "circle", radius: Number(e.target.value) || 1 },
                    })
                  }
                />
              </div>
            ) : (
              <>
                <div className="inspector-row">
                  <span className="inspector-label">幅</span>
                  <input
                    type="number"
                    className="input"
                    value={numProp(shapeObj, "width", 40)}
                    onChange={(e) =>
                      updateNodeProps(node.editorId, {
                        shape: { ...shapeObj, kind: "rect", width: Number(e.target.value) || 1 },
                      })
                    }
                  />
                </div>
                <div className="inspector-row">
                  <span className="inspector-label">高さ</span>
                  <input
                    type="number"
                    className="input"
                    value={numProp(shapeObj, "height", 40)}
                    onChange={(e) =>
                      updateNodeProps(node.editorId, {
                        shape: { ...shapeObj, kind: "rect", height: Number(e.target.value) || 1 },
                      })
                    }
                  />
                </div>
              </>
            )}
            <div className="inspector-row">
              <span className="inspector-label">塗り色</span>
              <input
                className="input"
                value={strProp(node.props, "fillColor", "#4cc9f0")}
                onChange={(e) => updateNodeProps(node.editorId, { fillColor: e.target.value })}
              />
            </div>
          </div>
        )}

        {node.type === "Text2D" && (
          <div className="inspector-section">
            <div className="inspector-section-title">Text2D</div>
            <div className="inspector-row">
              <span className="inspector-label">文字列</span>
              <input
                className="input"
                value={strProp(node.props, "text")}
                onChange={(e) => updateNodeProps(node.editorId, { text: e.target.value })}
              />
            </div>
            <div className="inspector-row">
              <span className="inspector-label">フォント</span>
              <input
                className="input"
                value={strProp(node.props, "font", "18px sans-serif")}
                onChange={(e) => updateNodeProps(node.editorId, { font: e.target.value })}
              />
            </div>
            <div className="inspector-row">
              <span className="inspector-label">文字色</span>
              <input
                className="input"
                value={strProp(node.props, "color", "#ffffff")}
                onChange={(e) => updateNodeProps(node.editorId, { color: e.target.value })}
              />
            </div>
          </div>
        )}

        {node.type === "Camera2D" && (
          <div className="inspector-section">
            <div className="inspector-section-title">Camera2D</div>
            {renderNumberRow("Zoom", "zoom", 1, 0.1)}
            <div className="inspector-row">
              <span className="inspector-label">有効 (active)</span>
              <input
                type="checkbox"
                checked={boolProp(node.props, "active", true)}
                onChange={(e) => updateNodeProps(node.editorId, { active: e.target.checked })}
              />
            </div>
          </div>
        )}

        {node.type === "Collider2D" && (
          <div className="inspector-section">
            <div className="inspector-section-title">Collider2D</div>
            <div className="inspector-row">
              <span className="inspector-label">形状</span>
              <select
                className="select"
                value={strProp(shapeObj, "kind", "rect")}
                onChange={(e) => {
                  const kind = e.target.value;
                  updateNodeProps(node.editorId, {
                    shape:
                      kind === "circle"
                        ? { kind: "circle", radius: 20 }
                        : { kind: "rect", width: 40, height: 40 },
                  });
                }}
              >
                <option value="rect">矩形 (rect)</option>
                <option value="circle">円 (circle)</option>
              </select>
            </div>
            {renderNumberRow("Layer", "layer", 1)}
            {renderNumberRow("Mask", "mask", 0xffffffff)}
            <div className="inspector-row">
              <span className="inspector-label">有効 (enabled)</span>
              <input
                type="checkbox"
                checked={boolProp(node.props, "enabled", true)}
                onChange={(e) => updateNodeProps(node.editorId, { enabled: e.target.checked })}
              />
            </div>
          </div>
        )}

        {node.type === "TileMap" && (
          <div className="inspector-section">
            <div className="inspector-section-title">TileMap</div>
            {renderNumberRow("タイル幅", "tileWidth", 32, 1)}
            {renderNumberRow("タイル高", "tileHeight", 32, 1)}
            <div className="inspector-row">
              <span className="inspector-label">タイル画像</span>
              <select
                className="select"
                value={strProp(node.props, "source")}
                onChange={(e) => updateNodeProps(node.editorId, { source: e.target.value })}
              >
                <option value="">（単色カラーマップ）</option>
                {files.assets.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            {renderNumberRow("列数 (columns)", "columns", 4, 1)}
            <div className="inspector-row" style={{ alignItems: "start" }}>
              <span className="inspector-label">マップ配列</span>
              <textarea
                className="input"
                rows={4}
                style={{ fontFamily: "monospace", fontSize: "12px", resize: "vertical" }}
                value={
                  Array.isArray(node.props["data"])
                    ? (node.props["data"] as unknown[][])
                        .map((row) => (Array.isArray(row) ? row.join(",") : ""))
                        .join("\n")
                    : ""
                }
                onChange={(e) => {
                  const grid = e.target.value
                    .split(/\r?\n/)
                    .filter((line) => line.trim().length > 0)
                    .map((line) =>
                      line
                        .split(",")
                        .map((cell) => Number(cell.trim()) || 0),
                    );
                  updateNodeProps(node.editorId, { data: grid });
                }}
              />
            </div>
          </div>
        )}

        {node.type === "ParticleSystem" && (
          <div className="inspector-section">
            <div className="inspector-section-title">ParticleSystem</div>
            <div className="inspector-row">
              <span className="inspector-label">放出中</span>
              <input
                type="checkbox"
                checked={boolProp(node.props, "emitting", true)}
                onChange={(e) => updateNodeProps(node.editorId, { emitting: e.target.checked })}
              />
            </div>
            {renderNumberRow("放出数/秒", "emitRate", 12, 1)}
            {renderNumberRow("最大数", "maxParticles", 150, 10)}
            {renderNumberRow("寿命 (秒)", "lifetime", 1.0, 0.1)}
            {renderNumberRow("初速", "speed", 80, 5)}
            {renderNumberRow("放出角 (度)", "emitAngle", -90, 5)}
            {renderNumberRow("拡散角 (度)", "spread", 45, 5)}
            {renderNumberRow("重力 X", "gravityX", 0, 10)}
            {renderNumberRow("重力 Y", "gravityY", 120, 10)}
            {renderNumberRow("開始サイズ", "startSize", 6, 1)}
            {renderNumberRow("終了サイズ", "endSize", 1, 1)}
            <div className="inspector-row">
              <span className="inspector-label">開始色</span>
              <input
                className="input"
                value={strProp(node.props, "startColor", "#f9e2af")}
                onChange={(e) => updateNodeProps(node.editorId, { startColor: e.target.value })}
              />
            </div>
            <div className="inspector-row">
              <span className="inspector-label">終了色</span>
              <input
                className="input"
                value={strProp(node.props, "endColor", "#f38ba8")}
                onChange={(e) => updateNodeProps(node.editorId, { endColor: e.target.value })}
              />
            </div>
            <div className="inspector-row">
              <span className="inspector-label">形状</span>
              <select
                className="select"
                value={strProp(node.props, "shape", "circle")}
                onChange={(e) => updateNodeProps(node.editorId, { shape: e.target.value })}
              >
                <option value="circle">円 (circle)</option>
                <option value="rect">矩形 (rect)</option>
              </select>
            </div>
            <div className="inspector-row">
              <span className="inspector-label">座標空間</span>
              <select
                className="select"
                value={strProp(node.props, "space", "world")}
                onChange={(e) => updateNodeProps(node.editorId, { space: e.target.value })}
              >
                <option value="world">ワールド (world)</option>
                <option value="local">ローカル (local)</option>
              </select>
            </div>
          </div>
        )}

        {node.type === "AnimatedSprite" && (
          <div className="inspector-section">
            <div className="inspector-section-title">AnimatedSprite</div>
            <div className="inspector-row">
              <span className="inspector-label">画像ソース</span>
              <select
                className="select"
                value={strProp(node.props, "source")}
                onChange={(e) => updateNodeProps(node.editorId, { source: e.target.value })}
              >
                <option value="">（未設定）</option>
                {files.assets.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            {renderNumberRow("コマ幅 (px)", "frameWidth", 32, 1)}
            {renderNumberRow("コマ高 (px)", "frameHeight", 32, 1)}
            {renderNumberRow("列数 (columns)", "columns", 4, 1)}
            {renderNumberRow("不透明度", "alpha", 1, 0.1)}
            <div className="inspector-row">
              <span className="inspector-label">初期アニメ</span>
              <input
                className="input"
                value={strProp(node.props, "initialAnimation", "idle")}
                onChange={(e) =>
                  updateNodeProps(node.editorId, { initialAnimation: e.target.value })
                }
              />
            </div>
            <div className="inspector-row" style={{ alignItems: "start" }}>
              <span className="inspector-label">アニメ定義</span>
              <textarea
                className="input"
                rows={4}
                style={{ fontFamily: "monospace", fontSize: "12px", resize: "vertical" }}
                defaultValue={JSON.stringify(node.props["animations"] ?? {}, null, 2)}
                key={`${node.editorId}-animations`}
                onBlur={(e) => {
                  try {
                    const parsed = JSON.parse(e.target.value);
                    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                      updateNodeProps(node.editorId, { animations: parsed });
                    }
                  } catch {
                    // 不正 JSON の場合は更新しない
                  }
                }}
              />
            </div>
          </div>
        )}

        {node.type === "Timer" && (
          <div className="inspector-section">
            <div className="inspector-section-title">Timer</div>
            {renderNumberRow("待機時間 (秒)", "duration", 1, 0.1)}
            <div className="inspector-row">
              <span className="inspector-label">繰り返し</span>
              <input
                type="checkbox"
                checked={boolProp(node.props, "repeat", false)}
                onChange={(e) => updateNodeProps(node.editorId, { repeat: e.target.checked })}
              />
            </div>
            <div className="inspector-row">
              <span className="inspector-label">自動開始</span>
              <input
                type="checkbox"
                checked={boolProp(node.props, "autostart", true)}
                onChange={(e) => updateNodeProps(node.editorId, { autostart: e.target.checked })}
              />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

