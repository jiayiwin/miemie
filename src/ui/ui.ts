/** 毛毡界面总装：实现 contracts.ts 的 UILike。原生 DOM，布片由 felt.ts 现压 */
import './ui.css';
import type { HudState, ResultData, Tone, UIHooks, UILike } from '../contracts';
import { SAYS } from '../game/luck';
import { h } from './dom';
import { Env } from './env';
import { Free } from './free';
import { Hud } from './hud';
import { Album, Modals, Pause, Settings } from './panels';
import { Result } from './result';
import { Stock } from './stock';
import { Loading, Title } from './title';
import { Toasts } from './toast';
import { Touch } from './touch';

export interface UIOpt { /** 资源前缀，如 './data/' */ base: string; /** 把文件名换成可用 URL（单文件打包时用） */ asset?: (name: string) => string }
export class UI implements UILike {
  /** 字体和界面图片都就位 */ readonly ready: Promise<void>; private stock = new Stock(); private at = 0; private late = false;
  readonly env: Env; readonly hudV: Hud; readonly toasts: Toasts; readonly touch: Touch; readonly loadV: Loading; readonly titleV: Title; readonly freeV: Free; readonly modals: Modals; readonly settings: Settings; readonly album: Album; readonly pause: Pause; readonly res: Result;
  private hudOn = false; private pausedOn = false; private sent = false; private box = h('.yy');
  constructor(root: HTMLElement, hooks: UIHooks, opt: UIOpt) {
    root.append(this.box); const url = (n: string) => opt.asset?.(n) ?? opt.base + n, E = (this.env = new Env(root, this.box, hooks, url)); this.ready = E.ready;
    this.hudV = new Hud(E); this.toasts = new Toasts(E); this.touch = new Touch(E); this.modals = new Modals(E); this.settings = new Settings(E, this.modals); this.album = new Album(E, this.modals); this.pause = new Pause(E, this.modals, this.settings); this.titleV = new Title(E, this.album, this.settings); this.freeV = new Free(E); this.res = new Result(E, this.modals, () => this.titleV.wish); this.loadV = new Loading(E);
    this.box.append(this.hudV.el, this.touch.el, this.toasts.el, this.toasts.flashEl, this.freeV.el, this.titleV.el, this.toasts.caps, this.modals.el, this.loadV.el); this.hudV.onCharge = (n, r) => this.touch.charge(n, r); this.hudV.avoid.push(() => this.touch.taken(), () => this.toasts.taken()); this.toasts.onLoud = (ms) => this.hudV.dodge(ms); E.onLayout.push(() => this.sync()); E.onArt.push(() => this.rehearse()); E.onArt.push(() => this.restock()); E.onPress.push(() => this.restock()); this.loadV.stock = this.stock;
    // 用手指点过就出触屏按键，换回鼠标就收起
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') E.setTouch(true); else if (e.pointerType === 'mouse' && !window.matchMedia?.('(pointer: coarse)').matches) E.setTouch(false); }, true);
    // 焦点在界面里时，按键不漏给游戏
    this.box.addEventListener('keydown', (e) => { if (this.modals.any || this.titleV.on || this.freeV.on || (e.target as HTMLElement).tagName === 'INPUT') e.stopPropagation(); });
    // 标题页没有焦点时回车就开滚，工坊里 Esc 是返回。这一下已经用掉了，要拦住，不然同一次回车会接着跳过开场
    window.addEventListener('keydown', (e) => {
      if (e.repeat || this.modals.any || (e.target as HTMLElement | null)?.tagName === 'INPUT') return; const go = e.key === 'Enter' && this.titleV.on && (document.activeElement === document.body || !document.activeElement), back = e.key === 'Escape' && this.freeV.on; if (!go && !back) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (go) this.titleV.tap(); else { E.hooks.sound('click'); E.hooks.free(false); }
    }, true);
  }
  /** 布条上写着的愿望 */ get wish() { return this.titleV.wish; }
  /** 手柄的确认键：有弹窗就按选中的那颗，标题页就按“开滚”（带着布条里的字）。用掉了返回 true */
  press(): boolean { if (this.modals.any) { this.modals.tap(); return true; } if (this.titleV.on) { this.titleV.tap(); return true; } return false; }
  /** 手柄方向键：换一颗按钮 */
  nav(d: 1 | -1): boolean { if (this.modals.any) this.modals.step(d); else if (this.titleV.on) this.titleV.step(d); else if (this.freeV.on) this.freeV.step(d); else return false; return true; }
  /** 手柄返回键：收起最上面那层；工坊里就是回标题 */
  back(): boolean { if (this.modals.any) this.modals.top?.esc?.(); else if (this.freeV.on) { this.env.hooks.sound('click'); this.env.hooks.free(false); } else return false; return true; }
  /** 彩排：渐变、阴影、遮罩头一次画要现编译着色器，会卡上百毫秒。趁加载，把会突然冒出来的东西几乎透明地画几帧，开玩以后就不顿了 */
  private rehearse() {
    const w = h('.warm', { 'aria-hidden': 'true' }), T = this.toasts, on = (e: Element, ...k: string[]) => { const c = e.cloneNode(true) as HTMLElement; c.classList.add('on'); for (const s of k) c.querySelectorAll(s).forEach((x) => x.classList.add('on')); w.append(c); return c; };
    w.inert = true; on(this.hudV.el, '.cmb', '.arr', '.nia', '.vig', '.goal'); on(T.el, '.fc', '.call', '.zone', '.sht').querySelectorAll<HTMLElement>('.pops span').forEach((x) => { x.style.opacity = '1'; x.textContent = '咩'; }); on(T.caps, '.hint', '.skip').querySelector('.cap')!.append(h('p', null, '年')); T.flashEl.style.opacity = '.004'; for (const k of ['.shade', '.shade.thin', '.shade.deep'] as const) w.append(h(k)); on(this.pause.e); /* 火头和焦点虚线框平时看不见，克隆体里得让它们露出来 */ const r = on(this.res.e, '.bst', '.sk'), fk = r.querySelector<HTMLElement>('.btns button'); r.querySelectorAll<HTMLElement>('.spark').forEach((x) => (x.style.opacity = '1')); if (fk) fk.style.cssText += ';outline:3px dashed #C81E28;outline-offset:5px;border-radius:18px'; this.box.append(w); let n = 0; const f = () => { if (++n < 6) requestAnimationFrame(f); else { w.remove(); T.flashEl.style.opacity = '0'; } }; requestAnimationFrame(f);
  }
  /** 按现在到了哪一区，重排要先压好的大字 */
  private restock() { const [q, hot] = this.toasts.plan(this.at, this.late, SAYS[this.said]?.say); if (!this.at) q.push(this.pause.ahead); this.stock.busy = this.hudOn && !this.pausedOn; this.stock.set(q, hot); }
  /** 把存下来的设置交给主程，只做一次。构造时主程多半还没就位，所以等到加载完或第一次换场再送 */
  private boot() { if (this.sent) return; this.sent = true; this.settings.send(); }
  private sync() { this.touch?.show(this.hudOn && !this.pausedOn && this.env.touch); }

