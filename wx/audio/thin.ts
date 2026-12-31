/** 安卓微信用的“薄”声音上下文。
 *
 *  网页里一声要搭四五个节点：播放源、滤波、音量、声像，再接进总线、混响、压缩。安卓微信的 WebAudio 是微信自己实现的，
 *  官方引擎的适配库在安卓上只用「播放源 → 音量」这两种节点，音量也只直接写 value；别的节点能不能长时间扛住，查不到任何保证。
 *  每秒新建上百个节点、延迟线首尾相接、排一串官方文档没列的包络，正是我们原来干的事。
 *
 *  所以这里把节点、连线、包络全变成 JS 里的几个数，共用代码（src/audio）照旧随便搭；真的那边从头到尾只有固定几路：
 *  每路一个一直接着的音量节点，要响的时候才新建一个播放源插上去。每一拍算出这一声从头到出口一共乘几倍，写进那一路的 value */
import { at, fold, type Line, type Todo } from './line';

/** 真的那边最多同时响几路。共用代码那边最多排 MOST 声，挤的时候在这儿按响度取舍 */ export const VOICES = 12, MOST = 14;
/** 另备两路：被顶掉的那一声在自己那路上把尾巴收完，不会“嗒”一下断掉 */ const SPARE = 2;
/** 每秒最多新开几声，攒着没用的最多一口气开几声。超了就丢不要紧的；要紧的照开，算欠账，欠到同样多就不往下记了，不然热闹过后轻声要哑好几秒 */ const RATE = 18, BURST = 10;
/** 提前这么久把播放源交出去，开头才对得准 */ const AHEAD = 0.06;
/** 小声到这个地步就别占一路了 */ const FAINT = 0.004;
/** 出口乘几倍；各路加起来（按能量算）最多多响，超了整个往下压。没有真的压缩器兜底，这两个数是在模拟环境里量着峰值定的 */ const OUT = 0.9, CEIL = 0.3;
/** 响度包络一格是几分之一秒，跟 bank.ts 一样 */ const HZ = 20;
const box = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface RealSource { buffer: AudioBuffer | null; loop: boolean; playbackRate: { value: number }; connect(n: unknown): void; disconnect(): void; start(t?: number, off?: number): void; stop(t?: number): void }
interface RealGain { gain: { value: number }; connect(n: unknown): void }
/** 微信给的那个 */
export interface Real { currentTime: number; state: string; sampleRate: number; destination: unknown; onstatechange: unknown; createGain(): RealGain; createBufferSource(): RealSource; createBuffer(ch: number, n: number, sr: number): AudioBuffer; decodeAudioData(b: ArrayBuffer, yes: (x: AudioBuffer) => void, no?: (e: unknown) => void): unknown; resume(): Promise<void> | void; suspend(): Promise<void> | void; close?(): Promise<void> | void }

/** 每件波形的响度包络，切音色的时候顺手交过来，压总音量时要看 */ const shapes = new WeakMap<object, ArrayLike<number>>();
export const outline = (b: AudioBuffer, env: ArrayLike<number>) => { shapes.set(b, env); };

type Out = Part | Param;
/** 一个能排包络的数 */
class Param implements Line {
  q: Todo[] = []; from = 0; near: Todo | null = null; /** 别的节点接在它上面，把自己的输出加进来（颤音） */ mods: Part[] = [];
  constructor(private c: Thin, public v: number) {}
  get value() { return at(this, this.c.currentTime); }
  set value(x: number) { this.q.length = 0; this.near = null; this.v = x; this.from = 0; }
  /** 还没到的时刻只看不结：结掉了，回头再问早一点的就答不对 */
  now(t: number) { const v = t <= this.c.clock ? fold(this, t) : at(this, t); return this.mods.length ? v + this.c.wobble(this, t) : v; }
  private put(e: Todo) { /* 前面什么都没排就叫它走斜线：从此刻的值走起 */ if ((e.k === 'line' || e.k === 'expo') && !this.q.length) { const n = this.c.currentTime; this.v = at(this, n); this.from = n; this.near = null; } let i = this.q.length; while (i && this.q[i - 1].t > e.t) i--; this.q.splice(i, 0, e); return this; }
  setValueAtTime(v: number, t: number) { return this.put({ k: 'set', v, t, d: 0 }); }
  linearRampToValueAtTime(v: number, t: number) { return this.put({ k: 'line', v, t, d: 0 }); }
  exponentialRampToValueAtTime(v: number, t: number) { return this.put({ k: 'expo', v, t, d: 0 }); }
  setTargetAtTime(v: number, t: number, d: number) { return this.put({ k: 'near', v, t, d: Math.max(1e-4, d) }); }
  setValueCurveAtTime(a: ArrayLike<number>, t: number, d: number) { return this.put({ k: 'curve', v: 0, t, d, a }); }
  cancelScheduledValues(t: number) { const n = this.c.currentTime, v = at(this, n), on = this.q.some((e) => e.k === 'curve' && e.t < t && e.t + e.d > t); this.q = this.q.filter((e) => e.t < t && !(e.k === 'curve' && e.t + e.d > t)); if (on) { this.q.length = 0; this.near = null; this.v = v; this.from = n; } return this; }
  cancelAndHoldAtTime(t: number) { const v = at(this, t); this.q = this.q.filter((e) => e.t < t && !(e.k === 'curve' && e.t + e.d > t)); return this.put({ k: 'set', v, t, d: 0 }); }
}

