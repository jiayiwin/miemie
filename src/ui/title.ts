/** 加载页和标题页 */
import { SAYS } from '../game/luck';
import { ART, EMB } from './atlas';
import { TIPS } from './copy';
import { h, pic, store, svg, text } from './dom';
import { damp, sizeText } from '../core/math';
import { bindShare } from '../core/host';
import { chars, cut as head } from '../core/text';
import { writable } from '../core/turn';
import { IN, OUT, SPRING, type Env } from './env';
import { dpr, felt, sew, yarn } from './felt';
import { BUTTON_SVG, PLANE_SVG, LOCK_SVG } from './icons';
import { btn, feltText, ribbon, roam, turner, type Album, type Settings } from './panels';
import type { Stock } from './stock';
import { ROLLS, TRIAL, lastRoll } from '../trial';

/* ================= 加载 ================= */
export class Loading {
  el = h('.load', { role: 'progressbar', 'aria-label': '正在加载', 'aria-valuemin': 0, 'aria-valuemax': 100 }); on = false; private p = 0; private want = 0; private last = 0; private cv = h('canvas'); private ball = h('.lb2', null, h('.hop', null, pic('art', ART, 'run')), h('i.ball')); private tip = h('p.tip'); private pct = h('b.pct'); private burst = pic('emb', EMB, 'burst', 'bst'); private wick = h('.wick', null, pic('art', ART, 'candle'), h('i.fl0')); private ti = 0; private tt = 0; private words = ''; private done = false; private out = false; private calm = 0; private held = 0; private then: (() => void) | null = null; /** 趁加载先压好的大字 */ stock?: Stock;
  constructor(private env: Env) { const orn: [string, number, number, number, number][] = [['spark', 14, 16, 62, 0.5], ['knot', 30, 26, 24, 0.55], ['spark', 82, 14, 78, 0.45], ['knot', 68, 22, 20, 0.5], ['knot', 90, 72, 24, 0.4], ['spark', 7, 78, 54, 0.32], ['knot', 48, 11, 18, 0.45]]; this.el.append(h('.sky', null, ...orn.map(([n, x, y, w, a]) => { const e = pic('emb', EMB, n); e.style.cssText += `;left:${x}%;top:${y}%;width:${w}px;opacity:${a}`; return e; })), h('.trk', null, this.cv, this.wick, this.burst, this.ball), h('.txt', null, this.pct, this.tip), h('p.blink', null, '夜里烟花多，会连着闪。眼睛怕闪的，离远些看。')); this.ti = Math.floor(Math.random() * TIPS.length); this.tick0(); env.onLayout.push(() => this.on && this.draw()); }
  private tick0() { const t = TIPS[this.ti++ % TIPS.length]; this.words = (this.env.touch && t[1]) || t[0]; }
  set(p: number, say?: string) { this.want = Math.min(1, Math.max(0, p)); if (p < 1) this.done = false; if (say) { this.words = say; this.tt = 0; text(this.tip, say); } if (!this.on && !this.done) { this.on = true; this.el.classList.add('on'); text(this.tip, this.words); document.getElementById('boot')?.remove(); this.last = performance.now(); requestAnimationFrame(this.step); this.draw(); } }
  private step = (t: number) => { const raw = (t - this.last) / 1000, dt = Math.min(0.2, raw); this.last = t; const p0 = this.p; this.p = damp(this.p, this.want, this.want >= 1 ? 7 : 3.4, dt); if (this.want >= 1 && this.p > 0.992) this.p = 1; if (Math.abs(this.p - p0) > 1e-5) this.draw(); this.tt += dt; if (this.tt > 3.4 && !this.done) { this.tt = 0; this.tick0(); this.env.anim(this.tip, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-8px)' }], 200).onfinish = () => { text(this.tip, this.words); this.env.anim(this.tip, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 260); }; } if (this.p >= 1 && !this.burst.classList.contains('hit')) { this.burst.classList.add('hit'); this.env.anim(this.burst, [{ transform: 'translate(-50%,-50%) scale(.5)' }, { transform: 'translate(-50%,-50%) scale(1.3)', offset: 0.5 }, { transform: 'translate(-50%,-50%) scale(1.1)' }], 520, { easing: OUT }); }
    // 该走的时候，等后面的 3D 画面真的顺了、头一区的大字也压好了再揭开（最多等 5 秒）
    if (this.stock?.left) this.stock.run(this.out ? 14 : 8); if (this.out) { this.held += raw; this.calm = raw < 0.1 ? this.calm + 1 : 0; if (this.p >= 1 && ((this.held > 0.55 && this.calm >= 5 && (this.stock?.ready ?? true)) || this.held > 5)) { this.fade(); return; } } if (this.on) requestAnimationFrame(this.step); };
  /** 线从蜡烛拉出来，球滚到哪儿线就到哪儿 */
  private draw() {
    const e = this.cv, W = e.parentElement!.clientWidth, H = 210; if (!W) return; const px = dpr(), w = Math.ceil(W * px), hh = Math.ceil(H * px); if (e.width !== w || e.height !== hh) { e.width = w; e.height = hh; e.style.cssText = `width:${W}px;height:${H}px`; } const c = e.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, hh); c.scale(px, px);
    const x0 = 44, x1 = W - 74, y = (x: number) => 158 + Math.sin(x * 0.0125 + 0.5) * 9 + Math.sin(x * 0.031) * 3, X = x0 + (x1 - x0) * this.p, p: number[] = [], q: number[] = []; for (let x = x0; x < X; x += 6) p.push(x, y(x)); p.push(X, y(X)); for (let x = X + 46; x < x1 + 20; x += 8) q.push(x, y(x) + 4); if (q.length > 4) sew(c, q, { in: 0, c: 'c', len: 9, gap: 9, w: 3, a: 0.34 }, false, 3); if (X > x0 + 4) yarn(c, p, 7.5);
    this.ball.style.transform = `translate(${X.toFixed(1)}px,${(y(X) + 3).toFixed(1)}px)`; (this.ball.lastElementChild as HTMLElement).style.setProperty('--r', ((X - x0) / 36).toFixed(3) + 'rad'); text(this.pct, Math.round(this.p * 100) + '%'); this.el.setAttribute('aria-valuenow', String(Math.round(this.p * 100)));
  }
  /** 收起来；then 在开始淡出时调用，标题的入场动画跟在后面 */
  hide(then?: () => void) { if (!this.on) { then?.(); return; } if (then) this.then = then; if (this.out) return; this.out = true; this.want = 1; this.held = this.calm = 0; }
  private fade() { this.on = this.out = false; this.done = true; this.then?.(); this.then = null; const a = this.env.anim(this.el, [{ opacity: 1 }, { opacity: 0 }], 560, { easing: 'ease-in-out', fill: 'forwards' }); a.onfinish = () => { this.el.classList.remove('on'); a.cancel(); this.p = this.want = 0; this.burst.classList.remove('hit'); }; }
}

