import { KOMA_VERSION } from "koma";
import type { ReactNode } from "react";
import { create } from "zustand";

// 環境構築確認用の最小ストア・シェル画面
const useBootstrapStore = create<{ ready: boolean }>(() => ({
  ready: true,
}));

export function App(): ReactNode {
  const ready = useBootstrapStore((s) => s.ready);
  const ipcStatus = window.studioApi?.ping() ?? "unavailable";

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "#11111b",
        color: "#cdd6f4",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ textAlign: "center" }}>
        <h1>koma Studio</h1>
        <p>koma runtime: v{KOMA_VERSION}</p>
        <p>store: {ready ? "ready" : "loading"} / preload: {ipcStatus}</p>
      </div>
    </main>
  );
}

