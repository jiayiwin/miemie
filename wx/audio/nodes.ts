/** src/audio/nodes.ts 的小游戏版：同样的名字，里头只用小游戏有的节点。
 *  没有卷积器、立体声声像、离线渲染；connect() 不一定把目标还回来，所以不能一串连着写 */
import type { F32 } from '../../src/audio/dsp';
import { platform } from '../env';
import { mode } from '../mode';
import { at, calm, fold, type Line, type Todo } from './line';
import { MOST, Thin, type Real } from './thin';

/** 一头进、一头出，中间怎么接各家不一样 */
export interface Path { in: AudioNode; out: AudioNode }
export interface Limit { th: number; knee: number; ratio: number }
/** 小游戏允许的最大播放速度 */
export const FAST = 2;
/** 余音是延迟线搭的，不费事，两处空间都开 */
export const CHEAP = true;
/** 同时最多几声 */
export const most = (_lite: boolean): number => (mode.sound === 1 ? MOST : 28);
/** 压缩器自带的补偿增益，Chrome 里量的 */ const UP = 1.42569;
let current: AudioContext | null = null, can: boolean | null = null;
/** 这个环境有没有 WebAudio。鸿蒙版微信还没有：可能没这个名字，也可能有名字、一叫就错，所以真开一个试试。这一档不许用音效的，当它没有 */
export const able = (): boolean => { if (!mode.sound) return false; if (can === null) try { const c = typeof wx.createWebAudioContext === 'function' ? open() : null; can = !!c && [c.createGain, c.createBufferSource, c.decodeAudioData].every((f) => typeof f === 'function'); } catch (e) { can = false; console.warn('没有 WebAudio', e); } return can; };
/** 现在用的那层薄的，黑匣子要看它的数 */ export const thin = (): Thin | null => (current instanceof Thin ? current : null);
/** 打开全局唯一的小游戏音频上下文。安卓上外面包一层薄的（见 thin.ts）；别的平台直接用，并补齐缺失的 AudioParam 自动化方法 */
export function open(): AudioContext {
  if (current) return current; const c = wx.createWebAudioContext();
  if (mode.sound === 1) return (current = new Thin(c as unknown as Real, UP) as unknown as AudioContext); current = c as unknown as AudioContext; grease(current);
  return current;
}
/** 关掉并忘掉当前上下文 */
export function shut(c: AudioContext): void { if (current === c) current = null; try { const r = (c as unknown as { close?: () => unknown }).close?.(); if (r && typeof (r as Promise<unknown>).catch === 'function') void (r as Promise<unknown>).catch(() => undefined); } catch { /* 关不掉就算了 */ } }
/** 还没解锁就切出去过一回：旧的那个多半已经哑了，忘掉它，下回 open 是新的。不去关它，正在解的音色还用得着 */
export const forget = () => { current = null; };
/** 左右声像 -1~1，旧设备没有 Panner 时退回单位增益 */
export function pan(c: BaseAudioContext, v: number): AudioNode | null {
  const x = c as unknown as { createPanner?: () => PannerNode }; if (platform === 'android' || !x.createPanner) return null;
  const p = x.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.rolloffFactor = 0; const a = v * Math.PI / 2, px = Math.sin(a), pz = -Math.cos(a);
  try { if (p.positionX) { p.positionX.value = px; p.positionY.value = 0; p.positionZ.value = pz; } else p.setPosition(px, 0, pz); } catch { try { p.setPosition(px, 0, pz); } catch { /* 位置属性坏了就保持默认 */ } }
  return p;
}
const G = (c: BaseAudioContext, v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
/** 一条梳状：延迟 → 低通 → 出，低通后面乘 fb 再送回去。每绕一圈暗一点、轻一点，就是余音 */
const comb = (c: BaseAudioContext, from: AudioNode, delay: number, cutoff: number, fb: number): AudioNode => {
  const d = c.createDelay(0.2), f = c.createBiquadFilter(), g = G(c, fb); d.delayTime.value = delay; f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = -3;
  from.connect(d); d.connect(f); f.connect(g); g.connect(d); return f;
};
/** 一级全通：不改响度，只把梳状一格一格的回声打散。出口 = -0.6 × 进来的 + 0.64 × 绕圈的。
 *  常见的那种接法要从圈里的两处取声，而有的实现会给回路多垫 128 个采样，两处一错开就会响出六分贝；这样只从延迟后面取一处，垫不垫都一样响 */
const allpass = (c: BaseAudioContext, from: AudioNode, delay: number): AudioNode => {
  const d = c.createDelay(0.05), back = G(c, 0.6), wet = G(c, 0.64), dry = G(c, -0.6), out = G(c); d.delayTime.value = delay;
  from.connect(d); d.connect(back); back.connect(d); d.connect(wet); wet.connect(out); from.connect(dry); dry.connect(out); return out;
};
/** 四条梳状的延迟和各自的反馈、低通、预延迟、出口增益。照 recipes.ts 里 ir_room、ir_city 两条脉冲配的：
 *  余音长度（半秒、2.4 秒）、总能量、每 0.1 秒的响度都对过，差不到 3 分贝 */
const ROOMS = {
  room: { d: [0.0297, 0.0371, 0.0411, 0.0437], g: [0.6732, 0.61, 0.5783, 0.5586], lp: 4200, pre: 0.006, out: 1.3593 },
  city: { d: [0.0713, 0.0839, 0.0977, 0.1093], g: [0.8263, 0.7989, 0.7699, 0.7464], lp: 2300, pre: 0.012, out: 1.5053 },
};
/** 一处空间的余音。小游戏没有卷积器，用延迟线搭 */
export function space(c: BaseAudioContext, kind: 'room' | 'city', _pulse: (n: string, f: (b: AudioBuffer) => void) => void): Path {
  const x = c as unknown as { createDelay?: unknown; createChannelMerger?: unknown }; if (platform === 'android' || !x.createDelay || !x.createChannelMerger) return { in: G(c), out: G(c) }; // 安卓端跳过延迟反馈混响，避免原生崩溃
  const R = ROOMS[kind], input = G(c), pre = c.createDelay(0.1), m = c.createChannelMerger(2), out = G(c, R.out); try { input.channelCount = 1; input.channelCountMode = 'explicit'; } catch { /* 不让设就按它自己的来 */ }
  pre.delayTime.value = R.pre; input.connect(pre); const L = G(c), r = G(c); R.d.forEach((d, i) => { comb(c, pre, d, R.lp, R.g[i]).connect(i % 2 ? r : L); });
  allpass(c, allpass(c, L, 0.005), 0.0031).connect(m, 0, 0); allpass(c, allpass(c, r, 0.0056), 0.0037).connect(m, 0, 1); m.connect(out); return { in: input, out };
}
/** 纯计算的波形装入小游戏 AudioBuffer，保留所有声道 */
export function sheet(ch: F32[], sr: number): AudioBuffer { const b = open().createBuffer(ch.length, ch[0].length, sr); const x = b as unknown as { copyToChannel?: (v: Float32Array, i: number, from: number) => void; getChannelData: (i: number) => Float32Array }; ch.forEach((v, i) => x.copyToChannel ? x.copyToChannel(v, i, 0) : x.getChannelData(i).set(v)); return b; }
/** 正在解的原始数据。解码在微信自己的线程上做，它有没有另拷一份、替我们留着，没人说得准：有回音以前别让系统收走 */ const hold = new Set<ArrayBuffer>();
/** 把回调式 decodeAudioData 包成 Promise。听说有的手机既不说成也不说不成：二十秒没回音就当没成，外面会再试；整首的曲子大，多等一会儿。
 *  有了回音，闹钟一定要撤：老一点的引擎里，没响的闹钟会把解好的整条波形一直扣在内存里 */
export const decode = (raw: ArrayBuffer): Promise<AudioBuffer> => new Promise((yes, bad) => { hold.add(raw); const z = setTimeout(() => bad(new Error('解码没有回音')), 20000 + raw.byteLength / 80), ok = (x: AudioBuffer) => { hold.delete(raw); clearTimeout(z); yes(x); }, no = (e: unknown) => { hold.delete(raw); clearTimeout(z); bad(e); }; const c = open() as unknown as { decodeAudioData: (b: ArrayBuffer, yes: (x: AudioBuffer) => void, fail?: (e: unknown) => void) => unknown }; try { const r = c.decodeAudioData(raw, ok, no); if (r && typeof (r as Promise<AudioBuffer>).then === 'function') void (r as Promise<AudioBuffer>).then(ok, no); } catch (e) { no(e); } });
/** 小游戏没有离线测量，沿用 Chrome 量得的同一条压缩器补偿 */
export const makeup = (_l: Limit): Promise<number> => Promise.resolve(UP);

/* ───────── 音量包络的退路 ───────── */
const NEED = ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues'];
/** 排着的事都记在这儿。上下文会整个换掉（切出去再回来），方法却是补在公用的原型上、只补一回，所以钟要看 live 的，不能认死第一个 */
const all = new Map<AudioParam, Line>(); let timer: ReturnType<typeof setInterval> | null = null, live: BaseAudioContext;
/** 官方文档里 AudioParam 只有 value 能写，排自动化的那六个方法没写有没有。真机上多半有；缺了就自己照时间表每 10 毫秒改一次 value */
export function grease(c: BaseAudioContext): void {
  live = c; all.clear();
  const g = c.createGain().gain, proto = Object.getPrototypeOf(g) as object, has = g as unknown as Record<string, unknown>; if (NEED.every((n) => typeof has[n] === 'function')) return;
  const step = () => { const t = live.currentTime; for (const [p, s] of all) { try { p.value = fold(s, t); } catch { all.delete(p); continue; } if (calm(s, t)) all.delete(p); } if (!all.size && timer) { clearInterval(timer); timer = null; } };
  const put = (p: AudioParam, e: Todo) => { let s = all.get(p); if (!s) all.set(p, (s = { q: [], v: p.value, from: live.currentTime, near: null })); let i = s.q.length; while (i && s.q[i - 1].t > e.t) i--; s.q.splice(i, 0, e); timer ??= setInterval(step, 10); };
  const M: Record<string, (p: AudioParam, a: never[]) => void> = {
    setValueAtTime: (p, [v, t]) => put(p, { k: 'set', v, t, d: 0 }), linearRampToValueAtTime: (p, [v, t]) => put(p, { k: 'line', v, t, d: 0 }), exponentialRampToValueAtTime: (p, [v, t]) => put(p, { k: 'expo', v, t, d: 0 }),
    setTargetAtTime: (p, [v, t, d]) => put(p, { k: 'near', v, t, d: Math.max(1e-4, d) }), setValueCurveAtTime: (p, [a, t, d]) => put(p, { k: 'curve', v: 0, t, d, a }),
    cancelScheduledValues: (p, [t]) => { const s = all.get(p); if (!s) return; const n = live.currentTime, v = at(s, n), cut = s.q.some((e) => e.t >= t || (e.k === 'curve' && e.t + e.d > t)); if (!cut) return; s.q = s.q.filter((e) => e.t < t && !(e.k === 'curve' && e.t + e.d > t)); /* 正走着的被砍掉了，就停在此刻 */ if (!s.q.length && !s.near) { s.v = v; s.from = n; s.q = [{ k: 'set', v, t: n, d: 0 }]; } },
  };
  for (const n of NEED) try { Object.defineProperty(proto, n, { configurable: true, value(this: AudioParam, ...a: never[]) { M[n](this, a); return this; } }); } catch { /* 不让改就算了：音量会是一下子变的，不影响玩 */ }
}
