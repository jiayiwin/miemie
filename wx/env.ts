/** 小游戏里没有网页：没有 window、document，也没有 DOM 事件。
 *  这里用 wx 的接口搭一套最小的替身，够 three 和共用代码（src/）跑。
 *  打包时整包套进一个函数，window、document 这些名字都指到这里导出的东西（tools/build_wx.mjs 的 NAMES）。
 *
 *  第一次 wx.createCanvas() 拿到的才是屏幕，之后都是离屏的，所以这个文件必须最先跑 */
export interface Ev { type: string; target?: unknown; stopped?: boolean; [k: string]: unknown }
type Fn = ((e: Ev) => void) | { handleEvent(e: Ev): void };
type Opt = boolean | { capture?: boolean; once?: boolean; passive?: boolean } | undefined;

/** 事件：先发 capture 的，再发普通的，有人叫停就停 */
export class Hub {
  private m = new Map<string, { f: Fn; cap: boolean; once: boolean }[]>();
  addEventListener = (k: string, f: Fn | null, o?: Opt) => { if (!f) return; const cap = typeof o === 'object' ? !!o.capture : !!o, l = this.m.get(k) ?? []; if (l.some((x) => x.f === f && x.cap === cap)) return; l.push({ f, cap, once: typeof o === 'object' && !!o.once }); this.m.set(k, l); };
  removeEventListener = (k: string, f: Fn | null, o?: Opt) => { const cap = typeof o === 'object' ? !!o.capture : !!o, l = this.m.get(k); if (l) this.m.set(k, l.filter((x) => x.f !== f || x.cap !== cap)); };
  /** only：只叫往里走（true）或往外走（false）的那一半，界面那边头尾各来一次 */
  dispatchEvent = (e: Ev, only?: boolean): boolean => {
    const l = this.m.get(e.type); if (!l) return true;
    for (const cap of only === undefined ? [true, false] : [only]) for (const x of l.slice()) { if (x.cap !== cap) continue; if (x.once) this.removeEventListener(e.type, x.f, x.cap); try { if (typeof x.f === 'function') x.f(e); else x.f.handleEvent(e); } catch (err) { console.error(err); } if (e.stopped) return true; }
    return true;
  };
}
const ev = (type: string, o: Record<string, unknown> = {}): Ev => { const e: Ev = { type, timeStamp: now(), cancelable: true, defaultPrevented: false, ...o, preventDefault() { e.defaultPrevented = true; }, stopPropagation() { /* 没有层级 */ }, stopImmediatePropagation() { e.stopped = true; } }; return e; };

/* ================= 时钟 ================= */
/** wx 的 performance.now() 真机上以微秒计，开发者工具里以毫秒计：跟 Date 对一下就知道。对出来之前先用 Date */
const perf = (() => { try { return wx.getPerformance?.() ?? null; } catch { return null; } })(), d0 = Date.now(), p0 = perf ? perf.now() : 0; let unit = 0, last = 0;
export function now(): number {
  const d = Date.now() - d0; let t = d; if (perf) { if (!unit && d >= 60) { const r = (perf.now() - p0) / d; unit = r > 100 ? 1000 : r > 0.5 && r < 2 ? 1 : -1; } if (unit > 0) t = (perf.now() - p0) / unit; }
  return (last = t > last ? t : last);
}
/** 真的 requestAnimationFrame 由 game.js 先存好：打包时这个名字已经指到下面的 raf 了 */
const G = GameGlobal as { __raf: (f: () => void) => number; __caf: (i: number) => void; __WR?: unknown; __FR?: unknown };
/** 一帧里先跑大家排的回调（三维就在里头画），全跑完了再叫 after 画界面：界面盖在三维上面，先后不能乱。
 *  回调里给的时间各个平台不一样，统一换成 now() */
