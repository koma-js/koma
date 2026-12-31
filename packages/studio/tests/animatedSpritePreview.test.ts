import { describe, expect, it } from "vitest";
import {
  computeFrameSourceRect,
  computePreviewFrame,
  resolveAnimationClip,
} from "../src/renderer/src/utils/animatedSpritePreview.js";

describe("animatedSpritePreview", () => {
  it("resolveAnimationClip resolves initialAnimation or falls back to first clip", () => {
    const clip = resolveAnimationClip({
      initialAnimation: "run",
      animations: {
        idle: { frames: [0, 1], fps: 4, loop: true },
        run: { frames: [2, 3, 4], fps: 10, loop: false },
      },
    });
    expect(clip).toEqual({ name: "run", frames: [2, 3, 4], fps: 10, loop: false });

    const fallback = resolveAnimationClip({
      initialAnimation: "missing",
      animations: {
        idle: { frames: [0, 1] },
      },
    });
    expect(fallback).toEqual({ name: "idle", frames: [0, 1], fps: 6, loop: true });
  });

  it("computePreviewFrame handles looping and non-looping clips", () => {
    const loopClip = { name: "idle", frames: [0, 1, 2], fps: 2, loop: true };
    expect(computePreviewFrame(loopClip, 0.2)).toEqual({ frameIndex: 0, finished: false });
    expect(computePreviewFrame(loopClip, 0.6)).toEqual({ frameIndex: 1, finished: false });
    expect(computePreviewFrame(loopClip, 1.6)).toEqual({ frameIndex: 0, finished: false });

    const oneshot = { name: "hit", frames: [4, 5], fps: 2, loop: false };
    expect(computePreviewFrame(oneshot, 0.1)).toEqual({ frameIndex: 4, finished: false });
    expect(computePreviewFrame(oneshot, 0.6)).toEqual({ frameIndex: 5, finished: true });
  });

  it("computeFrameSourceRect calculates sprite sheet crop coordinates", () => {
    expect(computeFrameSourceRect(5, 32, 48, 4)).toEqual({
      sx: 32,
      sy: 48,
      sw: 32,
      sh: 48,
    });
  });
});
