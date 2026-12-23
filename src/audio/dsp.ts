/** 合成的底层工具：只和 Float32Array 打交道，不碰 AudioContext，所以在线、离线、任何线程都能用。 */
import { Rng, TAU, clamp } from '../core/math';
export type F32 = Float32Array<ArrayBuffer>;
/** 可以中途让出的计算。平时在 Worker 里一口气跑完；没有 Worker 时在主线程一片一片跑，每片几毫秒 */
export type Job<T> = Generator<void, T, void>;
/** 烘焙函数：最后返回 1 或 2 个声道 */
export type Bake = Job<F32[]>;
/** 不让出，一口气跑完 */
export const run = <T>(g: Job<T>): T => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
/** 长循环拆片：f(i) 从 0 跑到 n，每 chunk 份让出一次 */
export function* each(n: number, f: (i: number) => void, chunk = 6144): Job<void> { for (let a = 0; a < n; ) { const b = Math.min(n, a + chunk); for (; a < b; a++) f(a); yield; } }
export const buf = (sec: number, sr: number): F32 => new Float32Array(Math.max(2, Math.ceil(sec * sr)));
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const dB = (v: number) => Math.pow(10, v / 20);

/* ───────── 滤波 ───────── */
export type FT = 'lp' | 'hp' | 'bp' | 'pk' | 'ls' | 'hs';
export class BQ {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0; private z1 = 0; private z2 = 0;
  constructor(private sr: number, t?: FT, f = 1000, q = 0.707, g = 0) { if (t) this.set(t, f, q, g); }
  set(t: FT, f: number, q = 0.707, g = 0): this {
    const w = TAU * clamp(f, 8, this.sr * 0.47) / this.sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, g / 40); let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (t === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (t === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (t === 'bp') { b0 = al; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (t === 'pk') { b0 = 1 + al * A; b1 = a1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
    else { const k = t === 'ls' ? 1 : -1, r = 2 * Math.sqrt(A) * (s / 2) * Math.SQRT2; b0 = A * (A + 1 - k * (A - 1) * c + r); b1 = k * 2 * A * (A - 1 - k * (A + 1) * c); b2 = A * (A + 1 - k * (A - 1) * c - r); a0 = A + 1 + k * (A - 1) * c + r; a1 = -k * 2 * (A - 1 + k * (A + 1) * c); a2 = A + 1 + k * (A - 1) * c - r; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; return this;
  }
  run(x: number): number { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
  proc(x: F32): F32 { for (let i = 0; i < x.length; i++) x[i] = this.run(x[i]); return x; }
}
export const filt = (x: F32, sr: number, t: FT, f: number, q = 0.707, g = 0) => new BQ(sr, t, f, q, g).proc(x);

/* ───────── 模态：一组衰减正弦。木头、瓷、铜、玻璃都是它 ───────── */
/** [频率比, 幅度, T60 秒] */
export type Mode = readonly [number, number, number];
/** soft = 槌头软硬（起振秒数）。正弦从零相位起，天生没有爆音 */
export function modes(out: F32, sr: number, at: number, f0: number, list: readonly Mode[], g = 1, soft = 0): F32 {
  const n0 = Math.round(at * sr), ns = Math.max(1, Math.round(soft * sr));
  for (const [q, a, t60] of list) {
    const f = f0 * q; if (f > sr * 0.45 || f < 12) continue;
    const w = (TAU * f) / sr, r = Math.pow(10, -3 / (t60 * sr)), b = 2 * r * Math.cos(w), c = r * r, end = Math.min(out.length, n0 + Math.ceil(t60 * 1.2 * sr)); let y1 = 0, y2 = (-a * g * Math.sin(w)) / r;
    for (let i = n0; i < end; i++) { const y = b * y1 - c * y2; y2 = y1; y1 = y; const k = i - n0; out[i] += k < ns ? y * (0.5 - 0.5 * Math.cos((Math.PI * k) / ns)) : y; }
  }
  return out;
}
/** 会滑音、会慢慢起振的模态（锣、鼓、钟）：[频率比, 幅度, T60, 起振秒数, 滑音比例]。每个模态让出一次 */
export type GMode = readonly [number, number, number, number, number];
export function* gmodes(out: F32, sr: number, at: number, f0: number, list: readonly GMode[], bend: (t: number) => number, g = 1, seed = 1): Job<F32> {
  const rg = new Rng(seed), n0 = Math.round(at * sr), B = 32;
  for (const [q, a, t60, atk, bw] of list) {
    if (f0 * q > sr * 0.45) continue;
    const ph = atk > 0.002 ? rg.next() * TAU : 0, end = Math.min(out.length, n0 + Math.ceil(t60 * 1.15 * sr)); let x = Math.cos(ph), y = Math.sin(ph), e0 = 0;
    for (let i = n0; i < end; i += B) {
      const t = (i - n0) / sr, w = (TAU * f0 * q * (1 + (bend(t) - 1) * bw)) / sr, c = Math.cos(w), s = Math.sin(w), t1 = t + B / sr, e1 = a * g * Math.pow(10, (-3 * t1) / t60) * (atk > 0 ? 1 - Math.exp(-t1 / atk) : 1), m = Math.min(B, end - i), de = (e1 - e0) / B;
      for (let k = 0; k < m; k++) { const nx = x * c - y * s; y = x * s + y * c; x = nx; e0 += de; out[i + k] += y * e0; }
      const l = 1.5 - 0.5 * (x * x + y * y); x *= l; y *= l;
    }
    yield;
  }
  return out;
}

/* ───────── 噪声 ───────── */
export interface NoiseO { g?: number; atk?: number; tau: number; hold?: number; t?: FT; f?: number; f2?: number; q?: number; hp?: number; lp?: number; seed?: number }
/** 一团滤过的噪声：atk 起、hold 平、tau 指数衰减；f→f2 扫频 */
export function puff(out: F32, sr: number, at: number, o: NoiseO): F32 {
  const { g = 1, atk = 0.0006, tau, hold = 0, t = 'bp', f = 1000, f2 = f, q = 0.8, seed = 1 } = o, rg = new Rng(seed * 7919 + 13), n0 = Math.round(at * sr), len = atk + hold + tau * 7.5, n = Math.min(out.length - n0, Math.ceil(len * sr)), b = new BQ(sr, t, f, q), hp = o.hp ? new BQ(sr, 'hp', o.hp) : null, lp = o.lp ? new BQ(sr, 'lp', o.lp) : null, sweep = f2 !== f;
  // 带通越窄能量越小，按带宽补回来
  const mk = t === 'bp' ? Math.sqrt(q * 2.2) : 1;
  for (let i = 0; i < n; i++) {
    const s = i / sr; if (sweep && (i & 31) === 0) b.set(t, f * Math.pow(f2 / f, clamp(s / (atk + hold + tau * 3), 0, 1)), q);
    let v = b.run(rg.next() * 2 - 1); if (hp) v = hp.run(v); if (lp) v = lp.run(v);
    out[n0 + i] += v * mk * g * (s < atk ? s / atk : s < atk + hold ? 1 : Math.exp(-(s - atk - hold) / tau));
  }
  return out;
}
/** 粒子声：按密度随机撒很多极短的小碎响。雪的咯吱、火星、烟花噼啪、糖纸 */
export interface GrainO { rate: (u: number) => number; f: [number, number]; len: [number, number]; g?: number; pow?: number; q?: number; amp?: (u: number) => number; tone?: number; seed?: number; from?: number; to?: number }
export function* grains(ch: F32[], sr: number, o: GrainO): Bake {
  const rg = new Rng((o.seed ?? 1) * 104729 + 7), N = ch[0].length, T = N / sr, a = o.from ?? 0, b = o.to ?? T, pw = o.pow ?? 3, tone = o.tone ?? 0; let t = a, k = 0;
  while (t < b) {
    if ((++k & 63) === 0) yield;
    const u = (t - a) / (b - a), r = Math.max(0.5, o.rate(u)); t += -Math.log(1 - rg.next()) / r; if (t >= b) break;
    const f = o.f[0] * Math.pow(o.f[1] / o.f[0], rg.next()), len = rg.range(o.len[0], o.len[1]), n0 = Math.floor(t * sr), n = Math.min(N - n0, Math.ceil(len * sr * 5)), am = (o.g ?? 1) * Math.pow(rg.next(), pw) * (o.amp ? o.amp(u) : 1), p = rg.next(), gl = Math.cos((p * Math.PI) / 2), gr = Math.sin((p * Math.PI) / 2);
    const bq = new BQ(sr, 'bp', f, o.q ?? 1.4), w = (TAU * f) / sr, d = Math.exp(-1 / (len * sr)); let e = 1;
    for (let i = 0; i < n; i++) { const v = (bq.run(rg.next() * 2 - 1) * 1.8 * (1 - tone) + Math.sin(w * i) * tone) * e * am * Math.min(1, i / 6); e *= d; if (ch.length > 1) { ch[0][n0 + i] += v * gl * 1.4; ch[1][n0 + i] += v * gr * 1.4; } else ch[0][n0 + i] += v; }
  }
  return ch;
}
export const white = (n: number, seed: number): F32 => { const r = new Rng(seed * 31337 + 5), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = r.next() * 2 - 1; return o; };
/** 粉噪（Kellet 近似） */
export const pink = (n: number, seed: number): F32 => { const w = white(n, seed); let a = 0, b = 0, c = 0, d = 0; for (let i = 0; i < n; i++) { const x = w[i]; a = 0.99765 * a + x * 0.099046; b = 0.963 * b + x * 0.2965164; c = 0.57 * c + x * 1.0526913; d = a + b + c + x * 0.1848; w[i] = d * 0.22; } return w; };
/** 棕噪（隆隆声的底子），带一点回弹避免飘走 */
export const brown = (n: number, seed: number): F32 => { const w = white(n, seed); let y = 0; for (let i = 0; i < n; i++) { y = y * 0.9965 + w[i] * 0.06; w[i] = y; } return w; };
/** 随机起伏曲线：每秒 rate 个控制点，平滑插值，返回 0~1 */
export const wander = (seed: number, rate: number) => { const r = new Rng(seed * 977 + 3), v = Array.from({ length: 512 }, () => r.next()); return (t: number) => { const x = t * rate, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return v[i & 511] * (1 - s) + v[(i + 1) & 511] * s; }; };

/* ───────── 拨弦（扩展 Karplus-Strong）：古筝、琵琶 ───────── */
export interface PluckO { t60?: number; bright?: number; pick?: number; g?: number; nail?: number; seed?: number }
export function pluck(out: F32, sr: number, at: number, f: number, o: PluckO = {}): F32 {
  const { t60 = 1.6, bright = 0.7, pick = 0.13, g = 1, nail = 0.25, seed = 1 } = o, rg = new Rng(seed * 613 + 1), L = sr / f, S = 0.5 * (1 - bright) * 0.9 + 0.02, N = Math.floor(L - S - 0.15), dl = L - S - N, ap = (1 - dl) / (1 + dl), rho = Math.pow(10, -3 / (f * t60)), D = new Float32Array(N);
  // 初始波形：一对相反的脉冲（拨弦点决定谐波梳齿），按指甲软硬磨圆，再掺一点噪声
  const pk = Math.max(1, Math.round(pick * L)), sm = Math.exp((-TAU * (900 + 7000 * bright)) / sr); let lp = 0, lp2 = 0;
  for (let i = 0; i < N * 2; i++) { const j = i % N, x = (j === 0 ? 1 : 0) - (j === pk % N ? 1 : 0) + (rg.next() * 2 - 1) * nail * 0.16; lp = x + (lp - x) * sm; lp2 = lp + (lp2 - lp) * sm; if (i >= N) D[j] = lp2; }
  let m = 0, e = 0; for (let i = 0; i < N; i++) m += D[i]; m /= N; for (let i = 0; i < N; i++) { D[i] -= m; e += D[i] * D[i]; } const nz = g / Math.sqrt(e / N + 1e-12) / 2.6;
  const n0 = Math.round(at * sr), end = Math.min(out.length, n0 + Math.ceil(t60 * 1.15 * sr)); let p = 0, z = 0, ax = 0, ay = 0;
  for (let i = n0; i < end; i++) { const x = D[p]; const y = ((1 - S) * x + S * z) * rho; z = x; const v = ap * y + ax - ap * ay; ax = y; ay = v; D[p] = v; if (++p === N) p = 0; const k = i - n0; out[i] += x * nz * (k < 24 ? k / 24 : 1); }
  return out;
}

/* ───────── 收尾 ───────── */
export const sat = (x: F32, k: number): F32 => { const m = 1 / Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) * m; return x; };
export const mix = (out: F32, src: F32, at = 0, g = 1, sr = 48000): F32 => { const n0 = Math.round(at * sr); for (let i = Math.max(0, -n0); i < src.length && n0 + i < out.length; i++) out[n0 + i] += src[i] * g; return out; };
/** 去直流、首尾淡化 */
export function edges(x: F32, sr: number, fin = 0.0004, fout = 0.01, hp = 24): F32 {
  const b = new BQ(sr, 'hp', hp); b.proc(x); const a = Math.max(1, Math.round(fin * sr)), z = Math.max(1, Math.round(fout * sr)), n = x.length;
  for (let i = 0; i < a && i < n; i++) x[i] *= i / a; for (let i = 0; i < z && i < n; i++) x[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / z); return x;
}
/** K 加权后的 50ms 滑窗最大响度（dB）：短音效互相比大小用它，比峰值靠谱得多 */
export function* loudJob(ch: F32[], sr: number, win = 0.05): Job<number> {
  const n = ch[0].length, w = Math.min(n, Math.round(win * sr)), e = new Float32Array(n);
  for (const c of ch) { const a = new BQ(sr, 'hs', 1500, 0.7, 4), b = new BQ(sr, 'hp', 38, 0.5); yield* each(n, (i) => { const v = b.run(a.run(c[i])); e[i] += v * v; }, 24576); }
  let s = 0, m = 0; for (let i = 0; i < n; i++) { s += e[i]; if (i >= w) s -= e[i - w]; if (s > m) m = s; } return 10 * Math.log10(m / w + 1e-14);
}
export const loud = (ch: F32[], sr: number, win?: number) => run(loudJob(ch, sr, win));
/** 统一响度：把各种材质、各个音高调到同样“响”，峰值超过 top 的软压回去 */
export function* level(ch: F32[], sr: number, target = -16, top = 0.95): Bake {
  const g = dB(target - (yield* loudJob(ch, sr))); let pk = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { c[i] *= g; const a = Math.abs(c[i]); if (a > pk) pk = a; }
  if (pk > top) { const k = top * 0.6; for (const c of ch) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > k) c[i] = Math.sign(c[i]) * (k + (top - k) * Math.tanh((a - k) / (top - k))); } } return ch;
}
/** 首尾相接的噪声纹理：把多出来的尾巴等功率叠回开头 */
export const seamless = (x: F32, n: number): F32 => { const o = x.slice(0, n), k = x.length - n; for (let i = 0; i < k; i++) { const u = (i / k) * (Math.PI / 2); o[i] = x[i] * Math.sin(u) + x[n + i] * Math.cos(u); } return o; };
