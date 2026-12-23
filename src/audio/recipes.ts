/** 声音配方。全是纯计算，只碰 Float32Array：平时在 Worker 里跑，不占主线程；没有 Worker 时分片在主线程跑。一个采样文件都没有。 */
import { Rng, TAU, clamp } from '../core/math';
import { BQ, Bake, F32, GMode, Job, Mode, brown, buf, each, edges, filt, gmodes, grains, level, mix, modes, mtof, pink, pluck, puff, run, sat, seamless, wander, white } from './dsp';
import { Baa, PEOPLE, Roar, baa, critter, hum, line, roar, voice } from './voice';

export { RANGE, nearest } from './range';
export type { Pitched } from './range';
import type { Pitched } from './range';
import { RANGE } from './range';

type Recipe = (sr: number) => Bake;
/** 一口气能算完的短音：f 出波形，再统一到 target dB */
const short = (target: number, f: (sr: number) => F32 | F32[], top?: number): Recipe => function* (sr) { const x = f(sr); yield; return yield* level(Array.isArray(x) ? x : [x], sr, target, top); };
/** 高音区的高次泛音要收，不然扎耳朵 */
const tame = (f: number, lim = 6500) => (f < lim ? 1 : Math.pow(lim / f, 2.2));
const tamed = (f0: number, l: Mode[], lim?: number): Mode[] => l.map(([q, a, t]) => [q, a * tame(f0 * q, lim), t]);

/* ───────── 有音高的 ───────── */
const PITCH: Record<Pitched, (sr: number, midi: number) => Job<F32> | F32> = {
  // 卡林巴 + 木鱼：基音圆润，5.6 倍处一点“叮”，底下一声空腔的“笃”
  tick(sr, m) {
    const f = mtof(m), T = clamp(0.85 * Math.pow(523 / f, 0.5), 0.28, 1.15), x = buf(T * 1.05 + 0.02, sr);
    modes(x, sr, 0.0006, f, tamed(f, [[1, 1, T], [2.004, 0.24, T * 0.5], [3.02, 0.13, T * 0.3], [5.62, 0.27, 0.12], [9.3, 0.1, 0.05]]), 0.5, 0.0014);
    modes(x, sr, 0, 560 * Math.pow(f / 523, 0.3), [[1, 0.55, 0.055], [1.83, 0.3, 0.03]], 0.5, 0.0004); puff(x, sr, 0, { g: 0.3, tau: 0.002, f: 3600, q: 0.8, seed: m }); return x;
  },
  // 拨奏木琴：软槌，起头微微“啵”一下，像捏了一下糯米团
  soft(sr, m) {
    const f = mtof(m), T = clamp(0.62 * Math.pow(440 / f, 0.55), 0.2, 1.1), x = buf(T * 1.05 + 0.02, sr), g: GMode[] = [[1, 1, T, 0, 1], [2.01, 0.12, T * 0.45, 0, 1], [3.0, 0.06, T * 0.3, 0, 1], [3.97, 0.27 * tame(f * 4), 0.17, 0, 1], [9.8, 0.09 * tame(f * 9.8), 0.045, 0, 1]];
    run(gmodes(x, sr, 0.0008, f, g, (t) => 1 + 0.055 * Math.exp(-t / 0.013), 0.5)); puff(x, sr, 0, { g: 0.42, atk: 0.001, tau: 0.009, t: 'lp', f: 620, seed: m }); return x;
  },
  // 梆子：硬木对敲，短、脆、有腔
  wood(sr, m) {
    const f = mtof(m), T = clamp(0.3 * Math.pow(523 / f, 0.4), 0.14, 0.42), x = buf(T * 1.1 + 0.03, sr);
    modes(x, sr, 0.0002, f, tamed(f, [[1, 1, T], [1.996, 0.16, T * 0.5], [2.97, 0.46, 0.1], [6.1, 0.2, 0.04], [8.8, 0.08, 0.02]]), 0.5, 0.0005);
    modes(x, sr, 0, 1180 * Math.pow(f / 523, 0.25), [[1, 0.6, 0.028], [1.71, 0.34, 0.018], [0.52, 0.4, 0.04]], 0.5, 0.0003); puff(x, sr, 0, { g: 0.4, tau: 0.0024, f: 2700, q: 0.7, seed: m }); return x;
  },
  // 瓷碗：碗沿的环向模态，成对微微失谐，所以有细小的颤
  clay(sr, m) {
    const f = mtof(m), T = clamp(0.8 * Math.pow(784 / f, 0.5), 0.25, 1.1), x = buf(T * 1.05 + 0.02, sr);
    modes(x, sr, 0, f, tamed(f, [[1, 0.8, T], [1.0045, 0.3, T * 0.9], [2.71, 0.42, T * 0.55], [2.722, 0.2, T * 0.5], [5.05, 0.24, T * 0.3], [7.9, 0.12, 0.09], [0.5, 0.1, 0.12]], 7500), 0.5, 0.0004); puff(x, sr, 0, { g: 0.26, tau: 0.0014, t: 'hp', f: 3800, seed: m }); return x;
  },
  // 小铜铃：亮、长，两只铃铛几乎同音，拍出闪闪的光
  metal(sr, m) {
    const f = mtof(m), T = clamp(1.25 * Math.pow(784 / f, 0.45), 0.45, 1.8), x = buf(T + 0.02, sr);
    modes(x, sr, 0, f, tamed(f, [[1, 0.72, T], [1.0036, 0.42, T * 0.92], [2.0, 0.24, T * 0.6], [2.756, 0.4, T * 0.42], [2.768, 0.22, T * 0.4], [5.404, 0.26, T * 0.2], [8.93, 0.12, 0.09], [12.9, 0.05, 0.04]], 8000), 0.5, 0.0005); puff(x, sr, 0, { g: 0.16, tau: 0.0016, t: 'hp', f: 5200, seed: m }); return x;
  },
  // 纸包着的弦：琵琶短拨
  paper(sr, m) { const f = mtof(m), x = buf(0.62, sr); pluck(x, sr, 0, f, { t60: clamp(0.55 * Math.pow(440 / f, 0.3), 0.3, 0.8), bright: 0.62, pick: 0.17, g: 0.8, nail: 0.6, seed: m }); filt(x, sr, 'pk', 620, 1.1, 4); filt(x, sr, 'pk', 2300, 1.2, 3); return filt(x, sr, 'lp', 7000, 0.6); },
  // 酒杯相碰：两只杯子，后一只高四度、轻一点
  glass(sr, m) {
    const f = mtof(m), T = clamp(1.05 * Math.pow(1046 / f, 0.5), 0.4, 1.5), x = buf(T + 0.03, sr), G = (at: number, k: number, g: number) => modes(x, sr, at, f * k, tamed(f * k, [[1, 0.8, T], [1.002, 0.4, T * 0.95], [2.32, 0.4, T * 0.6], [4.25, 0.2, T * 0.36], [6.63, 0.1, T * 0.2], [9.38, 0.05, 0.08]], 7000), g, 0.0006); G(0, 1, 0.5); G(0.011, 1.3348, 0.13); puff(x, sr, 0, { g: 0.1, tau: 0.001, t: 'hp', f: 6000, seed: m }); return x;
  },
  // 钟琴 / 八音盒：各种“叮”的底色
  bell(sr, m) { const f = mtof(m), T = clamp(1.3 * Math.pow(784 / f, 0.4), 0.5, 1.9), x = buf(T + 0.02, sr); modes(x, sr, 0, f, tamed(f, [[1, 1, T], [1.0018, 0.3, T * 0.9], [2.0, 0.09, T * 0.5], [2.756, 0.2, T * 0.26], [5.4, 0.1, 0.1]], 7000), 0.5, 0.0011); return x; },
  // 古筝：长弦、指甲、桐木面板
  zheng(sr, m) {
    const f = mtof(m), T = clamp(2.1 * Math.pow(220 / f, 0.45), 0.7, 2.6), x = buf(T * 0.95, sr); pluck(x, sr, 0.0015, f, { t60: T, bright: 0.8, pick: 0.115, g: 0.8, nail: 0.5, seed: m }); puff(x, sr, 0, { g: 0.1, tau: 0.003, f: 3100, q: 0.9, seed: m + 5 });
    filt(x, sr, 'pk', 245, 1.4, 3.5); filt(x, sr, 'pk', 520, 1.6, 3); filt(x, sr, 'pk', 1450, 1.2, 2.5); return filt(x, sr, 'hs', 5200, 0.7, -3);
  },
  // 唢呐：双簧片，1k 和 3k 两个亮峰，进音从下面滑上来
  suona(sr, m) { const f = mtof(m); return voice(sr, { dur: 0.62, seed: m, f0: line([0, f * 0.9], [0.09, f * 1.012], [0.2, f], [1, f * 0.995]), amp: line([0, 0], [0.05, 0.9], [0.12, 1], [0.7, 0.85], [1, 0]), vow: [[0, 1050, 1700, 3000, 3900, 5600], [1, 1120, 1750, 3150, 4000, 5700]], wob: { rate: 5.9, fm: 0.018, am: 0.14, from: 0.3 }, breath: 0.03, rough: 0.02, jit: 0.004, tilt: 9000, drive: 1.5 }); },
  // 光环：没有槌头的一圈“嗡——”，音高边散边往上飘一点，像一个环在天上张开
  *halo(sr, m) {
    const f = mtof(m), x = buf(1.15, sr); yield* gmodes(x, sr, 0, f, [[1, 1, 1.05, 0.014, 1], [1.004, 0.6, 0.95, 0.02, 1], [2.01, 0.34, 0.6, 0.03, 1], [2.998, 0.22, 0.42, 0.02, 1], [4.72, 0.15 * tame(f * 4.72, 5000), 0.24, 0.006, 1]], (t) => 1.03 - 0.055 * Math.exp(-t / 0.11), 0.5, m);
    const n = x.length; for (let i = 0; i < n; i++) x[i] *= 0.78 + 0.22 * Math.cos((TAU * 8.5 * i) / sr); return x;
  },
};