  loading(p: number, text?: string) { this.loadV.set(p, text); if (p >= 1) { this.boot(); this.loadV.hide(); } }
  title(on: boolean, o?: { bestR: number; seen: boolean[]; wish: string; canFree: boolean; luck: number; tonight: [number, string] }) { if (o) this.album.set(o.seen, o.luck); const was = this.titleV.on; if (!on && was) this.modals.closeAll(); this.titleV.show(on, o); if (on) { this.boot(); if (!was) { this.at = 0; this.late = false; this.restock(); this.loadV.hide(() => this.titleV.enter()); } } }
  caption(text: string | null, dur?: number) { this.toasts.caption(text, dur); }
  hud(on: boolean) { const was = this.hudOn; this.hudOn = on; this.hudV.show(on); this.sync(); if (on) { this.modals.closeAll(); this.boot(); this.loadV.hide(); } else this.toasts.clear(); if (on !== was) this.restock(); }
  private said = -1;
  frame(s: HudState, dt: number) { const l = s.left < 75, q = s.luck ? s.luck.i : -1; if (s.zone !== this.at || l !== this.late || q !== this.said) { this.said = q; this.at = s.zone; this.late = l; this.restock(); } this.hudV.frame(s, dt); }
  first(t: number) { this.toasts.first(t); }
  callout(text: string, sub: string, tone: Tone, hold?: number) { this.toasts.callout(text, sub, tone, hold); }
  zone(z: number, name: string, sub: string) { this.toasts.zone(z, name, sub); }
  sheep(n: number, t: number, isNew: boolean) { this.toasts.sheep(n, t, isNew); }
  tick(n: number) { this.toasts.tick(n); }
  pop(x: number, y: number, text: string, tone: Tone) { this.toasts.pop(x, y, text, tone); }
  skippable(on: boolean, text?: string) { this.toasts.skippable(on, text); }
  hint(text: string | null) { this.toasts.hint(text); }
  paused(on: boolean) { if (on === this.pausedOn) return; this.pausedOn = on; if (!on) this.modals.closeAll(this.pause.e); this.pause.show(on); this.sync(); this.stock.busy = this.hudOn && !on; }
  result(d: ResultData | null) { this.res.show(d); }
  free(on: boolean) { if (on) { this.modals.closeAll(); this.boot(); this.loadV.hide(); } this.freeV.show(on, this.titleV.wish); }
  flash(a: number) { this.toasts.flash(a); }
}
