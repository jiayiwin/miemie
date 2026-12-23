/** 声音自测（只给 tools/wxsim/audio_check.mjs 用，不进正式包）：烘好的音色跟配方比，余音跟网页的脉冲比 */
import '../env';
import { run } from '../../src/audio/dsp';
import { bakeJob } from '../../src/audio/recipes';
import { GameAudio, TRACKS } from '../audio/index';
import { grease, makeup, pan, space } from '../audio/nodes';

const G = GameGlobal as unknown as Record<string, unknown>, au = new GameAudio();
/** 加窗 sinc 换采样率，拿来当尺子，不能比被量的东西还糙 */
const sinc = (x: ArrayLike<number>, from: number, to: number, n: number) => { const k = from / to, y = new Float32Array(n), W = 16; for (let i = 0; i < n; i++) { const p = i * k, c = Math.floor(p); let s = 0, w = 0; for (let j = c - W + 1; j <= c + W; j++) { const d = p - j, a = Math.abs(d) < 1e-9 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d), b = 0.5 + 0.5 * Math.cos((Math.PI * d) / W), g = a * b; w += g; s += g * (x[j] ?? 0); } y[i] = s / w; } return y; };
const rms = (x: Float32Array) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
/** 一件音色：长度差、错位（毫秒）、相关、响度差（分贝）、循环接缝那一跳是平常相邻两点之差的几倍 */
function one(n: string) {
  const a = run(bakeJob(n, 32000)), v = au.bank.get(n); if (!v) return { n, miss: true }; const rate = v.b.sampleRate, b = v.b.getChannelData(0), want = Math.round((a.ch[0].length / a.sr) * rate), x = sinc(a.ch[0], a.sr, rate, want), w = Math.min(Math.round(0.3 * rate), want);
  let at = 0, top = 0, s = 0; for (let i = 0; i < want; i++) { s += x[i] * x[i] - (i >= w ? x[i - w] * x[i - w] : 0); if (s > top) { top = s; at = Math.max(0, i - w + 1); } }
  // 高音是周期的，差一两个周期照样很像：先找最像的有多像，再在差不多一样像的里头挑错得最少的
  const L = Math.round(0.005 * rate), C: number[] = []; for (let d = -L; d <= L; d++) { let xy = 0, yy = 0, xx = 0; for (let i = at; i < at + w; i += 2) { const p = x[i], q = b[i + d] ?? 0; xy += p * q; yy += q * q; xx += p * p; } C.push(xy / Math.sqrt(xx * yy + 1e-20)); }
  const best = Math.max(...C); let lag = L; C.forEach((c, i) => { if (c > best - 0.06 && Math.abs(i - L) < Math.abs(lag)) lag = i - L; });
  // 循环的接缝：首尾那一跳，是平常相邻两点之差（均方根）的几倍
  const jump = (y: ArrayLike<number>) => { let s = 0; for (let i = 1; i < y.length; i++) s += (y[i] - y[i - 1]) ** 2; return Math.abs(y[0] - y[y.length - 1]) / Math.sqrt(s / (y.length - 1) + 1e-18); };
  /** 各频段差多少分贝：低 <500，中 500~2k，高 2k~6k，顶 6k 以上 */ const band = (lo: number, hi: number) => { const f = (y: Float32Array) => { let e = 0; const n = Math.min(4096, w), W = 24; for (let k = 0; k < W; k++) { const F = lo * Math.pow(hi / lo, (k + 0.5) / W), q = (2 * Math.PI * F) / rate; let re = 0, im = 0; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), v = (y[at + i] ?? 0) * h; re += v * Math.cos(q * i); im += v * Math.sin(q * i); } e += re * re + im * im; } return e; }; return +(10 * Math.log10((f(b as Float32Array) + 1e-9) / (f(x) + 1e-9))).toFixed(1); };
  /** 响的那些 40 毫秒小格里，响度最多差几分贝 */ const g = Math.round(0.04 * rate), E: [number, number][] = []; for (let k = 0; k < want; k += g) { let p = 0, q = 0; for (let i = k; i < Math.min(want, k + g); i++) { p += b[i] * b[i]; q += x[i] * x[i]; } E.push([p, q]); } const hi = Math.max(...E.map((e) => e[1])), cell = Math.max(0, ...E.filter((e) => e[1] > hi * 0.1).map(([p, q]) => Math.abs(10 * Math.log10((p + 1e-12) / (q + 1e-12)))));
  return { n, cell, len: ((b.length - want) / rate) * 1000, lag: (lag / rate) * 1000, corr: best, db: 20 * Math.log10((rms(b as Float32Array) + 1e-9) / (rms(x) + 1e-9)), ch: v.b.numberOfChannels - a.ch.length, seam: n.startsWith('l_') ? [jump(b), jump(a.ch[0])] : null, bands: best < 0.9 ? [band(60, 500), band(500, 2000), band(2000, 6000), band(6000, 13000)] : null, env: Math.abs(v.env.length - a.env.length) };
}
Object.assign(G, { au, TRACKS, space, grease, makeup, pan, ir: (n: string) => run(bakeJob(n, 48000)), names: () => Object.keys((au.bank as unknown as { table: { tones: object } }).table.tones), check: async () => { await au.bank.ready; return (G.names as () => string[])().map(one); }, READY: true });
