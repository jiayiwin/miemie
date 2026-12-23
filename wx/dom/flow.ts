/** 样式往下传，再把每个盒子摆好：块、行内、弹性、网格、绝对定位。
 *  只求跟浏览器在这份样式表上排得一样，不是通用的排版引擎。盒子一律按边框算大小（样式表就是这么写的） */
import { win } from '../env';
import { ev, len, pct, split, call, type Len } from './css';
import { ATOM, body, dirt, El, HTMLInputElement, INLINE, ops, positioned, Tx, type Frag, type Nd } from './dom';
import { adv, textW, upDown } from './font';
import { setUD } from './geo';
import { cascade, select, type Bag, type CS } from './style';

/* ================= 样式 ================= */
const LAY = new Set('display position left right top bottom width height min-width min-height max-width max-height margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left row-gap column-gap flex-direction flex-grow flex-shrink flex-basis justify-content align-items align-self align-content justify-items justify-self grid-template-columns grid-template-rows grid-column grid-row aspect-ratio border-left-width overflow-x overflow-y vertical-align content'.split(' ')), OUT = new Set(['display', 'position', 'z-index']);
const TEXT = ['fs', 'ff', 'lh', 'ls', 'ta', 'ws', 'wb', 'ow', 'tw'] as const, EMPTY: Bag = {};
/** 换上新算好的样式，看看动了哪些 */
function wear(e: El, cs: CS) {
  const was = e.cs; e.cs = cs; if (!was) { if (cs.own.animation) ops.moved(e, 'animation', undefined, cs.own.animation); e.relay(); dirt.order = true; if (e.parentNode) e.parentNode.ord = null; return; } const a = was.own, b = cs.own; let lay = was.inh !== cs.inh && TEXT.some((k) => was.inh[k] !== cs.inh[k]), out = false;
  for (const k in b) if (a[k] !== b[k]) { if (LAY.has(k)) lay = true; if (OUT.has(k)) out = true; ops.moved(e, k, a[k], b[k]); } for (const k in a) if (!(k in b)) { if (LAY.has(k)) lay = true; if (OUT.has(k)) out = true; ops.moved(e, k, a[k], undefined); }
  if (out) { const p = e.host && !e.parentNode ? e.host : e.parentNode; if (p) { p.flow = null; p.ord = null; p.relay(); } dirt.order = true; } if (lay) e.relay(); dirt.paint = true;
}
const shown = (e: El) => e.cs!.own.display !== 'none';
function compute(e: El, lv: number): number {
  const L = Math.max(e.sd, lv); e.sd = 0; if (!L) return 0; if (L >= 2 || !e.hit) e.hit = select(e); const was = e.cs, cs = cascade(e.hit.n, e.inl, e.parentNode?.cs ?? null, was), o = cs.own;
  o.display ??= e.attr.has('hidden') ? 'none' : INLINE.has(e.tag) ? 'inline' : ATOM.has(e.tag) ? 'inline-block' : 'block'; wear(e, cs);
  for (const k of ['b', 'a'] as const) { const l = e.hit[k], n = k === 'b' ? 'bef' : 'aft', old = e[n], c = l ? cascade(l, null, cs, old?.cs ?? null) : null; if (c?.own.content) { c.own.display ??= 'inline'; if (old) wear(old, c); else { const p = (e[n] = new El('i')); p.host = e; p.sd = 0; e.flow = null; e.ord = null; wear(p, c); } } else if (old) { e[n] = null; e.flow = null; e.ord = null; e.relay(); dirt.order = true; } }
  return L === 3 ? 3 : !was || was.inh !== cs.inh || was.v !== cs.v ? 1 : 0;
}
function pass(e: El, lv: number) {
  let d = compute(e, lv); if (!shown(e)) { if (d > e.owe) e.owe = d; return; } if (d && e.flow) for (const c of e.flow) if (c.tag === '#') { const was = c.cs!; c.cs = { own: was.own, inh: e.cs!.inh, v: e.cs!.v }; if (was.inh !== c.cs.inh) c.mm = null; }
  d = Math.max(d, e.owe); e.owe = 0; const s = e.sub; e.sub = false; if (d || s) for (const c of e.childNodes) if (c instanceof El && (d || c.sd || c.sub || c.owe)) pass(c, d);
}
/** 藏着的元素平时不算，有人问才顺着往下算到它 */
function ensure(e: El) {
  const path: El[] = []; for (let p: El | null = e; p; p = p.parentNode) path.unshift(p); if (path[0] !== body) return;
  for (let i = 0; i < path.length; i++) { const a = path[i]; if (a.sd || !a.cs) { const d = compute(a, a.sd || 3); if (d > a.owe) a.owe = d; for (let p = a.parentNode; p; p = p.parentNode) p.sub = true; } if (a.owe && i + 1 < path.length) { for (const c of a.childNodes) if (c instanceof El && c.sd < a.owe) c.sd = a.owe; a.owe = 0; a.sub = true; } }
}

