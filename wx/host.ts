/** src/core/host.ts 的小游戏版：贺卡走微信自带的图片面板（发给朋友、发朋友圈、存图都在里头，玩家自己选，不用要相册权限），分享走微信的转发 */
import { cardOf } from './dom/canvas';
import { desk } from './env';
import { at } from './files';
export interface ShareState { action: string; label: string; open: boolean; disabled?: string }
export type Saved = 'saved' | 'no' | 'fail';
export type Saver = (b: Blob, name: string) => Promise<Saved>;
/** 手机振一下：轻、中、重 */
export function buzz(k: 0 | 1 | 2) { try { (wx as unknown as { vibrateShort?: (o: object) => void }).vibrateShort?.({ type: ['light', 'medium', 'heavy'][k], fail: () => undefined }); } catch { /* 没有就算了 */ } }
/** 电脑上的微信振不了，设置里就不摆那个开关 */ export const canBuzz = () => !desk;
/** 是单独打开的，还是嵌在别的网页里 */ export const alone = () => true;

/** 贺卡画在显卡里：读回来，过一遍 2D 画布，导成 JPG。同一张只导一回 */
let made = { id: '', path: '' };
const file = (id: string) => new Promise<string>((ok, no) => {
  if (made.id === id) return ok(made.path); const c = cardOf(id); if (!c) return no(new Error('贺卡已经收走了'));
  const w = c.width, h = c.height, cv = wx.createCanvas() as unknown as HTMLCanvasElement & { toTempFilePath(o: object): void }; cv.width = w; cv.height = h; const g = cv.getContext('2d')!, d = g.createImageData(w, h); d.data.set(c.bytes(0, 0, w, h)); g.putImageData(d, 0, 0);
  const free = () => { cv.width = cv.height = 1; }; cv.toTempFilePath({ x: 0, y: 0, width: w, height: h, destWidth: w, destHeight: h, fileType: 'jpg', quality: 0.93, success: (r: { tempFilePath: string }) => { made = { id, path: r.tempFilePath }; free(); ok(r.tempFilePath); }, fail: (e: unknown) => { free(); no(e); } });
});
type Fail = (e: { errMsg?: string }) => void;
const api = wx as unknown as { showShareImageMenu?: (o: { path: string; success?: () => void; fail?: Fail }) => void; previewImage(o: { urls: string[]; success?: () => void; fail?: Fail }): void };
/** 先叫图片面板；老微信没有它，或者没弹出来，就全屏看图，长按一样能存、能转。
 *  面板关上以后，微信不告诉我们玩家到底存没存，所以不说“存好了”。
 *  从不回答 'fail'：那样界面会收走按钮、教人长按贺卡，那是网页里的办法，画在画布上的卡长按没有反应 */
const give: Saver = async (b) => {
  const sorry = (e: unknown): Saved => { console.warn('贺卡没给出去', e); try { wx.showToast({ title: '没存成，再点一次', icon: 'none' }); } catch { /* 说不上就算了 */ } return 'no'; }; let path = ''; try { path = await file((b as unknown as { id: string }).id); } catch (e) { return sorry(e); }
  const full = () => new Promise<Saved>((ok) => api.previewImage({ urls: [path], success: () => ok('no'), fail: (e) => ok(sorry(e)) })); if (!api.showShareImageMenu) return full();
  return new Promise((ok) => api.showShareImageMenu!({ path, success: () => ok('no'), fail: (e) => { if (/cancel/i.test(e?.errMsg ?? '')) ok('no'); else void full().then(ok); } }));
};
/** 面板还没弹出来就连点两下：第二下不算。万一微信不给回音，一秒半以后也放行 */
let busy: ReturnType<typeof setTimeout> | undefined;
const save: Saver = async (b, name) => { if (busy !== undefined) return 'no'; busy = setTimeout(() => { busy = undefined; }, 1500); try { return await give(b, name); } finally { clearTimeout(busy); busy = undefined; } };
export const getSaver = (): Promise<Saver | null> => Promise.resolve(save);

const CARD = { title: '羊气冲天：你走过的路，都是引线', imageUrl: at('share.jpg') };
/** 右上角“···”里的转发默认是灰的，要先打开 */
export function sharing() { try { wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] } as never); } catch { /* 老版本不认朋友圈那项 */ } wx.onShareAppMessage(() => CARD as never); try { wx.onShareTimeline?.(() => CARD as never); } catch { /* 只有安卓有 */ } }
export function bindShare(b: HTMLElement, show: (on: boolean) => void, _copied: () => void): Promise<void> { show(true); b.addEventListener('click', () => { try { wx.shareAppMessage(CARD); } catch (e) { console.warn('没转发出去', e); } }); return Promise.resolve(); }
