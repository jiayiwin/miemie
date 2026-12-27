/** 音乐播放器：小节线上切歌、两份叠加循环、对得上耳朵的时钟。时间轴都用 AudioContext 时间。 */
import type { Track } from '../contracts';
import type { Beat } from './sfx';
import { FINALE_CUES, TRACKS, TrackMeta } from './tracks';
import { decode } from './nodes';

/** 播完一首大概率轮到谁：提前解码用 */
const NEXT: Record<Track, Track> = { title: 'table', table: 'yard', yard: 'street', street: 'city', city: 'finale', finale: 'title' };
/** 各曲已统一到 -16 LUFS，这里再按“世界变大”略微递增（dB） */
export const TRIM: Record<Track, number> = { title: -2, table: -1.4, yard: -0.7, street: 0, city: 0.5, finale: 1 };
/** 浏览器解 mp3 时可能不裁编码延迟（LAME 576 + 解码器 529 个采样） */
const DELAY = 1105 / 48000;
/** 总线上压缩器的预读延迟（实测 6.0ms） */
const LOOKAHEAD = 0.006;
/** 取歌失败后隔几秒再试。手机网络抖一下，不该让整个区域没有音乐 */
const RETRY = [0, 1, 3, 8, 8, 15, 30, 60];
/** 让位时低频那一路留多少：连同低通一起，听感比平时低 18dB 左右 */
const VEIL = 0.17;
const wait = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000)), V = (t: Track) => Math.pow(10, TRIM[t] / 20);
interface Copy { s: AudioBufferSourceNode; g: GainNode; end: number }
/** org = 文件第 0 秒对应的上下文时间（把循环当成无限长来看）；on = 小节线上正式接手的时刻。
 *  gi 淡入 → dry 直通 / wet 低通（让位用）→ go 淡出。cut = 从何时起淡出、tau 多快，dead = 彻底没声的时刻 */
interface Deck { id: Track; m: TrackMeta; buf: AudioBuffer; off: number; org: number; from: number; on: number; gi: GainNode; dry: GainNode; wet: GainNode | null; go: GainNode; src: Copy[]; seam: number; cut: number; tau: number; dead: number }
export interface PlayOpt { fade?: number; now?: boolean; at?: number }

export class Music implements Beat {
  /** 最近一次点的歌（可能还没到小节线、还没加载完） */ want: Track | null = null;
  /** cur 当家的；old 正要退场的（对拍还得认它一会儿）；decks 所有还可能出声的，一个都不能漏 */
  private cur: Deck | null = null; private old: Deck | null = null; private decks = new Set<Deck>(); private ctx: BaseAudioContext | null = null; private dest: AudioNode | null = null;
  private blobs = new Map<Track, Promise<ArrayBuffer>>(); private bufs = new Map<Track, AudioBuffer>(); private jobs = new Map<Track, Promise<AudioBuffer | null>>(); private asked = new Set<Track>(); private soon: Track | null = null;
  /** 每次点歌、暂停、继续都 +1：还在半路上等数据的旧请求回来一看号不对，就作废 */ private turn = 0; /** 正在等谁的数据 */ private busy: Track | null = null;
  // 虚拟时钟：没声音、没加载完、没解锁时照样走，终场演出不会因此卡住
  private vAt = 0; private vPos = 0; private frozen: number | null = null; private lostT = 0; private held: { id: Track; pos: number } | null = null; private off = 0; private offOk = false; private timer = 0; private opt: PlayOpt = {}; private veiled = false;
  /** 终曲开始 / 继续播时回调：终曲第 0 秒的上下文时间 */ onFinale?: (org: number) => void;
  constructor(private fetchFile: (name: string) => Promise<Blob>, private lite = false) {}
  attach(ctx: BaseAudioContext, dest: AudioNode) { this.ctx = ctx; this.dest = dest; if (this.want && !this.cur) void this.play(this.want, this.opt, true); }
  /** 上下文要整个换掉：记住放到哪儿，旧的全扔；之后 attach 新的，从断的地方接着放 */
  detach() { const w = this.want, d = this.cur?.id === w ? this.cur : null; if (w && this.frozen === null) { const p = d ? this.wrap(d.m, Math.max(0, this.now - d.org)) : this.vPos + this.clock() - this.vAt; this.vPos = p; this.vAt = this.clock(); this.opt = { at: p }; } this.turn++; this.busy = null; for (const x of this.decks) for (const c of x.src) { c.s.onended = null; try { c.s.stop(); } catch { /* 没响过 */ } } this.decks.clear(); this.cur = this.old = null; this.ctx = null; this.dest = null; this.offOk = false; }