/* ================= 标题 ================= */
export class Title {
  el = h('.title'); on = false; private inp = h('input', { type: 'text', maxlength: 48, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': '写个愿望，最多八个字，零点放给你看' }); private left = h('small.left'); private best = h('.best'); private go: HTMLButtonElement; private free: HTMLButtonElement; private ro: HTMLButtonElement; private hintE = h('p.lockd', { role: 'status' }); private can = true; private comp = false; /** 今晚宜哪一句、这一晚叫什么 */ private tSay = h('b'); private tName = h('span'); /** 布条上的字是玩家写的（或上次存下的），别拿存档盖掉 */ private own = false;
  constructor(private env: Env, album: Album, settings: Settings) {
    const H = env.hooks, logo = h('.logo', null, h('img', { alt: '羊气冲天', draggable: 'false' })); const set = () => { const i = env.img.logo; if (i) (logo.firstElementChild as HTMLImageElement).src = i.src; }; env.onArt.push(set); set();
    // 开滚：贴得端端正正的一张福字
    const gt = feltText('开滚', 58, 'goldOn', 0); this.go = h('button.go', { type: 'button', 'aria-label': '开滚', onclick: () => { H.sound('click'); this.start(); }, onpointerenter: (e: PointerEvent) => e.pointerType === 'mouse' && H.sound('hover') }, gt); felt(this.go, { felt: 'red', r: 16, rot: Math.PI / 4, back: ['cream', 7], st: { in: 10, rope: true, len: 8.6, w: 4.2 }, th: 6, fuzz: 2.8, sh: [0, 8, 20, 0.55], seed: 101, over: (c, w, hh) => { for (let i = 0; i < 4; i++) { c.save(); c.translate(w / 2, hh / 2); c.rotate((i * Math.PI) / 2); if (env.img.emb) { const r = EMB.s.flower, W = w * 0.39, h0 = (W * r[3]) / r[2]; c.shadowColor = 'rgba(40,0,8,.5)'; c.shadowBlur = 5; c.shadowOffsetY = 2; c.drawImage(env.img.emb, r[0], r[1], r[2], r[3], -W / 2, -w * 0.578, W, h0); } c.restore(); } } });
    const tag = (label: string, ic: Node, on: () => void, cls: string, seed: number) => btn(env, label, 'cream', on, { cls: 'tag ' + cls, icon: ic, aria: label, spec: { r: 18, seed, sh: [0, 4, 11, 0.5] } });
    this.free = tag('烟花工坊', pic('emb', EMB, 'spark'), () => { if (this.can) H.free(true); else this.locked(); }, 'fr', 103); this.free.append(svg(LOCK_SVG, 'lk')); this.ro = turner(env, 105);
    const share = tag('分享', svg(PLANE_SVG), () => undefined, 'sh', 106); void bindShare(share, (on) => { share.hidden = !on; }, () => this.tell('链接复制好了，贴给家里人吧。'));
    const menu = h('.menu', null, tag('羊册', pic('emb', EMB, 'head'), () => album.open(), 'al', 102), this.free, share, tag('设置', svg(BUTTON_SVG), () => settings.open(), 'se', 104));
    if (TRIAL) { const b = tag(ROLLS[lastRoll()][0], pic('emb', EMB, 'knot'), () => { const n = H.roll!(true); this.named(n); this.tell(ROLLS[n][1]); }, 'tri', 113); this.tri = b; }
    // 愿望布条
    const i = this.inp, mine = store.get('baang.wish', ''); this.own = !!mine; i.value = mine || '羊年大吉'; const cut = () => { if (this.comp) return; const v = head(i.value.replace(/[\s\u0000-\u001f]/g, ''), 8); if (v !== i.value) i.value = v; this.count(); if (v) { this.own = true; store.set('baang.wish', v); } }; i.addEventListener('compositionstart', () => (this.comp = true)); i.addEventListener('compositionend', () => { this.comp = false; cut(); }); i.addEventListener('input', () => { cut(); H.sound('type'); }); i.addEventListener('focus', () => { this.el.classList.toggle('typing', env.touch); i.select(); }); i.addEventListener('blur', () => { this.el.classList.remove('typing'); if (!i.value) { i.value = '羊年大吉'; this.count(); } store.set('baang.wish', i.value); }); i.addEventListener('keydown', (e) => { if ((e.key === 'Enter' && !e.isComposing) || e.key === 'Escape') i.blur(); });
    const strip = h('label.strip2', null, i, svg('<svg viewBox="0 0 40 40" fill="none"><path d="M33 5L13 27" stroke="#5B0A14" stroke-opacity=".5" stroke-width="4" stroke-linecap="round" transform="translate(0 1.6)"/><path d="M33 5L13 27" stroke="#E9E4DA" stroke-width="3.2" stroke-linecap="round"/><path d="M31.6 6.6l-2.4 2.6" stroke="#7E7A74" stroke-width="1.5" stroke-linecap="round"/><path d="M30.5 8C24 4 17 9 20 15s-2 11-15 12" stroke="#FFC145" stroke-width="2.2" stroke-linecap="round"/></svg>', 'ndl')); writable(strip, i); felt(strip, { felt: 'red', back: ['cream', 3.5], st: { in: 7.5, len: 9, gap: 5.4, w: 3.4 }, path: ribbon(20), th: 4, seed: 107 });
    const wish = h('.wish', null, h('.cap2', null, h('b', null, '写个愿望'), h('span', null, '零点，放给你看'), this.left), strip);
    const care = h('button.care', { type: 'button', onclick: () => { H.sound('click'); album.open(true); } }, h('span', null, '丁未年 · 今晚凑'), this.tSay, this.tName); felt(care, { felt: 'cream', r: 5, st: { in: 3.4, c: 'r', len: 5, gap: 3.6, w: 2 }, th: 2.4, fuzz: 1.2, wob: 1, sh: [0, 2, 6, 0.45], seed: 109 });
    felt(this.best, { felt: 'night', r: 12, st: { in: 4.2, c: 'c', len: 6, gap: 4.4, w: 2.4 }, sh: [0, 3, 8, 0.45], th: 3, seed: 111 }); this.el.append(logo, h('.gow', null, this.go, this.best), menu, wish, this.ro, care, ...(this.tri ? [this.tri] : []), this.hintE); /* 日历排在后头：手柄和 Tab 键头一个选中的得是“开滚” */ /* 正在退场的按钮不再认 */ this.el.addEventListener('click', (e) => { if (!this.on) { e.stopPropagation(); e.preventDefault(); } }, true); this.count();
  }
  /** 试玩版：换滚法的牌子 */ private tri: HTMLElement | null = null;
  private named(n: number) { const t = ROLLS[n][0]; text(this.tri!.lastElementChild as HTMLElement, t); this.tri!.setAttribute('aria-label', `现在是${t}，点一下换别的`); }
  private count() { const n = chars(this.inp.value).length; text(this.left, n >= 8 ? '满了' : `${n}/8`); this.inp.style.setProperty('--n', String(Math.max(4, n))); }
  get wish() { return head(this.inp.value.trim(), 8) || '羊年大吉'; }
  private start() { store.set('baang.wish', this.wish); this.env.hooks.start(this.wish); }
  /** 手柄确认：选中了哪颗就按哪颗，没选过就是“开滚” */
  tap() { const a = document.activeElement; (a instanceof HTMLButtonElement && this.el.contains(a) ? a : this.go).click(); }
  /** 手柄方向键：开滚、羊册、工坊、设置之间换 */
  step(d: 1 | -1) { roam([...this.el.querySelectorAll<HTMLElement>('button')].filter((x) => x.offsetParent), d); }
  private tell(t: string) { text(this.hintE, t); this.env.anim(this.hintE, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], 2200); }
  private locked() { this.tell('先放完一场，工坊就开门。'); this.env.anim(this.free, [{ transform: 'none' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(3deg)' }, { transform: 'none' }], 260); }
  show(on: boolean, o?: { bestR: number; wish: string; canFree: boolean; tonight: [number, string] }) {
    if (o) { text(this.tSay, SAYS[o.tonight[0]].say); text(this.tName, o.tonight[1]); this.can = o.canFree; this.free.classList.toggle('locked', !o.canFree); this.free.setAttribute('aria-disabled', String(!o.canFree)); if (o.wish && !this.own && document.activeElement !== this.inp) { this.inp.value = head(o.wish, 8); this.count(); } const [n, u] = sizeText(o.bestR || 0); this.best.classList.toggle('on', o.bestR > 0); const t = [...this.best.querySelectorAll('canvas')]; this.best.replaceChildren(...t, '最大滚到 ', h('b', null, n), ' ' + u); }
    if (TRIAL && on) this.named(this.env.hooks.roll!(false)); if (on === this.on) return; this.on = on; if (!on) { const e = this.el, a = this.env.anim(e, [{ opacity: 1 }, { opacity: 0 }], 260, { fill: 'forwards' }); if (e.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); a.onfinish = () => { if (!this.on) e.classList.remove('on'); a.cancel(); }; return; }
    this.el.classList.add('on');
  }
  /** 入场：布贴一张张落下来 */
  enter() {
    if (!this.on) return; const q = (s: string) => this.el.querySelector(s)!, A = this.env; A.anim(q('.logo'), [{ opacity: 0, transform: 'translate(-50%,-120px) rotate(-5deg)' }, { opacity: 1, transform: 'translate(-50%,10px) rotate(1.5deg)', offset: 0.6 }, { opacity: 1, transform: 'translate(-50%,0)' }], 900, { easing: OUT, fill: 'backwards', delay: 120 }); A.anim(q('.wish'), [{ opacity: 0, transform: 'translateX(-60px) rotate(-6deg)' }, { opacity: 1 }], 600, { easing: SPRING, fill: 'backwards', delay: 520 }); A.anim(q('.gow'), [{ opacity: 0, transform: 'scale(1.7) rotate(16deg)' }, { opacity: 1, transform: 'scale(.95)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 460, { easing: IN, fill: 'backwards', delay: 700 }); [...q('.menu').children].forEach((e, i) => A.anim(e, [{ opacity: 0, transform: 'translateY(40px) rotate(8deg)' }, { opacity: 1, transform: 'none' }], 460, { easing: SPRING, fill: 'backwards', delay: 860 + i * 80 })); A.anim(q('.care'), [{ opacity: 0 }, { opacity: 1 }], 600, { fill: 'backwards', delay: 1000 }); A.anim(this.ro, [{ opacity: 0, transform: 'rotate(-70deg) scale(.7)' }, { opacity: 1, transform: 'rotate(5deg)', offset: 0.7 }, { opacity: 1, transform: 'none' }], 620, { easing: OUT, fill: 'backwards', delay: 1150 });
  }
  focus() { this.go.focus({ preventScroll: true }); }
}
