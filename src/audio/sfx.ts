/** 音效编配：每个游戏事件怎么由材质库里的声音搭出来。发声、名额、空间在 stage.ts，旋律在 melody.ts，滚动在 roll.ts */
import type { ShellKind } from '../contracts';
import type { Snd } from '../level/catalog';
import { clamp, lerp, sat, smooth } from '../core/math';
import type { Bank, Pitched } from './bank';
import { dB } from './dsp';
import { pan as side } from './nodes';
import { Melody } from './melody';
import { Roll } from './roll';
import { BusName, Live, PlayO, Stage, hold } from './stage';
import { PEOPLE } from './voice';

/** 节拍来源（音乐播放器实现它）。没有音乐时 snap 原样返回 */
export interface Beat {
  /** 下一个拍点，div = 一拍切几份 */ snap(t: number, div: number): number; /** 至少 lead 秒之后的下一条小节线 */ nextBar(t: number, lead: number): number; /** 一拍几秒 */ spb(): number;
  /** 第几小节、这一小节的和弦音是五声里的哪几级（如 '024'，不知道就空着） */ bar(t: number): number; chord(t: number): string;
  /** 排进去到耳朵听见差几秒。画面是对着耳朵走的，所以比上下文时钟晚这么多 */ readonly lag: number;
}
export const FREE: Beat = { snap: (t) => t, nextBar: (t, lead) => t + Math.max(lead, 1.2), spb: () => 0.5, bar: (t) => Math.floor(t / 2), chord: () => '', lag: 0 };
export interface Cues { silence: number; burst: number; climax: number; last: number }

const PENTA = [0, 2, 4, 7, 9], MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** 材质自己的“嗒”：没有音高、不等拍子，碰到就响 */
const TAP: Record<Snd, string> = { tick: 'tap_tick', soft: 'wool', wood: 'tap_wood', clay: 'tap_clay', metal: 'tap_metal', paper: 'tap_paper', glass: 'tap_glass', boom: 'tap_paper', big: 'wool', animal: 'wool', person: 'wool', sheep: 'wool' };
/** “新年好呀”：每滚到一只羊，铃铛接着往下唱一小节。数字是大调音级，1 = 主音，0 = 低八度的 5，-1 = 低八度的 7 */
const TUNE = [[1, 1, 1, 0], [3, 3, 3, 1], [1, 3, 5, 5], [4, 3, 2], [2, 3, 4, 4], [3, 2, 3, 1], [1, 3, 2, 0], [-1, 2, 1]];
/** 花型的脾气：[身子（R 圆、S 软、D 脆）, 身子多响, 身子的速率, 低频那一下多响, 低频的速率] */
const BODY: Partial<Record<ShellKind, Shape>> = {
  peony: ['R', 1, 1, 1, 1], chrys: ['R', 0.95, 0.9, 1, 0.94], ring: ['R', 0.62, 1.3, 0.62, 1.25], saturn: ['R', 0.8, 1.05, 0.85, 1.05], shape: ['R', 0.85, 1.12, 0.85, 1.1], text: ['R', 0.7, 1.28, 0.7, 1.2],
  willow: ['S', 1.2, 0.82, 0.8, 0.84], palm: ['S', 1.25, 1.05, 0.95, 0.9], swarm: ['S', 0.95, 1.4, 0.55, 1.1], crackle: ['D', 1, 1, 0.72, 1.22], thousand: ['D', 0.9, 0.8, 0.9, 1], strobe: ['D', 0.8, 1.3, 0.6, 1.3], crossette: ['D', 0.95, 1.12, 0.75, 1.15],
};
type Shape = [string, number, number, number, number];
const ROUND: Shape = ['R', 1, 1, 1, 1];
/** 终场 sky 总线跟着音乐走：[终曲第几秒起, 压到多少 dB, 用几秒, 手机上多少 dB]。音乐是主角，烟花给它让路；手机同时响的花少一半，每朵就大声一点 */
const SKY: [number, number, number, number][] = [[17.6, -3.5, 0.2, -2.5], [22.3, -2.2, 0.4, 2], [40, -5.3, 0.6, -3.4], [54, 0.6, 2, 3.4], [58, -4.4, 0.3, -0.4], [70, -5.2, 2, 0.4], [76.3, -11, 0.5, -9]];

export class Sfx extends Stage {
  /** 五声音阶主音（0=C），跟着当前曲子走 */ penta = 2; beat: Beat = FREE; /** 烟花是不是主角：终场、自由放烟花 = true；游玩时的小庆祝只当点缀 */ gala = true; /** 夜深了：这一刻之后的烟花退到远处，越来越闷（终场收尾、结算画面）。没有就是 Infinity */ lull = Infinity;
  /** 想让音乐让一让的时候调它：压低多少（0~1）、几秒内恢复 */ onDuck?: (amount: number, t: number) => void;
  private last: Record<string, number> = {};
  /** 主音落在 A3~♭A4 之间，所有曲子的音区就差不多高 */
  get root() { return 57 + ((this.penta - 9 + 12) % 12); }
  /** 五声级数 → MIDI；0 = 主音，5 = 高八度 */
  deg(d: number) { const o = Math.floor(d / 5); return this.root + 12 * o + PENTA[d - o * 5]; }
  /** 离某个音高最近的五声级数 */
  private near(midi: number) { let b = 0; for (let d = -5; d < 20; d++) if (Math.abs(this.deg(d) - midi) < Math.abs(this.deg(b) - midi)) b = d; return b; }
  /** 大调音级（1 起）→ MIDI */
  private maj(n: number) { const d = n - 1, o = Math.floor(d / 7); return this.root + 12 * o + MAJOR[d - o * 7]; }
  /** 同一种声音两次之间至少隔 gap 秒 */
  private gate(k: string, t: number, gap: number) { if (t - (this.last[k] ?? -9) < gap && t >= (this.last[k] ?? -9) - 1) return false; this.last[k] = t; return true; }

