/** 界面里的 <canvas> 和 <img>。画布的内容放在显卡里：贴图片（布片、针脚、字模）是四边形，直接画过去；
 *  描线、填色、写字先记着，要用的时候再到公用的 2D 草稿上画一遍，传上去合起来。
 *  小游戏的 2D 画布能力各家不齐，用到的都尽量少：没有 roundRect、filter、合成模式 */
import { platform } from '../env';
import { image } from '../files';
import { rgba } from './css';
import { dirt, HTMLElement } from './dom';
import { remap, setRuler } from './font';
import { ID, mul, shift, type M } from './geo';
import { copy, drop, enter, fade, FLAT, gl, haze, lend, List, MAX, mips, MULT, onLeave, PLAIN, put, putBytes, read, target, tex, tint, way, wipe, WHITE, type Tex } from './gpu';

export type Real = CanvasRenderingContext2D;
interface Board { width: number; height: number; getContext(k: '2d', o?: object): Real }
const board = (w: number, h: number): [Board, Real] => { const c = wx.createCanvas() as unknown as Board; c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const ruler = board(16, 16)[1]; setRuler(ruler);

/* ================= 草稿 ================= */
export interface Sheet { w: number; h: number; c: Board; x: Real; t: Tex | null; /** 上回画到多大，下回先擦掉 */ uw: number; uh: number; at: number }
const SIZES = [[128, 128], [512, 128], [512, 512], [1024, 256], [1024, 1024], [2048, 512], [1024, 2048], [2048, 2048]].sort((a, b) => a[0] * a[1] - b[0] * b[1]), sheets: (Sheet | null)[] = SIZES.map(() => null); let clock = 0;
/** 拿一张够大的，擦干净，画上去 */
function stage(w: number, h: number, f: (x: Real) => void): Sheet {
  let i = SIZES.findIndex(([a, b]) => w <= a && h <= b); if (i < 0) i = SIZES.length - 1; let s = sheets[i]; if (!s) { const [W, H] = SIZES[i], [c, x] = board(W, H); sheets[i] = s = { w: W, h: H, c, x, t: null, uw: 0, uh: 0, at: 0 }; }
  const x = s.x; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, Math.min(s.w, Math.max(s.uw, w) + 2), Math.min(s.h, Math.max(s.uh, h) + 2)); s.uw = w; s.uh = h; s.at = clock; x.save(); f(x); x.restore(); return s;
}
/** 画完传上去。用 from() 搬走，下一次 sketch 会盖掉 */
export function sketch(w: number, h: number, f: (x: Real) => void): Sheet {
  const s = stage(w, h, f), t = (s.t ??= tex(s.w, s.h)); if (way.cv.bytes) { const d = s.x.getImageData(0, 0, w, h).data; putBytes(t, 0, 0, w, h, new Uint8Array(d.buffer, d.byteOffset, d.length)); } else put(t, s.c as unknown as TexImageSource, way.cv); return s;
}
/** 草稿上 (sx,sy) 起 w×h 那块，放到目标的 (x,y) */
export function from(l: List, s: Sheet, sx: number, sy: number, w: number, h: number, x: number, y: number) { const W = way.cv, fx = W.bytes || W.mul ? MULT : PLAIN; if (W.flip && !W.bytes) l.quad(s.t!, sx, s.h - sy, w, -h, ID, x, y, w, h, WHITE, fx, 0); else l.quad(s.t!, sx, sy, w, h, ID, x, y, w, h, WHITE, fx, 0); }
/** 大张的草稿不用了就还回去。每隔一会儿叫一次 */
export function tidy() { clock++; for (let i = 0; i < sheets.length; i++) { const s = sheets[i]; if (s && s.w * s.h > (platform === 'android' ? 2e5 : 5e5) && clock - s.at > 1) { drop(s.t); s.c.width = s.c.height = 1; sheets[i] = null; } } }