/* ================= 量一条属性 ================= */
setUD((e) => upDown(e.cs!.inh.fs, e.cs!.inh.ff));
const inhOf = (e: El) => e.cs!.inh, own = (e: El) => e.cs!.own;
/** 读长度。没写、auto、none，或者百分比没得参照：回答 NaN */
function px(e: El, k: string, base: number): number { const s = own(e)[k]; if (s === undefined || s === 'auto' || s === 'none' || s === 'max-content') return NaN; const l: Len = len(s, inhOf(e).fs); return typeof l === 'number' ? l : isNaN(base) && pct(l) ? NaN : ev(l, base); }
const z = (e: El, k: string, base: number) => { const v = px(e, k, base); return isNaN(v) ? 0 : v; }, n0 = (v: number) => (isNaN(v) ? 0 : v);
interface Mar { t: number; r: number; b: number; l: number }
/** 外边距：auto 是 NaN，没写是 0 */
const margins = (e: El, w: number): Mar => { const o = own(e), m = (k: string) => (o[k] === 'auto' ? NaN : z(e, k, w)); return { t: m('margin-top'), r: m('margin-right'), b: m('margin-bottom'), l: m('margin-left') }; };
const edges = (e: El, w: number) => { e.pt = z(e, 'padding-top', w); e.pr = z(e, 'padding-right', w); e.pb = z(e, 'padding-bottom', w); e.pl = z(e, 'padding-left', w) + z(e, 'border-left-width', w); };
const ratio = (e: El) => { const s = own(e)['aspect-ratio']; if (!s || s === 'auto') return NaN; const [a, b] = s.split('/'); return +a / +(b ?? 1); };
/** 画布、图片天生多大 */
export interface Sized { iw: number; ih: number }
const natural = (e: El): [number, number] | null => { const s = e as unknown as Partial<Sized>; return s.iw !== undefined ? [s.iw, s.ih!] : null; };
const isAtom = (e: El) => !!natural(e) || e instanceof HTMLInputElement;
const capW = (e: El, w: number, base: number) => { const a = px(e, 'max-width', base), b = px(e, 'min-width', base); if (!isNaN(a)) w = Math.min(w, a); if (!isNaN(b)) w = Math.max(w, b); return Math.max(w, e.pl + e.pr); };
const capH = (e: El, h: number, base: number) => { const a = px(e, 'max-height', base), b = px(e, 'min-height', base); if (!isNaN(a)) h = Math.min(h, a); if (!isNaN(b)) h = Math.max(h, b); return Math.max(h, e.pt + e.pb); };
/** 写明了的宽；由高和宽高比推得出的也算 */
function specW(e: El, bw: number, bh: number): number {
  if (own(e).width === 'max-content') return mm(e)[1]; const w = px(e, 'width', bw); if (!isNaN(w)) return w; const h = px(e, 'height', bh), n = natural(e), r = n && n[1] ? n[0] / n[1] : ratio(e); if (!isNaN(h) && !isNaN(r)) return capH(e, h, bh) * r; return n ? n[0] : e instanceof HTMLInputElement ? 150 : NaN;
}
function specH(e: El, bh: number, w: number): number { const h = px(e, 'height', bh); if (!isNaN(h)) return h; const r = ratio(e); if (!isNaN(r)) return w / r; const n = natural(e); return n ? (n[0] ? (w * n[1]) / n[0] : n[1]) : NaN; }

/* ================= 孩子分两拨：排着的、绝对定位的 ================= */
const kind = (e: El): 'flex' | 'grid' | 'block' => { const d = own(e).display; return d === 'flex' || d === 'inline-flex' ? 'flex' : d === 'grid' ? 'grid' : 'block'; };
/** 自己能滚的：最窄可以是 0 */
const scroller = (e: El) => (own(e)['overflow-x'] ?? 'visible') !== 'visible';
const abs = (e: El) => own(e).position === 'absolute', inl = (e: El) => own(e).display.startsWith('inline');
/** 裸着的字放进弹性盒、网格里，要自己成一块 */
const wrap = (e: El, l: Nd[]) => { const a = new El('#'); a.host = e; a.sd = 0; a.childNodes = l; a.cs = { own: { display: 'block' }, inh: e.cs!.inh, v: e.cs!.v }; return a; };
const blank = (c: Nd) => c instanceof Tx && !/\S/.test(c.d);
function flowOf(e: El): El[] {
  if (e.flow) return e.flow; const o: El[] = [], k = kind(e); e.outs = []; const all: Nd[] = [...(e.bef ? [e.bef] : []), ...e.childNodes, ...(e.aft ? [e.aft] : [])], live = all.filter((c) => { if (c instanceof El) { if (!c.cs || !shown(c)) return false; if (abs(c)) { e.outs.push(c); return false; } } return true; });
  const line = (c: Nd) => c instanceof Tx || inl(c as El); e.isInline = false;
  if (k !== 'block') for (const c of live) { if (c instanceof El) o.push(c); else if (!blank(c)) o.push(wrap(e, [c])); }
  else if (live.some((c) => line(c) && !blank(c))) { if (live.every(line)) e.isInline = true; else { let run: Nd[] = []; const end = () => { if (run.some((c) => !blank(c))) o.push(wrap(e, run)); run = []; }; for (const c of live) if (line(c)) run.push(c); else { end(); o.push(c as El); } end(); } } else for (const c of live) if (c instanceof El) o.push(c);
  return (e.flow = o);
}

/* ================= 不受拘束时想要多宽 ================= */
const out = (c: El): [number, number] => { const m = margins(c, 0), a = mm(c), k = n0(m.l) + n0(m.r); return [a[0] + k, a[1] + k]; };
/** [最窄, 最宽]，连内边距，不连外边距 */
function mm(e: El): [number, number] {
  if (e.mm) return e.mm; edges(e, 0); let r: [number, number]; const o = own(e), w = o.width === 'max-content' ? NaN : px(e, 'width', NaN), h = px(e, 'height', NaN), q = ratio(e), n = natural(e);
  if (!isNaN(w)) r = [w, w]; else if (!isNaN(h) && !isNaN(q)) r = [h * q, h * q]; else if (n) { const x = !isNaN(h) && n[1] ? (h * n[0]) / n[1] : n[0]; r = o.width ? [0, x] : [x, x]; } else if (e instanceof HTMLInputElement) r = [0, 150]; else { const c = inner(e), p = e.pl + e.pr; r = [c[0] + p, c[1] + p]; }
  return (e.mm = [capW(e, r[0], NaN), capW(e, r[1], NaN)]);
}
function inner(e: El): [number, number] {
  const F = flowOf(e), k = kind(e); if (e.isInline) return lineMM(e); let a = 0, b = 0;
  if (k === 'flex' && !(own(e)['flex-direction'] ?? '').startsWith('column')) { const g = z(e, 'column-gap', 0) * Math.max(0, F.length - 1); for (const c of F) { let [x, y] = out(c); const fb = px(c, 'flex-basis', NaN); if (!isNaN(fb) && fb > 0) x = y = fb; a += x; b += y; } return [a + g, b + g]; }
  if (k === 'grid') { const t = place(e, F, NaN), g = z(e, 'column-gap', 0) * Math.max(0, t.cols.length - 1); const s = tracks(t, F, NaN, 0); for (let i = 0; i < t.cols.length; i++) { a += s.lo[i]; b += s.hi[i]; } return [a + g, b + g]; }
  for (const c of F) { const [x, y] = out(c); a = Math.max(a, x); b = Math.max(b, y); } return [a, b];
}

