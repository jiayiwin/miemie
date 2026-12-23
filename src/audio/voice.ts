/** 嗓子：声门脉冲 + 气声 → 五个会动的共振峰。羊叫、哼唧、年兽的低吼都从这里出来。 */
import { Rng, TAU, clamp, lerp } from '../core/math';
import { BQ, F32, Job, buf, edges, level, puff, sat } from './dsp';

/** 关键帧：[进度 0~1, F1, F2, F3, F4, F5] */
export type Vowel = readonly [number, number, number, number, number, number];
type Curve = (u: number) => number;
export interface VoiceO {
  dur: number; f0: Curve; amp: Curve; vow: readonly Vowel[]; seed?: number;
  /** 共振峰整体倍率（嘴巴/喉咙大小）：小羊 >1，年兽 <1 */ size?: number;
  /** 颤音：每秒几下，音高、响度各抖多深，从哪个进度开始抖 */ wob?: { rate: number; fm: number; am: number; from?: number; speed?: number };
  /** 闭嘴哼鼻音的程度 0~1 */ nasal?: Curve;
  /** 气声、沙哑（倍周期）、抖动、频谱倾斜 */ breath?: number; rough?: number; jit?: number; tilt?: number; drive?: number; /** 0~1 挤着嗓子：削弱基波，声音更“扁”更亮 */ press?: number;
}
/** 折线插值：[[u,v],...] */
export const line = (...p: [number, number][]): Curve => (u) => { let i = 1; while (i < p.length - 1 && u > p[i][0]) i++; const [a, x] = p[i - 1], [b, y] = p[i]; const t = clamp((u - a) / (b - a || 1), 0, 1); return x + (y - x) * t * t * (3 - 2 * t); };

export function* voice(sr: number, o: VoiceO): Job<F32> {
  const out = buf(o.dur + 0.04, sr), env = new Float32Array(out.length), n = Math.floor(o.dur * sr), rg = new Rng((o.seed ?? 1) * 2654435 + 11), size = o.size ?? 1, wob = o.wob, breath = o.breath ?? 0.12, rough = o.rough ?? 0.1, jit = o.jit ?? 0.008, tilt = o.tilt ?? 5200, press = (o.press ?? 0) * 0.6366;
  const BW = [75, 105, 150, 220, 300], y1 = new Float64Array(5), y2 = new Float64Array(5), A = new Float64Array(5), B = new Float64Array(5), C = new Float64Array(5);
  const nl1 = new BQ(sr, 'lp', 420 * size, 0.9), nl2 = new BQ(sr, 'pk', 1100 * size, 1.5, 5), bh = new BQ(sr, 'hp', 900 * Math.sqrt(size)); const tk = 1 - Math.exp((-TAU * tilt) / sr);
  let ph = 0, per = 0, j0 = 0, j1 = 0, s0 = 1, s1 = 1, tl = 0, wp = 0, f = 0, a = 0, nz = 0, w = 0, k = 1, am = 1, as = 0, ams = 1;
  for (let i = 0; i < n; i++) {
    const u = i / n; if ((i & 4095) === 4095) yield;
    if ((i & 15) === 0) { // 控制量每 16 个采样更新一次
      f = o.f0(u); a = o.amp(u); nz = o.nasal ? o.nasal(u) : 0;
      if (wob) { const on = clamp((u - (wob.from ?? 0.12)) / 0.14, 0, 1); wp += ((wob.rate * (1 + (wob.speed ?? 0) * u)) * 16) / sr; w = (0.5 - 0.5 * Math.cos(TAU * wp)) * on; f *= 1 + wob.fm * (0.4 - w); am = 1 - wob.am * Math.pow(w, 1.35); }
      k = 1; while (k < o.vow.length - 1 && u > o.vow[k][0]) k++; const p = o.vow[k - 1], q = o.vow[k], t = clamp((u - p[0]) / (q[0] - p[0] || 1), 0, 1);
      for (let m = 0; m < 5; m++) { const F = Math.min(sr * 0.45, lerp(p[m + 1], q[m + 1], t) * size * (m === 0 ? 1 + w * 0.05 : 1)), bw = BW[m] * Math.sqrt(size) * (1 + (F / 9000)), r = Math.exp((-Math.PI * bw) / sr); C[m] = -r * r; B[m] = 2 * r * Math.cos((TAU * F) / sr); A[m] = 1 - B[m] - C[m]; }
    }
    // 声门：带限锯齿（polyBLEP），每个周期换一次抖动
    const jf = f * (1 + lerp(j0, j1, ph)), dt = jf / sr; ph += dt; if (ph >= 1) { ph -= 1; per++; j0 = j1; j1 = (rg.next() * 2 - 1) * jit; s0 = s1; s1 = 1 + (rg.next() * 2 - 1) * jit * 6 - ((per & 1) ? rough : 0); }
    let g = 1 - 2 * ph; if (ph < dt) { const t = ph / dt; g += t + t - t * t - 1; } else if (ph > 1 - dt) { const t = (ph - 1) / dt; g += t * t + t + t + 1; }
    g = g * lerp(s0, s1, ph) - press * Math.sin(TAU * ph); tl += (g - tl) * tk; const open = ph < 0.6 ? Math.sin((Math.PI * ph) / 0.6) : 0;
    const src = tl + bh.run(rg.next() * 2 - 1) * breath * (0.35 + 0.65 * open) * (1 + w);
    let x = src; for (let m = 0; m < 5; m++) { const y = A[m] * x + B[m] * y1[m] + C[m] * y2[m]; y2[m] = y1[m]; y1[m] = y; x = y; }
    // 五个共振峰串联后高频偏弱，混一点源信号的亮度；鼻音走另一条闷闷的路
    as += (a - as) * 0.05; ams += (am - ams) * 0.05; env[i] = ams; out[i] = (x * (1 - nz) + nl2.run(nl1.run(src)) * 0.85 * nz) * as;
  }
  // 口唇辐射：微分提亮
  let p = 0; for (let i = 0; i < out.length; i++) { const v = out[i]; out[i] = v - p * 0.86; p = v; }
  if (o.drive) { yield* level([out], sr, -14, 1.5); sat(out, o.drive); } for (let i = 0; i < n; i++) out[i] *= env[i]; return edges(out, sr, 0.002, 0.03, 60);
}

