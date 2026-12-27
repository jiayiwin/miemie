/** 游戏中的界面：直径、钟、下一个目标、炮仗、连滚、方向箭头、年兽。每帧只改变化了的值 */
import type { HudState } from '../contracts';
import { SAYS } from '../game/luck';
import { clamp, damp, dampAng, sat, sizeText } from '../core/math';
import { CATALOG, ZONE_NAMES } from '../level/catalog';
import { ART, EMB } from './atlas';
import { NIAN } from './copy';
import { h, icon, partIcon, pic, put, setIcon, svg, text } from './dom';
import { SPRING, type Env } from './env';
import { boxPath, dpr, felt, gpx, lineW, mk, press, sew, word, yarn, type Patch, toss } from './felt';
import { PAUSE_SVG } from './icons';

const RING = 20;
/** 左、上、右、下 */
export type Box = [number, number, number, number];
/** 牌子自己占多大：[半宽, 往上, 往下] */ type Foot = [number, number, number];
/** 找空位时依次试的偏角（弧度）和远近 */
const TURN = [0, 0.17, -0.17, 0.35, -0.35, 0.53, -0.53, 0.72, -0.72, 0.95, -0.95, 1.2, -1.2], REACH = [1, 0.86, 1.16, 1.34, 0.72];
interface Spot { x: number; y: number; on: boolean }
/** 圆角箭头：尖朝上 */
const arrowPath = (c: CanvasRenderingContext2D, w: number, hh: number) => { c.lineJoin = 'round'; c.lineWidth = 9; c.beginPath(); c.moveTo(w / 2, 7); c.lineTo(w - 9, hh * 0.56); c.lineTo(w * 0.66, hh * 0.56); c.lineTo(w * 0.66, hh - 8); c.lineTo(w * 0.34, hh - 8); c.lineTo(w * 0.34, hh * 0.56); c.lineTo(9, hh * 0.56); c.closePath(); c.fill(); c.stroke(); };
export class Hud {
  el = h('.hud'); private on = false;
  private num = h('b.num'); private nStr = ''; private unit = h('span.unit'); private zn = h('small.zn'); private ring = h('canvas.ring', { 'aria-hidden': 'true' }); private dia!: HTMLElement; private lit = -1; private lastR = 0; private popT = 0;
  private flock = h('b.n.z0', null, '0'); private kn = h('b.n.z0', null, '0'); private knW = h('span.kw', null, pic('emb', EMB, 'burst'), this.kn); private nKn = -1; private shp!: HTMLElement; private nShp = -1;
  private clk!: HTMLElement; private face = h('.face'); private hh = h('i.hh'); private mm = h('i.mm'); private ss = h('i.ss'); private dg: HTMLElement[] = []; private sec = -1; private hot = false; private pFace!: Patch; private pStrip!: Patch;
  private goal!: HTMLElement; private gIco = icon(0); private gCap = h('small'); private gName = h('b'); private gBar = h('canvas.bar', { 'aria-hidden': 'true' }); private gT = -2; private gLit = -1; private gOk = false; private pGoal!: Patch;
  /** 正凑着的吉祥话：一块小红布牌 */ private say!: HTMLElement; private sCap = h('small'); private sTx = h('b'); private sRow = h('.pts'); private pSay!: Patch; private sI = -1; private sHv: number[] = []; private sWas: number[] = []; private sHold = 0;
  private pocket!: HTMLElement; private ck: { e: HTMLElement; b: HTMLElement; st: number }[] = [];
  private cmb!: HTMLElement; private cCv = h('canvas', { 'aria-hidden': 'true' }); private cN = 0; private cShow = false; private punch = 0; private cSc = 1; private rope!: HTMLElement; private ropeIn!: HTMLElement; private spark!: HTMLElement; private cK = -1;
  private arr!: HTMLElement; private aA = 0; private aOn = false; private aP: Spot = { x: 0, y: 0, on: false }; private nia!: HTMLElement; private nPtr!: HTMLElement; private nLab!: HTMLElement; private nTxt = h('b'); private nA = 0; private nUp = false; private nBare = false; private nT = 0; private nP: Spot = { x: 0, y: 0, on: false }; private nSt = ''; private vig = h('.vig');
  /** 点火键上的炮仗数（触屏部件来接） */ onCharge?: (n: number, regen: number) => void; /** 别处还占着的地方（摇杆、点火键、左边的卡），箭头和年兽牌要躲开 */ readonly avoid: (() => Box[])[] = [];
  constructor(private env: Env) { this.build(); env.onLayout.push(() => (this.still = null)); env.onPress.push(() => this.relayout()); env.onArt.push(() => this.relayout()); }

