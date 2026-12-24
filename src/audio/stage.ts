/** 舞台：分组总线、远近两个空间、发声名额。一声怎么响在这里，响什么、怎么编排在 sfx.ts。
 *  只依赖 BaseAudioContext，在线、离线共用；时间参数 t 都是上下文时间。 */
import { Rng, clamp } from '../core/math';
import { Bank, Pitched, nearest } from './bank';
import type { F32 } from './dsp';
import { CHEAP, FAST, pan, space } from './nodes';

/** cue = 终场三记重击专用，不跟着 sky 的音量自动化走 */
export type BusName = 'pick' | 'hit' | 'voice' | 'sky' | 'cue' | 'ui';
const BUS: BusName[] = ['pick', 'hit', 'voice', 'sky', 'cue', 'ui'];
export interface PlayO {
  g?: number; rate?: number; pan?: number; lp?: number; bus?: BusName; /** 响多久就收 */ dur?: number; /** 收尾用几秒 */ rel?: number;
  /** 0 点缀 … 9 雷打不动。满员时按“此刻多响 + 每级 6dB”排，最轻的让位 */ pri?: number; /** 渐入几秒 */ atk?: number; off?: number; loop?: boolean; /** 播放速率滑到多少倍、用几秒 */ glide?: [number, number];
}
/** 一个正在响（或已排好）的声音。n = 占几个名额，记在第 a~b 格；v、rate、off、env 用来估它此刻多响 */
export interface Live { s: AudioScheduledSourceNode; g: AudioParam; at: number; end: number; pri: number; bus: BusName; n: number; a: number; b: number; v: number; rate: number; off: number; env: F32 | null }
/** 名额按 1/20 秒一格记账，2048 格 = 往后排 102 秒，够装下整个终场 */
const HZ = 20, SLOTS = 2048;
/** 让位的那一声要 FADE 秒才收干净，这段时间新旧同在。同一刻最多让几路，真实路数就不会冒过上限太多 */
const TAILS = 5, FADE = 0.022;
const lin = (x: number) => 20 * Math.log10(x + 1e-5);
/** 停在当前值再接新的自动化（Firefox 没有 cancelAndHold，退回直接取消） */
export const hold = (p: AudioParam, t: number) => { const q = p as AudioParam & { cancelAndHoldAtTime?: (t: number) => void }; if (q.cancelAndHoldAtTime) q.cancelAndHoldAtTime(t); else p.cancelScheduledValues(t); };

