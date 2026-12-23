/** 样式：哪条规则选中了谁，叠起来算出每个元素最后的值。规则表由 tools/wx_css.mjs 在打包时编好 */
import { len } from './css';
import type { El } from './dom';
import { win } from '../env';

export interface Comp { t?: string; c?: string[]; a?: [string, string | null][]; n?: Comp[]; s?: [number, number]; l?: 1; h?: 1 }
interface Rule { k: Comp[]; r: string; w: number; p?: 'b' | 'a'; d: number }
type Decl = [string, string, 1?];
export type Frame = [number, Record<string, string>];
interface Sheet { rules: Rule[]; decls: Decl[][]; frames: Record<string, Frame[]>; anc: string[] }
export type Bag = Record<string, string>;
/** 往下传的那些值 */
export interface Inh { color: string; fs: number; ff: string; /** normal、倍数、或带 px */ lh: string; ls: number; ta: string; ts: string; ws: string; wb: string; ow: string; tw: string; vis: string; pe: string; sw: number; sc: string }
export interface CS { own: Bag; inh: Inh; /** 自定义属性，原型接着上一层的 */ v: Bag }

const rules: Rule[] = [], decl: Decl[][] = []; const byC = new Map<string, number[]>(), byT = new Map<string, number[]>(), any: number[] = [];
export const frames: Record<string, Frame[]> = {}; /** 出现在“祖先”位置上的类：它们变了要往下重选 */ export const deep = new Set<string>(); /** 选择器里问过的属性 */ export const attrs = new Set<string>();
const put = (m: Map<string, number[]>, k: string, i: number) => { const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); };
export function sheet(s: Sheet) {
  const base = decl.length, top = rules.length ? Math.max(...rules.map((r) => r.w % 1e4)) + 1 : 0; decl.push(...s.decls); Object.assign(frames, s.frames); for (const a of s.anc) deep.add(a);
  const seen = (q: Comp) => { for (const [k] of q.a ?? []) attrs.add(k); (q.n ?? []).forEach(seen); };
  for (const r of s.rules) { const i = rules.length, q = r.k[0]; rules.push({ ...r, d: r.d + base, w: r.w + top }); r.k.forEach(seen); if (q.c) put(byC, q.c[q.c.length - 1], i); else if (q.t) put(byT, q.t, i); else any.push(i); }
}
const place = (e: El): [number, number] => { let i = 0, n = 0; for (const c of e.parentNode!.childNodes) if (c.nodeType === 1) { n++; if (c === e) i = n; } return [i, n]; };
export function test(e: El, q: Comp): boolean {
  if (q.t && q.t !== e.tag) return false; if (q.c) for (const c of q.c) if (!e.cls.has(c)) return false;
  if (q.a) for (const [k, v] of q.a) { const x = e.getAttribute(k); if (x === null || (v !== null && x !== v)) return false; }
  if (q.n) for (const n of q.n) if (test(e, n)) return false; if (q.h && !e.down) return false;
  if (q.s || q.l) { if (!e.parentNode) return false; const [i, n] = place(e); if (q.l && i !== n) return false; if (q.s) { const [a, b] = q.s; if (a ? i < b || (i - b) % a : i !== b) return false; } } return true;
}
function up(e: El, k: Comp[], r: string, i: number): boolean {
  if (i + 1 >= k.length) return true; const c = r[i];
  if (c === '+') { let p: El | null = null; for (const x of e.parentNode?.childNodes ?? []) { if (x === e) break; if (x.nodeType === 1) p = x as El; } return !!p && test(p, k[i + 1]) && up(p, k, r, i + 1); }
  for (let p = e.parentNode; p; p = p.parentNode) { if (test(p, k[i + 1]) && up(p, k, r, i + 1)) return true; if (c === '>') return false; } return false;
}
export const matches = (e: El, k: Comp[], r: string) => test(e, k[0]) && up(e, k, r, 0);
export interface Hit { n: number[]; b: number[] | null; a: number[] | null }
/** 选中 e 的规则，按先后轻重排好；伪元素的另放 */
export function select(e: El): Hit {
  const o: Hit = { n: [], b: null, a: null }, go = (l: number[] | undefined) => { if (l) for (const i of l) { const r = rules[i]; if (test(e, r.k[0]) && up(e, r.k, r.r, 0)) { if (!r.p) o.n.push(i); else (o[r.p] ??= []).push(i); } } };
  for (const c of e.cls) go(byC.get(c)); go(byT.get(e.tag)); go(any); const by = (x: number, y: number) => rules[x].w - rules[y].w; o.n.sort(by); o.b?.sort(by); o.a?.sort(by); return o;
}