/** 一个节点。k 是它自己乘几倍，下面各种各样的只差这一句 */
class Part {
  outs: Out[] = []; private stamp = -1; private sum = 0; /** 有的代码会设，用不上 */ channelCount = 2; channelCountMode = 'max'; curve: unknown = null; oversample = 'none';
  constructor(protected c: Thin, readonly kind: string, private times = 1) {}
  k(_t: number): number { return this.times; }
  connect(n: Out) { if (!n) { this.c.bad('接到了空节点上'); return n; } if (!this.outs.includes(n)) { this.outs.push(n); if (n instanceof Param) n.mods.push(this); } return n; }
  disconnect(n?: Out) { for (const o of n ? [n] : this.outs) if (o instanceof Param) o.mods = o.mods.filter((m) => m !== this); this.outs = n ? this.outs.filter((o) => o !== n) : []; }
  /** 从它的进口到总出口一共乘几倍。总线那几级大家都要走，这一拍算过就不再算 */
  through(t: number): number { if (this.stamp === this.c.turn) return this.sum; this.stamp = this.c.turn; this.sum = 0; const k = this.k(t); return (this.sum = k < 1e-5 ? 0 : k * this.after(t)); }
  after(t: number): number { let s = 0; for (const o of this.outs) if (o instanceof Part) s += o.through(t); return s; }
}
class Gain extends Part { gain: Param; constructor(c: Thin) { super(c, 'gain'); this.gain = new Param(c, 1); } override k(t: number) { return Math.max(0, this.gain.now(t)); } }
class End extends Part { constructor(c: Thin) { super(c, 'end'); } override after() { return 1; } }
/** 滤波、压缩、削顶、声像都没有真的，只估一估它们会让这一声轻多少 */
class Filter extends Part {
  type = 'lowpass'; frequency: Param; Q: Param; gain: Param; constructor(c: Thin) { super(c, 'filter'); this.frequency = new Param(c, 350); this.Q = new Param(c, 1); this.gain = new Param(c, 0); }
  override k(t: number) { const f = Math.max(60, this.frequency.now(t)); this.Q.now(t); this.gain.now(t); return this.type === 'lowpass' ? Math.min(1, Math.pow(f / 9000, 0.3)) : this.type === 'bandpass' ? Math.min(1, Math.sqrt(f / Math.max(0.3, this.Q.v) / 16000)) : 1; }
}
/** 压缩器自带的补偿增益，外面那级会除回去（见 nodes.ts 的 makeup） */
class Squash extends Part { threshold: Param; knee: Param; ratio: Param; attack: Param; release: Param; constructor(c: Thin, up: number) { super(c, 'squash', up); const P = () => new Param(c, 0); this.threshold = P(); this.knee = P(); this.ratio = P(); this.attack = P(); this.release = P(); } }
/** 振荡器只当颤音用（接在别的数上）；自己出声的那种（烟花的哨音）就不响了 */
class Osc extends Part {
  type = 'sine'; frequency: Param; detune: Param; onended: (() => void) | null = null; private ph = 0; private last = -1; private from = Infinity; to = Infinity; constructor(c: Thin) { super(c, 'osc'); this.frequency = new Param(c, 440); this.detune = new Param(c, 0); }
  start(t = 0) { this.from = t; this.c.join(this); } stop(t = 0) { this.to = Math.max(t, this.c.currentTime); }
  wave(t: number) { if (t < this.from || t >= this.to) return 0; const ph = (this.ph + (this.last >= 0 && t > this.last ? Math.min(0.5, t - this.last) * this.frequency.now(t) : 0)) % 1; if (t <= this.c.clock && t > this.last) { this.ph = ph; this.last = t; } return Math.sin(ph * Math.PI * 2); }
  finish() { const f = this.onended; this.onended = null; try { f?.(); } catch (e) { console.warn(e); } }
}
/** 播放源。真的那个等轮到它响才建 */
class Source extends Part {
  buffer: AudioBuffer | null = null; loop = false; loopStart = 0; loopEnd = 0; playbackRate: Param; detune: Param; onended: (() => void) | null = null;
  /** 几时起、从哪儿起、波形几时放完、几时叫停、归总几时完 */ t0 = 0; off = 0; over = Infinity; halt = Infinity; end = Infinity; /** 占着哪一路 */ seat: Seat | null = null; /** 没抢到位子，悄悄走完 */ mute = false; done = false; /** 是整首的曲子：不跟音效抢，也从不让位（旧安卓微信的配乐走这儿） */ tune = false;
  constructor(c: Thin) { super(c, 'source'); this.playbackRate = new Param(c, 1); this.detune = new Param(c, 0); }
  /** t 时刻起头，波形几时放完。速度会滑的，按最慢的算，宁可晚收也别截掉尾巴 */ private natural(t: number) { const b = this.buffer; return this.loop || !b ? Infinity : t + (b.duration - this.off) / box(Math.min(this.playbackRate.v, ...this.playbackRate.q.map((e) => e.v)), 0.25, 2); }
  /** 起头的时刻定下来（主线程卡过一下，会比排好的晚） */ begin(t: number) { this.t0 = t; this.over = this.natural(t); this.end = Math.min(this.over, this.halt); }
  start(t = 0, off = 0) { if (!this.buffer) { this.c.bad('没有波形就叫它响'); return; } this.off = Math.max(0, off); this.tune = !this.loop && this.buffer.duration > 30; this.begin(Math.max(t, this.c.currentTime)); this.c.take(this); }
  stop(t = 0) { this.halt = Math.max(t, this.c.currentTime); this.end = Math.min(this.over, this.halt); if (this.end <= this.t0) this.c.cut(this); }
  /** 放多快。穿过带通的噪声没有真的滤波，就靠快慢把它的“颜色”往上提：升空那一声“嘶”才听得出在往上走 */
  pace(t: number) { const f = this.outs[0], r = this.playbackRate.now(t); return box(f instanceof Filter && f.type === 'bandpass' ? (r * f.frequency.now(t)) / 1700 : r, 0.25, 2); }
}
/** 真的一路。v、r 是上回写进去的音量和速度；free 是几时空下来的，刚停的歇一口气再用；quiet 是几时起没声了 */
interface Seat { g: RealGain; s: RealSource | null; who: Source | null; env: ArrayLike<number> | null; v: number; r: number; free: number; quiet: number; /** 被顶掉了，正在收尾 */ out: boolean }

