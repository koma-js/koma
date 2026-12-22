import { Node } from "./Node.js";
import type { Renderer } from "./Platform.js";
import type { Unsubscribe } from "./Signal.js";

export type SceneLifecycleHook = () => void;

/**
 * ゲーム世界のルートとなるシーンノード
 *
 * - ツリー内の全ノードを「親 → 子（追加順）」で更新する。
 * - フレーム中の `destroy()` 呼び出しをキューに溜め、フレーム末尾で安全に破棄する。
 */
export class Scene extends Node {
  override readonly type: string = "Scene";

  private _isActive = false;
  private readonly destroyQueue: Node[] = [];
  private renderPipeline: ((scene: Scene, renderer: Renderer, debug: boolean) => void) | null = null;
  private postFixedUpdateHook: ((scene: Scene, dt: number) => void) | null = null;

  private readonly enterHooks: SceneLifecycleHook[] = [];
  private readonly exitHooks: SceneLifecycleHook[] = [];

  constructor(name: string = "Scene") {
    super(name);
    this._setSceneReference(this);
  }

  /** シーンが現在アクティブ（実行中）かどうか */
  get isActive(): boolean {
    return this._isActive;
  }

  /** シーン開始時のフックを登録する */
  onEnter(handler: SceneLifecycleHook): Unsubscribe {
    this.enterHooks.push(handler);
    return () => {
      const idx = this.enterHooks.indexOf(handler);
      if (idx !== -1) this.enterHooks.splice(idx, 1);
    };
  }

  /** シーン終了時のフックを登録する */
  onExit(handler: SceneLifecycleHook): Unsubscribe {
    this.exitHooks.push(handler);
    return () => {
      const idx = this.exitHooks.indexOf(handler);
      if (idx !== -1) this.exitHooks.splice(idx, 1);
    };
  }

  /** サブクラスでオーバーライドするシーン開始処理 */
  protected enter(): void { }

  /** サブクラスでオーバーライドするシーン終了処理 */
  protected exit(): void { }

  // --- 内部制御メソッド（Game / Node から呼び出される） ---

  /** @internal */
  _activate(): void {
    if (this._isActive) return;
    this._isActive = true;

    this.enter();
    for (const hook of [...this.enterHooks]) {
      hook();
    }

    // シーン開始前からツリーに追加されていたノードを含め ready を発火する
    this._attachToScene(this);
  }

  /** @internal */
  _deactivate(): void {
    if (!this._isActive) return;
    this._flushDestroyQueue();
    this._isActive = false;

    this.exit();
    for (const hook of [...this.exitHooks]) {
      hook();
    }
  }

  /** @internal */
  _queueDestroy(node: Node): void {
    this.destroyQueue.push(node);
  }

  /** @internal */
  _flushDestroyQueue(): void {
    if (this.destroyQueue.length === 0) return;
    const targets = this.destroyQueue.splice(0, this.destroyQueue.length);
    for (const node of targets) {
      node._destroyImmediate();
    }
  }

  /**
   * 描画パイプラインを差し替える（2D モジュール等が Collect → Sort → Draw を行うために使用）
   * @internal
   */
  _setRenderPipeline(pipeline: ((scene: Scene, renderer: Renderer, debug: boolean) => void) | null): void {
    this.renderPipeline = pipeline;
  }

  /**
   * 固定ステップ更新の末尾に実行するフックを登録する（Collider2D の衝突判定等で使用）
   * @internal
   */
  _setPostFixedUpdateHook(hook: ((scene: Scene, dt: number) => void) | null): void {
    this.postFixedUpdateHook = hook;
  }

  /** @internal */
  _stepFixedUpdate(dt: number): void {
    this._traversePreOrder((node) => {
      node._invokeFixedUpdate(dt);
    });
    this.postFixedUpdateHook?.(this, dt);
  }

  /** @internal */
  _stepUpdate(dt: number): void {
    this._traversePreOrder((node) => {
      node._invokeUpdate(dt);
    });
  }

  /** @internal */
  _stepRender(renderer: Renderer, debug: boolean = false): void {
    if (this.renderPipeline) {
      this.renderPipeline(this, renderer, debug);
      return;
    }
    this._traversePreOrder((node) => {
      node._invokeRender(renderer);
    });
  }

  /** シーン内のアクティブな子孫ノード数を数える（デバッグ表示用） */
  _countActiveNodes(): number {
    let count = 0;
    const visit = (node: Node): void => {
      if (node.isDestroyed) return;
      for (const child of node.children) {
        if (!child.isDestroyed) {
          count++;
          visit(child);
        }
      }
    };
    visit(this);
    return count;
  }

  /**
   * 親 → 子（追加順）の決定論的順序でツリーを走査する
   */
  private _traversePreOrder(visitor: (node: Node) => void): void {
    const visit = (node: Node): void => {
      if (node.isDestroyed) return;
      visitor(node);
      for (const child of [...node.children]) {
        visit(child);
      }
    };
    visit(this);
  }
}
