/** 会自己来自己走的东西：第一次卡片、大字、换区横幅、数羊、倒计时、飘字、字幕、提示、跳过、闪光 */
import type { Tone } from '../contracts';
import { widthOf } from '../core/turn';
import { CATALOG, ZONE_NAMES } from '../level/catalog';
import { CALLS, HINTS, SHEEP_SAY } from './copy';
import { h, icon, setIcon, svg, text } from './dom';
import { IN, OUT, SPRING, type Env } from './env';
import { dpr, felt, flat, glyph, gpx, has, lineW, mk, toss, trim, word, type Lay } from './felt';
import type { Box } from './hud';
import type { Job } from './stock';

const TONE: Record<Tone, string> = { gold: 'gold', red: 'red', cream: 'cream', blue: 'blue' };
export class Toasts {
  el = h('.toasts'); caps = h('.caps'); flashEl = h('.flash'); top = h('.toasts.top');
  constructor(private env: Env) { this.initFirst(); this.initCall(); this.initZone(); this.initSheep(); this.initTick(); this.initPop(); this.initCap(); this.el.append(this.fBox, this.zEl, this.cEl, this.tEl, this.sEl, this.pBox); this.caps.append(this.capEl, this.hEl, this.skipEl); env.onLayout.push(() => this.hCur !== null && this.hint(this.hCur)); }
  /** 离开对局：还在台上的全部收走，排着队的不再出 */
  clear() {
    this.fQ.length = 0; clearTimeout(this.fTick); this.fTick = 0; for (const c of this.fC) { c.e.getAnimations().forEach((a) => a.cancel()); c.e.classList.remove('on'); c.t = 0; c.k = ++this.kSeq; }
    this.cId++; this.zId++; this.sId++; for (const e of [this.cEl, this.zEl, this.sEl]) { e.getAnimations().forEach((a) => a.cancel()); e.classList.remove('on'); } this.swap(this.cEl); this.swap(this.tEl); this.count(false); for (const p of this.pool) p.style.opacity = '0';
  }
  /** 到了第 z 区，接下来会喊哪些大字：按出场先后排好，返回 [货单, 前几件是急件]。单子以外的字模顺手扔掉 */
  plan(z: number, late: boolean, say = ''): [Job[], number] {
    const L: [string, number, string][] = [], put = (t: string, size: number, s: string) => { for (const c of t) if (!L.some((x) => x[0] === c && x[1] === size && x[2] === s)) L.push([c, size, s]); }, tick = this.tickSize, call = (ok: (from: number, to: number) => boolean) => { for (const [t, s, a, b] of CALLS) if (ok(a, b)) put(t, this.callSize([...t].length), s); };
    if (say) put(say, this.callSize([...say].length), 'gold'); /* 正凑着的那句，说喊就喊 */ if (late) { call((a) => a === 9); put('0987654', tick, 'red'); put('321', tick, 'gold'); } put('3456789', 96, 'cream'); call((a, b) => a <= z && z <= b); put('0123456789', 96, 'gold'); put(ZONE_NAMES[z + 1] ?? '', this.banSize, 'goldOn'); const hot = z ? 0 : L.length; put('0123456789', 96, 'orange'); call((a) => a === z + 1); put('0123456789', 96, 'red'); /* 开玩前时间宽裕，多备一区 */ if (!z) call((a) => a === 2); trim(L);
    // 横幅和卡片一亮相就是整张大布，也先摊开压一遍
    return [[...L.map(([t, size, s]) => ({ done: () => has(t, size, s), run: () => void glyph(t, size, s) })), ...(z ? [] : [this.zEl, ...this.fC.map((c) => c.e)].map(flat))], hot];
  }

