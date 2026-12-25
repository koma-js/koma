import { clamp, degToRad } from "koma";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";
import {
  collectViewportNodes,
  hitTestViewportNodes,
  type ResolvedViewportNode,
  screenToWorld,
  type ViewportCamera,
  worldDeltaToLocal,
} from "../utils/viewport2d.js";

const GRID_STEP = 40;

/**
 * 中央ペイン：2D 編集ビューポート（グリッド、パン／ズーム、クリック選択、ドラッグ移動）
 */
export function EditViewport(): ReactNode {
  const projectDir = useStudioStore((s) => s.projectDir);
  const config = useStudioStore((s) => s.config);
  const rootNode = useStudioStore((s) => s.rootNode);
  const selectedNodeId = useStudioStore((s) => s.selectedNodeId);
  const showDebug = useStudioStore((s) => s.showDebug);
  const selectNode = useStudioStore((s) => s.selectNode);
  const updateNodeProps = useStudioStore((s) => s.updateNodeProps);
  const beginHistoryBatch = useStudioStore((s) => s.beginHistoryBatch);
  const commitHistoryBatch = useStudioStore((s) => s.commitHistoryBatch);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const gameWidth = config?.width ?? 800;
  const gameHeight = config?.height ?? 600;

  const [camera, setCamera] = useState<ViewportCamera>(() => ({
    panX: gameWidth / 2,
    panY: gameHeight / 2,
    zoom: 1,
  }));
  const [snapToGrid, setSnapToGrid] = useState(false);

  // スプライト画像の Data URL キャッシュ
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const loadingPathsRef = useRef<Set<string>>(new Set());
  const [assetVersion, setAssetVersion] = useState(0);

  // ドラッグ操作状態
  const dragStateRef = useRef<
    | { kind: "pan"; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
    | {
        kind: "move";
        nodeId: string;
        startWorldX: number;
        startWorldY: number;
        startNodeX: number;
        startNodeY: number;
        parentWorldAngle: number;
        parentWorldScaleX: number;
        parentWorldScaleY: number;
      }
    | null
  >(null);

  const resetCamera = useCallback(() => {
    setCamera({
      panX: gameWidth / 2,
      panY: gameHeight / 2,
      zoom: 1,
    });
  }, [gameWidth, gameHeight]);

  // プロジェクト切り替え時にカメラ中心をゲーム画面中央へ合わせる
  useEffect(() => {
    resetCamera();
  }, [projectDir, resetCamera]);

  // スプライト画像パスの事前ロード
  useEffect(() => {
    if (!projectDir || !rootNode || !window.studioApi) return;
    const nodes = collectViewportNodes(rootNode);
    for (const item of nodes) {
      if (item.node.type !== "Sprite") continue;
      const source = item.node.props["source"];
      if (typeof source !== "string" || !source) continue;
      if (imageCacheRef.current.has(source) || loadingPathsRef.current.has(source)) continue;

      loadingPathsRef.current.add(source);
      void window.studioApi.resolveAssetDataUrl(projectDir, source).then((dataUrl) => {
        loadingPathsRef.current.delete(source);
        if (!dataUrl) return;
        const img = new Image();
        img.onload = () => {
          imageCacheRef.current.set(source, img);
          setAssetVersion((v) => v + 1);
        };
        img.src = dataUrl;
      });
    }
  }, [projectDir, rootNode]);

  // Canvas リサイズ監視と再描画
  const drawViewport = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !rootNode) return;

    const rect = container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#11111b";
    ctx.fillRect(0, 0, width, height);

    // カメラ変換適用
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.panX, -camera.panY);

    // ゲーム画面領域の背景
    ctx.fillStyle = config?.clearColor ?? "#1a1a2e";
    ctx.fillRect(0, 0, gameWidth, gameHeight);

    // ワールドグリッド描画
    const topLeft = screenToWorld(0, 0, width, height, camera);
    const bottomRight = screenToWorld(width, height, width, height, camera);
    const startX = Math.floor(topLeft.x / GRID_STEP) * GRID_STEP;
    const startY = Math.floor(topLeft.y / GRID_STEP) * GRID_STEP;

    ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1 / camera.zoom;
    ctx.beginPath();
    for (let x = startX; x <= bottomRight.x; x += GRID_STEP) {
      ctx.moveTo(x, topLeft.y);
      ctx.lineTo(x, bottomRight.y);
    }
    for (let y = startY; y <= bottomRight.y; y += GRID_STEP) {
      ctx.moveTo(topLeft.x, y);
      ctx.lineTo(bottomRight.x, y);
    }
    ctx.stroke();

    // ゲーム画面枠線
    ctx.strokeStyle = "rgba(137, 180, 250, 0.55)";
    ctx.lineWidth = 1.5 / camera.zoom;
    ctx.strokeRect(0, 0, gameWidth, gameHeight);

    // 各ノードの描画
    const imageSizes = new Map<string, { width: number; height: number }>();
    for (const [k, img] of imageCacheRef.current.entries()) {
      imageSizes.set(k, { width: img.width, height: img.height });
    }
    const items = collectViewportNodes(rootNode, imageSizes);

    for (const item of items) {
      drawEditorNode(ctx, item, imageCacheRef.current, showDebug, camera.zoom);
    }

    // 選択中ノードの選択枠
    const selected = items.find((it) => it.node.editorId === selectedNodeId);
    if (selected) {
      ctx.save();
      ctx.translate(selected.worldX, selected.worldY);
      ctx.rotate(degToRad(selected.worldAngle));
      ctx.scale(selected.worldScaleX, selected.worldScaleY);

      const left = -selected.width * selected.anchorX;
      const top = -selected.height * selected.anchorY;
      ctx.strokeStyle = "#4cc9f0";
      ctx.lineWidth = 2 / camera.zoom;
      ctx.strokeRect(left, top, selected.width, selected.height);

      ctx.fillStyle = "#4cc9f0";
      const handle = 6 / camera.zoom;
      ctx.fillRect(-handle / 2, -handle / 2, handle, handle);
      ctx.restore();
    }

    ctx.restore();
  }, [rootNode, config, gameWidth, gameHeight, camera, selectedNodeId, showDebug, assetVersion]);

  useEffect(() => {
    drawViewport();
  }, [drawViewport]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      drawViewport();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [drawViewport]);

  const getLocalCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      sx: clientX - rect.left,
      sy: clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>): void => {
    if (!rootNode) return;
    const { sx, sy, width, height } = getLocalCanvasCoords(e.clientX, e.clientY);

    // 中ボタン・右ボタン・Alt+左ドラッグでパン
    if (e.button === 1 || e.button === 2 || (e.button === 0 && e.altKey)) {
      e.preventDefault();
      dragStateRef.current = {
        kind: "pan",
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: camera.panX,
        startPanY: camera.panY,
      };
      return;
    }

    if (e.button !== 0) return;

    const worldPos = screenToWorld(sx, sy, width, height, camera);
    const imageSizes = new Map<string, { width: number; height: number }>();
    for (const [k, img] of imageCacheRef.current.entries()) {
      imageSizes.set(k, { width: img.width, height: img.height });
    }
    const items = collectViewportNodes(rootNode, imageSizes);
    const hit = hitTestViewportNodes(items, worldPos.x, worldPos.y);

    if (!hit) {
      selectNode(rootNode.editorId);
      return;
    }

    selectNode(hit.node.editorId);
    beginHistoryBatch();
    const startNodeX = typeof hit.node.props["x"] === "number" ? hit.node.props["x"] : 0;
    const startNodeY = typeof hit.node.props["y"] === "number" ? hit.node.props["y"] : 0;

    dragStateRef.current = {
      kind: "move",
      nodeId: hit.node.editorId,
      startWorldX: worldPos.x,
      startWorldY: worldPos.y,
      startNodeX,
      startNodeY,
      parentWorldAngle: hit.parentWorldAngle,
      parentWorldScaleX: hit.parentWorldScaleX,
      parentWorldScaleY: hit.parentWorldScaleY,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>): void => {
    const drag = dragStateRef.current;
    if (!drag) return;

    if (drag.kind === "pan") {
      const dxScreen = e.clientX - drag.startClientX;
      const dyScreen = e.clientY - drag.startClientY;
      setCamera((prev) => ({
        ...prev,
        panX: drag.startPanX - dxScreen / prev.zoom,
        panY: drag.startPanY - dyScreen / prev.zoom,
      }));
      return;
    }

    const { sx, sy, width, height } = getLocalCanvasCoords(e.clientX, e.clientY);
    const worldPos = screenToWorld(sx, sy, width, height, camera);
    const dxWorld = worldPos.x - drag.startWorldX;
    const dyWorld = worldPos.y - drag.startWorldY;
    const localDelta = worldDeltaToLocal(
      dxWorld,
      dyWorld,
      drag.parentWorldAngle,
      drag.parentWorldScaleX,
      drag.parentWorldScaleY,
    );

    let nextX = Math.round(drag.startNodeX + localDelta.dx);
    let nextY = Math.round(drag.startNodeY + localDelta.dy);
    if (snapToGrid) {
      nextX = Math.round(nextX / 10) * 10;
      nextY = Math.round(nextY / 10) * 10;
    }

    updateNodeProps(drag.nodeId, { x: nextX, y: nextY }, { recordHistory: false });
  };

  const handleMouseUp = (): void => {
    if (dragStateRef.current?.kind === "move") {
      commitHistoryBatch();
    }
    dragStateRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>): void => {
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setCamera((prev) => ({
      ...prev,
      zoom: clamp(Number((prev.zoom * factor).toFixed(2)), 0.25, 4),
    }));
  };

  return (
    <main className="pane pane-center">
      <div className="pane-header">
        <span>
          ビューポート ({gameWidth}x{gameHeight}) — 編集モード
        </span>
        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          <button
            type="button"
            className={`btn ${snapToGrid ? "btn-primary" : ""}`}
            onClick={() => setSnapToGrid((v) => !v)}
          >
            スナップ: {snapToGrid ? "10px" : "OFF"}
          </button>
          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            {Math.round(camera.zoom * 100)}%
          </span>
          <button type="button" className="btn" onClick={resetCamera}>
            視点リセット
          </button>
        </div>
      </div>
      <div
        ref={containerRef}
        style={{ flex: 1, position: "relative", overflow: "hidden", minHeight: 0 }}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          style={{ display: "block", cursor: "crosshair" }}
        />
      </div>
    </main>
  );
}

