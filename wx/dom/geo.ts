/** 每个元素落在屏幕上哪儿：位移、缩放、旋转一层层乘过去。画的时候、点的时候、量的时候都用这一份 */
import { ev, len, place, solo, split, transform, type Len, type TF } from './css';
import { El, ops, Rect, Tx, type Frag, type Nd } from './dom';

export type M = [number, number, number, number, number, number];
export const ID: M = [1, 0, 0, 1, 0, 0];
export const mul = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const shift = (m: M, x: number, y: number): M => [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const at = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export const inv = (m: M): M | null => { const d = m[0] * m[3] - m[1] * m[2]; if (Math.abs(d) < 1e-9) return null; const a = m[3] / d, b = -m[1] / d, c = -m[2] / d, e = m[0] / d; return [a, b, c, e, -(a * m[4] + c * m[5]), -(b * m[4] + e * m[5])]; };

/** 正在动的值，anim.ts 每帧填。没有的就用样式里的 */
export interface Fx { transform?: TF[] | M; translate?: TF | null; rotate?: TF | null; scale?: TF | null; opacity?: number; filter?: string; 'background-color'?: string }
export const step = (m: M, t: TF, w: number, h: number): M => { if (t[0] === 0) return shift(m, ev(t[1], w), ev(t[2], h)); if (t[0] === 1) return [m[0] * (t[1] as number), m[1] * (t[1] as number), m[2] * t[2], m[3] * t[2], m[4], m[5]]; const c = Math.cos(t[1] as number), s = Math.sin(t[1] as number); return [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[4], m[5]]; };
export const isM = (t: TF[] | M): t is M => t.length === 6 && typeof t[0] === 'number';
const HALF: [Len, Len] = [{ p: 0.5, c: 0 }, { p: 0.5, c: 0 }];
/** e 自己的那些变换，接在 m（已经挪到 e 的左上角）后面。没有就原样 */
export function own(e: El, m: M): M {
  const o = e.cs?.own, f = e.fx; if (!o) return m; const tf = f?.transform ?? (o.transform ? transform(o.transform) : null), tr = f && 'translate' in f ? f.translate : o.translate ? solo('translate', o.translate) : null, ro = f && 'rotate' in f ? f.rotate : o.rotate ? solo('rotate', o.rotate) : null, sc = f && 'scale' in f ? f.scale : o.scale ? solo('scale', o.scale) : null;
  if (!(tf && tf.length) && !tr && !ro && !sc) return m; const { w, h } = e, g = o['transform-origin'] ? place(o['transform-origin'], e.cs!.inh.fs) : HALF, x = ev(g[0], w), y = ev(g[1], h); let r = shift(m, x, y); if (tr) r = step(r, tr, w, h); if (ro) r = step(r, ro, w, h); if (sc) r = step(r, sc, w, h); if (tf) { if (isM(tf)) r = mul(r, tf); else for (const t of tf) r = step(r, t, w, h); } return shift(r, -x, -y);
}
/** e 的左上角在父亲那边的位置 */
export const slot = (m: M, e: El): M => { const v = e.via, x = e.x + (v ? v.x : 0), y = e.y + (v ? v.y : 0); return x || y ? shift(m, x, y) : m; };
export function world(e: El): M { const p = e.host && !e.parentNode ? e.host : e.parentNode; if (!p) return own(e, ID); let m = world(p); if (p.scrollL || p.scrollT) m = shift(m, -p.scrollL, -p.scrollT); return own(e, slot(m, e)); }
export function box(m: M, x: number, y: number, w: number, h: number): [number, number, number, number] { const a = at(m, x, y), b = at(m, x + w, y), c = at(m, x, y + h), d = at(m, x + w, y + h); return [Math.min(a[0], b[0], c[0], d[0]), Math.min(a[1], b[1], c[1], d[1]), Math.max(a[0], b[0], c[0], d[0]), Math.max(a[1], b[1], c[1], d[1])]; }
const live = (e: El) => { if (!e.laid || !e.isConnected) return false; for (let p: El | null = e; p; p = p.parentNode) if (p.cs?.own.display === 'none') return false; return true; };
ops.rect = (e) => { if (!live(e)) return new Rect(0, 0, 0, 0); const [a, b, c, d] = box(world(e), 0, 0, e.w, e.h); return new Rect(a, b, c - a, d - b); };

/** 这一段字归哪个块管：块自己、它里头的匿名盒 */
export function blocks(e: El): [El, M][] { const m = world(e), o: [El, M][] = []; if (e.frags) o.push([e, m]); for (const c of e.flow ?? []) if (c.tag === '#' && c.frags) o.push([c, shift(m, c.x - e.scrollL, c.y - e.scrollT)]); return o; }
/** e 里面（连下面的）所有的字 */
export function words(e: El, upDown: (e: El) => [number, number]): { f: Frag; r: [number, number, number, number] }[] {
  const o: { f: Frag; r: [number, number, number, number] }[] = []; let p: El | null = e; while (p && !p.frags && !(p.flow ?? []).some((c) => c.tag === '#')) p = p.parentNode; const seen = new Set<El>();
  const go = (b: El) => { if (seen.has(b)) return; seen.add(b); for (const [q, m] of blocks(b)) for (const f of q.frags!) { if (e !== f.e && !e.contains(f.e)) continue; const [u, d] = upDown(f.e); o.push({ f, r: box(m, f.x, f.y - u, f.w, u + d) }); } for (const c of b.childNodes) if (c instanceof El && c.laid && c.cs?.own.display !== 'none') go(c); }; go(p ?? e); return o;
}
let ud: (e: El) => [number, number] = () => [0, 0]; export const setUD = (f: typeof ud) => { ud = f; };
ops.inner = (n: Nd) => { const e = n instanceof Tx ? n.parentNode! : (n as El); if (!live(e)) return new Rect(0, 0, 0, 0); const l = words(e, ud); if (!l.length) return new Rect(0, 0, 0, 0); let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const { r } of l) { a = Math.min(a, r[0]); b = Math.min(b, r[1]); c = Math.max(c, r[2]); d = Math.max(d, r[3]); } for (const x of e.childNodes) if (x instanceof El && x.laid && x.cs?.own.display !== 'none') { const [q, s, t, u] = box(world(x), 0, 0, x.w, x.h); a = Math.min(a, q); b = Math.min(b, s); c = Math.max(c, t); d = Math.max(d, u); } return new Rect(a, b, c - a, d - b); };
void len; void split;
