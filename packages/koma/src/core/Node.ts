import { KomaError, warnOnce } from "./errors.js";
import type { Renderer } from "./Platform.js";
import type { Scene } from "./Scene.js";
import type { SignalOwner, Unsubscribe } from "./Signal.js";

/** コンストラクタ型（getChild / getNode の型指定検索に使用） */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type NodeConstructor<T extends Node = Node> = abstract new (...args: any[]) => T;

export type ReadyHook = () => void;
export type UpdateHook = (dt: number) => void;
export type FixedUpdateHook = (dt: number) => void;
export type RenderHook = (renderer: Renderer) => void;
export type DestroyHook = () => void;

/**
 * シーンツリーを構成する基本単位（座標を持たない管理・ロジック用ノード）
 *
 * - 関数フック形式（`node.onUpdate((dt) => ...)`）とクラス継承形式（`update(dt)` 等のオーバーライド）の両方に対応する。
 * - 更新順は「親 → 子（追加順）」で固定される。
 */
export class Node implements SignalOwner {
  /** シリアライズ境界用の不変型識別子 */
  readonly type: string = "Node";

  /** ノード名（名前検索やデバッグ表示に使用） */
  name = "";

  private readonly tags = new Set<string>();
  private _parent: Node | null = null;
  private readonly _children: Node[] = [];
  private _scene: Scene | null = null;
  private _isReady = false;
  private _isDestroyed = false;
  private _pendingDestroy = false;

  private readonly cleanups: Unsubscribe[] = [];
  private readonly readyHooks: ReadyHook[] = [];
  private readonly updateHooks: UpdateHook[] = [];
  private readonly fixedUpdateHooks: FixedUpdateHook[] = [];
  private readonly renderHooks: RenderHook[] = [];
  private readonly destroyHooks: DestroyHook[] = [];

  constructor(name: string = "") {
    this.name = name;
  }

  /** 親ノード（ルートの場合は null） */
  get parent(): Node | null {
    return this._parent;
  }

  /** 直接の子ノード一覧（読み取り専用） */
  get children(): readonly Node[] {
    return this._children;
  }

  /** 所属しているシーン（ツリー外の場合は null） */
  get scene(): Scene | null {
    return this._scene;
  }

  /** `ready` が実行済みかどうか */
  get isReady(): boolean {
    return this._isReady;
  }

  /** `destroy()` により破棄済みかどうか */
  get isDestroyed(): boolean {
    return this._isDestroyed;
  }

  /** タグを追加する */
  addTag(tag: string): this {
    this.tags.add(tag);
    return this;
  }

  /** 指定したタグを持っているか判定する */
  hasTag(tag: string): boolean {
    return this.tags.has(tag);
  }

  /** タグを削除する */
  removeTag(tag: string): boolean {
    return this.tags.delete(tag);
  }

  /** 付与されているタグ一覧を返す */
  getTags(): string[] {
    return Array.from(this.tags);
  }

  /**
   * Signal 等の解除関数を登録する（`destroy()` 時に自動で呼び出される）
   */
  registerCleanup(cleanup: Unsubscribe): void {
    if (this._isDestroyed) {
      cleanup();
      return;
    }
    this.cleanups.push(cleanup);
  }

  /**
   * 子ノードを追加して返す。
   * 親がアクティブなシーンに属している場合、即座に `ready` / `onReady` が発火する。
   */
  add<T extends Node>(child: T): T {
    if (this._isDestroyed) {
      throw new KomaError(
        "INVALID_NODE_OPERATION",
        `破棄済みのノード "${this.name || this.type}" に子ノードを追加できません。`,
      );
    }
    if (child._isDestroyed) {
      throw new KomaError(
        "INVALID_NODE_OPERATION",
        `破棄済みの子ノード "${child.name || child.type}" は追加できません。`,
      );
    }
    if (child === (this as Node)) {
      throw new KomaError(
        "INVALID_NODE_OPERATION",
        "自分自身を子ノードとして追加することはできません。",
      );
    }

    // 循環参照（先祖を子として追加しようとした場合）を防止する
    let ancestor: Node | null = this._parent;
    while (ancestor) {
      if (ancestor === (child as Node)) {
        throw new KomaError(
          "INVALID_NODE_OPERATION",
          "先祖ノードを子として追加することはできません（循環参照）。",
        );
      }
      ancestor = ancestor._parent;
    }

    if (child._parent) {
      child._parent.removeChild(child);
    }

    this._children.push(child);
    child._parent = this;

    // 親がシーンに属していれば、子孫にもシーン参照を伝播し、アクティブなら Ready を発火する
    if (this._scene) {
      child._attachToScene(this._scene);
    }

    return child;
  }