export class Stage {
  readonly out: GainNode; readonly uiOut: GainNode; zoneNow = 0;
  protected bus = {} as Record<BusName, GainNode>; private toRoom = {} as Record<BusName, GainNode>; private toCity = {} as Record<BusName, GainNode>;
  protected live: Live[] = []; protected g = new Rng(77); private slot = new Uint8Array(SLOTS); private stamp = new Int32Array(SLOTS).fill(-1); private swept = -9;
  /** 同时最多几路（真实路数最多再多出 TAILS 路） */ readonly maxVoices: number; /** 最近让位的时刻 */ private cuts: number[] = [];
  /** 一直开着的循环声（滚动、引线）占几路 */ protected fixed = 0;
  /** 统计：峰值路数、让位、没抢到、音色还没做好而跳过、合并到别颗里的 */ stat = { peak: 0, stolen: 0, dropped: 0, missed: 0, merged: 0 };
  constructor(readonly ctx: BaseAudioContext, readonly bank: Bank, dest: AudioNode, readonly lite = false) {
    const wxGlobal = (globalThis as { wx?: { getDeviceInfo?: () => { platform?: string } } }).wx; const isWxAndroid = /android/i.test(String(wxGlobal?.getDeviceInfo?.().platform ?? "")); this.maxVoices = isWxAndroid ? 12 : lite ? 28 : 54; const G = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; }; this.out = G(); this.out.connect(dest); this.uiOut = G(); this.uiOut.connect(dest);
    // 两个空间：近处的小屋子、远处的夜空。脉冲还没算好时先不出混响，好了自动接上
    const conv = (k: 'room' | 'city', v: number) => { const p = space(ctx, k, (n, f) => bank.when(n, (x) => f(x.b))), i = G(v); i.connect(p.in); p.out.connect(this.out); return i; }; const room = conv('room', 0.5), city = lite && !CHEAP ? room : conv('city', 0.62);
    for (const b of BUS) { const n = (this.bus[b] = G()); n.connect(b === 'ui' ? this.uiOut : this.out); const r = (this.toRoom[b] = G(0)), c = (this.toCity[b] = G(0)); if (b !== 'ui') { n.connect(r); r.connect(room); n.connect(c); c.connect(city); } }
    this.space(0, 0);
  }
  /** 场景空间感：桌面是小屋子，越往外越空旷 */
  space(z: number, t = this.ctx.currentTime) {
    this.zoneNow = z; const R = [0.3, 0.16, 0.1, 0.06][z] ?? 0.1, C = [0, 0.1, 0.17, 0.24][z] ?? 0.2, set = (b: BusName, r: number, c: number) => { this.toRoom[b].gain.setTargetAtTime(r, t, 0.4); this.toCity[b].gain.setTargetAtTime(c, t, 0.4); };
    set('pick', R * 0.85, C * 0.55); set('hit', R, C * 1.15); set('voice', R * 0.9, C); set('sky', 0.04, 0.5); set('cue', 0.04, 0.5);
  }

  /* ───────── 名额 ───────── */
  /** 给第 a~b 格各加 d；d = 0 就只看，返回最满那格的人数 */
  private tally(a: number, b: number, d: number) { let m = 0; for (let k = a; k <= b; k++) { const i = k & (SLOTS - 1); if (this.stamp[i] !== k) { this.stamp[i] = k; this.slot[i] = 0; } const v = (this.slot[i] += d); if (v > m) m = v; } return m; }
  /** t 时刻有几路 */
  protected busy(t: number) { const k = Math.floor(t * HZ); return this.tally(k, k, 0) + this.fixed; }
  /** v 在 t 时刻的分量（dB）；刚起步的按最响的开头算，免得慢起音的吃亏 */
  private heft(v: Live, t: number) { let e = 0.12; if (v.env) { const i = Math.floor(((t - v.at) * v.rate + v.off) * HZ); if (t - v.at < 0.1) { e = 0; for (let k = 0; k < 4; k++) e = Math.max(e, v.env[i + k] ?? 0); } else e = v.env[Math.min(i, v.env.length - 1)] ?? 0; } return lin(v.v * e) + 6 * v.pri; }
  /** 给新来的找位子：它活着的每一格全场都不许超员。哪一格挤，就让那一格最轻的从那时起让位；最轻的正是它自己，就把它剪短。返回它能响到几时，0 = 没位子 */
  protected fit(v: Live): number {
    const cap = this.maxVoices - this.fixed - v.n; v.a = Math.floor(v.at * HZ); v.b = Math.floor(v.end * HZ);
    for (let k = v.a; k <= v.b; k++) while (this.tally(k, k, 0) > cap) {
      const t = Math.max(v.at, k / HZ); let w = v, lo = this.heft(v, t); for (const x of this.live) if (x.pri < 9 && x.a <= k && x.b >= k) { const q = this.heft(x, Math.max(t, x.at)); if (q < lo) { lo = q; w = x; } }
      if (w !== v && (v.pri >= 9 || this.cuts.reduce((n, c) => n + +(Math.abs(c - t) < FADE + 0.001), 0) < TAILS)) { this.kill(w, t, k); this.cuts.push(t); this.stat.stolen++; } else if (v.pri >= 9) break; else { v.b = k - 1; return t - v.at < 0.06 ? 0 : (v.end = t); }
    } return v.end;
  }
  protected enter(v: Live) { this.tally(v.a, v.b, v.n); this.live.push(v); return v; }
  /** 从 t 时刻起 FADE 秒内收声；还没开始的就不响了。k = 从第几格起把名额还回去 */
  kill(v: Live, t: number, k = Math.floor(Math.max(t, this.ctx.currentTime) * HZ)) {
    t = Math.max(t, this.ctx.currentTime); k = Math.max(k, v.a); if (k <= v.b) { this.tally(k, v.b, -v.n); v.b = k - 1; } if (v.end <= t) return;
    try { hold(v.g, t); v.g.setTargetAtTime(0, t, 0.004); v.s.stop(t + FADE); } catch { /* 已停 */ } v.end = t <= v.at ? 0 : t + FADE; if (!v.end) this.live = this.live.filter((x) => x !== v);
  }
  /** 每帧扫一次：只清已经响完的（按此刻的时钟，不看新来的那一声排在几时） */
  protected sweep() { const n = this.ctx.currentTime; if (n < this.swept + 0.05 && n >= this.swept) return; this.swept = n; let k = 0; for (const v of this.live) if (v.end > n) this.live[k++] = v; this.live.length = k; if (this.cuts.length) this.cuts = this.cuts.filter((c) => c > n - 0.05); const b = this.busy(n); if (b > this.stat.peak) this.stat.peak = b; }

  /* ───────── 发声 ───────── */
  play(name: string, t: number, o: PlayO = {}): Live | null {
    const { g = 1, pri = 1, bus = 'hit', rate = 1, off = 0 } = o; if (g < 0.004) return null; this.sweep(); const tone = this.bank.get(name); if (!tone) { this.stat.missed++; return null; }
    const b = tone.b, slow = o.glide ? rate * Math.min(1, o.glide[0]) : rate, full = (b.duration - off) / slow, rel = o.rel ?? 0.05, v: Live = { s: null!, g: null!, at: t, end: t + full, pri, bus, n: 1, a: 0, b: 0, v: g, rate, off, env: o.loop ? null : tone.env }; let stop = !!o.loop, dur = o.dur ?? (o.loop ? 1 : full); if (o.loop || dur < full) { stop = true; v.end = t + dur + rel * 2; }
    const want = v.end, e = this.fit(v); if (!e) { this.stat.dropped++; return null; } if (e < want) { dur = Math.min(dur, Math.max(0.03, e - t - 0.05)); stop = true; }
    const c = this.ctx, s = c.createBufferSource(), a = c.createGain(); s.buffer = b; s.playbackRate.value = Math.min(FAST, rate); let n: AudioNode = s; v.s = s; v.g = a.gain;
    if (o.glide) { s.playbackRate.setValueAtTime(Math.min(FAST, rate), t); s.playbackRate.exponentialRampToValueAtTime(Math.min(FAST, rate * o.glide[0]), t + o.glide[1]); }
    let filt: AudioNode | null = null; if (o.lp && o.lp < 15000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = -3; n.connect(f); n = filt = f; }
    if (o.atk) { a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + o.atk); } else a.gain.value = g; n.connect(a); n = a;
    if (o.pan) { const p = pan(c, clamp(o.pan, -1, 1)); if (p) { n.connect(p); n = p; } } n.connect(this.bus[bus]); const last = n;
    if (o.loop) s.loop = true; s.start(t, off); if (stop) { a.gain.setTargetAtTime(0, t + dur, Math.min(rel, Math.max(0.02, (v.end - t - dur) / 2)) / 3); s.stop(v.end); }
    s.onended = () => { try { s.disconnect(); if (filt) filt.disconnect(); a.disconnect(); if (last !== a) last.disconnect(); } catch { /* 已断开 */ } }; return this.enter(v);
  }
  /** 弹一个音。midi 可以带小数 */
  note(p: Pitched, midi: number, t: number, o: PlayO = {}) { const b = nearest(p, midi); return this.play(`${p}_${b}`, t, { bus: 'pick', ...o, rate: Math.pow(2, (midi - b) / 12) * (o.rate ?? 1) }); }
  protected r(a: number, b: number) { return this.g.range(a, b); }
}