/* ================= 开局先量一量 ================= */
/** 半透明的红在上、绿在下，传上去再读回来，看看这台机器是怎么个传法 */
function judge(up: (t: Tex, pre: number) => void): { pre: number; mul: boolean; flip: boolean } | null {
  for (const pre of [1, 0]) { const t = tex(16, 16); while (gl.getError()) { /* 清掉旧账 */ } try { up(t, pre); } catch { drop(t); continue; } const err = gl.getError(), d = read(t, 0, 0, 16, 16), a = 4 * (3 * 16 + 8), b = 4 * (12 * 16 + 8); drop(t); if (err || d[a + 3] < 90 || d[a + 3] > 165 || d[b + 3] < 90) continue; const flip = d[a + 1] > d[a], top = Math.max(d[a], d[a + 1]); if (top < 60) continue; return { pre, mul: top > 200, flip }; }
  return null;
}
/** 画布、带透明的图片各试一次。对不上的记进 way，后面照着纠正 */
export async function probe(png: string): Promise<string> {
  const [c, x] = board(16, 16); x.fillStyle = 'rgba(255,0,0,.5)'; x.fillRect(0, 0, 16, 8); x.fillStyle = 'rgba(0,255,0,.5)'; x.fillRect(0, 8, 16, 8);
  const a = judge((t, pre) => put(t, c as unknown as TexImageSource, { ...way.cv, pre })); if (a) Object.assign(way.cv, a); else way.cv.bytes = true;
  try { const i = await image(png), b = judge((t, pre) => put(t, i as unknown as TexImageSource, { ...way.im, pre })); if (b) Object.assign(way.im, b); } catch (e) { console.warn(e); } return JSON.stringify(way);
}