  /* ───────── 加载 ───────── */
  private bytes(t: Track) { let p = this.blobs.get(t); if (!p) { p = this.fetchFile(TRACKS[t].file).then((b) => b.arrayBuffer()); p.catch(() => this.blobs.delete(t)); this.blobs.set(t, p); } return p; }
  /** 该留在内存里的：正在响的、点了的、暂停留着的、马上要用的，再加接下来一两首。
   *  零点静场和终曲是画面最吃资源的时候，只留用得着的；标题曲等终曲收尾了再解，它晚到两秒有淡入盖着 */
  private get keep(): Set<Track> {
    const w = this.want, k = new Set<Track>(); for (const x of [w, this.held?.id, this.soon]) if (x) k.add(x); for (const d of this.decks) k.add(d.id);
    if (w && (w !== 'finale' || this.time() > FINALE_CUES.last)) { k.add(NEXT[w]); if (!this.lite && w !== 'city' && w !== 'finale') k.add(NEXT[NEXT[w]]); } return k;
  }
  private trim() { const k = this.keep; for (const t of [...this.bufs.keys()]) if (!k.has(t)) this.bufs.delete(t); for (const t of this.asked) if (k.has(t) && !this.bufs.has(t)) void this.load(t); }
  private load(t: Track): Promise<AudioBuffer | null> {
    const b = this.bufs.get(t); if (b) return Promise.resolve(b); let j = this.jobs.get(t);
    // 解不开的数据别留着，不然再试拿到的还是同一份坏的
    if (!j) { j = (async () => { try { const raw = await this.bytes(t), d = await decode(raw.slice(0)); this.jobs.delete(t); this.bufs.set(t, d); this.trim(); return d; } catch (e) { this.jobs.delete(t); this.blobs.delete(t); console.warn('音乐没能加载：' + t, e); return null; } })(); this.jobs.set(t, j); }
    return j;
  }
  /** 拿到整轨为止：失败了隔一会儿再试，直到成功或者已经不想听它了 */
  private async need(t: Track, turn: number): Promise<AudioBuffer | null> { this.busy = t; for (const w of RETRY) { if (w) await wait(w); if (turn !== this.turn) return null; const b = await this.load(t); if (turn !== this.turn) return null; if (b) { this.busy = null; return b; } } this.busy = null; return null; }
  async preload(t: Track, soon = false) { this.asked.add(t); if (soon) this.soon = t; if (this.keep.has(t)) await this.load(t); else await this.bytes(t).then(() => undefined, () => undefined); }
  loaded(t: Track) { return this.bufs.has(t); }
  /** 解码后占多少兆，调试用 */
  get mem() { let n = 0; for (const b of this.bufs.values()) n += b.length * b.numberOfChannels * 4; return n / 1048576; }