type Beat = (t: number) => void;
export const frame: { after: Beat | null } = { after: null };
let queue = new Map<number, Beat>(), going = queue, tail = 0, asked = false;
const beat = () => { asked = false; const t = now(); going = queue; queue = new Map(); for (const [i, f] of going) { going.delete(i); try { f(t); } catch (e) { console.error(e); } } try { frame.after?.(t); } catch (e) { console.error(e); } if (queue.size || frame.after) ask(); };
const ask = () => { if (!asked) { asked = true; G.__raf(beat); } };
export const raf = (f: Beat): number => { queue.set(++tail, f); ask(); return tail; };
export const caf = (i: number) => { queue.delete(i); going.delete(i); };
/** 界面接手以后，每一帧都要来一遍 */
export const every = (f: Beat) => { frame.after = f; ask(); };

/* ================= 屏幕 ================= */
const real = wx.createCanvas();
export interface Win { w: number; h: number; dpr: number; /** 安全区离四边多远 */ safe: { t: number; r: number; b: number; l: number }; /** 右上角的胶囊按钮 */ pill: { x: number; y: number; w: number; h: number } }
/** 共用代码里直接写的 innerWidth、devicePixelRatio 指到这三个 */ export let innerWidth = 375, innerHeight = 667, devicePixelRatio = 2;
export const win: Win = { w: 375, h: 667, dpr: 2, safe: { t: 0, r: 0, b: 0, l: 0 }, pill: { x: 281, y: 26, w: 87, h: 32 } };
interface Info { windowWidth: number; windowHeight: number; screenWidth?: number; screenHeight?: number; /** 窗口顶边离屏幕顶边多远 */ screenTop?: number; pixelRatio: number; safeArea?: { left: number; top: number; right: number; bottom: number } }
const info = (): Info | null => { for (const f of [() => wx.getWindowInfo(), () => wx.getSystemInfoSync()]) try { const i = f() as Info; if (i.windowWidth > 0 && i.windowHeight > 0) return i; } catch { /* 换一个问 */ } return null; };
/** 上回的读数；读数还停在转屏以前的时候，先用别处听来的尺寸（见“窗口变了”那一段） */ let read = '', told: { w: number; h: number } | null = null; const key = (i: Info) => i.windowWidth + 'x' + i.windowHeight;
/** 每 css 像素最多算几格。布片、字的贴图都照着它画，手机上压低一点省显存（lite.ts） */ let most = Infinity; export const dense = (d: number) => { most = d; measure(); };
function measure() {
  const i = info(); if (i) {
    if (read !== key(i)) { read = key(i); told = null; } win.w = told?.w ?? i.windowWidth; win.h = told?.h ?? i.windowHeight; win.dpr = Math.min(most, i.pixelRatio || 2); const a = i.safeArea; let s = { t: 0, r: 0, b: 0, l: 0 };
    // 官方说 safeArea 按竖屏给，有的机型横过来以后跟着换了方向；刚转完的一阵子还可能是转以前的。看它装不装得进窗口：装得进就照用；
    // 装不进，又跟窗口一横一竖，就换算过来；方向一样，只是窗口比整块屏幕小（底下有导航栏、分屏），左上照用，右下说不准，当没有
    if (a) {
      const W = win.w > win.h, other = a.right - a.left > a.bottom - a.top !== W && (W ? a.right < win.w * 0.9 : a.bottom < win.h * 0.9);
      if (a.right <= win.w + 1 && a.bottom <= win.h + 1) s = { t: a.top, r: win.w - a.right, b: win.h - a.bottom, l: a.left }; else if (!other) s = { t: a.top - (i.screenTop || 0), r: 0, b: 0, l: a.left };
      else if (W) { const k = Math.max(a.top, win.w - a.bottom); s = { t: 0, r: k, b: 0, l: k }; } else s = { t: Math.max(a.left, win.h - a.right), r: 0, b: win.w - a.bottom > 0 ? 34 : 0, l: 0 };
    }
    for (const k of ['t', 'r', 'b', 'l'] as const) s[k] = Math.max(0, Math.min(s[k] || 0, 80)); win.safe = s;
  }
  innerWidth = win.w; innerHeight = win.h; devicePixelRatio = win.dpr;
  // 胶囊总贴着右上角。离右边太远或者出了窗口的，是转屏以前的旧读数，先用估的
  try { const p = wx.getMenuButtonBoundingClientRect(); if (p && p.width > 0 && p.right <= win.w + 1 && p.right > win.w - 140) win.pill = { x: p.left, y: p.top, w: p.width, h: p.height }; else win.pill = { x: win.w - 94 - win.safe.r, y: win.safe.t + (win.w > win.h ? 12 : 4), w: 87, h: 32 }; } catch { /* 用估的 */ }
}
measure();