/* ================= 摆一个盒子 ================= */
let outq = new Set<El>();
/** W 是边框盒的宽，H 是边框盒的高（NaN 就按内容来）。调用前内边距已经算好 */
function lay(e: El, W: number, H: number, bh = NaN) {
  e.laid = true; dirt.lay.delete(e); e.w = W; const cw = Math.max(0, W - e.pl - e.pr), ph = e.pt + e.pb, base = positioned(e) || e === body, was = outq; if (base) outq = new Set(); e.frags = null; e.bl = e.bz = null; const F = isAtom(e) ? (e.flow = []) : flowOf(e);
  const lo = capH(e, 0, bh) - ph, hi = capH(e, 1e7, bh) - ph, ch = isNaN(H) ? NaN : Math.max(0, H - ph), fit = (n: number) => (isNaN(ch) ? Math.min(hi, Math.max(lo, n)) : ch); let need = 0;
  if (isAtom(e)) need = e instanceof HTMLInputElement ? lineH(e) : 0; else if (e.isInline) need = lines(e, cw, ch); else { const k = kind(e); need = k === 'flex' ? flex(e, F, cw, ch, fit) : k === 'grid' ? grid(e, F, cw, ch, fit) : block(e, F, cw, ch); }
  e.h = isNaN(H) ? fit(need) + ph : H;
  let R = 0; for (const c of F) R = Math.max(R, c.x + c.w + Math.max(0, n0(margins(c, cw).r))); e.sw = Math.max(W, R + e.pr); e.sh = Math.max(e.h, need + ph); e.scrollL = Math.min(e.scrollL, e.sw - e.w); e.scrollT = Math.min(e.scrollT, e.sh - e.h);
  for (const c of e.outs) outq.add(c); if (base) { const l = outq; outq = was; for (const c of l) absol(c, e); }
}
/** 收得多紧就多紧 */
const shrink = (e: El, room: number) => { const [a, b] = mm(e); return Math.min(Math.max(a, room), b); };

/** 绝对定位：参照盒子 b 的内边距盒 */
function absol(e: El, b: El) {
  e.cb = b; const bx = z(b, 'border-left-width', 0), CW = b.w - bx, CH = b.h; edges(e, CW); const m = margins(e, CW), l = px(e, 'left', CW), r = px(e, 'right', CW), t = px(e, 'top', CH), d = px(e, 'bottom', CH); let W = specW(e, CW, CH), px0 = 0, py0 = 0; for (let p = e.host && !e.parentNode ? e.host : e.parentNode; p && p !== b; p = p.host && !p.parentNode ? p.host : p.parentNode) { px0 += p.x; py0 += p.y; }
  if (isNaN(W)) W = !isNaN(l) && !isNaN(r) ? CW - l - r - n0(m.l) - n0(m.r) : shrink(e, CW - (isNaN(l) && isNaN(r) ? px0 + e.sx - bx : n0(l) + n0(r)) - n0(m.l) - n0(m.r)); W = capW(e, W, CW);
  let H = specH(e, CH, W); if (isNaN(H) && !isNaN(t) && !isNaN(d)) H = CH - t - d - n0(m.t) - n0(m.b); lay(e, W, isNaN(H) ? NaN : capH(e, H, CH), CH);
  const at = (a: number, z1: number, m1: number, m2: number, size: number, room: number, still: number) => { if (!isNaN(a) && !isNaN(z1) && (isNaN(m1) || isNaN(m2))) { const f = room - a - z1 - size - n0(m1) - n0(m2); return a + (isNaN(m1) ? (isNaN(m2) ? Math.max(0, f) / 2 : f) : m1); } return !isNaN(a) ? a + n0(m1) : !isNaN(z1) ? room - z1 - n0(m2) - size : still + n0(m1); };
  e.x = at(l, r, m.l, m.r, e.w, CW, px0 + e.sx - bx) + bx - px0; e.y = at(t, d, m.t, m.b, e.h, CH, py0 + e.sy) - py0;
}

function block(e: El, F: El[], cw: number, ch: number): number {
  let y = 0, last = 0; const spot = () => { for (const c of e.outs) { c.sx = e.pl; c.sy = e.pt; } };
  F.forEach((c, i) => { edges(c, cw); const m = margins(c, cw); let W = specW(c, cw, ch); if (isNaN(W)) W = cw - n0(m.l) - n0(m.r); W = capW(c, W, cw); const H = specH(c, ch, W); lay(c, W, isNaN(H) ? NaN : capH(c, H, ch), ch); const a = n0(m.t); y += i ? Math.max(last, a, 0) + Math.min(last, a, 0) : a; const f = Math.max(0, cw - c.w - n0(m.l) - n0(m.r)); c.x = e.pl + (isNaN(m.l) ? (isNaN(m.r) ? f / 2 : f) : m.l); c.y = e.pt + y; y += c.h; last = n0(m.b); if (e.bl === null && c.bl !== null) e.bl = c.y + c.bl; if (c.bz !== null) e.bz = c.y + c.bz; });
  spot(); return y + last;
}

