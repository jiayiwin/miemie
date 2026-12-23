/** 动起来：脚本里的 animate()、样式表里的 animation 和 transition，还有平滑滚动。
 *  每帧算一遍，结果写进元素的 fx，画的时候、量的时候都看那里 */
import { ev, len, num, rgba, solo, split, transform, type Len, type RGBA, type TF } from './css';
import { body, dirt, El, ops, type AnimOpt, type KF } from './dom';
import { ID, isM, step, type Fx, type M } from './geo';
import { frames } from './style';

/* ================= 缓动 ================= */
export type Ease = (p: number) => number;
/** 三次贝塞尔：先由 x 找参数，再取 y */
const bez = (x1: number, y1: number, x2: number, y2: number): Ease => { const f = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t, d = (a: number, b: number, t: number) => 3 * (1 - 3 * b + 3 * a) * t * t + 2 * (3 * b - 6 * a) * t + 3 * a; return (p) => { if (p <= 0 || p >= 1) return p <= 0 ? 0 : 1; let t = p; for (let i = 0; i < 6; i++) { const e = f(x1, x2, t) - p, s = d(x1, x2, t); if (Math.abs(e) < 1e-5 || Math.abs(s) < 1e-6) break; t -= e / s; } if (t < 0 || t > 1 || Math.abs(f(x1, x2, t) - p) > 1e-3) { let a = 0, b = 1; for (let i = 0; i < 24; i++) { t = (a + b) / 2; if (f(x1, x2, t) < p) a = t; else b = t; } } return f(y1, y2, t); }; };
const EASE: Record<string, Ease> = { linear: (p) => p, ease: bez(0.25, 0.1, 0.25, 1), 'ease-in': bez(0.42, 0, 1, 1), 'ease-out': bez(0, 0, 0.58, 1), 'ease-in-out': bez(0.42, 0, 0.58, 1) };
export function ease(s: string): Ease { let f = EASE[s]; if (f) return f; const a = s.slice(s.indexOf('(') + 1, -1).split(',').map(parseFloat); if (s.startsWith('cubic-bezier(')) f = bez(a[0], a[1], a[2], a[3]); else if (s.startsWith('steps(')) { const n = a[0]; f = (p) => Math.min(1, Math.floor(p * n + 1e-6) / n); } else throw new Error('看不懂的缓动：' + s); return (EASE[s] = f); }