/** 听说有的安卓基础库，getExtension 答的是数字或 false，不是对象也不是 null。three 只拿 null 当“没有”，别的都当有，一用就崩：不是对象的一律换成 null */
const strict = (c: unknown): unknown => { const g = c as { getExtension?: (n: string) => unknown; strict?: boolean } | null; if (g?.getExtension && !g.strict) try { const f = g.getExtension.bind(g); g.getExtension = (n) => { const e = f(n); return e && typeof e === 'object' ? e : null; }; g.strict = true; } catch { /* 不让改就原样用 */ } return c; };
/** 三维渲染器认的“画布元素”：真画布外面包一层，补上它要的几样 */
const pageHub = new Hub();
export const screen = {
  real, style: {} as Record<string, string>, addEventListener: pageHub.addEventListener, removeEventListener: pageHub.removeEventListener, dispatchEvent: pageHub.dispatchEvent,
  get width() { return real.width; }, set width(v: number) { real.width = v; }, get height() { return real.height; }, set height(v: number) { real.height = v; },
  get clientWidth() { return win.w; }, get clientHeight() { return win.h; },
  getContext: (k: string, a?: object) => strict((real as unknown as { getContext(k: string, a?: object): unknown }).getContext(k, a)),
  getBoundingClientRect: () => ({ left: 0, top: 0, x: 0, y: 0, right: win.w, bottom: win.h, width: win.w, height: win.h }), setPointerCapture() { /* 小游戏里手指按下以后一直归我们 */ }, releasePointerCapture() { /* 同上 */ },
};

/* ================= window、document ================= */
/** 窗口、文档上的监听 */ export const hub = new Hub(), docHub = new Hub(); const plat = (() => { try { return wx.getDeviceInfo().platform; } catch { try { return wx.getSystemInfoSync().platform; } catch { return 'android'; } } })() as string;
export const platform = plat; /** 电脑上的微信 */ export const desk = plat === 'windows' || plat === 'mac' || plat === 'ohos_pc';
const make = (t: string) => { t = t.toLowerCase(); if (t === 'canvas') return wx.createCanvas(); if (t === 'img' || t === 'image') return wx.createImage(); throw new Error('小游戏里没有 <' + t + '>'); };
export const document = {
  hidden: false, visibilityState: 'visible', activeElement: null, createElement: make, createElementNS: (_: string, t: string) => make(t), addEventListener: docHub.addEventListener, removeEventListener: docHub.removeEventListener,
};
class Resize { constructor(f: () => void) { hub.addEventListener('resize', () => f()); } observe() { /* 只有一块画布，跟着窗口走 */ } unobserve() { /* 同上 */ } disconnect() { /* 同上 */ } }
/** 存东西：一个键最多 1 MB，够用 */
export const localStorage = { getItem(k: string): string | null { try { const v: unknown = wx.getStorageSync(k); return v === '' || v === undefined || v === null ? null : String(v); } catch { return null; } }, setItem(k: string, v: string) { wx.setStorageSync(k, String(v)); }, removeItem(k: string) { try { wx.removeStorageSync(k); } catch { /* 没有就算了 */ } } };
export const performance = { now };
export const navigator = { userAgent: desk ? 'WeChatMiniGame ' + plat : 'Mobile WeChatMiniGame ' + plat, maxTouchPoints: desk ? 0 : 5, language: 'zh-CN' };
export const window = {
  addEventListener: hub.addEventListener, removeEventListener: hub.removeEventListener, dispatchEvent: hub.dispatchEvent, document, navigator, localStorage, performance, requestAnimationFrame: raf, cancelAnimationFrame: caf, setTimeout, clearTimeout, setInterval, clearInterval, ResizeObserver: Resize,
  get innerWidth() { return win.w; }, get innerHeight() { return win.h; }, get devicePixelRatio() { return win.dpr; },
};
export { Resize as ResizeObserver };
export const { addEventListener, removeEventListener } = hub;

