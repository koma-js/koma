import type { InputBackend } from "../core/Platform.js";
import { InputStateTracker } from "./Headless.js";

/**
 * ブラウザ DOM イベント（キーボード・マウス）を監視する入力バックエンド
 */
export class DOMInput implements InputBackend {
  private readonly tracker = new InputStateTracker();
  private readonly targetElement: HTMLElement | Window;
  private readonly logicalWidth: number;
  private readonly logicalHeight: number;

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    this.tracker.pressKey(e.key);
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.tracker.releaseKey(e.key);
  };

  private readonly handleMouseMove = (e: Event): void => {
    const mouseEvent = e as MouseEvent;
    this.updateMouseCoordinates(mouseEvent);
  };

  private readonly handleMouseDown = (e: Event): void => {
    const mouseEvent = e as MouseEvent;
    this.updateMouseCoordinates(mouseEvent);
    this.tracker.pressMouse(mouseEvent.button);
  };

  private readonly handleMouseUp = (e: Event): void => {
    const mouseEvent = e as MouseEvent;
    this.updateMouseCoordinates(mouseEvent);
    this.tracker.releaseMouse(mouseEvent.button);
  };

  private readonly handleBlur = (): void => {
    // ウィンドウからフォーカスが外れた際にキー押しっぱなし状態を防ぐ
    this.tracker.resetAll();
  };

  constructor(
    targetElement?: HTMLElement,
    logicalWidth: number = 800,
    logicalHeight: number = 600,
  ) {
    this.targetElement = targetElement ?? window;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;

    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);

    this.targetElement.addEventListener("mousemove", this.handleMouseMove);
    this.targetElement.addEventListener("mousedown", this.handleMouseDown);
    window.addEventListener("mouseup", this.handleMouseUp);
  }

  private updateMouseCoordinates(e: MouseEvent): void {
    if (this.targetElement instanceof HTMLElement) {
      const rect = this.targetElement.getBoundingClientRect();
      const scaleX = rect.width > 0 ? this.logicalWidth / rect.width : 1;
      const scaleY = rect.height > 0 ? this.logicalHeight / rect.height : 1;
      this.tracker.mouseX = (e.clientX - rect.left) * scaleX;
      this.tracker.mouseY = (e.clientY - rect.top) * scaleY;
    } else {
      this.tracker.mouseX = e.clientX;
      this.tracker.mouseY = e.clientY;
    }
  }

  beginFrame(): void {
    this.tracker.beginFrame();
  }

  endFrame(): void {
    this.tracker.endFrame();
  }

  isDown(key: string): boolean {
    return this.tracker.isDown(key);
  }

  isPressed(key: string): boolean {
    return this.tracker.isPressed(key);
  }

  isReleased(key: string): boolean {
    return this.tracker.isReleased(key);
  }

  get mouseX(): number {
    return this.tracker.mouseX;
  }

  get mouseY(): number {
    return this.tracker.mouseY;
  }

  isMouseDown(button: number = 0): boolean {
    return this.tracker.isMouseDown(button);
  }

  isMousePressed(button: number = 0): boolean {
    return this.tracker.isMousePressed(button);
  }

  isMouseReleased(button: number = 0): boolean {
    return this.tracker.isMouseReleased(button);
  }

  dispose(): void {
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("blur", this.handleBlur);
    this.targetElement.removeEventListener("mousemove", this.handleMouseMove);
    this.targetElement.removeEventListener("mousedown", this.handleMouseDown);
    window.removeEventListener("mouseup", this.handleMouseUp);
    this.tracker.resetAll();
  }
}

