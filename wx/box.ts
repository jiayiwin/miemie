/** 黑匣子。
 *  小游戏整个消失的那种闪退，脚本来不及说一句话，真机上也没有地方看原因。所以一路走，一路把“正在做什么”写进本地存储；
 *  退到后台、好好收场时注明是自己走的。下回打开一看：上回还在前台就断了，那一步就是断的地方。
 *  记下来，并且换一种更省的跑法（mode.ts 的下一档）：最多断三回，总有一档撑得住。
 *  也可能是手机没电、被系统关掉，冤枉了它：往后连着三回都好好的，就往回升一档试试；还没站稳又断的，再也不升。
 *
 *  开发版、体验版会弹一张小牌子说断在哪儿，截个图就能拿来查；正式版不打扰玩家。
 *  建画布也可能出事，所以这个文件一读进来就开张，要排在 dom/gpu.ts 前头（main.ts 里先引它）。
 *  开发者工具里不算：点一下“编译”，上一趟就是硬生生断的 */
import { desk, life, now, platform } from './env';
import { app, LAST, mode, plan, TELL } from './mode';
/** 这一包的编号，打包时填 */ declare const WX_BUILD: string;

/** 一趟：从打开到离开 */
export interface Trip { /** 第几档 */ lv: number; /** 画质 */ q: number; /** 正在做什么 */ at: string; /** 开机第几秒走到这一步 */ t: number; /** 在前台跑着 */ on: boolean; /** 进过标题 */ in: boolean; /** 在前台一共待了几秒（走的时候才记） */ len: number; /** 内存告急几回 */ warn: number; /** 最后一条脚本报错 */ err: string }
interface Box { build: string; lv: number; /** 第几趟 */ n: number; trip: Trip | null; /** 断掉的那几趟，新的在前 */ falls: string[]; /** 断过以后，连着好好走完了几趟 */ good: number; /** 1 刚往回升过，还没站稳；2 没站稳又断，不再升 */ up: number }
const KEY = 'baang.box', BEAT = 'baang.beat';
const load = <T>(k: string): T | null => { try { const v: unknown = wx.getStorageSync(k); return v ? (JSON.parse(String(v)) as T) : null; } catch { return null; } };

const ask = (() => { try { return Math.floor(Number((wx.getLaunchOptionsSync().query as Record<string, string> | undefined)?.lv ?? NaN)); } catch { return NaN; } })();
/** 编译模式里写了 lv=几，就死守那一档 */ const fixed = ask >= 0 && ask <= LAST;
const env = (() => { try { return wx.getAccountInfoSync().miniProgram.envVersion as string; } catch { return 'release'; } })();
/** 自己人在试：开发版、体验版 */ export const trial = env === 'develop' || env === 'trial';
const live = !desk && platform !== 'devtools';

const box: Box = (() => { const b = load<Box>(KEY); return b && b.build === WX_BUILD && Array.isArray(b.falls) ? b : { build: WX_BUILD, lv: 0, n: 0, trip: null, falls: [], good: 0, up: 0 }; })();
const save = () => { try { wx.setStorageSync(KEY, JSON.stringify(box)); } catch { /* 记不下就算了 */ } };
/** 这一趟。收了场就是 null，往后什么都不记 */ let me: Trip | null = null, /** 上回是第几档 */ last = 0, /** 这一段从几时起在前台 */ since = 0;
const secs = () => Math.round(now() / 100) / 10, BACK = '，刚切回来';

/** 断了以后下回用第几档。没进标题就断，还没出过音效，直接换最省的画面；进去以后才断，先拿掉音效试试 */
const after = (t: Trip) => Math.min(LAST, Math.max(t.lv + 1, t.in ? 0 : 2));
const line = (t: Trip, info: string) => `${t.at}，第 ${Math.round(t.t)} 秒｜第 ${t.lv} 档（${TELL[t.lv]}）｜画质 ${t.q}${t.warn ? `｜内存告急 ${t.warn} 次` : ''}${info ? '｜' + info : ''}${t.err ? '｜报错：' + t.err : ''}`;
const down = (t: Trip, s: string, lv: number) => { box.falls = [s, ...box.falls].slice(0, 5); box.good = 0; if (fixed) return; if (box.up === 1) box.up = 2; box.lv = Math.min(LAST, Math.max(lv, after(t))); };
/** 上回好好玩了一阵才走的 */
const fine = () => { if ((!box.lv && !box.up) || box.up > 1 || ++box.good < 3) return; box.good = 0; if (box.up) box.up = 0; /* 升上来以后也站稳了 */ else { box.lv--; box.up = 1; } };