  /**
   * 直接の子ノードをツリーから取り外す（破棄はしない）
   */
  removeChild(child: Node): boolean {
    const index = this._children.indexOf(child);
    if (index === -1) return false;

    this._children.splice(index, 1);
    child._parent = null;
    child._detachFromScene();
    return true;
  }

  /**
   * 直接の子ノードから指定した型の最初のノードを取得する
   */
  getChild<T extends Node>(ctor: NodeConstructor<T>): T | null {
    for (const child of this._children) {
      if (child instanceof ctor) {
        return child;
      }
    }
    return null;
  }

  /**
   * 直接の子ノード一覧（`ctor` 指定時はその型に一致するもののみ）を配列で取得する
   */
  getChildren<T extends Node = Node>(ctor?: NodeConstructor<T>): T[] {
    if (!ctor) {
      return [...this._children] as T[];
    }
    return this._children.filter((child): child is T => child instanceof ctor);
  }

  /**
   * 子孫ノードから指定したタグを持つ最初のノードを再帰検索する。
   */
  getNodeByTag<T extends Node = Node>(tag: string, ctor?: NodeConstructor<T>): T | null {
    for (const child of this._children) {
      if (child.hasTag(tag) && (!ctor || child instanceof ctor)) {
        return child as T;
      }
      const found = child.getNodeByTag(tag, ctor);
      if (found) return found;
    }
    return null;
  }

  /**
   * 子孫ノードから指定したタグを持つすべてのノードを再帰検索して配列で返す。
   */
  getNodesByTag<T extends Node = Node>(tag: string, ctor?: NodeConstructor<T>): T[] {
    const result: T[] = [];
    const visit = (node: Node): void => {
      for (const child of node._children) {
        if (child.hasTag(tag) && (!ctor || child instanceof ctor)) {
          result.push(child as T);
        }
        visit(child);
      }
    };
    visit(this);
    return result;
  }

  /**
   * 子孫ノードから指定した名前のノードを再帰検索する。
   * `ctor` を指定すると実行時型チェックも行う。
   */
  getNode<T extends Node = Node>(name: string, ctor?: NodeConstructor<T>): T | null {
    for (const child of this._children) {
      if (child.name === name) {
        if (!ctor || child instanceof ctor) {
          return child as T;
        }
        warnOnce(
          `node:type-mismatch:${name}:${ctor.name}`,
          `ノード "${name}" は見つかりましたが型が一致しません（実際: ${child.type}, 期待: ${ctor.name}）。`,
        );
      }
      const found = child.getNode(name, ctor);
      if (found) return found;
    }
    return null;
  }

  /**
   * ノードを破棄する。
   * アクティブなシーン上ではフレーム末尾に遅延削除され、更新ループ中の配列破壊を防ぐ。
   */
  destroy(): void {
    if (this._isDestroyed || this._pendingDestroy) return;

    if (this._scene && this._scene.isActive) {
      this._pendingDestroy = true;
      this._scene._queueDestroy(this);
      return;
    }

    this._destroyImmediate();
  }

  // --- 関数フック登録 API ---

  /** ツリー組み込み直後（1回のみ）のフックを登録する */
  onReady(handler: ReadyHook): Unsubscribe {
    return this.addHook(this.readyHooks, handler);
  }

  /** 毎フレーム更新のフックを登録する */
  onUpdate(handler: UpdateHook): Unsubscribe {
    return this.addHook(this.updateHooks, handler);
  }

  /** 固定間隔更新のフックを登録する */
  onFixedUpdate(handler: FixedUpdateHook): Unsubscribe {
    return this.addHook(this.fixedUpdateHooks, handler);
  }

  /** カスタム描画のフックを登録する */
  onRender(handler: RenderHook): Unsubscribe {
    return this.addHook(this.renderHooks, handler);
  }

