/** 鼓点：粘上大件，球就不圆了。那一面每转到底下，把球顶起来再落下，咚；一件敲四下，一下比一下矮，敲完压进线里。
 *  只动画面和声音，规则不看它。几面、多高、隔多久写在 game/knock.ts 的 BEAT 里 */
import { smooth } from '../core/math';
import { BEAT } from '../game/knock';
import type { Jelly } from './jelly';
/** 粘着的一件：朝哪边（球自己的坐标）、是什么、外头还露多少 */ export interface Lump { lp: { x: number; y: number; z: number }; t: number; age: number }
interface Drum<T> { a: T; /** 多大（按球半径） */ s: number; /** 还要敲几下 */ left: number; /** 还等它几秒 */ wait: number; /** 上一帧朝下几成 */ c0: number }

export class Beats<T extends Lump> {
  private L: Drum<T>[] = []; private up: Drum<T> | null = null; /** 刚落地的那一声：什么东西、第几下（1 起）、是不是最后一下 */ t = 0; n = 0; end = false; /** 敲过几下（统计用） */ count = 0;
  reset() { this.L.length = 0; this.up = null; }
  /** 刚粘上一件，个头是球的 s 倍。记满了，最小、敲得最久的那面让位；一把收来几十件的时候，留下的就是最大的两件 */
  add(a: T, s: number) { if (!BEAT.on || s < BEAT.min) return; const L = this.L, N = BEAT.h.length, v = (d: Drum<T>) => d.s * (0.4 + (0.6 * d.left) / N); if (L.length >= BEAT.most) { let q = -1; for (let k = 0; k < L.length; k++) if (L[k] !== this.up && (q < 0 || v(L[k]) < v(L[q]))) q = k; if (q < 0 || v(L[q]) >= s) return; L.splice(q, 1); } L.push({ a, s, left: N, wait: BEAT.life, c0: 1 }); }
  /** q：球的姿态；(ux,uz)：往哪边滚；roll：贴着地好好滚着。返回刚敲完最后一下、该压进去的那件 */
  update(dt: number, q: ArrayLike<number>, ux: number, uz: number, roll: boolean, J: Jelly): T | null {
    const L = this.L; if (!L.length) return null; const [x, y, z, w] = [q[0], q[1], q[2], q[3]]; let done: T | null = null;
    for (let k = L.length - 1; k >= 0; k--) {
      const e = L[k], p = e.a.lp, /* 转到世界里的朝向，只要朝下几成和往旁边偏几成 */ dx = (1 - 2 * (y * y + z * z)) * p.x + 2 * (x * y - w * z) * p.y + 2 * (x * z + w * y) * p.z, c = -(2 * (x * y + w * z) * p.x + (1 - 2 * (x * x + z * z)) * p.y + 2 * (y * z - w * x) * p.z), dz = 2 * (x * z - w * y) * p.x + 2 * (y * z + w * x) * p.y + (1 - 2 * (x * x + y * y)) * p.z, sink = c > e.c0, n = BEAT.h.length - e.left;
      e.c0 = c; e.wait -= dt;
      if (this.up === e) {
        if (roll && sink) { J.raise(BEAT.h[n] * smooth(0.62, 0.97, c)); continue; }
        this.up = null; J.drop(roll && c > 0.8); if (!roll || c <= 0.8) continue; this.t = e.a.t; this.n = n + 1; this.end = !--e.left; this.count++; e.wait = BEAT.life; if (this.end) { done = e.a; L.splice(k, 1); }
      } else if (e.wait <= 0) L.splice(k, 1);
      else if (roll && sink && !this.up && J.idle && J.rest > BEAT.gap && c > 0.62 && c < 0.9 && Math.abs(dx * uz - dz * ux) < 0.6) this.up = e;
    }
    return done;
  }
}
