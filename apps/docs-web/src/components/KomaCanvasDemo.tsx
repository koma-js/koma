import type { Game } from "koma-js";
import { type ReactNode, useEffect, useRef, useState } from "react";

export interface KomaCanvasDemoProps {
  /** デモの論理幅（px） */
  width?: number;
  /** デモの論理高さ（px） */
  height?: number;
  /** 初期デバッグ表示フラグ */
  initialDebug?: boolean;
  /**
   * Canvas を受け取って `Game` インスタンスを構築・開始するセットアップ関数
   */
  setup: (canvas: HTMLCanvasElement, debug: boolean) => Game;
  /** 外部から再起動をトリガーするためのキー */
  resetKey?: number;
}

/**
 * Docusaurus ページ上に `koma.js` の Canvas を安全にマウントする共通コンポーネント
 *
 * - アンマウント時やリセット時に `game.stop()` を呼び出してループとリスナーを解放する。
 */
export function KomaCanvasDemo({
  width = 720,
  height = 420,
  initialDebug = false,
  setup,
  resetKey = 0,
}: KomaCanvasDemoProps): ReactNode {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [debug, setDebug] = useState(initialDebug);
  const [localReset, setLocalReset] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const game = setup(canvas, debug);
    gameRef.current = game;

    return () => {
      game.stop();
      gameRef.current = null;
    };
  }, [setup, resetKey, localReset]);

  // デバッグ表示の切り替えはゲームを再起動せず即座に反映する
  useEffect(() => {
    if (gameRef.current) {
      gameRef.current.debug = debug;
    }
  }, [debug]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          className="button button--secondary button--sm"
          onClick={() => setLocalReset((v) => v + 1)}
        >
          リセット
        </button>
        <button
          type="button"
          className={`button button--sm ${debug ? "button--primary" : "button--outline button--secondary"}`}
          onClick={() => setDebug((v) => !v)}
        >
          デバッグ表示: {debug ? "ON" : "OFF"}
        </button>
      </div>
      <div
        style={{
          overflowX: "auto",
          borderRadius: "8px",
          border: "1px solid var(--ifm-color-emphasis-300)",
          background: "#1a1a2e",
          width: "fit-content",
          maxWidth: "100%",
        }}
      >
        <canvas
          ref={canvasRef}
          tabIndex={0}
          style={{ display: "block", outline: "none", maxWidth: "100%", height: "auto" }}
        />
      </div>
    </div>
  );
}

