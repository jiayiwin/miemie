/** 节点、类名、内联样式、事件、焦点：小游戏里没有 DOM，这里只补 src/ui 真用到的那些。
 *  谁脏了只在这里记账，真正重算在 flow.ts（样式、排版）和 paint.ts（画） */
import { Hub, now } from '../env';
import { decls, expand } from './css';
import { attrs, deep, matches, type Comp, type CS, type Hit, type Inh } from './style';
import type { Fx } from './geo';
import { parseSvg, type SvgDoc } from './svg';

/** 别的模块来填：避免互相引用 */
export const ops = {
  /** 样式和排版都算到最新 */ flush() {}, /** 量在屏幕上的位置 */ rect: (_: El): Rect => new Rect(0, 0, 0, 0), /** 量一段内容里的字 */ inner: (_: Nd): Rect => new Rect(0, 0, 0, 0), animate: (_e: El, _k: KF[], _o: AnimOpt): unknown => null, anims: (_e: El, _sub: boolean): unknown[] => [],
  focus: (_: El | null) => {}, scrolled: (_: El) => {}, /** 用到的值变了，看要不要过渡 */ moved: (_e: El, _k: string, _o: string | undefined, _n: string | undefined) => {}, gone: (_: El) => {}, /** 平滑滚过去 */ glide: (e: El, x: number, y: number) => { e.roll(x, y); }, computed: (_e: El): Record<string, string> => ({}),
};
export type KF = Record<string, string | number | undefined> & { offset?: number };
export interface AnimOpt { duration?: number; easing?: string; delay?: number; fill?: string }
/** 要不要重画、重排先后 */
export const dirt = { paint: true, order: true, /** 第几次重画 */ turn: 1, /** 要重排的子树的根 */ lay: new Set<El>(), any: true };
export class Rect { constructor(public left: number, public top: number, public width: number, public height: number) {} get x() { return this.left; } get y() { return this.top; } get right() { return this.left + this.width; } get bottom() { return this.top + this.height; } }

/* ================= 事件 ================= */
export class Event {
  target: unknown = null; currentTarget: unknown = null; defaultPrevented = false; /** 别往外传了 */ stop = false; /** 连同一层的也别叫了 */ stopped = false; bubbles: boolean; cancelable: boolean; timeStamp = now();
  constructor(public type: string, o: { bubbles?: boolean; cancelable?: boolean } & Record<string, unknown> = {}) { Object.assign(this, o); this.bubbles = !!o.bubbles; this.cancelable = !!o.cancelable; }
  preventDefault() { if (this.cancelable) this.defaultPrevented = true; } stopPropagation() { this.stop = true; } stopImmediatePropagation() { this.stop = this.stopped = true; }
}
type Fn = (e: Event) => void; interface Ear { f: Fn; cap: boolean; once: boolean }
/** 窗口上的监听归 env.ts 的 hub 管，这里只借来在头尾各叫一遍 */
export const win = { hub: null as Hub | null };
/** 从窗口往里走到 t，再从 t 往外走回窗口 */
export function dispatch(t: El, e: Event): boolean {
  e.target = t; const path: El[] = []; for (let p: El | null = t; p; p = p.parentNode) path.push(p); const inTree = path[path.length - 1] === body;
  if (inTree) win.hub?.dispatchEvent(e as never, true); for (let i = path.length - 1; i > 0 && !e.stop; i--) path[i].hear(e, true); if (!e.stop) { t.hear(e, true); if (!e.stopped) t.hear(e, false); }
  if (e.bubbles) { for (let i = 1; i < path.length && !e.stop; i++) path[i].hear(e, false); if (inTree && !e.stop) win.hub?.dispatchEvent(e as never, false); } e.currentTarget = null; return !e.defaultPrevented;
}