/* ───────── 锣鼓家伙 ───────── */
/** 鼓：圆膜模态 + 绷紧的皮往下松的滑音 + 鼓槌 */
function* drum(sr: number, f0: number, T: number, bend: number, bt: number, slap: number, sec: number, seed: number): Job<F32> {
  const x = buf(sec, sr), Q = [1, 1.593, 2.136, 2.296, 2.653, 2.917, 3.156, 3.5, 4.06], A = [1, 0.62, 0.42, 0.34, 0.24, 0.2, 0.15, 0.12, 0.08]; yield* gmodes(x, sr, 0.0004, f0, Q.map((q, i): GMode => [q, A[i], T * Math.pow(0.8, i), 0, 1]), (t) => 1 + bend * Math.exp(-t / bt), 0.55, seed);
  puff(x, sr, 0, { g: slap, tau: 0.007, f: f0 * 9, f2: f0 * 5, q: 0.7, seed }); puff(x, sr, 0, { g: slap * 0.7, tau: 0.028, t: 'lp', f: f0 * 5.5, seed: seed + 1 }); return x;
}
/** 三路模态分到中、左、右，得到宽而不散的声场 */
function* wide(sr: number, sec: number, f0: number, list: GMode[], bend: (t: number) => number, seed: number): Bake {
  const C = buf(sec, sr), L = buf(sec, sr), R = buf(sec, sr), P = [C, L, R]; for (let k = 0; k < 3; k++) yield* gmodes(P[k], sr, 0, f0, list.filter((_, i) => i % 3 === k), bend, 0.3, seed + k);
  for (let i = 0; i < C.length; i++) { const c = C[i], l = L[i], r = R[i]; L[i] = c + l * 1.25 + r * 0.35; R[i] = c + r * 1.25 + l * 0.35; } return [L, R];
}
/** 锣的模态表：从 lo 到 hi 倍频间撒 n 个，能量集中在 pk 附近；越高起得越慢、散得越快，锣“开花”就靠这个 */
function gongModes(f0: number, n: number, hi: number, pk: number, T: number, bloom: number, bw: number, seed: number): GMode[] {
  const r = new Rng(seed), l: GMode[] = [[1, 1, T, 0, bw], [1.007, 0.35, T * 0.9, 0, bw]];
  for (let i = 1; i < n; i++) { const q = Math.pow(hi, Math.pow(i / n, 0.72)) * (1 + (r.next() - 0.5) * 0.09), f = f0 * q, d = Math.log2(f / pk), a = Math.exp(-0.5 * (d / 1.25) ** 2) * (0.45 + 0.9 * r.next()); l.push([q, a * 0.62, Math.max(0.12, T * Math.pow(f0 / f, 0.5) * (0.7 + 0.6 * r.next())), bloom * Math.pow(f / 1000, 0.6) * (0.5 + r.next()), bw * Math.pow(f0 / f, 0.35)]); } return l;
}
/** 大锣的“哗——”：几个频段各自起、各自散 */
function* wash(x: F32[], sr: number, bands: readonly (readonly [f: number, a: number, atk: number, T: number])[], g: number, seed: number): Job<void> {
  for (let c = 0; c < x.length; c++) for (let k = 0; k < bands.length; k++) {
    const [f, a, atk, T] = bands[k], r = new Rng(seed + c * 50 + k * 7), b = new BQ(sr, 'bp', f, 1.1), b2 = new BQ(sr, 'bp', f * 1.13, 1.1), w = wander(seed + 9 + c * 50 + k, 5 + k * 2), o = x[c], A = 3.2 * a * g, dA = Math.exp(-1 / (atk * sr)), dT = Math.pow(10, -3 / (T * sr)); let up = 1, e = 1;
    yield* each(Math.min(o.length, Math.ceil(T * sr)), (i) => { up *= dA; e *= dT; o[i] += b2.run(b.run(r.next() * 2 - 1)) * A * (1 - up) * e * (0.55 + 0.9 * w(i / sr)); });
  }
}
function* cymbal(sr: number, sec: number, T: number, seed: number): Bake {
  const r = new Rng(seed), l: GMode[] = []; for (let i = 0; i < 96; i++) { const f = 380 * Math.pow(30, Math.pow(i / 96, 0.62)) * (1 + (r.next() - 0.5) * 0.06), d = Math.log2(f / 4200); l.push([f / 1000, (0.25 + r.next()) * Math.exp(-0.5 * (d / 1.35) ** 2) * 0.4, T * Math.pow(1800 / (f + 900), 0.45) * (0.6 + 0.8 * r.next()), 0.0016 + 0.004 * r.next(), 0]); }
  const x = yield* wide(sr, sec, 1000, l, () => 1, seed); for (let c = 0; c < 2; c++) { puff(x[c], sr, 0, { g: 0.34, tau: 0.02, t: 'hp', f: 3600, lp: 13000, seed: seed + c }); yield; puff(x[c], sr, 0, { g: 0.13, tau: T * 0.16, t: 'hp', f: 6000, lp: 14000, seed: seed + 5 + c }); yield; } return x;
}
/** 炮仗：极短的激波 + 纸屑飞散 + 墙角弹回来的一下 */
function bang(sr: number, v: number): F32 {
  const r = new Rng(500 + v * 17), x = buf(0.42, sr), f = 1500 * (0.75 + r.next() * 0.7), n = Math.round(sr * (0.0007 + 0.0005 * r.next())); for (let i = 0; i < n; i++) x[i] += (1 - (2 * i) / n) * 1.5 * Math.min(1, i / 5);
  puff(x, sr, 0, { g: 1.5, atk: 0.0002, tau: 0.0042, f, q: 0.45, seed: v }); puff(x, sr, 0.0005, { g: 0.75, tau: 0.02, t: 'lp', f: 900, seed: v + 40 }); puff(x, sr, 0.001, { g: 0.2, tau: 0.05, f: 2600, q: 0.4, seed: v + 80 });
  modes(x, sr, 0, 150 * (0.85 + r.next() * 0.4), [[1, 0.9, 0.09], [1.7, 0.4, 0.05]], 1, 0.0006); const d = 0.021 + r.next() * 0.03; puff(x, sr, d, { g: 0.3, tau: 0.012, f: f * 0.6, q: 0.5, seed: v + 120 }); return sat(x, 1.5);
}