  private build() {
    const E = this.env;
    // 左上：直径
    this.dia = h('.dia', { role: 'status', 'aria-label': '直径' }, h('.orb', null, this.ring, h('i.ball')), h('.val', null, this.zn, h('span.row', null, this.num, this.unit)));
    felt(this.dia, { felt: 'red', r: 30, back: ['cream', 3.5], st: { in: 7.5, len: 9, gap: 5.4 }, seed: 3 });
    this.shp = h('.shp', { role: 'status', 'aria-label': '数到第几只羊' }, pic('emb', EMB, 'head'), h('span', null, '数羊'), this.flock, this.knW); felt(this.shp, { felt: 'cream', r: 17, st: { in: 5, c: 'r', len: 6.4, gap: 4.6, w: 2.7 }, sh: [0, 3, 8, 0.45], th: 3.4, seed: 8 });
    // 右上：走到零点的钟
    const strip = h('.strip'); '00:00:00'.split('').forEach((c) => { const e = h(c === ':' ? 'span.c' : 'span', null, c); this.dg.push(e); strip.append(e); }); this.pStrip = felt(strip, { felt: 'night', r: 15, st: { in: 5.5, c: 'c', len: 7, gap: 5, w: 2.8 }, sh: [0, 3, 9, 0.5], seed: 5 });
    this.face.append(this.hh, this.mm, this.ss, h('i.pin')); this.pFace = felt(this.face, { felt: 'cream', r: 99, back: ['red', 4], th: 4, sh: [0, 4, 10, 0.5], seed: 12, over: (c, w) => this.dial(c, w) });
    const pz = h('button.rb.pz', { type: 'button', 'aria-label': '暂停', onclick: () => { pz.blur(); E.hooks.sound('click'); E.hooks.pause(true); } }, svg(PAUSE_SVG)); /* 左手还按着摇杆时，浏览器不给第二根手指发 click，得自己接 */ pz.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); const t = [...e.changedTouches].find((t) => pz.contains(t.target as Node)), b = pz.getBoundingClientRect(), m = 14; if (!t || t.clientX < b.left - m || t.clientX > b.right + m || t.clientY < b.top - m || t.clientY > b.bottom + m) return; /* 滑出去再松手，不算按 */ E.hooks.sound('click'); E.hooks.pause(true); }, { passive: false }); felt(pz, { felt: 'red', r: 99, st: { in: 5, len: 6, gap: 4.4, w: 2.6 }, sh: [0, 3, 8, 0.5], seed: 9 });
    this.clk = h('.clk', { role: 'timer', 'aria-label': '离零点还有多久' }, strip, this.face, pz);
    // 右侧：下一个大目标
    this.goal = h('.goal', { role: 'status' }, h('.well', null, this.gIco), h('.tx', null, this.gCap, this.gName, this.gBar)); this.pGoal = felt(this.goal, { felt: 'cream', r: 20, st: { in: 6, c: 'g', len: 8, gap: 5, w: 3 }, sh: [0, 4, 11, 0.48], seed: 14 }); felt(this.goal.querySelector('.well')!, { felt: 'tan', r: 15, sh: [0, 0, 1, 0], sink: [1, 3, 7, 0.55], wob: 1.4, th: 2, seed: 4 });
    this.say = h('.sayc', { role: 'status', 'aria-label': '正在凑的吉祥话' }, h('.hdl', null, this.sCap, this.sTx), this.sRow); this.pSay = felt(this.say, { felt: 'red', r: 17, back: ['cream', 3.5], st: { in: 5.5, len: 7.4, gap: 5, w: 2.7 }, sh: [0, 4, 10, 0.48], seed: 27 });
    // 左下：一兜炮仗
    this.pocket = h('.pocket', { role: 'status', 'aria-label': '炮仗' }); for (let i = 0; i < 3; i++) { const b = pic('art', ART, 'cracker'), e = h('.ck', { style: `left:${10 + i * 48}px;--a:${[-8, 1, 9][i]}deg` }, b, h('i.sp')); this.pocket.append(e); this.ck.push({ e, b, st: -1 }); }
    const front = h('.front', null, h('kbd', null, '空格'), h('span', null, '点一支')); felt(front, { felt: 'night', r: 16, th: 4, seed: 6, sh: [0, 4, 11, 0.5], over: (c, w, hh) => sew(c, [7, 9, 7, hh - 18, 9.5, hh - 11, 18, hh - 7, w - 18, hh - 7, w - 9.5, hh - 11, w - 7, hh - 18, w - 7, 9], { in: 0, c: 'c', len: 8, gap: 5, w: 3 }, false, 4) }); this.pocket.append(front);
    // 中右：连滚
    this.rope = h('.rope', null, (this.ropeIn = h('.in'))); this.spark = h('.spark', null, h('i'), h('i')); this.cmb = h('.cmb', { 'aria-hidden': 'true' }, h('.pn', null, this.cCv), h('.lb', null, '连滚'), h('.fuse', null, this.rope, this.spark)); felt(this.cmb.querySelector('.lb')!, { felt: 'cream', r: 11, st: { in: 4, c: 'r', len: 5.5, gap: 4, w: 2.4 }, sh: [0, 2, 6, 0.45], th: 3, seed: 21 });
    // 方向箭头、年兽
    const ar = h('.hd'); this.arr = h('.arr', { 'aria-hidden': 'true' }, ar); felt(ar, { felt: 'gold', path: arrowPath, back: ['red', 4.5], st: { in: 3.4, c: 'r', len: 5.6, gap: 4, w: 2.4 }, th: 4, sh: [0, 3, 8, 0.5], seed: 17 });
    this.nPtr = h('.ptr'); felt(this.nPtr, { felt: 'gold', path: (c, w, hh) => { c.lineJoin = 'round'; c.lineWidth = 6; c.beginPath(); c.moveTo(w / 2, 5); c.lineTo(w - 5, hh - 5); c.lineTo(5, hh - 5); c.closePath(); c.fill(); c.stroke(); }, back: ['wine', 4], th: 3.4, sh: [0, 3, 8, 0.55], seed: 22 }); const nf = h('.nf', null, pic('art', ART, 'nian')); felt(nf, { felt: 'cream', r: 99, back: ['wine', 4], st: { in: 4.5, c: 'r', len: 6, gap: 4.6, w: 2.6 }, sh: [0, 4, 10, 0.5], seed: 19 });
    const nl = (this.nLab = h('.nl', null, this.nTxt)); felt(nl, { felt: 'red', r: 12, st: { in: 4, len: 6, gap: 4.4, w: 2.4 }, sh: [0, 3, 7, 0.45], th: 3, seed: 23 }); this.nia = h('.nia', { role: 'status' }, h('.orb2', null, this.nPtr), nf, nl);
    this.el.append(this.vig, this.arr, this.nia, this.dia, this.shp, this.clk, this.goal, this.say, this.pocket, this.cmb); this.relayout();
  }
  /** 钟面：十二针红线刻度，最后七分钟缝成一段弧 */
  private dial(c: CanvasRenderingContext2D, w: number) {
    const r = w / 2; c.save(); c.translate(r, r); for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, q = r - 9, k = i % 3 ? 4 : 8, s = Math.sin(a), o = -Math.cos(a); sew(c, [s * q, o * q, s * (q - k), o * (q - k)], { in: 0, c: this.hot ? 'c' : i ? 'r' : 'g', len: k, gap: 0, w: i % 3 ? 2.4 : 3.4 }, false, i); }
    const p: number[] = []; for (let i = 0; i <= 24; i++) { const a = ((53 + (7 * i) / 24) / 60) * Math.PI * 2; p.push(Math.sin(a) * (r - 4.6), -Math.cos(a) * (r - 4.6)); } sew(c, p, { in: 0, c: this.hot ? 'g' : 'r', rope: true, len: 6, w: 3 }, false, 2); c.restore();
  }
  private relayout() { this.still = null;
    // 直径圈的底：夜蓝毡 + 一圈暗针脚
    const d = 92, px = dpr(), c0 = this.ring; c0.width = c0.height = Math.ceil(d * px); const c = c0.getContext('2d')!; const base = mk(d, d, px), b = base.getContext('2d')!; press.print(b, d, d, px, [{ shape: { k: 'box', x: 8, y: 8, w: d - 16, h: d - 16, r: 99 }, felt: 'ink', th: 4, fuzz: 1.8, wob: 1.2, sh: [0, 3, 6, 0.55], sh2: [2, 0.5], seed: 2 }]); b.scale(px, px); sew(b, boxPath(14, 14, d - 28, d - 28, 99), { in: 0, c: 'c', len: 6.8, gap: 3.2, w: 3.2, a: 0.24 }, true, 3); c.drawImage(base, 0, 0); toss((c0 as unknown as { base?: HTMLCanvasElement }).base); (c0 as unknown as { base: HTMLCanvasElement }).base = base; this.lit = -1;
    const W = 158, r = mk(W + 8, 26, px), rc = r.getContext('2d')!; rc.scale(px, px); const p: number[] = []; for (let i = 0; i <= 40; i++) p.push(3 + (i / 40) * W, 13 + Math.sin((i / 40) * 7) * 2.4); yarn(rc, p, 9.5); r.style.cssText = `width:${W + 8}px;height:26px;display:block`; toss(this.ropeIn.querySelector('canvas')); this.ropeIn.replaceChildren(r);
    this.gLit = -1; this.gT = -2; const n = this.cN; this.cN = 0; if (n) this.combo(n); this.sec = -1; this.lastL = NaN;
  }
  show(on: boolean) {
    if (on === this.on) return; this.on = on; this.el.classList.toggle('on', on); if (!on) { this.cShow = false; this.cN = 0; /* 不清掉的话，收场以后一转屏，relayout 又把连滚牌子挂出来 */ this.cmb.classList.remove('on'); this.vig.classList.remove('on', 'gold'); this.arr.classList.remove('on'); this.nia.classList.remove('on'); this.aOn = this.aP.on = this.nP.on = false; this.nSt = ''; return; }
    /* 上一局的牌子别带过来 */ this.sHold = 0; this.hid = 0; this.sI = -1; this.sHv = []; this.say.classList.remove('on', 'ok'); this.lastR = 0; this.cN = 0; this.nShp = -1; const A = this.env, m = [[this.dia, -30, -40], [this.shp, -40, -10], [this.clk, 30, -40], [this.goal, 50, 0], [this.say, 50, 10], [this.pocket, -20, 50]] as const; m.forEach(([e, x, y], i) => A.anim(e, [{ opacity: 0, transform: `translate(${x}px,${y}px) rotate(${x / 5}deg)` }, { opacity: 1, transform: 'none' }], 520, { delay: 60 + i * 70, fill: 'backwards', easing: SPRING }));
  }

  private lastL = NaN;
  frame(s: HudState, dt: number) {
    if (!this.on) return; const E = this.env;
    // 直径
    const [n, u] = sizeText(s.r); if (n !== this.nStr) { this.digits(n); text(this.unit, u); } text(this.zn, ZONE_NAMES[s.zone] + ' · 直径'); this.popT -= dt;
    if (!this.lastR) this.lastR = s.r; else if (s.r > this.lastR * 1.03 && this.popT <= 0) { const k = Math.min(0.24, 0.09 + (s.r / this.lastR - 1)); this.lastR = s.r; this.popT = 0.22; E.anim(this.num, [{ transform: 'scale(1)' }, { transform: `scale(${1 + k})`, offset: 0.3 }, { transform: 'scale(1)' }], 260); } else if (s.r < this.lastR * 0.985) { this.lastR = s.r; E.anim(this.dia, [{ transform: 'none' }, { transform: 'rotate(-2.4deg) translateX(-5px)' }, { transform: 'rotate(1.6deg) translateX(4px)' }, { transform: 'none' }], 300); }
    const g = s.next, lit = g ? Math.floor(sat(g.prog) * RING + 0.001) : RING; if (lit !== this.lit) { this.lit = lit; const c = this.ring.getContext('2d')!, px = dpr(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 999, 999); c.drawImage((this.ring as unknown as { base: HTMLCanvasElement }).base, 0, 0); c.scale(px, px); sew(c, boxPath(14, 14, 64, 64, 99), { in: 0, c: 'g', len: 6.8, gap: 3.2, w: 3.6 }, true, 3, 0, lit / RING); }
    if (s.sheep !== this.nShp) { const up = this.nShp >= 0 && s.sheep > this.nShp; this.nShp = s.sheep; text(this.flock, String(s.sheep)); /* 数到第一只才亮牌子 */ if (up) E.anim(this.shp, [{ transform: 'none' }, { transform: 'translateY(-9px) rotate(-5deg)', offset: 0.35 }, { transform: 'translateY(2px) rotate(2deg)', offset: 0.7 }, { transform: 'none' }], 420); }
    if (s.knots !== this.nKn) { const up = this.nKn >= 0 && s.knots > this.nKn; this.nKn = s.knots; text(this.kn, String(s.knots)); this.knW.classList.toggle('none', !s.knots); if (up) E.anim(this.knW, [{ transform: 'scale(1)' }, { transform: 'scale(1.7) rotate(-14deg)', offset: 0.35 }, { transform: 'scale(1)' }], 520, { easing: SPRING }); } this.shp.classList.toggle('none', !s.sheep && !s.knots);
    this.clock(s.left); this.target(g); this.saying(s.luck, dt); this.crackers(s.charges, s.regen, dt); this.combo(s.combo); if (this.cShow) this.fuse(s.comboLeft, dt); this.guide(s.guide, dt); this.nian(s.nian, dt); this.onCharge?.(s.charges, s.regen);
  }
  /** 每一位占一样宽，读数怎么跳牌子都不晃 */
  private digits(n: string) { const e = this.num, was = this.nStr; this.nStr = n; while (e.childElementCount > n.length) e.lastElementChild!.remove(); while (e.childElementCount < n.length) e.append(h('i')); if (n.length !== was.length) this.still = null; for (let i = 0; i < n.length; i++) { const c = e.children[i] as HTMLElement; put(c, n[i]); c.classList.toggle('dot', n[i] === '.'); } }
  private clock(left: number) {
    if (left === this.lastL) return; this.lastL = left; const t = Math.max(0, Math.ceil(left - 1e-4)); if (t === this.sec) return; this.sec = t; const v = (86400 - t) % 86400, a = [Math.floor(v / 3600), Math.floor(v / 60) % 60, v % 60], s = a.map((x) => String(x).padStart(2, '0')).join(':'); for (let i = 0; i < 8; i++) put(this.dg[i], s[i]);
    const m = a[1] + a[2] / 60; this.mm.style.transform = `rotate(${t === 0 ? 360 : m * 6}deg)`; this.hh.style.transform = `rotate(${t === 0 ? 360 : 330 + m * 0.5}deg)`; this.ss.style.transform = `rotate(${(7 * 60 - Math.min(420, t)) * 6}deg)`;
    const hot = t <= 60 && t > 0; if (hot !== this.hot) { this.hot = hot; this.clk.classList.toggle('hot', hot); this.pFace.set({ felt: hot ? 'red' : 'cream', back: [hot ? 'cream' : 'red', 4] }); this.pStrip.set({ felt: hot ? 'red' : 'night', st: { in: 5.5, c: hot ? 'g' : 'c', len: 7, gap: 5, w: 2.8 } }); } this.clk.classList.toggle('last', t <= 10 && t > 0); this.say.classList.toggle('late', t <= 10);
  }
  private target(g: HudState['next']) {
    if (!g) { if (this.gT !== -1) { this.gT = -1; this.still = null; this.goal.classList.remove('on'); } return; }
    const ok = g.prog >= 1; if (g.t !== this.gT) { if (this.gT < 0) this.still = null; this.gT = g.t; this.goal.classList.add('on'); setIcon(this.gIco, g.t); text(this.gName, CATALOG[g.t].name); this.gLit = -1; this.gOk = !ok; if (this.on) this.env.anim(this.goal, [{ opacity: 0, transform: 'translateX(60px) rotate(8deg)' }, { opacity: 1, transform: 'none' }], 420, { easing: SPRING }); }
    if (ok !== this.gOk) { this.gOk = ok; this.goal.classList.toggle('ok', ok); this.pGoal.set({ felt: ok ? 'gold' : 'cream', st: { in: 6, c: ok ? 'r' : 'g', len: 8, gap: 5, w: 3 } }); if (ok && this.on) this.env.anim(this.goal, [{ transform: 'scale(1)' }, { transform: 'scale(1.14) rotate(-3deg)', offset: 0.3 }, { transform: 'scale(1)' }], 460, { easing: SPRING }); }
    text(this.gCap, ok ? '现在可以滚走了！' : g.tie ? '绕它一圈能套走' : '下一个大目标');
    const N = 11, lit = Math.floor(sat(g.prog) * N + 0.001); if (lit !== this.gLit) { this.gLit = lit; const W = 132, px = dpr(), c = this.gBar; c.width = Math.ceil(W * px); c.height = Math.ceil(10 * px); const x = c.getContext('2d')!; x.scale(px, px); const p = [2, 5, W - 2, 5]; sew(x, p, { in: 0, c: 'r', len: 8, gap: 2.8, w: 3.6, a: 0.2 }, false, 5); sew(x, p, { in: 0, c: 'r', len: 8, gap: 2.8, w: 4 }, false, 5, 0, lit / N); }
  }
  /** 正凑哪一句、每样料到手几件。凑成的那句亮一会儿金牌，再换下一句 */
  private saying(l: HudState['luck'], dt: number) {
    if (this.hid > 0) this.hid -= dt; if (this.sHold > 0) { this.sHold -= dt; if (this.sHold > 0) return; this.sI = -2; } const i = l ? l.i : -1;
    if (i !== this.sI) {
      const was = this.sI, S = SAYS[was]; if (S && S.parts.every((p, j) => this.sHv[j] >= p.need)) { this.sHold = Math.max(1.9, this.hid + 1.2); /* 大字盖着的时候不算数，让人看得见金牌 */ this.pSay.set({ felt: 'gold', st: { in: 5.5, c: 'r', len: 7.4, gap: 5, w: 2.7 } }); this.say.classList.add('ok'); text(this.sCap, '凑成了'); this.chips(was, this.sHv); this.env.anim(this.say, [{ transform: 'scale(1)' }, { transform: 'scale(1.16) rotate(-3deg)', offset: 0.3 }, { transform: 'scale(1)' }], 480, { easing: SPRING }); return; }
      this.sI = i; this.still = null; this.say.classList.remove('ok'); this.say.classList.toggle('on', i >= 0); if (i < 0) return; this.pSay.set({ felt: 'red', st: { in: 5.5, c: 'g', len: 7.4, gap: 5, w: 2.7 } }); const P = SAYS[i].parts; text(this.sTx, SAYS[i].say); this.sWas = []; this.sLk = -1; this.sHv = l!.have; this.sRow.replaceChildren(...P.map((p) => h('span.pt', { title: p.name }, partIcon(p), h('i.q')))); this.sRow.classList.toggle('n3', P.length > 2); this.sRow.classList.toggle('n4', P.length > 3);
      if (this.on) this.env.anim(this.say, [{ opacity: 0, transform: 'translateX(60px) rotate(6deg)' }, { opacity: 1, transform: 'none' }], 420, { easing: SPRING });
    }
    if (i < 0) return; text(this.sCap, l!.tonight ? '今晚凑' : '正在凑'); this.sHv = l!.have; this.chips(i, l!.have);
    /* 凑几样的：画上还差的那一样 */ if (l!.lack !== this.sLk) { this.sLk = l!.lack; if (l!.lack >= 0) setIcon(this.sRow.firstElementChild!.firstElementChild as HTMLElement, l!.lack); }
  }
  private sLk = -1;
  /** 小布牌还要让多久（秒） */ private hid = 0;
  dodge(ms: number) { if ((this.env.mode === 'slim' || this.env.mode === 'mid') && this.say.classList.contains('on')) { this.hid = ms / 1000; if (this.sHold > 0) this.sHold = Math.max(this.sHold, this.hid + 1.2); const T = ms + 140; /* 匀速：缓动是套在整段上的，用了别的，大字还亮着布牌就冒回来了。也不走 env.anim，减弱动画时它只留一头一尾 */ this.say.animate([{ opacity: 1 }, { opacity: 0, offset: 90 / T }, { opacity: 0, offset: (ms - 20) / T }, { opacity: 1 }], { duration: T, easing: 'linear' }); } }
  private chips(i: number, have: number[]) {
    SAYS[i].parts.forEach((p, j) => { const n = Math.min(have[j], p.need); if (n === this.sWas[j]) return; const up = this.sWas[j] !== undefined && n > this.sWas[j]; this.sWas[j] = n; const e = this.sRow.children[j] as HTMLElement | undefined; if (!e) return; e.classList.toggle('ok', n >= p.need); e.classList.toggle('no', p.need === 1 && n < 1); text(e.lastElementChild as HTMLElement, p.need === 1 ? '' : n >= p.need ? '齐了' : `${n}/${p.need}`); if (up && this.on) this.env.anim(e.firstElementChild as HTMLElement, [{ transform: 'scale(1)' }, { transform: 'scale(1.34) rotate(-8deg)', offset: 0.35 }, { transform: 'scale(1)' }], 260); });
  }
  private crackers(n: number, regen: number, _dt: number) {
    for (let i = 0; i < 3; i++) { const c = this.ck[i], v = i < n ? 1 : i === n ? sat(regen) * 0.94 : 0, q = Math.round(v * 60) / 60; if (q === c.st) continue; const full = q >= 1, was = c.st; c.st = q; c.b.style.transform = `translateY(${((1 - q) * 50).toFixed(1)}px)`; c.e.classList.toggle('full', full); if (full && was >= 0 && this.on) this.env.anim(c.b, [{ transform: 'translateY(10px)' }, { transform: 'translateY(-12px)', offset: 0.45 }, { transform: 'none' }], 420, { easing: SPRING }); }
  }
  private combo(n: number) {
    const show = n >= 3; if (show !== this.cShow) { this.cShow = show; this.cmb.classList.toggle('on', show); if (!show) { this.cN = 0; this.env.anim(this.cmb, [{ opacity: 1 }, { opacity: 0 }], 180); } } if (!show || n === this.cN) return; const up = n > this.cN; this.cN = n;
    const st = n < 10 ? 'cream' : n < 25 ? 'gold' : n < 50 ? 'orange' : 'red', px = gpx(96), c = this.cCv, W = 260, H = 150; if (c.width !== Math.ceil(W * px)) { c.width = Math.ceil(W * px); c.height = Math.ceil(H * px); } const x = c.getContext('2d')!; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.scale(px, px); const t = String(n); word(x, t, W - 22 - lineW(t, 96, 3), 22, 96, st, 3);
    this.cSc = 0.6 + 0.4 * Math.min(1, Math.log2(n / 3 + 1) / 4.4); if (up) this.punch = Math.min(0.34, this.punch + 0.2); this.pose();
  }
  private pose() { const n = this.cN, hot = n >= 50 ? Math.sin(performance.now() * 0.045) * 1.6 : 0; (this.cCv.parentElement as HTMLElement).style.transform = `scale(${(this.cSc * (1 + this.punch)).toFixed(3)}) rotate(${(-4 + hot - this.punch * 9).toFixed(2)}deg)`; }
  private fuse(k: number, dt: number) {
    if (this.punch > 0.002 || this.cN >= 50) { this.punch = damp(this.punch, 0, 11, dt); this.pose(); }
    k = Math.round(sat(k) * 158); if (k === this.cK) return; this.cK = k; this.rope.style.transform = `translateX(${k - 162}px)`; this.ropeIn.style.transform = `translateX(${162 - k}px)`; this.spark.style.transform = `translate(${k}px,${(Math.sin((k / 158) * 7) * 2.4).toFixed(1)}px)`;
  }
  /** 不会动的那几块占着哪儿，版式变了才重量 */ private still: Box[] | null = null;
  /** 绕圈的牌子要躲开的地方：头一个是正中的球，接着是四角的牌子、连滚数字、手指底下的摇杆和点火键；箭头再让着年兽牌 */
  private taken(arrow: boolean): Box[] {
    const { W, H, mode: m } = this.env, B = (this.still ??= [this.dia, this.shp, this.clk, this.goal, this.say, this.pocket].filter((e) => e.offsetWidth && !e.classList.contains('none')).map((e): Box => [e.offsetLeft - 4, e.offsetTop - 4, e.offsetLeft + e.offsetWidth + 4, e.offsetTop + e.offsetHeight + 4])).slice(); for (const f of this.avoid) B.push(...f());
    const cw = m === 'wide' ? 116 : m === 'mid' ? 96 : m === 'slim' ? 64 : 78; B.unshift([W / 2 - cw, H * 0.34, W / 2 + cw, H * 0.72]);
    if (this.cShow) { const e = this.cmb, k = m === 'wide' ? 1 : m === 'mid' ? 0.88 : m === 'slim' ? 0.56 : 0.6, r = e.offsetLeft + e.offsetWidth, o = e.offsetTop + 206 * (m === 'mid' ? 0.5 : m === 'slim' ? 0.4 : 0.3), t = (y: number) => o + (e.offsetTop + y - o) * k; B.push([r - 186 * k, t(26), r - 6 * k, t(196)]); }
    if (arrow && this.nP.on) { const { x, y } = this.nP; B.push([x - 66, y - 66, x + 66, y + 66]); } return B;
  }
  /** 绕着球走的椭圆。先按正方向摆，压到东西就往两边、往里外挪到最近的空位。返回 [压住别的牌子多少, x, y] */
  private spot(p: Spot, a: number, k: number, [hw, top, bot]: Foot, B: Box[]): [number, number, number] {
    const { W, H, mode: m } = this.env, cx = W / 2, cy = H * (m === 'short' ? 0.56 : 0.54), rx = (m === 'slim' ? 0.37 : m === 'short' ? 0.25 : m === 'mid' ? 0.36 : 0.27) * W * k, ry = (m === 'slim' ? 0.215 : m === 'short' ? 0.33 : m === 'mid' ? 0.27 : 0.31) * H * k, R: [number, number, number] = [0, p.x, p.y]; let best = 1e9;
    for (const d of TURN) for (const q of REACH) {
      const x = clamp(cx + Math.sin(a + d) * rx * q, hw + 4, W - hw - 4), y = clamp(cy - Math.cos(a + d) * ry * q, top + 4, H - bot - 4); let c = Math.abs(d) + Math.abs(q - 1) * 1.2 + (p.on ? Math.hypot(x - p.x, y - p.y) / 700 : 0), o = 0;
      for (const b of B) { const w = Math.min(x + hw, b[2]) - Math.max(x - hw, b[0]), v = Math.min(y + bot, b[3]) - Math.max(y - top, b[1]); if (w > 0 && v > 0) { const z = (w * v) / (hw * (top + bot)); c += 0.5 + z * 4; if (b !== B[0]) o += z; } if (c >= best) break; } if (c < best) { best = c; R[0] = o; R[1] = x; R[2] = y; }
    }
    return R;
  }
  /** 慢慢滑过去 */
  private glide(e: HTMLElement, p: Spot, X: number, Y: number, dt: number) {
    if (p.on) { p.x = damp(p.x, X, 10, dt); p.y = damp(p.y, Y, 10, dt); } else { p.x = X; p.y = Y; p.on = true; } e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
  }
  private guide(a: number | null, dt: number) {
    const on = a !== null; if (on !== this.aOn) { this.aOn = on; this.aP.on = false; this.arr.classList.toggle('on', on); if (on) this.aA = a!; } if (a === null) return; this.aA = dampAng(this.aA, a, 10, dt); const [, x, y] = this.spot(this.aP, this.aA, 1, [27, 32, 32], this.taken(true)); this.glide(this.arr, this.aP, x, y, dt); (this.arr.firstElementChild as HTMLElement).style.setProperty('rotate', this.aA.toFixed(3) + 'rad');
  }
  private nian(n: HudState['nian'], dt: number) {
    const st = n && n.st !== 'gone' && NIAN[n.st] ? n.st : ''; if (st !== this.nSt) { const was = this.nSt; this.nSt = st; this.nia.classList.toggle('on', !!st); this.nia.className = 'nia ' + (st ? 'on ' + st : ''); this.vig.classList.toggle('on', st === 'chase' || st === 'bite'); this.vig.classList.toggle('gold', st === 'fear'); this.nia.classList.toggle('up', this.nUp); this.nia.classList.toggle('bare', this.nBare); if (st) { text(this.nTxt, NIAN[st][0]); if (!was) { this.nA = n!.ang; this.nP.on = false; } if (st !== 'roam') this.env.anim(this.nLab, [{ transform: 'scale(.4)' }, { transform: 'scale(1)' }], 340, { easing: SPRING }); } }
    if (!st) return; this.nA = dampAng(this.nA, n!.ang, 9, dt);
    // 年兽在身后时，字牌翻到圆牌上头，把底下指方向的尖让出来
    const c = Math.cos(this.nA), up = c < (this.nUp ? -0.05 : -0.24); if (up !== this.nUp) { this.nUp = up; this.nia.classList.toggle('up', up); this.env.anim(this.nLab, [{ transform: `translateY(${up ? 26 : -26}px) scale(.8)` }, { transform: 'none' }], 240, { easing: SPRING }); }
    // 四面都挤的小屏上，字牌先收起来，只留圆牌和箭头
    const B = this.taken(false), k = this.env.mode === 'short' ? 1.2 : 1.3; let s = this.spot(this.nP, this.nA, k, up ? [66, 66, 62] : [66, 62, 66], B); const bare = st === 'roam' || s[0] > (this.nBare ? 0.18 : 0.25); this.nT -= dt; if (bare !== this.nBare && this.nT <= 0) { this.nBare = bare; this.nT = 0.7; this.nia.classList.toggle('bare', bare); } if (this.nBare) s = this.spot(this.nP, this.nA, k, [40, 44, 44], B); this.glide(this.nia, this.nP, s[1], s[2], dt); this.nPtr.parentElement!.style.transform = `rotate(${this.nA.toFixed(3)}rad)`;
  }
}