/* ================= 弹性 ================= */
function flex(e: El, F: El[], cw: number, ch: number, fit: (n: number) => number): number {
  const o = own(e), col = (o['flex-direction'] ?? '').startsWith('column'), gap = z(e, col ? 'row-gap' : 'column-gap', cw), J = o['justify-content'] ?? 'flex-start', A = o['align-items'] ?? 'stretch', al = (c: El) => own(c)['align-self'] ?? A, n = F.length, gaps = gap * Math.max(0, n - 1), M = F.map((c) => { edges(c, cw); return margins(c, cw); });
  const spread = (free: number): [number, number] => (J === 'center' ? [free / 2, 0] : J === 'flex-end' ? [free, 0] : J === 'space-between' ? (n > 1 && free > 0 ? [0, free / (n - 1)] : [0, 0]) : [0, 0]);
  for (const c of e.outs) { c.sx = e.pl + (col ? 0 : J === 'center' ? (cw - 0) / 2 : 0); c.sy = e.pt; }
  if (!col) {
    const base = F.map((c) => { const b = px(c, 'flex-basis', cw); if (!isNaN(b)) return Math.max(b, c.pl + c.pr); const w = specW(c, cw, ch); return isNaN(w) ? mm(c)[1] : w; }), lo = F.map((c) => { const b = px(c, 'min-width', cw); if (!isNaN(b)) return Math.max(b, c.pl + c.pr); if (scroller(c)) return 0; const s = specW(c, cw, ch), k = mm(c)[0]; return isNaN(s) ? k : Math.min(s, isAtom(c) ? s : k); }), hi = F.map((c) => { const b = px(c, 'max-width', cw); return isNaN(b) ? Infinity : b; });
    const cap = (v: number, i: number) => Math.max(lo[i], Math.min(hi[i], v)), W = base.map(cap), out = M.reduce((s, m) => s + n0(m.l) + n0(m.r), 0) + gaps, grow = W.reduce((a, b) => a + b, 0) + out < cw, fz = F.map((c, i) => { const f = z(c, grow ? 'flex-grow' : 'flex-shrink', 0); return (own(c)[grow ? 'flex-grow' : 'flex-shrink'] === undefined ? (grow ? 0 : 1) : f) === 0 || (grow ? base[i] > W[i] : base[i] < W[i]); }), fac = F.map((c, i) => { const s = own(c)[grow ? 'flex-grow' : 'flex-shrink'], f = s === undefined ? (grow ? 0 : 1) : +s; return grow ? f : f * Math.max(0, base[i] - c.pl - c.pr); });
    for (let it = 0; it <= n; it++) { const live = F.map((_, i) => i).filter((i) => !fz[i]); if (!live.length) break; let free = cw - out; F.forEach((_, i) => { free -= fz[i] ? W[i] : base[i]; }); const sum = live.reduce((s, i) => s + fac[i], 0), raw = sum && grow && sum < 1 ? free * sum : free, v = live.map((i) => base[i] + (sum ? (raw * fac[i]) / sum : 0)), c2 = live.map((i, k) => cap(v[k], i)), over = c2.reduce((s, x, k) => s + x - v[k], 0); live.forEach((i, k) => { W[i] = c2[k]; if (Math.abs(over) < 1e-6 || (over > 0 ? c2[k] > v[k] : c2[k] < v[k])) fz[i] = true; }); }
    let up = 0, down = 0, tall = 0; const bl = (c: El) => c.bl ?? c.h, Hs = F.map((c, i) => { const h = specH(c, ch, W[i]); lay(c, W[i], isNaN(h) ? NaN : capH(c, h, ch), ch); return h; }); F.forEach((c, i) => { const t = n0(M[i].t), b = n0(M[i].b); if (al(c) === 'baseline') { up = Math.max(up, t + bl(c)); down = Math.max(down, c.h - bl(c) + b); } else tall = Math.max(tall, t + c.h + b); }); const nat = Math.max(tall, up + down), H = fit(nat);
    F.forEach((c, i) => { const m = M[i]; if (al(c) === 'stretch' && isNaN(Hs[i]) && !isNaN(m.t) && !isNaN(m.b)) { const h = capH(c, H - m.t - m.b, ch); if (Math.abs(h - c.h) > 0.01) lay(c, c.w, h, ch); } });
    let free = cw - out; for (const w of W) free -= w; const autos = M.reduce((s, m) => s + (isNaN(m.l) ? 1 : 0) + (isNaN(m.r) ? 1 : 0), 0), each = autos && free > 0 ? free / autos : 0; let [x, sp] = autos ? [0, 0] : spread(free);
    F.forEach((c, i) => { const m = M[i], t = n0(m.t), b = n0(m.b), a = al(c), f = H - c.h - t - b; x += isNaN(m.l) ? each : m.l; c.x = e.pl + x; x += c.w + (isNaN(m.r) ? each : m.r) + gap + sp; c.y = e.pt + (isNaN(m.t) || isNaN(m.b) ? (isNaN(m.t) ? (isNaN(m.b) ? f / 2 : f) : t) : a === 'center' ? t + f / 2 : a === 'flex-end' || a === 'end' ? t + f : a === 'baseline' ? up - bl(c) : t); });
    const lead = F.find((c) => al(c) === 'baseline') ?? F[0]; if (lead) e.bl = e.bz = lead.y + (lead.bl ?? lead.h); return nat;
  }
  F.forEach((c, i) => { const m = M[i], room = cw - n0(m.l) - n0(m.r); let W = specW(c, cw, ch); if (isNaN(W)) W = al(c) === 'stretch' && !isNaN(m.l) && !isNaN(m.r) ? room : shrink(c, room); W = capW(c, W, cw); const b = px(c, 'flex-basis', ch), h = isNaN(b) ? specH(c, ch, W) : NaN; lay(c, W, isNaN(h) ? NaN : capH(c, h, ch), ch); });
  let sum = gaps; F.forEach((c, i) => (sum += c.h + n0(M[i].t) + n0(M[i].b))); const H = fit(sum); let free = H - sum; const g = F.map((c) => +(own(c)['flex-grow'] ?? 0)), G = g.reduce((a, b) => a + b, 0); if (free > 0.01 && G) { F.forEach((c, i) => { if (g[i]) lay(c, c.w, c.h + (free * g[i]) / G, ch); }); free = 0; }
  const autos = M.reduce((s, m) => s + (isNaN(m.t) ? 1 : 0) + (isNaN(m.b) ? 1 : 0), 0), each = autos && free > 0 ? free / autos : 0; let [y, sp] = autos ? [0, 0] : spread(free);
  F.forEach((c, i) => { const m = M[i], l = n0(m.l), f = cw - c.w - l - n0(m.r), a = al(c); y += isNaN(m.t) ? each : m.t; c.y = e.pt + y; y += c.h + (isNaN(m.b) ? each : m.b) + gap + sp; c.x = e.pl + (isNaN(m.l) || isNaN(m.r) ? (isNaN(m.l) ? (isNaN(m.r) ? f / 2 : f) : l) : a === 'center' ? l + f / 2 : a === 'flex-end' || a === 'end' ? l + f : l); });
  if (F[0]) e.bl = F[0].y + (F[0].bl ?? F[0].h); const la = F[n - 1]; if (la) e.bz = la.y + (la.bz ?? la.h); return sum;
}

