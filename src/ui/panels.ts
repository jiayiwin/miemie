/** 弹窗：设置、羊册、暂停，以及它们共用的弹窗栈（焦点圈在里面、Esc 收起） */
import { SAYS, SETS } from '../game/luck';
import { clamp } from '../core/math';
import { canBuzz } from '../core/host';
import { along, offer, onTurn, twice, wide } from '../core/turn';
import { CATALOG, SHEEP_IDS, idx } from '../level/catalog';
import { ART } from './atlas';
import { ZONE_HIDE } from './copy';
import { h, partIcon, pic, store, svg, text } from './dom';
import { IN, OUT, SPRING, type Env } from './env';
import { dpr, felt, flat, Ink, lineW, press, word, yarn, type FeltKey, type Patch, type PatchSpec } from './felt';
import { CLOSE_SVG, TURN_SVG } from './icons';
import { swipe } from './swipe';

/** 毛毡按钮。kind 决定布色 */
export function btn(env: Env, label: string, kind: FeltKey, on: () => void, o: { cls?: string; icon?: Node; spec?: Partial<PatchSpec>; aria?: string } = {}): HTMLButtonElement {
  const light = kind === 'cream' || kind === 'gold' || kind === 'tan', b: HTMLButtonElement = h('button', { type: 'button', class: `btn ${kind} ${o.cls ?? ''}`, 'aria-label': o.aria, onclick: () => { env.hooks.sound('click'); on(); }, onpointerenter: (e: PointerEvent) => { if (e.pointerType === 'mouse') env.hooks.sound('hover'); } }, o.icon ?? null, h('span', null, label));
  felt(b, { felt: kind, r: 18, st: { in: 6, c: light ? 'r' : 'g', len: 8.5, gap: 5.2, w: 3.2 }, sh: [0, 4, 10, 0.5], ...o.spec }); return b;
}
/** “横屏 / 竖屏”按钮：手机竖着时能把画面横过来，横着的（而且是我们弄横的）能竖回去；用不着的时候自己藏起来 */
export function turner(env: Env, seed: number, keep = false): HTMLButtonElement {
  /* 带手写笔的手机，一开始会被当成有鼠标的 */ const hand = () => env.touch || !!window.matchMedia?.('(pointer: coarse)').matches;
  const b = btn(env, '横屏', 'cream', () => void wide(offer(hand()) !== 'tall'), { cls: 'tag ro', icon: svg(TURN_SVG), spec: { r: 18, seed, sh: [0, 4, 11, 0.5], keep } }), t = b.lastElementChild as HTMLElement;
  const up = () => { const o = offer(hand()), tall = o === 'tall'; b.hidden = !o; if (!o) return; text(t, tall ? '竖屏' : '横屏'); b.classList.toggle('tall', tall); b.setAttribute('aria-label', tall ? '竖屏：把画面竖回来' : '横屏：把画面横过来玩'); }; onTurn(up); env.onLayout.push(up); up(); return b;
}
/** 一行毛毡字标题（画布）。先只占好位置，露面了才压，字、尺寸、像素密度变了会自己重画 */
export function feltText(t: string, size: number, style: string, gap = 3): FeltText {
  const e = h('span.ft', { role: 'img', 'aria-label': t }) as unknown as FeltText, c = h('canvas'), pad = 18; let cur = t, sz = size, key = '', box = ''; c.width = c.height = 1; e.append(c);
  e.draw = () => {
    const px = dpr(), W = lineW(cur, sz, gap) + pad * 2, H = sz * 1.12 + pad * 2, b = `width:${W}px;height:${H}px;margin:${-pad}px`; if (b !== box) c.style.cssText = box = b; const k = [cur, sz, px, Ink.ver].join('|'); if (k === key || !e.offsetWidth || (Ink.hold && key)) return;
    key = k; c.width = Math.ceil(W * px); c.height = Math.ceil(H * px); const x = c.getContext('2d')!; x.scale(px, px); word(x, cur, pad, pad, sz, style, gap, px);
  };
  e.set = (s: string, z = sz) => { cur = s; sz = z; e.setAttribute('aria-label', s); e.draw(); }; Ink.add(e, e); e.draw(); return e;
}
export type FeltText = HTMLElement & { set: (s: string, size?: number) => void; draw: () => void };

