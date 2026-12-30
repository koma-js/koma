import { type NodeData, SCENE_FORMAT_VERSION, type SceneData } from "koma-js";

/** Studio で追加可能な標準ノード型 */
export const CREATABLE_NODE_TYPES = [
  "Node2D",
  "Sprite",
  "AnimatedSprite",
  "Shape2D",
  "Text2D",
  "Camera2D",
  "UILayer",
  "Collider2D",
  "TileMap",
  "ParticleSystem",
  "Timer",
  "Node",
] as const;

export type CreatableNodeType = (typeof CREATABLE_NODE_TYPES)[number];

/** 編集中のノード表現（一意な editorId を保持する） */
export interface EditorNode {
  editorId: string;
  type: string;
  name: string;
  tags: string[];
  props: Record<string, unknown>;
  script?: string;
  children: EditorNode[];
}

let idCounter = 1;

/** 編集用の一意 ID を生成する */
export function generateEditorId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `node-${idCounter++}`;
}

/** `NodeData` を編集用の `EditorNode` ツリーへ変換する */
export function toEditorNode(data: NodeData): EditorNode {
  return {
    editorId: generateEditorId(),
    type: data.type,
    name: data.name ?? data.type,
    tags: data.tags ? [...data.tags] : [],
    props: data.props ? structuredClone(data.props) : {},
    script: data.script,
    children: (data.children ?? []).map(toEditorNode),
  };
}

/** 編集用の `EditorNode` ツリーを保存用 `NodeData` へ変換する */
export function toNodeData(node: EditorNode): NodeData {
  const result: NodeData = {
    type: node.type,
    name: node.name || undefined,
  };
  if (node.tags.length > 0) {
    result.tags = [...node.tags];
  }
  if (Object.keys(node.props).length > 0) {
    result.props = structuredClone(node.props);
  }
  if (node.script) {
    result.script = node.script;
  }
  if (node.children.length > 0) {
    result.children = node.children.map(toNodeData);
  }
  return result;
}

/** 編集用のルートノードを保存用 `SceneData` へ変換する */
export function toSceneData(root: EditorNode): SceneData {
  return {
    formatVersion: SCENE_FORMAT_VERSION,
    root: toNodeData(root),
  };
}

/** 指定したノード型の初期 `EditorNode` を生成する */
export function createDefaultEditorNode(type: CreatableNodeType): EditorNode {
  const base2DProps = {
    x: 0,
    y: 0,
    angle: 0,
    scaleX: 1,
    scaleY: 1,
    zIndex: 0,
    visible: true,
  };

  let props: Record<string, unknown> = {};
  switch (type) {
    case "Node2D":
      props = { ...base2DProps };
      break;
    case "Sprite":
      props = { ...base2DProps, source: "", anchorX: 0.5, anchorY: 0.5, alpha: 1 };
      break;
    case "AnimatedSprite":
      props = {
        ...base2DProps,
        source: "",
        frameWidth: 32,
        frameHeight: 32,
        columns: 4,
        anchorX: 0.5,
        anchorY: 0.5,
        alpha: 1,
        animations: {
          idle: { frames: [0, 1], fps: 6, loop: true },
        },
        initialAnimation: "idle",
      };
      break;
    case "Shape2D":
      props = {
        ...base2DProps,
        shape: { kind: "rect", width: 40, height: 40, anchorX: 0.5, anchorY: 0.5 },
        fillColor: "#4cc9f0",
      };
      break;
    case "Text2D":
      props = {
        ...base2DProps,
        text: "Hello koma",
        font: "18px sans-serif",
        color: "#ffffff",
        align: "left",
        baseline: "top",
      };
      break;
    case "Camera2D":
      props = { ...base2DProps, zoom: 1, active: true };
      break;
    case "UILayer":
      props = { visible: true };
      break;
    case "Collider2D":
      props = {
        ...base2DProps,
        shape: { kind: "rect", width: 40, height: 40 },
        layer: 1,
        mask: 0xffffffff,
        enabled: true,
      };
      break;
    case "TileMap":
      props = {
        ...base2DProps,
        tileWidth: 32,
        tileHeight: 32,
        source: "",
        columns: 4,
        colorMap: { "1": "#4cc9f0", "2": "#a6e3a1" },
        data: [
          [1, 1, 1, 1],
          [1, 0, 0, 1],
          [2, 2, 2, 2],
        ],
      };
      break;
    case "ParticleSystem":
      props = {
        ...base2DProps,
        emitting: true,
        emitRate: 12,
        maxParticles: 150,
        lifetime: 1.0,
        speed: 80,
        emitAngle: -90,
        spread: 45,
        gravityX: 0,
        gravityY: 120,
        startSize: 6,
        endSize: 1,
        startColor: "#f9e2af",
        endColor: "#f38ba8",
        shape: "circle",
        space: "world",
      };
      break;
    case "Timer":
      props = { duration: 1, repeat: false, autostart: true };
      break;
    case "Node":
    default:
      props = {};
      break;
  }

  return {
    editorId: generateEditorId(),
    type,
    name: type,
    tags: [],
    props,
    children: [],
  };
}

/** `EditorNode` を新しい `editorId` でディープ複製する */
export function cloneEditorNode(node: EditorNode, suffix: string = " (Copy)"): EditorNode {
  return {
    editorId: generateEditorId(),
    type: node.type,
    name: suffix ? `${node.name}${suffix}` : node.name,
    tags: [...node.tags],
    props: structuredClone(node.props),
    script: node.script,
    children: node.children.map((child) => cloneEditorNode(child, "")),
  };
}

/** ツリーから指定 ID のノードを検索する */
export function findEditorNode(root: EditorNode | null, editorId: string | null): EditorNode | null {
  if (!root || !editorId) return null;
  if (root.editorId === editorId) return root;
  for (const child of root.children) {
    const found = findEditorNode(child, editorId);
    if (found) return found;
  }
  return null;
}

/** ツリー内の指定ノードを不変更新する */
export function mapEditorTree(
  node: EditorNode,
  targetId: string,
  updater: (target: EditorNode) => EditorNode,
): EditorNode {
  if (node.editorId === targetId) {
    return updater(node);
  }
  if (node.children.length === 0) return node;

  let changed = false;
  const nextChildren = node.children.map((child) => {
    const updated = mapEditorTree(child, targetId, updater);
    if (updated !== child) changed = true;
    return updated;
  });
  return changed ? { ...node, children: nextChildren } : node;
}

/** ツリーから指定 ID のノードを削除した新しいツリーを返す（ルート自身は削除しない） */
export function removeEditorNode(root: EditorNode, targetId: string): EditorNode {
  if (root.editorId === targetId) return root;
  let changed = false;
  const nextChildren: EditorNode[] = [];
  for (const child of root.children) {
    if (child.editorId === targetId) {
      changed = true;
      continue;
    }
    const updated = removeEditorNode(child, targetId);
    if (updated !== child) changed = true;
    nextChildren.push(updated);
  }
  return changed ? { ...root, children: nextChildren } : root;
}

