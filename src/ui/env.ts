/** 各界面部件共用的环境：尺寸档位、素材、动画、弹窗栈 */
import type { UIHooks } from '../contracts';
import { alone } from '../core/host';
import { onTurn } from '../core/turn';
import { clearGlyphs, dpr, Ink, press, view } from './felt';
import { range } from './kuaile2';
export type Mode = 'wide' | 'mid' | 'slim' | 'short';
export type Imgs = 'icons' | 'art' | 'emb' | 'yarn' | 'logo' | 'wool';
export class Env {
  mode: Mode = 'wide'; W = 1280; H = 720; s = 1; touch = false; reduce = false; img: Partial<Record<Imgs, HTMLImageElement>> = {}; ready: Promise<void>;
  /** 版式或设备变了，马上摆好位置（只做便宜的事） */ onLayout: (() => void)[] = []; /** 尺寸停稳了，画布按新的像素密度重画 */ onPress: (() => void)[] = []; /** 图片和字体都到了 */ onArt: (() => void)[] = [];
  /** 横屏手机上，左右让开刘海、外壳浮标，再刨掉两边角上的牌子，中间还空着多宽（虚拟像素）。横幅和大字按它定大小 */ mid = 460; private gauge = document.createElement('i');
  private mq = window.matchMedia?.('(prefers-reduced-motion: reduce)'); private tm = 0;
  constructor(public root: HTMLElement, public box: HTMLElement, public hooks: UIHooks, public url: (n: string) => string) {
    this.reduce = !!this.mq?.matches; this.mq?.addEventListener?.('change', () => { this.reduce = !!this.mq?.matches; this.box.classList.toggle('calm', this.reduce); }); this.box.classList.toggle('calm', this.reduce);
    this.touch = !!window.matchMedia?.('(pointer: coarse)').matches && !window.matchMedia?.('(any-pointer: fine)').matches; this.box.classList.toggle('touch', this.touch);
    this.box.classList.toggle('framed', !alone()); // 托管页会在右下角浮一个小按钮，底边的东西整体抬高一点让开
    this.gauge.className = 'gauge'; this.box.append(this.gauge); this.layout(); new ResizeObserver(() => this.layout()).observe(root); new ResizeObserver(() => this.fit()).observe(this.gauge); /* 刘海有多宽，有时比窗口尺寸晚到 */ onTurn(() => this.layout()); /* 转屏要当场排好，等观察器就晚了一拍 */ this.density(); this.keyboard(); { /* 点进输入框，浏览器会把整层界面滚一截让框露出来，写完又不滚回去 */ const home = () => { if (document.activeElement?.tagName !== 'INPUT') box.scrollTop = box.scrollLeft = 0; }; box.addEventListener('scroll', home, { passive: true }); box.addEventListener('focusout', () => setTimeout(home)); } this.ready = this.load();
  }
  /** 窗口拖到另一块屏幕上：尺寸没变，像素密度变了 */
  private density() { const m = window.matchMedia?.(`(resolution: ${devicePixelRatio}dppx)`); m?.addEventListener?.('change', () => { this.settle(); this.density(); }, { once: true }); }
  /** 软键盘占掉多高，写进 --kb，输入框照着抬 */
  private keyboard() { const v = window.visualViewport, f = () => this.box.style.setProperty('--kb', Math.round(Math.max(0, this.root.clientHeight - v!.height - v!.offsetTop) / this.s) + 'px'); if (v) for (const k of ['resize', 'scroll']) v.addEventListener(k, f); }
  setTouch(on: boolean) { if (on === this.touch) return; this.touch = on; this.box.classList.toggle('touch', on); for (const f of this.onLayout) f(); }
  /** 版式按虚拟像素写死几档，再整体缩放：1080p 就是 720p 的 1.5 倍，手机就是 400 宽 */
  layout() {
    const w = this.root.clientWidth || innerWidth, hh = this.root.clientHeight || innerHeight; let m: Mode, s: number; const cl = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
    if (hh < 520 && w > hh * 1.2) { m = 'short'; s = cl(Math.min(hh / 390, w / 660), 0.72, 1.3); } else if (w < 600) { m = 'slim'; s = cl(Math.min(w / 400, hh / 690), 0.7, 1.35); } else if (w < 960 || w < hh * 1.12) { m = 'mid'; s = cl(Math.min(w / 720, hh / 800), 0.72, 1.6); } else { m = 'wide'; s = cl(Math.min(w / 1280, hh / 720), 0.66, 2.4); }
    const W = Math.round(w / s), H = Math.round(hh / s), b = this.box, first = !b.style.width, turn = m !== this.mode; if (!turn && W === this.W && H === this.H && s === this.s && !first) return this.fit();
    this.mode = m; this.s = s; this.W = W; this.H = H; b.style.width = W + 'px'; b.style.height = H + 'px'; b.style.transform = s === 1 ? '' : `scale(${s})`; for (const [k, v] of [['--s', s], ['--W', W + 'px'], ['--H', H + 'px']] as const) b.style.setProperty(k, String(v)); for (const k of ['wide', 'mid', 'slim', 'short']) b.classList.toggle(k, k === m); b.classList.toggle('tight', m === 'short' && W < 760); this.fit();
    // 换了一档版式就当场重压；只是拖窗口边的话先拉伸着，停稳了再压
    clearTimeout(this.tm); if (first || turn) this.settle(); else { Ink.hold = true; this.tm = window.setTimeout(() => this.settle(), 150); } for (const f of this.onLayout) f();
  }
  private fit() { this.mid = (this.gauge.offsetWidth || this.W) - 382; this.box.style.setProperty('--mid', this.mid + 'px'); this.box.style.setProperty('--k', Math.min(1, Math.max(0.6, this.mid / 304)).toFixed(3)); }
  private settle() { clearTimeout(this.tm); const p = dpr(); Ink.hold = false; view.s = this.s; if (dpr() !== p) clearGlyphs(); Ink.refresh(); for (const f of this.onPress) f(); }
  private async load() {
    const im = (n: string) => new Promise<HTMLImageElement | null>((r) => { const i = new Image(); /* 没有同源权限的沙箱里，不写这句就不许拿去当贴图；平时写了反而跟预载的对不上，要多下一遍 */ if (self.origin === 'null') i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.onload = () => r(i); i.onerror = () => { console.warn('界面图片没加载到', n); r(null); }; i.src = this.url(n); });
    const F = async (n: string, f: string) => { try { const ff = new FontFace(n, await this.font(f), { display: 'swap' }); document.fonts.add(ff); await ff.load(); } catch { console.warn('字体没加载到', f); } };
    const put = (k: Imgs, i: HTMLImageElement | null) => { if (!i) return; this.img[k] = i; if (k !== 'wool') this.box.style.setProperty('--' + k, `url("${i.src}")`); };
    const fonts = Promise.all([F('KuaiLe', 'kuaile.woff2'), F('WenKai', 'wenkai.woff2')]);
    // 毛毡底纹和毛线球先到先用，加载页就靠它们
    await Promise.all([im('ui_wool.webp').then((i) => { put('wool', i); if (i) { press.setWool(i); this.box.style.setProperty('--wool', `url("${i.src}")`); Ink.renew(); } }), im('ui_emb.webp').then((i) => { put('emb', i); press.emb = i; Ink.renew(); }), im('ui_yarn.webp').then((i) => put('yarn', i)), im('ui_art.webp').then((i) => put('art', i)), im('logo.webp').then((i) => put('logo', i)), im('icons.webp').then((i) => put('icons', i)), fonts]);
    clearGlyphs(); Ink.renew(); for (const f of this.onArt) f(); void this.extra();
  }
  /** 愿望是玩家自己写的：标题字体没收的常用字、人名用字另放一包，写到了浏览器才去下 */
  private async extra() { try { document.fonts.add(new FontFace('KuaiLe', await this.font('ui_kuaile2.woff2'), { display: 'swap', unicodeRange: range() })); } catch { /* 缺字就用系统黑体 */ } }
  /** 单文件版的地址是 blob:，有的页面不许字体走 blob，就读成字节喂给它 */
  private async font(f: string): Promise<string | ArrayBuffer> { const u = this.url(f); if (u.startsWith('blob:')) try { return await (await fetch(u)).arrayBuffer(); } catch { /* 退回地址 */ } return `url("${u}")`; }
  /** 动画统一走这里：减弱动画时只淡入淡出 */
  anim(e: Element, kf: Keyframe[], ms: number, o: KeyframeAnimationOptions = {}): Animation {
    if (this.reduce) { const a = Number(kf[0].opacity ?? 1), b = Number(kf[kf.length - 1].opacity ?? 1); /* 出来一下又收走的（倒数的数字）：头尾都是透明的，得留住中间那段 */ if (a < 1 && b < 1 && kf.some((k) => Number(k.opacity) === 1)) return e.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: b }], { duration: ms, fill: o.fill, delay: Number(o.delay) || 0 }); return e.animate([{ opacity: a === b && a === 1 ? 0.4 : a }, { opacity: b }], { duration: Math.min(ms, 220), fill: o.fill, delay: Math.min(Number(o.delay) || 0, 200) }); }
    return e.animate(kf, { duration: ms, easing: 'cubic-bezier(.2,.9,.3,1)', ...o });
  }
}
export const SPRING = 'cubic-bezier(.3,1.7,.5,1)', OUT = 'cubic-bezier(.16,.9,.3,1)', IN = 'cubic-bezier(.6,0,.9,.4)';
