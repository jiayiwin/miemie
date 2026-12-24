/** src/audio/bank.ts 的小游戏版。小游戏里没有 Worker，三百来件音色在主线程上现合成会卡住画面，
 *  所以打包前先按同一套配方烘好，压成几条 MP3（tools/wx_audio.mjs），进了游戏再解开、照着表切成一件一件。
 *  get() 的规矩不变：还没切好就返回 null，把它在的那条提到最前，这一声跳过 */
import type { F32 } from '../../src/audio/dsp';
import { platform } from '../env';
import { bytes, text } from '../files';
import { decode, sheet } from './nodes';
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
    try { this.table = JSON.parse(await text('sfx.json')) as Table; } catch (e) { console.warn('音色表没读到，这回没有音效', e); }
    const T = this.table, bad = new Map<number, number>(); if (T) { for (const n in T.tones) if (!this.q.includes(T.tones[n][0])) this.q.push(T.tones[n][0]); for (const n of this.wait.keys()) this.rush(n); }
    // 一条一条来：同时解开几条，内存会冒个尖
    for (let i = this.q.shift(); T && i !== undefined; i = this.q.shift()) { const t = performance.now(); try { this.cut(T, i, await decode(await bytes(T.strips[i].f)), t); } catch (e) { const n = (bad.get(i) ?? 0) + 1; bad.set(i, n); console.warn('音色没解开：' + T.strips[i].f, e); if (n < 3) { this.q.push(i); await nap(1000 * n); } } await nap(platform === 'android' ? 120 : 0); }
    this.busy = false; for (const f of this.end.splice(0)) f();
  }
  /** 解码器有的把开头那点编码延迟裁掉，有的不裁，还会换成设备自己的采样率：先找到三个脉冲，再照表切 */
  private cut(T: Table, i: number, b: AudioBuffer, t0: number) {
    const S = T.strips[i], rate = b.sampleRate, k = rate / S.sr, ch = Array.from({ length: Math.min(S.n, b.numberOfChannels) }, (_, c) => b.getChannelData(c)); let off = 0, top = -1;
    for (let o = Math.round(-0.01 * rate); o < 0.09 * rate; o++) { let s = 0; for (const m of MARKS) for (const c of ch) s += Math.abs(c[Math.round(m * rate) + o] ?? 0); if (s > top) { top = s; off = o; } } if (top < 0.5 * ch.length) throw new Error('没找到定位脉冲');
    for (const n in T.tones) {
      const [at, from, len, mul, env, most] = T.tones[n]; if (at !== i || this.done.has(n)) continue; const a = Math.round(from * k) + off, m = Math.round(len * k), out = ch.map((c) => { const x = new Float32Array(m); x.set(c.subarray(a, a + m)); /* 首尾相接的：条里在它后面多录了一段自己的开头，拿来跟真开头搭 20 毫秒，压缩的误差就不会在接缝上咔一下 */ if (n.startsWith('l_')) for (let j = 0, F = Math.round(0.02 * rate); j < F; j++) x[j] = (x[j] * j + c[a + m + j] * (F - j)) / F; if (mul !== 1) for (let j = 0; j < m; j++) x[j] *= mul; return x as F32; });
      const v: Tone = { b: sheet(platform === 'android' ? [out[0]] : out, rate), env: Float32Array.from(env, (e) => (e / 255) ** 2 * most) as F32 }; this.done.set(n, v); this.mem += ((platform === 'android' ? 1 : out.length) * m * 4) / 1048576; const l = this.wait.get(n); this.wait.delete(n); if (l) for (const f of l) try { f(v); } catch (e) { console.warn(e); }
    }
    this.cost += performance.now() - t0;
  }
}
