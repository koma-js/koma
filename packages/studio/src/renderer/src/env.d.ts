/// <reference types="vite/client" />

import type { StudioBridgeApi } from "../../shared/ipc.js";

declare global {
  interface Window {
    studioApi?: StudioBridgeApi;
  }
}