  /* ───────── 滚东西 ───────── */
  private callAt = -9; private dens = 0; private mel = new Melody(); private pend: { v: Live; t: number; k: string } | null = null; private lately: Live | null = null;
  /** 刚排好的那一格：什么时候响、唱第几级、叠了几颗、本音是哪一声 */ private spot = { at: -9, d: 0, n: 0, v: null as Live | null, up: 0 };
  pickup(snd: Snd, combo: number, rel: number, pan: number, t: number) {
    rel = sat(rel); pan = clamp(pan, -1, 1) * 0.65; const d = (this.dens = this.dens * Math.exp(-Math.max(0, t - this.callAt) / 0.7) + 1 / 0.7), S = this.spot, lite = this.lite; this.callAt = t;
    // 稀的时候手起音落。一密起来，旋律对着音乐的三十二分格子走（最多等一格，六十毫秒），材质自己的“嗒”不等，手感靠它；
    // 同一格里来两三颗就叠成和弦，再多的并进刚排好的那一颗，把它推响一点。一把抓起七八样也是一串整齐的刮奏，没有一颗白滚
    const div = this.beat.spb() > 0.6 ? 12 : 8, st = this.beat.spb() / div, dense = d > 5 && combo > 3, vel0 = dB(-0.6 * clamp(d - 3.5, 0, 14)); let at = dense ? this.beat.snap(t, div) : t; if (at < S.at + (dense ? st * 0.5 : 0.042)) at = Math.max(t, S.at); else S.n = 0;
    if (dense && at - t > 0.012 && this.gate('tap', t, 0.011)) { const k = TAP[snd]; this.play(k === 'wool' ? `wool_${this.g.int(3)}` : `${k}_${this.g.int(2)}`, t, { g: (k === 'wool' ? 0.62 : 0.5) * vel0, pan, bus: 'pick', rate: this.r(0.88, 1.14) * lerp(1.12, 0.72, rel), pri: 0 }); }
    if (S.n >= (lite ? 2 : 3)) { this.fold(S.v); if (rel < 0.7) return; }
    const n = S.n++, base = this.near(60); if (!n) { S.at = at; S.up = 0; S.v = null; const x = this.mel.next(combo, this.beat.bar(at), this.beat.chord(at), base); S.d = x === null ? NaN : x; }
    // 该歇一口气的那一颗没有音高，只有材质声和一声软软的“噗”
    if (Number.isNaN(S.d)) { this.play(`wool_${this.g.int(3)}`, at, { g: 0.95 * vel0, pan, bus: 'pick', rate: this.r(0.8, 1) }); const k = TAP[snd]; if (k !== 'wool') this.play(`${k}_${this.g.int(2)}`, at, { g: 0.95 * vel0, pan, bus: 'pick', rate: lerp(1.05, 0.7, rel) }); if (rel < 0.5) return; }
    const step = Number.isNaN(S.d) ? 3 : S.d, deg = base + (n ? (step + n * 2 > 14 ? step - n * 2 : step + n * 2) : step), m = this.deg(deg), heavy = smooth(0.42, 1, rel), low = rel > 0.6;
    // 拍点上的重一点，之间的轻一点；越密每颗越轻、越短，留出缝给音乐
    const onBeat = dense ? (Math.abs(this.beat.snap(at - 0.004, 2) - at) < 0.008 ? 1.2 : Math.abs(this.beat.snap(at - 0.004, 4) - at) < 0.008 ? 1 : 0.8) : 1, vel = vel0 * onBeat * dB(-4 * n) * this.r(0.92, 1.06), det = this.r(-0.05, 0.05), cut = d > 11 ? 0.15 : d > 6.5 ? 0.24 : undefined;
    const N = (p: Pitched, up: number, g: number, o: PlayO = {}) => { const v = this.note(p, m + up + det, at, { g: g * vel * lerp(1, 0.62, heavy), pan, dur: cut, rel: 0.12, pri: n ? 1 : 3, ...o }); if (v) this.lately = v; else this.fold(this.lately); if (!n && !S.v) S.v = v; if (heavy > 0.12) this.note(p, m + up - 12 + det, at, { g: g * vel * heavy * 0.95, pan: pan * 0.5, dur: cut ? 0.3 : undefined, rel: 0.2, ...o }); };
    /** 瓷、铜、玻璃的清脆来自高八度的泛音层，本音仍走同一条音阶，混着滚也不会掉头 */
    const O = (p: Pitched, g: number) => { if (!low && m + 12 <= 100 && !(lite && dense)) this.note(p, m + 12 + det, at + 0.001, { g: g * vel, pan: pan * 1.15, dur: cut, rel: 0.12, pri: 0 }); };
    switch (snd) {
      case 'tick': N('tick', 0, 0.95); break;
      case 'soft': N('soft', 0, 1); if (d < 6) this.play(`wool_${this.g.int(3)}`, at, { g: 0.55 * vel, pan, bus: 'pick', rate: this.r(0.85, 1.15) }); break;
      case 'wood': N('wood', 0, 1); break;
      case 'clay': N('clay', 0, 0.86); O('clay', 0.34); break;
      case 'metal': N('metal', 0, 0.82); O('metal', 0.36); if (rel < 0.3 && d < 8) this.note('metal', m + 12 + det + 0.1, at + 0.034, { g: 0.2 * vel, pan: pan + 0.12, pri: 0 }); break;
      case 'paper': N('paper', 0, 0.9); this.play(`rustle_${this.g.int(4)}`, at, { g: 0.62 * vel, pan, bus: 'pick', rate: this.r(0.85, 1.2) * lerp(1.1, 0.75, rel) }); break;
      case 'glass': N('glass', 0, 0.86); O('glass', 0.38); break;
      case 'boom': this.play(`bang_${this.g.int(6)}`, at, { g: 0.5 * vel, pan, rate: lerp(1.35, 0.72, rel) * this.r(0.93, 1.07), pri: 2 }); N('soft', 0, 0.7); if (low) this.play('tanggu', at, { g: 0.6 * vel, pan }); break;
      case 'big': if (this.gate('drum', at, 0.17)) this.play(low ? 'dagu' : 'tanggu', at, { g: 0.6 * vel * lerp(0.75, 1, rel), pan: pan * 0.4, rate: lerp(1.15, 0.86, rel), pri: 2 }); N('soft', 0, 0.7); N('metal', -12, 0.42); break;
      case 'animal': N('soft', 0, 0.7); this.later('hum', this.play(`critter_${this.g.int(3)}`, at + 0.02, { g: 0.5, pan, bus: 'voice', rate: this.r(0.93, 1.1) * lerp(1.1, 0.85, rel) }), t); break;
      case 'person': N('soft', 0, 0.8); this.play('wool_0', at, { g: 0.6, pan, bus: 'pick', rate: 0.8 }); this.later('hum', this.hum(PEOPLE[this.g.int(PEOPLE.length)], at + 0.05, pan, 0.6), t); break;
      case 'sheep': N('bell', 0, 0.55); this.play('wool_1', at, { g: 0.7, pan, bus: 'pick' }); this.later('baa', this.bleat('small', 1, at + 0.03, pan, 0.75), t); break;
    }
    // 分量：大件才有一声闷响垫底，球越大这一声也越沉
    if (rel > 0.38 && snd !== 'big' && this.gate('pthump', at, 0.11)) this.play(`thump_${rel > 0.8 ? 2 : rel > 0.55 ? 1 : 0}`, at, { g: (0.12 + 0.68 * smooth(0.38, 1, rel)) * dB(-0.35 * clamp(d - 4, 0, 14)), pan: pan * 0.4, bus: 'pick', rate: this.r(0.94, 1.06), pri: rel > 0.7 ? 2 : 1 });
    // 连得越久越亮：叠一层八音盒，再叠一个和声音。只点缀，不抢
    if (combo >= 10 && d < 12 && !n && !(lite && dense)) { const k = (combo >= 50 ? 1 : combo >= 25 ? 0.85 : 0.6) * vel, up = m + 12 > 94 ? 0 : 12; this.note('bell', m + up + det, at + 0.004, { g: 0.15 * k, pan: -pan * 0.8, dur: 0.2, rel: 0.2, pri: 0 }); if (combo >= 25 && this.g.next() < 0.25) this.note('bell', this.deg(deg + 2), at + 0.006, { g: 0.17 * k, pan: pan + (this.g.next() - 0.5) * 0.9, dur: 0.25, rel: 0.2, pri: 0 }); }
  }
  /** 挤不下的一颗并进 v（刚排好、或者八十毫秒内刚响的那一颗），把它推响 1dB */
  private fold(v: Live | null) { const n = this.ctx.currentTime, S = this.spot; this.stat.merged++; if (!v || S.up >= 4 || v.end < n + 0.03 || n > v.at + 0.08) return; S.up++; v.v *= 1.14; if (v.at > n + 0.001) v.g.setValueAtTime(v.v, n); else v.g.setTargetAtTime(v.v, n, 0.004); }
  /** pickup 自带的叫声，若主程紧接着自己调了 baa / wake，就撤掉自带的，免得叫两遍 */
  private later(k: string, v: Live | null, t: number) { this.pend = v ? { v, t, k } : null; }
  private claim(k: string, t: number) { const p = this.pend; if (p && p.k === k && t - p.t < 0.12) this.kill(p.v, t); this.pend = null; }