/** three 拿这两样登记显存里的东西，iOS 14.5 以前没有。有就用系统的（game.js 先存好了），没有就换成记着不放的普通引用：该释放的东西我们都自己释放，不靠它 */
export const WeakRef = G.__WR ?? class<T> { constructor(private o: T) {} deref() { return this.o; } };
export const FinalizationRegistry = G.__FR ?? class { register() { /* 不记 */ } unregister() { /* 不记 */ } };

/* ================= 系统消息 → 事件 ================= */
/* 窗口变了。官方只保证转屏会来 onDeviceOrientationChange，没说一定来 onWindowResize；来的那一刻，getWindowInfo 的读数也可能还是旧的。
 * 所以两个消息都听，消息里带的尺寸和读数对着看，之后一秒里再量几回，真变了才重排 */
const sign = () => [win.w, win.h, win.dpr, ...Object.values(win.safe), ...Object.values(win.pill)].join();
const look = () => { const a = sign(); measure(); if (a !== sign()) hub.dispatchEvent(ev('resize')); };
let later: ReturnType<typeof setTimeout>[] = []; const soon = () => { for (const t of later) clearTimeout(t); later = [0, 100, 300, 600, 1000].map((t) => setTimeout(look, t)); };
type Size = { windowWidth: number; windowHeight: number };
wx.onWindowResize?.((e: Size & { size?: Size }) => { const s = e?.size ?? e, i = info(); /* 网页上写在 size 里，类型定义写在最外层 */ if (i && s?.windowWidth > 0 && s.windowHeight > 0 && key(i) === read) told = key(s as Info) === read ? null : { w: s.windowWidth, h: s.windowHeight }; look(); soon(); });
wx.onDeviceOrientationChange?.((e: { value?: string }) => turned(/^land/.test(e?.value ?? '')));
/** 微信说转成横的（或竖的）了。过一秒手上的方向还不对：读数已经对了就用读数；读数还是旧的，而整块屏幕的尺寸换过来了，就先用屏幕的。
 *  屏幕得正好是手上这个窗口横竖对调才算：平板上、分屏里，窗口只占屏幕一块，微信答了“转好了”它也不会动。连着转两回，只看最后一回 */
let late: ReturnType<typeof setTimeout> | undefined; const near = (a: number, b: number) => Math.abs(a - b) < b * 0.15;
export function turned(wide: boolean) { soon(); clearTimeout(late); late = setTimeout(() => { const i = info(); if (!i || win.w > win.h === wide) return; const w = i.screenWidth ?? 0, h = i.screenHeight ?? 0; if (i.windowWidth > i.windowHeight === wide) told = null; else if (w > h === wide && near(w, win.h) && near(h, win.w)) told = { w, h }; else return; look(); }, 1100); }
const seen = (on: boolean) => { if (document.hidden === !on) return; document.hidden = !on; document.visibilityState = on ? 'visible' : 'hidden'; /* 先说进后台，声音才会当场收住，不留半截等回来再响 */ docHub.dispatchEvent(ev('visibilitychange')); /* 松手、松键的消息在后台收不到，先当成都松开了，跟浏览器一样 */ if (!on) hub.dispatchEvent(ev('blur')); };
/** 切走、切回来，头一个知道的是黑匣子（box.ts）：后头接声音、重画都可能出事，得先记下来 */ export const life = { show() { /* 等 box 来填 */ }, hide() { /* 同上 */ } };
wx.onShow(() => { life.show(); seen(true); measure(); hub.dispatchEvent(ev('resize')); soon(); }); wx.onHide(() => { life.hide(); seen(false); });

