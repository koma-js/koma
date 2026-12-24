/** 任意の引数を受け取るイベントリスナー関数型 */
export type SignalListener<T extends (...args: never[]) => void> = T;

/** リスナー解除用の関数型 */
export type Unsubscribe = () => void;

/** Signal の自動解除を紐づける所有者インターフェース（主に Node が実装する） */
export interface SignalOwner {
  registerCleanup(cleanup: Unsubscribe): void;
}

/**
 * 型安全なイベント通知機構（Observer パターンの軽量実装）
 *
 * ノード間の疎結合な連携に使用し、owner を指定した場合は破棄時に自動解除される。
 */
export class Signal<T extends (...args: never[]) => void = () => void> {
  private readonly listeners = new Set<SignalListener<T>>();

  /**
   * リスナーを登録し、解除用関数を返す。
   * owner（例: Node）を指定すると、owner の破棄時に自動で解除される。
   */
  connect(listener: SignalListener<T>, owner?: SignalOwner): Unsubscribe {
    this.listeners.add(listener);
    const unsubscribe: Unsubscribe = () => {
      this.listeners.delete(listener);
    };
    owner?.registerCleanup(unsubscribe);
    return unsubscribe;
  }

  /**
   * 1回だけ発火するリスナーを登録する。
   */
  once(listener: SignalListener<T>, owner?: SignalOwner): Unsubscribe {
    const wrapper = ((...args: Parameters<T>) => {
      unsubscribe();
      listener(...args);
    }) as SignalListener<T>;
    const unsubscribe = this.connect(wrapper, owner);
    return unsubscribe;
  }

  /**
   * 登録されているすべてのリスナーにイベントを通知する。
   */
  emit(...args: Parameters<T>): void {
    // 発火中に connect / unsubscribe が呼ばれても安全に走査できるようスナップショットを使う
    const snapshot = Array.from(this.listeners);
    for (const listener of snapshot) {
      if (this.listeners.has(listener)) {
        listener(...args);
      }
    }
  }

  /**
   * 登録されているすべてのリスナーを解除する。
   */
  clear(): void {
    this.listeners.clear();
  }

  /** 現在登録されているリスナー数 */
  get size(): number {
    return this.listeners.size;
  }
}

