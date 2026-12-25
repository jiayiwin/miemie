/** 配乐交给微信自带的播放器放。安卓上是为了稳：整首曲子解开有二三十兆，来回叠着放又要一串节点；鸿蒙版没有 WebAudio，只有这条路，音效就算了。
 *  微信自带的播放器没有淡入淡出，也对不上拍子，这里每 60 毫秒改一次音量，够用就好。
 *  放哪首、放到哪儿都听 Music 的：它没有声音上下文时照样记着该放哪首、走着自己的钟，零点的烟花看的也是那只钟 */
import type { Track } from '../../src/contracts';
import { TRIM, type Music } from '../../src/audio/music';
import { TRACKS } from '../../src/audio/tracks';
import { where } from '../files';

interface Player { src: string; loop: boolean; volume: number; startTime: number; readonly currentTime: number; play(): void; pause(): void; seek(t: number): void; destroy(): void; onPlay(f: () => void): void; onError(f: (e: unknown) => void): void }
/** 滑块在 0.8 时多响。原来那条路上曲子要乘 0.7，再过一道压缩，差不多就是这么响 */ const LOUD = 0.5;

export class Plain {
  /** 音乐滑块 0~1 */ level = 0.8; /** 让位：压下去几成，几时开始还回来，几秒还清 */ private dk = 0; private dt = 0; private dr = 1; /** 最后十秒压下去，跟原来一样让位给倒计时 */ low = false;
  private p: Player | null = null; private id: Track | null = null; private v = 0; private set = -1; private on = false;
  /** 这回“开始放了”是我们自己叫响的（有的平台挪完进度也报一回，那种不算） */ private fresh = false; /** 第几串对时：起了新的，旧的作废 */ private turn = 0; /** 挪一次要耽搁多久：上回挪完还差多少，下回就多挪多少 */ private lead = 0.05;
  constructor(private mus: Music, private live: () => boolean) { setInterval(() => this.step(), 60); }
  duck(k: number, t: number) { const n = performance.now() / 1000; if (k < this.dip(n)) return; this.dk = Math.min(1, k); this.dt = n + 0.08 + t * 0.35; this.dr = Math.max(0.1, t * 0.6); }
  private dip(n: number) { return n < this.dt ? this.dk : this.dk * Math.max(0, 1 - (n - this.dt) / this.dr); }
  step() {
    const want = this.mus.want, p = this.p; if (!this.live()) { if (p && this.on) { this.on = false; p.pause(); } return; }
    if (p && !this.on && this.id === want && !this.over(p)) { this.on = true; this.v = 0; this.go(p); }
    const to = want && this.id === want ? Math.min(1, LOUD * Math.pow(this.level / 0.8, 1.7) * Math.pow(10, TRIM[want] / 20)) * (this.low ? 0.17 : 1) : 0; this.v += (to - this.v) * 0.2;
    // 过一次桥就要花一点时间，差得不多就别写
    const out = this.v * (1 - this.dip(performance.now() / 1000)); if (p && (Math.abs(out - this.set) > Math.max(0.004, this.set * 0.04) || (out < 0.004 && this.set > 0 && out !== this.set))) p.volume = this.set = out < 0.004 ? 0 : out;
    if (this.id !== want && (!p || this.v < 0.01)) { p?.destroy(); this.p = null; this.id = want; this.v = 0; this.set = -1; if (want) void this.start(want); }
  }
  /** 被来电掐断以后接着放 */
  again() { const p = this.p; if (p && this.on && !this.over(p)) this.go(p); }
  /** 演出说曲子跟画面差远了：马上对一回 */
  sync() { const p = this.p; if (p && this.on && !p.loop) this.chase(p); }
  /** 终曲已经放完，再叫它放就从头响起来了 */
  private over(p: Player) { return !p.loop && this.mus.time() > TRACKS.finale.dur - 0.2; }
  private go(p: Player) { this.fresh = true; p.play(); }
  private async start(id: Track) {
    const src = await where(TRACKS[id].file); if (this.id !== id || this.p) return; const p = (wx as unknown as { createInnerAudioContext(): Player }).createInnerAudioContext(), t = this.mus.time(); this.p = p; this.on = true;
    // 坏了就过几秒再来一回，别让整局没有音乐
    p.onError((e) => { console.warn('配乐没放出来 ' + id, e); if (this.p !== p) return; p.destroy(); this.p = null; setTimeout(() => { if (this.id === id && !this.p) this.id = null; }, 5000); });
    p.loop = !!TRACKS[id].loop; if (!p.loop) { if (t > 0.2) p.startTime = t; p.onPlay(() => { if (!this.fresh) return; this.fresh = false; this.chase(p); }); } p.volume = this.set = 0; p.src = src; this.go(p);
  }
  /** 终曲要跟烟花对得上：开播有快有慢，差得多就挪过去，挪完再看一眼，最多挪三回 */
  private chase(p: Player, n = 3, turn = ++this.turn) {
    setTimeout(() => {
      if (this.p !== p || !this.on || turn !== this.turn) return; const t = this.mus.time(), d = t - p.currentTime; if (!(Math.abs(d) >= 0.12) || t > TRACKS.finale.dur - 1) return;
      if (n < 3) this.lead = Math.max(0, Math.min(0.8, this.lead + d)); p.seek(t + this.lead); if (n > 1) this.chase(p, n - 1, turn);
    }, n < 3 ? 900 : 400);
  }
}