/* ================= 变量 ================= */
const SAFE: Record<string, 't' | 'r' | 'b' | 'l'> = { 'safe-area-inset-top': 't', 'safe-area-inset-right': 'r', 'safe-area-inset-bottom': 'b', 'safe-area-inset-left': 'l' };
/** 把 var()、env() 换成实际的值。变量没定义又没给备用的，回答 null */
export function subst(s: string, v: Bag): string | null {
  for (let n = 0; n < 60; n++) {
    let i = s.lastIndexOf('var('), env = false; if (i < 0) { i = s.lastIndexOf('env('); env = true; if (i < 0) return s; } let d = 1, j = i + 4, c = -1; for (; d; j++) { const x = s[j]; if (x === '(') d++; else if (x === ')') d--; else if (x === ',' && d === 1 && c < 0) c = j; }
    const name = s.slice(i + 4, c < 0 ? j - 1 : c).trim(), alt = c < 0 ? null : s.slice(c + 1, j - 1).trim(), val = env ? (name in SAFE ? win.safe[SAFE[name]] + 'px' : alt) : (v[name] ?? alt); if (val === null) return null; s = s.slice(0, i) + val + s.slice(j);
  }
  return s;
}

/* ================= 叠起来 ================= */
export const ROOT: Inh = { color: '#000', fs: 16, ff: 'sans-serif', lh: 'normal', ls: 0, ta: 'left', ts: 'none', ws: 'normal', wb: 'normal', ow: 'normal', tw: 'wrap', vis: 'visible', pe: 'auto', sw: 0, sc: '#000' };
const DOWN: Record<string, keyof Inh> = { color: 'color', 'font-family': 'ff', 'line-height': 'lh', 'text-align': 'ta', 'text-shadow': 'ts', 'white-space': 'ws', 'word-break': 'wb', 'overflow-wrap': 'ow', 'text-wrap': 'tw', visibility: 'vis', 'pointer-events': 'pe', 'stroke-color': 'sc' };
const NONE: Bag = Object.create(null) as Bag, same = (a: Inh, b: Inh) => { for (const k in a) if (a[k as keyof Inh] !== b[k as keyof Inh]) return false; return true; };
/** 一层层叠：规则、内联、带 !important 的。上一层给 inh 和 v。跟旧的一样就还用旧的那份，下面的人就不用重算 */
export function cascade(hit: number[], inl: Map<string, string> | null, up: CS | null, was: CS | null): CS {
  const raw: Bag = {}; let hot: Decl[] | null = null; for (const i of hit) for (const d of decl[rules[i].d]) if (d[2]) (hot ??= []).push(d); else raw[d[0]] = d[1]; if (inl) for (const [k, v] of inl) raw[k] = v; if (hot) for (const d of hot) raw[d[0]] = d[1];
  const pv = up ? up.v : NONE; let v = pv; const vars = Object.keys(raw).filter((k) => k[0] === '-' && k[1] === '-');
  if (vars.length) { v = Object.create(pv) as Bag; const mine: Bag = {}; for (const k of vars) mine[k] = raw[k]; /* 自己写的几个互相引用时，按需要的先后算 */ const done = new Set<string>(), one = (k: string) => { if (done.has(k)) return; done.add(k); for (const o of vars) if (o !== k && mine[k].includes(o)) one(o); const x = subst(mine[k], v); if (x !== null) v[k] = x; }; vars.forEach(one); if (was && Object.getPrototypeOf(was.v) === pv && Object.keys(was.v).length === Object.keys(v).length && Object.keys(v).every((k) => was.v[k] === v[k])) v = was.v; }
  const p = up ? up.inh : ROOT, inh: Inh = { ...p }, own: Bag = {}; let fs = p.fs; { const f = raw['font-size']; if (f) { const x = subst(f, v); if (x) { const l = len(x, p.fs); fs = typeof l === 'number' ? l : 'p' in l ? l.p * p.fs + l.c : p.fs; } } } inh.fs = fs;
  for (const k in raw) { if (k === 'font-size' || (k[0] === '-' && k[1] === '-')) continue; let x: string | null = raw[k]; if (x.includes('var(') || x.includes('env(')) { x = subst(x, v); if (x === null) continue; } const d = DOWN[k]; if (d) (inh as unknown as Bag)[d] = x === 'inherit' ? (p as unknown as Bag)[d] : x; else if (k === 'letter-spacing') inh.ls = x === 'normal' ? 0 : (len(x, fs) as number); else if (k === 'stroke-width') inh.sw = len(x, fs) as number; else own[k] = x; }
  return { own, inh: was && same(was.inh, inh) ? was.inh : same(p, inh) ? p : inh, v };
}
