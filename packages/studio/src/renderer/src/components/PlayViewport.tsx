import { type ReactNode, useEffect, useRef, useState } from "react";
import { type StudioLogLevel, useStudioStore } from "../stores/useStudioStore.js";
import { toSceneData } from "../types/editor.js";

/**
 * 中央ペイン：サンドボックス `<iframe>` 上で動作するプレビュー再生ビューポート
 */
export function PlayViewport(): ReactNode {
  const projectDir = useStudioStore((s) => s.projectDir);
  const config = useStudioStore((s) => s.config);
  const rootNode = useStudioStore((s) => s.rootNode);
  const isPaused = useStudioStore((s) => s.isPaused);
  const showDebug = useStudioStore((s) => s.showDebug);
  const addLog = useStudioStore((s) => s.addLog);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 再生開始時に現在の編集シーンとスクリプトをバンドルする
  useEffect(() => {
    if (!projectDir || !rootNode || !window.studioApi) return;
    let cancelled = false;
    setError(null);
    setPreviewHtml(null);

    const sceneData = toSceneData(rootNode);
    void window.studioApi
      .bundlePreview(projectDir, sceneData, showDebug)
      .then((html) => {
        if (cancelled) return;
        setPreviewHtml(html);
        addLog("info", "プレビュー再生を開始しました。");
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        addLog("error", `プレビュービルドエラー: ${msg}`);
      });

    return () => {
      cancelled = true;
    };
  }, [projectDir]);

  // iframe 内の console / game.onError メッセージをコンソールパネルへ転送する
  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      const data = event.data as
        | { source?: string; level?: StudioLogLevel; message?: string }
        | undefined;
      if (!data || data.source !== "koma-preview" || !data.message) return;
      addLog(data.level ?? "info", data.message);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [addLog]);

  // デバッグ表示のリアルタイム反映
  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: "set-debug", value: showDebug }, "*");
  }, [showDebug]);

  // 一時停止・再開のリアルタイム反映
  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: "set-paused", value: isPaused }, "*");
  }, [isPaused]);

  const handleStepFrame = (): void => {
    iframeRef.current?.contentWindow?.postMessage({ type: "step-frame" }, "*");
  };

  return (
    <main className="pane pane-center">
      <div className="pane-header">
        <span>
          ビューポート ({config?.width ?? 800}x{config?.height ?? 600}) —{" "}
          {isPaused ? "一時停止中" : "再生中"}
        </span>
        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          <button
            type="button"
            className="btn"
            onClick={handleStepFrame}
            disabled={!isPaused || !previewHtml}
            title={isPaused ? "1 フレームだけ進める (1/60s)" : "一時停止中に利用できます"}
          >
            ⏭ 1フレーム送り
          </button>
        </div>
      </div>
      <div
        style={{
          flex: 1,
          position: "relative",
          overflow: "hidden",
          display: "grid",
          placeItems: "center",
          background: "#0b0b12",
        }}
      >
        {error ? (
          <div style={{ color: "var(--danger)", padding: "16px", maxWidth: "560px" }}>
            <strong>プレビュービルドに失敗しました</strong>
            <pre style={{ whiteSpace: "pre-wrap", marginTop: "8px" }}>{error}</pre>
          </div>
        ) : !previewHtml ? (
          <div style={{ color: "var(--text-muted)" }}>スクリプトをバンドル中...</div>
        ) : (
          <iframe
            ref={iframeRef}
            title="koma-preview"
            sandbox="allow-scripts"
            srcDoc={previewHtml}
            style={{ width: "100%", height: "100%", border: "none", display: "block" }}
          />
        )}
      </div>
    </main>
  );
}

