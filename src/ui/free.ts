/** 烟花工坊：底部一条针线包，选花型、写字、自动连放 */
import { chars, cut as head } from '../core/text';
import { shift, writable } from '../core/turn';
import { CATALOG, ID } from '../level/catalog';
import { SHAPES, SHELLS } from './copy';
import { h, icon, svg, text } from './dom';
import { IN, SPRING, type Env } from './env';
import { felt, type Patch } from './felt';
import { SHELL_SVG } from './icons';
import { btn, feltText, ribbon } from './panels';
import { swipe } from './swipe';
/** 横着翻的一排：鼠标滚轮、按住拖都能翻（手指走浏览器自己的滑动），哪边还有就在哪边淡出去 */
const slide = (e: HTMLElement, env: Env) => {
  const more = () => { const m = e.scrollWidth - e.clientWidth; e.classList.toggle('ml', m > 2 && e.scrollLeft > 4); e.classList.toggle('mr', m > 2 && e.scrollLeft < m - 4); }; let id = -1, x = 0, y = 0, at = 0, drag = false; swipe(e, env);
  e.addEventListener('scroll', more, { passive: true }); new ResizeObserver(more).observe(e);
  e.addEventListener('wheel', (v) => { if (e.scrollWidth - e.clientWidth < 3) return; v.preventDefault(); e.scrollLeft += (Math.abs(v.deltaX) > Math.abs(v.deltaY) ? v.deltaX : v.deltaY) * (v.deltaMode ? 24 : 1); }, { passive: false });
  e.addEventListener('pointerdown', (v) => { drag = false; if (v.pointerType === 'mouse' && !v.button && e.scrollWidth - e.clientWidth > 2) { id = v.pointerId; x = v.clientX; y = v.clientY; at = e.scrollLeft; } });
  window.addEventListener('pointermove', (v) => { if (v.pointerId !== id) return; const [d] = shift(v.clientX - x, v.clientY - y); if (!drag && Math.abs(d) < 6) return; drag = true; e.scrollLeft = at - d / env.s; }, { passive: true }); for (const k of ['pointerup', 'pointercancel'] as const) window.addEventListener(k, (v) => { if (v.pointerId === id) id = -1; });
  // 拖完松手不算点了那颗
  e.addEventListener('click', (v) => { if (drag) { drag = false; v.preventDefault(); v.stopPropagation(); } }, true);
};
export class Free {
  el = h('.free'); on = false; private cur = ''; private chips = new Map<string, HTMLButtonElement>(); private pick = h('i.pick'); private inp = h('input', { type: 'text', maxlength: 48, value: '羊年大吉', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': '写几个字，放到天上' }); private auto: HTMLButtonElement; private isAuto = false; private pAuto!: Patch; private comp = false; private lane: HTMLElement;
  constructor(private env: Env) {
    const H = env.hooks, chip = (k: string, label: string, ic: Node) => { const b = h('button.chip', { type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': label, title: label, onclick: () => { H.sound('click'); this.select(k); } }, ic, h('span', null, label)); this.chips.set(k, b); return b; };
    this.lane = h('.lane', { role: 'radiogroup', 'aria-label': '花型' }, h('.rowa', null, this.pick, ...SHELLS.map(([k, n]) => chip(k, n, svg(SHELL_SVG[k])))), h('.rowb', null, ...SHAPES.filter((s) => ID.has(s)).map((s) => { const t = ID.get(s)!; return chip('shape:' + s, CATALOG[t].name, icon(t)); })));
    for (const r of [this.lane, ...(this.lane.children as unknown as HTMLElement[])]) slide(r, env);
    // 花型是一组单选：方向键在里头走，Tab 直接去写字和返回
    this.lane.addEventListener('keydown', (e) => {
      const c = (e.target as Element).closest<HTMLElement>('.chip'); if (!c) return; const row = [...c.parentElement!.querySelectorAll<HTMLElement>('.chip')], i = row.indexOf(c), all = [...this.lane.querySelectorAll<HTMLElement>('.chip')], j = all.indexOf(c); let to: HTMLElement | undefined;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') to = all[(j + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length]; else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const o = [...(c.parentElement!.nextElementSibling ?? c.parentElement!.previousElementSibling!).querySelectorAll<HTMLElement>('.chip')]; to = o[Math.min(i, o.length - 1)]; } else if (e.key === 'Home') to = all[0]; else if (e.key === 'End') to = all[all.length - 1];
      if (to) { e.preventDefault(); e.stopPropagation(); to.focus({ preventScroll: true }); to.click(); }
    });
    felt(this.pick, { felt: 'red', r: 16, st: { in: 4.5, len: 7, gap: 4.6, w: 2.8 }, sh: [0, 2, 7, 0.5], th: 3.4, seed: 131 });
    const i = this.inp, up = () => { if (this.comp) return; const v = head(i.value.replace(/\s/g, ''), 8); if (v !== i.value) i.value = v; this.count(); H.sound('type'); H.freeText(v || '羊年大吉'); if (this.cur !== 'text') this.select('text'); }; i.addEventListener('compositionstart', () => (this.comp = true)); i.addEventListener('compositionend', () => { this.comp = false; up(); }); i.addEventListener('input', up); i.addEventListener('focus', () => { this.el.classList.toggle('typing', env.touch); i.select(); }); i.addEventListener('blur', () => this.el.classList.remove('typing')); i.addEventListener('keydown', (e) => { if ((e.key === 'Enter' && !e.isComposing) || e.key === 'Escape') { i.blur(); e.stopPropagation(); } });
    const wr = h('label.wr', null, i); writable(wr, i); felt(wr, { felt: 'red', back: ['cream', 3], st: { in: 6.5, len: 8, gap: 5, w: 3 }, path: ribbon(14), th: 3.6, sh: [0, 3, 9, 0.45], seed: 133 }); const tb = chip('text', '写字', svg(SHELL_SVG.text)); tb.classList.add('tx1');
    this.auto = h('button.au', { type: 'button', role: 'switch', 'aria-checked': 'false', 'aria-label': '自动连放', onclick: () => { H.sound('click'); this.setAuto(!this.isAuto); H.freeAuto(this.isAuto); } }, h('span', null, '自动连放')); this.pAuto = felt(this.auto, { felt: 'tan', r: 15, st: { in: 5, c: 'r', len: 7.5, gap: 5, w: 2.8 }, sh: [0, 3, 8, 0.45], th: 3.6, seed: 135 });
    const back = btn(env, '返回', 'cream', () => H.free(false), { cls: 'bk', spec: { r: 15, st: { in: 5, c: 'r', len: 7.5, gap: 5, w: 2.8 }, seed: 137 } }); const bar = h('.bar', { role: 'toolbar', 'aria-label': '烟花工坊' }, this.lane, h('.side', null, h('.wl', null, tb, wr), h('.sl2', null, this.auto, back))); felt(bar, { felt: 'night', r: 26, st: { in: 8, c: 'c', len: 10, gap: 6.4, w: 3.4 }, th: 5, sh: [0, 6, 18, 0.55], seed: 139 });
    const hd = h('.fh', null, feltText('烟花工坊', 34, 'gold', 2), h('p', null, '点哪儿，在哪儿放。')); felt(hd, { felt: 'night', r: 18, st: { in: 5.5, c: 'g', len: 8, gap: 5.4, w: 2.8 }, th: 4, sh: [0, 4, 12, 0.5], seed: 143 }); this.el.append(hd, bar); env.onLayout.push(() => this.place());
  }
  /** 字多了就缩一点，布条上放得下 */
  private count() { this.inp.style.setProperty('--n', String(chars(this.inp.value).length)); }
  /** 手柄方向键：换一种花 */
  step(d: 1 | -1) { const k = [...this.chips.keys()].filter((x) => x !== 'text'), i = k.indexOf(this.cur); this.select(k[(i + d + k.length) % k.length]); }
  private setAuto(on: boolean) { this.isAuto = on; this.auto.setAttribute('aria-checked', String(on)); text(this.auto.lastElementChild as HTMLElement, on ? '连放中' : '自动连放'); this.auto.classList.toggle('on', on); this.pAuto.set({ felt: on ? 'gold' : 'tan' }); }
  private place(ani = false) { const c = this.chips.get(this.cur); if (!c || !this.on) return; const inL = this.lane.contains(c); this.pick.style.opacity = inL ? '1' : '0'; if (!inL) return; const row = c.parentElement!, P = this.pick; if (P.parentElement !== row) row.prepend(P); P.style.width = c.offsetWidth + 'px'; P.style.height = c.offsetHeight + 'px'; P.style.transform = `translate(${c.offsetLeft}px,${c.offsetTop}px)`; if (ani) this.env.anim(this.pick.firstElementChild!, [{ transform: 'scale(.8) rotate(-7deg)' }, { transform: 'none' }], 300, { easing: SPRING }); }
  select(k: string, quiet = false) { if (!this.chips.has(k)) return; this.chips.get(this.cur)?.setAttribute('aria-checked', 'false'); this.cur = k; const c = this.chips.get(k)!; c.setAttribute('aria-checked', 'true'); const at = this.lane.contains(c) ? c : this.lane.querySelector('.chip'); for (const x of this.lane.querySelectorAll<HTMLElement>('.chip')) x.tabIndex = x === at ? 0 : -1; this.place(true); const s = this.lane.contains(c) && [c.parentElement!, this.lane].find((e) => e.scrollWidth > e.clientWidth + 2); if (s) { const row = c.parentElement!; s.scrollTo({ left: (s === row ? 0 : row.offsetLeft) + c.offsetLeft + (c.offsetWidth - s.clientWidth) / 2, behavior: this.env.reduce ? 'auto' : 'smooth' }); } this.env.anim(c.firstElementChild!, [{ transform: 'scale(.7)' }, { transform: 'scale(1.16)', offset: 0.5 }, { transform: 'none' }], 320); if (!quiet) this.env.hooks.freeKind(k); }
  show(on: boolean, wish = '') {
    if (on === this.on) return; this.on = on; const e = this.el, b = e.querySelector('.bar')!, t = e.querySelector('.fh')!; if (!on) { const a = this.env.anim(b, [{ transform: 'none' }, { transform: 'translateY(110%)' }], 260, { easing: IN, fill: 'forwards' }); this.env.anim(t, [{ opacity: 1 }, { opacity: 0 }], 200, { fill: 'forwards' }).onfinish = (v) => (v.target as Animation).cancel(); a.onfinish = () => { if (!this.on) e.classList.remove('on'); a.cancel(); }; if (e.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); return; }
    // 进门先连放着，有得看；开关和工坊那边每次都对一遍
    if (wish) this.inp.value = wish; this.count(); this.setAuto(true); this.env.hooks.freeAuto(true); e.classList.add('on'); this.env.anim(b, [{ transform: 'translateY(120%)' }, { transform: 'none' }], 520, { easing: SPRING }); this.env.anim(t, [{ opacity: 0, transform: 'translateY(-40px)' }, { opacity: 1, transform: 'none' }], 460, { delay: 160, fill: 'backwards' }); this.env.hooks.freeText(this.inp.value || '羊年大吉'); this.select(this.cur && this.cur !== 'text' ? this.cur : 'peony');
  }
}