/* ================= 图片 ================= */
/** 一个文件只解一次、只传一张贴图，好几个 <img> 和 CSS 背景共用 */
class Pic {
  w = 0; h = 0; real: unknown = null; private t: Tex | null = null; readonly ok: Promise<void>;
  constructor(readonly name: string) { this.ok = image(name).then((i) => { this.w = i.width; this.h = i.height; this.real = i; dirt.paint = dirt.any = true; }); this.ok.catch(() => { pics.delete(name); }); }
  take(): Tex | null {
    if (!this.t && this.real) { const w = way.im, t = (this.t = tex(this.w, this.h)); if (w.mul || w.flip) { const r = tex(this.w, this.h); put(r, this.real as TexImageSource, w); copy(r, 0, 0, this.w, this.h, t, 0, 0, 1, w.mul ? MULT : PLAIN, w.flip); drop(r); } else put(t, this.real as TexImageSource, w); mips(t); if (!/wool/.test(this.name)) this.real = null; /* 传上去就不留着了，解开的图很占内存。羊毛底纹压布机还要 */ }
    return this.t;
  }
}
const pics = new Map<string, Pic>(), base = (u: string) => u.replace(/^.*\//, '').replace(/^ui_wool\.webp$/, 'ui_wool.jpg').replace(/\.webp$/, '.png');
export const pic = (url: string): Pic => { const n = base(url); let p = pics.get(n); if (!p) pics.set(n, (p = new Pic(n))); return p; };
/** 贺卡这样的画布“导出”以后就给个号，图片拿着号来认 */ const cards = new Map<string, CanvasEl>(); let serial = 0;
export class ImgEl extends HTMLElement {
  iw = 0; ih = 0; onload: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; decoding = ''; crossOrigin = ''; from: Pic | CanvasEl | null = null; private s = ''; private wait: Promise<void> = Promise.resolve();
  constructor() { super('img'); } get naturalWidth() { return this.iw; } get naturalHeight() { return this.ih; } get width() { return this.iw; } get height() { return this.ih; } decode() { return this.wait; } get src() { return this.s; }
  set src(v: string) {
    this.s = v; const c = cards.get(v), p = c ?? pic(v), done = () => { if (this.s !== v) return; this.from = p; [this.iw, this.ih] = c ? [c.iw, c.ih] : [(p as Pic).w, (p as Pic).h]; this.relay(); this.onload?.({}); };
    this.wait = (c ? Promise.resolve() : (p as Pic).ok).then(done, (e) => { console.warn(e); this.onerror?.(e); throw e; }); this.wait.catch(() => { /* 上面说过了 */ });
  }
  take(): Tex | null { return this.from?.take() ?? null; }
}

/* ================= 画布 ================= */
const imm = new List(); let owner: CanvasEl | null = null, plain: Tex | null = null;
/** 攒着的四边形画掉 */
function pour() { const o = owner; owner = null; if (!imm.n || !o) { imm.reset(); return; } target(o.room()); imm.flush(); imm.reset(); o.blank = false; }
onLeave(pour);
const white = () => { if (!plain) { plain = tex(4, 4); target(plain); wipe(1, 1, 1, 1); } return plain; };
/** 没人要的画布，它的贴图要还回去。系统收垃圾的那一刻不去碰显卡，说不准正赶上谁画到一半：先记下来，下一帧轮到界面画的时候再还 */
const gone: { t: Tex | null }[] = [], bags = new FinalizationRegistry<{ t: Tex | null }>((b) => { if (b.t) gone.push(b); });
export function sweep() { if (!gone.length) return; pour(); for (const b of gone.splice(0)) if (b.t) { drop(b.t); b.t = null; } }
let count = 0;
export class CanvasEl extends HTMLElement {
  iw = 300; ih = 150; /** 贴图是空的（全透明），不用画 */ blank = true; /** 内容改过几次，影子的缓存认这个 */ rev = 0; readonly no = ++count; private bag: { t: Tex | null } = { t: null }; private c: Ctx | null = null; private g: Second | null = null; id = '';
  constructor() { super('canvas'); bags.register(this, this.bag); }
  get width() { return this.iw; } set width(v: number) { this.size(v, this.ih); } get height() { return this.ih; } set height(v: number) { this.size(this.iw, v); }
  /** 哪怕还是原来的数，也算擦干净重来 */
  private size(w: number, h: number) { w = Math.max(0, Math.floor(w)) || 0; h = Math.max(0, Math.floor(h)) || 0; if (this.g) { w = Math.min(2048, w); h = Math.min(2048, h); enter(); } if (owner === this) { imm.reset(); owner = null; } else if (this.bag.t) pour(); if (w !== this.iw || h !== this.ih) { this.iw = w; this.ih = h; this.relay(); } this.touch(); this.blank = true; this.c?.reset(); const t = this.bag.t; if (t && (t.w !== w || t.h !== h)) { drop(t); this.bag.t = null; } }
  /** 要往上画了：没有贴图就建，有旧东西就擦 */
  room(): Tex { let t = this.bag.t; if (!t) { t = this.bag.t = tex(Math.max(1, this.iw), Math.max(1, this.ih), !!this.g); target(t); wipe(); } else if (this.blank && !this.g) { target(t); wipe(); } return t; }
  /** 要用它的内容了：把欠的都画完。空的返回 null */
  take(): Tex | null { if (this.g) { enter(); /* 收回来，压布机再动手时才会先把用着这张图的都画掉 */ return this.bag.t; } if (owner === this) pour(); this.c?.bake(); return this.blank ? null : this.bag.t; }
  own() { if (owner !== this) { pour(); owner = this; } this.touch(); }
  /** 内容要变了 */ touch() { this.rev++; dirt.paint = true; }
  getContext(k: string, _o?: object): unknown { if (k === '2d') return (this.c ??= new Ctx(this)); if (k === 'webgl2') return (this.g ??= new Second(this)); return null; }
  /** 同时只留一张贺卡：做新的，旧的就放掉（一张六兆） */ toDataURL() { this.id ||= 'card:' + ++serial; for (const [k, c] of cards) if (c !== this) { cards.delete(k); c.width = c.height = 0; } cards.set(this.id, this); return this.id; } toBlob(f: (b: unknown) => void) { const id = this.toDataURL(); setTimeout(() => f({ card: this, id, size: 1, type: 'image/jpeg' }), 0); }
  /** 读回来，不带乘过的透明度 */
  bytes(x: number, y: number, w: number, h: number): Uint8ClampedArray { const t = this.take(), o = new Uint8ClampedArray(w * h * 4); if (!t) return o; const d = read(t, x, y, w, h); for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (!a) continue; const k = 255 / a; o[i] = d[i] * k; o[i + 1] = d[i + 1] * k; o[i + 2] = d[i + 2] * k; o[i + 3] = a; } return o; }
}
export const cardOf = (id: string) => cards.get(id) ?? null;

