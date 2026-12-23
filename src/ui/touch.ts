/** 触屏：左下角的摇杆（底盘按住不动，毛线球在圈里跟着手指走），右下角点火键 */
import { clamp } from '../core/math';
import { spot, turn } from '../core/turn';
import { ART } from './atlas';
import { h, pic } from './dom';
import { SPRING, type Env } from './env';
import { boxPath, dpr, felt, sew } from './felt';
import type { Box } from './hud';
/** 推到底要挪多远；离底盘中心多近算按在底盘上（盘子半径 66，外加指头宽） */
const R = 56, NEAR = 70; /** 底盘离屏幕边最近能到多近：再近，往那边就没地方推了 */ const EDGE = 24; /** 手指挪出这么远才算真在推 */ const STIR = 8;
export class Touch {
  el = h('.pads'); private zone = h('.stz', { 'aria-hidden': 'true' }); /** 底盘平时待的地方，位置写在样式里 */ private home = h('.sth'); private base = h('.stb'); private line = h('.stl'); private knob = h('.stk', null, h('i.ball')); private bx = 0; private by = 0; private kx = 0; private ky = 0; private spin = 0;
  /** 按着摇杆的那根手指，null 就是没人按 */ private id: number | string | null = null;
  /** 屏幕上现在有哪几根手指 */ private live: TouchList[number][] = [];
  /** 摇杆还没露面就先按在屏幕上的（开场时拇指已经等着了）：它的消息归底下那层，得从外面领过来 */ private early = new Set<number>();
  /** 暂停的时候手指没抬：接着玩，底盘还在老地方 */ private was: [id: number, bx: number, by: number, ox: number, oy: number] | null = null;
  /** 从手指落下的地方算起：贴着屏幕边按下，底盘到不了手指正下方，差的这点不能当成推 */ private ox = 0; private oy = 0;
  /** 按下以后还没挪过。多半是握手机的手掌蹭着了边，再来一根就让位 */ private still = false; private x0 = 0; private y0 = 0;
  /** 让了位的手指，挪动了才重新算数 */ private idle = new Map<number, [number, number]>();
  private fire: HTMLButtonElement; private ring = h('canvas.ring', { 'aria-hidden': 'true' }); private n = -1; private rg = -1; private dots: HTMLElement[] = []; private on = false;
  constructor(private env: Env) {
    felt(this.base, { felt: 'ink', r: 99, body: 0.62, st: { in: 9, c: 'c', len: 9, gap: 6, w: 3.4 }, sh: [0, 2, 8, 0.3], seed: 31 });
    this.fire = h('button.fire', { type: 'button', 'aria-label': '点一支炮仗冲刺' }, this.ring, pic('art', ART, 'cracker'), h('i.sp')); felt(this.fire, { felt: 'cream', r: 99, back: ['red', 6], st: { in: 8, c: 'r', len: 9, gap: 5.5 }, seed: 33 });
    const d = h('.dots'); for (let i = 0; i < 3; i++) { const e = h('i'); this.dots.push(e); d.append(e); } this.fire.append(d);
    this.el.append(this.home, this.zone, this.base, this.line, this.knob, this.fire); this.stick();
    const f = this.fire; f.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.env.hooks.dash(); f.classList.add('dn'); if (this.n > 0) this.env.anim(f, [{ transform: 'scale(1)' }, { transform: 'scale(.86)', offset: 0.3 }, { transform: 'scale(1)' }], 300, { easing: SPRING }); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave'] as const) f.addEventListener(k, () => f.classList.remove('dn'));
    f.addEventListener('touchstart', (e) => e.cancelable && e.preventDefault(), { passive: false }); f.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); this.env.hooks.dash(); } }); for (const l of [env.onPress, env.onArt]) l.push(() => (this.rg = this.n = -1));
  }
  /** 读手指。用触摸事件而不是指针事件：它每次都带着“屏幕上还有哪几根”，按下、抬起的消息漏了也能对上账，摇杆不会黏住，也不会不认人。
   *  默认动作只在按下那一刻拦，浏览器就不会把这一划当成滑页面、返回上一页。划动的时候不拦，整个页面也不许有会拦 touchmove 的监听：
   *  iOS 26 上两样一起拦，画面一忙，触摸会整个冻住一秒（WebKit 306598） */
  private stick() {
    const z = this.zone, native = 'ontouchstart' in window, at = (p: { clientX: number; clientY: number }): [number, number] => { const [x, y] = spot(p.clientX, p.clientY); return [x / this.env.s, y / this.env.s]; };
    const ours = (t: TouchList[number]) => t.target === z || this.early.has(t.identifier);
    const over = (t: TouchList[number]) => { const r = z.getBoundingClientRect(); return t.clientX > r.left && t.clientX < r.right && t.clientY > r.top && t.clientY < r.bottom; };
    z.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    const sync = (e: TouchEvent) => {
      const l = (this.live = [...e.touches]), find = (k: unknown) => l.find((t) => t.identifier === k);
      // 号码会重复用：又按下一根同号的，说明上一根早就抬了
      if (e.type === 'touchstart') for (const { identifier: k } of e.changedTouches) { this.early.delete(k); this.idle.delete(k); if (this.id === k) this.drop(); if (this.was?.[0] === k) this.was = null; }
      for (const q of [this.early, this.idle]) for (const k of [...q.keys()]) if (!find(k)) q.delete(k); if (this.was && !find(this.was[0])) this.was = null;
      if (typeof this.id === 'number') {
        const o = find(this.id); if (!o) this.drop(); else {
          this.move(...at(o)); if (!this.still || e.type !== 'touchstart') return;
          // 先来的一动没动，新来的更像是要推的：换人
          const far = (t: TouchList[number]) => { const [x, y] = at(t); return Math.hypot(x - this.bx, y - this.by); }, t = [...e.changedTouches].find((t) => t.identifier !== this.id && ours(t) && over(t) && (this.sum || far(t) < far(o))); if (!t) return;
          this.idle.set(o.identifier, at(o)); this.drop(); this.was = null; return this.press(t.identifier, ...at(t));
        }
      }
      if (!this.on || this.id !== null) return;
      const up = (t: TouchList[number]) => { const p = this.idle.get(t.identifier); if (!p) return true; const [x, y] = at(t); return Math.hypot(x - p[0], y - p[1]) > STIR; };
      const t = (this.was && find(this.was[0])) ?? l.find((t) => t.target === z && over(t) && up(t)) ?? l.find((t) => ours(t) && over(t) && up(t)); if (t) { this.idle.delete(t.identifier); this.press(t.identifier, ...at(t)); }
    };
    for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) window.addEventListener(k, sync, { capture: true, passive: true });
    // 触控笔、没有触摸事件的浏览器
    const mine = (e: PointerEvent) => this.id === 'p' + e.pointerId; z.addEventListener('pointerdown', (e) => { if ((native && e.pointerType === 'touch') || e.button > 0) return; e.preventDefault(); try { z.setPointerCapture(e.pointerId); } catch { /* 指针已抬起 */ } this.press('p' + e.pointerId, ...at(e)); }); z.addEventListener('pointermove', (e) => { if (mine(e)) this.move(...at(e)); }, { passive: true }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) z.addEventListener(k, (e) => { if (mine(e)) this.drop(); });
    for (const k of ['blur', 'pagehide'] as const) window.addEventListener(k, () => this.drop()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(); });
    let m = this.env.mode, s = this.env.s, lie = turn.on;
    this.env.onLayout.push(() => {
      const E = this.env, same = E.mode === m && turn.on === lie, k = s / E.s; m = E.mode; s = E.s; lie = turn.on; if (this.was) { const [i, ...v] = this.was; this.was = same ? [i, ...(v.map((n) => n * k) as [number, number, number, number])] : null; } for (const p of this.idle.values()) { p[0] *= k; p[1] *= k; }
      if (same && this.id !== null) { /* 只是地址栏伸缩之类：手指没动，底盘也还在它底下，接着推 */ for (const n of ['bx', 'by', 'ox', 'oy', 'x0', 'y0'] as const) this[n] *= k; this.pose(this.kx * k, this.ky * k); return; }
      this.drop(); if (!same) { this.was = null; this.idle.clear(); } this.rest();
    });
  }
  /** 摇杆底盘和点火键占着的地方：方向牌要躲开 */
  taken(): Box[] { if (!this.on) return []; const f = this.fire; return [[this.bx - 68, this.by - 68, this.bx + 68, this.by + 68], [f.offsetLeft - 8, f.offsetTop - 8, f.offsetLeft + f.offsetWidth + 8, f.offsetTop + f.offsetHeight + 8]]; }
  /** 毛线球离底盘中心 (dx, dy) */
  private pose(dx: number, dy: number) { const { bx, by } = this, l = Math.hypot(dx, dy); this.base.style.transform = `translate(${bx}px,${by}px)`; this.knob.style.transform = `translate(${bx + dx}px,${by + dy}px)`; this.spin += (dx - this.kx) * 1.8; this.kx = dx; this.ky = dy; (this.knob.firstElementChild as HTMLElement).style.setProperty('--r', this.spin.toFixed(1) + 'deg'); this.line.style.transform = `translate(${bx}px,${by}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scaleX(${(l / 100).toFixed(3)})`; }
  private rest() { this.bx = this.home.offsetLeft; this.by = this.home.offsetTop; this.pose(0, 0); }
  /** 底盘这回是叫到手指底下来的 */ private sum = false;
  /** 按在底盘上，底盘原地不动；按得远，这一回把底盘叫到手指底下。从这一刻到松手，底盘再也不挪 */
  private press(id: number | string, x: number, y: number) {
    const { W, H } = this.env, w = this.was; this.id = id; this.rest(); this.ox = this.oy = 0; this.x0 = x; this.y0 = y; this.still = true; this.sum = false;
    if (w && w[0] === id) [, this.bx, this.by, this.ox, this.oy] = w; else if (Math.hypot(x - this.bx, y - this.by) > NEAR) { this.bx = clamp(x, EDGE, W - EDGE); this.by = clamp(y, EDGE, H - EDGE); this.ox = x - this.bx; this.oy = y - this.by; this.sum = true; }
    this.el.classList.add('act'); this.move(x, y);
  }
  private move(x: number, y: number) {
    if (this.still && Math.hypot(x - this.x0, y - this.y0) > STIR) this.still = false; const { W, H } = this.env, X = this.bx + this.ox, Y = this.by + this.oy, dx = x - X, dy = y - Y, l = Math.hypot(dx, dy), k = l > R ? R / l : 1; this.pose(dx * k, dy * k);
    // 离屏幕边近的话，往那边没有 R 那么多地方可推，有多少算多少，照样推得到底
    const far = (d: number, lo: number, hi: number) => clamp(d < 0 ? lo : hi, EDGE, R), u = dx / far(dx, X, W - X), v = dy / far(dy, Y, H - Y), m = Math.hypot(u, v), dz = 0.12, g = m < dz ? 0 : (Math.min(1, m) - dz) / (1 - dz) / m; this.env.hooks.stick(u * g, -v * g);
  }
  private drop() { if (this.id === null) return; this.was = typeof this.id === 'number' ? [this.id, this.bx, this.by, this.ox, this.oy] : null; this.id = null; this.el.classList.remove('act'); this.env.hooks.stick(0, 0); this.rest(); }
  show(on: boolean) { if (on === this.on) return; this.on = on; this.early = new Set(on ? this.live.map((t) => t.identifier) : []); this.el.classList.toggle('on', on); this.drop(); if (on) { this.rest(); this.n = this.rg = -1; this.env.anim(this.fire, [{ opacity: 0, transform: 'translate(40px,40px) rotate(20deg)' }, { opacity: 1, transform: 'none' }], 520, { delay: 260, fill: 'backwards', easing: SPRING }); } }
  charge(n: number, regen: number) {
    if (!this.on || !this.env.touch) return; if (n !== this.n) { this.n = n; this.dots.forEach((d, i) => d.classList.toggle('on', i < n)); this.fire.classList.toggle('empty', n < 1); this.rg = -1; }
    const q = n >= 3 ? 1 : Math.round(Math.min(1, regen) * 18) / 18; if (q === this.rg) return; this.rg = q; const c = this.ring, px = dpr(), W = 118; c.width = c.height = Math.ceil(W * px); const x = c.getContext('2d')!; x.scale(px, px); if (n < 3 && q > 0) sew(x, boxPath(6, 6, W - 12, W - 12, 99), { in: 0, c: 'g', len: 11, gap: 5, w: 4.4 }, true, 3, 0, q);
  }
}