/** 在一排控件里把焦点往前、往后挪一格，到头了绕回来 */
export function roam(k: HTMLElement[], d: 1 | -1) { const i = k.indexOf(document.activeElement as HTMLElement); k[i < 0 ? 0 : (i + d + k.length) % k.length]?.focus({ preventScroll: false }); }
export class Modals {
  el = h('.modals'); private back = h('.shade'); private stack: { e: HTMLElement; esc?: () => void; last: Element | null; thin: boolean }[] = [];
  constructor(private env: Env) {
    this.el.append(this.back); this.back.addEventListener('click', () => this.top?.esc?.());
    window.addEventListener('keydown', (e) => { const t = this.top; if (!t) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); t.esc?.(); } else if (e.key === 'Tab') this.trap(e, t.e); else if (e.key.startsWith('Arrow') && !(e.target instanceof HTMLInputElement)) this.arrows(e, t.e); }, true);
  }
  get top() { return this.stack[this.stack.length - 1]; } get any() { return this.stack.length > 0; }
  /** 换场了，开着的一律收走（except 自己会收） */
  closeAll(except?: HTMLElement) { for (const x of this.stack.slice().reverse()) if (x.e !== except) this.close(x.e, true); }
  /** 按一下当前选中的那颗（手柄确认键） */
  tap() { const e = this.top?.e; if (!e) return; const a = document.activeElement; (a instanceof HTMLButtonElement && e.contains(a) ? a : this.keys(e).find((x) => x.tagName === 'BUTTON'))?.click(); }
  /** 选中下一颗、上一颗按钮（手柄方向键） */
  step(d: 1 | -1) { const e = this.top?.e; if (e && !this.leaf(e, d, 0.7)) roam(this.keys(e), d); }
  /** 只有一颗“关上”的长单子（羊册）：方向键用来翻页，翻到头了才换按钮 */
  private leaf(e: HTMLElement, d: number, far: number) { const s = e.querySelector<HTMLElement>('.scr'); if (!s || this.keys(e).filter((x) => x.tagName === 'BUTTON').length > 1) return false; const y = clamp(s.scrollTop + d * s.clientHeight * far, 0, s.scrollHeight - s.clientHeight); if (Math.abs(y - s.scrollTop) < 2) return false; s.scrollTop = y; return true; }
  private keys(e: HTMLElement): HTMLElement[] { return [...e.querySelectorAll<HTMLElement>('button,input,[tabindex="0"]')].filter((x) => x.offsetParent && !(x as HTMLButtonElement).disabled); }
  private trap(ev: KeyboardEvent, e: HTMLElement) { const k = this.keys(e); if (!k.length) return; const i = k.indexOf(document.activeElement as HTMLElement), n = ev.shiftKey ? (i <= 0 ? k.length - 1 : i - 1) : i < 0 || i === k.length - 1 ? 0 : i + 1; ev.preventDefault(); k[n].focus(); }
  private arrows(ev: KeyboardEvent, e: HTMLElement) { if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && this.leaf(e, ev.key === 'ArrowDown' ? 1 : -1, 0.25)) { ev.preventDefault(); ev.stopPropagation(); return; } const k = this.keys(e).filter((x) => x.tagName === 'BUTTON'), i = k.indexOf(document.activeElement as HTMLElement); if (i < 0) return; const d = ev.key === 'ArrowDown' || ev.key === 'ArrowRight' ? 1 : -1; ev.preventDefault(); ev.stopPropagation(); k[(i + d + k.length) % k.length].focus(); }
  /** 底幕：叠了两层就压深；thin 是薄幕，露出后面的烟花，点击也漏给画面 */
  private shade() { const n = this.stack.length; this.back.classList.toggle('deep', n > 1); this.back.classList.toggle('thin', n === 1 && this.stack[0].thin); }
  open(e: HTMLElement, o: { esc?: () => void; focus?: HTMLElement; quiet?: boolean; from?: Keyframe[]; thin?: boolean } = {}) {
    if (this.stack.some((x) => x.e === e)) return; this.el.classList.remove('hold'); const last = document.activeElement; this.stack.push({ e, esc: o.esc, last, thin: !!o.thin }); this.shade(); this.el.append(this.back, e); e.classList.add('on'); this.el.classList.add('on'); e.getAnimations().forEach((a) => a.cancel()); if (!o.quiet) this.env.hooks.sound('open');
    if (this.stack.length === 1) this.env.anim(this.back, [{ opacity: 0 }, { opacity: 1 }], 260); this.env.anim(e, o.from ?? [{ opacity: 0, transform: 'translateY(-70px) rotate(-3.4deg) scale(.95)' }, { opacity: 1, transform: 'translateY(8px) rotate(.8deg) scale(1)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 460, { easing: OUT }); (o.focus ?? this.keys(e)[0])?.focus({ preventScroll: true });
  }
  close(e: HTMLElement, quiet = false) {
    const i = this.stack.findIndex((x) => x.e === e); if (i < 0) return; const [t] = this.stack.splice(i, 1); if (this.any) this.shade(); else this.el.classList.add('hold'); /* 收起的这会儿不接手指：拇指可能已经按回摇杆上了 */ if (!quiet) this.env.hooks.sound('close'); const a = this.env.anim(e, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-40px) rotate(2deg)' }], 190, { easing: IN, fill: 'forwards' }); a.onfinish = () => { if (!this.stack.some((x) => x.e === e)) e.classList.remove('on'); a.cancel(); if (!this.any) this.el.classList.remove('on'); };
    if (this.any) this.el.insertBefore(this.back, this.top!.e); else this.env.anim(this.back, [{ opacity: 1 }, { opacity: 0 }], 190, { fill: 'forwards' }).onfinish = (ev) => (ev.target as Animation).cancel(); const l = t.last as HTMLElement | null; if (l && l !== document.body && l.isConnected && l.offsetParent) l.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur?.();
  }
}
/** 带红布条标题和关闭扣的面板 */
export function sheet(env: Env, cls: string, title: string, close: () => void, spec: Partial<PatchSpec> = {}): { e: HTMLElement; body: HTMLElement; tag: HTMLElement } {
  const x = h('button.rb.x', { type: 'button', 'aria-label': '关上', onclick: () => { env.hooks.sound('click'); close(); } }, svg(CLOSE_SVG)); felt(x, { felt: 'red', r: 99, back: ['cream', 3], st: { in: 5, len: 6, gap: 4.4, w: 2.6 }, sh: [0, 3, 8, 0.5], seed: 9 });
  const tag = h('.ttl', null, feltText(title, 34, 'goldOn')); felt(tag, { felt: 'red', back: ['cream', 3.5], st: { in: 6.5, len: 8.5, gap: 5.2, w: 3.2 }, path: ribbon(16), seed: 13 }); const body = h('.body'), e = h(`section.sheet.${cls}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, body, tag, x); felt(e, { felt: 'cream', r: 30, st: { in: 11, c: 'g', len: 11, gap: 6.5, w: 4 }, th: 6, fuzz: 2.8, sh: [0, 10, 26, 0.55], seed: 15, ...spec }); return { e, body, tag };
}
/** 两头剪成燕尾的布条 */
export const ribbon = (t: number) => (c: CanvasRenderingContext2D, w: number, hh: number) => { c.lineJoin = 'round'; c.lineWidth = 6; c.beginPath(); c.moveTo(4, 4); c.lineTo(w - 4, 4); c.lineTo(w - 4 - t, hh / 2); c.lineTo(w - 4, hh - 4); c.lineTo(4, hh - 4); c.lineTo(4 + t, hh / 2); c.closePath(); c.fill(); c.stroke(); };

/* ================= 设置 ================= */
export type SetKey = 'music' | 'sfx' | 'quality' | 'shake' | 'buzz';
export class Settings {
  v: Record<SetKey, number> = { music: 0.8, sfx: 0.9, quality: -1, shake: 1, buzz: 1 }; e: HTMLElement; private ups: (() => void)[] = [];
  constructor(private env: Env, private modals: Modals) {
    const sv = store.get<Partial<Record<SetKey, number>>>('baang.set', {}); for (const k of Object.keys(this.v) as SetKey[]) { const x = sv?.[k]; if (typeof x === 'number' && isFinite(x)) this.v[k] = k === 'quality' ? clamp(Math.round(x), -1, 2) : clamp(x, 0, 1); else if (k === 'shake' && env.reduce) this.v[k] = 0; /* 系统开了“减少动态效果”，镜头默认不晃 */ }
    const s = sheet(env, 'set', '设置', () => this.close()); this.e = s.e; s.body.append(this.slider('music', '音乐'), this.slider('sfx', '音效'), this.seg(), this.toggle('shake', '镜头晃动', ['晃', '不晃'], 27), ...(canBuzz() ? [this.toggle('buzz', '手机振动', ['振', '不振'], 37)] : []), h('p.note', null, '改完就算数，不用按确定。')); env.onPress.push(() => this.e.offsetWidth && this.ups.forEach((f) => f()));
  }
  /** 把存下来的值报给主程 */
  send() { for (const k of Object.keys(this.v) as SetKey[]) this.env.hooks.setting(k, this.v[k]); }
  open() { this.modals.open(this.e, { esc: () => this.close() }); this.ups.forEach((f) => f()); }
  close() { this.modals.close(this.e); }
  private put(k: SetKey, v: number) { this.v[k] = v; store.set('baang.set', this.v); this.env.hooks.setting(k, v); }
  /** 音量：拉出一段毛线，线头是毛线球 */
  private slider(k: 'music' | 'sfx', label: string) {
    const inp = h('input', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': label + '音量' }), cv = h('canvas', { 'aria-hidden': 'true' }), ball = h('i.ball'), out = h('output'), sl = h('.sl', null, cv, ball, inp), H = 34; inp.value = String(Math.round(this.v[k] * 100));
    const draw = () => { const v = Number(inp.value) / 100, px = dpr(), W = sl.clientWidth || 230; cv.style.width = W + 'px'; cv.width = Math.ceil(W * px); cv.height = Math.ceil(H * px); const c = cv.getContext('2d')!; press.print(c, W, H, px, [{ shape: { k: 'box', x: 3, y: 8, w: W - 6, h: H - 16, r: 9 }, felt: 'tan', th: 2, fuzz: 1, wob: 1, sink: [1, 3, 6, 0.6], seed: 4 }]); c.scale(px, px); const x1 = 16 + (W - 32) * v, p: number[] = []; for (let i = 0; i <= 30; i++) { const t = i / 30; p.push(10 + (x1 - 10) * t, H / 2 + Math.sin(t * v * 12) * 2 * (1 - t * 0.5)); } if (v > 0.03) yarn(c, p, 7.5); ball.style.transform = `translate(${x1}px,${H / 2}px)`; ball.style.setProperty('--r', v * 520 + 'deg'); text(out, v ? String(Math.round(v * 100)) : '静音'); };
    inp.addEventListener('input', () => { draw(); this.put(k, Number(inp.value) / 100); }); /* 手指拖滑条自己来：苹果自带的只认捏住滑块，画面转着时安卓自带的又认错方向 */ const pull = (e: TouchEvent) => { if (e.type === 'touchstart' && e.cancelable) e.preventDefault(); const t = e.targetTouches[0], W = sl.clientWidth || 230; if (!t) { inp.dispatchEvent(new Event('change')); return; } const v = String(Math.round(clamp((along(sl, t.clientX, t.clientY) * W - 16) / (W - 32), 0, 1) * 20) * 5); if (v !== inp.value) { inp.value = v; inp.dispatchEvent(new Event('input')); } }; for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) sl.addEventListener(n, pull, { passive: n !== 'touchstart' }); inp.addEventListener('change', () => this.env.hooks.sound('click')); this.ups.push(draw); return h('label.ln', null, h('span', null, label), sl, out);
  }
  private seg() {
    const o: [string, number][] = [['自动', -1], ['高', 2], ['中', 1], ['低', 0]], bs = o.map(([t, v]) => { const b = h('button.op', { type: 'button', role: 'radio', onclick: () => { this.env.hooks.sound('click'); this.put('quality', v); up(); } }, t), p = felt(b, { felt: 'tan', r: 13, st: { in: 4.5, c: 'r', len: 7, gap: 4.6, w: 2.6 }, sh: [0, 2, 6, 0.4], th: 3, seed: 20 + v }); return { b, p, v, on: false }; });
    const up = () => bs.forEach((x) => { const on = x.v === this.v.quality; x.b.setAttribute('aria-checked', String(on)); if (on !== x.on) { x.on = on; x.p.set({ felt: on ? 'red' : 'tan', st: { in: 4.5, c: on ? 'g' : 'r', len: 7, gap: 4.6, w: 2.6 } }); } }); this.ups.push(up); up(); return h('.ln.lo', { role: 'radiogroup', 'aria-label': '画质' }, h('span', null, '画质'), h('.ops', null, ...bs.map((x) => x.b)));
  }
  private toggle(key: 'shake' | 'buzz', label: string, say: [string, string], seed: number) {
    const k = h('i.kn'), b = h('button.tg', { type: 'button', role: 'switch', 'aria-label': label, onclick: () => { this.env.hooks.sound('click'); this.put(key, this.v[key] ? 0 : 1); up(); } }, k), t = h('output'); const p = felt(b, { felt: 'green', r: 99, sh: [0, 0, 1, 0], sink: [1, 3, 7, 0.5], th: 2, wob: 1, seed }); felt(k, { felt: 'gold', r: 99, st: { in: 5, c: 'r', len: 5, gap: 4, w: 2.4 }, sh: [0, 2, 5, 0.5], th: 4, seed: 28 });
    const up = () => { const on = !!this.v[key]; b.setAttribute('aria-checked', String(on)); k.style.transform = `translateX(${on ? 36 : 0}px) rotate(${on ? 180 : 0}deg)`; if (p.spec.felt !== (on ? 'green' : 'tan')) p.set({ felt: on ? 'green' : 'tan' }); text(t, say[on ? 0 : 1]); }; this.ups.push(up); up(); return h(key === 'buzz' ? '.ln.bz' : '.ln', null, h('span', null, label), b, t);
  }
}

/* ================= 羊册 ================= */
export class Album {
  e: HTMLElement; private grid = h('.grid'); private cnt = h('b'); private say = h('p.say'); private seen: boolean[] = []; private got = 0; private lc = h('b'); private lh = h('header.lkh', null, h('span.cnt', null, '吉祥话 ', this.lc, ` / ${SAYS.length}`), h('p.say', null, '几样都凑够，就是一句。球越大，天上写得越多。')); private lk = h('.lkg'); private ps: Patch[] = [];
  constructor(private env: Env, private modals: Modals) { const s = sheet(env, 'album', '羊册', () => this.close()); this.e = s.e; s.body.append(h('header', null, h('span.cnt', null, '数过 ', this.cnt, ` / ${SHEEP_IDS.length}`), this.say), h('.scr', { tabindex: 0, role: 'list', 'aria-label': '羊册' }, this.grid, this.lh, this.lk)); swipe(this.grid.parentElement!, env); }
  set(seen: boolean[], got = 0) { this.seen = seen; this.got = got; }
  /** at：直接翻到吉祥话那一栏 */
  open(at = false) {
    text(this.lc, String(SAYS.filter((_, i) => this.got & (1 << i)).length)); this.lk.replaceChildren(...SETS.flatMap((g, k) => [h('h4', null, g), h('.lks', { role: 'list', 'aria-label': g }, ...SAYS.map((S, i) => [S, !!(this.got & (1 << i))] as const).filter(([S]) => S.set === k).map(([S, ok]) => h(ok ? '.sw.ok' : '.sw', { role: 'listitem' }, h('.ics', null, ...S.parts.map(partIcon)), h('b', null, S.say), S.parts[0].by ? null : h('p.nu', null, S.parts.map((p) => `${p.name}\u00a0${p.need}\u00a0${p.u}`).join(' +\u00a0')) /* 数和量词不拆开，只许在加号前头折行 */, h('p', null, S.how.replace(/ /g, '\u00a0')))))]));
    const n = SHEEP_IDS.filter((_, i) => this.seen[i]).length, all = SHEEP_IDS.length; text(this.cnt, String(n)); text(this.say, n === 0 ? '一只都还没数到。先去桌上看看。' : n < all ? `还有 ${all - n} 只，装作没看见你。` : '全数到了。现在可以睡了。');
    // 末尾那格留给小未自己
    for (const p of this.ps) p.drop(); this.ps = []; const put = (e: HTMLElement, s: PatchSpec) => this.ps.push(felt(e, s));
    this.grid.replaceChildren(...SHEEP_IDS.map((id, i) => { const d = CATALOG[idx(id)], ok = !!this.seen[i]; const c = h(ok ? '.sc' : '.sc.no', { role: 'listitem' }, h('.im', null, ART.s[id] ? pic('art', ART, id) : null), h('b', null, ok ? d.name : '还没数到'), h('p', null, ok ? d.line : ZONE_HIDE[d.zone])); put(c, ok ? { felt: 'cream', tint: [255, 246, 228], r: 18, st: { in: 6, c: 'r', len: 8, gap: 5.2, w: 3 }, sh: [0, 3, 9, 0.4], seed: 90 + i } : { felt: 'tan', r: 18, st: { in: 6, c: 'c', len: 8, gap: 5.2, w: 3, a: 0.8 }, sh: [0, 0, 1, 0], sink: [1, 3, 9, 0.4], th: 2, seed: 90 + i }); return c; }), (() => { const c = h('.sc.me', { role: 'listitem' }, h('.im', null, pic('art', ART, 'hero')), h('b', null, '小未'), h('p', null, '数羊的时候，别忘了自己。')); put(c, { felt: 'red', r: 18, st: { in: 6, len: 8, gap: 5.2, w: 3 }, sh: [0, 3, 9, 0.4], seed: 108 }); return c; })());
    this.modals.open(this.e, { esc: () => this.close(), focus: this.e.querySelector<HTMLElement>('.x')! }); { const s = this.grid.parentElement!; s.scrollTop = at ? this.lh.offsetTop - this.grid.offsetTop : 0; } [...this.grid.children].forEach((c, i) => this.env.anim(c, [{ opacity: 0, transform: `translateY(26px) rotate(${(i % 3) * 3 - 3}deg)` }, { opacity: 1, transform: 'none' }], 380, { delay: 130 + i * 32, fill: 'backwards', easing: SPRING }));
  }
  close() { this.modals.close(this.e); }
}

/* ================= 暂停 ================= */
export class Pause {
  e: HTMLElement; private main: HTMLButtonElement; private arm: { b: HTMLButtonElement; t: number; label: string }[] = [];
  constructor(private env: Env, private modals: Modals, settings: Settings) {
    const H = env.hooks, body = h('.body'), keep = { spec: { keep: true } }; this.e = h('section.sheet.pause', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '暂停' }, h('.peek', null, pic('art', ART, 'hero')), body, turner(env, 18, true)) as HTMLElement; felt(this.e, { felt: 'red', r: 30, back: ['cream', 6], st: { in: 11, len: 11, gap: 6.5, w: 4 }, th: 6, sh: [0, 10, 26, 0.55], orn: [{ n: 'curl', x: 0, y: 1, w: 88, dx: 20, dy: -20, a: 0.95 }, { n: 'curl', x: 1, y: 1, w: 88, dx: -20, dy: -20, flip: true, a: 0.95 }], seed: 16, keep: true });
    this.main = btn(env, '接着滚', 'gold', () => H.pause(false), { cls: 'big', ...keep }); const early = this.sure('不等了，点火', '真点了？', () => H.early?.()); early.classList.add('early'); early.hidden = typeof H.early !== 'function'; body.classList.toggle('five', !early.hidden);
    body.append(feltText('歇一会儿', 46, 'goldOn'), h('p', null, '年不会跑，羊会。'), this.main, early, this.sure('重来', '真重来？', () => H.restart()), btn(env, '设置', 'cream', () => settings.open(), keep), this.sure('回标题', '不滚了？', () => H.home()));
  }
  /** 第一次暂停也要立刻出来：先压好 */
  get ahead() { return flat(this.e); }
  /** 会丢进度的按钮要按两下。一次连点只算头一下，不然没看见问话就丢了 */
  private sure(label: string, ask: string, go: () => void) { const b: HTMLButtonElement = btn(this.env, label, 'cream', () => { const a = this.arm.find((x) => x.b === b)!; if (a.t) { if (twice) return; clearTimeout(a.t); a.t = 0; reset(); go(); } else { text(b.lastElementChild as HTMLElement, ask); b.classList.add('ask'); a.t = window.setTimeout(() => { a.t = 0; reset(); }, 2600); } }, { spec: { keep: true } }), reset = () => { text(b.lastElementChild as HTMLElement, label); b.classList.remove('ask'); }; this.arm.push({ b, t: 0, label }); return b; }
  show(on: boolean) { if (on) this.modals.open(this.e, { esc: () => this.env.hooks.pause(false), focus: this.main }); else { for (const a of this.arm) if (a.t) { clearTimeout(a.t); a.t = 0; text(a.b.lastElementChild as HTMLElement, a.label); a.b.classList.remove('ask'); } this.modals.close(this.e); } }
}