/* ================= 2D 上下文 ================= */
class Grad { st: [number, string][] = []; constructor(private a: number[]) {} addColorStop(t: number, c: string) { this.st.push([t, c]); } on(x: Real) { const a = this.a, g = a.length === 6 ? x.createRadialGradient(a[0], a[1], a[2], a[3], a[4], a[5]) : x.createLinearGradient(a[0], a[1], a[2], a[3]); for (const [t, c] of this.st) g.addColorStop(t, c); return g; } }
interface Look { fillStyle: string | Grad; strokeStyle: string | Grad; lineWidth: number; lineCap: CanvasLineCap; lineJoin: CanvasLineJoin; miterLimit: number; globalAlpha: number; font: string; textBaseline: CanvasTextBaseline; textAlign: CanvasTextAlign; shadowColor: string; shadowBlur: number; shadowOffsetX: number; shadowOffsetY: number; dash: number[] }
const FRESH = (): Look => ({ fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, globalAlpha: 1, font: '10px sans-serif', textBaseline: 'alphabetic', textAlign: 'start', shadowColor: 'rgba(0,0,0,0)', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, dash: [] }), KEYS = Object.keys(FRESH()) as (keyof Look)[];
type Box = [number, number, number, number];
/** 一笔：占多大地方，怎么画（ox、oy 是草稿左上角在画布上的位置） */
interface Op { b: Box; f: (x: Real, ox: number, oy: number) => void }
const inks = new Map<string, [number, number, number, number]>();
class Ctx {
  fillStyle!: string | Grad; strokeStyle!: string | Grad; lineWidth!: number; lineCap!: CanvasLineCap; lineJoin!: CanvasLineJoin; miterLimit!: number; globalAlpha!: number; font!: string; textBaseline!: CanvasTextBaseline; textAlign!: CanvasTextAlign; shadowColor!: string; shadowBlur!: number; shadowOffsetX!: number; shadowOffsetY!: number; dash!: number[]; imageSmoothingEnabled = true; imageSmoothingQuality = 'low'; readonly canvas: CanvasEl;
  private m: M = ID; private st: [Look, M][] = []; /** 已经换算到画布像素的路径：0 移 1 线 2 合 3 曲线 */ private p: number[] = []; private ops: Op[] = []; private px = 0; private py = 0;
  constructor(private el: CanvasEl) { this.canvas = el; Object.assign(this, FRESH()); }
  reset() { Object.assign(this, FRESH()); this.m = ID; this.st = []; this.p = []; this.ops = []; }
  private look(): Look { const o = {} as Record<string, unknown>; for (const k of KEYS) o[k] = this[k]; return o as unknown as Look; }
  save() { this.st.push([this.look(), this.m]); } restore() { const s = this.st.pop(); if (s) { Object.assign(this, s[0]); this.m = s[1]; } }
  translate(x: number, y: number) { this.m = shift(this.m, x, y); } scale(x: number, y: number) { const m = this.m; this.m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]]; } rotate(a: number) { const c = Math.cos(a), s = Math.sin(a); this.m = mul(this.m, [c, s, -s, c, 0, 0]); } transform(a: number, b: number, c: number, d: number, e: number, f: number) { this.m = mul(this.m, [a, b, c, d, e, f]); }
  setTransform(a: number | { a: number; b: number; c: number; d: number; e: number; f: number } = 1, b = 0, c = 0, d = 1, e = 0, f = 0) { this.m = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, b, c, d, e, f]; } resetTransform() { this.m = ID; } getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
  setLineDash(d: number[]) { this.dash = d.slice(); }
  /* ---- 路径 ---- */
  private at(k: number, x: number, y: number) { const m = this.m; this.p.push(k, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]); this.px = x; this.py = y; }
  beginPath() { this.p = []; } moveTo(x: number, y: number) { this.at(0, x, y); } lineTo(x: number, y: number) { this.at(this.p.length ? 1 : 0, x, y); } closePath() { if (this.p.length) this.p.push(2); }
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number) { const m = this.m, t = (u: number, v: number) => this.p.push(m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]); if (!this.p.length) this.at(0, a, b); this.p.push(3); t(a, b); t(c, d); t(x, y); this.px = x; this.py = y; }
  quadraticCurveTo(a: number, b: number, x: number, y: number) { const X = this.px, Y = this.py; this.bezierCurveTo(X + ((a - X) * 2) / 3, Y + ((b - Y) * 2) / 3, x + ((a - x) * 2) / 3, y + ((b - y) * 2) / 3, x, y); }
  ellipse(cx: number, cy: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw = false) {
    let d = a1 - a0; const T = Math.PI * 2; if (!ccw) d = d >= T ? T : ((d % T) + T) % T || (d ? T : 0); else d = -d >= T ? -T : -((((-d % T) + T) % T) || (d ? T : 0)); const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-6)), h = d / n, k = (4 / 3) * Math.tan(h / 4), c = Math.cos(rot), s = Math.sin(rot), P = (x: number, y: number): [number, number] => [cx + x * rx * c - y * ry * s, cy + x * rx * s + y * ry * c];
    this.lineTo(...P(Math.cos(a0), Math.sin(a0))); for (let i = 0; i < n; i++) { const u = a0 + h * i, v = u + h, U = Math.cos(u), V = Math.sin(u), X = Math.cos(v), Y = Math.sin(v); this.bezierCurveTo(...P(U - k * V, V + k * U), ...P(X + k * Y, Y - k * X), ...P(X, Y)); }
  }
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw = false) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
  rect(x: number, y: number, w: number, h: number) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  roundRect(x: number, y: number, w: number, h: number, r: number | number[] = 0) {
    const l = typeof r === 'number' ? [r] : r, q = [l[0] ?? 0, l[1] ?? l[0] ?? 0, l[2] ?? l[0] ?? 0, l[3] ?? l[1] ?? l[0] ?? 0], k = Math.min(1, w / Math.max(1e-6, q[0] + q[1], q[2] + q[3]), h / Math.max(1e-6, q[0] + q[3], q[1] + q[2])), [a, b, c, d] = q.map((v) => v * k), H = Math.PI / 2;
    this.moveTo(x + a, y); this.lineTo(x + w - b, y); if (b) this.arc(x + w - b, y + b, b, -H, 0); this.lineTo(x + w, y + h - c); if (c) this.arc(x + w - c, y + h - c, c, 0, H); this.lineTo(x + d, y + h); if (d) this.arc(x + d, y + h - d, d, H, H * 2); this.lineTo(x, y + a); if (a) this.arc(x + a, y + a, a, H * 2, H * 3); this.closePath();
  }
  private span(p: number[], r: number): Box { const b: Box = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; ) { const n = p[i++], k = n === 2 ? 0 : n === 3 ? 6 : 2; for (let j = 0; j < k; j += 2) { const x = p[i + j], y = p[i + j + 1]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y; } i += k; } return [b[0] - r, b[1] - r, b[2] + r, b[3] + r]; }
  private get zoom() { const m = this.m; return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); }
  private get shady() { return rgba(this.shadowColor)[3] > 0 && (this.shadowBlur > 0 || !!this.shadowOffsetX || !!this.shadowOffsetY); }
  /** 记一笔。欠着的四边形先画掉，前后次序才对 */
  private note(b: Box, draw: (x: Real) => void, trace: ((x: Real) => void) | null) {
    if (owner === this.el) pour(); this.el.touch(); const s = this.look(), m = this.m; if (this.shady) { const r = s.shadowBlur * 1.5 + 2, X = s.shadowOffsetX, Y = s.shadowOffsetY; b = [Math.min(b[0], b[0] + X - r), Math.min(b[1], b[1] + Y - r), Math.max(b[2], b[2] + X + r), Math.max(b[3], b[3] + Y + r)]; }
    this.ops.push({ b, f: (x, ox, oy) => {
      if (trace) { x.setTransform(1, 0, 0, 1, -ox, -oy); x.beginPath(); trace(x); } x.setTransform(m[0], m[1], m[2], m[3], m[4] - ox, m[5] - oy); const paint = (v: string | Grad) => (typeof v === 'string' ? v : v.on(x)); x.fillStyle = paint(s.fillStyle); x.strokeStyle = paint(s.strokeStyle); x.lineWidth = s.lineWidth; x.lineCap = s.lineCap; x.lineJoin = s.lineJoin; x.miterLimit = s.miterLimit; x.globalAlpha = s.globalAlpha; x.font = remap(s.font); x.textBaseline = s.textBaseline; x.textAlign = s.textAlign; x.shadowColor = s.shadowColor; x.shadowBlur = s.shadowBlur; x.shadowOffsetX = s.shadowOffsetX; x.shadowOffsetY = s.shadowOffsetY; if (s.dash.length) x.setLineDash(s.dash); draw(x);
    } }); if (this.ops.length > 3000) this.bake();
  }
  private walk() { const p = this.p, n = p.length; return (x: Real) => { for (let i = 0; i < n; ) { const k = p[i++]; if (k === 0) x.moveTo(p[i], p[i + 1]); else if (k === 1) x.lineTo(p[i], p[i + 1]); else if (k === 2) { x.closePath(); continue; } else { x.bezierCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]); i += 4; } i += 2; } }; }
  fill() { if (this.p.length) this.note(this.span(this.p, 1), (x) => x.fill(), this.walk()); }
  stroke() { if (this.p.length) this.note(this.span(this.p, this.lineWidth * this.zoom * (this.lineJoin === 'miter' ? 1.5 : 0.75) + 1), (x) => x.stroke(), this.walk()); }
  private flat(x: number, y: number, w: number, h: number): Box { const m = this.m, X = [x, x + w, x, x + w].map((v, i) => m[0] * v + m[2] * (i < 2 ? y : y + h) + m[4]), Y = [x, x + w, x, x + w].map((v, i) => m[1] * v + m[3] * (i < 2 ? y : y + h) + m[5]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }
  fillRect(x: number, y: number, w: number, h: number) {
    const b = this.flat(x, y, w, h), m = this.m; if (typeof this.fillStyle === 'string' && !m[1] && !m[2] && !this.shady && (b[2] - b[0]) * (b[3] - b[1]) > 4096) { const c = rgba(this.fillStyle), t = white(); this.push(); imm.quad(t, 0, 0, 4, 4, m, x, y, w, h, tint(c[0], c[1], c[2], c[3] * this.globalAlpha)); return; }
    this.note([b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1], (c) => c.fillRect(x, y, w, h), null);
  }
  clearRect(x: number, y: number, w: number, h: number) {
    const b = this.flat(x, y, w, h), e = this.el; if (b[0] <= 0 && b[1] <= 0 && b[2] >= e.iw && b[3] >= e.ih) { if (owner === e) { imm.reset(); owner = null; } else if (imm.n) pour(); this.ops = []; e.touch(); e.blank = true; return; } const t = white(); this.push(); imm.b = 2; imm.quad(t, 0, 0, 4, 4, this.m, x, y, w, h); imm.b = 0;
  }
  /** 接下来往这块画布上贴四边形 */ private push() { if (this.ops.length) this.bake(); this.el.own(); if (imm.n >= MAX - 2) { pour(); this.el.own(); } }
  /* ---- 字 ---- */
  private word(s: string, x: number, y: number, r: number, draw: (x: Real) => void) { ruler.font = remap(this.font); const w = ruler.measureText(s).width, z = parseFloat(/([\d.]+)px/.exec(this.font)?.[1] ?? '16'), a = this.textAlign, X = a === 'center' ? x - w / 2 : a === 'right' || a === 'end' ? x - w : x, b = this.flat(X - z * 0.35 - r, y - z * 1.35 - r, w + z * 0.7 + r * 2, z * 2.4 + r * 2); this.note(b, draw, null); }
  fillText(s: string, x: number, y: number) { this.word(s, x, y, 0, (c) => c.fillText(s, x, y)); } strokeText(s: string, x: number, y: number) { this.word(s, x, y, this.lineWidth, (c) => c.strokeText(s, x, y)); }
  measureText(s: string) {
    const f = remap(this.font); ruler.font = f; ruler.textBaseline = this.textBaseline; ruler.textAlign = this.textAlign; const r = ruler.measureText(s), w = r.width; if (typeof r.actualBoundingBoxAscent === 'number' && typeof r.actualBoundingBoxLeft === 'number') return { width: w, actualBoundingBoxLeft: r.actualBoundingBoxLeft, actualBoundingBoxRight: r.actualBoundingBoxRight, actualBoundingBoxAscent: r.actualBoundingBoxAscent, actualBoundingBoxDescent: r.actualBoundingBoxDescent };
    // 有的机型只给宽度：真写一遍，扫出墨迹的边
    const k = f + '|' + this.textBaseline + '|' + this.textAlign + '|' + s; let b = inks.get(k); if (!b) { const z = parseFloat(/([\d.]+)px/.exec(f)?.[1] ?? '16'), q = Math.min(1, 160 / z), W = Math.ceil((w + z) * q) + 4, H = Math.ceil(z * 2.6 * q) + 4, ox = (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' || this.textAlign === 'end' ? w : 0) + z * 0.5, oy = z * 1.5, bl = this.textBaseline, al = this.textAlign, sh = stage(W, H, (x) => { x.setTransform(q, 0, 0, q, 0, 0); x.font = f; x.textBaseline = bl; x.textAlign = al; x.fillStyle = '#000'; x.fillText(s, ox, oy); }), d = sh.x.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } b = x1 < 0 ? [0, 0, 0, 0] : [ox - x0 / q, (x1 + 1) / q - ox, oy - y0 / q, (y1 + 1) / q - oy]; inks.set(k, b); }
    return { width: w, actualBoundingBoxLeft: b[0], actualBoundingBoxRight: b[1], actualBoundingBoxAscent: b[2], actualBoundingBoxDescent: b[3] };
  }
  /* ---- 贴图 ---- */
  createRadialGradient(...a: number[]) { return new Grad(a); } createLinearGradient(...a: number[]) { return new Grad(a); }
  drawImage(src: CanvasEl | ImgEl, ...a: number[]) {
    const t = src.take(); if (!t) return; const [sx, sy, sw, sh, x, y, w, h] = a.length > 4 ? a : [0, 0, src.iw, src.ih, a[0], a[1], a[2] ?? src.iw, a[3] ?? src.ih], m = this.m, k = src === (this.el as unknown) ? null : t; if (!k || !(sw > 0) || !(sh > 0)) return;
    if (src instanceof CanvasEl && Math.abs(w * m[0]) + Math.abs(w * m[1]) < sw * 0.55 && !t.up) mips(t); this.push(); const z = fade(this.globalAlpha);
    if (this.shady) { const [X, Y, X1, Y1] = this.flat(x, y, w, h), ox = Math.floor(X), oy = Math.floor(Y), W = Math.ceil(X1) - ox, H = Math.ceil(Y1) - oy, c = rgba(this.shadowColor); pour(); const s = haze(W, H, this.shadowBlur / 2, (l, q) => l.quad(t, sx, sy, sw, sh, mul(q, shift([m[0], m[1], m[2], m[3], m[4] - ox, m[5] - oy], 0, 0)), x, y, w, h)); this.el.own(); imm.quad(s.t, 0, 0, s.w, s.h, ID, ox - s.pad + this.shadowOffsetX, oy - s.pad + this.shadowOffsetY, s.w / s.k, s.h / s.k, tint(c[0], c[1], c[2], c[3] * this.globalAlpha), FLAT); pour(); this.el.own(); }
    imm.quad(t, sx, sy, sw, sh, m, x, y, w, h, z, PLAIN, a.length > 4 ? 0.5 : 0);

  }
  /** 把记着的那几笔画到贴图上 */
  bake() {
    const l = this.ops, e = this.el; if (!l.length) return; this.ops = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const { b } of l) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(e.iw, Math.ceil(x1)); y1 = Math.min(e.ih, Math.ceil(y1)); const w = x1 - x0, h = y1 - y0; if (!(w > 0) || !(h > 0)) return;
    const s = sketch(w, h, (x) => this.play(x, l, x0, y0)); target(e.room()); one.reset(); from(one, s, 0, 0, w, h, x0, y0); one.flush(); e.blank = false;
  }
  private play(x: Real, l: Op[], ox: number, oy: number) { for (const o of l) { x.save(); o.f(x, ox, oy); x.restore(); } }
  getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } {
    if (owner === this.el) pour(); if (this.el.blank) { const l = this.ops; return stage(w, h, (c) => this.play(c, l, x, y)).x.getImageData(0, 0, w, h); } return { data: this.el.bytes(x, y, w, h), width: w, height: h };
  }
}
const one = new List();