/* ================= 网格 ================= */
interface Track { min: number | 'auto'; max: number | 'auto'; fr: number }
interface Plan { cols: Track[]; rows: Track[]; at: { c: number; r: number; cs: number; rs: number }[]; gx: number }
const one = (s: string, e: El): Track => { const f = /^([\d.]+)fr$/.exec(s); if (f) return { min: 'auto', max: 'auto', fr: +f[1] }; const c = call(s); if (c?.[0] === 'minmax') { const [a, b] = split(c[1], ',').map((x) => one(x, e)); return { min: a.min, max: b.max, fr: b.fr }; } if (s === 'auto') return { min: 'auto', max: 'auto', fr: 0 }; const v = len(s, inhOf(e).fs) as number; return { min: v, max: v, fr: 0 }; };
function template(e: El, k: string, room: number, gap: number): Track[] {
  const s = own(e)[k]; if (!s || s === 'none') return []; return split(s, ' ').flatMap((t) => { const c = call(t); if (c?.[0] !== 'repeat') return [one(t, e)]; const [n, body1] = split(c[1], ','), l = split(body1, ' ').map((x) => one(x, e)); let k1 = +n; if (n === 'auto-fill') { const w = l.reduce((a, x) => a + (typeof x.min === 'number' ? x.min : 0), 0) + gap * l.length; k1 = isNaN(room) ? 1 : Math.max(1, Math.floor((room + gap) / w)); } return Array.from({ length: k1 }, () => l).flat(); });
}
const span = (s: string | undefined): [number, number] | null => { if (!s || s === 'auto') return null; const [a, b] = s.split('/').map((x) => parseInt(x, 10)); return [a - 1, b ? b - a : 1]; };
/** 谁占哪几格 */
function place(e: El, F: El[], room: number): Plan {
  const gx = z(e, 'column-gap', 0), cols = template(e, 'grid-template-columns', room, gx), rows = template(e, 'grid-template-rows', NaN, 0), at: Plan['at'] = [], used = new Set<string>(), sp = F.map((c) => [span(own(c)['grid-column']), span(own(c)['grid-row'])] as const); let N = Math.max(1, cols.length); for (const [c] of sp) if (c) N = Math.max(N, c[0] + c[1]);
  const free = (c: number, r: number, cs: number, rs: number) => { for (let i = 0; i < cs; i++) for (let j = 0; j < rs; j++) if (used.has(c + i + ',' + (r + j))) return false; return true; }, take = (k: number, c: number, r: number, cs: number, rs: number) => { for (let i = 0; i < cs; i++) for (let j = 0; j < rs; j++) used.add(c + i + ',' + (r + j)); at[k] = { c, r, cs, rs }; };
  F.forEach((_, k) => { const [c, r] = sp[k]; if (c && r) take(k, c[0], r[0], c[1], r[1]); }); F.forEach((_, k) => { const [c, r] = sp[k]; if (!c && r) { let i = 0; while (!free(i, r[0], 1, r[1])) i++; take(k, i, r[0], 1, r[1]); N = Math.max(N, i + 1); } });
  let cr = 0, cc = 0; F.forEach((_, k) => { const [c, r] = sp[k]; if (r) return; if (c) { if (c[0] < cc) cr++; cc = c[0]; while (!free(cc, cr, c[1], 1)) cr++; take(k, cc, cr, c[1], 1); cc += c[1]; } else { while (cc >= N || !free(cc, cr, 1, 1)) { cc++; if (cc >= N) { cc = 0; cr++; } } take(k, cc, cr, 1, 1); cc++; } });
  const R = at.reduce((m, a) => Math.max(m, a.r + a.rs), rows.length), au = (): Track => ({ min: 'auto', max: 'auto', fr: 0 }); while (cols.length < N) cols.push(au()); while (rows.length < R) rows.push(au()); return { cols, rows, at, gx };
}
/** 每一列多宽：lo 最窄、hi 最宽、w 分到手的 */
function tracks(t: Plan, F: El[], room: number, gap: number, stretch = true): { lo: number[]; hi: number[]; w: number[] } {
  const n = t.cols.length, lo = t.cols.map((c) => (typeof c.min === 'number' ? c.min : 0)), hi = t.cols.map((c) => (typeof c.max === 'number' ? c.max : 0)), auto = (i: number) => t.cols[i].min === 'auto' || (t.cols[i].max === 'auto' && !t.cols[i].fr);
  F.forEach((c, k) => { const a = t.at[k]; if (a.cs > 1 || !auto(a.c)) return; const [x0, y] = out(c), x = scroller(c) ? 0 : x0, T = t.cols[a.c]; if (T.min === 'auto') lo[a.c] = Math.max(lo[a.c], x); if (T.max === 'auto') hi[a.c] = Math.max(hi[a.c], y); });
  F.forEach((c, k) => { const a = t.at[k]; if (a.cs < 2) return; const l = Array.from({ length: a.cs }, (_, i) => a.c + i); if (l.some((i) => t.cols[i].fr)) return; const g = l.filter(auto), [x0, y] = out(c), x = scroller(c) ? 0 : x0, gg = gap * (a.cs - 1), sum = (v: number[]) => l.reduce((s, i) => s + v[i], 0) + gg; if (!g.length) return; const dx = x - sum(lo), dy = y - sum(hi.map((h, i) => Math.max(h, lo[i]))); if (dx > 0) for (const i of g) lo[i] += dx / g.length; if (dy > 0) for (const i of g) hi[i] = Math.max(hi[i], lo[i]) + dy / g.length; });
  for (let i = 0; i < n; i++) hi[i] = Math.max(hi[i], lo[i]); const w = lo.slice(); if (isNaN(room)) return { lo, hi, w: hi }; const g = gap * (n - 1), fr = t.cols.reduce((s, c) => s + c.fr, 0); let left = room - g - w.reduce((a, b) => a + b, 0);
  let live = t.cols.map((_, i) => i).filter((i) => !t.cols[i].fr && hi[i] > w[i]); while (left > 0.01 && live.length) { const d = left / live.length; for (const i of live) { const k = Math.min(d, hi[i] - w[i]); w[i] += k; left -= k; } live = live.filter((i) => hi[i] - w[i] > 0.01); }
  if (fr) { let set = t.cols.map((_, i) => i).filter((i) => t.cols[i].fr); for (;;) { const rest = room - g - t.cols.reduce((s, _, i) => s + (set.includes(i) ? 0 : w[i]), 0), f = set.reduce((s, i) => s + t.cols[i].fr, 0), u = Math.max(0, rest) / Math.max(1, f), bad = set.filter((i) => lo[i] > u * t.cols[i].fr + 0.001); if (!bad.length) { for (const i of set) w[i] = u * t.cols[i].fr; break; } set = set.filter((i) => !bad.includes(i)); if (!set.length) break; } } else if (stretch && left > 0) { const a = t.cols.map((_, i) => i).filter((i) => t.cols[i].max === 'auto'); for (const i of a) w[i] += left / a.length; }
  return { lo, hi, w };
}
function grid(e: El, F: El[], cw: number, ch: number, fit: (n: number) => number): number {
  const o = own(e), t = place(e, F, cw), gx = t.gx, gy = z(e, 'row-gap', 0), jc = o['justify-content'] ?? 'normal', ac = o['align-content'] ?? 'normal', { w } = tracks(t, F, cw, gx, jc === 'normal' || jc === 'stretch'), X = [0], n = t.cols.length, ji = o['justify-items'] ?? 'stretch', ai = o['align-items'] ?? 'stretch'; for (let i = 0; i < n; i++) X.push(X[i] + w[i] + gx);
  const total = X[n] - gx, x0 = jc === 'center' ? (cw - total) / 2 : 0, M: Mar[] = [], area = (k: number) => { const a = t.at[k]; return X[a.c + a.cs] - gx - X[a.c]; }, js = (c: El) => own(c)['justify-self'] ?? ji, as = (c: El) => own(c)['align-self'] ?? ai, H = t.rows.map((r) => (typeof r.min === 'number' ? r.min : 0)), Hs: number[] = [];
  for (const c of e.outs) { c.sx = e.pl; c.sy = e.pt; }
  F.forEach((c, k) => { const A = area(k); edges(c, A); const m = (M[k] = margins(c, A)), room = A - n0(m.l) - n0(m.r); let W = specW(c, A, NaN); if (isNaN(W)) W = js(c) === 'stretch' && !isNaN(m.l) && !isNaN(m.r) ? room : shrink(c, room); W = capW(c, W, A); const h = (Hs[k] = specH(c, NaN, W)); lay(c, W, isNaN(h) ? NaN : capH(c, h, NaN)); if (t.at[k].rs === 1) H[t.at[k].r] = Math.max(H[t.at[k].r], c.h + n0(m.t) + n0(m.b)); });
  F.forEach((c, k) => { const a = t.at[k]; if (a.rs < 2) return; const l = Array.from({ length: a.rs }, (_, i) => a.r + i), miss = c.h + n0(M[k].t) + n0(M[k].b) - l.reduce((s, i) => s + H[i], 0) - gy * (a.rs - 1); if (miss > 0) for (const i of l) H[i] += miss / a.rs; });
  const nat = H.reduce((a, b) => a + b, 0) + gy * Math.max(0, H.length - 1), full = fit(nat), free = full - nat; let y0 = 0; if (free > 0) { if (ac === 'normal' || ac === 'stretch') { const l = t.rows.map((_, i) => i).filter((i) => t.rows[i].max === 'auto'); for (const i of l) H[i] += free / l.length; } else if (ac === 'center') y0 = free / 2; else if (ac === 'end') y0 = free; }
  const Y = [0]; H.forEach((h, i) => Y.push(Y[i] + h + gy));
  F.forEach((c, k) => { const a = t.at[k], m = M[k], A = area(k), B = Y[a.r + a.rs] - gy - Y[a.r], q = as(c), j = js(c), l = n0(m.l), tp = n0(m.t); if (isNaN(Hs[k])) { const ph = px(c, 'height', B); if (!isNaN(ph)) lay(c, c.w, capH(c, ph, B), B); else if (q === 'stretch' && !isNaN(m.t) && !isNaN(m.b)) { const h = capH(c, B - m.t - m.b, B); if (Math.abs(h - c.h) > 0.01) lay(c, c.w, h, B); } }
    const fx = A - c.w - l - n0(m.r), fy = B - c.h - tp - n0(m.b); c.x = e.pl + x0 + X[a.c] + (isNaN(m.l) || isNaN(m.r) ? (isNaN(m.l) ? (isNaN(m.r) ? fx / 2 : fx) : l) : j === 'center' ? l + fx / 2 : j === 'end' || j === 'flex-end' ? l + fx : l); c.y = e.pt + y0 + Y[a.r] + (isNaN(m.t) || isNaN(m.b) ? (isNaN(m.t) ? (isNaN(m.b) ? fy / 2 : fy) : tp) : q === 'center' ? tp + fy / 2 : q === 'end' || q === 'flex-end' ? tp + fy : tp); });
  if (F[0]) { e.bl = F[0].y + (F[0].bl ?? F[0].h); const la = F[F.length - 1]; e.bz = la.y + (la.bz ?? la.h); } return nat;
}

