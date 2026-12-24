import { contextBridge } from "electron";

// 環境構築確認用の最小 Preload ブリッジ（本実装は次タスクで追加）
export interface StudioBridgeApi {
  ping(): string;
}

const studioApi: StudioBridgeApi = {
  ping: () => "pong",
};

contextBridge.exposeInMainWorld("studioApi", studioApi);