  /* ───────── 球的动作 ───────── */
  private R = 0.03;
  private get mass() { return clamp(Math.log10(this.R / 0.028) / 3, 0, 1); }
  bump(p: number, t: number) { if (!this.gate('bump', t, 0.09)) return; p = sat(p); const m = this.mass; this.play(`thump_${m > 0.55 ? 2 : m > 0.22 ? 1 : 0}`, t, { g: 0.55 + 0.75 * p, rate: lerp(1.15, 0.8, m) * this.r(0.94, 1.06), pri: 3 }); this.play(`wool_${this.g.int(3)}`, t, { g: 0.5 + p, rate: lerp(1, 0.6, m) }); this.note('wood', 57 - m * 7 + this.r(-0.4, 0.4), t, { g: 0.2 + 0.32 * p, bus: 'hit', lp: 2400 }); if (p > 0.45) this.note('soft', this.deg(-3), t + 0.012, { g: 0.5 * p, bus: 'hit', glide: [0.72, 0.16], dur: 0.25 }); if (p > 0.6 && m > 0.3) this.play('dagu', t, { g: 0.4 * p, rate: 1.15 }); }
  land(p: number, t: number) { if (!this.gate('land', t, 0.12)) return; p = sat(p); const m = this.mass; this.play(`thump_${m > 0.5 ? 2 : m > 0.18 ? 1 : 0}`, t, { g: 0.3 + 0.7 * p, rate: lerp(1.05, 0.78, m), pri: 2 }); this.play('wool_2', t, { g: 0.35 + 0.7 * p, rate: lerp(0.9, 0.55, m) }); if (m > 0.6 && p > 0.3) this.play('boomL_0', t, { g: 0.4 * p, rate: 1.2 }); }
  /** 材质自己的那一声（没有音高） */
  private tap(snd: Snd, t: number, g: number, rate: number, pan: number, pri = 1) { const k = TAP[snd]; this.play(k === 'wool' ? `wool_${this.g.int(3)}` : `${k}_${this.g.int(2)}`, t, { g: k === 'wool' ? g * 1.15 : g, pan, bus: 'pick', rate, pri }); }
  /** 撞飞一件：闷的一声垫底，上头是它自己的材质；轻的脆、大的沉，活物叫一声 */
  knock(snd: Snd, rel: number, p: number, pan: number, t: number) {
    if (!this.gate('knock', t, 0.06)) return; p = sat(p); pan = clamp(pan, -1, 1) * 0.6; const m = this.mass, big = smooth(0.5, 1.45, rel), r = lerp(1.22, 0.74, big);
    this.play(`thump_${m > 0.55 ? 2 : m > 0.22 ? 1 : 0}`, t, { g: 0.34 + 0.62 * p, rate: r * lerp(1.12, 0.86, m) * this.r(0.94, 1.06), pan: pan * 0.5, pri: 3 }); this.tap(snd, t + 0.004, 0.75 + 0.5 * p, r * this.r(0.92, 1.08), pan, 2); if (this.lite && snd !== 'animal' && snd !== 'sheep' && snd !== 'person') return; /* 手机上只留闷响加材质两声 */
    switch (snd) {
      case 'metal': this.note('metal', this.deg(big > 0.5 ? 1 : 4) + this.r(-0.3, 0.3), t + 0.006, { g: 0.34 + 0.3 * p, pan, bus: 'hit', dur: 0.5, rel: 0.25 }); break;
      case 'clay': case 'glass': this.note(snd, this.deg(big > 0.5 ? 3 : 6) + this.r(-0.3, 0.3), t + 0.006, { g: 0.3 + 0.26 * p, pan, bus: 'hit', dur: 0.4, rel: 0.2 }); break;
      case 'wood': this.note('wood', this.deg(big > 0.5 ? -2 : 1) + this.r(-0.4, 0.4), t + 0.004, { g: 0.42 + 0.3 * p, pan, bus: 'hit' }); break;
      case 'big': this.play('dagu', t, { g: 0.24 + 0.3 * p, rate: 1.2, pan: pan * 0.4, pri: 2 }); break;
      case 'animal': if (this.gate('kan', t, 0.5)) this.play(`critter_${this.g.int(3)}`, t + 0.02, { g: 0.55, pan, bus: 'voice', rate: this.r(1.02, 1.2) }); break;
      case 'sheep': if (this.gate('ksh', t, 0.6)) this.bleat('yelp', 1.15, t + 0.02, pan, 0.6); break;
      case 'person': if (this.gate('kpe', t, 0.7)) this.hum(PEOPLE[this.g.int(PEOPLE.length)], t + 0.05, pan, 0.6); break;
    }
    if (p > 0.55 && rel < 1.1) this.play('whoosh', t + 0.03, { g: 0.2 * p, rate: lerp(1.9, 1.25, big), pan, dur: 0.22, rel: 0.1, pri: 0 });
  }
  clack(snd: Snd, p: number, pan: number, t: number) { if (!this.gate('clack', t, 0.045)) return; p = sat(p); pan = clamp(pan, -1, 1) * 0.7; this.tap(snd, t, 0.3 + 0.55 * p, lerp(1.05, 0.72, this.mass) * this.r(0.88, 1.12), pan, 0); if (p > 0.5 && !this.lite) this.play(`thump_${this.mass > 0.4 ? 1 : 0}`, t, { g: 0.22 * p, rate: this.r(1, 1.2), pan, pri: 0 }); }
  /** 砸：低的一声大鼓压住，跟着一圈东西哗啦啦落地 */
  slam(p: number, n: number, t: number) {
    p = sat(p); const m = this.mass, lite = this.lite; this.play('thump_2', t, { g: 0.52 + 0.38 * p, rate: lerp(1.02, 0.7, m), pri: 5 }); this.play('dagu', t, { g: 0.34 + 0.34 * p, rate: lerp(1.12, 0.78, m), pri: 4 }); if (m > 0.3) this.play('boomL_0', t, { g: 0.2 + 0.26 * p, rate: lerp(1.3, 0.95, m), pri: 3 }); this.play('wool_2', t, { g: 0.55, rate: lerp(0.8, 0.5, m) });
    const K = ['tap_wood', 'tap_clay', 'tap_metal', 'tap_wood', 'tap_paper', 'tap_glass'], c = Math.min(lite ? 4 : 9, 2 + n); for (let i = 0; i < c; i++) this.play(`${K[this.g.int(K.length)]}_${this.g.int(2)}`, t + 0.09 + i * 0.045 + this.r(0, 0.03), { g: (0.55 - i * 0.035) * (0.6 + 0.4 * p), pan: this.r(-0.8, 0.8), bus: 'pick', rate: lerp(1.05, 0.7, m) * this.r(0.85, 1.15), pri: 0 }); this.onDuck?.(0.3, 0.6);
  }
  /** 咚——弹起来：小鼓清亮，大鼓低沉，后头跟一声往上蹿的风 */
  drum(rel: number, p: number, pan: number, t: number) { const m = this.mass, low = m > 0.35; this.play(low ? 'dagu' : 'tanggu', t, { g: low ? 0.74 : 0.95, rate: low ? lerp(1.18, 0.8, m) : lerp(1.3, 0.95, m * 2.5), pan: pan * 0.4, pri: 5 }); this.play('thump_2', t, { g: 0.42, rate: lerp(1.25, 0.8, m), pri: 3 }); if (!low) this.play('tanggu2', t + 0.05, { g: 0.35, rate: 1.1, pan: pan * 0.4, pri: 1 }); this.play('whoosh', t + 0.05, { g: 0.42 + 0.2 * p, rate: 1.3, pri: 2 }); this.note('soft', this.deg(3), t + 0.03, { g: 0.55, bus: 'hit', glide: [1.6, 0.26], dur: 0.34 }); this.onDuck?.(0.22, 0.4); }
  /** 风火轮：嘶——轰，点着了；灭的时候只是“嗤”一声。头一回才有那一串筝 */
  fire(on: boolean, first: boolean, t: number) { if (!on) { this.play('fizz', t, { g: 0.55, rate: 0.9, pri: 1 }); return; } if (!first) { this.play('l_fuse', t, { g: 0.5, atk: 0.01, dur: 0.2, rel: 0.1, rate: 1.35, loop: true, pri: 2 }); this.play('whoosh', t + 0.04, { g: 0.6, rate: 0.9, pri: 2 }); return; } this.play('l_fuse', t, { g: 0.8, atk: 0.01, dur: 0.24, rel: 0.12, rate: 1.35, loop: true, pri: 3 }); this.play('whoosh', t + 0.05, { g: 0.95, rate: 0.82, pri: 4 }); this.play(`bang_${this.g.int(6)}`, t + 0.1, { g: 0.45, rate: 0.7, pri: 3 }); [0, 2, 4, 5, 7, 9].forEach((d, i) => this.note('zheng', this.deg(5 + d), t + 0.06 + i * 0.045, { g: 0.32 + i * 0.03, bus: 'hit', pan: -0.4 + i * 0.16, pri: 2 })); this.onDuck?.(0.2, 0.6); }
  /** 蹦过去：压弹簧似的往上一挑，再带一声它自己的材质 */
  vault(snd: Snd, h: number, pan: number, t: number) { if (!this.gate('vault', t, 0.2)) return; const m = this.mass; h = sat(h / 1.5); this.play(`wool_${this.g.int(3)}`, t, { g: 0.75, rate: lerp(1, 0.62, m), pan: pan * 0.5, pri: 2 }); this.tap(snd, t, 0.42, lerp(0.95, 0.62, m) * this.r(0.94, 1.06), pan * 0.5, 1); this.note('soft', this.deg(1), t + 0.02, { g: 0.42 + 0.2 * h, bus: 'hit', glide: [1.5 + 0.35 * h, 0.2], dur: 0.26 }); if (!this.lite) this.play('whoosh', t + 0.04, { g: 0.2 + 0.2 * h, rate: 1.45, pri: 1 }); }
  /** 半空点炮仗：啪一声，哨子往下坠（二踢脚的第二响，响在天上） */
  dive(left: number, t: number) { this.play(`bang_${this.g.int(6)}`, t, { g: 0.85, rate: 1.05, pri: 4 }); if (!this.lite) this.play(`bang_${this.g.int(6)}`, t + 0.02, { g: 0.35, rate: 1.5, pri: 2 }); this.play('whoosh', t + 0.015, { g: 0.6, rate: 1.25 + 0.03 * clamp(left, 0, 3), pri: 3 }); this.note('soft', this.deg(6), t + 0.01, { g: 0.5, bus: 'hit', glide: [0.42, 0.14], dur: 0.2 }); }
  /** 蹿上来：轻轻一挑，越大越沉 */
  toss(snd: Snd, rel: number, pan: number, t: number) { if (!this.gate('toss', t, 0.09)) return; this.tap(snd, t, 0.62, lerp(1.25, 0.85, sat(rel)) * this.r(0.95, 1.05), pan * 0.6, 1); this.note('soft', this.deg(3), t + 0.01, { g: 0.56, bus: 'hit', glide: [1.9, 0.24], dur: 0.28, pan: pan * 0.5 }); if (!this.lite) this.play('whoosh', t + 0.02, { g: 0.26, rate: 1.6, pan: pan * 0.5, pri: 0 }); }
  /** 粘着的大件转到底下：咚、咚、咚、锵。木头布料是堂鼓，瓷和石头是大鼓，铁是小锣，玻璃是镲；球越大越沉 */
  tock(snd: Snd, n: number, end: boolean, k: number, t: number) {
    if (!this.gate('tock', t, 0.2)) return; k = sat(k); const m = this.mass, r = lerp(1.18, 0.74, m) * (1 + 0.05 * (n - 1)), g = 0.3 + 0.42 * k; if (end) { this.play('daluo', t, { g: 0.4, rate: lerp(1.22, 0.86, m), dur: 0.34, rel: 0.28, pri: 2 }); return; }
    switch (snd) { case 'metal': this.play('xiaoluo', t, { g: g * 0.62, rate: r * 0.92, dur: 0.24, rel: 0.2, pri: 2 }); break; case 'glass': this.play('boc', t, { g: g * 0.7, rate: r, pri: 2 }); break; case 'clay': case 'big': case 'boom': this.play('dagu', t, { g: g * 0.8, rate: r * 1.05, pri: 2 }); break; default: this.play('tanggu', t, { g, rate: r, pri: 2 }); }
  }
  /** 合圈转成陀螺：一记响鞭，接着呼、呼、呼，左右左右地转着远了。正转着又合一圈，只补一鞭 */
  top(again: boolean, t: number) { const lite = this.lite, m = this.mass; this.play(`bang_${this.g.int(6)}`, t, { g: 0.42, rate: lerp(2.1, 1.7, m), dur: 0.09, rel: 0.05, pri: 4 }); this.play('whoosh', t, { g: 0.6, rate: lerp(1.75, 1.3, m), dur: 0.3, rel: 0.12, pri: 3 }); if (again) return; const N = lite ? 2 : 4; for (let i = 0, d = 0.24; i < N; i++, d += 0.27 + i * 0.075) this.play('whoosh', t + d, { g: 0.34 * (1 - i * 0.19), rate: lerp(1.5, 1.08, m) * (1 - i * 0.07), pan: i & 1 ? 0.5 : -0.5, dur: 0.24, rel: 0.12, pri: 1 }); }
  lose(n: number, t: number) { const k = clamp(Math.round(n), 1, 6); for (let i = 0; i < k + 1; i++) this.note(i % 2 ? 'wood' : 'tick', this.deg(7 - i) + this.r(-0.3, 0.3), t + 0.03 + i * 0.058 + this.r(0, 0.018), { g: 0.85 * Math.pow(0.9, i), pan: this.r(-0.6, 0.6), bus: 'hit', glide: [0.93, 0.12] }); }
  /** 点一支炮仗冲出去：嘶 → 啪 → 呼 */
  dash(left: number, t: number) { const v = 1 + 0.03 * clamp(left, 0, 3); this.play('l_fuse', t, { g: 0.95, atk: 0.004, dur: 0.075, rel: 0.03, rate: 1.25, loop: true, off: 0.3, pri: 4 }); this.play(`bang_${this.g.int(6)}`, t + 0.055, { g: 0.8, rate: 0.86, pri: 4 }); this.play(`bang_${this.g.int(6)}`, t + 0.072, { g: 0.32, rate: 1.22, pan: 0.25, pri: 3 }); this.play('thump_2', t + 0.055, { g: 0.95, rate: 1.1, pri: 3 }); this.play('whoosh', t + 0.06, { g: 0.85, rate: v, pri: 3 }); for (let i = 0; i < 4; i++) this.note('paper', this.deg(3 + i * 2), t + 0.08 + i * 0.045, { g: 0.34 + 0.05 * i, pan: -0.3 + i * 0.2, bus: 'hit', dur: 0.2 }); this.onDuck?.(0.25, 0.5); }
  nodash(t: number) { if (!this.gate('nodash', t, 0.25)) return; this.play('fizz', t, { g: 0.9, pri: 3 }); this.note('soft', this.deg(1), t + 0.13, { g: 0.5, bus: 'hit', glide: [0.9, 0.1], dur: 0.12 }); this.note('soft', this.deg(-1), t + 0.25, { g: 0.5, bus: 'hit', glide: [0.86, 0.16], dur: 0.2 }); }
  charge(n: number, t: number) { const k = clamp(n, 1, 3); this.play('rustle_1', t, { g: 0.6, rate: 1.2 }); this.play('u_click', t + 0.01, { g: 0.6, rate: 1.25 }); for (let i = 0; i <= k; i++) this.note('bell', this.deg(4 + k + i * 2), t + 0.05 + i * 0.075, { g: 0.42, bus: 'hit', pan: -0.2 + 0.2 * i }); this.play('l_fuse', t + 0.05, { g: 0.22, atk: 0.02, dur: 0.16, rel: 0.12, loop: true, rate: 1.4 }); }
  private rl: Roll | null = null;
  roll(speed: number, R: number, grounded: boolean, surf: number, t: number) { this.R = R; if (!this.rl) { if (speed < 0.03) return; this.rl = new Roll(this.ctx, this.bank, this.out, (a, b) => this.r(a, b)); } this.rl.set(speed, R, grounded, surf, t); this.sweep(); }
  /** 滚动声至少按五路留着：换地面时新旧纹理会叠一会儿 */
  protected sweep() { const r = this.rl; if (r) r.tidy(this.ctx.currentTime); this.fixed = (r ? Math.max(5, r.n) : 0) + (this.fs ? 1 : 0); super.sweep(); }