export class Thin {
  readonly destination: End; /** 第几拍，给各级缓存用 */ turn = 0; /** 这一拍是几时 */ clock = 0; private seats: Seat[] = []; private line: Source[] = []; private oscs: Osc[] = []; private master: RealGain; private timer: ReturnType<typeof setInterval> | null = null; private tokens = BURST; private filled = 0; /** 总音量压到几成、写进去的是几成、上回几时压的 */ private low = 1; private wrote = 1; private rode = 0;
  /** 数一数：开过几声、丢掉几声、同时最多几路 */ readonly stat = { started: 0, dropped: 0, peak: 0, bad: 0 };
  constructor(readonly real: Real, private up = 1) {
    this.destination = new End(this); const m = (this.master = real.createGain()); m.gain.value = OUT; m.connect(real.destination);
    for (let i = 0; i < VOICES + SPARE; i++) { const g = real.createGain(); g.gain.value = 0; g.connect(m); this.seats.push({ g, s: null, who: null, env: null, v: 0, r: 1, free: -1, quiet: 0, out: false }); }
  }
  get currentTime() { return this.real.currentTime; } get state() { return this.real.state; } get sampleRate() { return this.real.sampleRate; }
  get onstatechange() { return this.real.onstatechange; } set onstatechange(f: unknown) { this.real.onstatechange = f; }
  resume(): Promise<void> { try { return Promise.resolve(this.real.resume()); } catch (e) { return Promise.reject(e); } } suspend(): Promise<void> { try { return Promise.resolve(this.real.suspend()); } catch (e) { return Promise.reject(e); } }
  close(): Promise<void> { if (this.timer) clearInterval(this.timer); this.timer = null; for (const x of this.seats) this.pull(x); this.line.length = this.oscs.length = 0; return Promise.resolve(this.real.close?.()); }
  createBuffer(ch: number, n: number, sr: number) { return this.real.createBuffer(ch, n, sr); }
  decodeAudioData(b: ArrayBuffer, yes: (x: AudioBuffer) => void, no?: (e: unknown) => void) { return this.real.decodeAudioData(b, yes, no); }
  createGain() { return new Gain(this); } createBiquadFilter() { return new Filter(this); } createDynamicsCompressor() { return new Squash(this, this.up); } createOscillator() { return new Osc(this); } createBufferSource() { return new Source(this); }
  /** 削顶曲线的进口正负 1 当正负 2 用（见 src/audio/index.ts 的 desk），所以乘 2 */ createWaveShaper() { return new Part(this, 'shape', 2); }
  /* 没有 createPanner、createDelay、createChannelMerger：nodes.ts 看见没有，就不出左右、不出余音 */

