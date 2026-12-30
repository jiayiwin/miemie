/** 声音引擎的门面。用法：
 *    const au = new GameAudio({ fetchFile: getFile });   // 构造时不碰 AudioContext，只让 Worker 开始合成音色
 *    点击里 await au.unlock(); au.music('title');
 *  没声卡、没解锁、解码失败时所有方法都安静地什么也不做，musicTime() 仍按虚拟时钟走。 */
import type { AudioLike, ShellKind, Track } from '../contracts';
import type { Snd } from '../level/catalog';
import { clamp } from '../core/math';
import { Bank, order } from './bank';
import { Music } from './music';
import { Sfx } from './sfx';
import { FINALE_CUES, FINALE_HITS, TRACKS } from './tracks';
import { able, makeup, open, shut } from './nodes';
export { FINALE_CUES, FINALE_HITS, TRACKS };

export interface Desk { music: GainNode; duck: GainNode; musicVol: GainNode; sfx: GainNode; post: GainNode; end: AudioNode }
/** 音乐底座电平：给音效留出余量 */
const MUSIC_BASE = 0.7;
/** 压缩器自带补偿增益（按 WebAudio 规范的公式），这里除回去，让小声时整条链路是 0dB */
const LIM = { th: -8, knee: 7, ratio: 14 };
/** 调音台：音乐、音效两路 → 总和 → 压缩（当限幅用）→ 软削顶，出来绝不超过 -0.5dBFS */
export function desk(ctx: BaseAudioContext, makeup = 1): Desk {
  const G = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; }, music = G(MUSIC_BASE), duck = G(1), musicVol = G(1), sfx = G(1), sum = G(1), c = ctx.createDynamicsCompressor(), post = G(0.5 / makeup), sh = ctx.createWaveShaper();
  c.threshold.value = LIM.th; c.knee.value = LIM.knee; c.ratio.value = LIM.ratio; c.attack.value = 0.0015; c.release.value = 0.11;
  const N = 4097, cv = new Float32Array(N), a = 0.8, top = 0.944; for (let i = 0; i < N; i++) { const x = ((i / (N - 1)) * 2 - 1) * 2, m = Math.abs(x); cv[i] = m < a ? x : Math.sign(x) * (a + (top - a) * Math.tanh((m - a) / (top - a))); } sh.curve = cv;
  music.connect(duck); duck.connect(musicVol); musicVol.connect(sum); sfx.connect(sum); sum.connect(c); c.connect(post); post.connect(sh); sh.connect(ctx.destination); return { music, duck, musicVol, sfx, post, end: sh };
}
/** 浏览器给压缩器加了多少补偿增益：离线放一段小信号量出来，各家实现都不会错 */
export const measureMakeup = () => makeup(LIM);

