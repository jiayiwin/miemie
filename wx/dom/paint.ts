/** 把元素树变成一串四边形，画到屏幕上。
 *  字一个个存，底布、小图示、影子按内容存，都放进几页图集；什么都没变的时候，直接重画上回那一串 */
import { platform, screen, win } from '../env';
import { CanvasEl, from, ImgEl, pic, sketch, tidy, type Real } from './canvas';
import { call, css, ev, gradient, len, num, place, rgba, shadows, split, transform, type Grad, type Len, type RGBA, type Stop } from './css';
import { body, dirt, El, HTMLInputElement, positioned, type Frag } from './dom';
import { adv, canvasFont, textW, upDown } from './font';
import { at, box, ID, inv, mul, own, shift, slot, type M } from './geo';
import { drop, fade, FLAT, haze, List, PLAIN, spread, target, tex, tint, toned, wipe, type Clip, type Tex } from './gpu';
import type { Bag, Inh } from './style';
import { drawSvg, type SvgDoc } from './svg';

/* ================= 图集 ================= */
/** 一页多大。安卓开小页，占的地方跟着用量走。比一页还大的（横屏时一长条的影子）量身单开一页，不能截短 */
const PW = platform === 'android' ? 1024 : 2048, PH = 1024;
class Page { t: Tex | null = null; rows: [y: number, h: number, x: number][] = []; end = 0; gen = 0; used = 0; constructor(readonly w = PW, readonly h = PH) {} get tex() { return (this.t ??= tex(this.w, this.h)); } get plain() { return this.w === PW && this.h === PH; } }
export interface Slot { p: Page; g: number; x: number; y: number; w: number; h: number }
const pages: Page[] = [], ok = (s: Slot | undefined): s is Slot => !!s && s.g === s.p.gen && ((s.p.used = dirt.turn), true);
function fit(p: Page, w: number, h: number): Slot | null {
  let r = p.rows.find((r) => r[1] >= h && r[1] <= h * 1.3 + 4 && r[2] + w <= p.w); if (!r) { if (w > p.w || p.end + h > p.h) return null; const H = Math.min(p.h - p.end, Math.ceil(h / 4) * 4); r = [p.end, H, 0]; p.rows.push(r); p.end += H; }
  const s: Slot = { p, g: p.gen, x: r[2], y: r[0], w: w - 1, h: h - 1 }; r[2] += w; p.used = dirt.turn; return s;
}
/** 要一块地方。放不下就把最久没用的那页整页腾出来，这一回正用着的不动 */
function room(w: number, h: number): Slot {
  w++; h++; for (const p of pages) { const s = fit(p, w, h); if (s) return s; }
  if (w > PW || h > PH) { const p = new Page(w, h); pages.push(p); return fit(p, w, h)!; }
  const own = pages.filter((q) => q.plain); let p = own.length < 3 ? undefined : own.filter((q) => q.used < dirt.turn).sort((a, b) => a.used - b.used)[0]; if (p) { p.gen++; p.rows = []; p.end = 0; } else pages.push((p = new Page())); return fit(p, w, h)!;
}
/** 多开出来又闲了一阵的页还回去 */
function spare() { let n = platform === 'android' ? 2 : 3; for (let i = 0; i < pages.length; i++) { const p = pages[i]; if ((p.plain && n-- > 0) || p.used >= dirt.turn - 20) continue; drop(p.t); p.t = null; p.gen++; pages.splice(i--, 1); } }

/** 等着画的：先记下，整串排完以后一起画、一起传 */
interface Job { s: Slot; f: (x: Real) => void } let jobs: Job[] = [];
interface Haze { s: Slot; t: Tex; sx: number; sy: number; sw: number; sh: number; w: number; h: number; b: number } let mist: Haze[] = [];
const tmp = new List();
function draw2d() {
  const l = jobs; jobs = []; let i = 0;
  while (i < l.length) {
    const lot: [Job, number, number][] = []; let x = 0, y = 0, row = 0, mw = 0;
    for (; i < l.length; i++) { const j = l[i], w = j.s.w + 2, h = j.s.h + 2; if (x && x + w > 1024) { x = 0; y += row; row = 0; } if (lot.length && y + h > 1024) break; lot.push([j, x + 1, y + 1]); x += w; row = Math.max(row, h); mw = Math.max(mw, x); }
    const s = sketch(mw, y + row, (c) => { for (const [j, X, Y] of lot) { c.save(); c.translate(X, Y); j.f(c); c.restore(); } });
    for (const p of new Set(lot.map(([j]) => j.s.p))) { target(p.tex); tmp.reset(); tmp.b = 1; for (const [{ s: q }, X, Y] of lot) if (q.p === p) from(tmp, s, X, Y, q.w, q.h, q.x, q.y); tmp.flush(); }
  }
}
/** 糊得一样开的，排在一起糊一次 */
function blur() {
  const by = new Map<number, Haze[]>(); for (const h of mist) { const l = by.get(h.b); if (l) l.push(h); else by.set(h.b, [h]); } mist = [];
  for (const [b, l] of by) { const [q, pad] = spread(b); let i = 0; while (i < l.length) {
    const lot: [Haze, number, number][] = []; let x = 0, y = 0, row = 0, mw = 0; for (; i < l.length; i++) { const h = l[i], w = h.s.w, t = h.s.h; if (x && x + w > 1024) { x = 0; y += row; row = 0; } if (lot.length && y + t > 1024) break; lot.push([h, x, y]); x += w; row = Math.max(row, t); mw = Math.max(mw, x); }
    const r = haze(mw * q - pad * 2, (y + row) * q - pad * 2, b, (L, m) => { for (const [h, X, Y] of lot) L.quad(h.t, h.sx, h.sy, h.sw, h.sh, m, X * q, Y * q, h.w, h.h); });
    for (const p of new Set(lot.map(([h]) => h.s.p))) { target(p.tex); tmp.reset(); tmp.b = 1; for (const [{ s }, X, Y] of lot) if (s.p === p) tmp.quad(r.t, X, Y, s.w, s.h, ID, s.x, s.y, s.w, s.h, 0xffffffff, PLAIN, 0); tmp.flush(); }
  } }
}

