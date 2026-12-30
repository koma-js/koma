import type { NodeData, SceneData } from "koma-js";
import { create } from "zustand";
import type { LoadedProject, ProjectConfig, ProjectFilesSnapshot } from "../../../shared/ipc.js";
import {
  cloneEditorNode,
  type CreatableNodeType,
  createDefaultEditorNode,
  type EditorNode,
  findEditorNode,
  mapEditorTree,
  removeEditorNode,
  toEditorNode,
} from "../types/editor.js";

export type StudioMode = "edit" | "play";
export type NodeDropPosition = "inside" | "before" | "after";
export type StudioLogLevel = "info" | "warn" | "error";

export interface StudioLogEntry {
  id: number;
  level: StudioLogLevel;
  message: string;
  timestamp: string;
}

export interface HistorySnapshot {
  rootNode: EditorNode;
  selectedNodeId: string | null;
}

const MAX_HISTORY_SIZE = 50;

export interface OpenScriptTab {
  path: string;
  content: string;
  savedContent: string;
}

export interface StudioState {
  projectDir: string | null;
  config: ProjectConfig | null;
  scenePath: string | null;
  rootNode: EditorNode | null;
  selectedNodeId: string | null;
  files: ProjectFilesSnapshot;
  isDirty: boolean;
  mode: StudioMode;
  isPaused: boolean;
  showDebug: boolean;
  logs: StudioLogEntry[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  pendingHistorySnapshot: HistorySnapshot | null;
  openScripts: OpenScriptTab[];
  activeCenterTab: string;

  setLoadedProject: (loaded: LoadedProject) => void;
  setLoadedScene: (scenePath: string, sceneData: SceneData) => void;
  setConfig: (config: ProjectConfig) => void;
  closeProject: () => void;
  selectNode: (editorId: string | null) => void;
  addNode: (parentId: string, nodeType: CreatableNodeType) => EditorNode | null;
  instantiateNodeData: (parentId: string, nodeData: NodeData) => EditorNode | null;
  addSpriteFromAsset: (
    parentId: string,
    assetPath: string,
    x: number,
    y: number,
  ) => EditorNode | null;
  deleteNode: (editorId: string) => void;
  duplicateNode: (editorId: string) => void;
  moveNodeOrder: (editorId: string, direction: "up" | "down") => void;
  moveNode: (nodeId: string, targetId: string, position: NodeDropPosition) => void;
  updateNodeMeta: (
    editorId: string,
    patch: { name?: string; tags?: string[]; script?: string | undefined },
  ) => void;
  updateNodeProps: (
    editorId: string,
    propsPatch: Record<string, unknown>,
    options?: { recordHistory?: boolean },
  ) => void;
  beginHistoryBatch: () => void;
  commitHistoryBatch: () => void;
  undo: () => void;
  redo: () => void;
  setFiles: (files: ProjectFilesSnapshot) => void;
  openScriptTab: (path: string, content: string) => void;
  closeScriptTab: (path: string) => void;
  setActiveCenterTab: (tab: string) => void;
  updateOpenScriptContent: (path: string, content: string) => void;
  markScriptSaved: (path: string, savedContent: string) => void;
  markSaved: () => void;
  setMode: (mode: StudioMode) => void;
  togglePause: () => void;
  toggleDebug: () => void;
  addLog: (level: StudioLogLevel, message: string) => void;
  clearLogs: () => void;
}

let logSeq = 1;

function createLogEntry(level: StudioLogLevel, message: string): StudioLogEntry {
  const now = new Date();
  const timestamp = now.toTimeString().slice(0, 8);
  return {
    id: logSeq++,
    level,
    message,
    timestamp,
  };
}

/** 兄弟配列内で指定ノードを上下移動した新しいツリーを返す */
function reorderInTree(
  node: EditorNode,
  targetId: string,
  direction: "up" | "down",
): EditorNode {
  const idx = node.children.findIndex((c) => c.editorId === targetId);
  if (idx !== -1) {
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= node.children.length) return node;
    const next = [...node.children];
    const tmp = next[idx]!;
    next[idx] = next[swapIdx]!;
    next[swapIdx] = tmp;
    return { ...node, children: next };
  }