/* ───────── 羊 ───────── */
// “咩”：m（闭嘴鼻音）→ i 一闪而过 → 张大嘴的 ɛ，然后“诶诶诶诶”一下一下地抖
const MIE = (open: number, tail: number): Vowel[] => [[0, 290, 2050, 2900, 3900, 4900], [0.09, 320, 2300, 2950, 3950, 4900], [0.22, open, 1900, 2760, 3850, 4900], [0.75, open * 0.97, 1820, 2720, 3850, 4900], [1, tail, 1720, 2650, 3800, 4900]];
export type Baa = 'happy' | 'yelp' | 'small' | 'big';
/** v = 第几个变体，同一种叫法每次都略有不同 */
export function* baa(sr: number, kind: Baa, v: number): Job<F32> {
  const r = new Rng(97 + v * 31 + kind.length * 7), k = (x: number) => 1 + (r.next() * 2 - 1) * x;
  let x: F32;
  if (kind === 'yelp') { const p = 545 * k(0.06); x = yield* voice(sr, { dur: 0.34 * k(0.1), seed: v + 11, size: 1.2, f0: line([0, p * 0.74], [0.2, p * 1.6], [0.45, p * 1.38], [1, p * 0.78]), amp: line([0, 0.2], [0.05, 1], [0.7, 0.9], [1, 0]), nasal: line([0, 0.7], [0.08, 0], [1, 0]), vow: [[0, 420, 2300, 3000, 3950, 4900], [0.18, 900, 1950, 2800, 3850, 4900], [1, 640, 1750, 2700, 3800, 4900]], wob: { rate: 12.5, fm: 0.07, am: 0.75, from: 0.3 }, breath: 0.18, rough: 0.22, jit: 0.014, tilt: 7500, drive: 1.6, press: 0.45 }); }
  else if (kind === 'small') { const p = 478 * k(0.07); x = yield* voice(sr, { dur: 0.52 * k(0.12), seed: v + 23, size: 1.3, f0: line([0, p * 0.86], [0.2, p * 1.06], [0.7, p], [1, p * (v & 1 ? 1.16 : 0.88)]), amp: line([0, 0.25], [0.05, 0.62], [0.24, 1], [0.8, 0.85], [1, 0]), nasal: line([0, 1], [0.12, 0.95], [0.22, 0], [1, 0]), vow: MIE(700, 540), wob: { rate: 9.4 * k(0.08), fm: 0.08, am: 0.86, from: 0.2 }, breath: 0.2, rough: 0.06, jit: 0.01, tilt: 5600, drive: 1.3, press: 0.4 }); }
  else if (kind === 'big') { const p = 168 * k(0.05); x = yield* voice(sr, { dur: 1.6 * k(0.08), seed: v + 41, size: 0.86, f0: line([0, p * 0.84], [0.1, p * 1.14], [0.55, p], [1, p * 0.76]), amp: line([0, 0.3], [0.03, 0.7], [0.14, 1], [0.8, 0.9], [1, 0]), nasal: line([0, 1], [0.07, 0.95], [0.13, 0], [1, 0]), vow: [[0, 300, 1900, 2850, 3850, 4800], [0.06, 330, 2100, 2900, 3850, 4800], [0.15, 780, 1800, 2700, 3700, 4800], [0.8, 740, 1700, 2650, 3700, 4800], [1, 560, 1600, 2600, 3700, 4800]], wob: { rate: 6.9 * k(0.06), fm: 0.08, am: 0.84, from: 0.1, speed: 0.15 }, breath: 0.14, rough: 0.3, jit: 0.013, tilt: 6500, drive: 2.2, press: 0.72 }); }
  else { const p = 352 * k(0.07); x = yield* voice(sr, { dur: (v === 3 ? 1.05 : 0.82) * k(0.08), seed: v + 5, size: 1.14, f0: line([0, p * 0.8], [0.13, p * 1.12], [0.6, p * 1.02], [0.84, p], [1, p * (v & 1 ? 0.8 : 1.26)]), amp: line([0, 0.25], [0.04, 0.66], [0.18, 1], [0.84, 0.92], [1, 0]), nasal: line([0, 1], [0.09, 0.95], [0.17, 0], [1, 0]), vow: MIE(730, 620), wob: { rate: 8.2 * k(0.07), fm: 0.08, am: 0.88, from: 0.14, speed: 0.12 }, breath: 0.15, rough: 0.16, jit: 0.011, tilt: 6800, drive: 1.9, press: 0.6 }); }
  return (yield* level([x], sr, -15))[0];
}

