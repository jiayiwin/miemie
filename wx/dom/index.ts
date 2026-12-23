/** 界面代码（src/ui）看见的“网页”。打包时给它的每个文件开头加一句从这里导入，document、window 这些名字就都落到这里 */
import * as env from '../env';
import { CanvasEl, ImgEl } from './canvas';
import { body, doc, El, Event, HTMLButtonElement, HTMLElement, HTMLInputElement, ops, range, Tx, win } from './dom';
import { refont, restart } from './flow';
import { faces, forget } from './font';
import { fontFile } from '../files';
import { hit, reface } from './paint';
win.hub = env.hub;
/** 窗口变了大小（转屏、电脑上拖窗口）：整页重排。要抢在别人前头，他们一听见就来量新尺寸 */ env.hub.addEventListener('resize', restart, true);
/** 界面的根，铺满窗口 */
export const ui = new HTMLElement('div'); ui.setAttribute('id', 'ui'); ui.style.cssText = 'position:absolute;inset:0;pointer-events:none'; body.append(ui);
const make = (t: string): El => (t === 'canvas' ? new CanvasEl() : t === 'img' ? new ImgEl() : t === 'input' ? new HTMLInputElement() : t === 'button' ? new HTMLButtonElement() : new HTMLElement(t));
export const document = {
  createElement: make, createTextNode: (s: string) => new Tx(s), createRange: range, getElementById: (id: string) => (id === 'ui' ? ui : null), body, documentElement: body, fonts: { add() { /* 装上就能用 */ }, load: () => Promise.resolve([]) /* 存贺卡前要等字体：两套都在包里，早装好了 */ }, elementFromPoint: hit,
  get activeElement() { return doc.activeElement; }, get hidden() { return env.document.hidden; }, addEventListener: env.document.addEventListener, removeEventListener: env.document.removeEventListener,
};
Object.defineProperty(env.document, 'activeElement', { get: () => doc.activeElement });
const media: Record<string, boolean> = { '(pointer: coarse)': !env.desk, '(any-pointer: fine)': env.desk };
export const matchMedia = (q: string) => ({ matches: media[q] ?? false, addEventListener() { /* 不会变 */ }, removeEventListener() { /* 不会变 */ } });
export const window = Object.create(env.window, { matchMedia: { value: matchMedia }, document: { value: document }, ...(env.desk ? {} : { /* 摇杆靠它知道有没有触摸事件 */ ontouchstart: { value: null } }) }) as typeof env.window & { matchMedia: typeof matchMedia };
export const getComputedStyle = (e: El) => ops.computed(e);
export const self = { origin: 'wx' };

/* ================= 盯尺寸 ================= */
type Cb = (l: { target: El }[]) => void; const eyes = new Set<ResizeObserver>();
export class ResizeObserver {
  private m = new Map<El, string>(); constructor(private f: Cb) { eyes.add(this); } observe(e: El) { this.m.set(e, ''); } unobserve(e: El) { this.m.delete(e); } disconnect() { this.m.clear(); }
  /** 谁变了就叫一声 */ look(): boolean { const l: { target: El }[] = []; for (const [e, was] of this.m) { const k = e.offsetWidth || e.offsetHeight ? e.w + ',' + e.h : was ? '0,0' : ''; if (k !== was) { this.m.set(e, k); l.push({ target: e }); } } if (l.length) try { this.f(l); } catch (x) { console.error(x); } return l.length > 0; }
}
/** 每帧画之前来一遍。回调里又改了尺寸的，再看几轮 */
export const look = () => { for (let n = 0; n < 4; n++) { let hit = false; for (const o of eyes) if (o.look()) hit = true; if (!hit) return; } };

/* ================= 字体 ================= */
const FILE: Record<string, string> = { KuaiLe: 'kuaile.ttf', WenKai: 'wenkai.ttf' };
export class FontFace {
  constructor(private family: string, _src: unknown, private o: { unicodeRange?: string } = {}) { /* 从包里读，地址用不上 */ }
  async load() { if (this.o.unicodeRange || faces[this.family].name) return this; const n = wx.loadFont(await fontFile(FILE[this.family])); if (!n) throw new Error('字体没装上 ' + this.family); faces[this.family].name = n; forget(); refont(); reface(); return this; }
}
export { El as Element, El as Node, Event, HTMLButtonElement, HTMLElement, HTMLInputElement, CanvasEl as HTMLCanvasElement, ImgEl as HTMLImageElement, ImgEl as Image };
