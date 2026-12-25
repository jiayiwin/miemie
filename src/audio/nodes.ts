/** 各家 Web Audio 不一样的几样都收在这里。小游戏有自己的一份：wx/audio/nodes.ts，打包时换掉 */
import type { F32 } from './dsp';

/** 一头进、一头出，中间怎么接各家不一样 */
export interface Path { in: AudioNode; out: AudioNode }
export interface Limit { th: number; knee: number; ratio: number }
/** 播放速度最快几倍 */
export const FAST = Infinity;
/** 混响不费事，手机上也给夜空单独一条 */
export const CHEAP = false;
/** 同时最多几声 */
export const most = (lite: boolean) => (lite ? 28 : 54);
/** 这个环境能不能放声音 */
export const able = () => typeof AudioBuffer !== 'undefined';
/** 开上下文，优先用交互延迟和 48k，失败时退回默认构造函数 */
export function open(): AudioContext {
  const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  try { return new A({ latencyHint: 'interactive', sampleRate: 48000 }); } catch { return new A(); }
}
/** 关掉，下回 open 是新的 */
export function shut(c: AudioContext): void { void c.close().catch(() => undefined); }
/** 左右声像 -1~1 */
export function pan(c: BaseAudioContext, v: number): AudioNode { const p = c.createStereoPanner(); p.pan.value = v; return p; }
const match = (c: BaseAudioContext, b: AudioBuffer) => {
  const k = b.sampleRate / c.sampleRate; if (k === 1) return b; const n = Math.floor(b.length / k), o = c.createBuffer(b.numberOfChannels, n, c.sampleRate);
  for (let h = 0; h < b.numberOfChannels; h++) { const x = b.getChannelData(h), y = o.getChannelData(h); for (let i = 0; i < n; i++) { const p = i * k, j = Math.floor(p), f = p - j; y[i] = (x[j] * (1 - f) + (x[j + 1] ?? 0) * f) * k; } }
  return o;
};
/** 一处空间的余音。脉冲做好后再把重采样后的脉冲接进卷积器 */
export function space(c: BaseAudioContext, kind: 'room' | 'city', pulse: (n: string, f: (b: AudioBuffer) => void) => void): Path {
  const n = c.createConvolver(); n.normalize = false; pulse('ir_' + kind, (b) => { n.buffer = match(c, b); }); return { in: n, out: n };
}
/** 波形装进 AudioBuffer，保留所有声道 */
export function sheet(ch: F32[], sr: number): AudioBuffer { const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: sr }); ch.forEach((x, i) => b.copyToChannel(x, i)); return b; }
/** 解码音乐文件 */
export const decode = (raw: ArrayBuffer): Promise<AudioBuffer> => new OfflineAudioContext(2, 1, 48000).decodeAudioData(raw);
/** 浏览器给压缩器加了多少补偿增益 */
export async function makeup(l: Limit): Promise<number> {
  try { const c = new OfflineAudioContext(1, 9600, 48000), s = c.createConstantSource(), g = c.createGain(), k = c.createDynamicsCompressor(); k.threshold.value = l.th; k.knee.value = l.knee; k.ratio.value = l.ratio; k.attack.value = 0.0015; k.release.value = 0.11; g.gain.value = 0.01; s.connect(g); g.connect(k); k.connect(c.destination); s.start(); const b = await c.startRendering(), v = b.getChannelData(0)[9000] / 0.01; return v > 0.5 && v < 8 ? v : 1; } catch { return 1; }
}