  /* ───────── 会叫的 ───────── */
  private vi = 0;
  private bleat(k: 'happy' | 'yelp' | 'small' | 'big', pitch: number, t: number, pan = 0, g = 1) { this.vi = (this.vi + 1 + this.g.int(2)) & 3; return this.play(`baa_${k}_${this.vi}`, t, { g: g * (k === 'big' ? 1.15 : k === 'small' ? 0.8 : 0.95), rate: clamp(pitch, 0.4, 2.2) * this.r(0.97, 1.04), pan, bus: k === 'big' ? 'sky' : 'voice', pri: 4 }); }
  baa(k: 'happy' | 'yelp' | 'small' | 'big', pitch: number, t: number) { this.claim('baa', t); if (!this.gate('baa', t, 0.1)) return; this.bleat(k, pitch, t); if (k === 'big') { this.play('boomT_0', t, { g: 0.3, bus: 'sky' }); this.onDuck?.(0.45, 1.6); } }
  private hum(who: string, t: number, pan: number, g = 1) { return this.play(`hum_${PEOPLE.includes(who) ? who : 'uncle'}_${this.g.int(2)}`, t, { g, rate: this.r(0.96, 1.05), pan, bus: 'voice', pri: 3 }); }
  wake(kind: string, pan: number, t: number) { this.claim('hum', t); if (!this.gate('wake', t, 0.12)) return; this.hum(kind, t + 0.02, clamp(pan, -1, 1) * 0.6, 0.95); }
  nian(e: 'see' | 'bite' | 'stun' | 'fear' | 'caught', t: number) {
    this.play(`roar_${e}`, t, { g: e === 'fear' ? 0.75 : 1, bus: 'voice', pri: 5 });
    if (e === 'see') { for (const [d, g] of [[0, 0.7], [0.3, 0.5], [1, 0.7], [1.3, 0.5]]) this.play('dagu', t + d, { g, rate: 0.95, pri: 3 }); this.onDuck?.(0.4, 1.4); }
    else if (e === 'bite') { this.play('thump_2', t + 0.3, { g: 1.1, pri: 4 }); this.play('boc', t + 0.3, { g: 0.4, rate: 0.8 }); this.onDuck?.(0.4, 0.9); }
    else if (e === 'stun') { this.play('daluo', t, { g: 0.55, rate: 1.1 }); for (let i = 0; i < 9; i++) this.note('bell', this.deg(12 + [0, 2, 1, 3, 1, 2, 0, 2, 1][i]) - i * 0.35, t + 0.18 + i * 0.12, { g: 0.3 * (1 - i * 0.07), pan: Math.sin(i * 1.4) * 0.8, bus: 'hit', dur: 0.2, rel: 0.2 }); }
    else if (e === 'caught') { this.callout(3, t + 0.35); this.crackers(16, 0, t + 0.9); }
  }

