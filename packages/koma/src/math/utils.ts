/** 度数法から弧度法への変換係数 */
const DEG_TO_RAD = Math.PI / 180;

/** 弧度法から度数法への変換係数 */
const RAD_TO_DEG = 180 / Math.PI;

/**
 * 値を指定した範囲 [min, max] に制限する
 */
export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * 2つの数値間を線形補間する（t = 0 で a、t = 1 で b）
 */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 度数（degree）をラジアン（radian）に変換する
 */
export function degToRad(degrees: number): number {
  return degrees * DEG_TO_RAD;
}

/**
 * ラジアン（radian）を度数（degree）に変換する
 */
export function radToDeg(radians: number): number {
  return radians * RAD_TO_DEG;
}

/**
 * [min, max) の範囲でランダムな実数を返す
 */
export function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * [min, max] の範囲（両端含む）でランダムな整数を返す
 */
export function randomInt(min: number, max: number): number {
  const ceilMin = Math.ceil(min);
  const floorMax = Math.floor(max);
  return Math.floor(Math.random() * (floorMax - ceilMin + 1)) + ceilMin;
}