const ZT: Track[] = ['table', 'yard', 'street', 'city'];
export class GameAudio implements AudioLike {
  readonly bank: Bank; readonly mus: Music; sfx: Sfx | null = null; ctx: AudioContext | null = null; desk: Desk | null = null;
  readonly lite: boolean; private vol = { music: 0.8, sfx: 0.9 }; protected paused = false; private makeup = 1; private ducks = 0; private duckV = 0; protected ready: Promise<void> | null = null; private frame = 0;
  constructor(o: { fetchFile: (name: string) => Promise<Blob>; lite?: boolean }) {
    this.lite = o.lite ?? (typeof navigator !== 'undefined' && (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (navigator.hardwareConcurrency || 8) <= 4)); this.bank = new Bank(this.lite ? 32000 : 48000); this.mus = new Music(o.fetchFile, this.lite); this.mus.onFinale = (org) => this.sfx?.hold(org, FINALE_CUES);
    // 一进页面就在 Worker 里合成音色，一两秒全部就绪，主线程只管收货。手机上用 32k 采样率：省三分之一内存和电，高频只软一点点
    try { if (able()) this.bank.start(order(this.lite)); void measureMakeup().then((v) => { this.makeup = v; if (this.desk) this.desk.post.gain.value = 0.5 / v; }); } catch { /* 没有 AudioBuffer 的环境 */ }
    if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => this.visible(!document.hidden)); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, () => this.wakeUp(), { passive: true, capture: true }); }
  }
  /* ───────── 生命周期 ───────── */
  unlock(): Promise<void> {
    if (!this.ctx) try {
      this.ctx = open();
      const c = this.ctx; this.desk = desk(c, this.makeup); this.sfx = new Sfx(c, this.bank, this.desk.sfx, this.lite); this.sfx.beat = this.mus; this.sfx.onDuck = (a, t) => this.duck(a, t); this.volume('music', this.vol.music); this.volume('sfx', this.vol.sfx); this.room(this.mus.want); this.mus.attach(c, this.desk.music); c.onstatechange = () => { if (c.state === 'running') this.mus.resync(); };
    } catch (e) { console.warn('这个环境放不了声音', e); this.ctx = null; this.sfx = null; }
    const c = this.ctx; if (!c || c.state === 'running') return Promise.resolve(); this.ready ??= Promise.race([c.resume().catch(() => undefined), new Promise<void>((r) => setTimeout(r, 500))]).then(() => { this.ready = null; }); return this.ready;
  }
  /** 小游戏里，有的手机切出去再回来，旧的上下文就不出声了：整套重搭，曲子从断的地方接着放 */
  protected async rebuild() { const c = this.ctx; if (!c) return; this.mus.detach(); c.onstatechange = null; this.ctx = null; this.desk = null; this.sfx = null; this.ready = null; this.ducks = this.duckV = 0; /* 新的钟从零走起，旧账不能带过来 */ shut(c); await this.unlock(); if (this.paused && this.sfx) (this.sfx as Sfx).out.gain.value = 0; }
  /** 系统打断（来电、切后台）之后，下一次点按把声音接回来 */
  protected wakeUp() { const c = this.ctx; if (c && c.state !== 'running' && !document.hidden) void c.resume().catch(() => undefined); }
  protected visible(on: boolean) { const c = this.ctx; if (!on) { this.mus.sleep(true); if (c?.state === 'running') void c.suspend().catch(() => undefined); } else { this.mus.sleep(false); if (c) void c.resume().catch(() => undefined); } }
  /** 游戏暂停：音乐停在原处，音效收声；界面音照常响，面板打开的那一声也放得完 */
  suspend(on: boolean) { if (on === this.paused) return; this.paused = on; try { this.mus.freeze(on); const s = this.sfx, c = this.ctx; if (s && c) { const g = s.out.gain, t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(on ? 0 : 1, t, 0.025); if (on) s.hush(t + 0.12); } } catch { /* 不让声音拖垮游戏 */ } }
  preload(t: Track): Promise<void> { return this.mus.preload(t); }

  /* ───────── 音乐 ───────── */
  /** 空间感跟着曲子走：再来一局、回标题都不经过 zone()，不能把全城的夜空混响带回桌上 */
  private room(t: Track | null) { const s = this.sfx, z = t === 'title' ? 0 : t === 'finale' ? 3 : t ? ZT.indexOf(t) : -1; if (s && z >= 0 && z !== s.zoneNow) s.space(z); }
  music(t: Track | null, o: { fade?: number; now?: boolean; at?: number } = {}) { try { const s = this.sfx, c = this.ctx; this.room(t); if (s && c && t !== 'finale') { const l = Math.min(s.lull, c.currentTime); s.unhold(); s.fuse(false, 0, c.currentTime); if (t === 'title' && this.mus.want === 'finale') s.lull = l; } this.mus.music(t, o); } catch (e) { console.warn(e); } }
  musicTime() { return this.mus.time(); }
  /** v 是滑块位置 0~1。0.8（音乐）和 0.9（音效）是调音时的基准 */
  volume(kind: 'music' | 'sfx', v: number) {
    v = clamp(v, 0, 1); this.vol[kind] = v; const d = this.desk, c = this.ctx; if (!d || !c) return; const g = Math.pow(v / (kind === 'music' ? 0.8 : 0.9), 1.7); (kind === 'music' ? d.musicVol : d.sfx).gain.setTargetAtTime(g, c.currentTime, 0.03);
  }
  duck(amount: number, t: number) {
    const d = this.desk, c = this.ctx; if (!d || !c) return; amount = clamp(amount, 0, 1); t = clamp(t, 0.05, 8); const n = c.currentTime, left = this.duckV * clamp((this.ducks - n) / 0.8, 0, 1); if (amount < left) return; // 已经压得更低了
    this.duckV = amount; this.ducks = n + t; const g = d.duck.gain; g.cancelScheduledValues(n); g.setTargetAtTime(1 - amount, n, 0.03); g.setTargetAtTime(1, n + 0.08 + t * 0.35, t * 0.24);
  }

  /* ───────── 音效 ───────── */
  /** 统一入口：没解锁、暂停、页面隐藏时直接跳过，任何异常都不外漏 */
  private go(f: (s: Sfx, t: number) => void) { const s = this.sfx, c = this.ctx; if (!s || !c || c.state !== 'running' || this.paused) return; try { const t = c.currentTime + 0.004; s.penta = this.mus.pentaAt(t); s.gala = !this.mus.want || this.mus.want === 'finale' || this.mus.want === 'title'; f(s, t); } catch (e) { if (this.frame++ < 3) console.warn('音效出错', e); } }
  pickup(snd: Snd, combo: number, rel: number, pan: number) { this.go((s, t) => s.pickup(snd, combo, rel, pan, t)); }
  bump(p: number) { this.go((s, t) => s.bump(p, t)); }
  land(p: number) { this.go((s, t) => s.land(p, t)); }
  lose(n: number) { this.go((s, t) => s.lose(n, t)); }
  knock(snd: Snd, rel: number, p: number, pan: number) { this.go((s, t) => s.knock(snd, rel, p, pan, t)); }
  clack(snd: Snd, p: number, pan: number) { this.go((s, t) => s.clack(snd, p, pan, t)); }
  slam(p: number, n: number) { this.go((s, t) => s.slam(p, n, t)); }
  drum(rel: number, p: number, pan: number) { this.go((s, t) => s.drum(rel, p, pan, t)); }
  fire(on: boolean, first = true) { this.go((s, t) => s.fire(on, first, t)); }
  tock(snd: Snd, n: number, end: boolean, k: number) { this.go((s, t) => s.tock(snd, n, end, k, t)); }
  top(again: boolean) { this.go((s, t) => s.top(again, t)); }
  vault(snd: Snd, h: number, pan: number) { this.go((s, t) => s.vault(snd, h, pan, t)); }
  dive(left: number) { this.go((s, t) => s.dive(left, t)); }
  toss(snd: Snd, rel: number, pan: number) { this.go((s, t) => s.toss(snd, rel, pan, t)); }
  dash(charge: number) { this.go((s, t) => s.dash(charge, t)); }
  nodash() { this.go((s, t) => s.nodash(t)); }
  charge(n: number) { this.go((s, t) => s.charge(n, t)); }
  roll(speed: number, R: number, grounded: boolean, surf: number) { this.go((s, t) => s.roll(speed, R, grounded, surf, t)); }
  baa(kind: 'happy' | 'yelp' | 'small' | 'big', pitch = 1) { this.go((s, t) => s.baa(kind, pitch, t)); }
  wake(kind: string, pan: number) { this.go((s, t) => s.wake(kind, pan, t)); }
  nian(e: 'see' | 'bite' | 'stun' | 'fear' | 'caught') { this.go((s, t) => s.nian(e, t)); }
  callout(level: number) { this.go((s, t) => s.callout(level, t)); }
  zone(z: number) { this.go((s, t) => { s.zone(z, t, TRACKS[ZT[clamp(z, 0, 3)]].penta); }); }
  mile() { this.go((s, t) => s.mile(t)); }
  bless() { this.go((s, t) => s.bless(t)); }
  loop(n: number, lv: number) { this.go((s, t) => s.loop(n, lv, t)); }
  first() { this.go((s, t) => s.first(t)); }
  sheep(n: number) { this.go((s, t) => s.sheep(n, t)); }
  /** 最后十秒音乐让位：它的拍子和游戏的整秒对不齐（慢动作还会再挪），两套鼓打架不如只留一套 */
  tick(left: number) { if (left <= 60) void this.mus.preload('finale', true); this.go((s, t) => { this.mus.veil(left <= 10); s.tick(left, t); }); }
  gong() { this.go((s, t) => s.gong(t)); }
  fuse(on: boolean, k = 0.6) { this.go((s, t) => s.fuse(on, k, t)); }
  crackers(n: number, pan: number) { this.go((s, t) => s.crackers(n, pan, t)); }
  rise(dist: number, size: number, pan: number, dur: number) { this.go((s, t) => s.rise(dist, size, pan, dur, t)); }
  boom(kind: ShellKind, dist: number, size: number, pan: number) { this.go((s, t) => s.boom(kind, dist, size, pan, t)); }
  ui(k: 'hover' | 'click' | 'open' | 'close' | 'type' | 'card') { const s = this.sfx, c = this.ctx; if (!s || !c || c.state !== 'running') return; try { s.penta = this.mus.pentaAt(c.currentTime); s.ui(k, c.currentTime + 0.003); } catch { /* 忽略 */ } }
  /** 调试信息 */
  get info() { return { state: this.ctx?.state ?? 'none', bank: this.bank.left, bakeOn: this.bank.mode, bakeMs: Math.round(this.bank.cost), bankMB: Math.round(this.bank.mem), ...this.sfx?.stat, ...this.mus.info }; }
}
