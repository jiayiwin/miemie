/** 全部道具：世界里的 + 粘在球上的，共用每种物件的实例缓冲；自己做剔除和 LOD */
import * as THREE from 'three';
import { smooth } from '../core/math';
import { CATALOG } from '../level/catalog';
import { FL_LIE, type World } from '../level/world';
import type { TypeGeo } from './assets';
import { felt, feltDepth } from './felt';
import { KNOCK, ROLL } from '../game/knock';
import { TUNE } from '../game/sim';
import { Beats } from './beat';
import type { Jelly } from './jelly';
import { tune } from './tune';
const ANIM: Record<string, number> = { breath: 1, sway: 2, hop: 0, spin: 4, float: 5 };
class InstSet {
  buf!: Float32Array; ib!: THREE.InstancedInterleavedBuffer; geo: THREE.InstancedBufferGeometry; mesh: THREE.Mesh; n = 0; private id!: Int32Array; private vr!: Uint32Array; private lo = 1e9; private hi = -1; private shown = 0;
  constructor(g: THREE.BufferGeometry, cap: number, mat: THREE.Material) {
    const q = (this.geo = new THREE.InstancedBufferGeometry()); q.index = g.index; for (const k in g.attributes) q.setAttribute(k, g.attributes[k]);
    this.fit(cap); q.instanceCount = 0; q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.mesh = new THREE.Mesh(q, mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  /** 至少装得下 cap 件；换一晚摆法，件数会变 */
  fit(cap: number) {
    if (this.id && cap <= this.id.length) return; this.buf = new Float32Array(cap * 16); this.id = new Int32Array(cap).fill(-1); this.vr = new Uint32Array(cap); this.ib = new THREE.InstancedInterleavedBuffer(this.buf, 16, 1); this.ib.setUsage(THREE.DynamicDrawUsage); this.lo = 1e9; this.hi = -1;
    ['iM0', 'iM1', 'iM2', 'iA'].forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4)));
    /* three 把头一回的件数记死成上限，换了大的缓冲也只画那么多：多出来的会看不见却撞得到 */ (this.geo as { _maxInstanceCount?: number })._maxInstanceCount = undefined;
  }
  /** 会动的：每帧都写 */
  push(m: Float32Array, o: number, layer: number, ph: number, an: number, glow: number) { const n = this.n; if (n >= this.id.length) return; this.id[n] = -1; this.write(n, m, o, layer, ph, an, glow); }
  /** 世界里第 i 件：这个格子上一帧放的就是它、它也没动过，就不用重写 */
  put(i: number, ver: number, m: Float32Array, o: number, layer: number, ph: number, an: number, glow: number) { const n = this.n; if (n >= this.id.length) return; if (this.id[n] === i && this.vr[n] === ver) { this.n = n + 1; return; } this.id[n] = i; this.vr[n] = ver; this.write(n, m, o, layer, ph, an, glow); }
  private write(n: number, m: Float32Array, o: number, layer: number, ph: number, an: number, glow: number) { const i = n * 16, b = this.buf; for (let k = 0; k < 12; k++) b[i + k] = m[o + k]; b[i + 12] = layer; b[i + 13] = ph; b[i + 14] = an; b[i + 15] = glow; if (n < this.lo) this.lo = n; this.hi = n; this.n = n + 1; }
  /** 整套作废（换了一局、灯光总亮度变了） */
  drop() { this.id.fill(-1); }
  flush() { const n = this.n; if (n !== this.shown) { this.shown = n; this.geo.instanceCount = n; this.mesh.visible = n > 0; } if (this.hi >= 0) { /* 传上去以后 three 会把记录清掉；上回的还没传（那一批没画），就并成一段，别越记越多 */ let a = this.lo * 16, b = (this.hi + 1) * 16; for (const r of this.ib.updateRanges) { a = Math.min(a, r.start); b = Math.max(b, r.start + r.count); } this.ib.clearUpdateRanges(); this.ib.addUpdateRange(a, b - a); this.ib.needsUpdate = true; this.lo = 1e9; this.hi = -1; } this.n = 0; }
}
export interface Attached { t: number; lp: THREE.Vector3; lq: THREE.Quaternion; sc: number; d0: number; d1: number; age: number; big: number; ph: number }
interface Debris { t: number; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; sc: number; age: number; life: number }
const PL = new Float32Array(16); // 视锥四个侧面
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _M = new Float32Array(12), _pv = new THREE.Matrix4(), _w = new THREE.Vector3();

