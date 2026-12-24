/// <reference types="vite/client" />

import type { StudioBridgeApi } from "../../preload/index.js";

declare global {
  interface Window {
    studioApi?: StudioBridgeApi;
  }
}