  /* ───────── 锣鼓：连滚称号、换区、里程碑 ───────── */
  /** 1 羊羊得意 / 2 神采飞羊 / 3 羊眉吐气 / 4 羊气冲天，一级比一级热闹；对着十六分音符起拍 */
  callout(level: number, t: number) {
    const L = clamp(Math.round(level), 1, 4), q = this.beat.spb() / 4, t0 = this.beat.snap(t, 4), V = [1, 0.92, 0.8, 0.7][L - 1], H = (n: string, k: number, g: number, o: PlayO = {}) => this.play(n, t0 + k * q, { g: g * V, pri: 4, ...o }), Z = (d: number, k: number, g = 0.5) => this.note('zheng', this.deg(d), t0 + k * q, { g, bus: 'hit', pan: clamp((d - 7) * 0.08, -0.6, 0.6), pri: 3 });
    if (L === 1) { H('tanggu2', 0, 0.6); H('tanggu2', 1, 0.8); H('xiaoluo', 2, 0.85, { pan: 0.2 }); H('boc', 2, 0.55, { pan: -0.2 }); Z(5, 0); Z(7, 1); Z(8, 2, 0.6); }
    else if (L === 2) { H('tanggu', 0, 0.7); H('tanggu2', 1, 0.7); H('xiaoluo', 2, 0.8, { pan: 0.25 }); H('boc', 2, 0.6, { pan: -0.25 }); H('tanggu', 3, 0.8); H('daluo', 4, 0.75); H('dagu', 4, 0.75); H('boc', 4, 0.6); [5, 6, 7, 8, 10].forEach((d, i) => Z(d, i, 0.45 + i * 0.05)); this.onDuck?.(0.2, 0.8); }
    else if (L === 3) { for (let i = 0; i < 8; i++) H(i & 1 ? 'tanggu2' : 'tanggu', i / 2, 0.3 + i * 0.08, { pan: i & 1 ? 0.2 : -0.2, dur: 0.12 }); H('daluo', 4, 0.95); H('bo', 4, 0.6); H('dagu', 4, 0.95); H('boc', 6, 0.7, { pan: -0.3 }); H('xiaoluo', 7, 0.75, { pan: 0.3 }); H('daluo', 8, 0.9, { rate: 0.96 }); H('dagu', 8, 1); [3, 4, 5, 6, 7, 8, 9, 10, 12].forEach((d, i) => Z(d, 4 + i * 0.5, 0.42 + i * 0.03)); this.fanfare([[8, 4, 1.6], [10, 6, 1.6], [12, 8, 4]], t0, q, 0.42); this.onDuck?.(0.35, 1.5); }
    else {
      for (let i = 0; i < 16; i += this.lite ? 2 : 1) H(i % 3 ? 'tanggu2' : 'tanggu', i / 2, 0.22 + i * 0.05, { pan: i & 1 ? 0.25 : -0.25, dur: 0.12 }); H('dagu', 8, 1.1); H('chau', 8, 0.75); H('daluo', 8, 1); H('bo', 8, 0.75); H('boc', 10, 0.75, { pan: -0.3 }); H('boc', 11, 0.6, { pan: 0.3 }); H('daluo', 12, 0.95, { rate: 0.95 }); H('dagu', 12, 1); H('xiaoluo', 13, 0.7, { pan: 0.35 }); H('boc', 14, 0.75); H('tanggu', 15, 0.9);
      H('dagu', 16, 1.2); H('daluo', 16, 1.05, { rate: 0.9 }); H('bo', 16, 0.95); for (let i = 0; i < 12; i += this.lite ? 2 : 1) Z(3 + i, 12 + i * (4 / 12), 0.36 + i * 0.025); this.fanfare([[8, 8, 2.6], [10, 11, 0.9], [12, 12, 3.4], [13, 16, 7]], t0, q, 0.55); this.crackers(this.lite ? 9 : 18, 0, t0 + 16 * q); this.onDuck?.(0.5, 3);
    }
  }
  /** 唢呐：[五声级数, 起始十六分, 长度十六分] */
  private fanfare(n: number[][], t0: number, q: number, g: number) { for (const [d, k, len] of n) { this.note('suona', this.deg(d), t0 + k * q, { g, bus: 'hit', dur: Math.min(0.58, len * q), rel: 0.09, pri: 4 }); if (len * q > 0.6) this.note('bell', this.deg(d), t0 + k * q, { g: g * 0.6, bus: 'hit' }); } }
  /** 换区：大锣先响，古筝一路刮上去，正好在新曲子第一拍上落住 */
  zone(z: number, t: number, key = this.penta) {
    const tb = this.beat.nextBar(t, 0.6), T = tb - t, n = clamp(Math.round((T - 0.2) / 0.066), 6, 24), lo = -3; this.play('chau', t, { g: 0.72 + 0.07 * z, rate: [1.12, 1.06, 1, 0.94][z] ?? 1, pri: 5 }); this.play('dagu', t, { g: 0.72, pri: 4 }); if (z >= 2) this.play('daluo', t, { g: 0.5, pri: 4 });
    for (let i = 0; i < n; i++) { const u = i / (n - 1), d = lo + Math.round(u * (15 - lo)); if (u > 0.6) this.penta = key; this.note('zheng', this.deg(d), t + 0.18 + (T - 0.22) * Math.pow(u, 0.86), { g: 0.28 + 0.34 * u, pan: -0.55 + 1.1 * u, bus: 'hit', pri: 3, dur: 0.5, rel: 0.5 }); }
    this.play('l_pink', t + 0.1, { g: 0.26, atk: Math.max(0.2, T - 0.14), dur: T - 0.1, rel: 0.05, loop: true, rate: 0.7, glide: [2.1, Math.max(0.2, T - 0.1)], pri: 2 });
    this.play('bo', tb, { g: 0.62, pri: 4 }); this.play('dagu', tb, { g: 0.8, pri: 4 }); this.penta = key; for (const d of [5, 8, 10, 12]) this.note('bell', this.deg(d), tb, { g: 0.32, bus: 'hit', pri: 3 }); this.onDuck?.(0.45, T + 0.2);
  }
  /** 凑成一句吉祥话：古筝一把刮上去，落在锣和铃上 */
  bless(t: number) { const t0 = this.beat.snap(t, 4), t1 = t0 + 0.27; [0, 2, 3, 5, 7, 8, 10, 12].forEach((d, i) => this.note('zheng', this.deg(d), t0 + i * 0.034, { g: 0.32 + i * 0.04, pan: -0.5 + i * 0.14, bus: 'hit', pri: 3 })); this.note('bell', this.deg(10), t1, { g: 0.52, bus: 'hit' }); this.note('bell', this.deg(14), t1 + 0.1, { g: 0.4, bus: 'hit' }); this.play('xiaoluo', t1, { g: 0.44, pan: -0.15, pri: 3 }); this.play('tanggu', t1, { g: 0.7 }); this.play('tanggu', t1 + 0.14, { g: 0.5 }); }
  /** 又大了一圈：古筝轮拨 + 小锣 */
  mile(t: number) { const t0 = this.beat.snap(t, 4); [3, 5, 7, 8, 10].forEach((d, i) => this.note('zheng', this.deg(d), t0 + i * 0.042, { g: 0.42 + i * 0.05, pan: -0.4 + i * 0.2, bus: 'hit', pri: 3 })); this.note('bell', this.deg(10), t0 + 0.21, { g: 0.5, bus: 'hit' }); this.note('bell', this.deg(12), t0 + 0.215, { g: 0.34, bus: 'hit' }); this.play('xiaoluo', t0 + 0.21, { g: 0.36, pan: 0.2, pri: 3 }); this.play('tanggu', t0, { g: 0.5 }); this.play('tanggu', t0 + 0.21, { g: 0.6 }); }
  /** 圈合上：线一紧，古筝往上刮，东西越多刮得越长；lv 0 小圈、1 圈住了、2 满满一圈、3 一大圈 */
  loop(n: number, lv: number, t: number) {
    if (!this.gate('loop', t, 0.18)) return; this.play('whoosh', t, { g: 0.4 + lv * 0.12, rate: 1.35 - lv * 0.12, pri: 3 }); this.play('wool_1', t, { g: 0.8, rate: 0.8 }); const k = clamp(4 + Math.round(Math.log2(1 + n) * 1.6), 4, this.lite ? 8 : 12), gap = 0.034; for (let i = 0; i < k; i++) this.note('zheng', this.deg(2 + i), t + 0.03 + i * gap, { g: 0.3 + 0.24 * (i / k), pan: -0.5 + i / k, bus: 'hit', pri: 3, dur: 0.4, rel: 0.3 });
    if (!lv) return; const e = t + 0.05 + k * gap; this.play(lv > 1 ? 'daluo' : 'xiaoluo', e, { g: 0.4 + lv * 0.1, pri: 4 }); this.play('tanggu', e, { g: 0.55 + lv * 0.1, pri: 3 }); for (const d of [8, 10, 12]) this.note('bell', this.deg(d), e, { g: 0.3, bus: 'hit', pri: 3 }); if (lv > 1) this.play('dagu', e, { g: 0.6 + lv * 0.1, pri: 4 }); this.onDuck?.(0.15 + lv * 0.08, 0.7);
  }
  /** 第一次滚到：翻开一张小卡片 + 两个八音盒音。音放在旋律够不着的高处（1.5k~2.4kHz），再让音乐低一下头 */
  first(t: number) { if (!this.gate('first', t, 0.14)) return; const d = this.near(91), o: PlayO = { bus: 'hit', pri: 4 }; this.play('u_card', t + 0.02, { ...o, g: 1.1 }); this.note('bell', this.deg(d), t + 0.1, { ...o, g: 0.8, pan: -0.15 }); this.note('bell', this.deg(d + 2), t + 0.19, { ...o, g: 0.92, pan: 0.15 }); this.note('halo', this.deg(d + 2) - 12, t + 0.19, { ...o, g: 0.22, pri: 1 }); this.onDuck?.(0.22, 0.35); }
  /** 第 n 只羊：铃铛接着唱《新年好》的第 n 小节，八只羊唱完一遍 */
  sheep(n: number, t: number) { const k = Math.max(0, Math.round(n) - 1), bar = TUNE[k % 8], up = 12 * (1 + (Math.floor(k / 8) % 2)), t0 = t + 0.06, st = Math.min(0.15, this.beat.spb() * 0.27); bar.forEach((d, i) => { const m = (d <= 0 ? this.maj(d === 0 ? 5 : 7) - 12 : this.maj(d)) + up, last = i === bar.length - 1; this.note('bell', m, t0 + i * st, { g: last ? 0.62 : 0.5, bus: 'hit', pri: 4, pan: (i - 1.5) * 0.12 }); this.note('tick', m - 12, t0 + i * st, { g: 0.4, bus: 'hit', pri: 3 }); if (last) this.note('metal', m, t0 + i * st, { g: 0.16, bus: 'hit' }); }); }

