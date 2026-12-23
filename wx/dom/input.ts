/** 手指、鼠标、键盘 → 界面上的事件。规矩跟浏览器一样：先 pointer 后 touch，按在谁身上以后就一直归谁；
 *  按下那一刻被拦了默认动作的，既不滑列表也不算点中。没点着界面的手指，目标是三维那块画布。
 *  几条铁律（摇杆底盘绝不挪动、连点的第二下不许误进别的界面、滑动的速度怎么算）记在 docs/DESIGN.md，改这里之前先看 */
import { desk, document, docHub, hands, hub, page, screen, type Phase } from '../env';
import { again, moving } from '../turn';
import { halt } from './anim';
import { body, dispatch, doc, El, Event, HTMLInputElement, ops } from './dom';
import { world } from './geo';
import { hit } from './paint';

type At = El | typeof screen;
/** 手指挪出这么远，才算在划，不算在点 */ const SLOP = 10;
/** 上一下点在哪儿、点的是谁 */ interface Tap { at: number; x: number; y: number; e: El | null }
interface Finger {
  id: number; x: number; y: number; x0: number; y0: number; at: At; /** 按下时底下是哪颗按钮 */ key: El | null; /** 按下去的样子给了谁 */ b: El | null; pan: Pan | null; far: boolean;
  /** 默认动作被拦了 */ dead: boolean; /** 画面正在转，这根不算数，只留着对账 */ mute: boolean; /** 是来叫停的：列表正溜着 */ caught: boolean; base: Tap | null; /** 连点的第二下，底下已经换了东西 */ echo: boolean; /** 电脑上正拖着的滑条 */ bar: HTMLInputElement | null;
}
/** 手指带着滑的列表：松手以后带一点惯性 */
interface Pan { e: El; up: boolean; id: number | null; pos: number; v: number; at: number; last: number }

const on = new Map<number, Finger>(), pans = new Map<El, Pan>(), rolled = new Set<El>(); let prev: Tap | null = null; /** 右键按着 */ let right = false;

/* ================= 派事件 ================= */
function send(at: At, type: string, o: Record<string, unknown>): Event {
  const e = new Event(type, { bubbles: true, cancelable: true, ...o }); if (at instanceof El && at.isConnected) { dispatch(at, e); return e; }
  // 点在三维上，或者按着的那个已经从界面上拿走了：窗口上照样要听见，摇杆靠它对账
  e.target = at; hub.dispatchEvent(e as never, true); if (!e.stop && at === screen) page.dispatchEvent(e as never); if (!e.stop) hub.dispatchEvent(e as never, false); return e;
}
const ptr = (f: Finger, type: string, held: boolean, dx = 0, dy = 0) => send(f.at, type, { pointerId: desk ? 1 : f.id, pointerType: desk ? 'mouse' : 'touch', isPrimary: true, clientX: f.x, clientY: f.y, movementX: dx, movementY: dy, button: type === 'pointermove' ? -1 : 0, buttons: (held ? 1 : 0) | (right ? 2 : 0) });
const dot = (f: Finger) => ({ identifier: f.id, clientX: f.x, clientY: f.y, pageX: f.x, pageY: f.y, target: f.at });
/** 电脑上没有触摸事件，跟浏览器一样 */
const touch = (f: Finger, type: string): boolean => { if (desk) return false; const l = [...on.values()].map(dot); return send(f.at, type, { touches: l, targetTouches: l.filter((t) => t.target === f.at), changedTouches: [dot(f)] }).defaultPrevented; };

/* ================= 点中了谁 ================= */
const whole = (e: El | null) => e && (e.closest('label') ?? e.closest('button') ?? e), there = (x: number, y: number) => whole(hit(x, y));
/** 头一下点的那个，现在还在不在老地方 */ const gone = (b: Tap | null) => !!b && there(b.x, b.y) !== b.e;
const press = (f: Finger, b: El | null) => { if (f.b === b) return; if (f.b) { f.b.down = false; f.b.mark(2); } f.b = b; if (b) { b.down = true; b.mark(2); } };
/** 点中以后浏览器自己会做的事：点布条就是点里头那个框 */
function act(e: El) { const i = e instanceof HTMLInputElement ? e : (e.closest('label')?.querySelector('input') as HTMLInputElement | null | undefined); if (i?.type === 'text') i.focus(); }
function click(f: Finger) {
  const e = hit(f.x, f.y), k = whole(e); if (!e || !k || k !== f.key || (k as El & { disabled: boolean }).disabled) return; if (Math.hypot(f.x - f.x0, f.y - f.y0) > SLOP + 2 && k.tag !== 'button' && k.tag !== 'label') return;
  if (f.base && (f.echo || gone(f.base))) return; for (let p: El | null = e; p; p = p.parentNode) { const s = pans.get(p); if (s) s.v = 0; }
  again(!!f.base); const c = send(e, 'click', { detail: 1, clientX: f.x, clientY: f.y, pointerType: desk ? 'mouse' : 'touch', button: 0 }); again(false); if (!c.defaultPrevented) act(e);
}