/* ───────── 人：睡梦里被滚起来，哼一声 ───────── */
const MM: Vowel[] = [[0, 280, 1150, 2300, 3300, 4200], [1, 290, 1100, 2250, 3300, 4200]];
const AH: Vowel[] = [[0, 300, 1100, 2300, 3300, 4200], [0.25, 700, 1200, 2500, 3400, 4200], [0.7, 640, 1080, 2450, 3400, 4200], [1, 330, 950, 2300, 3300, 4200]];
/** 音高、嗓子大小、是不是爱打哈欠 */
const WHO: Record<string, [number, number, number]> = { grandma: [212, 1.08, 0.3], grandpa: [118, 0.98, 0.8], auntie: [248, 1.12, 0.1], uncle: [112, 0.94, 0.6], kid: [365, 1.32, 0.2], coder: [138, 1, 0.9], vendor: [104, 0.95, 0.5] };
export const PEOPLE = Object.keys(WHO);
export function* hum(sr: number, who: string, v: number): Job<F32> {
  const [p, size, yawn] = WHO[who] ?? WHO.uncle, r = new Rng(who.length * 131 + v * 17 + p), y = v % 2 === 1 && yawn > 0.4;
  const x = y // 哈欠：先扬后塌，带很多气
    ? yield* voice(sr, { dur: 0.95, seed: v + p, size, f0: line([0, p * 0.95], [0.3, p * 1.42], [1, p * 0.72]), amp: line([0, 0], [0.22, 0.8], [0.5, 1], [1, 0]), nasal: line([0, 0.8], [0.2, 0], [0.72, 0], [1, 0.9]), vow: AH, wob: { rate: 5, fm: 0.02, am: 0.1 }, breath: 0.42, rough: 0.12, tilt: 2600 })
    : yield* voice(sr, { dur: 0.4 + r.next() * 0.1, seed: v + p, size, f0: line([0, p * 1.05], [0.35, p * 0.9], [1, p * (1.42 + r.next() * 0.15)]), amp: line([0, 0], [0.12, 1], [0.6, 0.8], [1, 0]), nasal: () => 0.88, vow: MM, wob: { rate: 6, fm: 0.015, am: 0.08 }, breath: 0.12, rough: p < 150 ? 0.22 : 0.08, tilt: 3000 });
  return (yield* level([x], sr, -17))[0];
}
/** 猫狗鸡通用的一声“咕噜？”：快速大舌颤 + 上扬 */
export function* critter(sr: number, v: number): Job<F32> {
  const p = [300, 420, 235][v % 3], r = [27, 31, 23][v % 3];
  return (yield* level([yield* voice(sr, { dur: [0.24, 0.2, 0.28][v % 3], seed: v + 71, size: [1.25, 1.4, 1.08][v % 3], f0: line([0, p * 0.9], [0.5, p * 1.12], [1, p * 1.7]), amp: line([0, 0], [0.12, 1], [0.7, 0.8], [1, 0]), nasal: line([0, 0.7], [0.4, 0.35], [1, 0.15]), vow: [[0, 380, 1500, 2600, 3600, 4600], [1, 620, 1900, 2800, 3700, 4600]], wob: { rate: r, fm: 0.03, am: 0.7, from: 0 }, breath: 0.18, rough: 0.15, tilt: 4200, drive: 1.1 })], sr, -16))[0];
}

