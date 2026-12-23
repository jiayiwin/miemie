/** 镜头：跟球、开场绕行、演出时交给导演 */
import * as THREE from 'three';
import { TAU, angDiff, clamp, damp, lerp, smooth } from '../core/math';
export class Rig {
  cam = new THREE.PerspectiveCamera(48, 1, 0.003, 70); yaw = Math.PI; R = 0.028; x = 0; y = 0; z = 0; shake = 0; shakeOn = 1; fov = 48; push = 0; t = 0; man = 0; pitchAdd = 0; aspect = 1; look = new THREE.Vector3(); private s = new THREE.Vector3();
  snap(x: number, y: number, z: number, R: number, yaw: number) { this.x = x; this.y = y; this.z = z; this.R = R; this.yaw = yaw; this.shake = 0; this.push = 0; }
  kick(a: number) { this.shake = Math.min(1.4, this.shake + a); }
  dir(ix: number, iy: number): [number, number] { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [s * iy - c * ix, c * iy + s * ix]; }
  /** 跟随：位置由球决定，朝向由左右输入慢慢带过去 */
  follow(dt: number, b: { x: number; y: number; z: number; R: number; vx: number; vz: number }, ix: number, dash: number, vm: number) {
    this.t += dt; const sp = Math.hypot(b.vx, b.vz) / vm; this.yaw = (this.yaw - (ix * 1.55 * clamp(0.35 + sp, 0, 1) + this.man * 2.2) * dt) % TAU;
    this.R = damp(this.R, b.R, b.R > this.R ? 2.2 : 3.5, dt); this.x = damp(this.x, b.x, 22, dt); this.z = damp(this.z, b.z, 22, dt); this.y = damp(this.y, b.y, 9, dt); this.push = damp(this.push, dash, dash > this.push ? 9 : 3, dt);
    const P = this.pose(); this.cam.position.copy(P.p); this.look.copy(P.l); this.fov = damp(this.fov, P.fov, 8, dt); this.finish(dt);
  }
  /** 跟随机位（不带抖动），开场动画最后要落到这里 */
  pose() {
    const R = this.R, port = clamp(1.25 / Math.max(0.4, this.aspect), 1, 1.75), d = (R * 7.1 + 0.022) * lerp(1, 1.13, this.push) * (0.72 + 0.28 * port), s = Math.sin(this.yaw), c = Math.cos(this.yaw), big = smooth(2, 30, R), pi = (lerp(23, 17.5, big) + this.pitchAdd) * (Math.PI / 180);
    const p = new THREE.Vector3(this.x - s * Math.cos(pi) * d, this.y + Math.sin(pi) * d + R * 0.35, this.z - c * Math.cos(pi) * d); p.y = Math.max(p.y, R * 0.6 + 0.004); const l = new THREE.Vector3(this.x + s * R * 1.1, this.y + R * lerp(1.2, 1.5, big), this.z + c * R * 1.1); return { p, l, fov: 47 + this.push * 13 };
  }
  /** 竖屏把视角放宽一些；要按画面位置摆东西时也得用这个数 */
  lens(f: number) { return this.aspect < 0.9 ? f * lerp(1.28, 1, clamp((this.aspect - 0.45) / 0.45, 0, 1)) : f; }
  finish(dt: number, near?: number, far?: number) {
    this.shake = damp(this.shake, 0, 4.2, dt); const k = this.shake * this.shake * this.shakeOn * this.R * 0.16, t = this.t; this.s.set(Math.sin(t * 43) + Math.sin(t * 71.3), Math.sin(t * 51.7) + Math.sin(t * 83.1), Math.sin(t * 47.9) + Math.sin(t * 77.7)).multiplyScalar(k * 0.5); const C = this.cam; C.position.add(this.s); C.up.set(0, 1, 0); C.lookAt(this.look); C.rotateZ(this.shake * this.shake * this.shakeOn * Math.sin(t * 39) * 0.012); C.fov = this.lens(this.fov); C.aspect = this.aspect; C.near = near ?? Math.max(0.0022, this.R * 0.13); C.far = far ?? clamp(this.R * 2500, 70, 3000); C.updateProjectionMatrix(); C.updateMatrixWorld();
  }
  /** 屏幕方向角：0 = 正上（前方），顺时针 */
  bearing(dx: number, dz: number) { return -angDiff(this.yaw, Math.atan2(dx, dz)); }
}