/* ================= 影子 ================= */
/** 糊好的一块：四周多出 pad，一格顶 q 像素（都按栅格像素算） */ interface Air { s: Slot; pad: number; q: number }
const airs = new Map<string, Air>();
function air(key: string, t: Tex, sx: number, sy: number, sw: number, sh: number, w: number, h: number, b: number): Air {
  b = Math.max(0.3, Math.round(b * 4) / 4); const k = `${key}|${w.toFixed(1)}|${h.toFixed(1)}|${b}`; let a = airs.get(k); if (a && ok(a.s)) return a;
  const [q, pad] = spread(b), s = room(Math.ceil((w + pad * 2) / q), Math.ceil((h + pad * 2) / q)); a = { s, pad, q }; mist.push({ s, t, sx, sy, sw, sh, w, h, b }); if (airs.size > 2500) for (const [n, v] of airs) if (v.s.g !== v.s.p.gen) airs.delete(n); airs.set(k, a); return a;
}

/* ================= 落笔 ================= */
const L = new List(); let D = 2, full = [0, 0, 1, 1], blank: Tex | null = null;
interface Zone extends Clip { /** 在屏幕上最多到哪儿 */ d: number[] }
interface Drop { dx: number; dy: number; /** 模糊（css px，标准差） */ b: number; c: RGBA }
/** 往下传的：透明度、裁剪、亮度饱和度、只剩剪影时涂什么、正在画影子、每 css px 多少像素 */
interface Pen { a: number; clip: Zone | null; tone: number; ink: RGBA | null; sh: Drop | null; rs: number }
const away = (m: M, x: number, y: number, w: number, h: number, p: Pen) => { const b = box(m, x, y, w, h), z = p.clip ? p.clip.d : full, g = p.sh ? p.sh.b * 3 * D : 0, X = p.sh ? p.sh.dx : 0, Y = p.sh ? p.sh.dy : 0; return b[2] + X + g < z[0] || b[3] + Y + g < z[1] || b[0] + X - g > z[2] || b[1] + Y - g > z[3]; };
/** 一块图贴在 (x,y,w,h)。col：只用它的形状，涂这个颜色 */
function put(key: string, t: Tex, sx: number, sy: number, sw: number, sh: number, m: M, x: number, y: number, w: number, h: number, p: Pen, col: RGBA | null = null, inset = 0.5) {
  L.clip = p.clip; const d = p.sh; if (d) {
    const c = tint(d.c[0], d.c[1], d.c[2], d.c[3] * p.a), n: M = [m[0], m[1], m[2], m[3], m[4] + d.dx, m[5] + d.dy]; if (d.b * p.rs < 0.2) { L.quad(t, sx, sy, sw, sh, n, x, y, w, h, c, FLAT, inset); return; }
    const k = p.rs, a = air(key, t, sx, sy, sw, sh, w * k, h * k, d.b * k), s = a.s; L.quad(s.p.tex, s.x, s.y, s.w, s.h, n, x - a.pad / k, y - a.pad / k, (s.w * a.q) / k, (s.h * a.q) / k, c, FLAT); return;
  }
  const i = p.ink ?? col; if (i) L.quad(t, sx, sy, sw, sh, m, x, y, w, h, tint(i[0], i[1], i[2], i[3] * p.a), FLAT, inset); else L.quad(t, sx, sy, sw, sh, m, x, y, w, h, fade(p.a), p.tone, inset);
}
const plain = () => { if (!blank) { blank = tex(8, 8); target(blank); wipe(1, 1, 1, 1); } return blank; };
const fill = (m: M, x: number, y: number, w: number, h: number, c: RGBA, p: Pen) => { if (c[3] > 0 && !away(m, x, y, w, h, p)) put('w', plain(), 2, 2, 4, 4, m, x, y, w, h, p, c, 0); };
/** 用 2D 画的一块（css 尺寸 w×h，四周多留 pad，每 css px 画 k 像素），存进图集 */
const stamps = new Map<string, Slot>();
function stamp(key: string, w: number, h: number, pad: number, k: number, f: (x: Real) => void): Slot { let s = stamps.get(key); if (ok(s)) return s; s = room(Math.ceil((w + pad * 2) * k), Math.ceil((h + pad * 2) * k)); jobs.push({ s, f: (x) => { x.scale(k, k); x.translate(pad, pad); f(x); } }); if (stamps.size > 1500) for (const [n, v] of stamps) if (v.g !== v.p.gen) stamps.delete(n); stamps.set(key, s); return s; }
const lay = (key: string, s: Slot, m: M, x: number, y: number, k: number, p: Pen, col: RGBA | null = null) => put(key, s.p.tex, s.x, s.y, s.w, s.h, m, x, y, s.w / k, s.h / k, p, col);

