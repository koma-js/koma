import { degToRad } from "koma-js";
import type { EditorNode } from "../types/editor.js";

/** ビューポートのカメラ（パン・ズーム）状態 */
export interface ViewportCamera {
  panX: number;
  panY: number;
  zoom: number;
}

/** フラット化された描画・ヒットテスト対象ノード */
export interface ResolvedViewportNode {
  node: EditorNode;
  worldX: number;
  worldY: number;
  worldAngle: number;
  worldScaleX: number;
  worldScaleY: number;
  parentWorldAngle: number;
  parentWorldScaleX: number;
  parentWorldScaleY: number;
  zIndex: number;
  order: number;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  is2D: boolean;
}

function num(props: Record<string, unknown>, key: string, fallback: number): number {
  const val = props[key];
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function bool(props: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const val = props[key];
  return typeof val === "boolean" ? val : fallback;
}

/** スクリーン座標（Canvas 左上基準）をワールド座標へ変換する */
export function screenToWorld(
  sx: number,
  sy: number,
  canvasWidth: number,
  canvasHeight: number,
  camera: ViewportCamera,
): { x: number; y: number } {
  return {
    x: (sx - canvasWidth / 2) / camera.zoom + camera.panX,
    y: (sy - canvasHeight / 2) / camera.zoom + camera.panY,
  };
}

/** ワールド座標上の移動差分を、親ノードの回転・スケールを考慮したローカル差分に変換する */
export function worldDeltaToLocal(
  dxWorld: number,
  dyWorld: number,
  parentWorldAngle: number,
  parentWorldScaleX: number,
  parentWorldScaleY: number,
): { dx: number; dy: number } {
  const rad = -degToRad(parentWorldAngle);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = dxWorld * cos - dyWorld * sin;
  const ry = dxWorld * sin + dyWorld * cos;
  const sx = parentWorldScaleX !== 0 ? parentWorldScaleX : 1;
  const sy = parentWorldScaleY !== 0 ? parentWorldScaleY : 1;
  return { dx: rx / sx, dy: ry / sy };
}

/** ノード種別ごとの編集用バウンディングサイズを算出する */
function getNodeBoxSize(
  node: EditorNode,
  imageSizes?: ReadonlyMap<string, { width: number; height: number }>,
): { width: number; height: number; anchorX: number; anchorY: number } {
  if (node.type === "Shape2D" || node.type === "Collider2D") {
    const shape = node.props["shape"] as Record<string, unknown> | undefined;
    if (shape?.["kind"] === "circle") {
      const r = typeof shape["radius"] === "number" ? shape["radius"] : 20;
      return { width: r * 2, height: r * 2, anchorX: 0.5, anchorY: 0.5 };
    }
    const w = typeof shape?.["width"] === "number" ? shape["width"] : 40;
    const h = typeof shape?.["height"] === "number" ? shape["height"] : 40;
    const ax = typeof shape?.["anchorX"] === "number" ? shape["anchorX"] : 0.5;
    const ay = typeof shape?.["anchorY"] === "number" ? shape["anchorY"] : 0.5;
    return { width: w, height: h, anchorX: ax, anchorY: ay };
  }

  if (node.type === "Sprite") {
    const source = typeof node.props["source"] === "string" ? node.props["source"] : "";
    const imgSize = source ? imageSizes?.get(source) : undefined;
    const w = num(node.props, "width", imgSize?.width ?? 40);
    const h = num(node.props, "height", imgSize?.height ?? 40);
    const ax = num(node.props, "anchorX", 0.5);
    const ay = num(node.props, "anchorY", 0.5);
    return { width: w, height: h, anchorX: ax, anchorY: ay };
  }

  if (node.type === "AnimatedSprite") {
    const fw = Math.max(1, num(node.props, "frameWidth", 32));
    const fh = Math.max(1, num(node.props, "frameHeight", 32));
    const w = num(node.props, "width", fw);
    const h = num(node.props, "height", fh);
    const ax = num(node.props, "anchorX", 0.5);
    const ay = num(node.props, "anchorY", 0.5);
    return { width: w, height: h, anchorX: ax, anchorY: ay };
  }

  if (node.type === "Text2D") {
    const text = typeof node.props["text"] === "string" ? node.props["text"] : "Text";
    return {
      width: Math.max(40, text.length * 10),
      height: 24,
      anchorX: 0,
      anchorY: 0,
    };
  }

  if (node.type === "TileMap") {
    const tileW = Math.max(1, num(node.props, "tileWidth", 32));
    const tileH = Math.max(1, num(node.props, "tileHeight", 32));
    const data = Array.isArray(node.props["data"]) ? (node.props["data"] as unknown[][]) : [];
    const rows = Math.max(1, data.length);
    const cols = Math.max(1, data.reduce((m, r) => (Array.isArray(r) ? Math.max(m, r.length) : m), 0));
    return {
      width: cols * tileW,
      height: rows * tileH,
      anchorX: 0,
      anchorY: 0,
    };
  }

  if (node.type === "ParticleSystem") {
    return { width: 36, height: 36, anchorX: 0.5, anchorY: 0.5 };
  }

  return { width: 28, height: 28, anchorX: 0.5, anchorY: 0.5 };
}

/**
 * `EditorNode` ツリーから表示可能な 2D ノードを収集し、`zIndex` 昇順でソートして返す
 */
export function collectViewportNodes(
  root: EditorNode,
  imageSizes?: ReadonlyMap<string, { width: number; height: number }>,
): ResolvedViewportNode[] {
  const entries: ResolvedViewportNode[] = [];
  let orderCounter = 0;

  const visit = (
    node: EditorNode,
    px: number,
    py: number,
    pAngle: number,
    pScaleX: number,
    pScaleY: number,
  ): void => {
    const is2D =
      node.type !== "Node" &&
      node.type !== "Scene" &&
      node.type !== "UILayer" &&
      node.type !== "Timer";
    if (is2D && !bool(node.props, "visible", true)) return;
    if (node.type === "UILayer" && !bool(node.props, "visible", true)) return;

    let wx = px;
    let wy = py;
    let wAngle = pAngle;
    let wScaleX = pScaleX;
    let wScaleY = pScaleY;

    if (is2D) {
      const lx = num(node.props, "x", 0);
      const ly = num(node.props, "y", 0);
      const lAngle = num(node.props, "angle", 0);
      const lScaleX = num(node.props, "scaleX", 1);
      const lScaleY = num(node.props, "scaleY", 1);

      const scaledX = lx * pScaleX;
      const scaledY = ly * pScaleY;
      const rad = degToRad(pAngle);
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      wx = px + (scaledX * cos - scaledY * sin);
      wy = py + (scaledX * sin + scaledY * cos);
      wAngle = pAngle + lAngle;
      wScaleX = pScaleX * lScaleX;
      wScaleY = pScaleY * lScaleY;

      const box = getNodeBoxSize(node, imageSizes);
      entries.push({
        node,
        worldX: wx,
        worldY: wy,
        worldAngle: wAngle,
        worldScaleX: wScaleX,
        worldScaleY: wScaleY,
        parentWorldAngle: pAngle,
        parentWorldScaleX: pScaleX,
        parentWorldScaleY: pScaleY,
        zIndex: num(node.props, "zIndex", 0),
        order: orderCounter++,
        width: box.width,
        height: box.height,
        anchorX: box.anchorX,
        anchorY: box.anchorY,
        is2D: true,
      });
    }

    for (const child of node.children) {
      visit(child, wx, wy, wAngle, wScaleX, wScaleY);
    }
  };

  visit(root, 0, 0, 0, 1, 1);

  entries.sort((a, b) => (a.zIndex !== b.zIndex ? a.zIndex - b.zIndex : a.order - b.order));
  return entries;
}

/**
 * ワールド座標 `(wx, wy)` に重なる最前面のノードをヒットテストで返す
 */
export function hitTestViewportNodes(
  nodes: readonly ResolvedViewportNode[],
  wx: number,
  wy: number,
): ResolvedViewportNode | null {
  // 手前に描画されるノード（配列末尾）から逆順に判定する
  for (let i = nodes.length - 1; i >= 0; i--) {
    const item = nodes[i]!;
    const dx = wx - item.worldX;
    const dy = wy - item.worldY;
    const rad = -degToRad(item.worldAngle);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const sx = item.worldScaleX !== 0 ? item.worldScaleX : 1;
    const sy = item.worldScaleY !== 0 ? item.worldScaleY : 1;
    const localX = (dx * cos - dy * sin) / sx;
    const localY = (dx * sin + dy * cos) / sy;

    const left = -item.width * item.anchorX;
    const right = left + item.width;
    const top = -item.height * item.anchorY;
    const bottom = top + item.height;

    if (localX >= left && localX <= right && localY >= top && localY <= bottom) {
      return item;
    }
  }
  return null;
}

export type ScaleCorner = "tl" | "tr" | "br" | "bl";

export interface GizmoHandles {
  corners: Record<ScaleCorner, { x: number; y: number }>;
  topCenter: { x: number; y: number };
  rotate: { x: number; y: number };
}

export type GizmoHitResult =
  | { kind: "rotate"; x: number; y: number }
  | { kind: "scale"; corner: ScaleCorner; x: number; y: number };

/** ノードのローカル座標をワールド座標へ変換する */
export function localToWorldPoint(
  item: ResolvedViewportNode,
  lx: number,
  ly: number,
): { x: number; y: number } {
  const sx = lx * item.worldScaleX;
  const sy = ly * item.worldScaleY;
  const rad = degToRad(item.worldAngle);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: item.worldX + (sx * cos - sy * sin),
    y: item.worldY + (sx * sin + sy * cos),
  };
}