/** 手指、鼠标、键盘、滚轮。界面装上以后全归它派（dom/input.ts），没装的时候（只跑三维的自测）按最简单的来 */
export type Phase = 'down' | 'move' | 'up' | 'cancel';
export interface Hands { finger(p: Phase, id: number, x: number, y: number, t: number): void; /** 屏幕上现在有哪几根，拿来对账 */ all(ids: number[]): void; key(down: boolean, key: string, code: string, repeat: boolean): void; wheel(x: number, y: number, dx: number, dy: number): void; /** 右键：0 按下 1 挪动 2 抬起 */ right(p: Phase, x: number, y: number, dx: number, dy: number): void }
export const hands: { on: Hands | null } = { on: null };
type T = { identifier: number; clientX: number; clientY: number };
const touch = (p: Phase, type: string) => (e: { changedTouches?: readonly T[]; touches?: readonly T[] }) => {
  if (p === 'down' && e.touches?.length) hands.on?.all(e.touches.map((t) => t.identifier));
  for (const { identifier: id, clientX: x, clientY: y } of e.changedTouches ?? []) {
    if (hands.on) { hands.on.finger(p, id, x, y, now()); continue; }
    const o = ev(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, movementX: 0, movementY: 0, buttons: p === 'up' || p === 'cancel' ? 0 : 1, target: screen }); if (p === 'down') pageHub.dispatchEvent(o); if (!o.stopped) hub.dispatchEvent(o);
  }
};
wx.onTouchStart(touch('down', 'pointerdown')); wx.onTouchMove(touch('move', 'pointermove')); wx.onTouchEnd(touch('up', 'pointerup')); wx.onTouchCancel(touch('cancel', 'pointercancel'));
/** 画布上的监听 */ export const page = pageHub;
// 键盘、滚轮、右键、最小化，只有电脑版微信有。左键微信会当成触摸发过来
if (desk) {
  type On<A> = ((f: (e: A) => void) => void) | undefined; const W = wx as unknown as { onKeyDown: On<{ key: string; code: string }>; onKeyUp: On<{ key: string; code: string }>; onWheel: On<{ x: number; y: number; deltaX: number; deltaY: number }>; onMouseDown: On<{ button: number; x: number; y: number }>; onMouseMove: On<{ x: number; y: number; movementX: number; movementY: number }>; onMouseUp: On<{ button: number; x: number; y: number }>; onWindowStateChange: On<{ state: string }> }, held = new Set<string>(); let right = false;
  const key = (down: boolean) => (e: { key: string; code: string }) => { const repeat = down && held.has(e.code); if (down) held.add(e.code); else held.delete(e.code); if (hands.on) hands.on.key(down, e.key, e.code, repeat); else hub.dispatchEvent(ev(down ? 'keydown' : 'keyup', { key: e.key, code: e.code, repeat, target: screen })); };
  W.onKeyDown?.(key(true)); W.onKeyUp?.(key(false)); W.onWheel?.((e) => hands.on?.wheel(e.x, e.y, e.deltaX, e.deltaY));
  W.onMouseDown?.((e) => { if (e.button === 2) { right = true; hands.on?.right('down', e.x, e.y, 0, 0); } }); W.onMouseMove?.((e) => { if (right) hands.on?.right('move', e.x, e.y, e.movementX || 0, e.movementY || 0); }); W.onMouseUp?.((e) => { if (e.button === 2 && right) { right = false; hands.on?.right('up', e.x, e.y, 0, 0); } });
  W.onWindowStateChange?.((e) => { if (e.state === 'minimize') { held.clear(); seen(false); } else seen(true); }); docHub.addEventListener('visibilitychange', () => { if (document.hidden) held.clear(); });
}