/* ================= 字 ================= */
/** 一种字体、一个字号（像素）、描不描边：每个字存一格白的，画的时候再着色 */
interface Face { id: string; ff: string; px: number; sw: number; pad: number; up: number; h: number; m: Map<string, Slot> }
const kinds = new Map<string, Face>();
function face(ff: string, px: number, sw: number): Face { const id = `${ff}|${px}|${sw}`; let f = kinds.get(id); if (!f) { const pad = Math.ceil(px * 0.14 + sw / 2) + 1, up = Math.ceil(px); f = { id, ff, px, sw, pad, up, h: up + Math.ceil(px * 0.34) + pad * 2, m: new Map() }; if (kinds.size > 160) kinds.clear(); kinds.set(id, f); } return f; }
function glyph(f: Face, c: string): Slot { let s = f.m.get(c); if (ok(s)) return s; s = room(Math.ceil(adv(f.ff, c) * f.px) + f.pad * 2, f.h); jobs.push({ s, f: (x) => { x.font = canvasFont(f.px, f.ff); x.textBaseline = 'alphabetic'; x.textAlign = 'left'; if (f.sw) { x.strokeStyle = '#fff'; x.lineWidth = f.sw; x.lineJoin = 'round'; x.strokeText(c, f.pad, f.pad + f.up); } else { x.fillStyle = '#fff'; x.fillText(c, f.pad, f.pad + f.up); } } }); f.m.set(c, s); return s; }
/** 新字体装上了，存着的字都不算数 */
export const reface = () => { kinds.clear(); dirt.paint = dirt.any = true; };
/** 一行字，基线从 (x,y) 起 */
function type(s: string, i: Inh, m: M, x: number, y: number, p: Pen, tone: RGBA = rgba(i.color)) {
  const fs = i.fs, W = textW(s, fs, i.ff, i.ls); if (!s || away(m, x - fs * 0.4, y - fs * 1.3, W + fs * 0.8, fs * 2, p)) return; const px = Math.max(1, Math.round(fs * p.rs * 4) / 4), k = px / fs, flat = !m[1] && !m[2] && Math.abs(m[0] - k) < k * 0.02 && Math.abs(m[3] - k) < k * 0.02;
  const row = (f: Face, c: RGBA, dx: number, dy: number, q: Pen) => {
    let X = x; const Y = y + dy, up = f.pad + f.up, gy = Math.round(m[3] * Y + m[5]) - up; for (const ch of s) { const a = adv(f.ff, ch) * fs + i.ls; if (ch !== ' ' && ch !== '\u3000' && ch !== '\u00a0') { const g = glyph(f, ch), n = q.sh ? f.id + ch : ''; if (flat) put(n, g.p.tex, g.x, g.y, g.w, g.h, ID, Math.round(m[0] * (X + dx) + m[4]) - f.pad, gy, g.w, g.h, q.sh ? { ...q, rs: 1, sh: { ...q.sh, b: q.sh.b * q.rs } } : q, c, 0); else put(n, g.p.tex, g.x + 0.5, g.y + 0.5, g.w - 1, g.h - 1, m, X + dx - (f.pad - 0.5) / k, Y - (up - 0.5) / k, (g.w - 1) / k, (g.h - 1) / k, q, c, 0); /* 四边各让半个像素：斜着取样会沾到格子外头，那里可能是上一茬字留下的 */ } X += a; }
  };
  const f = face(i.ff, px, 0), S = i.sw ? face(i.ff, px, Math.round(i.sw * p.rs * 4) / 4) : null;
  if (!p.sh && i.ts !== 'none') { const l = shadows(i.ts, fs); for (let j = l.length; j-- > 0; ) { const t = l[j], c = rgba(t.c); if (!t.b) row(S ?? f, c, t.x, t.y, p); else row(S ?? f, c, 0, 0, { ...p, sh: { dx: m[0] * t.x + m[2] * t.y, dy: m[1] * t.x + m[3] * t.y, b: t.b / 2, c } }); } }
  if (S) row(S, rgba(i.sc), 0, 0, p); row(f, tone, 0, 0, p);
}
/** 块 b 里头的一段。行内那几层自己的透明度也算上 */
function frag(f: Frag, b: El, m: M, p: Pen) { const i = f.e.cs!.inh; if (i.vis === 'hidden' || !f.s) return; let a = 1; for (let q: El | null = f.e; q && q !== b && q !== b.host; q = q.parentNode) { const o = q.fx?.opacity ?? q.cs?.own.opacity; if (o !== undefined) a *= +o; } if (a > 0.003) type(f.s, i, m, f.x, f.y, a < 1 ? { ...p, a: p.a * a } : p); }
/** 输入框里的字：自己居中 */
function field(e: HTMLInputElement, m: M, p: Pen) { if (e.type !== 'text') return; const i = e.cs!.inh, s = e.value || e.placeholder; if (!s) return; const w = textW(s, i.fs, i.ff, i.ls), W = e.w - e.pl - e.pr, [u, d] = upDown(i.fs, i.ff), x = i.ta === 'center' ? (W - w) / 2 : i.ta === 'right' ? W - w : 0, y = e.pt + (e.h - e.pt - e.pb - u - d) / 2 + u; type(s, i, m, e.pl + Math.max(0, x), y, e.value ? p : { ...p, a: p.a * 0.55 }); }