/* ================= 行内：折行、对齐、基线 ================= */
/** 一小块不能拆开的东西：一截字、一个行内的盒子、或行内元素两头的空当 */
interface Unit { e: El; s: string; w: number; /** 这么宽里头有多少是外边距（正的在左、负的在右） */ mar: number; /** 末尾空格多宽 */ tail: number; /** 前面能不能断 */ cut: boolean; box: El | null }
const OPEN = '“‘（《「『【〈〔([{', CLOSE = '”’）》」』】〉〕)]},，。、．.！？!?：；:;…%‰℃％～', isHan = (c: string) => { const k = c.codePointAt(0)!; return (k >= 0x2e80 && k <= 0x9fff) || (k >= 0xf900 && k <= 0xfaff) || (k >= 0xff00 && k <= 0xffef) || (k >= 0x3000 && k <= 0x303f) || k > 0x1f000 || k === 0x2014 || k === 0x2192; };
/** 两个字之间能不能折行。keep：汉字之间不许折，只在标点和空格后面折 */
function cut(a: string, b: string, keep: boolean): boolean { if (!a) return false; if (a === ' ') return b !== ' '; if (b === ' ' || CLOSE.includes(b) || OPEN.includes(a) || (a === '—' && b === '—')) return false; const p = CLOSE.includes(a) && !'.%‰℃％:'.includes(a); if (keep) return p || OPEN.includes(b) || a === '—' || b === '—'; return isHan(a) || isHan(b) || p || a === '-'; }
function units(e: El): Unit[] {
  const U: Unit[] = []; let prev = ''; const nw = (x: El) => inhOf(x).ws === 'nowrap', gap = (x: El, w: number, mar: number) => { if (w) U.push({ e: x, s: '', w, mar, tail: 0, cut: false, box: null }); };
  const go = (n: Nd, src: El) => {
    if (n instanceof Tx) { const i = inhOf(src), keep = i.wb === 'keep-all'; let s = n.d.replace(/[ \t\r\n]+/g, ' '); if (s[0] === ' ' && (prev === '' || prev === ' ')) s = s.slice(1); let cur = '', can = false; const put = () => { if (cur) { const t = cur.endsWith(' ') ? adv(i.ff, ' ') * i.fs + i.ls : 0; U.push({ e: src, s: cur, w: textW(cur, i.fs, i.ff, i.ls), mar: 0, tail: t, cut: can, box: null }); } cur = ''; }; for (const c of s) { const ok = !nw(e) && !nw(src) && cut(prev, c, keep); if (ok) { put(); can = true; } else if (!cur) can = false; cur += c; prev = c; } put(); return; }
    const c = n as El; if (!c.cs || !shown(c)) return; if (abs(c)) { if (!e.outs.includes(c)) e.outs.push(c); return; }
    if (own(c).display === 'inline') { const m = margins(c, 0); edges(c, 0); gap(c, n0(m.l) + c.pl, n0(m.l)); for (const k of c.childNodes) go(k, c); gap(c, n0(m.r) + c.pr, -n0(m.r)); return; }
    U.push({ e: c, s: '', w: 0, mar: 0, tail: 0, cut: prev !== '' && !nw(e) && prev !== ' ' ? !OPEN.includes(prev) : prev === ' ' && !nw(e), box: c }); prev = '\u4e00';
  }; for (const n of e.childNodes) go(n, e.tag === '#' ? e.host! : e); return U;
}
/** 能断的地方之间是一段 */
interface Seg { a: number; b: number; w: number; tail: number }
function segs(U: Unit[]): Seg[] { const S: Seg[] = []; U.forEach((u, i) => { if (!S.length || u.cut) S.push({ a: i, b: i + 1, w: u.w, tail: u.tail }); else { const s = S[S.length - 1]; s.b = i + 1; s.w += u.w; s.tail = u.w && !u.s && !u.box ? s.tail : u.tail; } }); return S; }
function lineMM(e: El): [number, number] { const U = units(e); for (const u of U) if (u.box) u.w = out(u.box)[1]; const S = segs(U); let a = 0, b = 0; for (const s of S) { a = Math.max(a, s.w - s.tail); b += s.w; } if (S.length) b -= S[S.length - 1].tail; if (inhOf(e).ow === 'anywhere') a = U.reduce((m, u) => Math.max(m, u.box ? u.w : u.s ? textW([...u.s][0], inhOf(u.e).fs, inhOf(u.e).ff, inhOf(u.e).ls) : 0), 0); return [a, b]; }
/** 一段段往行里放，放不下就换行。回答每行到第几段为止 */
function wrapAt(S: Seg[], room: number): number[] { const o: number[] = []; let w = 0, n = 0; S.forEach((s, i) => { if (n && w + s.w - s.tail > room + 0.02) { o.push(i); w = 0; n = 0; } w += s.w; n++; }); if (n) o.push(S.length); return o; }
/** 一行多高 */
const lineH = (e: El) => { const i = inhOf(e), [u, d] = upDown(i.fs, i.ff); return i.lh === 'normal' ? u + d : /^[\d.]+$/.test(i.lh) ? +i.lh * i.fs : (len(i.lh, i.fs) as number); };
function lines(e: El, cw: number, ch: number): number {
  const I = inhOf(e); let U = units(e); for (const u of U) if (u.box) { const c = u.box; edges(c, cw); const m = margins(c, cw); let W = specW(c, cw, ch); if (isNaN(W)) W = shrink(c, cw - n0(m.l) - n0(m.r)); W = capW(c, W, cw); const h = specH(c, ch, W); lay(c, W, isNaN(h) ? NaN : capH(c, h, ch), ch); u.w = c.w + n0(m.l) + n0(m.r); }
  let S = segs(U); if (I.ow === 'anywhere' && S.some((s) => s.w - s.tail > cw + 0.02)) { const N: Unit[] = []; for (const s of S) { const big = s.w - s.tail > cw + 0.02; for (let i = s.a; i < s.b; i++) { const u = U[i]; if (!big || u.box || !u.s) N.push(u); else { const f = inhOf(u.e); let first = true; for (const c of u.s) { N.push({ e: u.e, s: c, w: adv(f.ff, c) * f.fs + f.ls, mar: 0, tail: c === ' ' ? adv(f.ff, ' ') * f.fs + f.ls : 0, cut: first ? u.cut : true, box: null }); first = false; } } } } U = N; S = segs(U); }
  let L = wrapAt(S, cw); if (I.tw === 'balance' && L.length > 1 && L.length <= 6) { let lo = Math.max(...S.map((s) => s.w - s.tail)), hi = cw; const sum = S.reduce((a, s) => a + s.w, 0); lo = Math.max(lo, sum / L.length - 1); while (hi - lo > 0.5) { const m = (lo + hi) / 2; if (wrapAt(S, m).length > L.length) lo = m; else hi = m; } L = wrapAt(S, hi); }
  const lead = (x: El): [number, number] => { const i = inhOf(x), [u, d] = upDown(i.fs, i.ff), h = lineH(x), t = u + Math.floor((h - u - d) / 2); return [t, h - t]; }, drop = (x: El): number => { let v = 0; for (let p: El | null = x; p && p !== e && p !== e.host; p = p.parentNode) if (own(p).display === 'inline' || p === x) v -= z(p, 'vertical-align', 0); return v; };
  const [su, sd] = lead(e), frags: Frag[] = [], box = new Map<El, [number, number, number, number]>(); let y = 0, a = 0;
  L.forEach((b, ln) => {
    const l = S.slice(a, b), us = U.slice(l[0].a, l[l.length - 1].b), lw = l.reduce((s, x) => s + x.w, 0) - l[l.length - 1].tail; a = b; let up = su, dn = sd; const seen = new Set<El>();
    for (const u of us) { if (u.box) { const c = u.box, m = margins(c, cw), bl = isAtom(c) ? c.h + n0(m.b) : (c.bz ?? c.h), v = drop(c); up = Math.max(up, bl + n0(m.t) - v); dn = Math.max(dn, c.h - bl + n0(m.b) + v); } else if (u.s && !seen.has(u.e)) { seen.add(u.e); if (u.e !== e) { const [t, d] = lead(u.e), v = drop(u.e); up = Math.max(up, t - v); dn = Math.max(dn, d + v); } } }
    const f = cw - lw, base = y + up; let x = I.ta === 'center' ? f / 2 : I.ta === 'right' || I.ta === 'end' ? f : 0; if (f < 0 && I.ta !== 'right') x = 0;
    for (const u of us) { const X = e.pl + x, Y = e.pt + base + drop(u.e); if (u.box) { const c = u.box, m = margins(c, cw), bl = isAtom(c) ? c.h + n0(m.b) : (c.bz ?? c.h); c.x = X + n0(m.l); c.y = Y - bl; c.via = e.tag === '#' && c.parentNode === e.host ? e : null; } else if (u.s) { const q = frags[frags.length - 1]; if (q && q.e === u.e && q.y === Y && Math.abs(q.x + q.w - X) < 0.01) { q.s += u.s; q.w += u.w; } else frags.push({ e: u.e, s: u.s, x: X, y: Y, w: u.w }); }
      for (let p: El | null = u.box ? u.box.parentNode : u.e; p && p !== e && p !== e.host; p = p.parentNode) { const i = inhOf(p), [t, d] = upDown(i.fs, i.ff), y0 = e.pt + base + drop(p), me = p === u.e && !u.box, x0 = X + (me && u.mar > 0 ? u.mar : 0), x1 = X + u.w + (me && u.mar < 0 ? u.mar : 0), r = box.get(p); if (r) { r[0] = Math.min(r[0], x0); r[1] = Math.min(r[1], y0 - t); r[2] = Math.max(r[2], x1); r[3] = Math.max(r[3], y0 + d); } else box.set(p, [x0, y0 - t, x1, y0 + d]); } x += u.w; }
    y += up + dn; if (!ln) e.bl = e.pt + base; e.bz = e.pt + base;
  });
  const off = (p: El): [number, number] => { for (let q = p.parentNode; q && q !== e && q !== e.host; q = q.parentNode) { const k = box.get(q); if (k) return [k[0], k[1]]; } return [0, 0]; };
  /* 套在行内元素里的盒子，位置从那个行内元素算起 */ for (const u of U) if (u.box && box.size) { const [ox, oy] = off(u.box); u.box.x -= ox; u.box.y -= oy; }
  for (const [p, r] of box) { const [ox, oy] = off(p); p.x = r[0] - ox; p.y = r[1] - oy; p.w = r[2] - r[0]; p.h = r[3] - r[1]; p.laid = true; p.via = e.tag === '#' && p.parentNode === e.host ? e : null; dirt.lay.delete(p); }
  for (const c of e.outs) { c.sx = e.pl; c.sy = e.pt; } for (const f of frags) f.s = f.s.replace(/ $/, ''); e.frags = frags; e.flow = U.filter((u) => u.box).map((u) => u.box!); return y;
}