/** 選択中ノードの拡大（4隅）および回転（上部）ギズモのワールド座標を返す */
export function getGizmoHandles(item: ResolvedViewportNode, zoom: number): GizmoHandles {
  const left = -item.width * item.anchorX;
  const top = -item.height * item.anchorY;
  const right = left + item.width;
  const bottom = top + item.height;

  const corners: Record<ScaleCorner, { x: number; y: number }> = {
    tl: localToWorldPoint(item, left, top),
    tr: localToWorldPoint(item, right, top),
    br: localToWorldPoint(item, right, bottom),
    bl: localToWorldPoint(item, left, bottom),
  };

  const topCenter = localToWorldPoint(item, left + item.width / 2, top);
  const rad = degToRad(item.worldAngle);
  const dirSign = item.worldScaleY < 0 ? -1 : 1;
  const offset = (24 / Math.max(0.1, zoom)) * dirSign;
  // ローカル -Y 方向（上向き）の単位ベクトルを worldAngle だけ回転
  const upX = Math.sin(rad) * offset;
  const upY = -Math.cos(rad) * offset;

  return {
    corners,
    topCenter,
    rotate: {
      x: topCenter.x + upX,
      y: topCenter.y + upY,
    },
  };
}

/** ワールド座標 `(wx, wy)` がギズモハンドルに当たっているか判定する */
export function hitTestGizmoHandle(
  item: ResolvedViewportNode,
  wx: number,
  wy: number,
  zoom: number,
): GizmoHitResult | null {
  const handles = getGizmoHandles(item, zoom);
  const rRotate = 10 / Math.max(0.1, zoom);
  const rScale = 9 / Math.max(0.1, zoom);

  const dxR = wx - handles.rotate.x;
  const dyR = wy - handles.rotate.y;
  if (dxR * dxR + dyR * dyR <= rRotate * rRotate) {
    return { kind: "rotate", x: handles.rotate.x, y: handles.rotate.y };
  }

  for (const corner of ["tl", "tr", "br", "bl"] as const) {
    const pt = handles.corners[corner];
    const dx = wx - pt.x;
    const dy = wy - pt.y;
    if (dx * dx + dy * dy <= rScale * rScale) {
      return { kind: "scale", corner, x: pt.x, y: pt.y };
    }
  }

  return null;
}