/* ================= 节点 ================= */
export abstract class Nd {
  abstract nodeType: number; parentNode: El | null = null; abstract textContent: string; get parentElement() { return this.parentNode; }
  get nextSibling(): Nd | null { const l = this.parentNode?.childNodes; return l ? (l[l.indexOf(this) + 1] ?? null) : null; }
  /** 往后、往前的下一个元素（跳过文字） */ get nextElementSibling(): El | null { return this.near(1); } get previousElementSibling(): El | null { return this.near(-1); } private near(d: 1 | -1): El | null { const l = this.parentNode?.childNodes; if (l) for (let i = l.indexOf(this) + d; i >= 0 && i < l.length; i += d) if (l[i].nodeType === 1) return l[i] as El; return null; }
  get isConnected(): boolean { let p: Nd | null = this; while (p.parentNode) p = p.parentNode; return p === body; }
  remove() { this.parentNode?.removeChild(this); }
}
export class Tx extends Nd {
  nodeType = 3; constructor(public d: string) { super(); } get data() { return this.d; } set data(s: string) { if (s === this.d) return; this.d = s; this.parentNode?.relay(); } get textContent() { return this.d; } set textContent(s: string) { this.data = s; } get nodeValue() { return this.d; }
}
/** 一段字：谁的样式、从哪儿画起（相对所在的块）。y 是基线 */
export interface Frag { e: El; s: string; x: number; y: number; w: number }
class ClassList {
  constructor(private e: El) {} contains(c: string) { return this.e.cls.has(c); }
  add(...l: string[]) { for (const c of l) this.toggle(c, true); } remove(...l: string[]) { for (const c of l) this.toggle(c, false); }
  toggle(c: string, on?: boolean): boolean { const s = this.e.cls, want = on ?? !s.has(c); if (want === s.has(c)) return want; if (want) s.add(c); else s.delete(c); this.e.mark(deep.has(c) ? 3 : 2); return want; }
  get length() { return this.e.cls.size; } [Symbol.iterator]() { return this.e.cls[Symbol.iterator](); }
}
const kebab = new Map<string, string>(), K = (s: string) => { let k = kebab.get(s); if (!k) { k = s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()); kebab.set(s, k); } return k; };
/** 改了不用重排、也不会往下传的：直接改算好的值 */
const FAST = new Set(['transform', 'opacity', 'rotate', 'scale', 'translate', 'background-position', 'filter', 'transform-origin', 'background-color']);
export class Style {
  constructor(private e: El) {}
  getPropertyValue(k: string) { return this.e.inl?.get(k) ?? ''; } removeProperty(k: string) { this.setProperty(k, ''); }
  setProperty(k: string, v: string | null) {
    const e = this.e, s = v === null ? '' : String(v); if (s === '') { let hit = false; for (const [n] of k in SHORT ? SHORT[k].map((x) => [x]) : [[k]]) if (e.inl?.delete(n)) hit = true; if (hit) e.mark(1); return; }
    for (const [n, x] of expand(k, s)) { const m = (e.inl ??= new Map()); if (m.get(n) === x) continue; m.set(n, x); if (FAST.has(n) && e.cs && !e.sd && !x.includes('var(')) { const o = e.cs.own[n]; if (o === x) continue; e.cs.own[n] = x; ops.moved(e, n, o, x); dirt.paint = dirt.any = true; } else e.mark(1); }
  }
  get cssText() { return [...(this.e.inl ?? [])].map(([k, v]) => k + ':' + v).join(';'); }
  set cssText(s: string) { const e = this.e, m = new Map(decls(s)), o = e.inl; if (o && o.size === m.size && [...m].every(([k, v]) => o.get(k) === v)) return; e.inl = m; e.mark(1); }
}
const SHORT: Record<string, string[]> = { inset: ['top', 'right', 'bottom', 'left'], margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'], padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'] };
for (const k of 'transform opacity rotate scale translate width height left right top bottom visibility display pointerEvents backgroundPosition backgroundImage backgroundSize backgroundColor color margin marginLeft marginRight marginTop marginBottom padding paddingLeft paddingRight filter zIndex font fontSize transformOrigin transition letterSpacing maxWidth minWidth maxHeight minHeight aspectRatio textAlign inset'.split(' ')) Object.defineProperty(Style.prototype, k, { get(this: Style) { return this.getPropertyValue(K(k)); }, set(this: Style, v: string | null) { this.setProperty(K(k), v); } });
/** 每种标签平时怎么摆 */
export const INLINE = new Set(['span', 'b', 'small', 'i', 'kbd', 'label', 'output', 'em', 'strong', 'a']), ATOM = new Set(['canvas', 'img', 'input', 'button']);

