/** 外面那层壳给的能力：存文件、分享。claude.ai 里走平台接口；单独打开时存文件用浏览器自带的下载；都没有就返回 null，界面把按钮藏起来 */
interface Downloads { save(o: { filename: string; data: Blob }): Promise<{ status: string }> }
export interface ShareState { action: string; label: string; open: boolean; disabled?: string }
interface Ui { share(o: { at?: HTMLElement; change(s: ShareState | null): void }): Promise<{ set(p: { open: boolean }): Promise<void>; release(): void }> }
type Host = { use?: (n: string) => Promise<unknown> };

const use = async <T>(n: string): Promise<T | null> => { try { return ((await (window as unknown as { claude?: Host }).claude?.use?.(n)) as T) ?? null; } catch { return null; } };
/** 手机振一下：轻、中、重 */
export function buzz(k: 0 | 1 | 2) { try { if (matchMedia('(pointer: coarse)').matches) navigator.vibrate?.([9, 18, 34][k]); } catch { /* 不让振就算了 */ } }
/** 这台机器振不振得了（电脑和苹果的浏览器都不行）：振不了，设置里就不摆那个开关 */
export const canBuzz = () => { try { return matchMedia('(pointer: coarse)').matches && 'vibrate' in navigator; } catch { return false; } };
/** 是单独打开的，还是嵌在别的网页里 */
export const alone = () => { try { return window.top === window.self; } catch { return false; } };

/** 'saved' 存了；'no' 对方点了取消；'fail' 这里存不了，别再给按钮 */
export type Saved = 'saved' | 'no' | 'fail';
export type Saver = (b: Blob, name: string) => Promise<Saved>;

let saver: Promise<Saver | null> | null = null;
export function getSaver(): Promise<Saver | null> {
  return (saver ??= (async () => {
    const d = await use<Downloads>('downloads');
    if (d) return async (b, name) => { try { await d.save({ filename: name, data: b }); return 'saved'; } catch (e) { const c = (e as { code?: string })?.code; return c === 'declined' || c === 'rate_limited' ? 'no' : 'fail'; } };
    if (!alone()) return null; // 嵌在别人的页面里，下载多半会被拦
    return async (b, name) => { try { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); return 'saved'; } catch { return 'fail'; } };
  })());
}

/** 把一个按钮接成平台的“分享”。没有这项能力时按钮一直藏着；有的访客按下去只是复制链接，复制好了叫一声 copied */
export async function bindShare(b: HTMLElement, show: (on: boolean) => void, copied: () => void): Promise<void> {
  show(false); const ui = await use<Ui>('ui'); if (!ui) return;
  try { let s: ShareState | null = null; const c = await ui.share({ at: b, change: (x) => { s = x; show(!!x && !x.disabled && x.action !== 'export'); } }); b.addEventListener('click', () => { if (s) void c.set({ open: !s.open }).then(() => { if (s?.action === 'copy') copied(); }, () => undefined); }); } catch { show(false); }
}