/* ───────── 年兽：一只脾气不好的大狗，低沉但不吓人 ───────── */
export type Roar = 'see' | 'bite' | 'stun' | 'fear' | 'caught';
export function* roar(sr: number, e: Roar): Job<F32> {
  const G: Vowel[] = [[0, 320, 780, 2100, 3000, 3900], [0.25, 640, 1020, 2250, 3100, 3900], [0.7, 560, 900, 2200, 3100, 3900], [1, 340, 720, 2100, 3000, 3900]]; let x: F32;
  if (e === 'see') x = yield* voice(sr, { dur: 1.15, seed: 301, size: 0.74, f0: line([0, 62], [0.35, 88], [0.7, 84], [1, 128]), amp: line([0, 0], [0.18, 0.8], [0.6, 1], [0.85, 0.8], [1, 0]), nasal: line([0, 0.7], [0.25, 0.1], [1, 0.1]), vow: G, wob: { rate: 17, fm: 0.05, am: 0.5, from: 0, speed: -0.35 }, breath: 0.35, rough: 0.45, jit: 0.03, tilt: 2600, drive: 2.2 });
  else if (e === 'bite') { x = yield* voice(sr, { dur: 0.62, seed: 302, size: 0.78, f0: line([0, 96], [0.12, 132], [1, 58]), amp: line([0, 0], [0.05, 1], [0.45, 0.8], [1, 0]), vow: [[0, 700, 1150, 2300, 3100, 3900], [0.3, 760, 1100, 2300, 3100, 3900], [1, 380, 760, 2100, 3000, 3900]], wob: { rate: 21, fm: 0.05, am: 0.45, from: 0 }, breath: 0.45, rough: 0.5, jit: 0.035, tilt: 3200, drive: 2.6 }); const y = buf(0.75, sr); for (let i = 0; i < x.length && i < y.length; i++) y[i] = x[i]; x = y; puff(x, sr, 0.3, { g: 0.55, tau: 0.018, f: 1700, q: 1.2, seed: 9 }); puff(x, sr, 0.302, { g: 0.7, tau: 0.03, t: 'lp', f: 420, seed: 10 }); }
  else if (e === 'stun') x = yield* voice(sr, { dur: 1.3, seed: 303, size: 0.85, f0: (u) => 210 * Math.pow(0.42, u) * (1 + 0.1 * Math.sin(TAU * 3.4 * u * 1.3)), amp: line([0, 0], [0.05, 1], [0.7, 0.6], [1, 0]), vow: [[0, 640, 1000, 2300, 3100, 3900], [0.5, 480, 1300, 2300, 3100, 3900], [1, 330, 800, 2200, 3000, 3900]], wob: { rate: 5.2, fm: 0.12, am: 0.35, from: 0 }, breath: 0.2, rough: 0.2, jit: 0.015, tilt: 2800, drive: 1.5 });
  else if (e === 'fear') x = yield* voice(sr, { dur: 0.95, seed: 304, size: 0.98, f0: line([0, 240], [0.3, 385], [0.65, 330], [1, 470]), amp: line([0, 0], [0.1, 0.9], [0.8, 0.8], [1, 0]), nasal: line([0, 0.5], [0.3, 0.2], [1, 0.4]), vow: [[0, 360, 900, 2300, 3100, 3900], [0.4, 520, 1000, 2350, 3100, 3900], [1, 340, 800, 2300, 3100, 3900]], wob: { rate: 11, fm: 0.09, am: 0.6, from: 0.05 }, breath: 0.22, rough: 0.12, jit: 0.015, tilt: 3000, drive: 1.3 });
  else x = yield* voice(sr, { dur: 1.2, seed: 305, size: 0.86, f0: line([0, 150], [0.12, 330], [0.3, 260], [1, 74]), amp: line([0, 0], [0.04, 1], [0.6, 0.8], [1, 0]), vow: [[0, 420, 1100, 2300, 3100, 3900], [0.14, 820, 1250, 2400, 3100, 3900], [1, 360, 760, 2200, 3000, 3900]], wob: { rate: 9, fm: 0.08, am: 0.5, from: 0.2 }, breath: 0.25, rough: 0.25, jit: 0.02, tilt: 3200, drive: 1.8 });
  return (yield* level([x], sr, -14))[0];
}
