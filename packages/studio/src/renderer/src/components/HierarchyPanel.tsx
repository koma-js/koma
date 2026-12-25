import { type ReactNode, useState } from "react";
import { type NodeDropPosition, useStudioStore } from "../stores/useStudioStore.js";
import {
  CREATABLE_NODE_TYPES,
  type CreatableNodeType,
  type EditorNode,
  findEditorNode,
  toNodeData,
} from "../types/editor.js";

/**
 * 左ペイン：シーン階層（Node ツリー）パネル
 */
export function HierarchyPanel(): ReactNode {
  const projectDir = useStudioStore((s) => s.projectDir);
  const rootNode = useStudioStore((s) => s.rootNode);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const selectNode = useStudioStore((s) => s.selectNode);
  const addNode = useStudioStore((s) => s.addNode);
  const deleteNode = useStudioStore((s) => s.deleteNode);
  const duplicateNode = useStudioStore((s) => s.duplicateNode);
  const moveNodeOrder = useStudioStore((s) => s.moveNodeOrder);
  const moveNode = useStudioStore((s) => s.moveNode);
  const updateNodeMeta = useStudioStore((s) => s.updateNodeMeta);
  const setFiles = useStudioStore((s) => s.setFiles);
  const addLog = useStudioStore((s) => s.addLog);

  const handleSavePrefab = async (): Promise<void> => {
    if (!projectDir || !selectedNodeId || !window.studioApi) return;
    const target = findEditorNode(rootNode, selectedNodeId);
    if (!target || target.editorId === rootNode?.editorId) return;
    try {
      const savedPath = await window.studioApi.savePrefab(
        projectDir,
        target.name,
        toNodeData(target),
      );
      const nextFiles = await window.studioApi.listProjectFiles(projectDir);
      setFiles(nextFiles);
      addLog("info", `プレハブを保存しました: ${savedPath}`);
    } catch (err) {
      addLog("error", `プレハブ保存に失敗しました: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const [newNodeType, setNewNodeType] = useState<CreatableNodeType>("Node2D");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: NodeDropPosition;
  } | null>(null);

  if (!rootNode) return null;

  const isRootSelected = !selectedNodeId || selectedNodeId === rootNode.editorId;
  const targetParentId = selectedNodeId ?? rootNode.editorId;

  const startRename = (node: EditorNode): void => {
    setEditingId(node.editorId);
    setEditingName(node.name);
  };

  const commitRename = (node: EditorNode): void => {
    if (editingId !== node.editorId) return;
    const trimmed = editingName.trim();
    if (trimmed !== node.name) {
      updateNodeMeta(node.editorId, { name: trimmed });
    }
    setEditingId(null);
  };

  const cancelRename = (): void => {
    setEditingId(null);
  };

  const getDropPosition = (
    e: React.DragEvent<HTMLDivElement>,
    isRoot: boolean,
  ): NodeDropPosition => {
    if (isRoot) return "inside";
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (ratio < 0.25) return "before";
    if (ratio > 0.75) return "after";
    return "inside";
  };

  const renderTree = (node: EditorNode, depth: number): ReactNode => {
    const isRoot = node.editorId === rootNode.editorId;
    const isSelected = node.editorId === selectedNodeId;
    const isEditing = node.editorId === editingId;
    const isDropTarget = dropTarget?.id === node.editorId;

    const dropStyle: React.CSSProperties = isDropTarget
      ? dropTarget.position === "before"
        ? { borderTop: "2px solid var(--accent)" }
        : dropTarget.position === "after"
          ? { borderBottom: "2px solid var(--accent)" }
          : { background: "rgba(137, 180, 250, 0.2)", outline: "1px dashed var(--accent)" }
      : {};

    return (
      <div key={node.editorId}>
        <div
          className={`tree-item ${isSelected ? "selected" : ""}`}
          style={{ paddingLeft: `${8 + depth * 14}px`, ...dropStyle }}
          draggable={!isRoot && !isEditing}
          onClick={() => selectNode(node.editorId)}
          onDoubleClick={() => startRename(node)}
          onDragStart={(e) => {
            if (isRoot) return;
            setDraggingId(node.editorId);
            e.dataTransfer.setData("text/plain", node.editorId);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={() => {
            setDraggingId(null);
            setDropTarget(null);
          }}
          onDragOver={(e) => {
            const sourceId = draggingId || e.dataTransfer.getData("text/plain");
            if (!sourceId || sourceId === node.editorId) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setDropTarget({ id: node.editorId, position: getDropPosition(e, isRoot) });
          }}
          onDragLeave={() => {
            if (dropTarget?.id === node.editorId) {
              setDropTarget(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            const sourceId = draggingId || e.dataTransfer.getData("text/plain");
            const pos = getDropPosition(e, isRoot);
            setDraggingId(null);
            setDropTarget(null);
            if (sourceId && sourceId !== node.editorId) {
              moveNode(sourceId, node.editorId, pos);
            }
          }}
        >
          <span className="tree-badge">{node.type}</span>
          {isEditing ? (
            <input
              type="text"
              className="input"
              autoFocus
              value={editingName}
              style={{ padding: "1px 4px", fontSize: "12px", height: "20px" }}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setEditingName(e.target.value)}
              onBlur={() => commitRename(node)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitRename(node);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  cancelRename();
                }
              }}
            />
          ) : (
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {node.name || node.type}
            </span>
          )}
        </div>
        {node.children.map((child) => renderTree(child, depth + 1))}
      </div>
    );
  };

  return (
    <aside className="pane pane-left">
      <div className="pane-header">
        <span>シーン階層</span>
        <div style={{ display: "flex", gap: "4px" }}>
          <button
            type="button"
            className="btn"
            disabled={isRootSelected}
            onClick={() => selectedNodeId && moveNodeOrder(selectedNodeId, "up")}
            title="上へ移動"
          >
            ↑
          </button>
          <button
            type="button"
            className="btn"
            disabled={isRootSelected}
            onClick={() => selectedNodeId && moveNodeOrder(selectedNodeId, "down")}
            title="下へ移動"
          >
            ↓
          </button>
          <button
            type="button"
            className="btn"
            disabled={isRootSelected}
            onClick={() => void handleSavePrefab()}
            title="選択中のノードをプレハブとして保存"
          >
            プレハブ化
          </button>
          <button
            type="button"
            className="btn"
            disabled={isRootSelected}
            onClick={() => selectedNodeId && duplicateNode(selectedNodeId)}
            title="複製 (Ctrl+D)"
          >
            複製
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={isRootSelected}
            onClick={() => selectedNodeId && deleteNode(selectedNodeId)}
            title="削除"
          >
            削除
          </button>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: "6px",
          padding: "8px",
          borderBottom: "1px solid var(--border-color)",
        }}
      >
        <select
          className="select"
          value={newNodeType}
          onChange={(e) => setNewNodeType(e.target.value as CreatableNodeType)}
        >
          {CREATABLE_NODE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-primary"
          style={{ whiteSpace: "nowrap" }}
          onClick={() => addNode(targetParentId, newNodeType)}
        >
          ＋追加
        </button>
      </div>

      <div className="pane-body">{renderTree(rootNode, 0)}</div>
    </aside>
  );
}
