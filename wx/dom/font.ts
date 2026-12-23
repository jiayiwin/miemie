/** 字体：微信里叫什么名字、上下各占多高、每个字多宽。高度照字体文件里的数写死，不问系统，各家手机排出来就都一样 */
export interface Face { /** 微信给的名字，没装上之前是空的 */ name: string; up: number; down: number }
export const faces: Record<string, Face> = { KuaiLe: { name: '', up: 0.88, down: 0.12 }, /* 版式是照着电脑上的 Chrome 调的，用它认的那组数 */ WenKai: { name: '', up: 1.032, down: 0.285 } };
const SYS: Face = { name: 'sans-serif', up: 1.06, down: 0.26 };
/** 界面样式里写的一串字体名，头一个是我们自己的 */
const pick = (ff: string): Face => { const k = ff.split(',')[0].trim().replace(/["']/g, ''); return faces[k] ?? SYS; };
/** 换成画布认的写法。自己的字体没收的字，由系统的补上 */
export const family = (ff: string) => { const f = pick(ff); return f === SYS || !f.name ? 'sans-serif' : f.name + ', sans-serif'; };
export const canvasFont = (px: number, ff: string) => `${+px.toFixed(3)}px ${family(ff)}`;
/** 把画布的 font 字符串里的字体名换掉（界面代码自己写的那些） */
export const remap = (font: string) => { const m = /^(.*?)([\d.]+)px\s+(.+)$/.exec(font.trim()); return m ? `${m[1]}${m[2]}px ${family(m[3])}` : font; };
/** 上下各占几个整像素，跟浏览器一样取整 */
export const upDown = (fs: number, ff: string): [number, number] => { const f = pick(ff); return [Math.round(f.up * fs), Math.round(f.down * fs)]; };

let ruler: { font: string; measureText(s: string): { width: number } } | null = null; const wide = new Map<string, Map<string, number>>();
/** 量字用的那块小画布，由 canvas.ts 给 */
export const setRuler = (c: { font: string; measureText(s: string): { width: number } }) => { ruler = c; };
/** 一个字占多宽，单位是字号 */
export function adv(ff: string, ch: string): number {
  const f = family(ff); let m = wide.get(f); if (!m) wide.set(f, (m = new Map())); let w = m.get(ch); if (w === undefined) { ruler!.font = '100px ' + f; w = ruler!.measureText(ch).width / 100; m.set(ch, w); } return w;
}
export const textW = (s: string, fs: number, ff: string, ls = 0) => { let w = 0; for (const c of s) w += adv(ff, c) * fs + ls; return w; };
/** 装上新字体以后，量过的都不算数 */
export const forget = () => wide.clear();