  bad(why: string) { if (this.stat.bad++ < 3) console.warn('声音：' + why); }
  /** 接在 p 上的那些此刻加起来是多少：振荡器自己的波形乘上中间几级 */
  wobble(p: Param, t: number) { let s = 0; const go = (n: Part, k: number, deep: number): void => { if (n instanceof Osc) s += n.wave(t) * k; else if (deep < 4) { const m = n.k(t) * k; if (m) for (const o of this.oscs) if (o.outs.includes(n)) go(o, m, deep + 1); } }; for (const m of p.mods) go(m, 1, 0); return s; }
  join(o: Osc) { if (!this.oscs.includes(o)) this.oscs.push(o); this.wake(); }
  private tick(t: number) { this.clock = t; this.turn++; }

  /** 有一声要响。马上就响的当场安排，往后的先排着 */
  take(s: Source) { this.line.push(s); this.wake(); const t = this.currentTime; if (s.t0 <= t + AHEAD) { this.tick(t); this.sit(s, t); this.ride(t); } }
  cut(s: Source) { if (s.seat) this.pull(s.seat); this.finish(s); }
  private finish(s: Source) { if (s.done) return; s.done = true; const f = s.onended; s.onended = null; try { f?.(); } catch (e) { console.warn(e); } }
  /** t 时刻该乘几倍 */ private level(s: Source, t: number) { this.turn++; return s.after(t); }
  /** 给它找一路。都占满了，就看谁最轻：比它轻得多的让位，不然它自己不响 */
  private sit(s: Source, t: number) {
    if (s.seat || s.mute || s.done || !s.buffer) return; const at0 = Math.max(t, s.t0); let v = 0;
    if (s.loop && s.halt === Infinity) { v = this.level(s, t); if (v < FAINT) return; } // 一直转着的循环声一开始都是零，等它真要响了再占位子
    else { for (const d of [0, 0.03, 0.12, 0.35, 0.8]) if (at0 + d < s.end) v = Math.max(v, this.level(s, at0 + d)); if (v < FAINT && s.tune) return; /* 音乐关着，或者还没淡进来：下一拍再看，从该在的地方接上 */ if (v < FAINT) { s.mute = true; this.stat.dropped++; return; } }
    this.tokens = Math.min(BURST, this.tokens + Math.max(0, t - this.filled) * RATE); this.filled = t; if (this.tokens < 1 && !s.loop && !s.tune && v < 0.25) { s.mute = true; this.stat.dropped++; return; }
    const free = this.seats.filter((e) => !e.who).sort((a, b) => a.free - b.free); let x: Seat | undefined = free[0];
    if (this.seats.reduce((n, e) => n + +(!!e.who && !e.out), 0) >= VOICES || !x) {
      let w: Seat | null = null, lo = s.tune ? Infinity : v * 0.7; for (const e of this.seats) if (e.who && !e.out && !e.who.loop && !e.who.tune && e.v * this.now(e, t) < lo * 0.12) { lo = (e.v * this.now(e, t)) / 0.12; w = e; }
      if (!w) { if (!s.loop && !s.tune) s.mute = true; this.stat.dropped++; return; } w.out = true; w.who!.end = Math.min(w.who!.end, t); if (!x) { const o = w.who!; this.pull(w); this.finish(o); x = w; }
    }
    // 晚了一点点，从头放，开头那一下不能丢；晚得多了才从半截接上
    const late = t - s.t0; if (late > 0 && late < 0.12 && !s.loop && !s.tune) s.begin(t); const rate = s.pace(t), off = s.off + (s.loop || late < (s.tune ? 0 : 0.12) ? 0 : late * rate);
    try {
      const r = this.real.createBufferSource(); r.buffer = s.buffer; if (s.loop) r.loop = true; if (rate !== 1) r.playbackRate.value = rate; r.connect(x.g); x.v = this.level(s, at0); x.g.gain.value = x.v; const w = at0 > t + 0.002 ? at0 : 0, o = off % Math.max(0.01, s.buffer.duration); if (o > 0.001) r.start(w, o); else r.start(w);
      x.s = r; x.who = s; x.r = rate; x.env = shapes.get(s.buffer) ?? null; x.quiet = t; x.out = false; s.seat = x; if (!s.tune) this.tokens = Math.max(-BURST, this.tokens - 1); this.stat.started++; this.stat.peak = Math.max(this.stat.peak, this.busy);
    } catch (e) { this.bad('没响成 ' + String(e)); x.s = null; x.who = null; s.mute = true; }
  }
  /** 腾出一路。已经自己放完的不再叫停；断开以后不留引用 */
  private pull(x: Seat) { const r = x.s, w = x.who, t = this.currentTime; x.s = null; x.who = null; x.env = null; x.out = false; x.free = t; if (w) w.seat = null; if (x.v) try { x.g.gain.value = x.v = 0; } catch { /* 坏了就算了 */ } if (!r) return; if (!w || t < w.over) try { r.stop(); } catch { /* 已经放完了 */ } try { r.disconnect(); } catch { /* 已经断开 */ } }
  private wake() { this.timer ??= setInterval(() => this.step(), 16); }
  /** 一拍：到点的开声，响着的跟上包络，放完的收走 */
  private step() {
    const t = this.currentTime; if (t === this.clock) return; this.tick(t); let gone = false;
    for (const s of this.line) {
      if (s.done) { gone = true; continue; } if (t >= s.end + 0.06) { if (s.seat) this.pull(s.seat); this.finish(s); gone = true; continue; } if (s.t0 > t + AHEAD || s.mute) continue; if (!s.seat) { this.sit(s, t); this.tick(t); continue; }
      // 收声分几拍落下去，一下子写成零会“嗒”一声
      const x = s.seat, w = t >= s.end ? 0 : s.after(Math.max(t, s.t0)), v = w < x.v * 0.4 ? (x.v < 0.002 ? 0 : x.v * 0.4) : w, r = s.pace(t); if (v > FAINT / 2) x.quiet = t;
      // 每写一回都要过一次桥，差不到百分之二的就别写了
      if (Math.abs(v - x.v) > Math.max(0.0015, x.v * 0.02) || (!v && x.v)) x.g.gain.value = x.v = v; if (Math.abs(r - x.r) > 0.012 && x.s) x.s.playbackRate.value = x.r = r;
      // 转着没声的循环，把位子让出来，等要响了再坐回去
      if (s.loop && t - x.quiet > 0.5) this.pull(x);
    }
    if (gone) this.line = this.line.filter((s) => !s.done); for (const o of this.oscs) if (t >= o.to) o.finish(); this.oscs = this.oscs.filter((o) => t < o.to); this.ride(t);
    if (!this.line.length && !this.oscs.some((o) => o.to < Infinity) && this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  /** 这一路的波形此刻多响。往前多看一格，猛的一下来之前就有数 */
  private now(x: Seat, t: number) { const s = x.who, e = x.env; if (!s) return 0; if (!e || !e.length) return 0.15; const i = Math.max(0, Math.floor(((t - s.t0) * x.r + s.off) * HZ)), n = e.length; return s.loop ? Math.max(e[i % n], e[(i + 1) % n]) : i >= n ? 0 : Math.max(e[i], e[Math.min(n - 1, i + 1)]); }
  /** 一起响的太多就整个压一压：压得快，放得慢 */
  private ride(t: number) {
    let p = 0; for (const x of this.seats) if (x.who && x.v) p += (x.v * this.now(x, t)) ** 2; const want = Math.min(1, CEIL / (Math.sqrt(p) + 1e-6)), dt = box(t - this.rode, 0, 0.1); this.rode = t;
    this.low = want < this.low ? want : this.low + (want - this.low) * (1 - Math.exp(-dt / 0.18)); if (Math.abs(this.low - this.wrote) > this.wrote * 0.03 || (this.low > 0.995 && this.wrote !== 1)) { this.wrote = this.low > 0.995 ? 1 : this.low; this.master.gain.value = OUT * this.wrote; }
  }
  /** 一共几路正响着（给黑匣子记） */ get busy() { return this.seats.reduce((n, e) => n + +!!e.who, 0); }
}