  let changed = false;
  const nextChildren = node.children.map((child) => {
    const updated = reorderInTree(child, targetId, direction);
    if (updated !== child) changed = true;
    return updated;
  });
  return changed ? { ...node, children: nextChildren } : node;
}

/** 親ノードを探して対象ノードの直後に複製を挿入する */
function duplicateInTree(
  node: EditorNode,
  targetId: string,
  duplicated: EditorNode,
): EditorNode {
  const idx = node.children.findIndex((c) => c.editorId === targetId);
  if (idx !== -1) {
    const next = [...node.children];
    next.splice(idx + 1, 0, duplicated);
    return { ...node, children: next };
  }

  let changed = false;
  const nextChildren = node.children.map((child) => {
    const updated = duplicateInTree(child, targetId, duplicated);
    if (updated !== child) changed = true;
    return updated;
  });
  return changed ? { ...node, children: nextChildren } : node;
}

function isDescendantInTree(node: EditorNode, targetId: string): boolean {
  for (const child of node.children) {
    if (child.editorId === targetId || isDescendantInTree(child, targetId)) {
      return true;
    }
  }
  return false;
}

function insertRelativeInTree(
  node: EditorNode,
  targetId: string,
  inserted: EditorNode,
  position: "before" | "after",
): EditorNode {
  const idx = node.children.findIndex((c) => c.editorId === targetId);
  if (idx !== -1) {
    const next = [...node.children];
    next.splice(position === "before" ? idx : idx + 1, 0, inserted);
    return { ...node, children: next };
  }

  let changed = false;
  const nextChildren = node.children.map((child) => {
    const updated = insertRelativeInTree(child, targetId, inserted, position);
    if (updated !== child) changed = true;
    return updated;
  });
  return changed ? { ...node, children: nextChildren } : node;
}

