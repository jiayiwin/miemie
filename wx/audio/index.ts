/** src/audio/index.ts 的小游戏版：编排、音色、乐理全用原来的，只换读文件的办法和切出切回的处理 */
import type { Track } from '../../src/contracts';
import { GameAudio as Web } from '../../src/audio/index';
import type { PlayOpt } from '../../src/audio/music';
import { platform } from '../env';
import { bytes } from '../files';
import { able, forget } from './nodes';
import { Plain } from './plain';
export { FINALE_CUES, FINALE_HITS, TRACKS } from '../../src/audio/index';

export class GameAudio extends Web {
  /** 没有 WebAudio 的微信（鸿蒙）：只放配乐 */ private plain: Plain | null = null;
  constructor(_?: unknown) {
    const ok = able(); super({ fetchFile: ok ? (n) => Promise.resolve({ arrayBuffer: () => bytes(n) } as unknown as Blob) : /* 解不了码，就别把曲子读进内存 */ () => new Promise<Blob>(() => undefined), lite: true });
    if (!ok) this.plain = new Plain(this.mus, () => !this.paused && !document.hidden);
    // 来电、闹钟会把声音掐掉，等它说完了再接上
    wx.onAudioInterruptionEnd?.(() => { if (this.plain) this.plain.again(); else if (!document.hidden) this.back(); });
  }
  private anew() { void this.rebuild().catch((e) => console.warn('声音没接回来', e)); }
  /** 先叫醒它，过一会儿看时间有没有往前走，没走就整套重搭 */
  private back() { const c = this.ctx; if (!c) return; const at = c.currentTime; void c.resume().catch(() => undefined); setTimeout(() => { if (this.ctx === c && !document.hidden && (c.state !== 'running' || c.currentTime <= at)) this.anew(); }, 400); }
  /** 切出去再回来。苹果的高性能模式有个官方承认的毛病：旧的声音上下文从此不响，也不报错，只能整套重搭（官方的引擎也是这么做的） */
  protected override visible(on: boolean) { super.visible(on); if (this.plain) this.plain.step(); else if (on) { if (platform !== 'ios') this.back(); else if (this.ctx) this.anew(); else forget(); } }

  /** 切到后台那一下会弹出暂停牌，它的声音别排进去：上下文停得慢的话，要等回来才响 */
  override ui(k: Parameters<Web['ui']>[0]) { if (!document.hidden) super.ui(k); }

  /* ───────── 只放配乐时，这几样自己管 ───────── */
  override unlock(): Promise<void> { return this.plain ? Promise.resolve() : super.unlock(); }
  override suspend(on: boolean) { super.suspend(on); this.plain?.step(); }
  override music(t: Track | null, o: PlayOpt = {}) { if (this.plain) this.plain.low = false; super.music(t, o); /* 演出说曲子跟画面差远了，要挪过去 */ if (o.at !== undefined) this.plain?.sync(); }
  override tick(left: number) { if (this.plain) this.plain.low = left <= 10; super.tick(left); }
  override volume(kind: 'music' | 'sfx', v: number) { if (this.plain && kind === 'music') this.plain.level = v; super.volume(kind, v); }
}