/** 上回断在哪儿，没断就是 null */
export const fell: string | null = (() => {
  const old = box.trip, near = load<{ b: string; n: number; s: string }>(BEAT); let why: string | null = null; last = box.lv;
  if (live) { if (old?.on) { why = line(old, near && near.b === WX_BUILD && near.n === box.n ? near.s : ''); down(old, why, 0); } else if (old?.in && old.len > 120 && !fixed) fine(); }
  box.n++; Object.assign(mode, plan(fixed ? ask : live ? box.lv : 0)); since = now(); box.trip = me = { lv: mode.lv, q: 1, at: '建画布', t: 0, on: true, in: false, len: 0, warn: 0, err: '' }; save();
  const say = (e: unknown) => { const m = typeof e === 'string' ? e : ((e as { message?: string })?.message ?? (e as { reason?: { message?: string } })?.reason?.message ?? String((e as { reason?: unknown })?.reason ?? e)); if (me) { me.err = m.replace(/\s+/g, ' ').slice(0, 160); save(); } };
  try { wx.onError?.(say as never); wx.onUnhandledRejection?.(say as never); wx.onMemoryWarning?.(() => { if (me) { me.warn++; save(); } }); } catch { /* 听不着就少记一样 */ }
  life.hide = () => { if (!me || !me.on) return; me.on = false; me.len += Math.round((now() - since) / 1000); save(); };
  life.show = () => { if (!me || me.on) return; since = now(); me.on = true; const at = me.at.replace(BACK, ''), to = at + BACK; me.at = to; save(); setTimeout(() => { if (me?.at === to) { me.at = at; save(); } }, 4000); };
  console.info(`[黑匣子] 包 ${WX_BUILD}，微信 ${app}，${platform}，第 ${box.n} 趟，第 ${mode.lv} 档（${TELL[mode.lv]}）` + (box.falls.length ? '\n以前断过：\n' + box.falls.join('\n') : '')); return why;
})();
/** 走到哪一步了：先落笔，再动手 */
export function step(at: string) { if (!me) return; me.at = at; me.t = secs(); save(); }
export function quality(q: number) { if (me && me.q !== q) { me.q = q; save(); } }
/** 进了标题：往后再断，就不是载入的事了 */ export function inside() { if (me) { me.in = true; save(); } }
/** 路上隔几秒记一回近况。不等它写完，免得卡画面 */
export function beat(s: string) { if (me) try { wx.setStorage({ key: BEAT, data: JSON.stringify({ b: WX_BUILD, n: box.n, s: `${Math.round(now() / 1000)} 秒时${s}` }) }); } catch { /* 下回再记 */ } }
/** 收场，这一趟不算断也不算好：要重开、没下载完、在后台被系统收走了画布 */ export function bye() { if (me) { box.trip = me = null; save(); } }
/** 没消失，但是画面坏了、没能进得去：下回也换省的。返回记下来的那句，自己人在试就给他看 */ export function broken(why: string): string { const t = me; if (!t) return ''; t.at = why; t.t = secs(); const s = line(t, ''); if (live) down(t, s, 2); bye(); return s; }
/** 自己人在试就说一声。返回 true：不换，还按上回那档跑 */
export function tell(): Promise<boolean> {
  return new Promise((ok) => wx.showModal({ title: '上回是突然断的', content: `断在：${fell}\n\n${fixed ? '编译模式里写死了' : '这回换成'}第 ${mode.lv} 档：${TELL[mode.lv]}。把这张图截下来，查原因用得上。`, confirmText: '知道了', cancelText: '不换', showCancel: !fixed && last !== mode.lv, success: (r) => ok(!!r.cancel), fail: () => ok(false) }));
}
/** 不换档，退回上回那档 */ export function back() { box.lv = last; Object.assign(mode, plan(last)); if (me) me.lv = mode.lv; save(); }
