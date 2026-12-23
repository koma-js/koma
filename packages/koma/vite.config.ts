import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

// ライブラリビルドおよびユニットテスト用の共通設定
export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, "src/index.ts"),
        tween: resolve(import.meta.dirname, "src/modules/tween/index.ts"),
        particles: resolve(import.meta.dirname, "src/modules/particles/index.ts"),
        tilemap: resolve(import.meta.dirname, "src/modules/tilemap/index.ts"),
      },
      formats: ["es"],
    },
    sourcemap: true,
    emptyOutDir: true,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
