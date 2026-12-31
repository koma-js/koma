import { clamp, degToRad, radToDeg } from "koma-js";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";
import {
  computeFrameSourceRect,
  computePreviewFrame,
  resolveAnimationClip,
} from "../utils/animatedSpritePreview.js";
import {
  collectTilePaletteIds,
  paintTileCell,
  type TileCell,
  worldToTileCell,
} from "../utils/tilePaint.js";
import {
  collectViewportNodes,
  getGizmoHandles,
  hitTestGizmoHandle,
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
  const addSpriteFromAsset = useStudioStore((s) => s.addSpriteFromAsset);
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
  const [tilePaintMode, setTilePaintMode] = useState(false);
  const [paintTileId, setPaintTileId] = useState(1);
  const [hoverTileCell, setHoverTileCell] = useState<TileCell | null>(null);
  const paintGridRef = useRef<number[][] | null>(null);
  const [animPreviewPlaying, setAnimPreviewPlaying] = useState(false);
  const [animPreviewFrame, setAnimPreviewFrame] = useState(0);

  const selectedEditorNode = rootNode
    ? collectViewportNodes(rootNode).find((it) => it.node.editorId === selectedNodeId)?.node ?? null
    : null;
  const isTileMapSelected = selectedEditorNode?.type === "TileMap";
  const isTilePaintActive = tilePaintMode && isTileMapSelected;
  const isAnimatedSpriteSelected = selectedEditorNode?.type === "AnimatedSprite";
  const activeAnimClip =
    isAnimatedSpriteSelected && selectedEditorNode
      ? resolveAnimationClip(selectedEditorNode.props)
      : null;

  useEffect(() => {
    if (!animPreviewPlaying || !isAnimatedSpriteSelected || !activeAnimClip) {
      return;
    }
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number): void => {
      const elapsed = (now - startTime) / 1000;
      const { frameIndex, finished } = computePreviewFrame(activeAnimClip, elapsed);
      setAnimPreviewFrame(frameIndex);
      if (finished) {
        setAnimPreviewPlaying(false);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animPreviewPlaying, isAnimatedSpriteSelected, activeAnimClip]);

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
    | {
        kind: "rotate";
        nodeId: string;
        worldX: number;
        worldY: number;
        startPointerAngle: number;
        startNodeAngle: number;
      }
    | {
        kind: "scale";
        nodeId: string;
        worldX: number;
        worldY: number;
        worldAngle: number;
        startLocalX: number;
        startLocalY: number;
        startScaleX: number;
        startScaleY: number;
      }
    | {
        kind: "tilePaint";
        nodeId: string;
        tileId: number;
        lastRow: number;
        lastCol: number;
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
      if (item.node.type !== "Sprite" && item.node.type !== "AnimatedSprite") continue;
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

    const animPreview =
      animPreviewPlaying && selectedEditorNode?.type === "AnimatedSprite"
        ? { nodeId: selectedEditorNode.editorId, frameIndex: animPreviewFrame }
        : null;

    for (const item of items) {
      drawEditorNode(ctx, item, imageCacheRef.current, showDebug, camera.zoom, animPreview);
    }

    // 選択中ノードの選択枠と拡大・回転ギズモ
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
      ctx.restore();

      // ワールド座標空間でギズモハンドルを描画（拡大・回転してもハンドルの見かけサイズを一定に保つ）
      const handles = getGizmoHandles(selected, camera.zoom);
      const handleSize = 8 / camera.zoom;

      ctx.save();
      ctx.strokeStyle = "#4cc9f0";
      ctx.lineWidth = 1.5 / camera.zoom;
      ctx.beginPath();
      ctx.moveTo(handles.topCenter.x, handles.topCenter.y);
      ctx.lineTo(handles.rotate.x, handles.rotate.y);
      ctx.stroke();

      // 回転ハンドル（上部円）
      ctx.fillStyle = "#f9e2af";
      ctx.beginPath();
      ctx.arc(handles.rotate.x, handles.rotate.y, 5 / camera.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 4隅の拡大ハンドル
      ctx.fillStyle = "#4cc9f0";
      for (const corner of ["tl", "tr", "br", "bl"] as const) {
        const pt = handles.corners[corner];
        ctx.fillRect(pt.x - handleSize / 2, pt.y - handleSize / 2, handleSize, handleSize);
      }
      ctx.restore();
    }

    // TileMap ペイントモード時のホバーセルハイライト
    if (isTilePaintActive && hoverTileCell && selected?.node.type === "TileMap") {
      const tileW =
        typeof selected.node.props["tileWidth"] === "number"
          ? Math.max(1, selected.node.props["tileWidth"])
          : 32;
      const tileH =
        typeof selected.node.props["tileHeight"] === "number"
          ? Math.max(1, selected.node.props["tileHeight"])
          : 32;
      ctx.save();
      ctx.translate(selected.worldX, selected.worldY);
      ctx.rotate(degToRad(selected.worldAngle));
      ctx.scale(selected.worldScaleX, selected.worldScaleY);
      ctx.fillStyle = "rgba(76, 201, 240, 0.25)";
      ctx.strokeStyle = "#f9e2af";
      ctx.lineWidth = 2 / camera.zoom;
      ctx.fillRect(hoverTileCell.col * tileW, hoverTileCell.row * tileH, tileW, tileH);
      ctx.strokeRect(hoverTileCell.col * tileW, hoverTileCell.row * tileH, tileW, tileH);
      ctx.restore();
    }

    ctx.restore();
  }, [
    rootNode,
    config,
    gameWidth,
    gameHeight,
    camera,
    selectedNodeId,
    showDebug,
    assetVersion,
    isTilePaintActive,
    hoverTileCell,
    animPreviewPlaying,
    animPreviewFrame,
  ]);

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

    // 中ボタン・Alt+左ドラッグ（または通常時の右ボタン）でパン
    if (
      e.button === 1 ||
      (e.button === 2 && !isTilePaintActive) ||
      (e.button === 0 && e.altKey)
    ) {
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

    const worldPos = screenToWorld(sx, sy, width, height, camera);
    const imageSizes = new Map<string, { width: number; height: number }>();
    for (const [k, img] of imageCacheRef.current.entries()) {
      imageSizes.set(k, { width: img.width, height: img.height });
    }
    const items = collectViewportNodes(rootNode, imageSizes);
    const selected = items.find((it) => it.node.editorId === selectedNodeId);

    // TileMap ペイントモード（左クリック: 配置、右クリック: 消しゴム）
    if (isTilePaintActive && selected?.node.type === "TileMap" && (e.button === 0 || e.button === 2)) {
      e.preventDefault();
      const tileW =
        typeof selected.node.props["tileWidth"] === "number"
          ? Math.max(1, selected.node.props["tileWidth"])
          : 32;
      const tileH =
        typeof selected.node.props["tileHeight"] === "number"
          ? Math.max(1, selected.node.props["tileHeight"])
          : 32;
      const cell = worldToTileCell(worldPos.x, worldPos.y, selected, tileW, tileH);
      if (!cell) return;

      const tileId = e.button === 2 ? 0 : paintTileId;
      const nextGrid = paintTileCell(selected.node.props["data"], cell.row, cell.col, tileId);
      paintGridRef.current = nextGrid;
      beginHistoryBatch();
      dragStateRef.current = {
        kind: "tilePaint",
        nodeId: selected.node.editorId,
        tileId,
        lastRow: cell.row,
        lastCol: cell.col,
      };
      updateNodeProps(selected.node.editorId, { data: nextGrid }, { recordHistory: false });
      return;
    }

    if (e.button !== 0) return;

    if (selected) {
      const gizmoHit = hitTestGizmoHandle(selected, worldPos.x, worldPos.y, camera.zoom);
      if (gizmoHit?.kind === "rotate") {
        beginHistoryBatch();
        const startPointerAngle = radToDeg(
          Math.atan2(worldPos.y - selected.worldY, worldPos.x - selected.worldX),
        );
        const startNodeAngle =
          typeof selected.node.props["angle"] === "number" ? selected.node.props["angle"] : 0;
        dragStateRef.current = {
          kind: "rotate",
          nodeId: selected.node.editorId,
          worldX: selected.worldX,
          worldY: selected.worldY,
          startPointerAngle,
          startNodeAngle,
        };
        return;
      }
      if (gizmoHit?.kind === "scale") {
        beginHistoryBatch();
        const rad = -degToRad(selected.worldAngle);
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const dx = worldPos.x - selected.worldX;
        const dy = worldPos.y - selected.worldY;
        const startLocalX = dx * cos - dy * sin;
        const startLocalY = dx * sin + dy * cos;
        const startScaleX =
          typeof selected.node.props["scaleX"] === "number" ? selected.node.props["scaleX"] : 1;
        const startScaleY =
          typeof selected.node.props["scaleY"] === "number" ? selected.node.props["scaleY"] : 1;
        dragStateRef.current = {
          kind: "scale",
          nodeId: selected.node.editorId,
          worldX: selected.worldX,
          worldY: selected.worldY,
          worldAngle: selected.worldAngle,
          startLocalX: Math.abs(startLocalX) > 1e-3 ? startLocalX : 1,
          startLocalY: Math.abs(startLocalY) > 1e-3 ? startLocalY : 1,
          startScaleX,
          startScaleY,
        };
        return;
      }
    }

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

    if (drag?.kind === "pan") {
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

    // TileMap ペイントモードのホバー＆連続ペイント
    if (isTilePaintActive && rootNode) {
      const items = collectViewportNodes(rootNode);
      const selected = items.find((it) => it.node.editorId === selectedNodeId);
      if (selected?.node.type === "TileMap") {
        const tileW =
          typeof selected.node.props["tileWidth"] === "number"
            ? Math.max(1, selected.node.props["tileWidth"])
            : 32;
        const tileH =
          typeof selected.node.props["tileHeight"] === "number"
            ? Math.max(1, selected.node.props["tileHeight"])
            : 32;
        const cell = worldToTileCell(worldPos.x, worldPos.y, selected, tileW, tileH);
        setHoverTileCell((prev) => {
          if (!prev && !cell) return prev;
          if (prev && cell && prev.row === cell.row && prev.col === cell.col) return prev;
          return cell;
        });

        if (drag?.kind === "tilePaint" && cell && (cell.row !== drag.lastRow || cell.col !== drag.lastCol)) {
          drag.lastRow = cell.row;
          drag.lastCol = cell.col;
          const baseGrid = paintGridRef.current ?? selected.node.props["data"];
          const nextGrid = paintTileCell(baseGrid, cell.row, cell.col, drag.tileId);
          paintGridRef.current = nextGrid;
          updateNodeProps(drag.nodeId, { data: nextGrid }, { recordHistory: false });
        }
      }
      if (!drag || drag.kind === "tilePaint") return;
    } else if (hoverTileCell) {
      setHoverTileCell(null);
    }

    if (!drag) return;

    if (drag.kind === "rotate") {
      const currentAngle = radToDeg(
        Math.atan2(worldPos.y - drag.worldY, worldPos.x - drag.worldX),
      );
      let nextAngle = Math.round(drag.startNodeAngle + (currentAngle - drag.startPointerAngle));
      if (e.shiftKey) {
        nextAngle = Math.round(nextAngle / 15) * 15;
      }
      updateNodeProps(drag.nodeId, { angle: nextAngle }, { recordHistory: false });
      return;
    }

    if (drag.kind === "scale") {
      const rad = -degToRad(drag.worldAngle);
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const dx = worldPos.x - drag.worldX;
      const dy = worldPos.y - drag.worldY;
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;

      const ratioX = localX / drag.startLocalX;
      const ratioY = localY / drag.startLocalY;
      let nextScaleX = Number(Math.max(0.05, Math.abs(drag.startScaleX * ratioX)).toFixed(2));
      let nextScaleY = Number(Math.max(0.05, Math.abs(drag.startScaleY * ratioY)).toFixed(2));
      if (e.shiftKey) {
        const uniform = Number(((nextScaleX + nextScaleY) / 2).toFixed(2));
        nextScaleX = uniform;
        nextScaleY = uniform;
      }
      updateNodeProps(
        drag.nodeId,
        { scaleX: nextScaleX, scaleY: nextScaleY },
        { recordHistory: false },
      );
      return;
    }

    if (drag.kind !== "move") return;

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
    if (dragStateRef.current && dragStateRef.current.kind !== "pan") {
      commitHistoryBatch();
    }
    dragStateRef.current = null;
    paintGridRef.current = null;
  };

  const handleDragOver = (e: React.DragEvent<HTMLCanvasElement>): void => {
    if (e.dataTransfer.types.includes("application/x-koma-asset")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLCanvasElement>): void => {
    const assetPath = e.dataTransfer.getData("application/x-koma-asset");
    if (!assetPath || !rootNode) return;
    e.preventDefault();

    const { sx, sy, width, height } = getLocalCanvasCoords(e.clientX, e.clientY);
    const worldPos = screenToWorld(sx, sy, width, height, camera);
    let nextX = Math.round(worldPos.x);
    let nextY = Math.round(worldPos.y);
    if (snapToGrid) {
      nextX = Math.round(nextX / 10) * 10;
      nextY = Math.round(nextY / 10) * 10;
    }
    addSpriteFromAsset(rootNode.editorId, assetPath, nextX, nextY);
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
          {isAnimatedSpriteSelected && (
            <button
              type="button"
              className={`btn ${animPreviewPlaying ? "btn-primary" : ""}`}
              onClick={() => {
                if (!animPreviewPlaying && activeAnimClip) {
                  setAnimPreviewFrame(activeAnimClip.frames[0] ?? 0);
                }
                setAnimPreviewPlaying((v) => !v);
              }}
              disabled={!activeAnimClip}
              title={activeAnimClip ? `アニメーション "${activeAnimClip.name}" を再生確認` : "有効なアニメーション定義がありません"}
            >
              {animPreviewPlaying
                ? `■ アニメ停止 (#${animPreviewFrame})`
                : "▶ アニメ再生"}
            </button>
          )}
          {isTileMapSelected && (
            <button
              type="button"
              className={`btn ${isTilePaintActive ? "btn-primary" : ""}`}
              onClick={() => setTilePaintMode((v) => !v)}
            >
              タイルペイント: {isTilePaintActive ? "ON" : "OFF"}
            </button>
          )}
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
      {isTilePaintActive && selectedEditorNode && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "4px 10px",
            borderBottom: "1px solid var(--border-color)",
            background: "var(--bg-panel)",
            fontSize: "12px",
            flexWrap: "wrap",
          }}
        >
          <span style={{ color: "var(--text-muted)" }}>パレット:</span>
          <button
            type="button"
            className={`btn ${paintTileId === 0 ? "btn-primary" : ""}`}
            style={{ padding: "2px 8px", fontSize: "12px" }}
            onClick={() => setPaintTileId(0)}
          >
            0: 消しゴム
          </button>
          {collectTilePaletteIds(
            selectedEditorNode.props["colorMap"],
            selectedEditorNode.props["data"],
          ).map((id) => {
            const colorMap = (selectedEditorNode.props["colorMap"] ?? {}) as Record<string, string>;
            const swatch = colorMap[String(id)] ?? "#4cc9f0";
            return (
              <button
                key={id}
                type="button"
                className={`btn ${paintTileId === id ? "btn-primary" : ""}`}
                style={{
                  padding: "2px 8px",
                  fontSize: "12px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
                onClick={() => setPaintTileId(id)}
              >
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "2px",
                    background: swatch,
                    display: "inline-block",
                    border: "1px solid rgba(255,255,255,0.4)",
                  }}
                />
                {id}
              </button>
            );
          })}
          <label style={{ display: "inline-flex", alignItems: "center", gap: "4px", marginLeft: "4px" }}>
            <span style={{ color: "var(--text-muted)" }}>ID:</span>
            <input
              type="number"
              min={0}
              className="input"
              style={{ width: "52px", padding: "2px 6px", fontSize: "12px" }}
              value={paintTileId}
              onChange={(e) => setPaintTileId(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
            />
          </label>
          <span style={{ color: "var(--text-muted)", marginLeft: "auto" }}>
            左クリック: 配置 / 右クリック: 消去 / 中ボタン・Alt: 移動
          </span>
        </div>
      )}
      <div
        ref={containerRef}
        style={{ flex: 1, position: "relative", overflow: "hidden", minHeight: 0 }}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            setHoverTileCell(null);
            handleMouseUp();
          }}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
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
  animPreview: { nodeId: string; frameIndex: number } | null,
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
  } else if (node.type === "AnimatedSprite") {
    const source = typeof node.props["source"] === "string" ? node.props["source"] : "";
    const img = source ? images.get(source) : undefined;
    const alpha = typeof node.props["alpha"] === "number" ? node.props["alpha"] : 1;
    const fw = typeof node.props["frameWidth"] === "number" ? Math.max(1, node.props["frameWidth"]) : 32;
    const fh = typeof node.props["frameHeight"] === "number" ? Math.max(1, node.props["frameHeight"]) : 32;
    ctx.globalAlpha *= alpha;

    const dx = -item.width * item.anchorX;
    const dy = -item.height * item.anchorY;
    if (img) {
      const rawCols = typeof node.props["columns"] === "number" ? node.props["columns"] : 0;
      const cols = rawCols > 0 ? rawCols : Math.max(1, Math.floor(img.width / fw));
      const clip = resolveAnimationClip(node.props);
      const frameIdx =
        animPreview && animPreview.nodeId === node.editorId
          ? animPreview.frameIndex
          : (clip?.frames[0] ?? 0);
      const { sx, sy, sw, sh } = computeFrameSourceRect(frameIdx, fw, fh, cols);
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, item.width, item.height);
    } else {
      ctx.strokeStyle = "#a6e3a1";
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
  } else if (node.type === "TileMap") {
    const tileW = typeof node.props["tileWidth"] === "number" ? Math.max(1, node.props["tileWidth"]) : 32;
    const tileH = typeof node.props["tileHeight"] === "number" ? Math.max(1, node.props["tileHeight"]) : 32;
    const colorMap = (node.props["colorMap"] ?? {}) as Record<string, string>;
    const data = Array.isArray(node.props["data"]) ? (node.props["data"] as unknown[][]) : [];
    for (let r = 0; r < data.length; r++) {
      const row = data[r];
      if (!Array.isArray(row)) continue;
      for (let c = 0; c < row.length; c++) {
        const id = Number(row[c] ?? 0);
        if (id > 0) {
          ctx.fillStyle = colorMap[String(id)] ?? "#4cc9f0";
          ctx.globalAlpha = 0.85;
          ctx.fillRect(c * tileW, r * tileH, tileW, tileH);
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 1 / zoom;
        ctx.strokeRect(c * tileW, r * tileH, tileW, tileH);
      }
    }
  } else if (node.type === "ParticleSystem") {
    const startColor = typeof node.props["startColor"] === "string" ? node.props["startColor"] : "#f9e2af";
    const emitAngle = typeof node.props["emitAngle"] === "number" ? node.props["emitAngle"] : -90;
    const spread = typeof node.props["spread"] === "number" ? node.props["spread"] : 45;
    const rad = degToRad(emitAngle);
    const halfSpread = degToRad(spread / 2);
    const guideLen = 28;

    ctx.fillStyle = startColor;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = startColor;
    ctx.lineWidth = 1.5 / zoom;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(rad) * guideLen, Math.sin(rad) * guideLen);
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(rad - halfSpread) * (guideLen * 0.8), Math.sin(rad - halfSpread) * (guideLen * 0.8));
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(rad + halfSpread) * (guideLen * 0.8), Math.sin(rad + halfSpread) * (guideLen * 0.8));
    ctx.stroke();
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

