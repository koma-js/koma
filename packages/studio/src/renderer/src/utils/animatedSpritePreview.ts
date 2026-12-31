export interface AnimationClipDef {
  name: string;
  frames: number[];
  fps: number;
  loop: boolean;
}

/**
 * AnimatedSprite の props から再生対象アニメーション定義を解決する
 */
export function resolveAnimationClip(props: Record<string, unknown>): AnimationClipDef | null {
  const rawAnims = props["animations"];
  if (!rawAnims || typeof rawAnims !== "object" || Array.isArray(rawAnims)) return null;
  const animMap = rawAnims as Record<string, unknown>;

  const preferred =
    typeof props["initialAnimation"] === "string" ? props["initialAnimation"].trim() : "";
  const animName =
    preferred && preferred in animMap ? preferred : Object.keys(animMap)[0] ?? "";
  if (!animName) return null;

  const entry = animMap[animName];
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const obj = entry as Record<string, unknown>;
  const frames = Array.isArray(obj["frames"])
    ? obj["frames"].map((n) => Math.max(0, Math.floor(Number(n) || 0)))
    : [];
  if (frames.length === 0) return null;

  const fps = typeof obj["fps"] === "number" && obj["fps"] > 0 ? obj["fps"] : 6;
  const loop = typeof obj["loop"] === "boolean" ? obj["loop"] : true;
  return { name: animName, frames, fps, loop };
}

/**
 * 経過時間（秒）から現在のフレーム番号と再生継続フラグを算出する
 */
export function computePreviewFrame(
  clip: AnimationClipDef,
  elapsedSeconds: number,
): { frameIndex: number; finished: boolean } {
  if (clip.frames.length === 0) return { frameIndex: 0, finished: true };
  const rawStep = Math.max(0, Math.floor(elapsedSeconds * clip.fps));
  if (clip.loop) {
    const idx = rawStep % clip.frames.length;
    return { frameIndex: clip.frames[idx] ?? 0, finished: false };
  }
  if (rawStep >= clip.frames.length - 1) {
    return {
      frameIndex: clip.frames[clip.frames.length - 1] ?? 0,
      finished: true,
    };
  }
  return { frameIndex: clip.frames[rawStep] ?? 0, finished: false };
}

/**
 * スプライトシート上のフレーム切り出し矩形 (sx, sy, sw, sh) を計算する
 */
export function computeFrameSourceRect(
  frameIndex: number,
  frameWidth: number,
  frameHeight: number,
  columns: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const fw = Math.max(1, frameWidth);
  const fh = Math.max(1, frameHeight);
  const cols = Math.max(1, Math.floor(columns));
  const safeIdx = Math.max(0, Math.floor(frameIndex));
  const col = safeIdx % cols;
  const row = Math.floor(safeIdx / cols);
  return { sx: col * fw, sy: row * fh, sw: fw, sh: fh };
}