/* ═════════ 总表 ═════════ */
const R: Record<string, Recipe> = {};
const isJob = (x: Job<F32> | F32): x is Job<F32> => typeof (x as Job<F32>).next === 'function';
for (const p of Object.keys(PITCH) as Pitched[]) for (let m = RANGE[p][0]; m <= RANGE[p][1]; m += RANGE[p][2]) R[`${p}_${m}`] = function* (sr) { const g = PITCH[p](sr, m), x = isJob(g) ? yield* g : g; yield; return yield* level([edges(x, sr, 0.0002, 0.02)], sr, -16); };
for (const k of ['happy', 'yelp', 'small', 'big'] as Baa[]) for (let v = 0; v < 4; v++) R[`baa_${k}_${v}`] = function* (sr) { return [yield* baa(sr, k, v)]; };
for (const w of PEOPLE) for (let v = 0; v < 2; v++) R[`hum_${w}_${v}`] = function* (sr) { return [yield* hum(sr, w, v)]; };
for (let v = 0; v < 3; v++) R[`critter_${v}`] = function* (sr) { return [yield* critter(sr, v)]; };
for (const e of ['see', 'bite', 'stun', 'fear', 'caught'] as Roar[]) R[`roar_${e}`] = function* (sr) { return [yield* roar(sr, e)]; };
for (let v = 0; v < 6; v++) R[`bang_${v}`] = short(-13, (sr) => edges(bang(sr, v), sr, 0.0001, 0.05));

/* 沾到球上的那一下 */
/** 每种材质一声没有音高的“嗒”：滚得密时旋律要等格子，这一声不等，手感靠它。[主频, 余响, 槌头噪声的频率] */
const TAP: Record<string, [number, number, number]> = { tick: [1500, 0.022, 3400], wood: [980, 0.028, 2300], clay: [2550, 0.034, 4600], metal: [3250, 0.07, 5600], glass: [3900, 0.055, 6400] };
for (const [k, [f, T, nf]] of Object.entries(TAP)) for (let v = 0; v < 2; v++) R[`tap_${k}_${v}`] = short(-22, (sr) => { const x = buf(0.03 + T * 1.3, sr); modes(x, sr, 0, f * (1 + v * 0.11), [[1, 0.6, T], [1.61, 0.34, T * 0.7], [2.43, 0.18, T * 0.5]], 0.5, 0.0003); puff(x, sr, 0, { g: 0.4, tau: 0.0016, f: nf, q: 0.7, seed: 300 + f + v }); return edges(x, sr, 0.0001, 0.008); });
for (let v = 0; v < 2; v++) R[`tap_paper_${v}`] = short(-22, (sr) => { const x = buf(0.06, sr); run(grains([x], sr, { rate: (u) => 900 * (1 - u) + 100, f: [2400, 7800], len: [0.0006, 0.0022], g: 1, pow: 1.8, q: 0.9, amp: (u) => (1 - u) ** 1.6, seed: 310 + v })); return edges(x, sr, 0.0003, 0.012, 600); });
// 毛线球沾上东西的“噗”，三种大小的闷响
for (let v = 0; v < 3; v++) R[`wool_${v}`] = short(-22, (sr) => { const x = buf(0.12, sr); puff(x, sr, 0, { g: 0.8, atk: 0.003, tau: 0.015, t: 'lp', f: 1100 + v * 350, hp: 160, seed: 60 + v }); puff(x, sr, 0.004, { g: 0.25, atk: 0.004, tau: 0.02, f: 3000, q: 0.5, seed: 64 + v }); return edges(x, sr); });
for (let v = 0; v < 3; v++) R[`thump_${v}`] = short(-18, (sr) => { const f = [132, 98, 74][v], x = buf(0.3 + v * 0.14, sr); run(gmodes(x, sr, 0, f, [[1, 1, 0.2 + v * 0.1, 0, 1], [2.02, 0.45, 0.13 + v * 0.05, 0, 1], [3.1, 0.24, 0.08, 0, 1]], (t) => 1 + 0.75 * Math.exp(-t / 0.02), 0.6)); puff(x, sr, 0, { g: 0.6, atk: 0.001, tau: 0.016 + v * 0.006, t: 'lp', f: 560 - v * 70, seed: 70 + v }); return edges(sat(x, 2), sr, 0.0005, 0.04); });
for (let v = 0; v < 4; v++) R[`rustle_${v}`] = function* (sr) { const w = wander(80 + v, 55), x = yield* grains([buf(0.26, sr), buf(0.26, sr)], sr, { rate: (u) => 520 * (1 - u) + 60, f: [2200, 9000], len: [0.0008, 0.004], g: 1, pow: 2.4, q: 0.9, amp: (u) => Math.pow(1 - u, 1.4) * (0.25 + w(u * 0.26)), seed: 80 + v }); return yield* level(x.map((c) => edges(filt(c, sr, 'lp', 9500, 0.6), sr, 0.001, 0.03, 700)), sr, -20, 0.42); };