/* ================= 滑列表 ================= */
/** 能往这个方向滑的最近一层 */
function scroller(at: At, up: boolean): El | null { for (let e = at instanceof El ? at : null; e; e = e.parentNode) { const v = e.cs?.own[up ? 'overflow-y' : 'overflow-x']; if ((v === 'auto' || v === 'scroll') && (up ? e.sh - e.h : e.sw - e.w) > 1.5) return e; } return null; }
function put(p: Pan) { const { e } = p, m = Math.max(0, p.up ? e.sh - e.h : e.sw - e.w), q = Math.max(0, Math.min(m, p.pos)); if (q !== p.pos) p.v = 0; /* 到头了 */ p.pos = q; if (p.up) e.scrollTop = q; else e.scrollLeft = q; }
function drag(f: Finger, dx: number, dy: number, t: number) {
  const p = f.pan!; if (pans.get(p.e) !== p) return; /* 后来的手指接走了 */ const m = world(p.e), d = -(p.up ? dy : dx) / (Math.hypot(...(p.up ? [m[2], m[3]] : [m[0], m[1]])) || 1), n = t - p.at;
  /* 停得越久，前面的速度越不算数 */ p.v += (d / Math.max(8, n) - p.v) * (1 - Math.exp(-n / 24)); p.at = t; p.pos += d; put(p);
}
function start(f: Finger, t: number) {
  const up = Math.abs(f.y - f.y0) > Math.abs(f.x - f.x0), e = desk && !up ? null : scroller(f.at, up); /* 电脑上横着翻的那几排自己会拖（ui/free.ts） */ if (!e) return;
  halt(e); const p: Pan = { e, up, id: f.id, pos: up ? e.scrollT : e.scrollL, v: 0, at: t, last: t }; pans.set(e, p); f.pan = p; press(f, null); ptr(f, 'pointercancel', false);
}
/** 惯性走一步，再把滚过的告诉它自己（两头的淡出靠这个）。每帧开头叫 */
export function coast(t: number) {
  for (const [e, p] of pans) { if (p.id !== null) continue; if (!p.v || !e.isConnected) { pans.delete(e); continue; } const dt = Math.min(40, Math.max(0, t - p.last)); p.last = t; p.pos += p.v * dt; put(p); p.v *= Math.exp(-dt / 330); if (Math.abs(p.v) < 0.02) p.v = 0; }
  if (rolled.size) { const l = [...rolled]; rolled.clear(); for (const e of l) dispatch(e, new Event('scroll')); }
}
ops.scrolled = (e) => { rolled.add(e); };

/* ================= 滑条（电脑上用鼠标拖；手指拖由 ui/panels.ts 自己算） ================= */
function pull(f: Finger) { const i = f.bar!, r = i.getBoundingClientRect(), k = r.width / (i.w || 1), lo = +(i.getAttribute('min') ?? 0), hi = +(i.getAttribute('max') ?? 100), st = +(i.getAttribute('step') ?? 1) || 1, u = Math.max(0, Math.min(1, ((f.x - r.left) / k - 16) / Math.max(1, i.w - 32))), v = String(lo + Math.round(((hi - lo) * u) / st) * st); if (v !== i.value) { i.value = v; dispatch(i, new Event('input', { bubbles: true })); } }