export class El extends Nd {
  nodeType = 1; readonly tagName: string; childNodes: Nd[] = []; cls = new Set<string>(); attr = new Map<string, string>(); inl: Map<string, string> | null = null; readonly dataset: Record<string, string> = {}; private ears: Map<string, Ear[]> | null = null; private cl: ClassList | null = null; private st: Style | null = null; private tab: number | null = null; svg: SvgDoc | null = null; /** 正按着 */ down = false; inert = false;
  /* 样式：0 干净，1 重新叠，2 自己重选，3 连下面一起重选 */ sd = 3; /** 下面有脏的 */ sub = false; /** 藏着的时候欠下面的 */ owe = 0; hit: Hit | null = null; cs: CS | null = null; bef: El | null = null; aft: El | null = null; /** 伪元素、包着裸文字的盒子：记着真主人 */ host: El | null = null;
  /* 排版：位置相对父亲的边框盒 */ x = 0; y = 0; w = 0; h = 0; pt = 0; pr = 0; pb = 0; pl = 0; bl: number | null = null; /** 最后一行的基线 */ bz: number | null = null; flow: El[] | null = null; outs: El[] = []; /** 摆它时的包含块 */ cb: El | null = null; /** 块里头混着行内的，行内那几个外面还有一层匿名盒 */ via: El | null = null; /** 正在动的值 */ fx: Fx | null = null; sx = 0; sy = 0; mm: [number, number] | null = null; frags: Frag[] | null = null; isInline = false; scrollL = 0; scrollT = 0; sw = 0; sh = 0; laid = false; /** 上次画到它是第几次重画 */ drawn = 0; ord: El[] | null = null; /** 换过地方、大小的次数 */ seen = '';
  constructor(readonly tag: string) { super(); this.tagName = tag.toUpperCase(); }
  /* ---- 记账 ---- */
  mark(n: number) { dirt.any = true; if (this.host) { this.host.mark(n); return; } if (n > this.sd) this.sd = n; for (let p = this.parentNode; p && !p.sub; p = p.parentNode) p.sub = true; }
  /** 内容或尺寸变了：往上找到摆法不影响外面的那一层，从那儿重排 */
  relay() { dirt.any = true; let e: El = this; for (;;) { e.mm = null; const up = e.host && !e.parentNode ? e.host : e.parentNode; if (!up || (e.cs && e.cs.own.position === 'absolute')) break; e = up; } dirt.lay.add(e); }
  private kids() { this.flow = null; this.ord = null; dirt.order = true; for (const c of this.childNodes) if (c instanceof El) { if (c.sd < 3) c.mark(3); } this.sub = true; this.mark(0); this.relay(); }
  /* ---- 树 ---- */
  get children(): El[] { return this.childNodes.filter((c): c is El => c instanceof El); } get childElementCount() { let n = 0; for (const c of this.childNodes) if (c.nodeType === 1) n++; return n; }
  get firstChild(): Nd | null { return this.childNodes[0] ?? null; } get lastChild(): Nd | null { return this.childNodes[this.childNodes.length - 1] ?? null; } get firstElementChild(): El | null { for (const c of this.childNodes) if (c.nodeType === 1) return c as El; return null; } get lastElementChild(): El | null { for (let i = this.childNodes.length; i-- > 0; ) if (this.childNodes[i].nodeType === 1) return this.childNodes[i] as El; return null; }
  private put(at: number, l: (Nd | string)[]) { for (const c of l) { const n = typeof c === 'string' ? new Tx(c) : c; if (n.parentNode) { const same = n.parentNode === this, i = n.parentNode.childNodes.indexOf(n); if (same && i < at) at--; n.parentNode.childNodes.splice(i, 1); if (!same) n.parentNode.kids(); } this.childNodes.splice(at++, 0, n); n.parentNode = this; } this.kids(); }
  append(...l: (Nd | string)[]) { this.put(this.childNodes.length, l); } appendChild<T extends Nd>(n: T) { this.append(n); return n; } prepend(...l: (Nd | string)[]) { this.put(0, l); }
  insertBefore<T extends Nd>(n: T, ref: Nd | null) { const i = ref ? this.childNodes.indexOf(ref) : -1; this.put(i < 0 ? this.childNodes.length : i, [n]); return n; }
  removeChild(n: Nd) { const i = this.childNodes.indexOf(n); if (i < 0) return; this.childNodes.splice(i, 1); if (n instanceof El) { if (doc.activeElement && n.contains(doc.activeElement)) doc.activeElement.blur(); ops.gone(n); } n.parentNode = null; this.kids(); }
  replaceChildren(...l: (Nd | string)[]) { for (const c of this.childNodes.slice()) if (!l.includes(c)) this.removeChild(c); this.append(...l); }
  contains(n: unknown) { for (let p = n as Nd | null; p; p = p.parentNode) if (p === this) return true; return false; }
  get textContent(): string { const l = this.childNodes; return l.length === 1 ? l[0].textContent : l.length ? l.map((c) => c.textContent).join('') : ''; }
  set textContent(s: string) { const l = this.childNodes; if (l.length === 1 && l[0] instanceof Tx && s) l[0].data = s; else { this.replaceChildren(); if (s) this.append(s); } }
  set innerHTML(s: string) { this.replaceChildren(); this.svg = s ? parseSvg(s) : null; dirt.paint = true; }
  closest(s: string): El | null { for (let p: El | null = this; p; p = p.parentNode) if (p.matches(s)) return p; return null; } matches(s: string) { return sel(s).some(([k, r]) => matches(this, k, r)); }
  querySelectorAll(s: string): El[] { const q = sel(s), o: El[] = [], go = (e: El) => { for (const c of e.childNodes) if (c instanceof El) { if (q.some(([k, r]) => matches(c, k, r))) o.push(c); go(c); } }; go(this); return o; }
  querySelector(s: string): El | null { const q = sel(s), go = (e: El): El | null => { for (const c of e.childNodes) if (c instanceof El) { if (q.some(([k, r]) => matches(c, k, r))) return c; const x = go(c); if (x) return x; } return null; }; return go(this); }
  /* ---- 类、属性、内联 ---- */
  get classList() { return (this.cl ??= new ClassList(this)); } get className() { return [...this.cls].join(' '); } set className(s: string) { const l = s.split(/\s+/).filter(Boolean); if (l.length === this.cls.size && l.every((c) => this.cls.has(c))) return; this.cls = new Set(l); this.mark(3); } get style(): Style { return (this.st ??= new Style(this)); } set style(s: Style | string) { this.style.cssText = String(s); }
  getAttribute(k: string): string | null { return k === 'class' ? this.className : (this.attr.get(k) ?? null); } hasAttribute(k: string) { return this.attr.has(k); }
  setAttribute(k: string, v: string) { v = String(v); if (k === 'class') { this.className = v; return; } if (k === 'style') { this.style.cssText = v; return; } if (this.attr.get(k) === v) return; this.attr.set(k, v); if (attrs.has(k) || k === 'hidden') this.mark(3); } removeAttribute(k: string) { if (this.attr.delete(k) && (attrs.has(k) || k === 'hidden')) this.mark(3); }
  get hidden() { return this.attr.has('hidden'); } set hidden(v: boolean) { if (v) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); } get disabled() { return this.attr.has('disabled'); } set disabled(v: boolean) { if (v) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); } get tabIndex() { return this.tab ?? (this.attr.has('tabindex') ? +this.attr.get('tabindex')! : ATOM.has(this.tag) ? 0 : -1); } set tabIndex(v: number) { this.tab = v; this.setAttribute('tabindex', String(v)); }
  /* ---- 事件 ---- */
  addEventListener(k: string, f: unknown, o?: boolean | { capture?: boolean; once?: boolean; passive?: boolean }) { if (!f) return; const cap = typeof o === 'object' ? !!o.capture : !!o, m = (this.ears ??= new Map()), l = m.get(k) ?? []; if (l.some((x: { f: unknown; cap: boolean }) => x.f === f && x.cap === cap)) return; l.push({ f: f as Fn, cap, once: typeof o === 'object' && !!o.once }); m.set(k, l); }
  removeEventListener(k: string, f: unknown, o?: boolean | { capture?: boolean }) { const cap = typeof o === 'object' ? !!o.capture : !!o, l = this.ears?.get(k); if (l) this.ears!.set(k, l.filter((x: { f: Fn; cap: boolean }) => x.f !== f || x.cap !== cap)); }
  hear(e: Event, cap: boolean) { const l = this.ears?.get(e.type); if (!l) return; e.currentTarget = this; for (const x of l.slice()) { if (x.cap !== cap) continue; if (x.once) this.removeEventListener(e.type, x.f, x.cap); try { x.f.call(this, e); } catch (err) { console.error(err); } if (e.stopped) return; } }
  dispatchEvent(e: Event) { return dispatch(this, e); } click() { if (!this.disabled) dispatch(this, new Event('click', { bubbles: true, cancelable: true, detail: 0 })); } setPointerCapture() { /* 手指按下以后一直归按下的那个元素 */ } releasePointerCapture() { /* 同上 */ } hasPointerCapture() { return true; }
  focus(_?: unknown) { if (doc.activeElement === this || !this.isConnected) return; const was = doc.activeElement; doc.activeElement = this; if (was && was !== body) dispatch(was, new Event('blur')); if (doc.activeElement !== this) return; ops.focus(this); dispatch(this, new Event('focus')); }
  blur() { if (doc.activeElement !== this || this === body) return; doc.activeElement = body; ops.focus(null); dispatch(this, new Event('blur')); } select() { /* 键盘弹出来时光标本来就在末尾 */ }
  /* ---- 量 ---- */
  private get shown() { ops.flush(); if (!this.laid) return false; for (let p: El | null = this; p; p = p.parentNode) if (p.cs?.own.display === 'none') return false; return this.isConnected; }
  get offsetWidth() { return this.shown ? Math.round(this.x + this.w) - Math.round(this.x) : 0; } get offsetHeight() { return this.shown ? Math.round(this.y + this.h) - Math.round(this.y) : 0; } get offsetParent(): El | null { if (!this.shown) return null; for (let p = this.parentNode; p; p = p.parentNode) if (p === body || positioned(p)) return p; return null; }
  private off(): [number, number] { if (!this.shown) return [0, 0]; let x = this.x + (this.via?.x ?? 0), y = this.y + (this.via?.y ?? 0); for (let p = this.parentNode; p && p !== body && !positioned(p); p = p.parentNode) { x += p.x + (p.via?.x ?? 0); y += p.y + (p.via?.y ?? 0); } return [x, y]; } get offsetLeft() { return Math.round(this.off()[0]); } get offsetTop() { return Math.round(this.off()[1]); }
  get clientWidth() { return this.offsetWidth; } get clientHeight() { return this.offsetHeight; } get scrollWidth() { return this.shown ? Math.max(this.clientWidth, Math.round(this.sw)) : 0; } get scrollHeight() { return this.shown ? Math.max(this.clientHeight, Math.round(this.sh)) : 0; }
  get scrollLeft() { return this.scrollL; } set scrollLeft(v: number) { this.roll(v, this.scrollT); } get scrollTop() { return this.scrollT; } set scrollTop(v: number) { this.roll(this.scrollL, v); } scrollTo(o: { left?: number; top?: number; behavior?: string }) { const x = o.left ?? this.scrollL, y = o.top ?? this.scrollT; if (o.behavior === 'smooth') ops.glide(this, x, y); else this.roll(x, y); }
  roll(x: number, y: number) { if (!this.shown) return; x = Math.max(0, Math.min(this.sw - this.w, x)) || 0; y = Math.max(0, Math.min(this.sh - this.h, y)) || 0; if (x === this.scrollL && y === this.scrollT) return; this.scrollL = x; this.scrollT = y; dirt.paint = dirt.any = true; ops.scrolled(this); }
  getBoundingClientRect() { ops.flush(); return ops.rect(this); } animate(k: KF[], o: AnimOpt | number) { return ops.animate(this, k, typeof o === 'number' ? { duration: o } : o); } getAnimations(o?: { subtree?: boolean }) { return ops.anims(this, !!o?.subtree); }
}
/** 能给绝对定位的孩子当参照 */
export const positioned = (e: El) => { const o = e.cs?.own; return !!o && ((o.position && o.position !== 'static') || (!!o.transform && o.transform !== 'none') || (!!o.rotate && o.rotate !== 'none') || (!!o.scale && o.scale !== 'none') || (!!o.translate && o.translate !== 'none') || (!!o.filter && o.filter !== 'none')); };