/* ================= 毛毡压布机用的“第二个 WebGL” ================= */
/** 小游戏里离屏画布不一定开得出 WebGL。这里给它一个假的，其实画在自己的一张贴图上，用的还是屏幕那个上下文。
 *  只接 src/ui/felt.ts 里 Press 用到的那些 */
const CALL = 'createShader shaderSource compileShader getShaderParameter getShaderInfoLog createProgram attachShader bindAttribLocation linkProgram useProgram getUniformLocation createBuffer bindBuffer bufferData enableVertexAttribArray vertexAttribPointer enable disable blendFunc uniform1i uniform1f uniform2f uniform3f uniform4f createTexture activeTexture bindTexture pixelStorei generateMipmap texParameteri deleteTexture viewport scissor clearColor clear drawArrays readPixels'.split(' ');
const NUM = 'VERTEX_SHADER FRAGMENT_SHADER COMPILE_STATUS ARRAY_BUFFER STATIC_DRAW FLOAT BLEND ONE ONE_MINUS_SRC_ALPHA TEXTURE0 TEXTURE1 TEXTURE_2D UNPACK_FLIP_Y_WEBGL UNPACK_ALIGNMENT R8 RED UNSIGNED_BYTE TEXTURE_MIN_FILTER LINEAR_MIPMAP_LINEAR LINEAR TEXTURE_MAG_FILTER TEXTURE_WRAP_S TEXTURE_WRAP_T REPEAT CLAMP_TO_EDGE R16F SCISSOR_TEST COLOR_BUFFER_BIT TRIANGLE_STRIP RGBA'.split(' ');
const f32to16 = (() => {
  const f = new Float32Array(1), u = new Uint32Array(f.buffer);
  return (v: number): number => {
    f[0] = v; const x = u[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 0xff) - 112, m = x & 0x7fffff;
    if (e <= 0) return s; if (e >= 31) return s | 0x7bff; return s | (e << 10) | (m >> 13);
  };
})();
class Second {
  private va: WebGLVertexArrayObject | null = null; private pics: unknown[] = []; private vp: [number, number, number, number] = [0, 0, 1, 1]; private checked = false; [k: string]: unknown;
  constructor(private el: CanvasEl) {
    const G = gl as unknown as Record<string, (...a: unknown[]) => unknown>; for (const k of NUM) this[k] = G[k];
    for (const k of CALL) this[k] = (...a: unknown[]) => {
      this.on();
      if (k === 'viewport') this.vp = [a[0] as number, a[1] as number, a[2] as number, a[3] as number];
      // 注意：微信小游戏原生 WebGL 绑定方法必须带 this = gl 调用，不能 G[k](...a) 脱绑调用
      const r = G[k].apply(gl, a);

      return r;
    };
  }
  private on() { if (!this.va) { enter(); this.va = gl.createVertexArray(); } lend(this, this.el.room(), this.va); }
  /** 图片要换成微信的真图；单通道的按平台兼容性转换：RGBA8 / R16F+HALF_FLOAT（避免安卓 GLES3 不认 R8 或 R16F+FLOAT 导致贴图上传失败） */
  private texErr = 0;
  texImage2D(...a: unknown[]) {
    const g = gl, s = a[a.length - 1]; this.on();
    if (a.length === 6) { const p = (s as ImgEl).from as Pic | null, r = p?.real; if (r) { this.pics.push(r); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, r as TexImageSource); } else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255])); return; }
    if (a.length === 9 && a[2] === g.R8 && a[6] === g.RED && a[7] === g.UNSIGNED_BYTE && s instanceof Uint8Array) {
      const n = (a[3] as number) * (a[4] as number), d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = s[i]; d[i * 4 + 3] = 255; }
      g.texImage2D(a[0] as number, a[1] as number, g.RGBA8, a[3] as number, a[4] as number, 0, g.RGBA, g.UNSIGNED_BYTE, d); return;
    }
    if (a.length === 9 && a[2] === g.R16F && a[6] === g.RED && a[7] === g.FLOAT && s instanceof Float32Array) {
      while (g.getError()) { /* 清掉旧账 */ }
      g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
      const n = s.length, h = new Uint16Array(n * 4);
      for (let i = 0; i < n; i++) { const v = f32to16(s[i]); h[i * 4] = v; h[i * 4 + 3] = 0x3c00; }
      g.texImage2D(a[0] as number, a[1] as number, g.RGBA16F, a[3] as number, a[4] as number, 0, g.RGBA, g.HALF_FLOAT, h);
      const err = g.getError();
      if (err) {
        const f4 = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) { f4[i * 4] = s[i]; f4[i * 4 + 3] = 1; }
        g.texImage2D(a[0] as number, a[1] as number, g.RGBA32F, a[3] as number, a[4] as number, 0, g.RGBA, g.FLOAT, f4);
        const err2 = g.getError();
        if (err2 && this.texErr < 3) { this.texErr++; console.warn('[wx-press-tex]', err, err2, a[3], a[4]); }
      }
      return;
    }
    (g.texImage2D as (...a: unknown[]) => void).apply(g, a);
  }
}