/* 锣鼓 */
R.tanggu = function* (sr) { return yield* level([edges(yield* drum(sr, 168, 0.34, 0.16, 0.022, 0.75, 0.5, 11), sr)], sr, -13); }; R.tanggu2 = function* (sr) { return yield* level([edges(yield* drum(sr, 214, 0.26, 0.14, 0.018, 0.8, 0.4, 12), sr)], sr, -14); };
R.dagu = function* (sr) { const x = yield* drum(sr, 84, 0.78, 0.36, 0.034, 1.1, 1.2, 13); puff(x, sr, 0, { g: 0.55, atk: 0.001, tau: 0.045, f: 260, q: 0.6, seed: 14 }); return yield* level([edges(sat(x, 2.3), sr, 0.0004, 0.1, 24)], sr, -11); };
R.daluo = function* (sr) { const x = yield* wide(sr, 2.3, 292, gongModes(292, 46, 17, 950, 1.7, 0.012, 1, 21), (t) => 1 + 0.13 * Math.exp(-t / 0.2), 21); for (let c = 0; c < 2; c++) puff(x[c], sr, 0, { g: 0.3, tau: 0.009, f: 1500, q: 0.5, seed: 22 + c }); return yield* level(x.map((c) => edges(c, sr, 0.0005, 0.2)), sr, -12); };
R.xiaoluo = function* (sr) { const x = yield* wide(sr, 1.1, 640, gongModes(640, 26, 9, 1500, 0.95, 0.004, 1, 31), (t) => 1.05 - 0.17 * Math.exp(-t / 0.075), 31); for (let c = 0; c < 2; c++) puff(x[c], sr, 0, { g: 0.2, tau: 0.005, f: 2600, q: 0.6, seed: 32 + c }); return yield* level(x.map((c) => edges(c, sr, 0.0004, 0.12)), sr, -14); };
R.bo = function* (sr) { return yield* level((yield* cymbal(sr, 1.9, 1.5, 41)).map((c) => edges(c, sr, 0.0004, 0.25, 200)), sr, -14); };
R.boc = function* (sr) { return yield* level((yield* cymbal(sr, 0.34, 0.2, 43)).map((c) => edges(c, sr, 0.0004, 0.06, 250)), sr, -15); };
// 大抄锣：闷闷地一撞，高频过一会儿才“开花”，拖很久。24k 采样率足够，省一半
R.chau = function* (sr0) {
  const sr = sr0 / 2, l = gongModes(88, 76, 48, 640, 5.2, 0.24, 0.4, 51); l[0] = [1, 0.5, 4.2, 0.004, 0.4]; l[1] = [1.009, 0.28, 3.8, 0.02, 0.4]; const x = yield* wide(sr, 5.6, 88, l, (t) => 1 + 0.03 * Math.exp(-t / 0.5), 51);
  yield* wash(x, sr, [[260, 0.55, 0.012, 3.6], [520, 0.75, 0.05, 3.4], [1050, 0.85, 0.12, 2.9], [2100, 0.7, 0.2, 2.2], [4100, 0.45, 0.28, 1.5], [7000, 0.22, 0.32, 1.1]], 0.42, 55); for (let c = 0; c < 2; c++) puff(x[c], sr, 0, { g: 0.7, atk: 0.002, tau: 0.04, t: 'lp', f: 420, seed: 52 + c }); return yield* level(x.map((c) => edges(c, sr, 0.001, 1.2, 30)), sr, -13);
};
// 零点的钟：撞木闷响 → 主音 D 清清楚楚地唱几秒，低八度的嗡鸣带着慢慢的“嗡—嗡—”
R.zhong = function* (sr0) {
  const sr = sr0 / 2, h = 73.42, T = 12, l: GMode[] = []; for (const [q, a, t] of [[1, 0.3, 1], [2, 0.72, 0.85], [2.41, 0.5, 0.62], [3.01, 0.55, 0.55], [4.04, 1, 0.5], [5.36, 0.62, 0.38], [6.78, 0.55, 0.3], [8.3, 0.46, 0.24], [10.1, 0.38, 0.18], [12.2, 0.3, 0.14], [14.7, 0.24, 0.1], [18.1, 0.17, 0.07], [23, 0.12, 0.05], [29, 0.09, 0.035], [37, 0.06, 0.022]]) { l.push([q, a, T * t, 0.0015, 0], [q + 0.0062 * (1 + q * 0.12), a * 0.62, T * t * 0.94, 0.003, 0]); }
  const x = yield* wide(sr, 9, h, l, () => 1, 61); for (let c = 0; c < 2; c++) { puff(x[c], sr, 0, { g: 0.9, atk: 0.0015, tau: 0.022, t: 'lp', f: 900, seed: 62 + c }); puff(x[c], sr, 0, { g: 0.6, atk: 0.001, tau: 0.007, f: 1700, q: 0.6, seed: 64 + c }); } return yield* level(x.map((c) => edges(c, sr, 0.0008, 2.5, 30)), sr, -12);
};

/* 烟花。一朵花 = 低频的“咚”（boomL，按大小）+ 主体（boomR / S / D，按花型的脾气）+ 滚回来的尾巴（boomT）+ 各自的拿手戏 */
for (let v = 0; v < 3; v++) R[`boomL_${v}`] = function* (sr0) { // 低频下坠 + 中频一团气浪：越大越低越长。谐波和气浪让小喇叭也推得动
  const sr = sr0 / 2, f = [92, 66, 50][v], x = buf([0.9, 1.5, 2.2][v], sr), T = [0.46, 0.75, 1.15][v]; yield* gmodes(x, sr, 0, f, [[1, 1, T, 0, 1], [1.52, 0.5, T * 0.55, 0, 1], [2.3, 0.34, T * 0.38, 0, 1], [3.4, 0.2, T * 0.25, 0, 1]], (t) => 1 + 1.9 * Math.exp(-t / (0.028 + v * 0.012)), 0.58, 90 + v); sat(x, 2.6);
  puff(x, sr, 0, { g: 1.7, atk: 0.0012, tau: 0.045 + v * 0.02, t: 'lp', f: 1300 - v * 260, hp: 110, seed: 91 + v }); puff(x, sr, 0, { g: 1.0, atk: 0.004, tau: 0.13 + v * 0.08, f: 360 - v * 50, q: 0.55, hp: 120, seed: 95 + v }); return yield* level([edges(x, sr, 0.0006, 0.25, 26)], sr, -12); };
