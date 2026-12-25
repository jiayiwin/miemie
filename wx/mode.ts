/** 这一回按哪一档跑。
 *  手机上的闪退多半发生在微信自己的声音、显卡代码里，脚本接不住，也看不到原因。所以手机一上来就按稳当的来：
 *  少用拿不准的功能，少占内存。还是断了，黑匣子（box.ts）会让下一回再退一档。
 *  声音、画面都是一建好就不好改的，main.ts 头一件事就是把它定下来 */
import { desk, platform } from './env';

export interface Mode {
  /** 第几档 */ lv: number;
  /** 音效：2 整套 WebAudio；1 只用「播放源 + 音量」两种节点（audio/thin.ts）；0 不放 */ sound: 0 | 1 | 2;
  /** 配乐：2 自己解开了放；1 交给微信自带的播放器（audio/plain.ts）；0 不放 */ music: 0 | 1 | 2;
  /** 画面：2 原样（电脑版微信）；1 省内存，不用多重采样和景深；0 连带小数的画布、影子、倒影都不用 */ pic: 0 | 1 | 2;
}
/** 最多退到第几档 */ export const LAST = 3;

/** a 比 b 旧 */ export const older = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
/** 微信的版本号 */ export const app = (() => { try { return wx.getAppBaseInfo().version || ''; } catch { try { return wx.getSystemInfoSync().version || ''; } catch { return ''; } } })();
const apple = platform === 'ios';
/** 官方引擎的适配库里写着：安卓微信 8.0.38 以前，自带的播放器偶尔会闪退，那些版本改用 WebAudio 放 */ const shaky = platform === 'android' && !!app && older(app, '8.0.38');
/** 每一档说给人听的话。旧安卓的配乐跟音效走同一条路，要不放就都不放 */ export const TELL = ['平时的跑法', shaky ? '不出声' : '不放音效', shaky ? '不出声，画面最省' : '不放音效，画面最省', '不出声，画面最省'];

export function plan(lv: number): Mode {
  if (desk) return { lv: 0, sound: 2, music: 2, pic: 2 };
  const n = Math.max(0, Math.min(LAST, Math.floor(lv) || 0)), P: Omit<Mode, 'lv'>[] = [
    // 苹果的 WebAudio 是系统自己的，跟网页同一套，照旧；安卓的是微信自己写的，才用薄的
    { sound: apple ? 2 : 1, music: apple || shaky ? 2 : 1, pic: 1 },
    { sound: 0, music: shaky ? 0 : 1, pic: 1 },
    { sound: 0, music: shaky ? 0 : 1, pic: 0 },
    { sound: 0, music: 0, pic: 0 },
  ];
  return { lv: n, ...P[n] };
}
export const mode: Mode = plan(0);