  /** ノード破棄時（1回のみ）のフックを登録する */
  onDestroy(handler: DestroyHook): Unsubscribe {
    return this.addHook(this.destroyHooks, handler);
  }

  /**
   * 指定秒数後にコールバックを 1 回だけ実行する（このノードが破棄されると自動キャンセルされる）
   */
  after(seconds: number, callback: () => void): Unsubscribe {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `after() の待機秒数は 0 より大きい数値である必要があります: ${seconds}`,
      );
    }
    let elapsed = 0;
    const unsub = this.onUpdate((dt) => {
      elapsed += dt;
      if (elapsed >= seconds) {
        unsub();
        callback();
      }
    });
    return unsub;
  }

  /**
   * 指定秒数ごとにコールバックを繰り返し実行する（このノードが破棄されると自動停止する）
   */
  every(seconds: number, callback: () => void): Unsubscribe {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new KomaError(
        "INVALID_ARGUMENT",
        `every() の間隔秒数は 0 より大きい数値である必要があります: ${seconds}`,
      );
    }
    let elapsed = 0;
    let active = true;
    const unsub = this.onUpdate((dt) => {
      elapsed += dt;
      while (active && elapsed >= seconds) {
        elapsed -= seconds;
        callback();
        if (this.isDestroyed) break;
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }

  // --- クラス継承用ライフサイクルメソッド（サブクラスでオーバーライド） ---

  /** アクティブなシーンに組み込まれた直後に1回だけ呼ばれる */
  protected ready(): void { }

  /** 毎フレーム呼ばれる */
  protected update(_dt: number): void { }

  /** 固定タイムステップごとに呼ばれる */
  protected fixedUpdate(_dt: number): void { }

  /** 描画フェーズで呼ばれる */
  protected render(_renderer: Renderer): void { }

  /** `destroy()` によりツリーから外れる際に1回だけ呼ばれる */
  protected cleanup(): void { }

  // --- 内部ヘルパー・ライフサイクル駆動メソッド ---

  private addHook<T>(list: T[], handler: T): Unsubscribe {
    list.push(handler);
    return () => {
      const idx = list.indexOf(handler);
      if (idx !== -1) list.splice(idx, 1);
    };
  }

  /** @internal */
  _setSceneReference(scene: Scene | null): void {
    this._scene = scene;
  }

  /** @internal */
  _attachToScene(scene: Scene): void {
    this._scene = scene;
    if (scene.isActive && !this._isReady) {
      this._isReady = true;
      this.ready();
      for (const hook of [...this.readyHooks]) {
        hook();
      }
    }
    for (const child of [...this._children]) {
      child._attachToScene(scene);
    }
  }

  /** @internal */
  _detachFromScene(): void {
    this._scene = null;
    for (const child of this._children) {
      child._detachFromScene();
    }
  }

  /** @internal */
  _invokeUpdate(dt: number): void {
    if (this._isDestroyed) return;
    this.update(dt);
    for (const hook of [...this.updateHooks]) {
      hook(dt);
    }
  }

  /** @internal */
  _invokeFixedUpdate(dt: number): void {
    if (this._isDestroyed) return;
    this.fixedUpdate(dt);
    for (const hook of [...this.fixedUpdateHooks]) {
      hook(dt);
    }
  }

  /** @internal */
  _invokeRender(renderer: Renderer): void {
    if (this._isDestroyed) return;
    this.render(renderer);
    for (const hook of [...this.renderHooks]) {
      hook(renderer);
    }
  }

  /** @internal */
  _destroyImmediate(): void {
    if (this._isDestroyed) return;

    // 子ノードを先に破棄する（コピー上で反復）
    for (const child of [...this._children]) {
      child._destroyImmediate();
    }

    this._isDestroyed = true;
    this._pendingDestroy = false;

    if (this._parent) {
      const idx = this._parent._children.indexOf(this);
      if (idx !== -1) {
        this._parent._children.splice(idx, 1);
      }
      this._parent = null;
    }
    this._scene = null;

    // Signal 等の自動解除を実行する
    for (const cleanupFn of this.cleanups) {
      cleanupFn();
    }
    this.cleanups.length = 0;

    this.cleanup();
    for (const hook of [...this.destroyHooks]) {
      hook();
    }
  }
}