/* ================= 两个值之间 ================= */
type Prop = 'transform' | 'opacity' | 'translate' | 'rotate' | 'scale' | 'background-color';
type Val = number | TF[] | M | TF | RGBA | null;
const CAN = new Set<string>(['transform', 'opacity', 'translate', 'rotate', 'scale', 'background-color']);
const read = (k: Prop, s: string | number | undefined): Val => (k === 'opacity' ? (s === undefined ? 1 : +s) : k === 'transform' ? transform(String(s ?? 'none')) : k === 'background-color' ? rgba(String(s ?? 'transparent')) : s === undefined ? null : solo(k, String(s)));
const pc = (l: Len): [number, number] => (typeof l === 'number' ? [0, l] : 'p' in l ? [l.p, l.c] : [0, 0]), mid = (a: Len, b: Len, t: number): Len => { const x = pc(a), y = pc(b), p = x[0] + (y[0] - x[0]) * t, c = x[1] + (y[1] - x[1]) * t; return p ? { p, c } : c; };
const STILL: TF[] = [[0, 0, 0], [1, 1, 1], [2, 0, 0]];
function one(a: TF | null, b: TF | null, t: number): TF | null { if (!a && !b) return null; const k = (a ?? b)![0], x = a ?? STILL[k], y = b ?? STILL[k]; return k === 0 ? [0, mid(x[1], y[1], t), mid(x[2], y[2], t)] : ([k, (x[1] as number) + ((y[1] as number) - (x[1] as number)) * t, (x[2] as number) + ((y[2] as number) - (x[2] as number)) * t] as TF); }
const flat = (l: TF[] | M, e: El): M => { if (isM(l)) return l; let m = ID; for (const t of l) m = step(m, t, e.w, e.h); return m; };
/** 写法一样的逐个插；短的那边补上“不动”；种类对不上的，拆成位移、旋转、缩放、歪斜再插 */
function many(a: TF[] | M, b: TF[] | M, t: number, e: El): TF[] | M {
  if (!isM(a) && !isM(b)) { const n = Math.max(a.length, b.length), o: TF[] = []; for (let i = 0; i < n; i++) { const x = a[i] ?? null, y = b[i] ?? null; if (x && y && x[0] !== y[0]) break; o.push(one(x, y, t)!); } if (o.length === n) return o; }
  const cut = (m: M) => { const s = Math.hypot(m[0], m[1]) || 1e-6, d = m[0] * m[3] - m[1] * m[2]; return [m[4], m[5], Math.atan2(m[1], m[0]), s, (m[0] * m[2] + m[1] * m[3]) / (s * s), d / s]; }, x = cut(flat(a, e)), y = cut(flat(b, e)); let r = y[2] - x[2]; if (r > Math.PI) r -= Math.PI * 2; else if (r < -Math.PI) r += Math.PI * 2; y[2] = x[2] + r; const [X, Y, q, s, k, h] = x.map((v, i) => v + (y[i] - v) * t), c = Math.cos(q), n = Math.sin(q); return [c * s, n * s, c * s * k - n * h, n * s * k + c * h, X, Y];
}
const mix = (k: Prop, a: Val, b: Val, t: number, e: El): Val => (k === 'opacity' ? (a as number) + ((b as number) - (a as number)) * t : k === 'transform' ? many(a as TF[], b as TF[], t, e) : k === 'background-color' ? (() => { const x = a as RGBA, y = b as RGBA, A = Math.max(0, x[3] + (y[3] - x[3]) * t), z = (i: number) => Math.round(A ? (x[i] * x[3] + (y[i] * y[3] - x[i] * x[3]) * t) / A : 0); return [z(0), z(1), z(2), A]; })() : one(a as TF | null, b as TF | null, t));

/* ================= 一条动画 ================= */
/** 一项属性：几个时刻的值。undefined 是没写，用元素本来的 */
interface Track { k: Prop; at: number[]; v: (Val | undefined)[] }
/** 这一帧的时间 */ let T = 0, serial = 0; const live = new Map<El, An[]>();
export class An {
  readonly id = ++serial; /** 还没画过第一帧的，从画第一帧那刻算起 */ t0 = -1; over = false; onfinish: ((ev: { target: An; type: string }) => void) | null = null; oncancel: (() => void) | null = null;
  /** 种类：0 过渡 / 1 样式表里的 / 2 脚本起的。后面的盖住前面的 */
  constructor(readonly e: El, readonly kind: 0 | 1 | 2, readonly tr: Track[], readonly dur: number, readonly delay: number, readonly n: number, readonly alt: boolean, readonly fill: string, /** 管整段的缓动 */ readonly whole: Ease | null, /** 管每两帧之间的 */ readonly seg: Ease | null, readonly name = '') { let l = live.get(e); if (!l) live.set(e, (l = [])); let i = l.length; while (i && l[i - 1].kind > kind) i--; l.splice(i, 0, this); }
  /** 现在走到几分之几；不起作用时回答 null */
  now(): number | null { const x = (this.t0 < 0 ? 0 : T - this.t0) - this.delay, all = this.dur * this.n, both = this.fill === 'both'; if (x < 0) return both || this.fill === 'backwards' ? (this.whole ? this.whole(0) : 0) : null; if (x >= all) { if (!both && this.fill !== 'forwards') return null; const back = this.alt && !(this.n & 1); return back ? 0 : 1; } const i = Math.floor(x / this.dur), p = x / this.dur - i, q = this.alt && i & 1 ? 1 - p : p; return this.whole ? this.whole(q) : q; }
  get past() { return this.t0 >= 0 && T - this.t0 - this.delay >= this.dur * this.n; }
  drop() { const l = live.get(this.e), i = l ? l.indexOf(this) : -1; if (i < 0) return false; l!.splice(i, 1); if (!l!.length) live.delete(this.e); return true; }
  cancel() { this.over = true; if (this.drop()) { fresh(this.e); this.oncancel?.(); } } finish() { this.t0 = T - this.delay - this.dur * this.n; }
  get playState() { return this.over ? 'finished' : 'running'; }
}
function value(a: An, t: Track, p: number): Val { const { at, v } = t; let i = 0; while (i < at.length - 2 && p >= at[i + 1]) i++; const d = at[i + 1] - at[i]; let q = d > 1e-9 ? (p - at[i]) / d : p < at[i] ? 0 : 1; if (a.seg && q > 0 && q < 1) q = a.seg(q); const own = () => read(t.k, a.e.cs?.own[t.k]), x = v[i] === undefined ? own() : v[i]!, y = v[i + 1] === undefined ? own() : v[i + 1]!; return mix(t.k, x, y, q, a.e); }
/** 把 e 身上几条动画叠起来 */
function fresh(e: El) { const l = live.get(e); let f: Record<string, unknown> | null = null; if (l) for (const a of l) { const p = a.now(); if (p === null) continue; f ??= {}; for (const t of a.tr) { const v = value(a, t, p); f[t.k] = t.k === 'opacity' ? Math.max(0, Math.min(1, v as number)) : t.k === 'background-color' ? `rgba(${(v as RGBA).map((x) => +x.toFixed(4)).join()})` : v; } } if (f || e.fx) { e.fx = f as Fx | null; dirt.paint = true; } }
/** 头尾没写的补上 */
function track(k: Prop, l: [number, Val][]): Track { const at = l.map((x) => x[0]), v: (Val | undefined)[] = l.map((x) => x[1]); if (at[0] > 0) { at.unshift(0); v.unshift(undefined); } if (at[at.length - 1] < 1) { at.push(1); v.push(undefined); } if (at.length < 2) { at.push(1); v.push(v[0]); } return { k, at, v }; }

