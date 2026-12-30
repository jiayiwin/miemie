/** 球的弹性，只动画面不动规则：撞一下、落一下压扁再弹回来；飞在半空拉长一点；新粘上的大件转到底下，把球顶起来再落下，咚 */
import { clamp, damp, lerp } from '../core/math';
export const JELLY = { on: 1, air: 0.07 };
export class Jelly {
  /** 沿哪个方向压（世界方向，朝着撞上的那一面） */ x = 0; y = -1; z = 0; /** 压了几成：正的扁，负的长 */ k = 0; private v = 0; private imp = 0; /** 被底下那面顶起多高（按球半径） */ lift = 0; private lv = 0; private peak = 0; /** 眼下正顶着没有、该顶多高 */ private held = false; private want = 0; /** 离上回落地几秒 */ rest = 9; /** 刚落了地：多重 0~1，取走清零 */ tick = 0;
  reset() { this.k = this.v = this.lift = this.lv = this.imp = this.tick = this.peak = this.want = 0; this.held = false; this.rest = 9; }
  /** 正转到底下：顶到这么高。松手（drop）以后自己落 */ raise(h: number) { this.held = true; this.want = h; } /** sound：落地要不要响 */ drop(sound = true) { this.held = false; if (!sound) this.peak = 0; } get idle() { return !this.held && this.lift <= 0; }
  /** 朝 (x,y,z) 那一面压过去，a 是压几成 */
  hit(x: number, y: number, z: number, a: number) { a *= JELLY.on; const l = Math.hypot(x, y, z); if (l < 1e-9 || a < Math.max(this.imp, Math.abs(this.k) * 0.8)) return; x /= l; y /= l; z /= l; if (x * this.x + y * this.y + z * this.z < 0.7) { this.k *= 0.3; this.v *= 0.3; } this.x = x; this.y = y; this.z = z; this.imp = a; }
  /** vy：往上（下）飞得多快，按“蹦三个半径高”的起跳速度算；R：球多大，越大晃得越慢；g：落得多快（一秒加几个半径每秒） */
  update(dt: number, ground: boolean, vy: number, R: number, g: number) {
    const w = lerp(27, 14, clamp(Math.log10(R / 0.028) / 3, 0, 1)); if (this.imp) { this.v = Math.max(this.v, this.imp * w * 1.45); this.imp = 0; } let to = 0; if (!ground && Math.abs(vy) > 0.25) { if (Math.abs(this.y) < 0.9 && Math.abs(this.k) < 0.05) { this.x = this.z = 0; this.y = -1; } if (Math.abs(this.y) > 0.9) to = -JELLY.air * Math.min(1.3, Math.abs(vy)) * JELLY.on; }
    for (let t = Math.min(dt, 0.05); t > 0; t -= 0.004) { const h = Math.min(t, 0.004); this.v += (-w * w * (this.k - to) - 0.5 * w * this.v) * h; this.k = clamp(this.k + this.v * h, -0.2, 0.32); }
    this.rest += dt; if (this.held && ground) { this.lift = damp(this.lift, this.want * JELLY.on, 38, dt); this.lv = 0; this.peak = Math.max(this.peak, this.lift); } else if (this.lift > 0) { this.lv += g * dt; this.lift -= this.lv * dt; if (this.lift <= 0) { this.lift = this.lv = 0; if (ground && this.peak > 0.035) { this.tick = clamp(this.peak * 4.2, 0, 1); this.rest = 0; this.hit(0, -1, 0, 0.04 + this.peak * 0.5); } this.peak = 0; } }
  }
  /** 往上的那个方向，现在是原来的几成高 */ get up() { const b = 1 + this.k * 0.45; return b + (1 - this.k - b) * this.y * this.y; }
}