  /* ───────── 播放 ───────── */
  private get now() { return this.ctx?.currentTime ?? 0; }
  private deck(id: Track, buf: AudioBuffer, from: number, on: number, pos: number, fin: number): Deck {
    const c = this.ctx!, m = TRACKS[id], gi = c.createGain(), dry = c.createGain(), go = c.createGain(), L = buf.length / buf.sampleRate, off = L - m.dur > 0.012 ? DELAY : 0; go.gain.value = V(id);
    if (fin > 0.001) { gi.gain.setValueAtTime(0, from); gi.gain.linearRampToValueAtTime(1, from + fin); } gi.connect(dry); dry.connect(go); go.connect(this.dest!);
    const d: Deck = { id, m, buf, off, org: from - pos, from, on, gi, dry, wet: null, go, src: [], seam: Infinity, cut: Infinity, tau: 1, dead: Infinity }; this.copy(d, from, pos, false); this.decks.add(d); this.cur = d; if (!this.timer) this.timer = setInterval(this.pump, 400) as unknown as number; return d;
  }
  /** 从文件的 pos 处起一份；带循环的话排好它自己的淡出，并记下接缝时刻 */
  private copy(d: Deck, at: number, pos: number, seamIn: boolean) {
    pos = Math.max(0, pos); at = Math.max(0, at); const c = this.ctx!, s = c.createBufferSource(), g = c.createGain(), { loop, xf } = d.m; s.buffer = d.buf; s.connect(g); g.connect(d.gi); const eq = xf > 0.2; // 旋律相同的两处用等增益，独奏前的余音用等功率
    const ramp = (t: number, up: boolean) => { if (!eq) { g.gain.setValueAtTime(up ? 0 : 1, t); g.gain.linearRampToValueAtTime(up ? 1 : 0, t + xf); } else { const n = 33, v = new Float32Array(n); for (let i = 0; i < n; i++) { const u = ((i / (n - 1)) * Math.PI) / 2; v[i] = up ? Math.sin(u) : Math.cos(u); } g.gain.setValueCurveAtTime(v, t, xf); } };
    if (seamIn) ramp(at, true); s.start(at, d.off + pos); let end = at + d.m.dur - pos;
    if (loop) { const seam = at + (loop[1] - pos); ramp(seam - xf / 2, false); end = seam + xf / 2 + 0.01; s.stop(end); d.seam = seam; } d.src.push({ s, g, end }); s.onended = () => { g.disconnect(); d.src = d.src.filter((x) => x.s !== s); };
  }
  /** 从 t 起用 fade 秒左右淡出；已经在退场的不动它 */
  private kill(d: Deck, t: number, fade: number) { if (d.dead !== Infinity) return; const g = d.go.gain; d.cut = t; d.tau = Math.max(0.004, fade / 4); d.dead = t + fade * 1.7 + 0.03; g.cancelScheduledValues(t); g.setValueAtTime(V(d.id), t); g.setTargetAtTime(0, t, d.tau); this.end(d); }
  private end(d: Deck) { for (const c of d.src) try { c.s.stop(d.dead); } catch { /* 已停 */ } }
  /** 全场立刻收声，不管原来各自排了什么（包括还在等小节线的）。暂停、被系统打断、重新对时都走这里 */
  private halt(fade: number) { const n = this.now; for (const d of this.decks) { if (d.dead <= n) continue; const g = d.go.gain, v = n <= d.cut ? V(d.id) : V(d.id) * Math.exp(-(n - d.cut) / d.tau); g.cancelScheduledValues(n); g.setValueAtTime(v, n); g.linearRampToValueAtTime(0, n + fade); d.cut = n; d.tau = fade / 4; d.dead = d.from > n ? n : n + fade + 0.005; this.end(d); } this.cur = this.old = null; }
  /** 每秒跑几次：提前几秒把下一份循环排进去；收走已经没声的 */
  private pump = () => {
    const n = this.now; let gone = false; for (const d of this.decks) if (d.m.loop && d.dead === Infinity) while (d.seam - n < 7) this.copy(d, d.seam - d.m.xf / 2, d.m.loop[0] - d.m.xf / 2, true); else if (d.dead < n - 0.1) { d.go.disconnect(); this.decks.delete(d); if (this.old === d) this.old = null; if (this.cur === d) this.cur = null; gone = true; }
    if (gone) this.trim(); if (this.want === 'finale' && !this.asked.has('title') && this.time() > FINALE_CUES.last + 0.5) void this.preload('title');
  };
  music(t: Track | null, o: PlayOpt = {}) {
    if (t && t === this.want && o.at === undefined && !(o.now && t === 'finale') && (!this.ctx || this.frozen !== null || this.cur?.id === t || this.busy === t)) { /* 还是这一首，接着放；最后十秒闷住的要放开，不然重来一局一直闷着 */ this.veil(false); return; }
    this.want = t; this.opt = o; this.held = null; this.veiled = false; if (t) this.soon = null; if (t === 'finale') this.asked.delete('title'); const turn = ++this.turn; this.busy = null;
    this.vAt = this.clock(); this.vPos = t ? (o.at ?? Math.max(0, TRACKS[t].entry - TRACKS[t].lead)) : 0;
    if (!t) { const d = this.cur; this.cur = null; if (d && this.ctx) { const f = o.fade ?? 1.6, at = o.now || f > 1.2 ? this.now + 0.01 : this.barOf(d, this.now, 0.1); if (d.from > this.now) this.halt(Math.min(f, 0.8)); else { this.kill(d, at, f); this.old = d; } } this.soon = 'finale'; this.trim(); void this.preload('finale', true); return; } // 静场之后只会是终曲
    this.asked.add(t); if (this.frozen !== null) { this.held = { id: t, pos: this.vPos }; void this.load(t); return; } if (this.ctx) void this.play(t, o, false, turn); else void this.preload(t);
  }
  private async play(id: Track, o: PlayOpt, late: boolean, turn = ++this.turn) { try { await this.start(id, o, late, turn); } catch (e) { console.warn('音乐没能播放：' + id, e); } }
  private async start(id: Track, o: PlayOpt, late: boolean, turn: number) {
    let b = this.bufs.get(id) ?? null; if (!b) { late = true; b = await this.need(id, turn); } if (!b || turn !== this.turn || !this.ctx || this.frozen !== null) return;
    const n = this.now, m = TRACKS[id]; let cur = this.cur, bar = 0;
    // 上一首点了还没出声（在等小节线）：撤掉它，由更早的那首接着当“旧的”，还在那条小节线上换
    if (cur && cur.from > n + 0.005) { bar = cur.on; cur.dead = n; this.end(cur); cur = this.old; } const old = cur && cur.dead > n && (cur.m.loop || n - cur.org < cur.m.dur - 0.5) ? cur : null; if (cur && !old) cur.dead = Math.min(cur.dead, n);
    let from = n + 0.03, on = from, pos = o.at ?? Math.max(0, m.entry - m.lead), fin = 0.004;
    if (!m.loop && late) { pos = this.vPos + this.clock() - this.vAt + 0.03 + this.lag; fin = 0.12; if (pos > m.dur - 0.1) return; } // 终曲来晚了：追上虚拟时钟
    else if (old && !o.now) { on = bar > n + m.lead + 0.05 ? bar : this.barOf(old, n, 0.6); from = Math.max(n + 0.02, on - (o.at === undefined ? m.lead : 0)); pos = (o.at ?? m.entry) - (on - from); fin = on - from > 0.02 ? Math.min(0.35, (on - from) * 0.8) : 0.0015; if (o.fade && o.fade > 1.4) fin = Math.max(fin, o.fade * 0.3); }
    else if (o.fade || (late && m.loop)) fin = Math.min(1.2, Math.max(late ? 0.5 : 0, (o.fade ?? 0) * 0.45));
    if (old) this.kill(old, Math.max(on - 0.012, old.from), o.fade ?? 0.7); this.old = old; const d = this.deck(id, b, from, on, pos, fin); this.pump(); this.trim(); if (!m.loop) this.onFinale?.(d.org);
  }