/** 大场面用的主体：又宽又厚，终场三记重击靠它 */
for (let v = 0; v < 3; v++) R[`boomC_${v}`] = short(-14, (sr) => { const x = buf(0.5, sr); puff(x, sr, 0, { g: 1.3, atk: 0.0002, tau: 0.007, f: 1700 + v * 500, q: 0.35, seed: 100 + v }); puff(x, sr, 0, { g: 1.0, atk: 0.0008, tau: 0.055, f: 620, q: 0.4, seed: 103 + v }); puff(x, sr, 0.003, { g: 0.3, tau: 0.085, t: 'hp', f: 2400, lp: 9000, seed: 106 + v }); return edges(sat(x, 1.6), sr, 0.0001, 0.06); });
/** 圆：牡丹、菊。“嘭”，中频饱满，收得干净 */
for (let v = 0; v < 3; v++) R[`boomR_${v}`] = short(-14, (sr) => { const x = buf(0.36, sr); puff(x, sr, 0, { g: 1.1, atk: 0.0009, tau: 0.013, f: 820 + v * 130, q: 0.5, seed: 400 + v }); puff(x, sr, 0, { g: 1.1, atk: 0.0016, tau: 0.045, f: 430 + v * 45, q: 0.6, seed: 403 + v }); modes(x, sr, 0, 196 + v * 21, [[1, 0.8, 0.13], [1.74, 0.45, 0.08], [2.6, 0.22, 0.05]], 0.8, 0.0012); return edges(sat(x, 1.5), sr, 0.0002, 0.06); });
/** 软：柳、棕榈、蜂群。“呼——噗”，没有棱角，气浪慢慢推过来 */
for (let v = 0; v < 2; v++) R[`boomS_${v}`] = short(-16, (sr) => { const x = buf(0.95, sr); puff(x, sr, 0, { g: 1.2, atk: 0.016, tau: 0.13, t: 'lp', f: 460 + v * 80, hp: 90, seed: 410 + v }); puff(x, sr, 0.01, { g: 0.7, atk: 0.03, tau: 0.17, f: 760, f2: 280, q: 0.6, seed: 413 + v }); return edges(x, sr, 0.002, 0.2); });
/** 脆：噼啪、千轮、闪烁。“啪！”，又干又亮，几乎没有肚子 */
for (let v = 0; v < 3; v++) R[`boomD_${v}`] = short(-14, (sr) => { const x = buf(0.24, sr); puff(x, sr, 0, { g: 1.5, atk: 0.0001, tau: 0.0045, f: 2500 + v * 450, q: 0.35, seed: 420 + v }); puff(x, sr, 0, { g: 0.8, atk: 0.0003, tau: 0.02, f: 1500 + v * 200, q: 0.5, seed: 423 + v }); puff(x, sr, 0.001, { g: 0.32, tau: 0.035, t: 'hp', f: 3400, lp: 10500, seed: 426 + v }); return edges(sat(x, 1.8), sr, 0.0001, 0.04, 180); });
for (let v = 0; v < 2; v++) R[`boomT_${v}`] = function* (sr0) { // 山谷里滚回来的尾巴：一团一团，越滚越闷
  const sr = sr0 / 2, o: F32[] = []; for (let c = 0; c < 2; c++) { const n = Math.round(2.8 * sr), x = pink(n, 110 + v * 2 + c) as F32, w = wander(112 + v * 3 + c, 7.5), l = new BQ(sr, 'lp', 900, 0.6), l2 = new BQ(sr, 'lp', 900, 0.6), h = new BQ(sr, 'hp', 85); yield* each(n, (i) => { const t = i / sr; if ((i & 63) === 0) { const f = 1100 * Math.exp(-t * 1.25) + 170; l.set('lp', f, 0.6); l2.set('lp', f * 1.3, 0.6); } x[i] = h.run(l2.run(l.run(x[i]))) * Math.min(1, t / 0.05) * Math.exp(-t / 0.72) * (0.3 + 1.1 * w(t)); }); o.push(edges(x, sr, 0.002, 0.5, 40)); } return yield* level(o, sr, -16); };
for (let v = 0; v < 3; v++) R[`crkl_${v}`] = function* (sr) { const x = yield* grains([buf(2.3, sr), buf(2.3, sr)], sr, { rate: (u) => (u < 0.12 ? 40 + u * 2200 : 300 * Math.pow(1 - u, 1.2) + 4), f: [1700, 8200], len: [0.0006, 0.0034], g: 1, pow: 4.2, q: 0.8, amp: (u) => Math.min(1, u * 9) * Math.pow(1 - u, 0.5), seed: 120 + v, from: 0.12 }); return yield* level(x.map((c) => edges(filt(c, sr, 'lp', 10500, 0.6), sr, 0.001, 0.05, 500)), sr, -17, 0.5); };
R.strobe = function* (sr) { const x = [buf(2.6, sr), buf(2.6, sr)], r = new Rng(131); for (let k = 0; k < 120; k++) { if ((k & 15) === 15) yield; const t = 0.15 + Math.pow(r.next(), 0.8) * 2.2, p = r.next(), g = 0.3 + 0.7 * r.next(); puff(x[p < 0.5 ? 0 : 1], sr, t, { g, tau: 0.0035, f: 2600 + r.next() * 3800, q: 0.7, seed: 140 + k }); puff(x[p < 0.5 ? 1 : 0], sr, t + 0.0006, { g: g * 0.35, tau: 0.003, f: 2600 + r.next() * 3000, q: 0.7, seed: 340 + k }); } return yield* level(x.map((c) => edges(c, sr, 0.001, 0.05, 500)), sr, -19, 0.5); };
R.willow = function* (sr) { const o: F32[] = []; for (let c = 0; c < 2; c++) { const n = Math.round(3.4 * sr), x = white(n, 150 + c) as F32, w = wander(152 + c, 19), w2 = wander(155 + c, 3), b = new BQ(sr, 'bp', 5200, 0.6), h = new BQ(sr, 'hp', 1800); yield* each(n, (i) => { const t = i / sr; if ((i & 127) === 0) b.set('bp', 6400 * Math.exp(-t * 0.3) + 900, 0.55); x[i] = h.run(b.run(x[i])) * Math.min(1, t / 0.35) * Math.exp(-Math.max(0, t - 0.5) / 0.85) * (0.35 + 0.8 * w(t)) * (0.6 + 0.6 * w2(t)); }); o.push(edges(x, sr, 0.005, 0.5, 400)); yield; } yield* grains(o, sr, { rate: (u) => 130 * (1 - u), f: [3000, 9000], len: [0.0006, 0.002], g: 0.5, pow: 3, amp: (u) => 1 - u, seed: 158, from: 0.3 }); return yield* level(o, sr, -20); };
R.swarm = function* (sr) { const o = [buf(1.9, sr), buf(1.9, sr)], r = new Rng(161); for (let k = 0; k < 9; k++) { const f0 = 380 + r.next() * 620, w = wander(162 + k, 9), t0 = r.next() * 0.25, len = 0.9 + r.next() * 0.6, p = r.next(), n0 = Math.floor(t0 * sr), n = Math.floor(len * sr), b = new BQ(sr, 'bp', 1800 + r.next() * 1800, 0.9); let ph = 0; yield* each(Math.min(n, o[0].length - n0), (i) => { const t = i / sr; ph += (f0 * (0.75 + 0.9 * w(t)) * (1 + 0.04 * Math.sin(TAU * 31 * t))) / sr; const s = b.run((ph % 1) * 2 - 1 + (r.next() - 0.5) * 0.5), e = Math.sin((Math.PI * i) / n) ** 1.4 * 0.3, d = clamp(p + 0.3 * Math.sin(t * 5 + k), 0, 1); o[0][n0 + i] += s * e * (1 - d); o[1][n0 + i] += s * e * d; }); } return yield* level(o.map((c) => edges(c, sr, 0.004, 0.1, 200)), sr, -21); };
/** 千轮：几十朵小花接连张开，“噗噗噗噗噗”滚成一片 */
R.many = function* (sr) { const x = [buf(1.5, sr), buf(1.5, sr)], r = new Rng(430); for (let k = 0; k < 46; k++) { if ((k & 7) === 7) yield; const t = 0.16 + 0.95 * Math.pow(k / 46, 0.85) + 0.05 * r.next(), p = r.next(), f = 620 * Math.pow(3.2, r.next()), g = (0.35 + 0.65 * r.next()) * Math.sin(Math.PI * Math.min(1, 0.12 + k / 50)); for (let c = 0; c < 2; c++) puff(x[c], sr, t + c * 0.0004, { g: g * (c ? p : 1 - p), atk: 0.0004, tau: 0.007 + 0.012 * r.next(), f, q: 0.55, seed: 431 + k * 3 }); } return yield* level(x.map((c) => edges(c, sr, 0.001, 0.08, 220)), sr, -17, 0.7); };

