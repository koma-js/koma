/** イージング関数型（入力 t: 0〜1 に対して補間後の進捗率を返す） */
export type EasingFunction = (t: number) => number;

/**
 * アニメーションや補間で共通利用できるイージング関数集
 */
export const Easing = {
  /** 等速（補間なし） */
  linear: (t: number): number => t,

  /** 2次関数：ゆっくり始まり加速する */
  inQuad: (t: number): number => t * t,

  /** 2次関数：速く始まりゆっくり止まる */
  outQuad: (t: number): number => 1 - (1 - t) * (1 - t),

  /** 2次関数：最初と最後がゆっくり */
  inOutQuad: (t: number): number =>
    t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,

  /** 3次関数：ゆっくり始まり強く加速する */
  inCubic: (t: number): number => t * t * t,

  /** 3次関数：勢いよく始まり滑らかに止まる */
  outCubic: (t: number): number => 1 - Math.pow(1 - t, 3),

  /** 3次関数：最初と最後が滑らか */
  inOutCubic: (t: number): number =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,

  /** 少し行き過ぎてから戻る */
  outBack: (t: number): number => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },

  /** バウンドしながら着地する */
  outBounce: (t: number): number => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) {
      return n1 * t * t;
    }
    if (t < 2 / d1) {
      const u = t - 1.5 / d1;
      return n1 * u * u + 0.75;
    }
    if (t < 2.5 / d1) {
      const u = t - 2.25 / d1;
      return n1 * u * u + 0.9375;
    }
    const u = t - 2.625 / d1;
    return n1 * u * u + 0.984375;
  },
} as const satisfies Record<string, EasingFunction>;

