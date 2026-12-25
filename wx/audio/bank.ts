/** src/audio/bank.ts 的小游戏版。小游戏里没有 Worker，三百来件音色在主线程上现合成会卡住画面，
 *  所以打包前先按同一套配方烘好，压成几条 MP3（tools/wx_audio.mjs），进了游戏再解开、照着表切成一件一件。
 *  get() 的规矩不变：还没切好就返回 null，把它在的那条提到最前，这一声跳过。
 *  安卓上（thin.ts 那一档）再省一层：只留一个声道，压成十六位的整数放着，头一回用到才做成真的波形；两条之间歇一歇，不跟画面抢 */
import type { F32 } from '../../src/audio/dsp';
import { bytes, text } from '../files';
import { mode } from '../mode';
import { decode, sheet } from './nodes';
import { outline } from './thin';
export { nearest } from '../../src/audio/range';
export type { Pitched } from '../../src/audio/range';
/** 先后写在 sfx.json 里了，这里不用排 */ export const order = (_lite?: boolean): string[] => [];
export const names: string[] = [];

/** b 波形；env 每 1/20 秒的相对响度，满员时按它挑最轻的让位 */
export interface Tone { b: AudioBuffer; env: F32 }
/** 在哪一条、从第几个采样起、多长、乘回几倍、响度包络（开方压成 0~255）、包络的最大值 */
type Spot = [number, number, number, number, number[], number];
interface Table { strips: { f: string; sr: number; n: number }[]; tones: Record<string, Spot> }
/** 每条开头埋着三个单采样的脉冲，秒 */ const MARKS = [0.1, 0.15, 0.23];
const nap = (ms: number) => new Promise<void>((f) => setTimeout(f, ms));
/** 载入的时候先别解声音，跟贴图、网格挤在一起内存会冒尖。main.ts 进了标题再放行 */ let gate: Promise<void> = Promise.resolve(), lift = () => undefined as void;
export const wait = () => { gate = new Promise<void>((f) => (lift = f)); }; export const go = () => lift();
/** 正在解吗；开始解、解完了叫谁一声。黑匣子要记 */ export const work = { on: false, begin() { /* 等 main.ts 来填 */ }, over() { /* 同上 */ } };
/** 省着放的一件 */
class Folded implements Tone {
  private made: AudioBuffer | null = null; constructor(private raw: Int16Array | null, private sr: number, private mul: number, readonly env: F32) {}
  get b() { if (this.made) return this.made; const r = this.raw!, x = new Float32Array(r.length), k = this.mul / 32767; for (let i = 0; i < r.length; i++) x[i] = r[i] * k; const b = sheet([x as F32], this.sr); this.made = b; this.raw = null; outline(b, this.env); return b; }
}

export class Bank {
  private done = new Map<string, Tone>(); private wait = new Map<string, ((v: Tone) => void)[]>(); private end: (() => void)[] = []; private table: Table | null = null; /** 还没解的条，头一个先解 */ private q: number[] = []; private busy = false;
  mode: '' | 'worker' | 'main' = ''; /** 解码和切开累计花了多久（毫秒） */ cost = 0; /** 占多少兆 */ mem = 0; readonly names = names;
  constructor(readonly sr = 48000) {}
  get left() { return this.table && this.busy ? Object.keys(this.table.tones).length - this.done.size : 0; }
  has(n: string) { return this.done.has(n); }
  get(n: string): Tone | null { const v = this.done.get(n); if (v) return v; this.rush(n); return null; }
  /** 做好了叫我；已经有了就当场叫 */
  when(n: string, f: (v: Tone) => void) { const v = this.done.get(n); if (v) return f(v); const l = this.wait.get(n); if (l) l.push(f); else this.wait.set(n, [f]); this.rush(n); }
  /** 全部做好（解不开的那条算放弃） */
  get ready(): Promise<void> { return this.busy || !this.mode ? new Promise((f) => this.end.push(f)) : Promise.resolve(); }
  private rush(n: string) { const i = this.table?.tones[n]?.[0]; if (i !== undefined && this.q.includes(i) && this.q[0] !== i) this.q = [i, ...this.q.filter((x) => x !== i)]; }