function pushPast(
  past: HistorySnapshot[],
  snapshot: HistorySnapshot,
): HistorySnapshot[] {
  const next = [...past, snapshot];
  return next.length > MAX_HISTORY_SIZE ? next.slice(next.length - MAX_HISTORY_SIZE) : next;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  projectDir: null,
  config: null,
  scenePath: null,
  rootNode: null,
  selectedNodeId: null,
  files: { scenes: [], scripts: [], assets: [] },
  isDirty: false,
  mode: "edit",
  isPaused: false,
  showDebug: true,
  logs: [],
  past: [],
  future: [],
  pendingHistorySnapshot: null,
  openScripts: [],
  activeCenterTab: "viewport",

  setLoadedProject: (loaded) => {
    const root = toEditorNode(loaded.sceneData.root);
    const firstChild = root.children[0] ?? root;
    set((state) => ({
      projectDir: loaded.projectDir,
      config: loaded.config,
      scenePath: loaded.scenePath,
      rootNode: root,
      selectedNodeId: firstChild.editorId,
      files: loaded.files,
      isDirty: false,
      mode: "edit",
      isPaused: false,
      past: [],
      future: [],
      pendingHistorySnapshot: null,
      openScripts: [],
      activeCenterTab: "viewport",
      logs: [
        ...state.logs,
        createLogEntry("info", `プロジェクト "${loaded.config.name}" を読み込みました。`),
      ],
    }));
  },

  setLoadedScene: (scenePath, sceneData) => {
    const root = toEditorNode(sceneData.root);
    const firstChild = root.children[0] ?? root;
    set({
      scenePath,
      rootNode: root,
      selectedNodeId: firstChild.editorId,
      isDirty: false,
      mode: "edit",
      isPaused: false,
      past: [],
      future: [],
      pendingHistorySnapshot: null,
      activeCenterTab: "viewport",
    });
  },

  setConfig: (config) => {
    set({ config });
  },

  closeProject: () =>
    set({
      projectDir: null,
      config: null,
      scenePath: null,
      rootNode: null,
      selectedNodeId: null,
      files: { scenes: [], scripts: [], assets: [] },
      isDirty: false,
      mode: "edit",
      isPaused: false,
      past: [],
      future: [],
      pendingHistorySnapshot: null,
      openScripts: [],
      activeCenterTab: "viewport",
    }),

  selectNode: (editorId) => set({ selectedNodeId: editorId }),

  addNode: (parentId, nodeType) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode) return null;
    const newNode = createDefaultEditorNode(nodeType);
    const nextRoot = mapEditorTree(rootNode, parentId, (parent) => ({
      ...parent,
      children: [...parent.children, newNode],
    }));
    set({
      rootNode: nextRoot,
      selectedNodeId: newNode.editorId,
      isDirty: true,
      past: pushPast(past, { rootNode, selectedNodeId }),
      future: [],
    });
    return newNode;
  },

  instantiateNodeData: (parentId, nodeData) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode) return null;
    const newNode = toEditorNode(nodeData);
    const targetParent = findEditorNode(rootNode, parentId) ? parentId : rootNode.editorId;
    const nextRoot = mapEditorTree(rootNode, targetParent, (parent) => ({
      ...parent,
      children: [...parent.children, newNode],
    }));
    set({
      rootNode: nextRoot,
      selectedNodeId: newNode.editorId,
      isDirty: true,
      past: pushPast(past, { rootNode, selectedNodeId }),
      future: [],
      pendingHistorySnapshot: null,
    });
    return newNode;
  },

  addSpriteFromAsset: (parentId, assetPath, x, y) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode) return null;
    const baseName = assetPath.split("/").pop()?.replace(/\.[^.]+$/, "") || "Sprite";
    const newNode = createDefaultEditorNode("Sprite");
    newNode.name = baseName;
    newNode.props = { ...newNode.props, source: assetPath, x, y };
    const nextRoot = mapEditorTree(rootNode, parentId, (parent) => ({
      ...parent,
      children: [...parent.children, newNode],
    }));
    set({
      rootNode: nextRoot,
      selectedNodeId: newNode.editorId,
      isDirty: true,
      past: pushPast(past, { rootNode, selectedNodeId }),
      future: [],
    });
    return newNode;
  },

  deleteNode: (editorId) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode || rootNode.editorId === editorId) return;
    const nextRoot = removeEditorNode(rootNode, editorId);
    set({
      rootNode: nextRoot,
      selectedNodeId: selectedNodeId === editorId ? nextRoot.editorId : selectedNodeId,
      isDirty: true,
      past: pushPast(past, { rootNode, selectedNodeId }),
      future: [],
    });
  },

  duplicateNode: (editorId) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode || rootNode.editorId === editorId) return;
    const target = findEditorNode(rootNode, editorId);
    if (!target) return;
    const copy = cloneEditorNode(target);
    const nextRoot = duplicateInTree(rootNode, editorId, copy);
    set({
      rootNode: nextRoot,
      selectedNodeId: copy.editorId,
      isDirty: true,
      past: pushPast(past, { rootNode, selectedNodeId }),
      future: [],
    });
  },

  moveNodeOrder: (editorId, direction) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode || rootNode.editorId === editorId) return;
    const nextRoot = reorderInTree(rootNode, editorId, direction);
    if (nextRoot !== rootNode) {
      set({
        rootNode: nextRoot,
        isDirty: true,
        past: pushPast(past, { rootNode, selectedNodeId }),
        future: [],
      });
    }
  },

  moveNode: (nodeId, targetId, position) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode || nodeId === rootNode.editorId || nodeId === targetId) return;
    if (position !== "inside" && targetId === rootNode.editorId) return;

    const moving = findEditorNode(rootNode, nodeId);
    if (!moving || isDescendantInTree(moving, targetId)) return;

    const removedRoot = removeEditorNode(rootNode, nodeId);
    const nextRoot =
      position === "inside"
        ? mapEditorTree(removedRoot, targetId, (parent) => ({
            ...parent,
            children: [...parent.children, moving],
          }))
        : insertRelativeInTree(removedRoot, targetId, moving, position);

    set({
      rootNode: nextRoot,
      selectedNodeId: nodeId,
      isDirty: true,
      past: pushPast(past, { rootNode, selectedNodeId }),
      future: [],
    });
  },

  updateNodeMeta: (editorId, patch) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode) return;
    const nextRoot = mapEditorTree(rootNode, editorId, (node) => ({
      ...node,
      name: patch.name !== undefined ? patch.name : node.name,
      tags: patch.tags !== undefined ? patch.tags : node.tags,
      script: "script" in patch ? patch.script : node.script,
    }));
    set({
      rootNode: nextRoot,
      isDirty: true,
      past: pushPast(past, { rootNode, selectedNodeId }),
      future: [],
    });
  },

  updateNodeProps: (editorId, propsPatch, options) => {
    const { rootNode, selectedNodeId, past } = get();
    if (!rootNode) return;
    const nextRoot = mapEditorTree(rootNode, editorId, (node) => ({
      ...node,
      props: { ...node.props, ...propsPatch },
    }));
    const shouldRecord = options?.recordHistory ?? true;
    set({
      rootNode: nextRoot,
      isDirty: true,
      ...(shouldRecord
        ? { past: pushPast(past, { rootNode, selectedNodeId }), future: [] }
        : {}),
    });
  },

  beginHistoryBatch: () => {
    const { rootNode, selectedNodeId } = get();
    if (!rootNode) return;
    set({ pendingHistorySnapshot: { rootNode, selectedNodeId } });
  },

  commitHistoryBatch: () => {
    const { rootNode, pendingHistorySnapshot, past } = get();
    if (!pendingHistorySnapshot) return;
    if (!rootNode || pendingHistorySnapshot.rootNode === rootNode) {
      set({ pendingHistorySnapshot: null });
      return;
    }
    set({
      past: pushPast(past, pendingHistorySnapshot),
      future: [],
      pendingHistorySnapshot: null,
    });
  },

  undo: () => {
    const { past, future, rootNode, selectedNodeId } = get();
    if (past.length === 0 || !rootNode) return;
    const previous = past[past.length - 1]!;
    set({
      rootNode: previous.rootNode,
      selectedNodeId: previous.selectedNodeId,
      past: past.slice(0, -1),
      future: [...future, { rootNode, selectedNodeId }],
      isDirty: true,
      pendingHistorySnapshot: null,
    });
  },

  redo: () => {
    const { past, future, rootNode, selectedNodeId } = get();
    if (future.length === 0 || !rootNode) return;
    const next = future[future.length - 1]!;
    set({
      rootNode: next.rootNode,
      selectedNodeId: next.selectedNodeId,
      past: pushPast(past, { rootNode, selectedNodeId }),
      future: future.slice(0, -1),
      isDirty: true,
      pendingHistorySnapshot: null,
    });
  },

  setFiles: (files) => set({ files }),

  openScriptTab: (path, content) =>
    set((state) => {
      const existing = state.openScripts.find((t) => t.path === path);
      if (existing) {
        return { activeCenterTab: path };
      }
      return {
        openScripts: [...state.openScripts, { path, content, savedContent: content }],
        activeCenterTab: path,
      };
    }),

  closeScriptTab: (path) =>
    set((state) => {
      const next = state.openScripts.filter((t) => t.path !== path);
      const nextActive =
        state.activeCenterTab === path
          ? (next[next.length - 1]?.path ?? "viewport")
          : state.activeCenterTab;
      return { openScripts: next, activeCenterTab: nextActive };
    }),

  setActiveCenterTab: (tab) => set({ activeCenterTab: tab }),

  updateOpenScriptContent: (path, content) =>
    set((state) => ({
      openScripts: state.openScripts.map((t) => (t.path === path ? { ...t, content } : t)),
    })),

  markScriptSaved: (path, savedContent) =>
    set((state) => ({
      openScripts: state.openScripts.map((t) =>
        t.path === path ? { ...t, content: savedContent, savedContent } : t,
      ),
    })),

  markSaved: () => set({ isDirty: false }),

  setMode: (mode) =>
    set((state) => ({
      mode,
      isPaused: false,
      activeCenterTab: mode === "play" ? "viewport" : state.activeCenterTab,
    })),

  togglePause: () => set((s) => ({ isPaused: s.mode === "play" ? !s.isPaused : false })),

  toggleDebug: () => set((s) => ({ showDebug: !s.showDebug })),

  addLog: (level, message) =>
    set((s) => ({ logs: [...s.logs.slice(-199), createLogEntry(level, message)] })),

  clearLogs: () => set({ logs: [] }),
}));