/* 循环纹理：首尾叠回去，听不出接口。half = 只有低频的用 24k 采样率 */
const loop = (sec: number, target: number, f: (sr: number, n: number, c: number) => F32 | Job<F32>, half = false): Recipe => function* (sr0) { const sr = half ? sr0 / 2 : sr0, n = Math.round(sec * sr), o: F32[] = []; for (let c = 0; c < 2; c++) { const g = f(sr, n + Math.round(0.25 * sr), c), x = seamless(isJob(g) ? yield* g : g, n); let m = 0; for (let i = 0; i < n; i++) m += x[i]; m /= n; for (let i = 0; i < n; i++) x[i] -= m; o.push(x); yield; } return yield* level(o, sr, target, 1.2); };
R.l_noise = loop(2.7, -20, (_, n, c) => white(n, 170 + c)); R.l_pink = loop(3.1, -20, (_, n, c) => pink(n, 172 + c));
// 桌布：绒绒的一层，带布纹细密的起伏
R.l_cloth = loop(2.4, -20, function* (sr, n, c) { const x = pink(n, 180 + c), l = new BQ(sr, 'lp', 1500, 0.6), h = new BQ(sr, 'hp', 130), w = wander(181 + c, 34), w2 = wander(183 + c, 6); yield* each(n, (i) => { x[i] = h.run(l.run(x[i])) * (0.55 + 0.6 * w(i / sr)) * (0.7 + 0.5 * w2(i / sr)); }); return x; });
// 砖路：沙砾 + 小石子 + 砖缝
R.l_brick = loop(2.4, -20, function* (sr, n, c) { const x = pink(n, 186 + c), b = new BQ(sr, 'bp', 1050, 0.55), w = wander(187 + c, 22); yield* each(n, (i) => { x[i] = b.run(x[i]) * (0.35 + 0.5 * w(i / sr)); }); yield* grains([x], sr, { rate: () => 75, f: [900, 4200], len: [0.001, 0.005], g: 0.9, pow: 3, q: 3.5, seed: 188 + c }); yield* grains([x], sr, { rate: () => 11, f: [260, 620], len: [0.006, 0.014], g: 1.1, pow: 1.4, q: 2, seed: 190 }); return x; });
// 雪：咯吱咯吱，成簇的碎裂声压在闷闷的底子上
R.l_snow = loop(2.8, -20, function* (sr, n, c) { const x = pink(n, 192 + c), l = new BQ(sr, 'lp', 520, 0.7), h = new BQ(sr, 'hp', 110), w = wander(193, 5.4), T = n / sr; yield* each(n, (i) => { x[i] = h.run(l.run(x[i])) * (0.4 + 0.9 * w(i / sr)); }); yield* grains([x], sr, { rate: (u) => 60 + 620 * Math.pow(w(u * T), 2.2), f: [1500, 5600], len: [0.0009, 0.0046], g: 1.25, pow: 2.6, q: 1.6, amp: (u) => 0.3 + w(u * T), seed: 195 + c }); return x; });
// 冰：滑、薄，底下有玻璃一样的共鸣，偶尔“啾”一声，冰裂的声音是往下滑的
R.l_ice = loop(3.4, -21, function* (sr, n, c) { const s = white(n, 197 + c), x = new Float32Array(n) as F32, h = new BQ(sr, 'bp', 5200, 0.6), P = [640, 1190, 1870, 2730, 3900].map((f, i) => new BQ(sr, 'bp', f * (1 + c * 0.004), 55 - i * 5)), w = wander(198 + c, 8); yield* each(n, (i) => { let v = h.run(s[i]) * 0.3 * (0.5 + 0.7 * w(i / sr)); for (let k = 0; k < 5; k++) v += P[k].run(s[i]) * (1.5 - k * 0.2) * (0.35 + 0.8 * w(i / sr + k * 9)); x[i] = v; }, 3072); const r = new Rng(199 + c); yield; for (let k = 0; k < 4; k++) chirp(x, sr, 0.3 + k * 0.75 + r.next() * 0.3, 4500, 900, 0.016, 0.03, 0.22); return x; });
R.l_rumble = loop(4.1, -20, function* (sr, n, c) { const x = brown(n, 203 + c), y = pink(n, 207 + c), h = new BQ(sr, 'hp', 58), l = new BQ(sr, 'lp', 210, 0.7), b = new BQ(sr, 'bp', 330, 0.6), w = wander(205 + c, 9), w2 = wander(209 + c, 13); yield* each(n, (i) => { x[i] = h.run(l.run(x[i])) * (0.5 + 0.8 * w(i / sr)) + b.run(y[i]) * 0.5 * (0.2 + 1.1 * w2(i / sr) ** 2); }); return sat(x, 2.4); }, true);
/** 冰裂的“啾”：高频先到、低频后到，音高往下掉 */
function chirp(x: F32, sr: number, at: number, f1: number, f0: number, fall: number, tau: number, g: number) { const n0 = Math.floor(at * sr), n = Math.min(x.length - n0, Math.ceil(tau * 7 * sr)); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += (f0 + (f1 - f0) * Math.exp(-t / fall)) / sr; x[n0 + i] += Math.sin(TAU * ph) * Math.exp(-t / tau) * g * Math.min(1, i / 30); } }
/* 大球版的表面：球一大，听见的不再是沙沙声，而是整片地面在响 */
// 大石板：一块接一块被压得“咔、咔嗒”，中间夹着碾碎的石渣
R.l_brick2 = loop(3.7, -20, function* (sr, n, c) { const x = pink(n, 440 + c), b = new BQ(sr, 'bp', 1500, 0.8), w = wander(441 + c, 13), r = new Rng(442), T = n / sr; yield* each(n, (i) => { x[i] = b.run(x[i]) * (0.06 + 0.4 * w(i / sr) ** 3); }); for (let t = 0.03; t < T - 0.1; t += 0.045 + 0.075 * r.next()) { const f = 980 * Math.pow(1.9, r.next()), g = 0.35 + 0.65 * r.next() ** 2, p = r.next(); modes(x, sr, t, f, [[1, 0.9, 0.034], [1.73, 0.6, 0.022], [2.61, 0.35, 0.014], [0.47, 0.3, 0.03]], g * (c ? p : 1 - p) * 1.5, 0.0005); puff(x, sr, t, { g: g * (c ? p : 1 - p) * 0.9, tau: 0.006, f: f * 1.8, q: 0.7, seed: 443 + Math.round(t * 500) }); } yield; yield* grains([x], sr, { rate: () => 90, f: [1200, 3800], len: [0.001, 0.004], g: 0.55, pow: 3, q: 2, seed: 446 + c }); return x; });
// 深雪：一脚一脚地踩实，“咕—吱、咕—吱”，300~900Hz，高频全被雪吃掉了
R.l_snow2 = loop(4.2, -20, function* (sr, n, c) { const T = n / sr, step = 0.42, env = (t: number) => { let e = 0; for (let k = 0; k < 2; k++) { const u = (t / step + 1 - k) % 1 + k; e += Math.min(1, u * 7) * Math.exp(-u * 2.6); } return e; }, x = pink(n, 450 + c), l = new BQ(sr, 'lp', 700, 0.8), l2 = new BQ(sr, 'lp', 900, 0.7), h = new BQ(sr, 'hp', 260, 0.7); yield* each(n, (i) => { x[i] = h.run(l2.run(l.run(x[i]))) * (0.08 + 0.55 * env(i / sr)); }); yield* grains([x], sr, { rate: (u) => 30 + 520 * env(u * T), f: [330, 980], len: [0.003, 0.009], g: 1.5, pow: 1.7, q: 3.2, amp: (u) => 0.25 + 0.75 * env(u * T), seed: 453 + c }); return filt(filt(x, sr, 'lp', 1250, 0.7), sr, 'lp', 1500, 0.7); }, true);
// 冰湖：整块冰在低低地唱（300~700Hz 几根共鸣），隔一会儿裂一道，“啾——”地传出去很远
R.l_ice2 = loop(5.6, -20, function* (sr, n, c) {
  const s = white(n, 460 + c), x = new Float32Array(n) as F32, P = [311, 415, 523, 698].map((f, i) => new BQ(sr, 'bp', f * (1 + c * 0.0035), 90 + i * 12)), h = new BQ(sr, 'bp', 6200, 0.8), w = wander(461, 1.9), w2 = wander(463 + c, 17); yield* each(n, (i) => { const t = i / sr; let v = h.run(s[i]) * 0.11 * (0.3 + 0.9 * w2(t)); for (let k = 0; k < 4; k++) v += P[k].run(s[i]) * 11 * [0.8, 1, 0.9, 0.7][k] * (0.14 + w(t + k * 17) ** 2); x[i] = v; }, 4096);
  const r = new Rng(465); for (const t of [0.35, 1.02, 1.85, 2.1, 3.0, 3.9, 4.55, 4.75]) { yield; const p = r.next(), g = (0.45 + 0.55 * r.next()) * (c ? p : 1 - p); puff(x, sr, t, { g: g * 1.6, tau: 0.0022, t: 'hp', f: 3200, seed: 466 + Math.round(t * 20) }); chirp(x, sr, t + 0.002, 7000 + 2500 * r.next(), 420 + 260 * r.next(), 0.02 + 0.022 * r.next(), 0.07 + 0.05 * r.next(), g * 0.95); } return x; });
