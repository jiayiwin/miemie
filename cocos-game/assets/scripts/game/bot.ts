/** 机器人玩家：调平衡、压测、录演示都用它。skill 0~1。 */
import { Sim, TUNE, vmax } from './sim';
import { FL_FIXED } from '../level/world';
import { Rng } from '../core/math';
export class Bot {
  t = 0; target = -1; hold = 0; px = 0; pz = 0; stuck = 0; wx = 0; wz = 0; g: Rng; bad = new Map<number, number>();
  constructor(public skill = 0.7, seed = 1) { this.g = new Rng(seed); }
  drive(s: Sim, dt: number) {
    const w = s.w, R = s.R; this.t -= dt; this.hold -= dt;
    if (this.t <= 0 || this.target < 0 || !w.ST[this.target]) {
      const prev = this.target; this.t = 1.2 - this.skill * 0.7; let best = -1, bs = 0; const sees = 24 + this.skill * 40;
      for (let i = 0; i < w.n; i++) {
        if (!w.ST[i] || w.S[i] > R * TUNE.pick * 0.985 || w.S[i] < R * 0.09 || (w.FL[i] & FL_FIXED)) continue; if ((this.bad.get(i) ?? -1) > s.time) continue;
        const dx = w.X[i] - s.x, dz = w.Z[i] - s.z, dy = w.Y[i] - (s.y - R); if (dy > R * 1.7) continue; const d = Math.hypot(dx, dz);
        const v = Math.hypot(s.vx, s.vz) || 1e-6, dot = (dx * s.vx + dz * s.vz) / (d * v + 1e-6);
        const sc = (Math.pow(w.S[i] / R, 1.7) * (i === prev ? 1.25 : 1) * (1.15 + dot * 0.35)) / (d / R + 1.6) * (d > R * sees ? 0.35 : 1) * (dy < -R * 2 ? 0.15 : 1); if (sc > bs) { bs = sc; best = i; }
      }
      // 路上有滚不动的大家伙挡着就先换一个，像真人一样绕开
      if (best >= 0) { const tx = w.X[best] - s.x, tz = w.Z[best] - s.z, L = Math.hypot(tx, tz) || 1; for (let i = 0; i < w.n; i++) { if (!w.ST[i] || i === best || w.S[i] <= R * TUNE.pick || w.Y[i] > s.y + R || w.H[i] < R * 0.3) continue; const ox = w.X[i] - s.x, oz = w.Z[i] - s.z, t = (ox * tx + oz * tz) / L; if (t < 0 || t > L) continue; const o = Math.abs(ox * tz - oz * tx) / L; if (o < w.BR[i] * 0.75 + R * 0.7) { this.bad.set(best, s.time + 1.5 + this.g.next()); this.t = 0.05; break; } } }
      if (best !== prev) this.stuck = 0; this.target = best;
    }
    let ix = 0, iz = 0;
    if (this.target >= 0) { const dx = w.X[this.target] - s.x, dz = w.Z[this.target] - s.z, d = Math.hypot(dx, dz) || 1; ix = dx / d; iz = dz / d; if (d > R * 16 && s.charges >= 1 && s.dashT <= 0 && this.g.next() < dt * (0.25 + this.skill)) s.wantDash = true; }
    else { ix = Math.sin(s.time * 0.1); iz = Math.cos(s.time * 0.1); }
    if (Math.hypot(s.vx, s.vz) < vmax(R) * 0.22) { this.stuck += dt; if (this.stuck > 0.8) { this.stuck = 0; this.hold = 0.8; const a = Math.atan2(iz, ix) + this.g.sign() * this.g.range(1.2, 2.6); this.wx = Math.cos(a); this.wz = Math.sin(a); if (this.target >= 0) this.bad.set(this.target, s.time + 6); this.target = -1; } } else this.stuck = Math.max(0, this.stuck - dt);
    if (this.hold > 0) { ix = this.wx; iz = this.wz; }
    const wob = (1 - this.skill) * 0.5; const c = Math.cos(Math.sin(s.time * 2.3) * wob), q = Math.sin(Math.sin(s.time * 2.3) * wob);
    s.inX = ix * c - iz * q; s.inZ = ix * q + iz * c;
  }
}
