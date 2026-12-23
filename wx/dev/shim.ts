/** 只给界面自测页（dev/ui.ts）用的几样网页接口 */
const q = wx.getLaunchOptionsSync().query as Record<string, string>;
export const location = { search: q };
export class URLSearchParams { constructor(private m: Record<string, string>) {} get(k: string) { return this.m[k] ?? null; } has(k: string) { return k in this.m; } }
export const fetch = () => Promise.reject(new Error('没有网络'));