  /* ---- 第一次滚到的东西 ---- */
  private fBox = h('.firsts'); private fQ: number[] = []; private fC: { e: HTMLElement; i: HTMLElement; n: HTMLElement; l: HTMLElement; s: boolean; t: number; k: number }[] = []; private fTick = 0; private kSeq = 0; private fR: Box = [0, 0, 0, 0];
  /** 正亮着的卡和提示条占着哪儿：箭头和年兽牌要躲开 */ private hR: Box = [0, 0, 0, 0];
  taken(): Box[] { const now = performance.now(), l: Box[] = this.fC.some((c) => c.t > now) ? [this.fR] : []; if (this.hCur !== null) l.push(this.hR); return l; }
  private initFirst() {
    for (const s of [false, false, true, true]) { const i = icon(0), n = h('b'), l = h('p'), w = h('.well', null, i), e = h(s ? '.fc.sheep' : '.fc', null, w, h('.tx', null, h('.nm', null, n, h('small', null, s ? '新来的羊' : '头一回')), l), s && h('.plus', null, '羊册 +1')); felt(e, s ? { felt: 'red', r: 22, back: ['cream', 4], st: { in: 7 }, orn: (w) => (w > 240 ? [{ n: 'curl2', x: 1, y: 0, w: 58, dx: -9, dy: 8, flip: true, a: 0.9 }] : []), seed: 41, keep: true } : { felt: 'cream', r: 20, st: { in: 6.5, c: 'g', len: 8.5, gap: 5, w: 3.2 }, seed: 43, keep: true }); felt(w, { felt: s ? 'cream' : 'tan', r: 16, sh: [0, 0, 1, 0], sink: [1, 3, 8, s ? 0.35 : 0.5], wob: 1.4, th: 2, keep: true }); if (s) felt(e.querySelector('.plus')!, { felt: 'gold', r: 12, st: { in: 4, c: 'r', len: 6, gap: 4, w: 2.4 }, sh: [0, 2, 6, 0.45], th: 3, keep: true }); this.fBox.append(e); this.fC.push({ e, i, n, l, s, t: 0, k: 0 }); }
  }
  first(t: number) { const s = !!CATALOG[t].sheep; if (s) { const k = this.fQ.findIndex((x) => !CATALOG[x].sheep); this.fQ.splice(k < 0 ? this.fQ.length : k, 0, t); } else this.fQ.push(t); if (this.fQ.length > 7) { const k = this.fQ.findIndex((x) => !CATALOG[x].sheep); this.fQ.splice(k < 0 ? 0 : k, 1); } this.next(); }
  private next() {
    if (this.fTick) return; const t = this.fQ.shift(); if (t === undefined) return; const d = CATALOG[t], s = !!d.sheep, E = this.env, c = this.fC.filter((x) => x.s === s).sort((a, b) => a.t - b.t)[0], now = performance.now(), many = this.fQ.length;
    setIcon(c.i, t); text(c.n, d.name); text(c.l, d.line); /* 每个小句一行放得下，就只在标点后面折 */ c.l.classList.toggle('kp', (d.line.match(/[^，。！？、：]*[，。！？、：]|[^，。！？、：]+$/g) ?? [d.line]).every((x) => [...x].length <= (E.mode === 'slim' ? 9 : E.mode === 'mid' ? 10 : E.mode === 'short' ? 13 : 15))); const life = (s ? 2600 : 2100) * (many > 4 ? 0.36 : many > 2 ? 0.5 : many > 0 ? 0.72 : 1), id = ++this.kSeq; c.t = now + life; c.k = id;
    c.e.getAnimations().forEach((a) => a.cancel()); c.e.classList.add('on');
    // 前一张往上让一格，再前一张直接收走
    const old = this.fC.filter((x) => x !== c && x.t > now).sort((a, b) => b.k - a.k), B = this.fBox, hh = c.e.offsetHeight; this.fR = [B.offsetLeft - 4, B.offsetTop + Math.min(0, B.offsetHeight - hh) - (old.length && E.mode === 'wide' ? hh + 9 : 0) - 4, B.offsetLeft + c.e.offsetWidth + 4, B.offsetTop + Math.max(hh, B.offsetHeight) + 4]; old.forEach((x, i) => { if (i === 0 && E.mode === 'wide') x.e.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-hh - 9}px) scale(.94)` }], { duration: 260, easing: OUT, fill: 'forwards' }); else { x.t = 0; this.leave(x, 140); } });
    E.hooks.sound('card'); E.anim(c.e, [{ opacity: 0, transform: 'translateX(-130px) rotate(-11deg)' }, { opacity: 1, transform: 'translateX(8px) rotate(1.5deg)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 430, { easing: OUT }); E.anim(c.i, [{ transform: 'scale(.2) rotate(-40deg)' }, { transform: 'scale(1.18) rotate(8deg)', offset: 0.6 }, { transform: 'none' }], 520, { easing: OUT, delay: 70, fill: 'backwards' }); if (s) E.anim(c.e.querySelector('.plus')!, [{ opacity: 0, transform: 'scale(2.4) rotate(20deg)' }, { opacity: 1, transform: 'scale(1)' }], 300, { delay: 420, fill: 'backwards', easing: OUT });
    setTimeout(() => { if (c.k === id && c.t) { c.t = 0; this.leave(c, 260); } }, life); this.fTick = window.setTimeout(() => { this.fTick = 0; this.next(); }, many > 2 ? 420 : many ? 620 : 760);
  }
  private leave(c: { e: HTMLElement; k: number }, ms: number) { const k = c.k, a = c.e.animate([{ opacity: 1 }, { opacity: 0, transform: this.env.reduce ? 'none' : 'translateX(-90px) rotate(-7deg)' }], { duration: ms, easing: IN }); a.onfinish = () => { if (c.k === k) c.e.classList.remove('on'); }; }

  /* ---- 大字：毛毡剪字，一个个蹦出来 ---- */
  private cEl = h('.call', { role: 'status' }); private cTxt = h('span'); private cSub = h('.sub', null, this.cTxt); private cId = 0;
  private initCall() { felt(this.cSub, { felt: 'night', r: 13, st: { in: 4.5, c: 'c', len: 7, gap: 5, w: 2.7 }, sh: [0, 3, 9, 0.5], th: 3.4, seed: 51 }); }
  private callSize(n: number) { const { W, mode, mid } = this.env, m = mode === 'wide' ? 112 : mode === 'mid' ? 100 : mode === 'short' ? 64 : 84; return Math.round(Math.min(m, (mode === 'short' ? Math.max(170, mid) * 1.1 : W * 0.86) / Math.max(n, 1) / 1.1)); }
  /** 换上新的一排字，旧的那排当场清掉 */
  private swap(box: HTMLElement, ...l: HTMLElement[]) { toss(...box.querySelectorAll<HTMLCanvasElement>('.lay canvas')); box.replaceChildren(...l); }
  /** 把一串字排成两层（底布在下、字在上），每个字一只小托盘，能逐字动画。压过的字当场放好；没压过的一帧压一个，字本来就是一个个蹦出来的，赶得上 */
  private letters(t: string, size: number, style: string, gap = 4) {
    const cs = [...t], row = h('.row'), els: HTMLElement[][] = [[], []], cold: number[] = [], lay = [h('.lay'), h('.lay')]; let x = 0; cs.forEach((c, i) => { const w = lineW(c, size); for (const k of [0, 1]) { const e = h('i', { style: `left:${x}px;width:${w}px;height:${size * 1.12}px` }); lay[k].append(e); els[k].push(e); } x += w + gap; if (!has(c, size, style)) cold.push(i); });
    const one = (e: HTMLElement, l: Lay | null) => { if (!l) return; const cv = mk(1, 1, 1); cv.width = l.cv.width; cv.height = l.cv.height; cv.getContext('2d')!.drawImage(l.cv, 0, 0); cv.style.cssText = `left:${l.x}px;top:${l.y}px;width:${l.w}px;height:${l.h}px`; e.append(cv); }, fill = (i: number) => { const g = glyph(cs[i], size, style); one(els[0][i], g.back); one(els[1][i], g.front); };
    cs.forEach((_, i) => { if (!cold.includes(i)) fill(i); }); row.append(...lay); row.style.width = x - gap + 'px'; row.style.height = size * 1.1 + 'px'; const step = () => { const i = cold.shift(); if (i === undefined || !row.isConnected) return; fill(i); requestAnimationFrame(step); }; if (cold.length > 1) requestAnimationFrame(step); else if (cold.length) fill(cold[0]); return { row, els };
  }
  /** 竖屏上大字正好落在右边小布牌底下：喊的时候让小布牌先隐一下 */ onLoud?: (ms: number) => void;
  callout(t: string, sub: string, tone: Tone, hold = 990) {
    this.onLoud?.(hold + 190); const E = this.env, id = ++this.cId, { row, els } = this.letters(t, this.callSize([...t].length), TONE[tone] ?? 'gold'), n = els[0].length; this.swap(this.cEl, row); this.cEl.setAttribute('aria-label', t + (sub ? '，' + sub : '')); if (sub) { text(this.cTxt, sub); this.cEl.append(this.cSub); }
    this.cEl.getAnimations().forEach((a) => a.cancel()); this.cEl.classList.add('on'); els.forEach((l) => l.forEach((e, i) => { const r = ((i * 37) % 7) - 3, d = i * 42; E.anim(e, [{ transform: `translateY(30px) scale(.1) rotate(${-24 + r * 4}deg)`, opacity: 0 }, { transform: `translateY(-10px) scale(1.2) rotate(${r}deg)`, opacity: 1, offset: 0.5 }, { transform: `translateY(2px) scale(.96) rotate(${r * 0.8}deg)`, opacity: 1, offset: 0.76 }, { transform: `rotate(${r * 0.7}deg)`, opacity: 1 }], 400, { delay: d, fill: 'both', easing: 'ease-out' }); })); if (sub) E.anim(this.cSub, [{ opacity: 0, transform: 'translateY(-14px) scale(.8)' }, { opacity: 1, transform: 'none' }], 260, { delay: 180 + n * 30, fill: 'backwards', easing: SPRING });
    // 平常从出现到收走不超过 1.2 秒；凑成吉祥话的停两秒多，底下那行字得念得完。一直待在画面上部，不碰球
    setTimeout(() => { if (id !== this.cId) return; const a = E.anim(this.cEl, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-46px) scale(.9)' }], 200, { easing: IN, fill: 'forwards' }); a.onfinish = () => { if (id === this.cId) { this.cEl.classList.remove('on'); this.swap(this.cEl); a.cancel(); } }; }, hold);
  }

  /** 大字提前退场，给横幅让地方 */
  private hush() { if (!this.cEl.firstChild) return; const id = ++this.cId, a = this.env.anim(this.cEl, [{ opacity: 1 }, { opacity: 0 }], 120, { fill: 'forwards' }); a.onfinish = () => { if (id === this.cId) { this.cEl.classList.remove('on'); this.swap(this.cEl); } a.cancel(); }; }

  /* ---- 换区：一条红布横幅抖开 ---- */
  private zEl = h('.zone', { role: 'status' }); private zW = h('canvas'); private zS = h('span'); private zN = h('small'); private zId = 0;
  private initZone() { const b = h('.ban', null, h('.in', null, this.zN, this.zW, this.zS)); felt(b, { felt: 'red', back: ['cream', 4], st: { in: 9, len: 10, gap: 6, w: 3.8 }, path: (c, w, hh) => { c.lineJoin = 'round'; c.lineWidth = 8; const m = 5, t = 26; c.beginPath(); c.moveTo(m, m); c.lineTo(w - m, m); c.lineTo(w - m - t, hh / 2); c.lineTo(w - m, hh - m); c.lineTo(m, hh - m); c.lineTo(m + t, hh / 2); c.closePath(); c.fill(); c.stroke(); }, orn: (w) => { const s = w > 500 ? 118 : 0; return s ? [{ n: 'cloud', x: 0, y: 0.5, w: s, dx: 44 }, { n: 'cloud', x: 1, y: 0.5, w: s, dx: -44, flip: true }] : [{ n: 'knot', x: 0, y: 0.5, w: 22, dx: 34 }, { n: 'knot', x: 1, y: 0.5, w: 22, dx: -34 }]; }, seed: 61, keep: true }); this.zEl.append(b); }
  private get banSize() { const m = this.env.mode; return m === 'short' ? 44 : m === 'slim' ? 50 : m === 'mid' ? 60 : 76; }
  zone(z: number, name: string, sub: string) {
    this.onLoud?.(2700);
    this.hush();
    const E = this.env, id = ++this.zId, size = this.banSize, px = gpx(size), n = [...name].length, W = n * size * 1.06 + 40, H = size * 1.16 + 26, c = this.zW; c.width = Math.ceil(W * px); c.height = Math.ceil(H * px); c.style.cssText = `width:${W}px;height:${H}px`; c.setAttribute('aria-label', name); const x = c.getContext('2d')!; x.scale(px, px); word(x, name, (W - lineW(name, size, 3)) / 2, 12, size, 'goldOn', 3);
    text(this.zN, '第' + '一二三四'[z] + '站'); text(this.zS, sub); this.zEl.classList.add('on'); this.zEl.getAnimations({ subtree: true }).forEach((a) => a.cancel()); const b = this.zEl.firstElementChild!; E.anim(b, [{ transform: 'scaleX(.06) scaleY(.7)', opacity: 0 }, { transform: 'scaleX(1.06) scaleY(1)', opacity: 1, offset: 0.55 }, { transform: 'scaleX(.985)', offset: 0.78 }, { transform: 'none' }], 560, { easing: 'ease-out' }); E.anim(b.querySelector('.in')!, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], 320, { delay: 240, fill: 'backwards', easing: SPRING });
    setTimeout(() => { if (id !== this.zId) return; const a = E.anim(this.zEl, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-60px)' }], 300, { easing: IN, fill: 'forwards' }); a.onfinish = () => { if (id === this.zId) this.zEl.classList.remove('on'); a.cancel(); }; }, 2300);
  }

  /* ---- 第 n 只羊 ---- */
  private sEl = h('.sht', { role: 'status' }); private sIco = icon(0); private sN = h('b'); private sSay = h('p'); private sId = 0;
  private initSheep() { this.sEl.append(this.sIco, h('.tx', null, h('span.l', null, '第', this.sN, '只羊'), this.sSay)); felt(this.sEl, { felt: 'night', r: 18, st: { in: 5.5, c: 'c', len: 7.5, gap: 5, w: 2.9 }, sh: [0, 3, 10, 0.5], th: 3.6, seed: 71 }); }
  sheep(n: number, t: number, isNew: boolean) {
    const E = this.env, id = ++this.sId, say = SHEEP_SAY[n] ?? (isNew ? `新面孔，是只${CATALOG[t].name}。` : ''); setIcon(this.sIco, t); text(this.sN, String(n)); text(this.sSay, say); this.sEl.classList.toggle('say', !!say); this.sEl.classList.add('on'); this.sEl.getAnimations().forEach((a) => a.cancel()); E.anim(this.sEl, [{ opacity: 0, transform: 'translate(-50px,-16px) rotate(-7deg)' }, { opacity: 1, transform: 'translate(5px,0) rotate(1.4deg)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 360, { easing: OUT }); E.anim(this.sIco, [{ transform: 'translateY(0)' }, { transform: 'translateY(-17px) rotate(-10deg)', offset: 0.4 }, { transform: 'translateY(0)' }], 420, { delay: 160 });
    setTimeout(() => { if (id !== this.sId) return; const a = E.anim(this.sEl, [{ opacity: 1 }, { opacity: 0, transform: 'translateX(-40px)' }], 220, { easing: IN, fill: 'forwards' }); a.onfinish = () => { if (id === this.sId) this.sEl.classList.remove('on'); a.cancel(); }; }, say ? 2100 : 1100);
  }

  /* ---- 最后十秒 ---- */
  private tEl = h('.tick', { role: 'status' }); private tT = 0; private get tickSize() { const m = this.env.mode; return m === 'short' ? 92 : m === 'slim' ? 122 : 150; }
  private initTick() { /* 全靠毛毡字 */ }
  tick(n: number) {
    if (n > 10) { this.callout(n === 60 ? '最后一分钟' : `还剩${n}秒`, n === 60 ? '该收线了' : '点着它', 'red'); return; } if (n < 1) { this.swap(this.tEl); this.count(false); return; }
    this.count(true);
    const E = this.env, { row } = this.letters(String(n), this.tickSize, n <= 3 ? 'gold' : 'red'); this.swap(this.tEl, row); this.tEl.setAttribute('aria-label', String(n)); E.anim(row, [{ opacity: 0, transform: 'scale(2.3) rotate(9deg)' }, { opacity: 1, transform: 'scale(.93) rotate(-4deg)', offset: 0.2 }, { opacity: 1, transform: 'scale(1.03) rotate(-3deg)', offset: 0.32 }, { opacity: 1, transform: 'scale(1) rotate(-3deg)', offset: 0.7 }, { opacity: 0, transform: 'scale(.55) rotate(-8deg)' }], 960, { fill: 'forwards', easing: 'linear' });
  }

  /** 数最后十秒时，上头归大数字，称号缩到它底下 */
  private count(on: boolean) { clearTimeout(this.tT); this.el.classList.toggle('count', on); if (on) this.tT = window.setTimeout(() => this.count(false), 1500); }

  /* ---- 飘字 ---- */
  private pBox = h('.pops', { 'aria-hidden': 'true' }); private pool: HTMLElement[] = []; private pi = 0;
  private initPop() { for (let i = 0; i < 14; i++) { const e = h('span'); this.pool.push(e); this.pBox.append(e); } }
  pop(x: number, y: number, t: string, tone: Tone) { const e = this.pool[this.pi++ % this.pool.length], s = this.env.s, X = Math.min(this.env.W - 40, Math.max(40, x / s)), Y = Math.min(this.env.H - 40, Math.max(60, y / s)), k = (this.pi % 5) - 2; e.className = tone; text(e, t); e.getAnimations().forEach((a) => a.cancel()); e.animate(this.env.reduce ? [{ opacity: 1, transform: `translate(${X}px,${Y - 20}px)` }, { opacity: 0, transform: `translate(${X}px,${Y - 20}px)` }] : [{ opacity: 0, transform: `translate(${X}px,${Y}px) scale(.3) rotate(${k * 5}deg)` }, { opacity: 1, transform: `translate(${X + k * 3}px,${Y - 26}px) scale(1.2) rotate(${k * 2.4}deg)`, offset: 0.16 }, { opacity: 1, transform: `translate(${X + k * 5}px,${Y - 40}px) scale(1) rotate(${k * 1.4}deg)`, offset: 0.6 }, { opacity: 0, transform: `translate(${X + k * 8}px,${Y - 72}px) scale(.9)` }], { duration: 1000, easing: 'ease-out', fill: 'forwards' }); }

  /* ---- 字幕、提示、跳过 ---- */
  private capEl = h('.cap', { role: 'status', 'aria-live': 'polite' }); private capId = 0; private hEl = h('.hint', { role: 'status' }); private hIn = h('span'); hCur: string | null = null; private skipEl = h('button.skip', { type: 'button' }); private skT = h('span');
  private initCap() { this.hEl.append(this.hIn); felt(this.hEl, { felt: 'cream', r: 17, st: { in: 5.5, c: 'r', len: 7.5, gap: 5, w: 2.8 }, sh: [0, 4, 11, 0.5], th: 3.6, seed: 81 }); this.skipEl.append(this.skT, svg('<svg viewBox="0 0 24 24" fill="none" stroke="#FFD27A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l6 6-6 6M13 6l6 6-6 6"/></svg>')); felt(this.skipEl, { felt: 'night', r: 15, st: { in: 5, c: 'c', len: 7, gap: 5, w: 2.7 }, sh: [0, 3, 9, 0.5], th: 3.4, seed: 83 }); this.skipEl.addEventListener('click', () => { this.env.hooks.sound('click'); this.env.hooks.skip(); }); }
  caption(t: string | null, dur = 0) {
    const id = ++this.capId, e = this.capEl, out = () => { const ls = [...e.children]; for (const l of ls) { const a = l.animate([{ opacity: getComputedStyle(l).opacity }, { opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' }); a.onfinish = () => l.remove(); } }; out(); if (!t) return; const l = h('p', null, t); e.append(l); this.env.anim(l, [{ opacity: 0, transform: 'translate(-50%,9px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], 900, { easing: OUT }); if (dur > 0) setTimeout(() => { if (id === this.capId) { this.capId++; out(); } }, dur * 1000);
  }
  hint(t: string | null) {
    const was = this.hCur; this.hCur = t; if (t === null) { if (was !== null) { const a = this.env.anim(this.hEl, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%,16px)' }], 220, { easing: IN }); a.onfinish = () => { if (this.hCur === null) this.hEl.classList.remove('on'); }; } return; }
    const k = this.env.touch ? 1 : 0; let s = HINTS[t]?.[k] ?? (t.includes('|') ? t.split('|')[k] : t); if (k) s = s.replace(/W ?A ?S ?D ?(或按住鼠标)?/i, '推着左下角的毛线球').replace('空格', '右下角'); this.hIn.replaceChildren(...(s.includes('[') ? s : s.replace(/W ?A ?S ?D/i, '[W][A][S][D]').replace(/空格|Esc|Shift/g, '[$&]')).split(/(\[[^\]]+\])/).filter(Boolean).map((x) => (x[0] === '[' ? h('kbd', null, x.slice(1, -1)) : document.createTextNode(x)))); this.hEl.classList.add('on'); this.shrink(this.hEl, this.hIn); { const e = this.hEl, w = e.offsetWidth / 2; this.hR = [e.offsetLeft - w - 4, e.offsetTop - 4, e.offsetLeft + w + 4, e.offsetTop + e.offsetHeight + 4]; } if (was !== t) this.env.anim(this.hEl, [{ opacity: 0, transform: 'translate(-50%,24px) rotate(2deg)' }, { opacity: 1, transform: 'translate(-50%,0)' }], 380, { easing: SPRING });
  }
  /** 折行以后布片跟着收窄，不留两边的空 */
  private shrink(e: HTMLElement, t: HTMLElement) { e.style.width = ''; e.getAnimations().forEach((a) => a.cancel()); const k = e.offsetWidth / (widthOf(e.getBoundingClientRect()) || 1), r = document.createRange(); r.selectNodeContents(t); const w = widthOf(r.getBoundingClientRect()) * k + parseFloat(getComputedStyle(e).paddingLeft) * 2 + 2; if (w < e.offsetWidth - 6) e.style.width = Math.ceil(w) + 'px'; }
  skippable(on: boolean, t = '跳过') { text(this.skT, t); const e = this.skipEl, was = e.classList.contains('on'); e.classList.toggle('on', on); if (on && !was) { /* 还看不见的时候不许点中 */ e.style.pointerEvents = 'none'; clearTimeout(this.skT0); this.skT0 = window.setTimeout(() => { e.style.pointerEvents = ''; }, 640); this.env.anim(e, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], 420, { delay: 500, fill: 'backwards' }); } } private skT0 = 0;

  /* ---- 闪光：给一个亮度，自己落下去 ---- */
  private fa = 0; private fr = 0; private ft = 0;
  flash(a: number) { const k = this.env.reduce ? 0.35 : 1; this.fa = a <= 0 ? 0 : Math.max(this.fa, Math.min(1, a) * k); if (!this.fr) { this.ft = performance.now(); const f = (t: number) => { const dt = Math.min(0.05, (t - this.ft) / 1000); this.ft = t; this.fa *= Math.exp(-5.2 * dt); if (this.fa < 0.006) this.fa = 0; this.flashEl.style.opacity = this.fa.toFixed(3); this.fr = this.fa ? requestAnimationFrame(f) : 0; }; this.flashEl.style.opacity = this.fa.toFixed(3); this.fr = requestAnimationFrame(f); } }
}
