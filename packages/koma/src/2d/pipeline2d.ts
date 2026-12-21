import type { Node } from "../core/Node.js";
import type { Renderer } from "../core/Platform.js";
import type { Scene } from "../core/Scene.js";

/**
 * 2D 描画パイプライン（Collect → Sort → Draw）および衝突判定の統合管理
 *
 * `2d/` と `core/` の一方向依存を保つため、2D 固有のノード種別判定はここに集約する。
 */

interface RenderEntry {
  node: Node;
  zIndex: number;
  order: number;
}

/** Camera2D 判定用の最小インターフェース（循環 import 回避） */
export interface Camera2DLike {
  readonly isCamera2D: true;
  readonly active: boolean;
  readonly zoom: number;
  readonly globalX: number;
  readonly globalY: number;
  readonly globalAngle: number;
}

/** UILayer 判定用の最小インターフェース（循環 import 回避） */
export interface UILayerLike {
  readonly isUILayer: true;
  readonly visible: boolean;
}

/** Collider2D 更新用の最小インターフェース */
export interface Collider2DLike {
  readonly isCollider2D: true;
  readonly enabled: boolean;
}

type ColliderStepHandler = (colliders: Collider2DLike[]) => void;

let colliderStepHandler: ColliderStepHandler | null = null;

/** @internal Collider2D モジュール側から衝突判定ハンドラを登録する */
export function registerColliderStepHandler(handler: ColliderStepHandler): void {
  colliderStepHandler = handler;
}

function isNode2DLike(node: Node): node is Node & { visible: boolean; zIndex: number } {
  return "visible" in node && "zIndex" in node && typeof (node as { zIndex: unknown }).zIndex === "number";
}

function isUILayerLike(node: Node): node is Node & UILayerLike {
  return "isUILayer" in node && (node as unknown as UILayerLike).isUILayer === true;
}

function isCamera2DLike(node: Node): node is Node & Camera2DLike {
  return "isCamera2D" in node && (node as unknown as Camera2DLike).isCamera2D === true;
}

function isCollider2DLike(node: Node): node is Node & Collider2DLike {
  return "isCollider2D" in node && (node as unknown as Collider2DLike).isCollider2D === true;
}

/**
 * シーンに 2D 描画・衝突判定パイプラインを設定する（未設定の場合のみ）
 */
export function ensureScene2DPipeline(scene: Scene): void {
  scene._setRenderPipeline(renderScene2D);
  scene._setPostFixedUpdateHook(stepSceneColliders);
}

/**
 * Collect → Sort → Draw の 3 段階で 2D シーンを描画する
 */
function renderScene2D(scene: Scene, renderer: Renderer): void {
  const worldNodes: RenderEntry[] = [];
  const uiNodes: RenderEntry[] = [];
  let activeCamera: Camera2DLike | null = null;
  let orderCounter = 0;

  // 1. Collect（visible === false のノードとその子孫はスキップ）
  const collect = (node: Node, inUI: boolean): void => {
    if (node.isDestroyed) return;

    if (isUILayerLike(node)) {
      if (!node.visible) return;
      uiNodes.push({ node, zIndex: 0, order: orderCounter++ });
      for (const child of node.children) {
        collect(child, true);
      }
      return;
    }

    if (isNode2DLike(node)) {
      if (!node.visible) return;
      if (isCamera2DLike(node) && node.active) {
        activeCamera = node;
      }
      const entry: RenderEntry = { node, zIndex: node.zIndex, order: orderCounter++ };
      if (inUI) {
        uiNodes.push(entry);
      } else {
        worldNodes.push(entry);
      }
    } else {
      const entry: RenderEntry = { node, zIndex: 0, order: orderCounter++ };
      if (inUI) {
        uiNodes.push(entry);
      } else {
        worldNodes.push(entry);
      }
    }

    for (const child of node.children) {
      collect(child, inUI);
    }
  };

  collect(scene, false);

  // 2. Sort（zIndex 昇順で安定ソート）
  const byZIndex = (a: RenderEntry, b: RenderEntry): number =>
    a.zIndex !== b.zIndex ? a.zIndex - b.zIndex : a.order - b.order;

  worldNodes.sort(byZIndex);
  uiNodes.sort(byZIndex);

  // 3. Draw（ワールド描画 → カメラリセット → UI 描画）
  if (activeCamera) {
    const cam = activeCamera as Camera2DLike;
    renderer.setCamera(cam.globalX, cam.globalY, cam.zoom, cam.globalAngle);
  } else {
    renderer.resetCamera();
  }

  for (const entry of worldNodes) {
    entry.node._invokeRender(renderer);
  }

  renderer.resetCamera();
  for (const entry of uiNodes) {
    entry.node._invokeRender(renderer);
  }
}

/**
 * 固定タイムステップ末尾にアクティブな Collider2D を収集して衝突判定を実行する
 */
function stepSceneColliders(scene: Scene, _dt: number): void {
  if (!colliderStepHandler) return;

  const colliders: Collider2DLike[] = [];
  const collect = (node: Node): void => {
    if (node.isDestroyed) return;
    if (isCollider2DLike(node) && node.enabled) {
      colliders.push(node);
    }
    for (const child of node.children) {
      collect(child);
    }
  };
  collect(scene);

  colliderStepHandler(colliders);
}

