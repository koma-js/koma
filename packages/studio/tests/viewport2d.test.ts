import { describe, expect, it } from "vitest";
import { createDefaultEditorNode } from "../src/renderer/src/types/editor.js";
import {
  collectViewportNodes,
  getGizmoHandles,
  hitTestGizmoHandle,
  hitTestViewportNodes,
  screenToWorld,
  worldDeltaToLocal,
} from "../src/renderer/src/utils/viewport2d.js";

describe("studio/viewport2d", () => {
  it("screenToWorld と worldDeltaToLocal がズーム・親回転を反映して計算する", () => {
    const world = screenToWorld(500, 300, 800, 600, { panX: 400, panY: 300, zoom: 2 });
    expect(world.x).toBeCloseTo(450);
    expect(world.y).toBeCloseTo(300);

    // 親が 90度回転・2倍スケールのとき、ワールド +Y 方向の移動 20px はローカル +X 方向に 10px となる
    const local = worldDeltaToLocal(0, 20, 90, 2, 2);
    expect(local.dx).toBeCloseTo(10);
    expect(local.dy).toBeCloseTo(0);
  });

  it("collectViewportNodes は visible=false をスキップし、zIndex 昇順で収集する", () => {
    const scene = {
      editorId: "root",
      type: "Scene",
      name: "Main",
      tags: [],
      props: {},
      children: [] as ReturnType<typeof createDefaultEditorNode>[],
    };

    const front = createDefaultEditorNode("Shape2D");
    front.props["x"] = 100;
    front.props["y"] = 100;
    front.props["zIndex"] = 5;

    const back = createDefaultEditorNode("Shape2D");
    back.props["x"] = 100;
    back.props["y"] = 100;
    back.props["zIndex"] = -2;

    const hidden = createDefaultEditorNode("Shape2D");
    hidden.props["visible"] = false;

    scene.children.push(front, back, hidden);

    const items = collectViewportNodes(scene);
    expect(items).toHaveLength(2);
    expect(items[0]?.node.editorId).toBe(back.editorId);
    expect(items[1]?.node.editorId).toBe(front.editorId);

    // 同じ位置に重なっている場合、手前の front がヒットする
    const hit = hitTestViewportNodes(items, 105, 105);
    expect(hit?.node.editorId).toBe(front.editorId);

    // 範囲外は null
    expect(hitTestViewportNodes(items, 500, 500)).toBeNull();
  });

  it("getGizmoHandles と hitTestGizmoHandle で拡大・回転ハンドルを判定できる", () => {
    const scene = {
      editorId: "root",
      type: "Scene",
      name: "Main",
      tags: [],
      props: {},
      children: [] as ReturnType<typeof createDefaultEditorNode>[],
    };

    const box = createDefaultEditorNode("Shape2D");
    box.props["x"] = 200;
    box.props["y"] = 100;
    scene.children.push(box);

    const items = collectViewportNodes(scene);
    const selected = items[0]!;
    const handles = getGizmoHandles(selected, 1);

    // 40x40 中心基準なので右下角は (220, 120)
    expect(handles.corners.br.x).toBeCloseTo(220);
    expect(handles.corners.br.y).toBeCloseTo(120);

    // 回転ハンドルは上辺中央 (200, 80) からさらに 24px 上の (200, 56)
    expect(handles.rotate.x).toBeCloseTo(200);
    expect(handles.rotate.y).toBeCloseTo(56);

    expect(hitTestGizmoHandle(selected, 200, 56, 1)?.kind).toBe("rotate");
    const scaleHit = hitTestGizmoHandle(selected, 220, 120, 1);
    expect(scaleHit?.kind).toBe("scale");
    if (scaleHit?.kind === "scale") {
      expect(scaleHit.corner).toBe("br");
    }
    expect(hitTestGizmoHandle(selected, 200, 100, 1)).toBeNull();
  });
});