// 引线：细密的嘶 + 炸开的火星
R.l_fuse = loop(2.9, -20, function* (sr, n, c) { const x = white(n, 207 + c), h = new BQ(sr, 'hp', 3200), p = new BQ(sr, 'pk', 6200, 0.8, 5), w = wander(208 + c, 45), w2 = wander(210 + c, 7); yield* each(n, (i) => { x[i] = p.run(h.run(x[i])) * 0.2 * (0.2 + w(i / sr)) * (0.5 + 0.8 * w2(i / sr)); }); yield* grains([x], sr, { rate: () => 190, f: [2400, 9500], len: [0.0004, 0.0022], g: 1, pow: 4.5, q: 0.9, seed: 212 + c }); return x; });

/* 界面：毛毡 */
const felt = (sr: number, f: number, g: number, sec = 0.16) => { const x = buf(sec, sr); run(gmodes(x, sr, 0.001, f, [[1, 1, 0.075, 0, 1], [2.1, 0.25, 0.04, 0, 1]], (t) => 1 + 0.7 * Math.exp(-t / 0.011), 0.6 * g)); puff(x, sr, 0, { g: 0.75 * g, atk: 0.0022, tau: 0.012, t: 'lp', f: 1250, hp: 120, seed: Math.round(f) }); return x; };
const swish = (sr: number, a: number, b: number, sec: number, seed: number) => { const o: F32[] = []; for (let c = 0; c < 2; c++) { const x = buf(sec, sr), n = x.length, r = new Rng(seed + c), q = new BQ(sr, 'bp', a, 0.8), w = wander(seed + 3 + c, 60); for (let i = 0; i < n; i++) { const u = i / n; if ((i & 31) === 0) q.set('bp', a * Math.pow(b / a, u), 0.8); x[i] = q.run(r.next() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.6)) ** 2 * (0.5 + 0.7 * w(i / sr)); } o.push(x); } return o; };
R.u_hover = short(-26, (sr) => { const x = buf(0.07, sr); puff(x, sr, 0, { g: 0.7, atk: 0.0025, tau: 0.007, t: 'lp', f: 1700, hp: 260, seed: 220 }); modes(x, sr, 0.001, 420, [[1, 0.25, 0.03]], 1, 0.002); return edges(x, sr); });
R.u_click = short(-20, (sr) => { const x = felt(sr, 172, 1); puff(x, sr, 0.012, { g: 0.16, tau: 0.002, f: 2400, q: 1, seed: 221 }); return edges(x, sr); });
R.u_type = short(-22, (sr) => { const x = buf(0.06, sr); modes(x, sr, 0, 1450, [[1, 0.5, 0.022], [1.62, 0.3, 0.014], [0.31, 0.5, 0.03]], 0.6, 0.0006); puff(x, sr, 0, { g: 0.35, tau: 0.003, t: 'lp', f: 2300, seed: 222 }); return edges(x, sr); });
R.u_open = short(-20, (sr) => { const x = swish(sr, 700, 3200, 0.2, 224), f = felt(sr, 190, 0.5); mix(x[0], f, 0, 1, sr); mix(x[1], f, 0, 1, sr); return x.map((c) => edges(c, sr)); });
R.u_close = short(-21, (sr) => { const x = swish(sr, 2600, 500, 0.18, 228), f = felt(sr, 140, 0.6); mix(x[0], f, 0.1, 1, sr); mix(x[1], f, 0.1, 1, sr); return x.map((c) => edges(c, sr)); });
// 卡片翻开：“唰”一声擦过去，再“嗒”地拍在毡布上
R.u_card = short(-19, (sr) => { const x = swish(sr, 1500, 6200, 0.13, 232).map((c) => mix(buf(0.3, sr), c, 0, 0.9, sr)), f = felt(sr, 230, 0.55); for (const c of x) { mix(c, f, 0.1, 1, sr); puff(c, sr, 0.1, { g: 0.5, tau: 0.004, f: 1900, q: 0.7, seed: 236 }); } return x.map((c) => edges(c, sr)); });
// 点不着：火石空打两下，冒一缕烟
R.fizz = short(-19, (sr) => { const x = buf(0.5, sr); for (const t of [0, 0.085]) { puff(x, sr, t, { g: 0.7, tau: 0.006, f: 3400, q: 0.8, seed: 240 + t * 100 }); modes(x, sr, t, 1900, [[1, 0.2, 0.02]], 1, 0.0004); } puff(x, sr, 0.12, { g: 0.32, atk: 0.03, tau: 0.075, f: 3600, f2: 700, q: 0.7, seed: 244 }); return edges(x, sr); });
// 上冲：气流 + 火药尾巴
R.whoosh = function* (sr) { const o: F32[] = []; for (let c = 0; c < 2; c++) { const x = buf(0.95, sr), n = x.length, r = new Rng(250 + c), q = new BQ(sr, 'bp', 300, 0.75), q2 = new BQ(sr, 'lp', 260), w = wander(252 + c, 26); yield* each(n, (i) => { const u = i / n, v = r.next() * 2 - 1; if ((i & 31) === 0) q.set('bp', 320 * Math.pow(9, Math.pow(u, 0.75)), 0.75); x[i] = (q.run(v) + q2.run(v) * 1.4 * (1 - u)) * Math.min(1, u / 0.07) * Math.pow(1 - u, 1.5) * (0.55 + 0.6 * w(i / sr)); }); o.push(x); } yield* grains(o, sr, { rate: (u) => 260 * (1 - u), f: [2200, 7500], len: [0.0005, 0.002], g: 0.55, pow: 3, amp: (u) => 1 - u, seed: 256 }); return yield* level(o.map((c) => edges(c, sr, 0.003, 0.1, 60)), sr, -15); };

