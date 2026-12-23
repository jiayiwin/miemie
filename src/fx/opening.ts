/** 标题机位和开场四个镜头 */
import * as THREE from 'three';
import type { App } from '../app';
import { clamp, easeInOut, lerp, smooth } from '../core/math';
import { TABLE } from '../level/world';
type V = readonly [number, number, number];
interface Key { p: V; l: V; fov: number }
interface Cut { d: number; cap: string; a: Key; b: Key; ap: number; f: V | null }
const mix = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const CUTS: Cut[] = [
  { d: 3.5, cap: '除夕夜。全城的人都在守岁，', a: { p: [-1.75, 1.75, -2.05], l: [0.1, 0.95, 0.5], fov: 40 }, b: { p: [-1.1, 1.52, -1.75], l: [0.15, 0.98, 0.7], fov: 38 }, ap: 0.35, f: [0.4, 1, 1.2] },
  { d: 3.0, cap: '数着羊，就睡着了。', a: { p: [0.18, 1.12, 0.62], l: [0.95, 0.99, 1.72], fov: 34 }, b: { p: [0.28, 1.06, 0.8], l: [0.92, 0.97, 1.72], fov: 32 }, ap: 0.7, f: [0.92, 0.95, 1.65] },
  { d: 3.3, cap: '没人放烟花，年就过不来。', a: { p: [-0.6, 1.3, 2.4], l: [0.2, 3.1, 9], fov: 50 }, b: { p: [-0.5, 1.75, 2.9], l: [0.3, 9.5, 11], fov: 54 }, ap: 0.1, f: null },
];
export const INTRO_CAP = '滚吧，小未。把年味滚成一个球，零点前，点着它。';
const WAKE = 1.9, SWING = 2.5;
export class Opening {
  t = 0; cut = -1; quick = false; done = false; tt = 0;
  constructor(private a: App) {}
  private set(k: Key, dt: number, near: number) { const r = this.a.st.rig; r.cam.position.set(k.p[0], k.p[1], k.p[2]); r.look.set(k.l[0], k.l[1], k.l[2]); r.fov = k.fov; r.finish(dt, near, 900); }
  /** 标题：绕着打瞌睡的小羊慢慢晃 */
  private front(t: number): Key {
    const s = this.a.sim, R = s.R, asp = this.a.st.rig.aspect, port = smooth(1.15, 0.55, asp), h = R * 1.5, a = Math.sin(t * 0.16) * 0.2 - 0.16 + Math.sin(t * 0.05) * 0.1, d = lerp(0.262, 0.292, port), y = s.y + h * lerp(0.98, 0.86, port);
    return { p: [s.x + Math.sin(a) * d, s.y + R * (1.15 + Math.sin(t * 0.21) * 0.14), s.z - Math.cos(a) * d], l: [s.x + 0.002, y + lerp(0.012, 0.03, port), s.z], fov: lerp(37, 44, port) };
  }
  title(dt: number) { this.tt += dt; const k = this.front(this.tt); this.set(k, dt, 0.01); this.focus(0.5, null); }
  private focus(ap: number, f: V | null) { const L = this.a.st.post.look, c = this.a.st.rig.cam.position, s = this.a.sim; L.aperture = ap; L.focus = f ? Math.hypot(c.x - f[0], c.y - f[1], c.z - f[2]) : Math.hypot(c.x - s.x, c.y - s.y - s.R, c.z - s.z); }
  start(quick: boolean) { this.t = 0; this.cut = -1; this.quick = quick; this.done = false; this.k0 = this.front(this.tt); this.a.setMood('sleep', 99); if (!quick) this.a.st.post.look.fade = 0; }
  private k0!: Key;
  /** 刚开始（双击的第二下）和已经绕到背后时都不认，不然镜头会跳 */
  skip() { if (!this.quick && this.t > 0.6 && this.t < WAKE + CUTS.reduce((n, c) => n + c.d, 0)) { this.quick = true; this.t = WAKE * 0.55; this.cut = 99; this.a.ui.caption(null); this.a.setMood('happy', 1.4); } }
  update(dt: number) {
    this.t += dt; const A = this.a, L = A.st.post.look; let t = this.t; L.bars = clamp(L.bars + dt * 2, 0, 1);
    if (!this.quick) {
      for (let i = 0; i < CUTS.length; i++) {
        const c = CUTS[i]; if (t < c.d) { if (this.cut !== i) { this.cut = i; A.ui.caption(c.cap, c.d - 0.3); } const u = t / c.d, e = u * u * (3 - 2 * u) * 0.6 + u * 0.4; const pk = Math.max(0, 1 - A.st.rig.aspect) * 0.35; const a = mix(c.a.p, c.b.p, e), l = mix(c.a.l, c.b.l, e); const q = mix(a, l, -pk); /* 仰拍的镜头后退时别往下沉 */ this.set({ p: [q[0], Math.max(a[1], q[1]), q[2]], l, fov: lerp(c.a.fov, c.b.fov, e) }, dt, 0.02); this.focus(c.ap, c.f); L.fade = Math.max(0, i === 0 ? 1 - t * 1.6 : 0) + (i === CUTS.length - 1 ? smooth(c.d - 0.25, c.d, t) * 0.0 : 0); return; }
        t -= c.d;
      }
      if (this.cut < CUTS.length) { this.cut = CUTS.length; A.ui.caption(INTRO_CAP, WAKE + SWING - 0.2); }
    } else if (this.cut < 0) { this.cut = 99; A.setMood('sleep', 0.4); }
    // 醒来 → 从正面绕到背后，落进跟随机位
    L.fade = 0; if (t > 0.55 && t - dt <= 0.55) { A.setMood('happy', WAKE + 0.5); A.au.baa('happy'); A.hop(1); }
    const s = A.sim, R = s.R, rig = A.st.rig; rig.x = s.x; rig.y = s.y; rig.z = s.z; rig.R = R; const P = rig.pose(), f = this.quick ? this.k0 : this.front(this.tt), e = easeInOut(clamp((t - WAKE * (this.quick ? 0.5 : 1)) / SWING, 0, 1));
    const c0 = [f.p[0] - s.x, f.p[2] - s.z], c1 = [P.p.x - s.x, P.p.z - s.z], a0 = Math.atan2(c0[0], c0[1]), a1 = Math.atan2(c1[0], c1[1]); let da = a1 - a0; while (da > 0) da -= Math.PI * 2; while (da < -Math.PI * 2) da += Math.PI * 2;
    const an = a0 + da * e, r0 = Math.hypot(c0[0], c0[1]) * (1 - 0.18 * smooth(0, WAKE, t)), r = lerp(r0, Math.hypot(c1[0], c1[1]), e) + Math.sin(e * Math.PI) * 0.03; const y = lerp(f.p[1], P.p.y, e) + Math.sin(e * Math.PI) * 0.025;
    this.set({ p: [s.x + Math.sin(an) * r, Math.max(TABLE.y + 0.012, y), s.z + Math.cos(an) * r], l: mix(f.l, [P.l.x, P.l.y, P.l.z], e), fov: lerp(f.fov, P.fov, e) }, dt, lerp(0.01, Math.max(0.0022, R * 0.13), e)); this.focus(lerp(0.5, 0.62, e), null); L.bars = 1 - smooth(0.6, 1, e);
    if (e >= 1) { this.done = true; L.bars = 0; }
  }
}
void THREE;