function drawEditorNode(
  ctx: CanvasRenderingContext2D,
  item: ResolvedViewportNode,
  images: ReadonlyMap<string, HTMLImageElement>,
  showDebug: boolean,
  zoom: number,
): void {
  const { node } = item;
  ctx.save();
  ctx.translate(item.worldX, item.worldY);
  ctx.rotate(degToRad(item.worldAngle));
  ctx.scale(item.worldScaleX, item.worldScaleY);

  if (node.type === "Shape2D") {
    const shape = node.props["shape"] as Record<string, unknown> | undefined;
    const fill = typeof node.props["fillColor"] === "string" ? node.props["fillColor"] : "#ffffff";
    const alpha = typeof node.props["alpha"] === "number" ? node.props["alpha"] : 1;
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = fill;

    if (shape?.["kind"] === "circle") {
      const r = typeof shape["radius"] === "number" ? shape["radius"] : 20;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-item.width * item.anchorX, -item.height * item.anchorY, item.width, item.height);
    }
  } else if (node.type === "Sprite") {
    const source = typeof node.props["source"] === "string" ? node.props["source"] : "";
    const img = source ? images.get(source) : undefined;
    const alpha = typeof node.props["alpha"] === "number" ? node.props["alpha"] : 1;
    ctx.globalAlpha *= alpha;

    const dx = -item.width * item.anchorX;
    const dy = -item.height * item.anchorY;
    if (img) {
      ctx.drawImage(img, dx, dy, item.width, item.height);
    } else {
      ctx.strokeStyle = "#f9e2af";
      ctx.setLineDash([4 / zoom, 4 / zoom]);
      ctx.strokeRect(dx, dy, item.width, item.height);
    }
  } else if (node.type === "Text2D") {
    const text = typeof node.props["text"] === "string" ? node.props["text"] : "";
    const font = typeof node.props["font"] === "string" ? node.props["font"] : "18px sans-serif";
    const color = typeof node.props["color"] === "string" ? node.props["color"] : "#ffffff";
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textBaseline = "top";
    ctx.fillText(text, 0, 0);
  } else if (node.type === "Camera2D") {
    ctx.strokeStyle = "#cba6f7";
    ctx.lineWidth = 1.5 / zoom;
    ctx.setLineDash([5 / zoom, 3 / zoom]);
    ctx.strokeRect(-14, -10, 28, 20);
  }

  // デバッグ表示（Collider2D 枠と Node2D 原点十字）
  if (showDebug) {
    ctx.setLineDash([]);
    if (node.type === "Collider2D") {
      const shape = node.props["shape"] as Record<string, unknown> | undefined;
      ctx.strokeStyle = "#2ec4b6";
      ctx.lineWidth = 1.5 / zoom;
      if (shape?.["kind"] === "circle") {
        const r = typeof shape["radius"] === "number" ? shape["radius"] : 20;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeRect(-item.width / 2, -item.height / 2, item.width, item.height);
      }
    } else {
      ctx.strokeStyle = "#f9c74f";
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4);
      ctx.stroke();
    }
  }

  ctx.restore();
}

