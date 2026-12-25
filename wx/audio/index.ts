/** src/audio/index.ts 的小游戏版：编排、音色、乐理全用原来的，只换读文件的办法和切出切回的处理。
 *  安卓上曲子交给微信自带的播放器（plain.ts），音效走薄的那层（thin.ts）；曲子那边没有声音上下文，走 Music 自己的钟 */
import type { Track } from '../../src/contracts';
import { GameAudio as Web } from '../../src/audio/index';
import type { PlayOpt } from '../../src/audio/music';
import { platform } from '../env';
import { bytes } from '../files';
import { mode } from '../mode';
import { able, forget } from './nodes';
import { Plain } from './plain';
export { FINALE_CUES, FINALE_HITS, TRACKS } from '../../src/audio/index';

export class GameAudio extends Web {
  /** 曲子由微信自带的播放器放：安卓，还有没有 WebAudio 的微信（鸿蒙） */ private plain: Plain | null = null;
  constructor(_?: unknown) {
    const own = able() && mode.music === 2; super({ fetchFile: own ? (n) => Promise.resolve({ arrayBuffer: () => bytes(n) } as unknown as Blob) : /* 不归这边放，就别把曲子读进内存 */ () => new Promise<Blob>(() => undefined), lite: true });
    if (!own && mode.music) this.plain = new Plain(this.mus, () => !this.paused && !document.hidden);
    // 来电、闹钟会把声音掐掉，等它说完了再接上
    wx.onAudioInterruptionEnd?.(() => { this.plain?.again(); if (!document.hidden) this.back(); });
  }
  private anew() { void this.rebuild().catch((e) => console.warn('声音没接回来', e)); }
  /** 第几轮在叫、这一轮叫了几回还没醒、点屏幕催过几回 */ private round = 0; private deaf = 0; private pokes = 0;
  /** 先叫醒它，过一会儿看时间有没有往前走，没走就整套重搭。安卓上不急着重搭（关掉一个上下文再开一个，本身就是拿不准的事）：先多叫几回，往后隔两秒看一眼，几时醒了几时接上 */
  private back(n = 0, id = ++this.round) {
    const c = this.ctx; if (!c) return; const at = c.currentTime; if (n < 5) void Promise.resolve(c.resume()).catch(() => undefined);
    setTimeout(() => { if (this.ctx !== c || this.round !== id || document.hidden) return; if (c.state === 'running' && c.currentTime > at) { this.deaf = this.pokes = 0; this.cue(); } else if (mode.sound !== 1) this.anew(); else { this.deaf = n + 1; this.back(n + 1, id); } }, Math.min(2000, 400 + n * 400));
  }
  /** 点了屏幕。叫过一轮还没醒的，停一下再叫；催了三回都不行，才整套重搭，只搭这一回 */
  protected override wakeUp() {
    super.wakeUp(); const c = this.ctx; if (!c || this.deaf < 5 || document.hidden) return; this.deaf = 0; if (++this.pokes === 3) { void this.rebuild().then(() => this.back()).catch((e) => console.warn('声音没接回来', e)); return; }
    void Promise.resolve(c.suspend()).catch(() => undefined).then(() => this.back());
  }
  /** 终场那三记重击钉在曲子的钟上。曲子交给播放器放的时候，得自己说一声这只钟从几时算起 */
  private cue() { const c = this.ctx; if (this.plain && c && this.sfx && this.mus.want === 'finale') this.mus.onFinale?.(c.currentTime - this.mus.time()); }
  /** 切出去再回来。苹果的高性能模式有个官方承认的毛病：旧的声音上下文从此不响，也不报错，只能整套重搭（官方的引擎也是这么做的） */
  protected override visible(on: boolean) { super.visible(on); this.plain?.step(); if (!on || !able()) return; if (platform !== 'ios') this.back(); else if (this.ctx) this.anew(); else forget(); }

  /** 切到后台那一下会弹出暂停牌，它的声音别排进去：上下文停得慢的话，要等回来才响 */
  override ui(k: Parameters<Web['ui']>[0]) { if (!document.hidden) super.ui(k); }

  /* ───────── 曲子由播放器放时，这几样自己管 ───────── */
  override unlock(): Promise<void> { return able() ? super.unlock() : Promise.resolve(); }
  override suspend(on: boolean) { super.suspend(on); this.plain?.step(); if (!on) this.cue(); }
  /** 大的响动底下曲子让一让 */ override duck(k: number, t: number) { super.duck(k, t); this.plain?.duck(k, t); }
  override music(t: Track | null, o: PlayOpt = {}) { if (this.plain) this.plain.low = false; super.music(t, o); /* 演出说曲子跟画面差远了，要挪过去 */ if (o.at !== undefined) this.plain?.sync(); if (t === 'finale') this.cue(); }
  override tick(left: number) { if (this.plain) this.plain.low = left <= 10; super.tick(left); }
  override volume(kind: 'music' | 'sfx', v: number) { if (this.plain && kind === 'music') this.plain.level = v; super.volume(kind, v); }
}