  /* ───────── 让位 ───────── */
  /** 最后十秒音乐退到墙后面去：从下一拍起低通、压低，拍子交给倒计时的大鼓。换歌自动恢复 */
  veil(on: boolean) { if (on === this.veiled) return; this.veiled = on; if (this.cur && this.frozen === null) this.shade(this.cur, on, this.snap(this.now + 0.02, 1), 0.12); }
  private shade(d: Deck, on: boolean, t: number, tau: number) {
    if (!d.wet) { if (!on) return; const c = this.ctx!; d.wet = c.createGain(); d.wet.gain.value = 0; let n: AudioNode = d.gi; for (let i = 0; i < 2; i++) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = -3; n.connect(f); n = f; } n.connect(d.wet); d.wet.connect(d.go); }
    for (const [p, v] of [[d.dry.gain, on ? 0 : 1], [d.wet.gain, on ? VEIL : 0]] as const) { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tau); }
  }

  /* ───────── 暂停：记住位置，停掉，回来接着放 ───────── */
  freeze(on: boolean) {
    if (on === (this.frozen !== null)) return; const n = this.now, turn = ++this.turn; this.busy = null;
    if (on) { const w = this.want, d = this.cur?.id === w ? this.cur : null; if (w) this.held = { id: w, pos: d ? this.wrap(d.m, Math.max(d.from - d.org, n - d.org)) : this.vPos + this.clock() - this.vAt }; this.frozen = performance.now() / 1000; this.halt(this.asleep === null ? 0.1 : 0.004); }
    else { this.lostT += performance.now() / 1000 - this.frozen!; this.frozen = null; const h = this.held; this.held = null; if (!h || this.want !== h.id) return; this.vPos = h.pos; this.vAt = this.clock(); this.opt = { at: h.pos }; if (this.ctx) void this.resume(h.id, h.pos, turn); }
  }
  private async resume(id: Track, pos: number, turn: number) {
    try { const b = this.bufs.get(id) ?? (await this.need(id, turn)); if (!b || turn !== this.turn || !this.ctx || this.frozen !== null) return; const m = TRACKS[id], p = m.loop ? pos : this.vPos + this.clock() - this.vAt + 0.03 + this.lag; if (p >= m.dur - 0.05) return; const f = this.now + 0.03, d = this.deck(id, b, f, f, p, 0.2); if (this.veiled) this.shade(d, true, f, 0.001); this.pump(); if (!m.loop) this.onFinale?.(d.org); }
    catch (e) { console.warn('音乐没能继续：' + id, e); }
  }
  /** 上下文被系统打断又恢复后，终曲重新追上虚拟时钟 */
  resync() { const d = this.cur; if (!d || d.m.loop || !this.ctx) return; const v = this.vPos + this.clock() - this.vAt, a = this.now - d.org; if (Math.abs(v - a) < 0.12) return; this.halt(0.05); void this.resume(d.id, v, ++this.turn); }

  /* ───────── 时钟 ───────── */
  private clock() { return Math.min(this.frozen ?? Infinity, this.asleep ?? Infinity, performance.now() / 1000) - this.lostT; }
  private asleep: number | null = null;
  /** 页面隐藏：上下文会被挂起，虚拟时钟跟着停 */
  sleep(on: boolean) { const p = performance.now() / 1000; if (on) this.asleep ??= p; else if (this.asleep !== null) { if (this.frozen === null) this.lostT += p - this.asleep; this.asleep = null; } }
  /** 排进去到耳朵听见差几秒 */
  get lag() { return Math.min(0.3, Math.max(0, this.now - this.audible())); }
  private wrap(m: TrackMeta, p: number) { if (!m.loop) return Math.min(p, m.dur); const [a, b] = m.loop; return p < b ? p : a + ((p - a) % (b - a)); }
  /** 此刻从喇叭里出来的，是上下文时间轴上的哪一刻（扣掉输出延迟，并把系统时间戳的抖动滤平） */
  audible(): number {
    const c = this.ctx as AudioContext, t = c.currentTime, p = performance.now() / 1000; let a = t - (c.outputLatency || c.baseLatency || 0.012);
    try { const s = c.getOutputTimestamp?.(); if (s?.performanceTime && s.contextTime) { const e = s.contextTime + p - s.performanceTime / 1000; if (e > t - 0.6 && e < t + 0.03) a = e; } } catch { /* 老浏览器没有 */ }
    const o = a - p; if (!this.offOk || Math.abs(o - this.off) > 0.05) { this.off = o; this.offOk = true; } else this.off += (o - this.off) * 0.04; return p + this.off - LOOKAHEAD;
  }
  time(): number {
    if (!this.want) return 0; const d = this.cur, c = this.ctx as AudioContext | null; if (this.held) return this.held.pos; if (!d || !c || d.id !== this.want || (c.state !== undefined && c.state !== 'running')) return this.wrap(TRACKS[this.want], this.vPos + this.clock() - this.vAt);
    return this.wrap(d.m, this.audible() - d.org);
  }

  /* ───────── 拍点（给音效对拍用） ───────── */
  /** t 时刻耳朵里的主角是谁：切歌还没到小节线之前，仍是旧的那首 */
  private at(t: number): Deck | null { const c = this.cur, o = this.old; if (c && (t >= c.on - 0.02 || !o || o.dead < t)) return c; return o ?? c; }
  /** t + lead 之后的第一条小节线。标题曲一小节长 3 秒，按半小节算，免得点了开始还要干等 */
  private barOf(d: Deck, t: number, lead: number) { const { grid } = d.m, bar = d.m.bar > 2.5 ? d.m.bar / 2 : d.m.bar, k = Math.ceil((t + lead - d.org - grid) / bar - 1e-4); return d.org + grid + k * bar; }
  nextBar(t: number, lead: number) { const c = this.cur; if (c && c.on > t + 0.05) return c.on; const d = this.at(t); return d ? this.barOf(d, t, lead) : t + Math.max(lead, 1.2); }
  snap(t: number, div: number) { const d = this.at(t); if (!d || this.frozen !== null) return t; const st = 60 / d.m.bpm / div, k = Math.ceil((t - d.org - d.m.grid) / st - 1e-3); return d.org + d.m.grid + k * st; }
  spb() { return 60 / (TRACKS[this.at(this.now)?.id ?? 'table'].bpm || 120); }
  bar(t: number) { const d = this.at(t); return d ? Math.floor((t - d.org - d.m.grid) / d.m.bar + 0.002) : Math.floor(t / 2); }
  private ch = new Map<Track, string[]>();
  chord(t: number) { const d = this.at(t); if (!d) return ''; let l = this.ch.get(d.id); if (!l) this.ch.set(d.id, (l = d.m.chord.split(' '))); return l[Math.floor((this.wrap(d.m, t - d.org) - d.m.grid) / d.m.bar + 0.002)] ?? ''; }
  /** t 时刻该用哪个五声调；还没放音乐就按“想放的那首”来 */
  pentaAt(t: number) { const d = this.at(t); return TRACKS[d?.id ?? this.want ?? 'title'].penta; }
  /** 调试：正在发声的份数、循环接缝还有几秒 */
  get info() { const n = this.now; let k = 0; for (const d of this.decks) if (d.dead > n && d.from <= n) k++; return { want: this.want, deck: this.cur?.id ?? null, decks: k, waiting: this.busy, veiled: this.veiled, seam: this.cur ? this.cur.seam - n : 0, switchIn: this.cur ? this.cur.on - n : 0, mem: this.mem, loaded: [...this.bufs.keys()] }; }
  /** 调试：跳到文件里的某一秒 */
  seek(pos: number) { const w = this.want; if (w) this.music(w, { at: pos, now: true }); }
}