/* ---- 脚本 ---- */
ops.animate = (e, k: KF[], o: AnimOpt) => {
  const n = k.length, at = k.map((f, i) => f.offset ?? (i === 0 && n > 1 ? 0 : i === n - 1 ? 1 : NaN)); for (let i = 1; i < n; i++) if (isNaN(at[i])) { let j = i; while (isNaN(at[j])) j++; const a = at[i - 1], d = (at[j] - a) / (j - i + 1); for (let q = i; q < j; q++) at[q] = a + d * (q - i + 1); }
  const by = new Map<Prop, [number, Val][]>(); k.forEach((f, i) => { for (const p in f) if (CAN.has(p) && f[p] !== undefined) { const l = by.get(p as Prop) ?? []; l.push([at[i], read(p as Prop, f[p])]); by.set(p as Prop, l); } });
  const a = new An(e, 2, [...by].map(([p, l]) => track(p, l)), Math.max(0.001, o.duration ?? 0), o.delay ?? 0, 1, false, o.fill ?? 'none', ease(o.easing ?? 'linear'), null); fresh(e); return a;
};
ops.anims = (e, sub) => { const o: An[] = []; for (const [x, l] of live) if (x === e || (sub && e.contains(x))) for (const a of l) if (a.kind !== 1) o.push(a); return o; };