/* ================= 底色、渐变、圆角 ================= */
/** 四个角的横、竖半径，左上起顺时针 */
function radii(s: string | undefined, w: number, h: number): number[] | null {
  if (!s || s === '0') return null; const [a, b] = split(s, '/'), q = (t: string) => { const l = split(t, ' '); return [l[0], l[1] ?? l[0], l[2] ?? l[0], l[3] ?? l[1] ?? l[0]].map((v) => len(v)); }, X = q(a).map((l) => ev(l, w)), Y = (b ? q(b) : q(a)).map((l) => ev(l, h)), z = (v: number) => v || 1e-6, k = Math.min(1, w / z(X[0] + X[1]), w / z(X[3] + X[2]), h / z(Y[0] + Y[3]), h / z(Y[1] + Y[2])); return X.flatMap((v, i) => [v * k, Y[i] * k]);
}
/** 圆角矩形，g 往外扩 */
function path(x: Real, w: number, h: number, r: number[] | null, g = 0) {
  const X = -g, Y = -g; w += 2 * g; h += 2 * g; x.beginPath(); if (!r) { x.rect(X, Y, w, h); return; } const q = r.map((v) => (v ? Math.max(0, v + g) : 0)), K = 0.4477152;
  x.moveTo(X + q[0], Y); x.lineTo(X + w - q[2], Y); x.bezierCurveTo(X + w - q[2] * K, Y, X + w, Y + q[3] * K, X + w, Y + q[3]); x.lineTo(X + w, Y + h - q[5]); x.bezierCurveTo(X + w, Y + h - q[5] * K, X + w - q[4] * K, Y + h, X + w - q[4], Y + h); x.lineTo(X + q[6], Y + h); x.bezierCurveTo(X + q[6] * K, Y + h, X, Y + h - q[7] * K, X, Y + h - q[7]); x.lineTo(X, Y + q[1]); x.bezierCurveTo(X, Y + q[1] * K, X + q[0] * K, Y, X + q[0], Y); x.closePath();
}
/** 色标的位置补全（没写的摊匀，往回走的拉平），换成 0~1。transparent 借隔壁的颜色，不然中间会发灰 */
function stops(st: Stop[], base: number): [number, RGBA][] {
  const at = st.map(([, l]) => (l === null ? NaN : ev(l, base) / (base || 1))); if (isNaN(at[0])) at[0] = 0; const n = at.length - 1; if (isNaN(at[n])) at[n] = Math.max(1, ...at.filter((v) => !isNaN(v))); let hi = -1e9; for (let i = 0; i <= n; i++) { if (isNaN(at[i])) { let j = i; while (isNaN(at[j])) j++; const a = at[i - 1], d = (at[j] - a) / (j - i + 1); for (let k = i; k < j; k++) at[k] = a + d * (k - i + 1); } hi = at[i] = Math.max(hi, at[i]); }
  const o: [number, RGBA][] = [], c = st.map(([s]) => rgba(s)); for (let i = 0; i <= n; i++) { const v = c[i]; if (v[3] > 0) { o.push([at[i], v]); continue; } for (const q of [c[i - 1], c[i + 1]]) if (q) o.push([at[i], [q[0], q[1], q[2], 0]]); } return o;
}
const mix = (l: [number, RGBA][], t: number): RGBA => { if (t <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (t <= l[i][0]) { const [a, p] = l[i - 1], [b, q] = l[i], k = b > a ? (t - a) / (b - a) : 1; return [0, 1, 2, 3].map((j) => p[j] + (q[j] - p[j]) * k) as unknown as RGBA; } return l[l.length - 1][1]; };
/** 把已经描好的路径（或者整个 w×h）填上渐变 */
function pour(x: Real, g: Grad, w: number, h: number, mask: string | undefined) {
  if (g.k === 'lin') { const s = Math.sin(g.ang), c = -Math.cos(g.ang), l = Math.abs(w * s) + Math.abs(h * c), st = stops(g.st, l), q = x.createLinearGradient(w / 2 - (s * l) / 2, h / 2 - (c * l) / 2, w / 2 + (s * l) / 2, h / 2 + (c * l) / 2); for (const [t, v] of st) q.addColorStop(Math.max(0, Math.min(1, t)), css(v)); x.fillStyle = q; x.fill(); return; }
  if (g.k === 'rad') {
    const cx = ev(g.at[0], w), cy = ev(g.at[1], h), fx = Math.max(cx, w - cx), fy = Math.max(cy, h - cy); let rx: number, ry: number; if (g.size === 'far') { if (g.round) rx = ry = Math.hypot(fx, fy); else { rx = fx * Math.SQRT2; ry = fy * Math.SQRT2; } } else if (g.size === 'near') { rx = Math.min(cx, w - cx); ry = Math.min(cy, h - cy); if (g.round) rx = ry = Math.min(rx, ry); } else { rx = ev(g.size[0], w); ry = ev(g.size[1], h); }
    const st = stops(g.st, rx), m = Math.max(1, st[st.length - 1][0]); x.save(); x.translate(cx, cy); x.scale(1, ry / rx || 1); const q = x.createRadialGradient(0, 0, 0, 0, 0, rx * m); for (const [t, v] of st) q.addColorStop(Math.max(0, Math.min(1, t / m)), css(v)); x.fillStyle = q; x.fill(); x.restore(); return;
  }
  // 圆锥渐变 2D 画布不一定有：切成一瓣瓣
  const st = stops(g.st.map(([c, l]): Stop => [c, l === null ? null : ev(l, 1)]), 1), mk = mask ? gradient(mask) : null, R = Math.hypot(w, h) / 2, ms = mk ? stops(mk.st, R) : null, N = 120; for (let i = 0; i < N; i++) { const c = mix(st, (i + 0.5) / N); if (c[3] < 0.004) continue; const a = g.from + (i / N) * Math.PI * 2 - Math.PI / 2, b = a + (Math.PI * 2) / N + 0.004; let f: string | CanvasGradient = css(c); if (ms) { const q = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R); for (const [t, v] of ms) q.addColorStop(Math.max(0, Math.min(1, t)), css(c, c[3] * v[3])); f = q; } x.fillStyle = f; x.beginPath(); x.moveTo(w / 2, h / 2); x.lineTo(w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R); x.lineTo(w / 2 + Math.cos(b) * R, h / 2 + Math.sin(b) * R); x.closePath(); x.fill(); }
}
/** background-size 的一项 → 宽高 */
const sized = (s: string, w: number, h: number, nw: number, nh: number): [number, number] => { if (!s || s === 'auto') return nw ? [nw, nh] : [w, h]; const [a, b] = split(s, ' '), x = a === 'auto' ? NaN : ev(len(a), w), y = !b || b === 'auto' ? NaN : ev(len(b), h); return isNaN(x) ? [nh ? (y * nw) / nh : w, y] : isNaN(y) ? [x, nw ? (x * nh) / nw : h] : [x, y]; };
const link = (s: string) => (s.startsWith('url(') ? call(s)![1].replace(/^["']|["']$/g, '') : null);
/** 图片当底：只取盒子里看得见的那块，铺满的一张张铺 */
function photo(e: El, u: string, size: string, pos: string, rep: string, m: M, p: Pen) {
  const P = pic(u), t = P.take(); if (!t) return; const w = e.w, h = e.h, [iw, ih] = sized(size, w, h, P.w, P.h), a = place(pos), X = ev(a[0], w - iw), Y = ev(a[1], h - ih); if (!(iw > 0) || !(ih > 0)) return;
  const one = (X: number, Y: number) => { const x0 = Math.max(0, X), y0 = Math.max(0, Y), x1 = Math.min(w, X + iw), y1 = Math.min(h, Y + ih); if (x1 - x0 < 0.01 || y1 - y0 < 0.01 || away(m, x0, y0, x1 - x0, y1 - y0, p)) return; const sx = ((x0 - X) / iw) * t.w, sy = ((y0 - Y) / ih) * t.h, sw = ((x1 - x0) / iw) * t.w, sh = ((y1 - y0) / ih) * t.h; put(p.sh ? `${P.name}|${sx | 0}|${sy | 0}` : '', t, sx, sy, sw, sh, m, x0, y0, x1 - x0, y1 - y0, p); };
  if (rep === 'no-repeat' || (iw >= w - 0.01 && ih >= h - 0.01)) { one(X, Y); return; } const rx = rep !== 'repeat-y', ry = rep !== 'repeat-x', x0 = rx ? X - Math.ceil(X / iw) * iw : X, y0 = ry ? Y - Math.ceil(Y / ih) * ih : Y; for (let y = y0; y < h; y += ih) { for (let x = x0; x < w; x += iw) { one(x, y); if (!rx) break; } if (!ry) break; }
}
/** 虚线：几段一循环，首尾都是实的 */
const dashes = (l: number, w: number): [number, number] => { const d = w * (w >= 3 ? 2 : 3), g = w * (w >= 3 ? 1 : 2), n = Math.max(1, Math.round((l - d) / (d + g))); return [d, Math.max(0.1, (l - d) / n - d)]; };
function edge(e: El, w: number, c: RGBA, off: number, r: number[] | null, m: M, p: Pen) {
  const W = e.w, H = e.h, g = off + w / 2, k = p.rs, pad = Math.max(0, off + w) + 1, key = `o|${W.toFixed(1)}|${H.toFixed(1)}|${k}|${w}|${off}|${r?.join() ?? ''}|${c}`, s = stamp(key, W, H, pad, k, (x) => { path(x, W, H, r, g); x.strokeStyle = css(c); x.lineWidth = w; const q = r ? r.map((v) => (v ? Math.max(0, v + g) : 0)) : null, l = 2 * (W + H + 4 * g) - (q ? 0.4292 * (q[0] + q[1] + q[2] + q[3] + q[4] + q[5] + q[6] + q[7]) : 0), d = w * (w >= 3 ? 2 : 3), n = Math.max(4, Math.round(l / (d + w * (w >= 3 ? 1 : 2)))); x.setLineDash([d, l / n - d]); x.stroke(); }); lay(key, s, m, -pad, -pad, k, p);
}
const NO: RGBA = [0, 0, 0, 0];
interface Kept { cs: unknown; bc: string; k: number; w: number; h: number; s: Slot; key: string } const kept = new WeakMap<El, Kept>();
function dress(e: El, o: Bag, i: Inh, m: M, p: Pen) {
  const w = e.w, h = e.h, bs = o['box-shadow'], im = o['background-image'], bc = e.fx?.['background-color'] ?? o['background-color'] ?? 'transparent', has = !!im && im !== 'none', rs = o['border-radius'], grad = has && im.includes('gradient('); let c = rgba(bc);
  if (bs && bs !== 'none' && !p.sh) { const l = shadows(bs, i.fs).filter((s) => !s.inset); for (let j = l.length; j-- > 0; ) { const s = l[j], W = w + s.s * 2, H = h + s.s * 2, k = Math.min(p.rs, 480 / Math.max(W, H)), r = radii(rs, w, h), key = `r|${W.toFixed(1)}|${H.toFixed(1)}|${k.toFixed(2)}|${rs}|${s.s}`, z = stamp(key, W, H, 0, k, (x) => { x.translate(s.s, s.s); path(x, w, h, r, s.s); x.fillStyle = '#fff'; x.fill(); }), q: Pen = { ...p, rs: k, sh: { dx: m[0] * s.x + m[2] * s.y, dy: m[1] * s.x + m[3] * s.y, b: s.b / 2, c: rgba(s.c) } }; if (!away(m, -s.s, -s.s, W, H, q)) lay(key, z, m, -s.s, -s.s, k, q); } }
  const photos = () => { const l = split(im, ','), ss = split(o['background-size'] ?? 'auto', ','), pp = split(o['background-position'] ?? '0 0', ','), rr = split(o['background-repeat'] ?? 'repeat', ','); for (let j = l.length; j-- > 0; ) { const u = link(l[j]); if (u) photo(e, u, ss[j] ?? ss[0], pp[j] ?? pp[0], rr[j] ?? rr[0], m, p); } };
  const inner = !!bs && bs.includes('inset') && !p.sh, under = grad && im.includes('url('); if (under) { fill(m, 0, 0, w, h, c, p); photos(); c = NO; }
  if ((grad || c[3] > 0 || inner) && w > 0 && h > 0) {
    if (!grad && !inner && (!rs || rs === '0')) fill(m, 0, 0, w, h, c, p);
    else if (!away(m, 0, 0, w, h, p)) {
      const old = kept.get(e); let k = p.rs, o2 = 0; /* 铺满屏的底色缩小了存；往外多画两格，不然拉大以后屏幕边上会漏出一线底下的画面 */ if (!rs && w * h * k * k > 3e5) { k = 256 / Math.max(w, h); o2 = 2 / k; } let s: Slot, key: string; if (old && old.cs === e.cs && old.bc === bc && old.k === k && old.w === w && old.h === h && ok(old.s)) { s = old.s; key = old.key; }
      else {
        const l = grad ? split(im, ',') : [], ss = split(o['background-size'] ?? 'auto', ','), pp = split(o['background-position'] ?? '0 0', ','), rr = split(o['background-repeat'] ?? 'repeat', ','), r = radii(rs, w, h), mask = o.mask, box = (x: Real) => { if (!o2) return path(x, w, h, r); x.beginPath(); x.rect(-o2, -o2, w + o2 * 2, h + o2 * 2); }; key = `b|${w.toFixed(1)}|${h.toFixed(1)}|${k.toFixed(2)}|${rs ?? ''}|${bc}|${im ?? ''}|${o['background-size'] ?? ''}|${o['background-position'] ?? ''}|${bs ?? ''}|${mask ?? ''}`;
        s = stamp(key, w, h, o2, k, (x) => {
          box(x); if (c[3] > 0) { x.fillStyle = css(c); x.fill(); }
          for (let j = l.length; j-- > 0; ) { const g = gradient(l[j]); if (!g) continue; const z = ss[j] ?? ss[0], [tw, th] = sized(z, w, h, 0, 0); if (z === 'auto' || (tw >= w && th >= h)) { box(x); pour(x, g, w, h, mask); continue; } const a = place(pp[j] ?? '0 0'), X = ev(a[0], w - tw), Y = ev(a[1], h - th), q = rr[j] ?? 'repeat'; for (let y = Y; y < h; y += th) { for (let u = X; u < w; u += tw) { x.save(); x.translate(u, y); path(x, Math.min(tw, w - u), Math.min(th, h - y), null); pour(x, g, tw, th, undefined); x.restore(); if (q === 'no-repeat' || q === 'repeat-y') break; } if (q === 'no-repeat' || q === 'repeat-x') break; } }
          if (inner) { const l = shadows(bs, i.fs).filter((s) => s.inset); for (let j = l.length; j-- > 0; ) { const q = l[j]; x.save(); path(x, w, h, r); x.clip(); x.shadowColor = q.c; x.shadowBlur = q.b * k; x.shadowOffsetX = q.x * k; x.shadowOffsetY = q.y * k; x.strokeStyle = '#000'; x.lineWidth = 12; path(x, w, h, r, 6 - q.s); x.stroke(); x.restore(); } }
        }); kept.set(e, { cs: e.cs, bc, k, w, h, s, key });
      }
      lay(key, s, m, -o2, -o2, k, p);
    }
  }
  if (has && !under) photos();
  const bl = o['border-left-width']; if (bl && bl !== '0') { const t = num(bl), v = rgba(o['border-left-color'] ?? 'transparent'), [d, g] = dashes(h, t); if (t > 0 && v[3] > 0) for (let y = 0; y < h; y += d + g) fill(m, 0, y, t, Math.min(d, h - y), v, p); }
}
/** SVG 小图示 */
const docs = new Map<SvgDoc, number>();
function icon(e: El, m: M, p: Pen) { const d = e.svg!, w = e.w, h = e.h; if (!w || !h || away(m, -w * 0.2, -h * 0.2, w * 1.4, h * 1.4, p)) return; let n = docs.get(d); if (n === undefined) docs.set(d, (n = docs.size)); const tall = !!e.closest('.ro.tall'), pad = Math.ceil(w * 0.12) + 1, key = `s|${n}|${w.toFixed(1)}|${h.toFixed(1)}|${p.rs}|${tall}`, s = stamp(key, w, h, pad, p.rs, (x) => drawSvg(x, d, w, h, { family: (f) => canvasFont(10, f).replace(/^[\d.]+px /, ''), ...(tall ? { ph: { rot: -Math.PI / 2, scale: 0.86 } } : {}) })); lay(key, s, m, -pad, -pad, p.rs, p); }
/** 画布、图片：正好一格对一格的时候，对齐到整像素 */
function picture(e: CanvasEl | ImgEl, o: Bag, m: M, p: Pen) {
  const t = e.take(); if (!t || !e.w || !e.h || away(m, 0, 0, e.w, e.h, p)) return; const key = p.sh ? (e instanceof CanvasEl ? `c${e.no}.${e.rev}` : 'i' + e.src) : '', r = o['border-radius'];
  if (r && r !== '0' && !p.sh) { const i = inv(m), q = num(split(split(r, '/')[0], ' ')[0]); if (i) { const k = 1 / p.rs, d = box(m, 0, 0, e.w, e.h); p = { ...p, clip: { inv: i, r: [0, 0, e.w, e.h], f: [k, k, k, k], q, d } }; } }
  if (!p.sh && !m[1] && !m[2] && m[0] > 0 && Math.abs(e.w * m[0] - t.w) < 1.01 && Math.abs(e.h * m[3] - t.h) < 1.01) put('', t, 0, 0, t.w, t.h, ID, Math.round(m[4]), Math.round(m[5]), t.w, t.h, p, null, 0); else put(key, t, 0, 0, t.w, t.h, m, 0, 0, e.w, e.h, p, null, 0);
}

/* ================= 滤镜、裁剪 ================= */
interface Sift { br: number; sat: number; op: number; ds: { x: number; y: number; b: number; c: RGBA } | null } const sifts = new Map<string, Sift>();
function sift(s: string): Sift { let f = sifts.get(s); if (f) return f; f = { br: 1, sat: 1, op: 1, ds: null }; for (const t of split(s, ' ')) { const c = call(t); if (!c) continue; if (c[0] === 'brightness') f.br *= +c[1]; else if (c[0] === 'saturate') f.sat *= +c[1]; else if (c[0] === 'opacity') f.op *= +c[1]; else if (c[0] === 'drop-shadow') { const d = shadows(c[1])[0]; f.ds = { x: d.x, y: d.y, b: d.b, c: rgba(d.c) }; } } if (sifts.size > 200) sifts.clear(); sifts.set(s, f); return f; }
const cuts = (o: Bag) => /hidden|auto/.test((o['overflow-x'] ?? '') + (o['overflow-y'] ?? ''));
/** e 里头的东西只露在 e 的盒子里。遮罩（边上渐隐）也在这儿 */
function trim(e: El, o: Bag, m: M, p: Pen): Zone | null {
  const i = inv(m); if (!i) return p.clip; const w = e.w, h = e.h, k = 1 / p.rs, r = [-k / 2, -k / 2, w + k / 2, h + k / 2], f = [k, k, k, k], g = o.mask ? gradient(o.mask) : null;
  if (g?.k === 'lin') { const up = Math.abs(g.ang - Math.PI) < 0.01, l = up ? h : w, st = g.st.map(([c, at], j) => [rgba(c)[3], at === null ? (j ? l : 0) : ev(at, l)]); if (up) { const a = st[st.length - 2][1]; r[3] = h; f[3] = Math.max(k, h - a); } else { r[0] = 0; r[2] = w; f[0] = Math.max(k, st[1][1]); f[2] = Math.max(k, w - st[2][1]); if (f[0] === k) r[0] = -k / 2; if (f[2] === k) r[2] = w + k / 2; } }
  let d = box(m, r[0], r[1], r[2] - r[0], r[3] - r[1]) as number[]; const z = p.clip; if (!z) { if (!g && d[0] <= 0.5 && d[1] <= 0.5 && d[2] >= full[2] - 0.5 && d[3] >= full[3] - 0.5) return null; return { inv: i, r, f, d }; }
  const q = mul(z.inv, m); if (Math.abs(q[1]) > 1e-3 || Math.abs(q[2]) > 1e-3) { const b = box(q, 0, 0, w, h), y = z.r; return b[0] >= y[0] && b[1] >= y[1] && b[2] <= y[2] && b[3] <= y[3] ? { inv: i, r, f, d } : z; }
  const s = [(z.r[0] - q[4]) / q[0], (z.r[1] - q[5]) / q[3], (z.r[2] - q[4]) / q[0], (z.r[3] - q[5]) / q[3]], v = [z.f[0] / q[0], z.f[1] / q[3], z.f[2] / q[0], z.f[3] / q[3]]; for (const j of [0, 1]) if (s[j] > r[j]) { r[j] = s[j]; f[j] = v[j]; } for (const j of [2, 3]) if (s[j] < r[j]) { r[j] = s[j]; f[j] = v[j]; } d = [Math.max(d[0], z.d[0]), Math.max(d[1], z.d[1]), Math.min(d[2], z.d[2]), Math.min(d[3], z.d[3])]; return { inv: i, r, f, d };
}

/* ================= 一层层画下去 ================= */
/** 自己的变换平时放大多少（正在动的不算，动画从 0 蹦到 1 的时候不能照 0 去栅格化） */
const grown = (o: Bag) => { let k = 1; if (o.scale && o.scale !== 'none') { const [a, b] = split(o.scale, ' ').map(Number); k *= Math.sqrt(Math.abs(a * (b ?? a))); } if (o.transform && o.transform.includes('scale')) for (const t of transform(o.transform)) if (t[0] === 1) k *= Math.sqrt(Math.abs((t[1] as number) * t[2])); return k > 0.05 ? k : 1; };
const above = (c: El) => { const o = c.cs!.own; return positioned(c) || (o.opacity !== undefined && o.opacity !== '1') || !!c.fx; };
/** 有定位的要等平铺的都画完再画。爹没有定位的，交给再往上那一层，跟网页的先后一样 */
type Late = [z: number, e: El, up: M, p: Pen];
function draw(e: El, up: M, p: Pen, late: Late[] | null) {
  const c = e.cs; if (!c || !e.laid) return; const o = c.own; if (o.display === 'none') return; e.drawn = dirt.turn; const op = e.fx?.opacity ?? (o.opacity === undefined ? 1 : +o.opacity); if (op <= 0.003) { if (!p.sh) ghost(e, up, p.clip); return; }
  const m = own(e, slot(up, e)), fl = e.fx?.filter ?? o.filter; if (Math.abs(m[0] * m[3] - m[1] * m[2]) < 1e-7) return; const k = o.scale || o.transform ? grown(o) : 1; if (op < 1 || k !== 1) p = { ...p, a: p.a * Math.min(1, op), rs: k === 1 ? p.rs : Math.max(0.25, Math.round(p.rs * k * 16) / 16) };
  if (fl && fl !== 'none') { const f = sift(fl); if (f.br !== 1 || f.sat !== 1 || f.op !== 1) p = f.br === 0 ? { ...p, ink: [0, 0, 0, f.op] } : { ...p, tone: toned(f.br, f.sat), a: p.a * f.op }; if (f.ds && !p.sh) inside(e, o, c.inh, m, late, { ...p, sh: { dx: m[0] * f.ds.x + m[2] * f.ds.y, dy: m[1] * f.ds.x + m[3] * f.ds.y, b: f.ds.b, c: f.ds.c } }); }
  inside(e, o, c.inh, m, late, p);
}
function inside(e: El, o: Bag, i: Inh, m: M, late: Late[] | null, p: Pen) {
  if (!p.sh) note(e, m, p.clip);
  if (i.vis !== 'hidden') { dress(e, o, i, m, p); if (e.svg) icon(e, m, p); else if (e instanceof CanvasEl || e instanceof ImgEl) picture(e, o, m, p); else if (e instanceof HTMLInputElement) field(e, m, p); if (!p.sh && o['outline-width'] && o['outline-width'] !== '0') edge(e, num(o['outline-width'], i.fs), rgba(o['outline-color']), o['outline-offset'] ? num(o['outline-offset'], i.fs) : 0, radii(o['border-radius'], e.w, e.h), m, p); }
  if (cuts(o) || (o.mask && o.mask.includes('linear'))) { const z = trim(e, o, m, p); if (z !== p.clip) p = { ...p, clip: z }; if (z && (z.d[0] >= z.d[2] || z.d[1] >= z.d[3])) return; }
  const q = e.scrollL || e.scrollT ? shift(m, -e.scrollL, -e.scrollT) : m, mine = late ?? [], each = (f: (c: El, z: number) => void) => { const one = (c: El | null) => { if (!c || !c.cs || !c.laid) return; const z = c.cs.own['z-index']; f(c, z && z !== 'auto' ? +z : 0); }; one(e.bef); for (const c of e.childNodes) if (c instanceof El) one(c); one(e.aft); }; let lo: [number, El][] | null = null;
  each((c, z) => { if (z < 0) (lo ??= []).push([z, c]); }); if (lo) for (const [, c] of (lo as [number, El][]).sort((a, b) => a[0] - b[0])) draw(c, q, p, null);
  each((c, z) => { if (z < 0) return; if (z > 0 || above(c)) mine.push([z, c, q, p]); else draw(c, q, p, mine); });
  if (e.frags) for (const f of e.frags) frag(f, e, q, p); for (const c of e.flow ?? []) if (c.tag === '#' && c.frags) { const n = shift(q, c.x, c.y); for (const f of c.frags) frag(f, c, n, p); }
  if (!late && mine.length) { if (mine.some(([z]) => z)) mine.sort((a, b) => a[0] - b[0]); for (const [, c, n, r] of mine) draw(c, n, r, null); }
}

/* ================= 点到了谁 ================= */
/** 照画的先后记下每个盒子在哪儿、被谁裁过，点的时候倒着找：看见什么就点到什么，不另算一套叠放 */
const spots: { e: El; m: M; z: Zone | null }[] = []; let sn = 0;
const note = (e: El, m: M, z: Zone | null) => { const s = spots[sn]; if (s) { s.e = e; s.m = m; s.z = z; } else spots.push({ e, m, z }); sn++; };
/** 全透明的不画，可照样点得到（滑条就是一块看不见的盖在上面），跟网页一样 */
function ghost(e: El, up: M, z: Zone | null) { const m = own(e, slot(up, e)), q = e.scrollL || e.scrollT ? shift(m, -e.scrollL, -e.scrollT) : m; note(e, m, z); for (const c of e.childNodes) if (c instanceof El && c.cs && c.laid && c.cs.own.display !== 'none') ghost(c, q, z); }
/** 窗口里 (x, y) 这一点最上面的是谁。没点着界面就是 null，那是点在三维画面上 */
export function hit(x: number, y: number): El | null {
  const X = x * D, Y = y * D;
  for (let i = sn; i-- > 0; ) {
    const { e, m, z } = spots[i], c = e.cs; if (!c || c.inh.pe === 'none' || c.inh.vis === 'hidden' || !e.w || !e.h || e === body) continue;
    const q = inv(m); if (!q) continue; const [u, v] = at(q, X, Y); if (u < 0 || v < 0 || u >= e.w || v >= e.h) continue; if (z) { const [a, b] = at(z.inv, X, Y); if (a < z.r[0] || b < z.r[1] || a > z.r[2] || b > z.r[3]) continue; }
    const t = e.host ?? e; let off = false; for (let p: El | null = t; p; p = p.parentNode) if (p.inert) { off = true; break; } if (!off) return t;
  }
  return null;
}

/* ================= 每帧 ================= */
let stale = true, lastW = 0, lastH = 0;
export const count = { builds: 0, quads: 0, runs: 0, /** 图集几页 */ get pages() { return pages.length; } };
/** 有没有要重画的。三维停着的时候，没有就一条命令都不发，屏幕上留着上一帧 */
export const stirred = () => dirt.paint || screen.width !== lastW || screen.height !== lastH;
/** 把界面画到屏幕上（画布里原来有什么都留着）。没变就重画上回的 */
export function paint() {
  const w = screen.width, h = screen.height; if (w !== lastW || h !== lastH) { lastW = w; lastH = h; dirt.paint = true; }
  if (dirt.paint) { dirt.paint = dirt.order = false; dirt.turn++; D = w / win.w; full = [0, 0, w, h]; sn = 0; L.reset(); draw(body, [D, 0, 0, D, 0, 0], { a: 1, clip: null, tone: PLAIN, ink: null, sh: null, rs: Math.round(D * 16) / 16 }, null); if (jobs.length) draw2d(); if (mist.length) blur(); stale = true; count.builds++; count.quads = L.n; count.runs = L.runs.length; if (dirt.turn % 40 === 0) { tidy(); spare(); } }
  target(null); L.flush(stale); stale = false;
}