export class Props {
  scene = new THREE.Scene(); shadow = new THREE.Scene(); l0: InstSet[] = []; l1: InstSet[] = []; l2: InstSet[] = []; /** 投影：近的用中模，远的用远模 */ sh: InstSet[] = []; sh2: InstSet[] = []; MC: Float32Array; att: Attached[] = []; deb: Debris[] = []; mat: THREE.RawShaderMaterial; drawn = 0; hide = new Set<number>();
  private ver: Uint32Array; private hid: Uint8Array; /** 小数是各自的节拍错开多少，整数是个头码 */ private ph: Float32Array; private lastGlow = 1; an: Uint8Array; br3: Float32Array; tableMesh: THREE.Mesh | null = null; lodPx = 74; /** 省着画：影子一律用远模 */ lean = false; shRange = 9; glow = 1; moved: number[] = []; lastR = 0; maxAtt = 620; showAtt = true; /** 哪几件大的还在咚咚响 */ beats = new Beats<Attached>(); /** 今晚正凑的那几样：地一震，它们蹦得最高 */ private wish = new Set<number>();
  /** 不在世界数组里的单件：年兽、演出道具 */ extra: { t: number; x: number; y: number; z: number; yaw: number; pitch?: number; roll?: number; sc: number; sx?: number; sy?: number }[] = [];
  constructor(public w: World, public geo: TypeGeo[]) {
    this.mat = felt({ inst: true, xray: true }); const dm = feltDepth(true); const cnt = new Uint16Array(CATALOG.length); for (let i = 0; i < w.n; i++) cnt[w.T[i]]++;
    CATALOG.forEach((_, t) => { const c = Math.max(2, cnt[t] + 2), g = geo[t]; this.l0.push(new InstSet(g.lod[0], c, this.mat)); this.l1.push(new InstSet(g.lod[1], c, this.mat)); const far = cnt[t] < 5 ? 1 : 2, lan = CATALOG[t].id === 'lantern'; this.l2.push(new InstSet(g.lod[lan ? 1 : far], c, this.mat)); /* 摩天轮这类地标全城没几座，不省这点面；红灯笼的远模只剩穗子，没有灯身，画面和影子都用中模 */ this.sh.push(new InstSet(g.lod[1], c, dm)); this.sh2.push(new InstSet(g.lod[lan ? 1 : 2], c, dm)); this.scene.add(this.l0[t].mesh, this.l1[t].mesh, this.l2[t].mesh); this.shadow.add(this.sh[t].mesh, this.sh2[t].mesh); });
    this.ver = new Uint32Array(w.cap); this.hid = new Uint8Array(w.cap); this.ph = new Float32Array(w.cap); this.codes(); this.MC = new Float32Array(w.cap * 12); this.an = new Uint8Array(CATALOG.map((d) => ANIM[d.anim ?? ''] ?? 0)); this.br3 = new Float32Array(CATALOG.map((_, t) => Math.hypot(...geo[t].meta.half)));
    this.shadow.matrixWorldAutoUpdate = this.scene.matrixWorldAutoUpdate = false; for (let i = 0; i < w.n; i++) this.bake(i);
  }
  /** 重开一局：缓冲接着用，这一晚哪样东西多得装不下了才换大的 */
  rebind(w: World) {
    this.w = w; const cnt = new Uint16Array(CATALOG.length); for (let i = 0; i < w.n; i++) cnt[w.T[i]]++; for (const L of [this.l0, this.l1, this.l2, this.sh, this.sh2]) L.forEach((q, t) => { q.fit(cnt[t] + 2); q.drop(); });
    if (w.cap > this.ver.length) { this.ver = new Uint32Array(w.cap); this.hid = new Uint8Array(w.cap); this.ph = new Float32Array(w.cap); this.MC = new Float32Array(w.cap * 12); } this.wish.clear(); this.codes();
    this.att.length = 0; this.deb.length = 0; this.extra.length = 0; this.lastR = 0; this.moved = []; this.beats.reset(); for (let i = 0; i < w.n; i++) this.bake(i); }
  /** 个头码：以 2 为底的对数，每翻一倍 32 格 */ static code(s: number) { return Math.max(1, Math.floor(Math.log2(Math.max(1e-4, s)) * 32 + 430)); }
  /** 倒着的滚得走，码就往小了报；今晚正凑的加 1024 当记号，着色器认得 */ private mark(i: number) { const w = this.w; return Props.code(w.S[i] * (w.DN[i] ? TUNE.pick / KNOCK.pick : 1)) + (this.wish.has(w.T[i]) ? 1024 : 0) + ((i * 0.618) % 1); }
  private codes() { for (let i = 0, n = this.w.n; i < n; i++) this.ph[i] = this.mark(i); }
  /** 牌子上换了一句要凑的 */ wishes(ids: readonly number[]) { const w = this.w, W = this.wish; if (ids.length === W.size && ids.every((t) => W.has(t))) return; const old = new Set(W); W.clear(); for (const t of ids) W.add(t); for (let i = 0; i < w.n; i++) if (old.has(w.T[i]) !== W.has(w.T[i])) { this.ph[i] = this.mark(i); this.ver[i]++; } }
  /** 被踩扁了：往下压，往外鼓 */ private squash(i: number, k: number) { const M = this.MC, o = i * 12, a = 1 + k * 0.45, b = 1 - k, y = this.w.Y[i]; for (let c = 0; c < 3; c++) { M[o + c] *= a; M[o + 4 + c] *= b; M[o + 8 + c] *= a; } M[o + 7] = y + (M[o + 7] - y) * b; }
  rebakeAll() { for (let i = 0; i < this.w.n; i++) this.bake(i); }
  /** 物件自身变换 → 12 个数（行主序 3×4） */
  static compose(out: Float32Array, o: number, q: THREE.Quaternion, x: number, y: number, z: number, s: number, hy: number) {
    _m.makeRotationFromQuaternion(q); const e = _m.elements; for (let r = 0; r < 3; r++) { out[o + r * 4] = e[r] * s; out[o + r * 4 + 1] = e[4 + r] * s; out[o + r * 4 + 2] = e[8 + r] * s; } out[o + 3] = x + e[4] * hy; out[o + 7] = y + e[5] * hy; out[o + 11] = z + e[6] * hy;
  }
  /** 被撞歪了的：朝向写进 _q，返回中心离地多高。绕着中心翻，最低的那个角贴着 Y */
  private tip(i: number) { const w = this.w, h = this.geo[w.T[i]].meta.half, sc = w.SC[i]; _e.set(w.PIT[i], w.YAW[i], w.ROL[i], 'YXZ'); _q.setFromEuler(_e); _q2.setFromAxisAngle(_v.set(w.TX[i], 0, w.TZ[i]), w.TA[i]); _q.premultiply(_q2); const e = _m.makeRotationFromQuaternion(_q).elements, a = Math.abs(e[1]) * h[0], b = Math.abs(e[5]) * h[1], c = Math.abs(e[9]) * h[2]; /* 圆的按椭球算，滚起来才不颠；别的看外壳上哪一点最低 */ if (ROLL.has(CATALOG[w.T[i]].id)) return Math.hypot(a, b, c) * sc; let lo = 0; for (let H = this.shell(w.T[i]), j = 0; j < H.length; j += 3) lo = Math.min(lo, e[1] * H[j] + e[5] * H[j + 1] + e[9] * H[j + 2]); return -lo * sc; }
  /** 每种东西外壳上最靠外的点：朝四面八方各挑一个。头一回歪倒时才算 */ private shells: Float32Array[] = [];
  private shell(t: number) {
    if (this.shells[t]) return this.shells[t]; const p = this.geo[t].lod[1].attributes.position, P = p.array, q = this.geo[t].meta.q / 32767, S = new Set<number>(); for (let k = 0; k < 160; k++) { const y = 1 - (k + 0.5) / 80, r = Math.sqrt(1 - y * y), x = Math.cos(k * 2.39996) * r, z = Math.sin(k * 2.39996) * r; let m = -1e9, at = 0; for (let i = 0; i < p.count; i++) { const d = P[i * 4] * x + P[i * 4 + 1] * y + P[i * 4 + 2] * z; if (d > m) { m = d; at = i; } } S.add(at); }
    return (this.shells[t] = Float32Array.from([...S].flatMap((i) => [P[i * 4] * q, P[i * 4 + 1] * q, P[i * 4 + 2] * q])));
  }
  bake(i: number, hop = 0) {
    if (this.w.DN[i]) this.ph[i] = this.mark(i); if (this.w.TA[i]) { this.ver[i]++; const w = this.w, m = this.geo[w.T[i]].meta, y = this.tip(i); Props.compose(this.MC, i * 12, _q, w.X[i], w.Y[i] + y, w.Z[i], w.SC[i] * m.q, 0); if (w.TS[i]) this.squash(i, w.TS[i]); return; }
    this.ver[i]++; const w = this.w, t = w.T[i], m = this.geo[t].meta, sc = w.SC[i]; let y = w.Y[i], sy = 0; if (hop > 0) { const a = Math.sin(hop * Math.PI); y += a * w.S[i] * 1.1; sy = a; }
    _e.set(w.PIT[i], w.YAW[i], w.ROL[i], 'YXZ'); _q.setFromEuler(_e); if (sy) { _q2.setFromAxisAngle(_v.set(1, 0, 0), Math.cos(hop * Math.PI) * -0.28); _q.multiply(_q2); } const lie = w.FL[i] & FL_LIE; Props.compose(this.MC, i * 12, _q, w.X[i], lie ? y + m.half[2] * sc : y, w.Z[i], sc * m.q, lie ? 0 : m.half[1] * sc); if (w.TS[i]) this.squash(i, w.TS[i]);
  }
  /** 滚到了：从世界坐标搬进球的局部坐标 */
  attach(i: number, bx: number, by: number, bz: number, R: number, bq: THREE.Quaternion) {
    const w = this.w, t = w.T[i], m = this.geo[t].meta; if (w.TA[i]) { const y = this.tip(i); this.attachRaw(t, w.X[i], w.Y[i] + y, w.Z[i], _q, w.SC[i], bx, by, bz, R, bq); return; } _e.set(w.PIT[i], w.YAW[i], w.ROL[i], 'YXZ'); _q.setFromEuler(_e); if (w.FL[i] & FL_LIE) _v.set(0, m.half[2] * w.SC[i], 0); else _v.set(0, m.half[1] * w.SC[i], 0).applyQuaternion(_q); this.attachRaw(t, w.X[i] + _v.x, w.Y[i] + _v.y, w.Z[i] + _v.z, _q, w.SC[i], bx, by, bz, R, bq);
  }
  attachRaw(t: number, cx: number, cy: number, cz: number, q: THREE.Quaternion, sc: number, bx: number, by: number, bz: number, R: number, bq: THREE.Quaternion) {
    const h = this.geo[t].meta.half, inv = _q2.copy(bq).invert(), lq = inv.clone().multiply(q), lp = new THREE.Vector3(cx - bx, cy - by, cz - bz).applyQuaternion(inv); const d0 = lp.length() || 1e-6; lp.divideScalar(d0);
    // 沿半径方向的半厚度
    const n = _w.copy(lp).applyQuaternion(_q2.copy(lq).invert()); const sup = (Math.abs(n.x) * h[0] + Math.abs(n.y) * h[1] + Math.abs(n.z) * h[2]) * sc * 0.9, big = Math.max(h[0], h[1], h[2]) * sc;
    this.att.push({ t, lp, lq, sc, d0: Math.min(d0, R + sup * 1.4), d1: R * 0.93 + sup * 0.5, age: 0, big, ph: Math.random() });
  }
  /** 甩掉最近粘上的 n 件 */
  shed(n: number, bx: number, by: number, bz: number, bq: THREE.Quaternion, v: number) {
    for (let k = 0; k < n && this.att.length > 6; k++) { const j = this.att.length - 1 - Math.floor(Math.random() * Math.min(12, this.att.length)), a = this.att.splice(j, 1)[0]; const d = _v.copy(a.lp).applyQuaternion(bq); this.deb.push({ t: a.t, p: new THREE.Vector3(bx, by, bz).addScaledVector(d, a.d1), v: new THREE.Vector3(d.x + Math.random() - 0.5, Math.abs(d.y) + 0.9, d.z + Math.random() - 0.5).multiplyScalar(v), q: bq.clone().multiply(a.lq), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(16), sc: a.sc, age: 0, life: 1.5 }); }
  }
  /** 敲完四下的那件：压进线里 */ press(a: Attached, R: number) { const e = Math.min(1, a.age / 0.2); a.d0 += (a.d1 - a.d0) * (1 - (1 - e) * (1 - e)); a.d1 = Math.min(a.d1, R * 0.86); a.age = 0; }
  /** 球长大时，粘着的东西跟着往外走，但慢一点，于是会慢慢陷进线里 */
  grow(R: number) { const g = this.lastR > 0 ? Math.pow(R / this.lastR, R > this.lastR ? 0.9 : 1) : 1; this.lastR = R; if (g !== 1) for (const a of this.att) { a.d0 *= g; a.d1 *= g; } }
  update(dt: number, cam: THREE.PerspectiveCamera, ball: { x: number; y: number; z: number; R: number; q: THREE.Quaternion; vx: number; vy: number; vz: number; vR: number; J: Jelly }, px: number, G: number, hop: Float32Array | null) {
    const w = this.w, MC = this.MC, R = ball.R; for (const i of this.moved) if (w.ST[i]) this.bake(i, hop ? hop[i] : 0);
    const pv = _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, k = (px * 0.5) * cam.projectionMatrix.elements[5], far = cam.far; let drawn = 0;
    const vR = ball.vR, sr = vR * this.shRange, /** 有没有影子要画 */ cast = tune.shadow > 0;
    for (let p = 0; p < 4; p++) { const a = p >> 1, g = p & 1 ? -1 : 1, x = pv[3] + g * pv[a], y = pv[7] + g * pv[4 + a], z = pv[11] + g * pv[8 + a], l = Math.hypot(x, y, z), o = p * 4; PL[o] = x / l; PL[o + 1] = y / l; PL[o + 2] = z / l; PL[o + 3] = (pv[15] + g * pv[12 + a]) / l; }
    const { ST, T, SC } = w, H = this.hid, V = this.ver, L0 = this.l0, L1 = this.l1, L2 = this.l2, SH2 = this.sh2, SH = this.lean ? SH2 : this.sh, lod2 = this.lodPx * 0.32, B3 = this.br3, AN = this.an, PH = this.ph, gl = this.glow, lod = this.lodPx, bx = ball.vx, bz = ball.vz, minS = vR * 0.045, topY = ball.vy + vR * 14;
    H.fill(0); for (const i of this.hide) H[i] = 1; if (gl !== this.lastGlow) { this.lastGlow = gl; for (const q of L0) q.drop(); for (const q of L1) q.drop(); for (const q of L2) q.drop(); }
    for (let i = 0, n = w.n; i < n; i++) {
      if (!ST[i] || H[i]) continue; const t = T[i], o = i * 12, x = MC[o + 3], y = MC[o + 7], z = MC[o + 11], r = B3[t] * SC[i];
      const ex = x - cx, ey = y - cy, ez = z - cz, d2 = ex * ex + ey * ey + ez * ez, m = r * k, far2 = m * m < lod2 * lod2 * d2;
      const dx = x - bx, dz = z - bz, q = sr + r; if (cast && r > minS && dx * dx + dz * dz < q * q && y - r < topY) (far2 ? SH2 : SH)[t].put(i, V[i], MC, o, 0, PH[i], AN[t], 0);
      if (d2 * 1.69 > m * m) continue; // 不到 1.3 像素
      if (PL[0] * x + PL[1] * y + PL[2] * z + PL[3] < -r || PL[4] * x + PL[5] * y + PL[6] * z + PL[7] < -r || PL[8] * x + PL[9] * y + PL[10] * z + PL[11] < -r || PL[12] * x + PL[13] * y + PL[14] * z + PL[15] < -r) continue;
      const d = Math.sqrt(d2); if (d - r > far) continue; (m > lod * d ? L0 : far2 ? L2 : L1)[t].put(i, V[i], MC, o, t, PH[i], AN[t], gl); drawn++;
    }
    // 球上的
    const A = this.att; this.grow(R); if (A.length > this.maxAtt) { A.sort((x, y) => y.big - x.big); A.length = Math.floor(this.maxAtt * 0.9); }
    const J = ball.J, jb = 1 + J.k * 0.45, ja = 1 - J.k - jb;
    for (let j = A.length - 1; j >= 0; j--) {
      const a = A[j]; a.age += dt; if (a.d1 + a.big * 0.72 < R * 0.9 || a.big < R * 0.016) { A[j] = A[A.length - 1]; A.pop(); continue; }
      const e = Math.min(1, a.age / 0.2), d = a.d0 + (a.d1 - a.d0) * (1 - (1 - e) * (1 - e)), pop = 1 + Math.sin(e * Math.PI) * 0.16, m = this.geo[a.t].meta; _q.copy(ball.q).multiply(a.lq); _v.copy(a.lp).applyQuaternion(ball.q); const js = (_v.x * J.x + _v.y * J.y + _v.z * J.z) * ja, x = ball.x + (_v.x * jb + J.x * js) * d, y = ball.y + (_v.y * jb + J.y * js) * d, z = ball.z + (_v.z * jb + J.z * js) * d; Props.compose(_M, 0, _q, x, y, z, a.sc * m.q * pop, 0);
      if (!this.showAtt) continue; const D = Math.hypot(x - cx, y - cy, z - cz), s = (a.big * 1.4 * k) / D; if (cast && a.big > R * 0.07) (s < lod2 ? SH2 : SH)[a.t].push(_M, 0, 0, a.ph, 16, 0); if (s < 1.2) continue; (s > this.lodPx * 0.8 ? L0 : s < lod2 ? L2 : L1)[a.t].push(_M, 0, a.t, a.ph, 16, this.glow * 1.15); drawn++;
    }
    for (const e of this.extra) { const m = this.geo[e.t].meta, sx = e.sx ?? 1, sy = e.sy ?? 1; _e.set(e.pitch ?? 0, e.yaw, e.roll ?? 0, 'YXZ'); _q.setFromEuler(_e); Props.compose(_M, 0, _q, e.x, e.y, e.z, e.sc * m.q, m.half[1] * e.sc * sy); for (let r = 0; r < 3; r++) { _M[r * 4] *= sx; _M[r * 4 + 1] *= sy; _M[r * 4 + 2] *= sx; } if (cast) this.sh[e.t].push(_M, 0, 0, 0.3, 0, 0); this.l0[e.t].push(_M, 0, e.t, 0.3, 0, this.glow); drawn++; }
    // 掉下来的
    for (let j = this.deb.length - 1; j >= 0; j--) { const b = this.deb[j]; b.age += dt; if (b.age > b.life) { this.deb.splice(j, 1); continue; } b.v.y -= G * dt; b.p.addScaledVector(b.v, dt); const f = b.age / b.life, s = f > 0.7 ? 1 - (f - 0.7) / 0.3 : 1; const l = b.w.length(); if (l > 0.01) { _q2.setFromAxisAngle(_v2.copy(b.w).divideScalar(l), l * dt); b.q.premultiply(_q2); } const m = this.geo[b.t].meta; Props.compose(_M, 0, b.q, b.p.x, b.p.y, b.p.z, b.sc * m.q * s, 0); this.l0[b.t].push(_M, 0, b.t, 0, 16, this.glow); drawn++; }
    this.drawn = drawn; for (let t = 0; t < this.l0.length; t++) { this.l0[t].flush(); this.l1[t].flush(); this.l2[t].flush(); this.sh[t].flush(); this.sh2[t].flush(); }
  }
}
