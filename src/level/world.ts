/** 世界数据：上千个物件用平铺数组存，模拟和渲染共用。不依赖 three，方便在命令行里跑机器人。 */
import { CATALOG } from './catalog';
export interface PropDim { hx: number; hy: number; hz: number }
export type Dims = Record<string, PropDim>;
export interface Placement { t: number; x: number; y: number; z: number; yaw: number; sc: number; pitch: number; roll: number; fl: number }
export const FL_SUSAN = 1, FL_HANG = 2, FL_FIXED = 4, /** 躺平放：竖着的模型放倒 */ FL_LIE = 8;

export interface Shape { box: boolean; r: number; hx: number; hz: number; y0: number; y1: number; ox: number; oz: number }
const cyl = (r: number, y0: number, y1: number, ox = 0, oz = 0): Shape => ({ box: false, r, hx: 0, hz: 0, y0, y1, ox, oz });
const box = (hx: number, hz: number, y0: number, y1: number, ox = 0, oz = 0): Shape => ({ box: true, r: 0, hx, hz, y0, y1, ox, oz });
export const TABLE = { r: 1.15, y: 0.75, susanR: 0.5, susanY: 0.778, susanW: 0.1 };

/** 每种物件的碰撞形状（未缩放，米） */
export function shapesOf(id: string, d: PropDim): Shape[] {
  const def = CATALOG.find((c) => c.id === id)!;
  const h = d.hy * 2;
  switch (id) {
    case 'table': return [cyl(TABLE.r, 0.69, TABLE.y), cyl(0.22, 0, 0.69)];
    case 'wall': return [box(d.hx, d.hz, 0, h * 4)]; // 碰撞做得比看上去高：滚不动它的球不能一蹦一蹦地翻出院子
    case 'gate': return [box(d.hx * 0.21, d.hz * 0.75, 0, h * 0.66, -d.hx * 0.72), box(d.hx * 0.21, d.hz * 0.75, 0, h * 0.66, d.hx * 0.72), box(d.hx, d.hz, h * 0.68, h), box(d.hx * 0.55, d.hz * 0.12, 0, 0.13)];
    case 'arch': return [-0.86, -0.36, 0.36, 0.86].map((f) => cyl(d.hx * 0.085, 0, h * 0.62, d.hx * f)).concat([box(d.hx, d.hz * 0.8, h * 0.6, h)]);
    case 'plumtree': return [cyl(Math.max(d.hx, d.hz) * 0.17, 0, h * 0.42), cyl(Math.max(d.hx, d.hz) * 0.6, h * 0.42, h * 0.9)];
    case 'lamppost': return [cyl(Math.min(d.hx, d.hz) * 0.8, 0, h * 0.9)];
    case 'lantern': return [cyl(Math.max(d.hx, d.hz) * 0.85, h * 0.25, h)];
    case 'bridge': return [box(d.hx * 0.95, d.hz * 0.9, 0, h * 0.62)];
    case 'ferris': return [box(d.hx * 0.55, d.hz * 0.9, 0, h * 0.95)];
    case 'hill': case 'sheep_hill': return [cyl(Math.max(d.hx, d.hz) * 0.82, 0, h * 0.45), cyl(Math.max(d.hx, d.hz) * 0.5, h * 0.45, h * 0.9)];
  }
  if (def.col === 'box') return [box(d.hx * 0.94, d.hz * 0.94, 0, h * 0.94)];
  return [cyl((d.hx + d.hz) * 0.5 * 0.9, 0, h * 0.96)];
}
/** 有效半尺寸：等体积立方体的一半边长，扁长物件更容易滚走 */
export const effSize = (id: string, d: PropDim): number => {
  const def = CATALOG.find((c) => c.id === id)!;
  return Math.cbrt(d.hx * d.hy * d.hz) * (def.k ?? 1);
};

export class World {
  n = 0;
  readonly cap: number;
  T: Uint8Array; ST: Uint8Array; FL: Uint8Array;
  X: Float32Array; Y: Float32Array; Z: Float32Array; YAW: Float32Array; PIT: Float32Array; ROL: Float32Array; SC: Float32Array;
  S: Float32Array; BR: Float32Array; H: Float32Array;
  /** 被撞歪了多少弧度，绕哪根水平轴（TX,0,TZ） */
  TA: Float32Array; TX: Float32Array; TZ: Float32Array; /** 被压扁了几成 */ TS: Float32Array; /** 撞倒过：一直算倒着，大一号也滚得走 */ DN: Uint8Array;
  /** 出生点，给会动的羊和转盘用 */
  HX: Float32Array; HZ: Float32Array;
  shapes: Shape[][]; lie: Shape[][]; dims: PropDim[];
  constructor(dims: Dims, list: Placement[]) {
    const c = (this.cap = list.length + 64);
    this.T = new Uint8Array(c); this.ST = new Uint8Array(c); this.FL = new Uint8Array(c); this.DN = new Uint8Array(c);
    const f = () => new Float32Array(c);
    this.X = f(); this.Y = f(); this.Z = f(); this.YAW = f(); this.PIT = f(); this.ROL = f(); this.SC = f(); this.S = f(); this.BR = f(); this.H = f(); this.HX = f(); this.HZ = f(); this.TA = f(); this.TX = f(); this.TZ = f(); this.TS = f();
    this.dims = CATALOG.map((d) => { const v = dims[d.id]; if (!v) throw new Error('缺尺寸 ' + d.id); return v; });
    this.shapes = CATALOG.map((d, i) => shapesOf(d.id, this.dims[i]));
    this.lie = this.dims.map((d) => [box(d.hx * 0.94, d.hy * 0.94, 0, d.hz * 2)]);
    const eff = CATALOG.map((d, i) => effSize(d.id, this.dims[i]));
    for (const p of list) {
      const i = this.n++, d = this.dims[p.t];
      this.T[i] = p.t; this.ST[i] = 1; this.FL[i] = p.fl; this.X[i] = this.HX[i] = p.x; this.Y[i] = p.y; this.Z[i] = this.HZ[i] = p.z;
      this.YAW[i] = p.yaw; this.PIT[i] = p.pitch; this.ROL[i] = p.roll; this.SC[i] = p.sc;
      this.S[i] = eff[p.t] * p.sc; const lie = p.fl & FL_LIE; this.BR[i] = Math.hypot(d.hx, lie ? d.hy : d.hz) * p.sc; this.H[i] = (lie ? d.hz : d.hy) * 2 * p.sc;
    }
  }
}

/** 地形：中间一大片平地，外圈是山 */
export function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < 470) return 0;
  const t = Math.min(1, (r - 470) / 330), a = Math.atan2(z, x);
  const n = 0.55 + 0.25 * Math.sin(a * 5 + 1.3) + 0.2 * Math.sin(a * 11 + r * 0.008);
  return t * t * (3 - 2 * t) * 150 * n;
}
export const LAKE = { x: 262, z: 118, r: 98 };
export const YARD = { x0: -7.6, x1: 7.6, z0: -8.2, z1: 8.6 };
export const STREET = { x: 9, z0: 14, z1: 214 };
export const SQUARE = { x: 0, z: 122, r: 27 };