/* ================= 会用到特殊类型的几种 ================= */
export class HTMLElement extends El {} export class HTMLButtonElement extends HTMLElement { constructor() { super('button'); } }
export class HTMLInputElement extends HTMLElement {
  private v = ''; maxLength = -1; /** 键盘还开着 */ typing = false; constructor() { super('input'); } get type() { return this.getAttribute('type') ?? 'text'; } get value() { return this.v; } set value(s: string) { s = String(s); if (s === this.v) return; this.v = s; if (this.type === 'text') this.relay(); } get placeholder() { return this.getAttribute('placeholder') ?? ''; }
  setAttribute(k: string, v: string) { super.setAttribute(k, v); if (k === 'maxlength') this.maxLength = +v; if (k === 'value') this.value = v; } setSelectionRange() { /* 微信键盘自己管光标 */ }
}
/** 根：整个窗口。#ui 挂在它下面 */
export const body = new HTMLElement('body');
export const doc = { activeElement: body as El | null };
export const range = () => { let n: Nd | null = null; return { selectNodeContents(x: Nd) { n = x; }, getBoundingClientRect: () => { ops.flush(); return n ? ops.inner(n) : new Rect(0, 0, 0, 0); } }; };

/* ================= 运行时的选择器（querySelector、closest） ================= */
const sels = new Map<string, [Comp[], string][]>();
function sel(s: string): [Comp[], string][] {
  const hit = sels.get(s); if (hit) return hit;
  const o = s.split(',').map((one): [Comp[], string] => { const k: Comp[] = [], r: string[] = []; for (const t of one.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/)) { if (t === '>') { r[k.length - 1] = '>'; continue; } if (k.length && r[k.length - 1] === undefined) r[k.length - 1] = ' '; const q: Comp = {}; for (const m of t.matchAll(/\.([\w-]+)|\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]|([a-z][\w]*)|:([\w-]+)/gi)) { if (m[1]) (q.c ??= []).push(m[1]); else if (m[2]) (q.a ??= []).push([m[2], m[3] ?? null]); else if (m[4]) q.t = m[4]; else throw new Error('不认识的选择器 ' + s); } k.push(q); } return [k.reverse(), r.reverse().join('')]; }); sels.set(s, o); return o;
}
export type { Inh };