/* 混响脉冲：多频段噪声衰减 + 几面墙的早期反射 */
function* ir(sr: number, sec: number, bands: readonly (readonly [number, number, number])[], early: readonly (readonly [number, number, number])[], pre: number, build: number, seed: number): Bake {
  const o: F32[] = []; for (let c = 0; c < 2; c++) {
    const n = Math.ceil(sec * sr), x = new Float32Array(n), w = white(n, seed + c), n0 = Math.floor(pre * sr); for (const [f, g, T] of bands) { const b = new BQ(sr, 'bp', f, 0.62), b2 = new BQ(sr, 'bp', f, 0.62), k = Math.exp(-6.9 / (T * sr)), kb = Math.exp(-1 / (build * sr)); let e = g, up = 1; yield* each(Math.min(n - n0, Math.ceil(T * 1.6 * sr)), (i) => { x[n0 + i] += b2.run(b.run(w[i])) * e * (1 - up); e *= k; up *= kb; }, 16384); }
    for (const [t, g, lp] of early) { const l = new BQ(sr, 'lp', lp), l2 = new BQ(sr, 'lp', lp), m0 = Math.floor(t * (1 + (c ? 0.031 : -0.022) * (t * 10 % 1 > 0.5 ? 1 : -1)) * sr); for (let i = 0; i < 900 && m0 + i < n; i++) x[m0 + i] += l2.run(l.run(i === 0 ? 1 : 0)) * g * 7; } o.push(edges(x, sr, 0.0005, sec * 0.2, 60)); yield;
  }
  let e = 0; for (const x of o) for (let i = 0; i < x.length; i++) e += x[i] * x[i]; const k = Math.sqrt(48000 / sr / (e / 2)); // 换了采样率，混响的响度不变
  for (const x of o) for (let i = 0; i < x.length; i++) x[i] *= k; return o;
}
R.ir_room = (sr) => ir(sr, 0.75, [[260, 0.7, 0.5], [900, 0.8, 0.55], [2800, 0.7, 0.42], [7000, 0.45, 0.24]], [[0.007, 0.5, 6000], [0.013, 0.4, 5000], [0.021, 0.34, 4500], [0.034, 0.25, 3800]], 0.004, 0.006, 260);
R.ir_city = (sr) => ir(sr, 2.9, [[110, 0.8, 2.9], [320, 0.9, 2.5], [900, 0.75, 1.9], [2400, 0.5, 1.15], [6000, 0.26, 0.55]], [[0.071, 0.5, 2600], [0.128, 0.42, 2100], [0.193, 0.4, 1800], [0.287, 0.33, 1400], [0.405, 0.3, 1100], [0.56, 0.2, 900]], 0.03, 0.09, 270);

/* ═════════ 出口 ═════════ */
/** 烘好的一件：ch 可以直接移交给主线程；env = 每 1/20 秒的相对响度（发声满员时挑最轻的让位） */
export interface Baked { n: string; sr: number; ch: F32[]; env: F32; ms: number }
const HALF = /^(chau|zhong|boomL_|boomT_|l_rumble|l_snow2)/;
export const names = Object.keys(R);
export function* bakeJob(n: string, sr: number): Job<Omit<Baked, 'ms'>> {
  let ch = yield* R[n](sr); const s = HALF.test(n) ? sr / 2 : sr; yield;
  // 裁掉低于峰值 72dB 的尾巴（循环纹理和混响脉冲除外），省内存
  if (!/^(l_|ir_)/.test(n)) { let pk = 0, end = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > pk) pk = a; } for (const c of ch) for (let i = c.length - 1; i > end; i--) if (Math.abs(c[i]) > pk * 0.00025) { end = i; break; } end = Math.min(ch[0].length, end + 64); if (end < ch[0].length * 0.97) ch = ch.map((c) => { const x = c.slice(0, end); for (let i = 0; i < 64 && i < end; i++) x[end - 1 - i] *= i / 64; return x; }); }
  const w = Math.round(s / 20), m = Math.ceil(ch[0].length / w), env = new Float32Array(m) as F32; for (let k = 0; k < m; k++) { let e = 0; const a = k * w, b = Math.min(ch[0].length, a + w); for (const c of ch) for (let i = a; i < b; i += 4) e += c[i] * c[i]; env[k] = Math.sqrt((e * 4) / (b - a) / ch.length); }
  return { n, sr: s, ch, env };
}
/** 烘焙顺序：先是进门就会用到的，再按一局里出场的先后。lite = 手机精简，不用夜空那条混响 */
export function order(lite = false): string[] {
  const pri = [/^u_/, /^ir_/, /^baa_(happy|small)/, /^l_(cloth|rumble|brick)$/, /^(tick|soft|clay|wood)_(5|6|7)/, /^(wool|thump|rustle|tap)_/, /^bell_/, /^(tick|soft|clay|wood|metal|paper|glass)_/, /^(whoosh|bang|fizz|l_fuse)/, /^(tanggu|xiaoluo|boc|dagu)/, /^zheng/, /^baa_/, /^(bo|daluo)$/, /^(chau|l_pink|l_noise|l_snow)$/, /^boom[LRSD]/, /^(crkl|willow|strobe)/, /^l_/, /^hum|^critter/, /^roar/, /^boom/];
  const rank = (n: string) => { const i = pri.findIndex((p) => p.test(n)); return i < 0 ? 99 : i; }; return names.filter((n) => !(lite && n === 'ir_city')).map((n, i) => [rank(n), i, n] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
