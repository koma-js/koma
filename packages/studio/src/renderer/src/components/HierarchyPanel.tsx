import { type ReactNode, useState } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";
import { CREATABLE_NODE_TYPES, type CreatableNodeType, type EditorNode } from "../types/editor.js";

/**
 * 左ペイン：シーン階層（Node ツリー）パネル
 */
export function HierarchyPanel(): ReactNode {
  const rootNode = useStudioStore((s) => s.rootNode);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const selectNode = useStudioStore((s) => s.selectNode);
  const addNode = useStudioStore((s) => s.addNode);
  const deleteNode = useStudioStore((s) => s.deleteNode);
  const duplicateNode = useStudioStore((s) => s.duplicateNode);
  const moveNodeOrder = useStudioStore((s) => s.moveNodeOrder);

  const [newNodeType, setNewNodeType] = useState<CreatableNodeType>("Node2D");

  if (!rootNode) return null;

  const isRootSelected = !selectedNodeId || selectedNodeId === rootNode.editorId;
  const targetParentId = selectedNodeId ?? rootNode.editorId;

  const renderTree = (node: EditorNode, depth: number): ReactNode => {
    const isSelected = node.editorId === selectedNodeId;
    return (
      <div key={node.editorId}>
        <div
          className={`tree-item ${isSelected ? "selected" : ""}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          onClick={() => selectNode(node.editorId)}
        >
          <span className="tree-badge">{node.type}</span>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {node.name || node.type}
          </span>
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
            onClick={() => selectedNodeId && duplicateNode(selectedNodeId)}
            title="複製"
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

