/** 读包里的文件。大块数据用 brotli 压着放，微信自己解（wx 的 readCompressedFile），比在脚本里解快得多 */
const fs = wx.getFileSystemManager();
/** 哪些文件在哪个分包里，打包时填（tools/build_wx.mjs）；没写的都在主包的 data/ */
declare const WX_PACKS: Record<string, string[]>;
const home: Record<string, string> = {}; for (const p in WX_PACKS) for (const n of WX_PACKS[p]) home[n] = p;
export const at = (name: string) => (home[name] ?? 'data') + '/' + name;

/* ================= 分包 ================= */
/** 每个分包一道门：谁要读里头的文件，就在门口等；什么时候下、下不来怎么办，由 main.ts 说了算 */
const gates: Record<string, { p: Promise<void>; open: () => void; on: boolean }> = {}; for (const p in WX_PACKS) { let open!: () => void; const w = new Promise<void>((f) => { open = f; }); gates[p] = { p: w, open, on: false }; }
const sleep = (ms: number) => new Promise<void>((f) => setTimeout(f, ms));
const once = (p: string, on?: (k: number) => void) => new Promise<void>((ok, no) => { const t = wx.loadSubpackage({ name: p, success: () => ok(), fail: (e: unknown) => no(e) } as never) as unknown as { onProgressUpdate?: (f: (r: { progress: number }) => void) => void } | undefined; if (on) t?.onProgressUpdate?.((r) => on(Math.min(1, (r.progress || 0) / 100))); });
/** 下一个分包，下过的微信自己留着，再叫马上就好。
 *  must：没它开不了局，连着三次不成就问玩家；不是必须的（声音）就隔一阵自己再试，不打扰人 */
export function fetchPack(p: string, must = false, on?: (k: number) => void): Promise<void> {
  const g = gates[p]; if (!g) return Promise.resolve(); if (g.on) return g.p; g.on = true;
  void (async () => { for (let n = 1; ; n++) try { await once(p, on); g.open(); return; } catch (e) { console.warn('分包没下来', p, (e as { errMsg?: string })?.errMsg ?? e); if (!must) await sleep(Math.min(60, 4 * n) * 1000); else if (n % 3) await sleep(800 * (n % 3)); else await new Promise<void>((ok) => wx.showModal({ title: '毛线断了一截', content: '网络断了一下，游戏还没下完。', showCancel: false, confirmText: '接着下', complete: () => ok() })); } })();
  return g.p;
}
/** 读一个文件之前，先等它的分包到 */ const need = (name: string): Promise<void> => (home[name] ? gates[home[name]].p : Promise.resolve());

const why = (n: string, e: unknown) => new Error(n + ' 没读到：' + ((e as { errMsg?: string })?.errMsg ?? String(e)));
/** 有的接口自己会读文件，只要个路径（微信自带的播放器）：等分包到了再给 */
export const where = async (name: string): Promise<string> => { await need(name); return at(name); };
export const text = async (name: string): Promise<string> => { await need(name); return new Promise((ok, no) => fs.readFile({ filePath: at(name), encoding: 'utf8', success: (r) => ok(r.data as string), fail: (e) => no(why(name, e)) })); };
export const bytes = async (name: string): Promise<ArrayBuffer> => { await need(name); return new Promise((ok, no) => {
  const fail = (e: unknown) => no(why(name, e)), done = (r: { data: string | ArrayBuffer }) => ok(r.data as ArrayBuffer);
  if (name.endsWith('.br')) fs.readCompressedFile({ filePath: at(name), compressionAlgorithm: 'br', success: done, fail }); else fs.readFile({ filePath: at(name), success: done, fail });
}); };
export type Pic = HTMLImageElement;
/** 同一个文件同时要两回，排着解，不让两个图片对象一起读它 */ const lanes = new Map<string, Promise<unknown>>();
export const image = async (name: string): Promise<Pic> => { await need(name); const last = lanes.get(name), mine = load(name, last), done = () => { if (lanes.get(name) === mine) lanes.delete(name); }; lanes.set(name, mine); mine.then(done, done); return mine; };
const load = async (name: string, last?: Promise<unknown>): Promise<Pic> => { await last?.catch(() => undefined); return new Promise((ok, no) => { const i = wx.createImage(); i.onload = () => ok(i as unknown as Pic); i.onerror = (e: unknown) => no(why(name, e)); i.src = at(name); }); };
/** 共用代码里的 createImageBitmap(文件)：小游戏里“文件”只是个名字（见 assets.ts 的 getFile），图片直接按名字读 */
export const createImageBitmap = (f: { name: string }) => image(f.name);
/** 用完的大图让微信早点收走 */
export const drop = (i: Pic) => { try { i.onload = i.onerror = null; i.src = ''; } catch { /* 不让清就等它自己收 */ } };

/** 一包二进制：开头是目录（JSON），后面各段连着放 */
export function unpack(b: ArrayBuffer): { head: Record<string, unknown>; part: Record<string, Uint8Array<ArrayBuffer>> } {
  const n = new DataView(b).getUint32(0, true), raw = new Uint8Array(b, 4, n); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(raw[i]); const head = JSON.parse(decodeURIComponent(escape(s))) as Record<string, unknown> & { parts: [string, number][] };
  const part: Record<string, Uint8Array<ArrayBuffer>> = {}; let o = 4 + n; for (const [k, len] of head.parts) { part[k] = new Uint8Array(b, o, len); o += len; } return { head, part };
}
/** 字体：包里压着放，解开写到用户目录，微信才认 */
export async function fontFile(name: string): Promise<string> { const p = wx.env.USER_DATA_PATH + '/' + name; const d = await bytes(name + '.br'); await new Promise<void>((ok, no) => fs.writeFile({ filePath: p, data: d, success: () => ok(), fail: (e) => no(why(name, e)) })); return p; }