  start(_list: string[] = []) { if (this.mode) return; this.mode = 'main'; this.busy = true; void this.run(); }
  private async run() {
    await gate; try { this.table = JSON.parse(await text('sfx.json')) as Table; } catch (e) { console.warn('音色表没读到，这回没有音效', e); }
    const T = this.table, bad = new Map<number, number>(); if (T) { for (const n in T.tones) if (!this.q.includes(T.tones[n][0])) this.q.push(T.tones[n][0]); for (const n of this.wait.keys()) this.rush(n); }
    if (T) { work.on = true; work.begin(); }
    // 一条一条来：同时解开几条，内存会冒个尖
    for (let i = this.q.shift(); T && i !== undefined; i = this.q.shift()) { const t = performance.now(); try { const b = await decode(await bytes(T.strips[i].f)); if (mode.sound === 1) await this.fold(T, i, b); else this.cut(T, i, b, t); } catch (e) { const n = (bad.get(i) ?? 0) + 1; bad.set(i, n); console.warn('音色没解开：' + T.strips[i].f, e); if (n < 3) { this.q.push(i); await nap(1000 * n); } } await nap(mode.sound === 1 ? 120 : 0); }
    this.busy = work.on = false; for (const f of this.end.splice(0)) f(); work.over();
  }
  /** 解码器有的把开头那点编码延迟裁掉，有的不裁，还会换成设备自己的采样率：先找到三个脉冲，再照表切 */
  private seek(ch: Float32Array[], rate: number) { let off = 0, top = -1; for (let o = Math.round(-0.01 * rate); o < 0.09 * rate; o++) { let s = 0; for (const m of MARKS) for (const c of ch) s += Math.abs(c[Math.round(m * rate) + o] ?? 0); if (s > top) { top = s; off = o; } } if (top < 0.5 * ch.length) throw new Error('没找到定位脉冲'); return off; }
  private keep(n: string, v: Tone, mb: number) { this.done.set(n, v); this.mem += mb; const l = this.wait.get(n); this.wait.delete(n); if (l) for (const f of l) try { f(v); } catch (e) { console.warn(e); } }
  /** 省着放：左边那个声道，十六位整数。切几件歇一下，不卡画面 */
  private async fold(T: Table, i: number, b: AudioBuffer) {
    const rate = b.sampleRate, k = rate / T.strips[i].sr, c = b.getChannelData(0), off = this.seek([c], rate), F = Math.round(0.02 * rate); let t = performance.now();
    for (const n in T.tones) {
      const [at, from, len, mul, env, most] = T.tones[n]; if (at !== i || this.done.has(n)) continue; const a = Math.round(from * k) + off, m = Math.round(len * k), x = new Int16Array(m), seam = n.startsWith('l_');
      for (let j = 0; j < m; j++) { let v = c[a + j] ?? 0; if (seam && j < F) v = (v * j + (c[a + m + j] ?? 0) * (F - j)) / F; x[j] = v >= 1 ? 32767 : v <= -1 ? -32767 : Math.round(v * 32767); }
      this.keep(n, new Folded(x, rate, mul, Float32Array.from(env, (e) => (e / 255) ** 2 * most) as F32), (m * 2) / 1048576); const d = performance.now() - t; if (d > 6) { this.cost += d; await nap(8); t = performance.now(); }
    }
    this.cost += performance.now() - t;
  }
  private cut(T: Table, i: number, b: AudioBuffer, t0: number) {
    const S = T.strips[i], rate = b.sampleRate, k = rate / S.sr, ch = Array.from({ length: Math.min(S.n, b.numberOfChannels) }, (_, c) => b.getChannelData(c)), off = this.seek(ch, rate);
    for (const n in T.tones) {
      const [at, from, len, mul, env, most] = T.tones[n]; if (at !== i || this.done.has(n)) continue; const a = Math.round(from * k) + off, m = Math.round(len * k), out = ch.map((c) => { const x = new Float32Array(m); x.set(c.subarray(a, a + m)); /* 首尾相接的：条里在它后面多录了一段自己的开头，拿来跟真开头搭 20 毫秒，压缩的误差就不会在接缝上咔一下 */ if (n.startsWith('l_')) for (let j = 0, F = Math.round(0.02 * rate); j < F; j++) x[j] = (x[j] * j + c[a + m + j] * (F - j)) / F; if (mul !== 1) for (let j = 0; j < m; j++) x[j] *= mul; return x as F32; });
      this.keep(n, { b: sheet(out, rate), env: Float32Array.from(env, (e) => (e / 255) ** 2 * most) as F32 }, (out.length * m * 4) / 1048576);
    }
    this.cost += performance.now() - t0;
  }
}