  /* ───────── 时间 ───────── */
  tick(left: number, t: number) {
    // 还有一分钟敲一下，还有半分钟敲两下：铜铃打底，高处叠一记八音盒，音乐让一让
    if (left > 10) { const n = left <= 30 ? 2 : 1, hi = this.near(90); for (let i = 0; i < n; i++) { const a = t + i * 0.42, o: PlayO = { bus: 'hit', pri: 4 }; this.note('metal', this.deg(0), a, { ...o, g: 0.72 }); this.note('metal', this.deg(5), a + 0.002, { ...o, g: 0.5 }); this.note('bell', this.deg(hi), a, { ...o, g: 0.62 }); this.note('bell', this.deg(hi - 2), a + 0.12, { ...o, g: 0.45 }); this.play('tanggu', a, { g: 0.5, pri: 3 }); } this.onDuck?.(0.3, 0.5 + 0.5 * n); return; }
    // 最后十秒音乐退到墙后面去，拍子全归这面鼓：一秒一下，越来越密、越来越亮
    const k = clamp(10 - left, 0, 9), h = k / 9; this.play('dagu', t, { g: 0.62 + 0.45 * h, rate: 0.92 + 0.12 * h, pri: 5 }); this.note('wood', this.deg(3 + k), t, { g: 0.6 + 0.2 * h, bus: 'hit', pri: 5 }); this.note('bell', this.deg(3 + k), t, { g: 0.25 + 0.25 * h, bus: 'hit', pri: 5 }); this.play('tanggu2', t + 0.5, { g: 0.22 + 0.3 * h, pri: 3 });
    if (left <= 5) this.play('boc', t, { g: 0.3 + 0.12 * (5 - left), rate: 1.05, pri: 4 }); if (left <= 3) { this.play('tanggu', t + 0.25, { g: 0.5, pri: 3 }); this.play('tanggu', t + 0.75, { g: 0.6, pri: 3 }); } if (left <= 1) for (let i = 0; i < 12; i++) this.play(i & 1 ? 'tanggu2' : 'tanggu', t + 0.25 + i * 0.0625, { g: 0.2 + i * 0.05, pan: i & 1 ? 0.2 : -0.2, dur: 0.1, pri: 3 });
    // 最后三秒底下起一阵风，推着往零点走
    if (left === 3) this.play('l_pink', t, { g: 0.24, atk: 2.85, dur: 2.9, rel: 0.05, loop: true, rate: 0.55, glide: [2.6, 2.9], pri: 4 });
  }
  /** 零点钟声 */
  gong(t: number) { this.play('zhong', t, { g: 1.05, bus: 'sky', pri: 6 }); this.play('zhong', t + 0.004, { g: 0.55, bus: 'hit', pri: 6 }); this.play('chau', t, { g: 0.32, rate: 0.9, bus: 'sky', pri: 5 }); this.play('dagu', t, { g: 0.6, rate: 0.85, pri: 5 }); this.onDuck?.(0.6, 3); }