/* ================= 重排 ================= */
const depth = (e: El) => { let n = 0; for (let p: El | null = e; p; p = p.host && !p.parentNode ? p.host : p.parentNode) n++; return n; };
/** 从 e 往上全都露着、都接在窗口上，才值得排 */
const live = (e: El) => { let p: El | null = e; for (;;) { if (!p!.cs || !shown(p!)) return false; const q: El | null = p!.host && !p!.parentNode ? p!.host : p!.parentNode; if (!q) return p === body; p = q; } };
function relayout() {
  if (!dirt.lay.size) return; const l = [...dirt.lay].map((e) => [depth(e), e] as const).sort((a, b) => a[0] - b[0]); dirt.lay.clear(); for (const [, e] of l) dirt.lay.add(e);
  for (const [, e] of l) { if (!dirt.lay.delete(e) || !live(e)) continue; dirt.paint = true; if (e === body) { edges(e, win.w); lay(e, win.w, win.h); continue; } let b = e.host && !e.parentNode ? e.host : e.parentNode!; while (b !== body && !positioned(b)) b = b.parentNode!; if (b.laid) absol(e, b); }
}
let busy = false;
ops.flush = () => { if (!dirt.any || busy) return; busy = true; try { if (body.sd || body.sub) pass(body, 0); relayout(); } finally { busy = false; dirt.any = false; } };
ops.computed = (e) => { ops.flush(); const on = live(e); if (!e.cs || e.sd || e.owe || !on) ensure(e); const o = e.cs?.own ?? EMPTY, i = e.cs?.inh; return { display: o.display ?? 'none', opacity: String(e.fx?.opacity ?? o.opacity ?? '1'), overflowX: o['overflow-x'] ?? 'visible', overflowY: o['overflow-y'] ?? 'visible', paddingLeft: e.pl + 'px', /* 没露面的，手上还是上回露面时的尺寸，可能是转屏以前的，不能当真 */ width: on ? e.w + 'px' : 'auto', height: on ? e.h + 'px' : 'auto', fontSize: (i?.fs ?? 16) + 'px', visibility: i?.vis ?? 'visible' }; };
/** 新字体装上了：字宽全变，量过的都不算 */
export const refont = () => { const go = (e: El) => { e.mm = null; for (const c of e.flow ?? []) if (c.tag === '#') c.mm = null; for (const c of [e.bef, e.aft]) if (c) c.mm = null; for (const c of e.childNodes) if (c instanceof El) go(c); }; go(body); body.relay(); };
/** 窗口尺寸、安全距离变了：全部重来 */
export const restart = () => { body.mark(3); body.relay(); };
