import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";

// Electron（Main / Preload / Renderer）のビルド設定
export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: ["koma-js"] })],
  },
  preload: {
    plugins: [externalizeDepsPlugin({ exclude: ["koma-js"] })],
  },
  renderer: {
    resolve: {
      alias: {
        "@renderer": resolve("src/renderer/src"),
      },
    },
    plugins: [react()],
  },
});