  /* ───────── 火 ───────── */
  private fs: { s: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode } | null = null;
  fuse(on: boolean, k: number, t: number) {
    if (on) { if (!this.fs) { const x = this.bank.get('l_fuse'); if (!x) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = x.b; s.loop = true; g.gain.value = 0; f.type = 'highshelf'; f.frequency.value = 4500; s.connect(f); f.connect(g); g.connect(this.bus.hit); s.start(t); this.fs = { s, g, f }; this.last.fuseP = -9; } const F = this.fs; if (!this.gate('fuseP', t, 0.05)) return; k = clamp(k, 0, 1.5); F.g.gain.setTargetAtTime(0.18 + 0.8 * k, t, 0.06); F.s.playbackRate.setTargetAtTime(0.82 + 0.34 * k, t, 0.1); F.f.gain.setTargetAtTime(lerp(-7, 2, sat(k)), t, 0.1); }
    else if (this.fs) { const { s, g } = this.fs; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.035); s.stop(t + 0.3); this.fs = null; }
  }
  /** 一串 n 响的鞭炮：快慢不匀，偶尔连着两个，最后一个大的 */
  crackers(n: number, pan: number, t: number) { const N = clamp(Math.round(n), 1, this.lite ? 22 : 40), v = this.cue ? 0.62 : 1; let at = t; for (let i = 0; i < N; i++) { const end = i === N - 1 && N > 3; this.play(`bang_${this.g.int(6)}`, at, { g: v * (end ? 0.95 : this.r(0.35, 0.8)), rate: end ? 0.72 : this.r(0.85, 1.4), pan: clamp(pan + this.r(-0.45, 0.45), -1, 1), lp: this.r(5000, 14000), pri: end ? 3 : 2 }); at += this.g.next() < 0.2 ? this.r(0.012, 0.022) : this.r(0.038, 0.095) * (end ? 1 : 1 - 0.3 * (i / N)); if (i === N - 2) at += 0.09; } }

  /* ───────── 烟花 ───────── */
  /** 已经响了和排好的花在几时；带长尾巴的在几时 */ private sky: number[] = []; private siz: number[] = [];
  /** 声压：花越大越响，越远越轻、越闷；声音按 340m/s 晚到（终场例外，见 aim）。k = 夜深了几成 */
  private far(dist: number, size: number, t: number) { const k = t > this.lull ? sat((t - this.lull) / 4) : 0, D = Math.max(dist, 0.05) * (1 + 1.3 * k); return { k, g: clamp(Math.pow((Math.max(size, 0.02) / D) * 1.7, 0.62) * (1 - 0.35 * k), 0.05, 1.15), lp: clamp(9200 * Math.exp(-D / 210) + 400, 460, 9200), dl: this.cue ? 0 : Math.min(1.4, Math.max(0, dist) / 340) }; }
  /** 三记重击前后的花不带身子，只留火星，重量全由 hold() 那一下承担；寂静里更不许有 */
  private mute(t: number) { const q = this.cue; if (!q) return false; const x = t - q.org, c = q.c; return (x > c.silence - 0.1 && x < c.burst) || [c.burst, c.climax, c.last].some((h) => x > h - 0.05 && x < h + 0.35); }
  /** 同一阵里已经有几朵。太多就只留响的，免得糊成一片；-1 = 这朵不响了 */
  private crowd(at: number, g: number) {
    const now = this.ctx.currentTime, late = !!this.cue && at > this.cue.org + 70, cap = !this.gala ? 3 : late || this.lite ? 4 : 8; let n = 0; this.sky = this.sky.filter((x) => x > now - 0.5); for (const x of this.sky) if (x > at - 0.45 && x < at + 0.1) n++;
    if (n >= cap || (n > cap / 2 && g < 0.3 && this.g.next() < 0.6)) { this.stat.dropped++; return -1; } this.sky.push(at); return n;
  }
  /** 花的身子。桌面上的小花只是“噗啪”一声；院子里是小礼花；全城上空才是胸口一震。圆的饱满、软的像一口气、脆的几乎没有肚子。kind 不知道就按圆的来 */
  private body(kind: ShellKind | null, at: number, G: number, lp: number, pan: number, size: number, n: number): Live[] {
    const [fam, bv, br, lv, lr] = (kind && BODY[kind]) || ROUND, k = size < 10 ? 0 : size < 32 ? 1 : 2, V = this.g.int(3), rr = this.r(0.92, 1.08), out: Live[] = [], P = (x: string, d: number, v: number, o: PlayO = {}) => { const l = this.play(x, at + d, { g: G * v, lp, pan, bus: 'sky', pri: 2, ...o }); if (l) out.push(l); };
    if (size < 1.6) { P(fam === 'S' ? 'boomS_0' : `bang_${this.g.int(6)}`, 0, 0.7 * bv, { rate: lerp(1.5, 1, size / 1.6) * rr * br }); P('thump_0', 0, 0.5 * lv, { rate: 1.2 * lr }); if (kind === 'heart') P('thump_0', 0.17, 0.42, { rate: 1.45 }); return out; }
    if (kind === 'heart') { this.beatOf(at, G, lp, pan, k, 0); this.beatOf(at + 0.19, G, lp, pan, k, 1); return out; }
    P(`boomL_${k}`, 0, 1.05 * lv, { rate: rr * lr * (k === 0 ? lerp(1.35, 1, size / 10) : 1), lp: Math.max(lp, 900), pan: pan * 0.5, pri: 3 }); P(`boom${fam}_${fam === 'S' ? V & 1 : V}`, 0, 0.85 * bv, { rate: br * lerp(1.25, 0.75, k / 2) * rr, lp: fam === 'D' ? Math.max(lp, 3600) : lp });
    if (k > 0 && n < (this.gala && !this.lite ? 4 : 2) && !(this.cue && at > this.cue.org + 70)) P(`boomT_${V & 1}`, 0.03, 0.62 * lv, { rate: k === 2 ? 0.85 : 1.1, pri: 1 }); return out;
  }
  /** 心形那朵是“扑通、扑通”：i = 第几下 */
  private beatOf(at: number, G: number, lp: number, pan: number, k: number, i: number) { const v = i ? 0.72 : 0.95, r = i ? 1.2 : 0.92, e: PlayO = { bus: 'sky', pan: pan * 0.5, pri: 3 }; this.play(`boomL_${k}`, at, { ...e, g: G * v, lp: Math.max(lp, 1400), rate: r * (k ? 1 : 1.2), dur: 0.34, rel: 0.12 }); this.play(`boomR_${i}`, at, { ...e, g: G * v * 0.55, lp: 1500, rate: 0.72 * r }); }

  /** 终场里提前排好的身子：哪一朵（靠尺寸认）、画面几时炸、声音钉在几时、挤不挤、多响、是哪几声 */
  private due: { size: number; t: number; at: number; n: number; G: number; v: Live[] }[] = [];
  /** 终场的花对着音乐放，不按音速延迟。画面跟的是耳朵里的音乐，等它炸开再出声，总要晚上一个输出延迟再加一帧；
   *  好在升空那一刻就知道几时炸，于是身子现在就排好，钉在爆点所在的十六分音符上，和鼓点落在同一个采样。
   *  同一拍上的几朵合成一记，低频只留一份、推响一点，不会互相抵消或糊成一团。花型的尾巴、环音、噼啪由 boom() 跟着画面补 */
  private aim(dist: number, size: number, pan: number, dur: number, t: number) {
    const tb = t + dur, at = this.beat.snap(tb - this.beat.lag - 0.05, 4); this.due = this.due.filter((d) => d.t > t - 0.2); if (at < t + 0.03 || this.mute(at)) return;
    const { g, lp } = this.far(dist * 1.1, size, tb), n = this.crowd(at, g), G = g * dB(-1.1 * Math.max(0, n)), d = { size, t: tb, at, n, G, v: [] as Live[] }, lead = size < 1.6 ? undefined : this.due.find((x) => x.v.length > 1 && x.size >= 1.6 && Math.abs(x.at - at) < 0.002); this.due.push(d); if (n < 0) return; pan = clamp(pan, -1, 1) * 0.8;
    if (lead) { const up = Math.min(1.3, Math.hypot(1, G / lead.G)); for (const l of lead.v) { l.v *= up; l.g.setValueAtTime(l.v, this.ctx.currentTime); } const l = this.play(`boomR_${this.g.int(3)}`, at, { g: G * 0.5, rate: this.r(0.85, 1.2), lp, pan, bus: 'sky', pri: 1 }); if (l) d.v.push(l); }
    else d.v = this.body(null, at, G, lp, pan, size, n);
  }
  rise(dist: number, size: number, pan: number, dur: number, t: number) {
    if (this.cue) this.aim(dist, size, pan, dur, t);
    const { lp, dl, k, g: g0 } = this.far(dist * 0.8, size, t); let g = g0; const small = !this.gala, noise = this.bank.get('l_noise'); if (!noise || !this.gate('rise', t, small ? 0.24 : k ? 0.4 : 0.05) || this.busy(t) > this.maxVoices * 0.7) return; if (small) g *= 0.42; dur = clamp(dur, 0.15, 4); const at = t + dl * 0.8, big = clamp(Math.log10(Math.max(size, 0.1) / 0.3) / 2.2, 0, 1);
    if (size > 6) this.play('boomL_0', at, { g: g * 0.45, rate: lerp(1.6, 1, big), lp: Math.min(lp, 900), pan, bus: 'sky' }); else this.play('wool_1', at, { g: g * 0.8, pan, bus: 'sky' });
    // 三分之二是火药“嘶——”，三分之一带哨子“咻——”。飞得特别久的那一发是整个球上天，哨子一路往上拔
    const hero = dur > 1.7 && size > 20, whistle = hero || (dur > 0.35 && this.g.next() < 0.45 * (1 - k) && this.gate('whistle', at, small ? 2.5 : 1.1)), c = this.ctx, G = c.createGain(), s = c.createBufferSource(), v: Live = { s, g: G.gain, at, end: at + dur + 0.02, pri: hero ? 4 : 1, bus: 'sky', n: whistle ? 3 : 1, a: 0, b: 0, v: g * 0.5, rate: 1, off: 0, env: null }; if (this.fit(v) < at + dur) return;
    const P = side(c, clamp(pan, -1, 1) * 0.8), L = c.createBiquadFilter(); L.type = 'lowpass'; L.Q.value = -3; L.frequency.value = lp; G.connect(L);
    // 没有声像节点可用的设备上直连总线，升空声照样要有
    if (P) { L.connect(P); P.connect(this.bus.sky); } else L.connect(this.bus.sky);
    G.gain.setValueAtTime(0, at); G.gain.linearRampToValueAtTime(g * 0.5, at + Math.min(0.12, dur * 0.2)); G.gain.setValueAtTime(g * 0.5, at + dur * 0.55); G.gain.linearRampToValueAtTime(0, at + dur);
    let keep: unknown[] = []; const b = c.createBiquadFilter(), ng = c.createGain(); s.buffer = noise.b; s.loop = true; b.type = 'bandpass'; b.Q.value = whistle ? 1.6 : 0.9; const f0 = lerp(2600, 1100, big) * this.r(0.85, 1.15); b.frequency.setValueAtTime(f0 * 0.7, at); b.frequency.exponentialRampToValueAtTime(f0 * 2.1, at + dur * 0.7); b.frequency.exponentialRampToValueAtTime(f0 * 1.5, at + dur); ng.gain.value = (whistle ? 0.6 : 1.9) * lerp(1, 1.7, big); s.connect(b); b.connect(ng); ng.connect(G); s.start(at, this.r(0, 2)); s.stop(at + dur + 0.02); s.onended = () => { keep = []; G.disconnect(); if (P) P.disconnect(); L.disconnect(); }; this.enter(v);
    if (whistle) { const o = c.createOscillator(), og = c.createGain(), vb = c.createOscillator(), vg = c.createGain(), w0 = this.r(1500, 2100) * lerp(1.15, 0.8, big); o.type = 'triangle'; o.frequency.setValueAtTime(w0, at); const wk = hero ? 1 : this.g.int(3), up = hero ? 2.1 : this.r(1.35, 1.75); if (wk === 0) { o.frequency.exponentialRampToValueAtTime(w0 * up, at + dur * 0.6); o.frequency.exponentialRampToValueAtTime(w0 * up * 0.8, at + dur); } else if (wk === 1) o.frequency.exponentialRampToValueAtTime(w0 * up, at + dur); else { o.frequency.setValueAtTime(w0 * up, at); o.frequency.exponentialRampToValueAtTime(w0 * 0.82, at + dur); } vb.frequency.value = this.r(19, 27); vg.gain.value = w0 * 0.022; vb.connect(vg); vg.connect(o.frequency); og.gain.value = 0.2; o.connect(og); og.connect(G); o.start(at); vb.start(at); o.stop(at + dur + 0.02); vb.stop(at + dur + 0.02); keep = [o, vb]; }
  }
  boom(kind: ShellKind, dist: number, size: number, pan: number, t: number) {
    const { g, lp, dl, k: calm } = this.far(dist, size, t), cue = this.cue, side = !this.gala, i = cue ? this.due.findIndex((d) => d.size === size && Math.abs(d.t - t) < 0.15) : -1, pre = i < 0 ? null : this.due.splice(i, 1)[0]; let at = t + dl; pan = clamp(pan, -1, 1) * 0.8;
    // 没能提前排的（直接在天上炸开的）：五十毫秒内就有一个十六分音符的，等一等正好落上去；拍点刚过的立刻响，不往后拖
    if (cue) { const b = this.beat.snap(t - 0.035, 4); at = !pre && b > t && b - t < 0.05 ? b : t; }
    const n = pre ? pre.n : this.crowd(at, g); if (n < 0) return;
    const G = g * dB(-1.1 * n) * (side ? 0.5 : 1), P = (x: string, d: number, v: number, o: PlayO = {}) => this.play(x, at + d, { g: G * v, lp, pan, bus: 'sky', pri: 2, ...o }), V = this.g.int(3), rr = this.r(0.92, 1.08), k = size < 10 ? 0 : size < 32 ? 1 : 2;
    if (kind === 'comet') { P('whoosh', 0, 0.9, { rate: 1.3 }); return; }
    if (kind === 'fountain') { if (this.gate('fount', at, side ? 0.7 : 0.25)) P('willow', 0, 2, { rate: 1.35, dur: side ? 1.2 : 2.2, rel: 0.5, lp: Math.max(lp, 5000) }); return; }
    if (pre) { if (kind === 'heart' && size >= 1.6) this.beatOf(Math.max(at, pre.at + 0.19), G, lp, pan, k, 1); else if (BODY[kind]?.[0] === 'S') P(`boomS_${V & 1}`, 0, 0.5, { rate: lerp(1.25, 0.75, k / 2) * rr }); } else if (!this.mute(at)) this.body(kind, at, G, lp, pan, size, n);
    // 沙沙、噼啪这类长尾巴：同时最多几条，游玩时还要截短，不然会连成一片噪声盖住音乐
    this.siz = this.siz.filter((x) => x > at - (side ? 0.9 : 0.6)); const tail = !/^(ring|saturn|heart|crossette)$/.test(kind); if (tail && this.siz.length >= (side ? 1 : 4)) return; if (tail) this.siz.push(at);
    const A = Math.max(0.35, Math.min(1, size / 12)), hi: PlayO = { lp: Math.max(lp, lerp(5200, 1500, calm)), pri: 1, ...(side ? { dur: 0.55, rel: 0.55 } : {}) }, B = (p: Pitched, d: number, dt: number, v: number, o: PlayO = {}) => this.note(p, this.deg(d), at + dt, { g: G * v, pan, bus: 'sky', pri: 1, lp: Math.max(lp, 3000), ...o });
    switch (kind) {
      case 'peony': P(`crkl_${V}`, 0.1, 0.5 * A, { rate: 1.1, ...hi }); break;
      case 'chrys': P('willow', 0.12, 1.8, { rate: 1.3, ...hi }); break;
      case 'willow': P('willow', 0.1, 2.1, { rate: 0.86, ...hi }); break;
      case 'palm': for (let i = 0; i < 3; i++) P('whoosh', 0.06 + i * 0.13, 0.5 - i * 0.08, { rate: 0.82 - i * 0.1, pan: clamp(pan + (i - 1) * 0.5, -1, 1), dur: 0.5, rel: 0.4, lp: Math.max(lp, 3200), pri: 1 }); P(`crkl_${V}`, 0.55, 0.5, hi); break; // 几条粗火带弯下来
      case 'crackle': P(`crkl_${V}`, 0.05, 2, { rate: rr, ...hi }); break;
      case 'thousand': P('many', 0, 1.7, { rate: rr, ...hi, lp: Math.max(lp, 3800), pri: 2 }); P(`crkl_${V}`, 0.5, 0.9, { rate: 0.92, ...hi, pan: -pan }); break;
      case 'strobe': P('strobe', 0.1, 2.3, hi); break;
      case 'swarm': P('swarm', 0.05, 1.6, hi); break;
      // 十字开花：静一下，五颗子弹各自再炸一次，清清楚楚
      case 'crossette': for (let i = 0; i < 5; i++) P(`bang_${this.g.int(6)}`, 0.42 + i * this.r(0.03, 0.055), 0.95, { rate: this.r(0.95, 1.4), pan: clamp(pan + this.r(-0.6, 0.6), -1, 1), lp: Math.max(lp, 4600) }); break;
      case 'ring': B('halo', 5, 0.015, 0.85); B('halo', 7, 0.015, 0.4, { pan: -pan }); break;
      case 'saturn': B('halo', 3, 0.015, 0.8); B('halo', 8, 0.12, 0.95, { pan: clamp(pan + 0.4, -1, 1) }); B('bell', 13, 0.12, 0.34); break; // 先张开球，再亮出那一圈
      case 'heart': B('bell', 5, 0.38, 0.5); B('bell', 7, 0.38, 0.4); B('bell', 9, 0.5, 0.34); break;
      // 认得出形状的那几朵：炸开时带一把亮晶晶的和弦，像在说“看，是它”；写字是一支筝扫过去，一笔一笔亮起来
      case 'shape': [5, 7, 8, 10, 12].forEach((d, i) => this.note(i & 1 ? 'bell' : 'metal', this.deg(d), this.beat.snap(at + 0.02, 4) + i * 0.0625, { g: G * 0.4, pan: -0.6 + i * 0.3, bus: 'sky', pri: 2 })); P('strobe', 0.25, 0.8, hi); break;
      case 'text': for (let i = 0; i < 10; i++) this.note('zheng', this.deg(3 + i), at + 0.05 + i * 0.045, { g: G * (0.42 + 0.025 * i), pan: -0.7 + i * 0.155, bus: 'sky', pri: 2, dur: 0.5, rel: 0.4 }); B('halo', 10, 0.52, 0.5); break;
    }
  }

  private hits: Live[] = []; /** 终场进行中：终曲第 0 秒的上下文时间，和几个关键时刻 */ private cue: { org: number; c: Cues } | null = null; private holdId = 0;
  /** 终场的寂静、三记重击、烟花给音乐让路。org = 终曲第 0 秒的上下文时间；暂停再回来会重新调一次，已经过去的部分直接跳到该在的位置。
   *  寂静里除了羊叫一切收声；重击直接钉在音乐的采样点上，不等画面。 */
  hold(org: number, c: Cues) {
    this.unhold(); const n = this.ctx.currentTime, id = ++this.holdId; this.cue = { org, c };
    const auto = (b: BusName, pts: [number, number, number][]) => { const g = this.bus[b].gain; let v = 1; for (const [at, to, d] of pts) { const a = org + at; if (a <= n) v = to; else { g.setValueAtTime(v, a); g.linearRampToValueAtTime(to, a + d); v = to; continue; } g.setValueAtTime(v, n); } };
    const quiet: [number, number, number][] = [[c.silence, 0, 0.22], [c.burst - 0.004, 1, 0.003]]; auto('pick', quiet); auto('hit', quiet); auto('sky', [...quiet, ...SKY.map(([a, d, x, m]): [number, number, number] => [a, dB(this.lite ? m : d), x])].sort((x, y) => x[0] - y[0]));
    // 早早排好；音色还没做好的，做好了再补
    const H = (x: string, at: number, g: number, o: PlayO = {}) => { const t = org + at; if (t < n) return; this.bank.when(x, () => { if (id !== this.holdId || t < this.ctx.currentTime) return; const v = this.play(x, t, { g, bus: 'cue', pri: 9, ...o }); if (v) this.hits.push(v); }); };
    // 大爆发：胸口一震 + 撕裂 + 大锣开花 + 满天往下掉的火星
    const b = c.burst; H('boomL_2', b, 1.15); H('boomL_1', b + 0.012, 0.6, { rate: 0.9 }); H('boomC_0', b, 1); H('boomC_2', b + 0.02, 0.6, { rate: 0.7 }); H('dagu', b, 0.8); H('chau', b, 0.6, { dur: 2.2, rel: 1.4 }); H('bo', b, 0.7); H('boomT_0', b + 0.05, 0.8, { rate: 0.8 }); H('willow', b + 0.12, 1.7, { rate: 0.85, dur: 1.8, rel: 1.2 }); H('crkl_1', b + 0.5, 0.9, { rate: 0.9 }); H('willow', b + 1.5, 2.3, { rate: 0.72, atk: 0.7, dur: 2.1, rel: 1.6 }); H('crkl_2', b + 1.9, 0.8, { rate: 0.8 });
    const m = c.climax; H('chau', m, 0.42, { dur: 1.2, rel: 1.2 }); H('boomL_1', m, 0.7); H('boomR_1', m, 0.6, { rate: 0.85 }); H('bo', m, 0.42);
    // 收尾：一击之后烟花让开，露出最后的和弦；锣收得早一点，留一层薄薄的火星往下落
    const e = c.last; this.lull = org + e + 1.5; H('boomL_2', e, 1); H('boomC_1', e, 0.8); H('dagu', e, 0.7); H('chau', e, 0.6, { rate: 0.94, dur: 0.3, rel: 0.8 }); H('daluo', e, 0.42, { rate: 0.9, dur: 0.25, rel: 0.6 }); H('bo', e, 0.55, { dur: 0.3, rel: 0.6 }); H('boomT_1', e + 0.05, 0.3, { rate: 0.8 }); H('willow', e + 0.2, 0.9, { rate: 0.8, lp: 7000 });
  }
  unhold() { const n = this.ctx.currentTime; this.lull = Infinity; this.cue = null; this.holdId++; for (const d of this.due) for (const v of d.v) if (v.at > n) this.kill(v, n); this.due = []; for (const b of ['pick', 'hit', 'sky'] as BusName[]) { const g = this.bus[b].gain; g.cancelScheduledValues(0); g.setValueAtTime(1, n); } for (const v of this.hits) if (v.end > n) { if (v.at > n) this.kill(v, n); else { try { hold(v.g, n); v.g.setTargetAtTime(0, n, 0.12); v.s.stop(n + 0.7); } catch { /* 已停 */ } } } this.hits = []; }

  /* ───────── 界面 ───────── */
  ui(s: 'hover' | 'click' | 'open' | 'close' | 'type' | 'card', t: number) {
    if (!this.gate('ui' + s, t, s === 'hover' ? 0.05 : 0.02)) return; const u = (n: string, g: number, d = 0) => this.play(n, t + d, { g, bus: 'ui', rate: this.r(0.96, 1.05), pri: 5 }), N = (p: Pitched, d: number, dt: number, g: number) => this.note(p, this.deg(d), t + dt, { g, bus: 'ui', pri: 5 });
    if (s === 'hover') u('u_hover', 0.8); else if (s === 'click') { u('u_click', 1); N('soft', 5, 0.01, 0.2); } else if (s === 'open') { u('u_open', 0.9); N('soft', 3, 0.03, 0.34); N('soft', 5, 0.1, 0.38); } else if (s === 'close') { u('u_close', 0.9); N('soft', 5, 0.02, 0.32); N('soft', 3, 0.09, 0.3); } else if (s === 'type') this.play('u_type', t, { g: 0.8, bus: 'ui', rate: this.r(0.88, 1.18), pri: 4 }); else { u('u_card', 1); N('bell', 10, 0.12, 0.22); }
  }
  /** 游戏里的声音立刻收住（暂停时用）；界面音不归它管，面板打开的那一声要让它放完 */
  hush(t: number) { this.rl?.stop(t); this.fuse(false, 0, t); for (const v of [...this.live]) if (v.bus !== 'ui') this.kill(v, t); this.spot.at = -9; this.pend = null; this.due = []; }
}