/* ================= 一根手指的一生 ================= */
function down(id: number, x: number, y: number, t: number) {
  const old = on.get(id); if (old) drop(old); const e = hit(x, y), mute = moving(), base = prev && t - prev.at < 500 && Math.hypot(x - prev.x, y - prev.y) < 36 ? prev : null;
  const f: Finger = { id, x, y, x0: x, y0: y, at: e ?? screen, key: whole(e), b: null, pan: null, far: false, dead: false, mute, caught: false, base, echo: false, bar: null }; on.set(id, f); if (mute) return;
  for (let p: El | null = e; p; p = p.parentNode) { const s = pans.get(p); if (s && s.id === null) { if (Math.abs(s.v) > 0.05) f.caught = true; s.v = 0; } halt(p); }
  f.echo = gone(base); if (!f.echo) { const b = e?.closest('button'); if (b && !b.disabled) press(f, b); ptr(f, 'pointerdown', true); } f.dead = touch(f, 'touchstart');
  if (desk && e instanceof HTMLInputElement && e.type === 'range' && !f.echo) { f.bar = e; pull(f); }
}
function move(f: Finger, x: number, y: number, t: number) {
  const dx = x - f.x, dy = y - f.y; if (!dx && !dy) return; f.x = x; f.y = y; if (f.pan) { drag(f, dx, dy, t); touch(f, 'touchmove'); return; }
  if (!f.mute) ptr(f, 'pointermove', true, dx, dy); touch(f, 'touchmove'); if (f.bar) pull(f); if (f.far || Math.hypot(x - f.x0, y - f.y0) <= SLOP) return; f.far = true; if (!f.dead && !f.mute && !f.bar) start(f, t);
}
function up(f: Finger, x: number, y: number, t: number) {
  if (x !== f.x || y !== f.y) move(f, x, y, t); if (!f.echo && !f.mute) prev = { at: t, x, y, e: there(x, y) }; on.delete(f.id); press(f, null); const p = f.pan;
  if (p) { if (p.id === f.id) { p.id = null; p.last = t; if (t - p.at > 90) p.v = 0; /* 停住了再松手，不甩 */ } touch(f, 'touchend'); return; }
  if (!f.mute) ptr(f, 'pointerup', false); const no = touch(f, 'touchend'); if (f.bar) dispatch(f.bar, new Event('change', { bubbles: true })); if (!no && !f.dead && !f.mute && !f.caught) click(f);
}
/** 系统收走了这根手指（来电、切后台、手势） */
function drop(f: Finger) { on.delete(f.id); press(f, null); if (f.pan) { if (f.pan.id === f.id) { f.pan.id = null; f.pan.v = 0; } } else if (!f.mute) ptr(f, 'pointercancel', false); touch(f, 'touchcancel'); }

const held = new Set<string>();
hands.on = {
  finger(p: Phase, id, x, y, t) { if (p === 'down') return down(id, x, y, t); const f = on.get(id); if (!f) return; if (p === 'move') move(f, x, y, t); else if (p === 'up') up(f, x, y, t); else drop(f); },
  // 抬起的消息偶尔会丢：又有手指按下时，系统说已经不在屏幕上的，都当它抬了
  all(ids) { for (const f of [...on.values()]) if (!ids.includes(f.id)) drop(f); },
  key(d, key, code, repeat) {
    if (d) held.add(code); else held.delete(code); const a = doc.activeElement, t = a?.isConnected ? a : body, e = send(t, d ? 'keydown' : 'keyup', { key, code, repeat, isComposing: false, shiftKey: held.has('ShiftLeft') || held.has('ShiftRight') });
    if (d && !repeat && !e.defaultPrevented && t.tag === 'button' && /^(Enter|NumpadEnter|Space)$/.test(code)) t.click();
  },
  wheel(x, y, dx, dy) { const e = hit(x, y), w = send(e ?? screen, 'wheel', { deltaX: dx, deltaY: dy, deltaMode: 0, clientX: x, clientY: y }); if (!e || w.defaultPrevented) return; const v = Math.abs(dy) >= Math.abs(dx), s = scroller(e, v); if (!s) return; halt(s); if (v) s.scrollTop += dy; else s.scrollLeft += dx; },
  right(p, x, y, dx, dy) {
    const l = [...on.values()][0], o = { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: x, clientY: y, movementX: dx, movementY: dy }; if (p === 'down') right = true; else if (p === 'up') right = false; const buttons = (l ? 1 : 0) | (right ? 2 : 0);
    // 左右键一起按时，浏览器只有头一个键发 pointerdown、最后一个键发 pointerup，中间的都算挪动
    send(l?.at ?? hit(x, y) ?? screen, p === 'move' || l ? 'pointermove' : p === 'down' ? 'pointerdown' : 'pointerup', { ...o, buttons, button: p === 'move' || l ? -1 : 2 });
  },
};
docHub.addEventListener('visibilitychange', () => { if (!document.hidden) return; held.clear(); right = false; for (const f of [...on.values()]) drop(f); });
