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
export type StudioLogLevel = "info" | "warn" | "error";

export interface StudioLogEntry {
  id: number;
  level: StudioLogLevel;
  message: string;
  timestamp: string;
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

  setLoadedProject: (loaded: LoadedProject) => void;
  closeProject: () => void;
  selectNode: (editorId: string | null) => void;
  addNode: (parentId: string, nodeType: CreatableNodeType) => EditorNode | null;
  deleteNode: (editorId: string) => void;
  duplicateNode: (editorId: string) => void;
  moveNodeOrder: (editorId: string, direction: "up" | "down") => void;
  updateNodeMeta: (
    editorId: string,
    patch: { name?: string; tags?: string[]; script?: string | undefined },
  ) => void;
  updateNodeProps: (editorId: string, propsPatch: Record<string, unknown>) => void;
  setFiles: (files: ProjectFilesSnapshot) => void;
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
      logs: [
        ...state.logs,
        createLogEntry("info", `プロジェクト "${loaded.config.name}" を読み込みました。`),
      ],
    }));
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
    }),

  selectNode: (editorId) => set({ selectedNodeId: editorId }),

  addNode: (parentId, nodeType) => {
    const { rootNode } = get();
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
    });
    return newNode;
  },

  deleteNode: (editorId) => {
    const { rootNode, selectedNodeId } = get();
    if (!rootNode || rootNode.editorId === editorId) return;
    const nextRoot = removeEditorNode(rootNode, editorId);
    set({
      rootNode: nextRoot,
      selectedNodeId: selectedNodeId === editorId ? nextRoot.editorId : selectedNodeId,
      isDirty: true,
    });
  },

  duplicateNode: (editorId) => {
    const { rootNode } = get();
    if (!rootNode || rootNode.editorId === editorId) return;
    const target = findEditorNode(rootNode, editorId);
    if (!target) return;
    const copy = cloneEditorNode(target);
    const nextRoot = duplicateInTree(rootNode, editorId, copy);
    set({
      rootNode: nextRoot,
      selectedNodeId: copy.editorId,
      isDirty: true,
    });
  },

  moveNodeOrder: (editorId, direction) => {
    const { rootNode } = get();
    if (!rootNode || rootNode.editorId === editorId) return;
    const nextRoot = reorderInTree(rootNode, editorId, direction);
    if (nextRoot !== rootNode) {
      set({ rootNode: nextRoot, isDirty: true });
    }
  },

  updateNodeMeta: (editorId, patch) => {
    const { rootNode } = get();
    if (!rootNode) return;
    const nextRoot = mapEditorTree(rootNode, editorId, (node) => ({
      ...node,
      name: patch.name !== undefined ? patch.name : node.name,
      tags: patch.tags !== undefined ? patch.tags : node.tags,
      script: "script" in patch ? patch.script : node.script,
    }));
    set({ rootNode: nextRoot, isDirty: true });
  },

  updateNodeProps: (editorId, propsPatch) => {
    const { rootNode } = get();
    if (!rootNode) return;
    const nextRoot = mapEditorTree(rootNode, editorId, (node) => ({
      ...node,
      props: { ...node.props, ...propsPatch },
    }));
    set({ rootNode: nextRoot, isDirty: true });
  },

  setFiles: (files) => set({ files }),

  markSaved: () => set({ isDirty: false }),

  setMode: (mode) => set({ mode, isPaused: false }),

  togglePause: () => set((s) => ({ isPaused: s.mode === "play" ? !s.isPaused : false })),

  toggleDebug: () => set((s) => ({ showDebug: !s.showDebug })),

  addLog: (level, message) =>
    set((s) => ({ logs: [...s.logs.slice(-199), createLogEntry(level, message)] })),

  clearLogs: () => set({ logs: [] }),
}));

