/** 红毛线球：几十圈毛线真绕出来的 */
import * as THREE from 'three';
import { Rng } from '../core/math';
import { felt, feltDepth } from './felt';
import type { Jelly } from './jelly';

/** 一圈毛线：在半径 r0 的球面上绕一个随机轴的大圆（带一点起伏），管子半径 a */
function loops(n: number, r0: number, a: number, seg: number, sides: number, seed: number, spread: number, bundle = 1) {
  const g = new Rng(seed), P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = []; let base = 0;
  let ax = new THREE.Vector3(0, 1, 0), o0 = 0, lay = 0, w1 = 0, f1 = 2, p1 = 0;
  for (let k = 0; k < n; k++) {
    // 每 bundle 圈一束：同一个轴、挨着排，像真的绕线
    const j = k % bundle; if (j === 0) { ax = new THREE.Vector3(g.gauss(), g.gauss(), g.gauss()).normalize(); o0 = g.range(-spread, spread); lay = (k / n) * 0.05 - 0.02; w1 = g.range(0.01, 0.035); f1 = 2 + g.int(2); p1 = g.range(0, 6.28); }
    const u = new THREE.Vector3(ax.y, ax.z, -ax.x).cross(ax).normalize(), v = new THREE.Vector3().crossVectors(ax, u);
    const off = o0 + (j - (bundle - 1) / 2) * a * 1.86 * (1 + g.range(-0.06, 0.06)), rr = r0 * (1 + lay + g.range(-0.006, 0.01)), c = Math.sqrt(Math.max(0.05, 1 - off * off));
    const at = (t: number, o: THREE.Vector3) => { const wob = off + Math.sin(t * f1 + p1) * w1; return o.copy(u).multiplyScalar(Math.cos(t) * c).addScaledVector(v, Math.sin(t) * c).addScaledVector(ax, wob).normalize().multiplyScalar(rr * (1 + 0.012 * Math.sin(t * 5 + p1))); };
    const p = new THREE.Vector3(), q = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), R = new THREE.Vector3(), nn = new THREE.Vector3(); const len = (Math.PI * 2 * rr) / a;
    for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2; at(t, p); at(t + 0.01, q); T.subVectors(q, p).normalize(); R.copy(p).normalize(); B.crossVectors(T, R).normalize(); for (let s = 0; s <= sides; s++) { const h = (s / sides) * Math.PI * 2; nn.copy(R).multiplyScalar(Math.cos(h)).addScaledVector(B, Math.sin(h)); P.push(p.x + nn.x * a, p.y + nn.y * a, p.z + nn.z * a); const ao = 0.28 + 0.72 * Math.max(0, Math.cos(h) * 0.5 + 0.5); N.push(nn.x, nn.y, nn.z, ao); U.push((i / seg) * len + k * 13, s / sides); } }
    for (let i = 0; i < seg; i++) for (let s = 0; s < sides; s++) { const x = base + i * (sides + 1) + s, y = x + sides + 1; I.push(x, x + 1, y, x + 1, y + 1, y); } base += (seg + 1) * (sides + 1);
  }
  return { P, N, U, I };
}
export class YarnBall {
  group = new THREE.Group(); shadow = new THREE.Group(); core: THREE.Mesh; wrap: THREE.Mesh; mat: THREE.RawShaderMaterial; mat2: THREE.RawShaderMaterial;
  constructor(q: number) {
    this.mat = felt({ yarn: true, self: 1, tint: 0xd81f28, fuzz: 1.25, wool: 1.2 }); this.mat2 = felt({ yarn: true, self: 1, tint: 0xe02a2e, fuzz: 1.2, wool: 1.2 });
    const mk = (L: ReturnType<typeof loops>) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(L.N, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(L.U, 2)); g.setIndex(L.I); return g; };
    const a = mk(loops(q > 0 ? 126 : 70, 0.915, q > 0 ? 0.052 : 0.066, q > 0 ? 54 : 36, 6, 5, 0.42, 7)), b = mk(loops(6, 1.05, 0.036, 84, 6, 11, 0.3, 2));
    const s = new THREE.SphereGeometry(0.9, 40, 26), sn = s.attributes.normal, n4 = new Float32Array(sn.count * 4); for (let i = 0; i < sn.count; i++) { n4[i * 4] = sn.getX(i); n4[i * 4 + 1] = sn.getY(i); n4[i * 4 + 2] = sn.getZ(i); n4[i * 4 + 3] = 0.25; } s.setAttribute('normal', new THREE.BufferAttribute(n4, 4));
    this.core = new THREE.Mesh(a, this.mat); this.wrap = new THREE.Mesh(b, this.mat2); const inner = new THREE.Mesh(s, this.mat); this.group.add(inner, this.core, this.wrap); const dm = feltDepth(false), sh = new THREE.Mesh(new THREE.SphereGeometry(0.96, 24, 16), dm); { const g = sh.geometry, c = g.attributes.normal; const m = new Float32Array(c.count * 4); g.setAttribute('normal', new THREE.BufferAttribute(m, 4)); } this.shadow.add(sh);
    for (const o of [this.core, this.wrap, inner, sh]) o.frustumCulled = false;
  }
  private D = new THREE.Matrix4();
  update(x: number, y: number, z: number, R: number, q: THREE.Quaternion, J: Jelly, nAtt: number) { const b = 1 + J.k * 0.45, a = 1 - J.k - b, { x: i, y: j, z: k } = J, D = this.D; /* 先转、再沿世界方向压扁、再摆到位 */ D.set(b + a * i * i, a * i * j, a * i * k, x, a * i * j, b + a * j * j, a * j * k, y, a * i * k, a * j * k, b + a * k * k, z, 0, 0, 0, 1); for (const g of [this.group, this.shadow]) { g.matrixAutoUpdate = false; g.matrix.makeRotationFromQuaternion(q).scale(g.scale.setScalar(R)).premultiply(D); g.updateMatrixWorld(true); } this.wrap.visible = nAtt > 3; }
}
