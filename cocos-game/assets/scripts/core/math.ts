export const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invlerp = (a: number, b: number, x: number) => sat((x - a) / (b - a));
export const remap = (x: number, a: number, b: number, c: number, d: number) => c + (d - c) * invlerp(a, b, x);
export const smooth = (a: number, b: number, x: number) => { const t = invlerp(a, b, x); return t * t * (3 - 2 * t); };
/** 与帧率无关的指数逼近 */
export const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
export const angDiff = (a: number, b: number) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const dampAng = (a: number, b: number, k: number, dt: number) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const easeOut = (t: number, p = 3) => 1 - Math.pow(1 - sat(t), p);
export const easeInOut = (t: number) => { t = sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeBack = (t: number) => { t = sat(t); const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

/** 可复现随机数（mulberry32） */
export class Rng {
  private s: number;
  constructor(seed = 20270206) { this.s = seed >>> 0; }
  next = () => { this.s = (this.s + 0x6d2b79f5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  range = (a: number, b: number) => a + (b - a) * this.next();
  int = (n: number) => Math.floor(this.next() * n);
  pick = <T>(a: readonly T[]): T => a[Math.floor(this.next() * a.length)];
  sign = () => (this.next() < 0.5 ? -1 : 1);
  gauss = () => { const u = 1 - this.next(), v = this.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
  shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
}

/** 直径的中文读法：毫米级精度到公里 */
export const sizeText = (r: number): [string, string] => {
  const d = r * 2;
  if (d < 1) return [(d * 100).toFixed(d < 0.1 ? 1 : 0), '厘米'];
  if (d < 10) return [d.toFixed(2), '米'];
  return [d.toFixed(1), '米'];
};