/* ---- 过渡 ---- */
interface Way { k: string; d: number; w: number; e: Ease } const ways = new Map<string, Way[]>();
const plan = (s: string): Way[] => { let l = ways.get(s); if (!l) { l = split(s, ',').map((t) => { const p = split(t, ' '), q = p.filter((x) => /^[\d.]+m?s$/.test(x)).map((x) => num(x)); return { k: p[0], d: q[0] ?? 0, w: q[1] ?? 0, e: ease(p.find((x) => /^(ease|linear|cubic|steps)/.test(x)) ?? 'ease') }; }); ways.set(s, l); } return l; };
const alike = (a: Val, b: Val) => a === b || JSON.stringify(a) === JSON.stringify(b);
function glide(e: El, k: Prop, old: string | undefined, now: string | undefined) {
  const run = live.get(e)?.find((a) => a.kind === 0 && a.tr[0].k === k), s = e.cs?.own.transition, w = s ? plan(s).find((x) => x.k === k || x.k === 'all') : undefined; if (!run && !w) return; const p = run?.now(), was = run && p !== null && p !== undefined ? value(run, run.tr[0], p) : read(k, old), to = read(k, now); if (run) { if (alike(run.tr[0].v[1] as Val, to)) return; run.drop(); }
  if (w && w.d > 0 && e.drawn === dirt.turn && !alike(was, to)) new An(e, 0, [{ k, at: [0, 1], v: [was, to] }], w.d, w.w, 1, false, 'backwards', w.e, null); fresh(e);
}
/* ---- 样式表里的 ---- */
function play(e: El, s: string | undefined) {
  const want = s && s !== 'none' ? split(s, ',') : [], names = want.map((t) => split(t, ' ').find((x) => x in frames)); for (const a of (live.get(e) ?? []).slice()) if (a.kind === 1 && !names.includes(a.name)) a.drop();
  want.forEach((t, i) => {
    const name = names[i]; if (!name || live.get(e)?.some((a) => a.kind === 1 && a.name === name)) return; const p = split(t, ' '), q = p.filter((x) => /^[\d.]+m?s$/.test(x)).map((x) => num(x)), by = new Map<Prop, [number, Val][]>(); for (const [at, d] of frames[name]) for (const k in d) if (CAN.has(k)) { const l = by.get(k as Prop) ?? []; l.push([at, read(k as Prop, d[k])]); by.set(k as Prop, l); }
    new An(e, 1, [...by].map(([k, l]) => track(k, l)), q[0] || 1, q[1] ?? 0, p.includes('infinite') ? Infinity : +(p.find((x) => /^\d+(\.\d+)?$/.test(x)) ?? 1), p.includes('alternate'), p.find((x) => /^(both|forwards|backwards)$/.test(x)) ?? 'none', null, ease(p.find((x) => /^(ease|linear|cubic|steps)/.test(x)) ?? 'ease'), name);
  }); fresh(e);
}
ops.moved = (e, k, old, now) => { if (k === 'animation') play(e, now); else if (CAN.has(k)) glide(e, k as Prop, old, now); };
/** 从树上拿走了：样式起的都停；脚本起的让它走完，等它收尾的代码还在等 */
ops.gone = (e) => { for (const [x, l] of [...live]) if (e.contains(x) || (x.host && e.contains(x.host))) for (const a of l.slice()) if (a.kind !== 2) { a.drop(); if (a.kind === 1) { const h = x.host ?? x; h.cs = null; h.bef = h.aft = null; } x.fx = null; } };

/* ================= 平滑滚动 ================= */
const rolls = new Map<El, { x: number; y: number; X: number; Y: number; t: number }>(); const soft = ease('cubic-bezier(.2,.7,.3,1)');
ops.glide = (e, X, Y) => { rolls.set(e, { x: e.scrollL, y: e.scrollT, X, Y, t: T }); }; /** 手指按上去就停 */ export const halt = (e: El) => rolls.delete(e);

/* ================= 每帧 ================= */
/** 露在外面才值得算 */
const out = (e: El) => { for (let p: El | null = e; p; p = p.parentNode ?? p.host) { const o = p.cs?.own; if (!o || o.display === 'none' || (o.opacity !== undefined && +o.opacity === 0 && !p.fx)) return false; if (p === body) return true; } return false; };
/** 每帧开头叫一次，t 是这一帧的时间（毫秒） */
export function tick(t: number) {
  T = t; const done: An[] = [];
  for (const [e, l] of [...live]) { let on = false; for (const a of l.slice()) { if (a.t0 < 0) a.t0 = t; if (a.over || !a.past) { if (!a.over) on = true; continue; } a.over = on = true; done.push(a); if (a.fill !== 'forwards' && a.fill !== 'both') a.drop(); else if (!e.isConnected && a.kind === 2) a.drop(); } if (on && (e.fx || out(e))) fresh(e); }
  for (const a of done) if (a.onfinish) try { a.onfinish({ target: a, type: 'finish' }); } catch (x) { console.error(x); }
  for (const [e, r] of rolls) { const p = Math.min(1, (t - r.t) / 320), k = soft(p); e.roll(r.x + (r.X - r.x) * k, r.y + (r.Y - r.y) * k); if (p >= 1) rolls.delete(e); }
}
/** 正动着几条，查漏用 */ export const busy = () => { let n = 0; for (const l of live.values()) n += l.length; return n; };
void ev; void len;
