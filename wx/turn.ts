/** src/core/turn.ts 的小游戏版。转屏由微信来做（wx.setDeviceOrientation），画面坐标就是屏幕坐标，不用自己换算 */
import { desk, hub, now, turned, win } from './env';
export const turn = { on: false };
const subs: (() => void)[] = []; /** 转过来、转回去以后 */ export const onTurn = (f: () => void) => { subs.push(f); };
export const spot = (x: number, y: number): [number, number] => [x, y];
export const size = (): [number, number] => [win.w, win.h];
export const part = (x: number, y: number): [number, number] => [x / win.w, y / win.h];
export const shift = (dx: number, dy: number): [number, number] => [dx, dy];
/** 一点在某个部件上，横着走了几分之几 */
export const along = (e: { getBoundingClientRect(): { left: number; width: number } }, x: number, _y: number) => { const r = e.getBoundingClientRect(); return (x - r.left) / (r.width || 1); };
export const widthOf = (r: { width: number }) => r.width;
/** 输入框点一下就聚焦，键盘由 dom/input.ts 叫出来 */
export function writable() { /* 微信的键盘是盖在画面上的，画面不用转 */ }
/** 正在处理的这个 click 是连点的第二下 */ export let twice = false; export const again = (v: boolean) => { twice = v; };
export function guard() { /* 连点的规矩在 dom/input.ts */ }
/** 画面刚转过，手指底下已经换了东西：这半秒里的点按不算，不然连点“竖屏”会点进工坊 */
let flip = -1e3, lying = win.w > win.h; export const moving = () => now() - flip < 450;
/** 玩家刚选的方向。真看见画面转过去了才记住：万一哪台手机转不好，下回打开还是好好的竖屏，不会一直坏着 */ let asked: boolean | null = null; const KEY = 'baang.wide';
hub.addEventListener('resize', () => { const l = win.w > win.h; if (l === lying) return; lying = l; flip = now(); if (l === asked) try { wx.setStorageSync(KEY, l ? '1' : '0'); } catch { /* 下回再选 */ } asked = null; for (const f of subs) f(); });

type Way = 'portrait' | 'landscape';
const api = wx as unknown as { setDeviceOrientation?: (o: { value: Way; success?: () => void; fail?: (e: unknown) => void }) => void };
/** 这里只管叫它转，转过去以后的尺寸由 env.ts 去量 */
export function wide(on: boolean): Promise<void> { return new Promise((ok) => { if (!api.setDeviceOrientation || moving()) return ok(); flip = now(); asked = on; api.setDeviceOrientation({ value: on ? 'landscape' : 'portrait', success: () => { turned(on); ok(); }, fail: () => { asked = null; ok(); } }); }); }
export const offer = (): 'wide' | 'tall' | '' => (desk || !api.setDeviceOrientation ? '' : win.w > win.h ? 'tall' : 'wide');
/** 上回选了横屏，这回一开始就横过来 */
export function recall() { let on = false; try { on = wx.getStorageSync(KEY) === '1'; } catch { /* 当没选过 */ } if (on && win.h > win.w) void wide(true); }
