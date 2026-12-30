import { SCENE_FORMAT_VERSION } from "koma-js";
import { beforeEach, describe, expect, it } from "vitest";
import { useStudioStore } from "../src/renderer/src/stores/useStudioStore.js";
import { toSceneData } from "../src/renderer/src/types/editor.js";

describe("studio/useStudioStore", () => {
  beforeEach(() => {
    useStudioStore.getState().closeProject();
    useStudioStore.getState().clearLogs();
  });

  it("プロジェクト読み込み後にノード追加・複製・並び替え・削除・プロパティ更新ができる", () => {
    const store = useStudioStore.getState();
    store.setLoadedProject({
      projectDir: "/tmp/demo",
      config: {
        formatVersion: 1,
        name: "demo",
        width: 800,
        height: 600,
        clearColor: "#1a1a2e",
        entryScene: "scenes/main.scene.json",
      },
      scenePath: "scenes/main.scene.json",
      sceneData: {
        formatVersion: SCENE_FORMAT_VERSION,
        root: { type: "Scene", name: "MainScene", children: [] },
      },
      files: { scenes: ["scenes/main.scene.json"], scripts: [], assets: [] },
    });

    const rootId = useStudioStore.getState().rootNode!.editorId;

    // ノード追加
    const sprite = useStudioStore.getState().addNode(rootId, "Sprite");
    expect(sprite).not.toBeNull();
    expect(useStudioStore.getState().isDirty).toBe(true);
    expect(useStudioStore.getState().rootNode?.children).toHaveLength(1);

    // プロパティ・メタ更新
    useStudioStore.getState().updateNodeMeta(sprite!.editorId, {
      name: "Hero",
      tags: ["player"],
      script: "scripts/Player.ts",
    });
    useStudioStore.getState().updateNodeProps(sprite!.editorId, { x: 120, y: 240 });

    // 複製
    useStudioStore.getState().duplicateNode(sprite!.editorId);
    expect(useStudioStore.getState().rootNode?.children).toHaveLength(2);
    expect(useStudioStore.getState().rootNode?.children[1]?.name).toBe("Hero (Copy)");

    // 並び替え
    const copyId = useStudioStore.getState().rootNode!.children[1]!.editorId;
    useStudioStore.getState().moveNodeOrder(copyId, "up");
    expect(useStudioStore.getState().rootNode?.children[0]?.editorId).toBe(copyId);

    // 保存用 SceneData へ変換（editorId などの編集用フィールドが混ざらないこと）
    const sceneData = toSceneData(useStudioStore.getState().rootNode!);
    expect(sceneData.formatVersion).toBe(SCENE_FORMAT_VERSION);
    expect(sceneData.root.children?.[1]?.name).toBe("Hero");
    expect(sceneData.root.children?.[1]?.script).toBe("scripts/Player.ts");
    expect((sceneData.root.children?.[1] as unknown as Record<string, unknown>)["editorId"]).toBeUndefined();

    // 削除（ルート自身は削除されない）
    useStudioStore.getState().deleteNode(rootId);
    expect(useStudioStore.getState().rootNode).not.toBeNull();

    useStudioStore.getState().deleteNode(copyId);
    expect(useStudioStore.getState().rootNode?.children).toHaveLength(1);
  });

  it("Undo / Redo およびドラッグバッチ履歴まとめが正しく動作する", () => {
    const store = useStudioStore.getState();
    store.setLoadedProject({
      projectDir: "/tmp/demo",
      config: {
        formatVersion: 1,
        name: "demo",
        width: 800,
        height: 600,
        clearColor: "#1a1a2e",
        entryScene: "scenes/main.scene.json",
      },
      scenePath: "scenes/main.scene.json",
      sceneData: {
        formatVersion: SCENE_FORMAT_VERSION,
        root: { type: "Scene", name: "MainScene", children: [] },
      },
      files: { scenes: ["scenes/main.scene.json"], scripts: [], assets: [] },
    });

    const rootId = useStudioStore.getState().rootNode!.editorId;
    const node = useStudioStore.getState().addNode(rootId, "Shape2D")!;
    expect(useStudioStore.getState().past).toHaveLength(1);

    // 連続ドラッグ（recordHistory: false）を 1 回の履歴にまとめる
    useStudioStore.getState().beginHistoryBatch();
    useStudioStore.getState().updateNodeProps(node.editorId, { x: 10 }, { recordHistory: false });
    useStudioStore.getState().updateNodeProps(node.editorId, { x: 50 }, { recordHistory: false });
    useStudioStore.getState().updateNodeProps(node.editorId, { x: 100 }, { recordHistory: false });
    useStudioStore.getState().commitHistoryBatch();

    expect(useStudioStore.getState().past).toHaveLength(2);
    expect(useStudioStore.getState().rootNode?.children[0]?.props["x"]).toBe(100);

    // Undo でドラッグ前（x: 0）に一気に戻る
    useStudioStore.getState().undo();
    expect(useStudioStore.getState().rootNode?.children[0]?.props["x"]).toBe(0);
    expect(useStudioStore.getState().future).toHaveLength(1);

    // Redo で x: 100 に戻る
    useStudioStore.getState().redo();
    expect(useStudioStore.getState().rootNode?.children[0]?.props["x"]).toBe(100);
    expect(useStudioStore.getState().future).toHaveLength(0);

    // Undo 後に新しい編集をすると Redo 履歴（future）がクリアされる
    useStudioStore.getState().undo();
    useStudioStore.getState().updateNodeProps(node.editorId, { y: 200 });
    expect(useStudioStore.getState().future).toHaveLength(0);
  });

  it("moveNode で親子移動（inside）と兄弟並び替え（before/after）ができ、循環移動は拒否される", () => {
    const store = useStudioStore.getState();
    store.setLoadedProject({
      projectDir: "/tmp/demo",
      config: {
        formatVersion: 1,
        name: "demo",
        width: 800,
        height: 600,
        clearColor: "#1a1a2e",
        entryScene: "scenes/main.scene.json",
      },
      scenePath: "scenes/main.scene.json",
      sceneData: {
        formatVersion: SCENE_FORMAT_VERSION,
        root: { type: "Scene", name: "MainScene", children: [] },
      },
      files: { scenes: ["scenes/main.scene.json"], scripts: [], assets: [] },
    });

    const rootId = useStudioStore.getState().rootNode!.editorId;
    const nodeA = useStudioStore.getState().addNode(rootId, "Node2D")!;
    const nodeB = useStudioStore.getState().addNode(rootId, "Sprite")!;
    const childOfA = useStudioStore.getState().addNode(nodeA.editorId, "Collider2D")!;

    // nodeB を nodeA の子として移動（inside）
    useStudioStore.getState().moveNode(nodeB.editorId, nodeA.editorId, "inside");
    expect(useStudioStore.getState().rootNode?.children).toHaveLength(1);
    expect(useStudioStore.getState().rootNode?.children[0]?.children).toHaveLength(2);
    expect(useStudioStore.getState().rootNode?.children[0]?.children[1]?.editorId).toBe(
      nodeB.editorId,
    );

    // nodeB を childOfA の前に移動（before）
    useStudioStore.getState().moveNode(nodeB.editorId, childOfA.editorId, "before");
    expect(useStudioStore.getState().rootNode?.children[0]?.children[0]?.editorId).toBe(
      nodeB.editorId,
    );

    // 自分自身の子孫（nodeA -> childOfA）への循環移動は無視される
    useStudioStore.getState().moveNode(nodeA.editorId, childOfA.editorId, "inside");
    expect(useStudioStore.getState().rootNode?.children[0]?.editorId).toBe(nodeA.editorId);

    // Undo で直前の状態に戻せる
    useStudioStore.getState().undo();
    expect(useStudioStore.getState().rootNode?.children[0]?.children[1]?.editorId).toBe(
      nodeB.editorId,
    );
  });

  it("setLoadedScene でシーンを切り替え、履歴と dirty 状態がリセットされる", () => {
    const store = useStudioStore.getState();
    store.setLoadedProject({
      projectDir: "/tmp/demo",
      config: {
        formatVersion: 1,
        name: "demo",
        width: 800,
        height: 600,
        clearColor: "#1a1a2e",
        entryScene: "scenes/main.scene.json",
      },
      scenePath: "scenes/main.scene.json",
      sceneData: {
        formatVersion: SCENE_FORMAT_VERSION,
        root: { type: "Scene", name: "MainScene", children: [] },
      },
      files: { scenes: ["scenes/main.scene.json", "scenes/stage2.scene.json"], scripts: [], assets: [] },
    });

    const rootId = useStudioStore.getState().rootNode!.editorId;
    useStudioStore.getState().addNode(rootId, "Node2D");
    expect(useStudioStore.getState().isDirty).toBe(true);
    expect(useStudioStore.getState().past).toHaveLength(1);

    useStudioStore.getState().setLoadedScene("scenes/stage2.scene.json", {
      formatVersion: SCENE_FORMAT_VERSION,
      root: { type: "Scene", name: "stage2", children: [] },
    });

    expect(useStudioStore.getState().scenePath).toBe("scenes/stage2.scene.json");
    expect(useStudioStore.getState().rootNode?.name).toBe("stage2");
    expect(useStudioStore.getState().isDirty).toBe(false);
    expect(useStudioStore.getState().past).toHaveLength(0);
  });

  it("instantiateNodeData でプレハブの NodeData を新しい editorId 付きで配置できる", () => {
    const store = useStudioStore.getState();
    store.setLoadedProject({
      projectDir: "/tmp/demo",
      config: {
        formatVersion: 1,
        name: "demo",
        width: 800,
        height: 600,
        clearColor: "#1a1a2e",
        entryScene: "scenes/main.scene.json",
      },
      scenePath: "scenes/main.scene.json",
      sceneData: {
        formatVersion: SCENE_FORMAT_VERSION,
        root: { type: "Scene", name: "MainScene", children: [] },
      },
      files: { scenes: ["scenes/main.scene.json"], scripts: [], assets: [], prefabs: [] },
    });

    const rootId = useStudioStore.getState().rootNode!.editorId;
    const placed = useStudioStore.getState().instantiateNodeData(rootId, {
      type: "Shape2D",
      name: "Coin",
      props: { x: 50, y: 80 },
      children: [{ type: "Collider2D", name: "Hitbox" }],
    });
    expect(placed).not.toBeNull();
    expect(useStudioStore.getState().rootNode?.children).toHaveLength(1);
    expect(useStudioStore.getState().rootNode?.children[0]?.children).toHaveLength(1);
    expect(useStudioStore.getState().selectedNodeId).toBe(placed!.editorId);
  });
});

