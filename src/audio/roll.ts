/** 滚动声。球小的时候听见的是表面：绒布、砂石、踩雪、滑冰；过了一两米，听见的是整片地面在响，换成大纹理：石板咔嗒、深雪咕吱、冰湖长鸣。底下始终垫一条隆隆声。
 *  哪条纹理用得上才接哪条，还没做好的先空着，好了自动补上；停下一秒多就拆掉，不白占名额。 */
import { clamp, sat, smooth } from '../core/math';
import type { Bank } from './bank';

/** 小纹理、大纹理、两者音量，起伏的快慢（1 = 一圈鼓两下）和深浅 */
const SURF: { a: string; b: string; ga: number; gb: number; lfo: number; dep: number; rum: number }[] = [
  { a: 'l_cloth', b: '', ga: 0.62, gb: 0, lfo: 1, dep: 0.42, rum: 1.05 },
  { a: 'l_brick', b: 'l_brick2', ga: 0.55, gb: 0.8, lfo: 2.3, dep: 0.34, rum: 0.92 },
  { a: 'l_snow', b: 'l_snow2', ga: 0.62, gb: 0.86, lfo: 0.8, dep: 0.5, rum: 0.8 },
  { a: 'l_ice', b: 'l_ice2', ga: 0.42, gb: 1.15, lfo: 0.3, dep: 0.3, rum: 0.85 },
];
interface Loop { s: AudioBufferSourceNode; g: GainNode; seen: number }
export class Roll {
  private loops = new Map<string, Loop>(); private lp: BiquadFilterNode; private am: GainNode; private bam: GainNode; private ram: GainNode; private lfo: OscillatorNode; private dep: GainNode; private bdep: GainNode; private rdep: GainNode; private at = -9; private on = false;
  constructor(private c: BaseAudioContext, private bank: Bank, out: AudioNode, private rnd: (a: number, b: number) => number) {
    const G = (v: number, to?: AudioNode | AudioParam) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to as AudioNode); return n; };
    this.am = G(1, out); this.bam = G(1, out); this.ram = G(1, out); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 4000; this.lp.Q.value = 0.4; this.lp.connect(this.am);
    this.dep = G(0, this.am.gain); this.bdep = G(0, this.bam.gain); this.rdep = G(0, this.ram.gain); this.lfo = c.createOscillator(); this.lfo.frequency.value = 2; this.lfo.start(); for (const d of [this.dep, this.bdep, this.rdep]) this.lfo.connect(d);
  }
  /** 正占着几路 */
  get n() { return this.loops.size + 1; }
  private lay(name: string, to: AudioNode, v: number, rate: number, t: number, tc: number) {
    let l = this.loops.get(name); if (!l) { if (v < 0.002) return; const x = this.bank.get(name); if (!x) return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = x.b; s.loop = true; s.playbackRate.value = rate; g.gain.value = 0; s.connect(g); g.connect(to); s.start(t, this.rnd(0, x.b.duration)); l = { s, g, seen: t }; this.loops.set(name, l); }
    // 三分之一秒没人续就自己停，不会留下一段拖不掉的隆隆声
    const p = l.g.gain; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); if (v) { p.setTargetAtTime(0, t + 0.34, 0.07); l.seen = t; } l.s.playbackRate.setTargetAtTime(rate, t, 0.08);
  }
  /** 每帧都可以调，内部每 45ms 才真正下发一次；停和起立刻生效 */
  set(speed: number, R: number, grounded: boolean, surf: number, t: number) {
    const live = grounded && speed >= 0.03; if (live === this.on && t - this.at < 0.045 && t >= this.at) return; if (!live && !this.on && !this.loops.size) return; this.at = t; this.on = live;
    const S = SURF[clamp(Math.round(surf), 0, 3)], sp = clamp(speed, 0, 1.5), k = clamp(Math.log10(R / 0.028), 0, 3.4), on = grounded ? 1 : 0, tc = grounded ? 0.05 : 0.035, w = S.b ? smooth(1.35, 2.3, k) : 0, set = (p: AudioParam, v: number, c = tc) => p.setTargetAtTime(v, t, c);
    const ra = clamp((0.72 + 0.42 * sp) * Math.pow(2, -0.4 * k), 0.3, 1.5), va = on * Math.pow(sp, 1.15) * 0.56 * Math.pow(10, -0.16 * k) * S.ga * (1 - w), rb = clamp((0.8 + 0.3 * sp) * Math.pow(2, -0.16 * (k - 2.7)), 0.6, 1.4), vb = on * Math.pow(sp, 0.95) * 0.5 * S.gb * w;
    for (const x of SURF) { this.lay(x.a, this.lp, x === S ? va : 0, ra, t, x === S ? tc : 0.09); if (x.b) this.lay(x.b, this.bam, x === S ? vb : 0, rb, t, x === S ? tc : 0.12); }
    set(this.lp.frequency, clamp(6200 * Math.pow(2, -0.95 * k) * (0.45 + 0.65 * sp) * (S.b ? 1 : 1 - 0.6 * smooth(1.35, 2.3, k)), 260, 9000), 0.07);
    // 毛线球不圆：每转一圈鼓两下；球越大转得越慢，起伏越明显。砖上抖得快，冰上几乎是一口长气
    const big = smooth(0.25, 2.4, k), rev = 1.15 * Math.pow(R / 0.025, -0.15) * sp, u = big; set(this.lfo.frequency, clamp(rev * 2 * (1 + (S.lfo - 1) * u), 0.12, 7), 0.1); set(this.dep.gain, 0.28 * sat(sp * 2), 0.1); set(this.bdep.gain, 0.3 * w * sat(sp * 2) * S.dep * 2, 0.1);
    this.lay('l_rumble', this.ram, on * big * Math.pow(sp, 0.9) * 0.43 * S.rum, clamp((0.8 + 0.35 * sp) * Math.pow(2, -0.22 * Math.max(0, k - 1)), 0.45, 1.3), t, 0.07); set(this.rdep.gain, S.dep * big, 0.1);
  }
  stop(t: number) { for (const l of this.loops.values()) { l.g.gain.cancelScheduledValues(t); l.g.gain.setTargetAtTime(0, t, 0.05); } this.at = -9; this.on = false; }
  /** 拆掉安静了一秒多的 */
  tidy(now: number) { for (const [n, l] of this.loops) if (now - l.seen > 1.5) { try { l.s.stop(); l.g.disconnect(); } catch { /* 已停 */ } this.loops.delete(n); } }
}
