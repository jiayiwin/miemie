/** CSS 的值怎么读：长度、颜色、变换、渐变、阴影，还有把简写拆成单项。
 *  只认 src/ui/ui.css 和界面代码里真用到的写法。打包时（tools/wx_css.mjs）和运行时共用这一份 */

/* ================= 切字符串 ================= */
/** 按分隔符切开，括号里的不算。sep 给空格时，连着的空白算一个 */
export function split(s: string, sep: string): string[] {
  const o: string[] = []; let d = 0, a = 0; const ws = sep === ' ';
  for (let i = 0; i <= s.length; i++) {
    const c = s[i]; if (c === '(') d++; else if (c === ')') d--;
    if (i === s.length || (!d && (ws ? c === ' ' || c === '\n' || c === '\t' : c === sep))) { const t = s.slice(a, i).trim(); if (t || !ws) o.push(t); a = i + 1; }
  }
  return o;
}
/** 'name(里面)' → [name, 里面]，不是函数就返回 null */
export const call = (s: string): [string, string] | null => { const i = s.indexOf('('); return i > 0 && s.endsWith(')') ? [s.slice(0, i), s.slice(i + 1, -1)] : null; };

/* ================= 长度 ================= */
/** 数字就是 px；否则是 p·底数 + c，或者几个里取最小 / 最大 */
export type Len = number | { p: number; c: number } | { f: 'min' | 'max'; a: Len[] };
export const ev = (l: Len, base: number): number => (typeof l === 'number' ? l : 'p' in l ? l.p * base + l.c : l.f === 'min' ? Math.min(...l.a.map((x) => ev(x, base))) : Math.max(...l.a.map((x) => ev(x, base))));
/** 里面有没有百分比 */
export const pct = (l: Len): boolean => typeof l !== 'number' && ('p' in l ? l.p !== 0 : l.a.some(pct));
const lin = (p: number, c: number): Len => (p ? { p, c } : c), P = (l: Len) => (typeof l === 'number' ? { p: 0, c: l } : 'p' in l ? l : null);
const add = (a: Len, b: Len, k = 1): Len => { const x = P(a), y = P(b); if (!x || !y) throw new Error('算不了的长度'); return lin(x.p + y.p * k, x.c + y.c * k); };
const mul = (a: Len, k: number): Len => { const x = P(a); if (!x) throw new Error('算不了的长度'); return lin(x.p * k, x.c * k); };
const UNIT: Record<string, number> = { px: 1, '': 1, deg: Math.PI / 180, rad: 1, turn: Math.PI * 2, s: 1000, ms: 1, fr: 1 };
class Calc {
  private i = 0; private s: string; private em: number; constructor(s: string, em: number) { this.s = s; this.em = em; }
  all(): Len { const v = this.sum(); this.sp(); if (this.i < this.s.length) throw new Error('看不懂的长度：' + this.s); return v; }
  private sp() { while (this.s[this.i] === ' ') this.i++; }
  private sum(): Len { let v = this.prod(); for (;;) { this.sp(); const c = this.s[this.i]; if (c !== '+' && c !== '-') return v; this.i++; v = add(v, this.prod(), c === '+' ? 1 : -1); } }
  private prod(): Len { let v = this.one(); for (;;) { this.sp(); const c = this.s[this.i]; if (c !== '*' && c !== '/') return v; this.i++; const b = this.one(); if (c === '/') v = mul(v, 1 / (b as number)); else v = typeof b === 'number' ? mul(v, b) : mul(b, v as number); } }
  private one(): Len {
    this.sp(); const s = this.s, m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/.exec(s.slice(this.i));
    if (m) { this.i += m[0].length; const u = /^(?:%|[a-z]+)?/.exec(s.slice(this.i))![0]; this.i += u.length; const n = parseFloat(m[0]); if (u === '%') return { p: n / 100, c: 0 }; if (u === 'em') return n * this.em; if (!(u in UNIT)) throw new Error('看不懂的单位：' + s); return n * UNIT[u]; }
    const f = /^(-?)([a-z]*)\(/.exec(s.slice(this.i)); if (!f) throw new Error('看不懂的长度：' + s); this.i += f[0].length; const a: Len[] = []; for (;;) { a.push(this.sum()); this.sp(); const c = s[this.i++]; if (c === ')') break; if (c !== ',') throw new Error('看不懂的长度：' + s); }
    const best = (k: 'min' | 'max', l: Len[]): Len => (l.every((x) => typeof x === 'number') ? Math[k](...(l as number[])) : { f: k, a: l }), v = f[2] === 'min' || f[2] === 'max' ? best(f[2], a) : f[2] === 'clamp' ? best('max', [a[0], best('min', [a[1], a[2]])]) : a[0]; return f[1] ? mul(v, -1) : v;
  }
}
const lens = new Map<string, Len>();
/** 读一个长度（也能读角度、时间：分别换成弧度、毫秒）。em 是所在元素的字号 */
export function len(s: string, em = 16): Len {
  const k = s.indexOf('em') >= 0 ? em + '|' + s : s, hit = lens.get(k); if (hit !== undefined) return hit;
  const v = new Calc(s, em).all(); if (lens.size > 5000) lens.clear(); lens.set(k, v); return v;
}
export const num = (s: string, em = 16) => { const v = len(s, em); return typeof v === 'number' ? v : 0; };

/* ================= 颜色 ================= */
export type RGBA = [number, number, number, number];
const cols = new Map<string, RGBA>();
export function rgba(s: string): RGBA {
  const hit = cols.get(s); if (hit) return hit; let v: RGBA = [0, 0, 0, 0];
  if (s[0] === '#') { let h = s.slice(1); if (h.length < 6) h = [...h].map((c) => c + c).join(''); v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as RGBA; v.push(h.length > 6 ? parseInt(h.slice(6, 8), 16) / 255 : 1); }
  else if (s.startsWith('rgb')) { const a = s.slice(s.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean).map((x) => (x.endsWith('%') ? parseFloat(x) / 100 : parseFloat(x))); v = [a[0], a[1], a[2], a[3] ?? 1]; }
  else if (s === 'white') v = [255, 255, 255, 1]; else if (s === 'black') v = [0, 0, 0, 1]; else if (s !== 'transparent') throw new Error('看不懂的颜色：' + s);
  cols.set(s, v); return v;
}
export const css = (c: RGBA, a = c[3]) => `rgba(${c[0]},${c[1]},${c[2]},${+a.toFixed(4)})`;
const isColor = (s: string) => /^(#|rgba?\(|transparent$|white$|black$)/.test(s);

/* ================= 变换 ================= */
/** 0 平移(x, y) / 1 缩放(x, y) / 2 旋转(弧度) */
export type TF = [0, Len, Len] | [1, number, number] | [2, number, number];
const tfs = new Map<string, TF[]>();
export function transform(s: string): TF[] {
  if (s === 'none' || !s) return []; const hit = tfs.get(s); if (hit) return hit;
  const o: TF[] = []; for (const f of split(s, ' ')) { const c = call(f); if (!c) throw new Error('看不懂的变换：' + s); const a = split(c[1], ','), n = c[0]; if (n === 'translate') o.push([0, len(a[0]), a[1] ? len(a[1]) : 0]); else if (n === 'translateX') o.push([0, len(a[0]), 0]); else if (n === 'translateY') o.push([0, 0, len(a[0])]); else if (n === 'scale') o.push([1, +a[0], +(a[1] ?? a[0])]); else if (n === 'scaleX') o.push([1, +a[0], 1]); else if (n === 'scaleY') o.push([1, 1, +a[0]]); else if (n === 'rotate') o.push([2, num(a[0]), 0]); else throw new Error('看不懂的变换：' + s); }
  if (tfs.size > 600) tfs.clear(); tfs.set(s, o); return o;
}
/** 单独写的 translate / scale / rotate */
export const solo = (k: 'translate' | 'scale' | 'rotate', s: string): TF | null => { if (s === 'none' || !s) return null; const a = split(s, ' '); return k === 'translate' ? [0, len(a[0]), a[1] ? len(a[1]) : 0] : k === 'scale' ? [1, +a[0], +(a[1] ?? a[0])] : [2, num(a[0]), 0]; };

/* ================= 阴影、渐变 ================= */
export interface Shadow { x: number; y: number; b: number; /** 外扩 */ s: number; c: string; inset: boolean }
export const shadows = (s: string, em = 16): Shadow[] => (s === 'none' || !s ? [] : split(s, ',').map((t) => { const p = split(t, ' '), n = p.filter((x) => /^[-.\d]/.test(x)).map((x) => num(x, em)); return { x: n[0], y: n[1], b: n[2] ?? 0, s: n[3] ?? 0, c: p.find(isColor) ?? '#000', inset: p.includes('inset') }; }));
export type Stop = [color: string, at: Len | null];
export type Grad = { k: 'lin'; ang: number; st: Stop[] } | { k: 'rad'; /** 圆 / 椭圆 */ round: boolean; size: 'far' | 'near' | [Len, Len]; at: [Len, Len]; st: Stop[] } | { k: 'con'; from: number; st: Stop[] };
const POS: Record<string, Len> = { left: 0, top: 0, center: { p: 0.5, c: 0 }, right: { p: 1, c: 0 }, bottom: { p: 1, c: 0 } };
/** 位置：'50% 60%'、'center'、'0 0' */
export const place = (s: string, em = 16): [Len, Len] => { const a = split(s, ' ').map((x) => POS[x] ?? len(x, em)); return [a[0], a[1] ?? POS.center]; };
export function gradient(s: string): Grad | null {
  const c = call(s); if (!c || !c[0].endsWith('-gradient')) return null; const a = split(c[1], ','), stops = (l: string[]): Stop[] => l.flatMap((x): Stop[] => { const p = split(x, ' '); return p.length < 2 ? [[p[0], null]] : p.slice(1).map((q): Stop => [p[0], len(q)]); }), head = !isColor(split(a[0], ' ')[0]);
  if (c[0] === 'linear-gradient') return { k: 'lin', ang: head ? num(a[0]) : Math.PI, st: stops(head ? a.slice(1) : a) };
  if (c[0] === 'conic-gradient') return { k: 'con', from: head ? num(split(a[0], ' ')[1]) : 0, st: stops(head ? a.slice(1) : a) };
  let round = false, size: 'far' | 'near' | [Len, Len] = 'far', at: [Len, Len] = [POS.center, POS.center]; if (head) { const [q, p] = a[0].split(/(?:^|\s)at\s/); if (p) at = place(p); const w = split(q ?? '', ' ').filter((x) => { if (x === 'circle') round = true; return x !== 'circle' && x !== 'ellipse'; }); if (w[0] === 'closest-side') size = 'near'; else if (w.length) size = [len(w[0]), len(w[1] ?? w[0])]; }
  return { k: 'rad', round, size, at, st: stops(head ? a.slice(1) : a) };
}

/* ================= 简写拆开 ================= */
const SIDE = ['top', 'right', 'bottom', 'left'], four = (v: string) => { const a = split(v, ' '); return [a[0], a[1] ?? a[0], a[2] ?? a[0], a[3] ?? a[1] ?? a[0]]; };
/** 小游戏里用不上的：光标、选中、滚动条、触摸手势（我们自己管） */
const SKIP = /^(all|cursor|content|contain|caret-color|appearance|touch-action|user-select|-webkit-user-select|-webkit-tap-highlight-color|-webkit-text-size-adjust|-webkit-overflow-scrolling|-webkit-touch-callout|-webkit-user-drag|overscroll-behavior|scrollbar-width|scrollbar-color|paint-order|font-weight|font-style|-webkit-mask|animation-play-state|transform-box|grid-auto-flow)$/;
export function expand(k: string, v: string): [string, string][] {
  if (k.startsWith('--')) return [[k, v]]; if (SKIP.test(k)) return [];
  switch (k) {
    case 'inset': return four(v).map((x, i) => [SIDE[i], x]);
    case 'margin': case 'padding': return four(v).map((x, i) => [`${k}-${SIDE[i]}`, x]);
    case 'font': { if (v === 'inherit') return []; const p = split(v, ' '), [size, lh] = split(p[0], '/'); return [['font-size', size], ['line-height', lh ?? 'normal'], ['font-family', p.slice(1).join(' ')]]; }
    case 'gap': { const a = split(v, ' '); return [['row-gap', a[0]], ['column-gap', a[1] ?? a[0]]]; }
    case 'flex': return v === 'none' ? [['flex-grow', '0'], ['flex-shrink', '0'], ['flex-basis', 'auto']] : /^[\d.]+$/.test(v) ? [['flex-grow', v], ['flex-shrink', '1'], ['flex-basis', '0px']] : (() => { throw new Error('flex: ' + v); })();
    case 'overflow': { const a = split(v, ' '); return [['overflow-x', a[0]], ['overflow-y', a[1] ?? a[0]]]; }
    case 'place-items': { const a = split(v, ' '); return [['align-items', a[0]], ['justify-items', a[1] ?? a[0]]]; }
    case 'grid-area': { const a = split(v, '/'); return [['grid-row', a[0] + (a[2] ? '/' + a[2] : '')], ['grid-column', a[1] + (a[3] ? '/' + a[3] : '')]]; }
    case 'border-left': { const a = split(v, ' '); return [['border-left-width', a[0]], ['border-left-color', a[2] ?? 'transparent']]; }
    case 'outline': { if (v === 'none') return [['outline-width', '0']]; const a = split(v, ' '); return [['outline-width', a[0]], ['outline-color', a[2]]]; }
    case '-webkit-text-stroke': { const a = split(v, ' '); return [['stroke-width', a[0]], ['stroke-color', a[1]]]; }
    case '-webkit-text-stroke-color': return [['stroke-color', v]];
    case 'background': {
      const im: string[] = [], po: string[] = [], si: string[] = [], re: string[] = []; let col = 'transparent';
      for (const l of split(v, ',')) {
        const [a, b] = split(l, '/'), img: string[] = [], pos: string[] = [], rep: string[] = []; let size = 'auto';
        const eat = (t: string) => { if (/gradient\(|^url\(|^var\(--(icons|art|emb|yarn|logo|wool)\)/.test(t)) img.push(t); else if (isColor(t)) col = t; else if (/repeat/.test(t)) rep.push(t); else pos.push(t); };
        split(a, ' ').forEach(eat); if (b) { const t = split(b, ' '), s = t.filter((x) => /^(auto|cover|contain|[-.\d]|calc)/.test(x)); size = s.join(' '); t.filter((x) => !s.includes(x)).forEach(eat); }
        if (img.length) { im.push(img[0]); po.push(pos.join(' ') || '0 0'); si.push(size); re.push(rep[0] ?? 'repeat'); }
      }
      return [['background-image', im.join(',') || 'none'], ['background-position', po.join(',') || '0 0'], ['background-size', si.join(',') || 'auto'], ['background-repeat', re.join(',') || 'repeat'], ['background-color', col]];
    }
    default: return [[k, v]];
  }
}
/** 一串 'a:b;c:d' */
export function decls(s: string): [string, string][] {
  const o: [string, string][] = []; for (const d of split(s, ';')) { const i = d.indexOf(':'); if (i > 0) o.push(...expand(d.slice(0, i).trim(), d.slice(i + 1).trim())); } return o;
}
