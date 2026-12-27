/** 烟花引擎。每朵花是显卡上的一次实例化绘制，CPU 每帧只推进时间、算灯光和烟。
 *  时间线：delay 秒后开始升空（有 from 时）→ 再过 rise 秒爆开 → 自己熄灭回收。 */
import * as THREE from 'three';
import { Rng, TAU, clamp, sat, smooth } from '../core/math';
import type { BoomEvent, BurstOpt, FireworksLike, ShellKind, V3 } from '../contracts';
import { type Form, FormBank, type IconSrc } from './forms';
import { FLASH_FS, FLASH_VS, KIND, RIBBON_FS, RIBBON_VS, SMOKE_FS, SMOKE_VS, SPRITE_FS, SPRITE_VS, strip } from './glsl';
import { C, RISER, SPECS, Spec, TRUNK, timeScale } from './shells';

type Q = 0 | 1 | 2;
const SEGS = [4, 6, 8, 11, 14, 18, 22, 26], NQ = [0.34, 0.62, 1], FQ = [0.62, 0.86, 1], SQ = [0.55, 0.78, 1], RIBS = [48, 76, 110], SPRS = [28, 44, 60], NSM = 96, NFL = 96, NL = 4;
/** 预乘混合：片元给 alpha=0 就是纯加色（闪光、烟、闪点），给了 alpha 的亮芯会盖住背后。目标的透明通道不写 */
const ADD = { transparent: true, depthTest: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false } as const;
const VP = new THREE.Vector4(), SH = { uVh: { value: 1080 } };
/** 金、琥珀、银这一家子：红最大、蓝不过绿、又不是纯红 */
const gilt = (v: V3) => v[0] >= Math.max(v[1], v[2]) && v[2] <= v[1] && v[1] > v[0] * 0.2;
/** 取三种颜色（给定的，或按种子从花型自带配色里挑），给定的提纯一下。垂柳和棕榈只认金银，给了别的颜色照样是金的，不然就和菊花分不清了。
 *  burst 和 prepare 必须走同一个函数，文字的星点表才对得上号 */
const tint = (sp: Spec, cs: readonly V3[] | undefined, seed: number, out: Float32Array) => { const own = !!cs?.length && !(sp.gilt && !gilt(cs[0])), pal = sp.pal[seed % sp.pal.length]; for (let i = 0; i < 3; i++) { const v = own ? cs![i] ?? (i === 1 ? cs![0] : C.ember) : pal[i], m = Math.max(v[0], v[1], v[2], 1e-4); for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.pow(Math.max(0, v[k]) / m, own ? 1.7 : 1) * Math.min(1, m); } return out; };
const dense = (d = 1) => clamp(d, 0.1, 2.5);
/** 坏数（NaN、无穷）换成默认值，免得一朵算不出时间的花永远收不回来 */ const num = (v: number | undefined, d: number) => (Number.isFinite(v) ? v! : d);

const ribbonGeo = (seg: number) => {
  const g = new THREE.InstancedBufferGeometry(), { p, ix } = strip(seg);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g;
};
const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g; };

interface LayU { uPos: { value: THREE.Vector4 }; uFrom: { value: THREE.Vector4 }; uQ: { value: Float32Array }; uCol: { value: Float32Array }; uWind: { value: THREE.Vector3 }; uRot: { value: THREE.Matrix3 }; /** 时刻、增益。放进向量里原地改，每帧不产生垃圾 */ uTG: { value: THREE.Vector2 }; uN: { value: number }; uSeed: { value: number }; uKind: { value: number }; uForm: { value: THREE.Texture | null }; uSeg: { value: number }; uS: { value: Float32Array }; uVh: { value: number } }
/** 一次绘制：网格、材质、uniform 都是池子里的，反复用 */
class Layer {
  mesh: THREE.Mesh; u: LayU; n = 0; busy = false;
  constructor(sprite: boolean, geo: THREE.InstancedBufferGeometry) {
    this.u = { uPos: { value: new THREE.Vector4(0, 0, 0, 1) }, uFrom: { value: new THREE.Vector4() }, uQ: { value: new Float32Array(24) }, uCol: { value: new Float32Array(9) }, uWind: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() }, uTG: { value: new THREE.Vector2(-1, 0) }, uN: { value: 1 }, uSeed: { value: 1 }, uKind: { value: 0 }, uForm: { value: null }, uSeg: { value: 8 }, uS: { value: new Float32Array(8) }, uVh: SH.uVh };
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: sprite ? SPRITE_VS : RIBBON_VS, fragmentShader: sprite ? SPRITE_FS : RIBBON_FS, uniforms: this.u as unknown as Record<string, THREE.IUniform>, ...ADD });
    this.mesh = new THREE.Mesh(geo, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50; this.mesh.matrixAutoUpdate = false;
    this.mesh.onBeforeRender = (r) => { r.getCurrentViewport(VP); SH.uVh.value = VP.w; (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n; };
  }
}
class Shell {
  st = 0; kind: ShellKind = 'peony'; spec: Spec = SPECS.peony; pos = new THREE.Vector3(); from = new THREE.Vector3(); hasFrom = false; rise = 0; size = 1; t0 = 0; T = 1; seed = 1; gain = 1; dens = 1; silent = false; shape = 0; text = '';
  yaw = NaN; tilt = NaN; ya = 0; ti = 0; col = new Float32Array(9); main: Layer | null = null; glit: Layer | null = null; ris: Layer | null = null; form: Form | null = null; lum = 0; lr = 1; lg = 1; lb = 1; lx = 0; ly = 0; lz = 0; order = 0; fkey = '';
  /** 爆闪强度；星点表还没做好、在等的；等到的时刻；开始给别人让位的时刻 */ pk = 0; wait = false; late = -1; bye = -1;
}

export interface FireworksOpt { pts: Uint8Array; types: number; quality: Q; /** 图标图集 icons.webp：给了它，物件形状的清晰度会高一大截 */ icons?: IconSrc | null }
export class Fireworks implements FireworksLike {
  readonly group = new THREE.Group(); readonly lights = { pos: Array.from({ length: NL }, () => new THREE.Vector4(0, 1e4, 0, 1)), col: Array.from({ length: NL }, () => new THREE.Vector3()) };
  onBoom?: (e: BoomEvent) => void; onRise?: (e: { from: V3; to: V3; rise: number; size: number }) => void;
  /** 水平风（每个时间单位吹走多少个半径） */ wind = new THREE.Vector3(0.05, 0, 0.018);
  /** 别处的强光（比如火花羊），一起参加“最亮 4 朵”的挑选并照亮烟。带了 stop / setQuality 的，清场和切画质时会一起通知 */ readonly extra: { on: boolean; pos: THREE.Vector4; col: THREE.Vector3; stop?(): void; setQuality?(q: Q): void }[] = [];
  time = 0; private q: Q; private bank: FormBank; private geos = SEGS.map(ribbonGeo); private quad = quadGeo(); private rib: Layer[] = []; private spr: Layer[] = []; private shells = Array.from({ length: 360 }, () => new Shell()); private live = 0; private order = 0; private rng = new Rng(56); private warm = 0; private calm = 1; private calmT = 0; private puffs = 0;
  private fl = this.batch(FLASH_VS, FLASH_FS, NFL, 2); private sm = this.batch(SMOKE_VS, SMOKE_FS, NSM, 3); private flash = new Float32Array(NFL * 12); private flI = 0; private smoke = new Float32Array(NSM * 16); private smI = 0;
  private lw = new Float32Array(NL + 1); private li = new Int32Array(NL + 1); private m4 = new THREE.Matrix4(); private m4b = new THREE.Matrix4(); private eu = new THREE.Euler(0, 0, 0, 'YXZ'); private cam = new THREE.Vector3(); private cy = 0; private ct = 0; private cut = false; private tc = new Float32Array(9);
  private ev: BoomEvent = { kind: 'peony', pos: [0, 0, 0], size: 1, seed: 0 }; private er = { from: [0, 0, 0] as V3, to: [0, 0, 0] as V3, rise: 0, size: 1 };

  constructor(o: FireworksOpt) {
    this.q = o.quality; this.bank = new FormBank(o.pts, o.types); this.bank.icons = o.icons ?? null; this.group.renderOrder = 50; const noise = noiseTex(); (this.sm.mesh.material as THREE.RawShaderMaterial).uniforms.uNoise = { value: noise };
    for (let i = 0; i < RIBS[2]; i++) { const l = new Layer(false, this.geos[2]); this.rib.push(l); this.group.add(l.mesh); } for (let i = 0; i < SPRS[2]; i++) { const l = new Layer(true, this.quad); this.spr.push(l); this.group.add(l.mesh); }
    this.group.add(this.sm.mesh, this.fl.mesh); const dummy = this.bank.heart().tex; for (const l of [...this.rib, ...this.spr]) l.u.uForm.value = dummy;
    // 预热：头几帧让每个材质都真的画一次（只画一颗看不见的星），之后运行中不再编译
    this.rib[0].n = this.spr[0].n = 1; this.rib[0].u.uTG.value.x = this.spr[0].u.uTG.value.x = 0.01;
    this.prepare({ kind: 'text', text: '羊年大吉' }); // 第一次用中文字体要多花十几毫秒，放在开场时付掉
  }
  private batch(vs: string, fs: string, n: number, k: number) {
    const g = quadGeo(), a: THREE.InstancedBufferAttribute[] = []; for (let i = 0; i < k; i++) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); b.setUsage(THREE.DynamicDrawUsage); a.push(b); g.setAttribute(['aP', 'aC', 'aD'][i], b); }
    const mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: {}, ...ADD })); mesh.frustumCulled = false; mesh.renderOrder = 50; mesh.matrixAutoUpdate = false; g.instanceCount = 1; return { mesh, g, a };
  }
  get alive() { return this.live; }
  setQuality(q: Q) { this.q = q; for (const x of this.extra) x.setQuality?.(q); }
  /** 图标图集晚到时补上 */ setIcons(im: IconSrc | null) { this.bank.icons = im; }
  clear() { for (const s of this.shells) if (s.st) this.free(s); for (const x of this.extra) x.stop?.(); this.flash.fill(0); this.smoke.fill(0); for (let i = 0; i < NL; i++) { this.lights.col[i].set(0, 0, 0); this.lights.pos[i].set(0, 1e4, 0, 1); } }

  burst(o: BurstOpt) {
    let s: Shell | null = null; for (const x of this.shells) if (!x.st) { s = x; break; } if (!s) { s = this.shells[0]; for (const x of this.shells) if (x.order < s.order) s = x; this.free(s); }
    const sp = SPECS[o.kind] ?? SPECS.peony; s.kind = o.kind; s.spec = sp; s.order = ++this.order; s.size = Math.max(0.01, num(o.size, 1)); s.pos.fromArray(o.pos); s.gain = num(o.gain, 1); s.dens = dense(num(o.density, 1)); s.silent = !!o.silent; s.shape = o.shape ?? 0; s.text = o.text ?? ''; s.form = null; s.wait = false; s.late = s.bye = -1;
    s.seed = (o.seed ?? Math.floor(this.rng.next() * 1e6)) >>> 0; s.yaw = o.yaw ?? NaN; s.tilt = o.tilt ?? NaN; s.T = sp.k === KIND.FORM ? clamp(0.98 * Math.pow(s.size / 10, 0.05), 0.82, 1.12) : timeScale(s.size); s.hasFrom = !!o.from; const dl = Math.max(0, num(o.delay, 0));
    if (o.from) { s.from.fromArray(o.from); s.rise = Math.max(0.01, num(o.rise, clamp(0.25 + 0.3 * Math.sqrt(s.from.distanceTo(s.pos)), 0.35, 2.4))); } else s.rise = 0;
    if (o.kind === 'comet' && !o.from) { // 没给起点：从 pos 朝上窜出去
      const y = o.yaw ?? 0, t = o.tilt ?? Math.PI / 2; s.from.copy(s.pos); s.pos.x += Math.sin(y) * Math.cos(t) * s.size; s.pos.y += Math.sin(t) * s.size; s.pos.z += Math.cos(y) * Math.cos(t) * s.size; s.rise = Math.max(0.01, num(o.rise, s.T * 0.8));
    }
    s.t0 = this.time + dl + (o.kind === 'comet' ? 0 : s.rise); s.st = 1; this.live++;
    tint(sp, o.colors, s.seed, s.col);
  }

  /** 提前排队做文字 / 物件的星点表，每帧只花一两毫秒，做好的留着（最多 64 张）。不调也行：发射后自动排队，升空途中做完 */
  prepare(o: Pick<BurstOpt, 'kind' | 'text' | 'shape' | 'colors' | 'density'>) { const sp = SPECS[o.kind]; if (sp?.k === KIND.FORM) this.makeForm(o.kind, o.text ?? '', o.shape ?? 0, dense(o.density), tint(sp, o.colors, 0, this.tc)); }
  private makeForm(kind: ShellKind, text: string, shape: number, dens: number, c: Float32Array): Form {
    const n = SPECS[kind].n * FQ[this.q] * dens; if (kind === 'heart') return this.bank.heart(); if (kind === 'shape') return this.bank.shape(shape, Math.round(n));
    const len = Array.from(text || '羊').length; return this.bank.text(text, Math.round(Math.min(1, (760 + 430 * len) / 3600) * n), [c[0], c[1], c[2]], [c[3], c[4], c[5]]);
  }
  private form(s: Shell) { const f = (s.form = this.makeForm(s.kind, s.text, s.shape, s.dens, s.col)); s.fkey = f.key; if (f.job) f.due = Math.min(f.due, s.t0); return f; }

  /** 从池子里取一层。用完了就从最快烧完的那朵收：闪点不够只收它的闪点；带子不够先收快灭的花，再收残留的升空尾迹，最后才动还亮着的 */
  private take(pool: Layer[], cap: number, s: Shell): Layer | null {
    for (let i = 0; i < cap; i++) if (!pool[i].busy) { pool[i].busy = true; return pool[i]; }
    const spr = pool === this.spr; let d: Shell | null = null, w = 1e9; for (const x of this.shells) { if (x.st !== 3 || x === s || (spr && !x.glit)) continue; const left = 1 - (this.time - x.t0) / (x.T * x.spec.end), k = !spr && x.ris ? 0.15 + left * 0.01 : left + (x.spec.k === KIND.FORM ? 1 : 0); if (k < w) { w = k; d = x; } }
    if (!d) return null; if (spr) { this.drop(d.glit); d.glit = null; } else if (d.ris) { this.drop(d.ris); d.ris = null; } else this.free(d); return this.take(pool, cap, s);
  }
  private drop(l: Layer | null) { if (l) { l.busy = false; l.n = 0; l.mesh.visible = false; } }
  private free(s: Shell) { this.drop(s.main); this.drop(s.glit); this.drop(s.ris); s.main = s.glit = s.ris = null; s.form = null; s.st = 0; s.lum = 0; this.live--; }

  /** 屏幕上的半径（像素），决定要多少颗星 */
  private pxR(s: Shell) { return (s.size / Math.max(0.02, this.cam.distanceTo(s.pos))) * SH.uVh.value * 1.1; }
  private setup(l: Layer, s: Shell, kind: number, q: Float32Array, n: number, seg: number) {
    const u = l.u, f = this.q === 2 ? 1 : SQ[this.q]; let g = 0; const want = seg * f; while (g < SEGS.length - 1 && SEGS[g] < want - 0.5) g++; if (l.mesh.geometry !== this.quad) { l.mesh.geometry = this.geos[g]; u.uSeg.value = SEGS[g]; }
    u.uPos.value.set(s.pos.x, s.pos.y, s.pos.z, s.size); u.uQ.value.set(q); u.uCol.value.set(s.col); u.uWind.value.copy(this.wind); u.uSeed.value = s.seed; u.uKind.value = kind; u.uTG.value.y = s.gain; u.uN.value = n; l.n = n; l.mesh.visible = true; /* 拼成形状、拼成字的画在花上面，不然会被满天的金花冲没了 */ l.mesh.renderOrder = kind === KIND.FORM ? 51 : 50;
  }
  /** 没指定朝向的，和画面平行（不是朝着镜头的位置）：放在广角画面的边上，字和物件也不会歪 */
  private orient(s: Shell, snap: boolean, dt: number) {
    const k = s.spec.k, ty = this.cy, tt = this.ct, r = (n: number) => fract(Math.sin(s.seed * 12.9898 + n * 78.233) * 43758.5453), m = this.m4;
    if (snap) { s.ya = isNaN(s.yaw) ? ty : s.yaw; s.ti = isNaN(s.tilt) ? tt : s.tilt; } else { const a = 1 - Math.exp(-dt * 6); if (isNaN(s.yaw)) { let d = (ty - s.ya) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; s.ya += d * a; } if (isNaN(s.tilt)) s.ti += (tt - s.ti) * a; }
    if (s.spec.face) { this.eu.set(-s.ti, s.ya, 0); m.makeRotationFromEuler(this.eu); if (k === KIND.RING && isNaN(s.tilt)) { this.eu.set((r(1) - 0.5) * 1.5, (r(2) - 0.5) * 1.5, 0); m.multiply(this.m4b.makeRotationFromEuler(this.eu)); } if (k === KIND.SATURN) { this.eu.set(0.3 + r(1) * 0.22, 0, (r(2) < 0.5 ? -1 : 1) * (0.22 + 0.3 * r(3))); m.multiply(this.m4b.makeRotationFromEuler(this.eu)); } }
    else { this.eu.set(r(1) * TAU, r(2) * TAU, r(3) * TAU); m.makeRotationFromEuler(this.eu); }
    if (s.main) s.main.u.uRot.value.setFromMatrix4(m); if (s.glit) s.glit.u.uRot.value.setFromMatrix4(m);
  }
  private startRise(s: Shell) {
    const comet = s.kind === 'comet', R = s.kind === 'palm' ? TRUNK : RISER; const l = this.take(this.rib, RIBS[this.q], s); if (!l) return; const n = comet ? SPECS.comet.n : R.n; this.setup(l, s, KIND.RISE, comet ? SPECS.comet.q : R.q, this.q ? n : 2, comet ? 26 : R.seg); const f = s.from, p = s.pos;
    l.u.uFrom.value.set((f.x - p.x) / s.size, (f.y - p.y) / s.size, (f.z - p.z) / s.size, comet ? 1.3 : 1.75); if (!comet) { const c = l.u.uCol.value, w = s.kind === 'palm' ? 0 : 0.16; for (let k = 0; k < 3; k++) { c[k] = C.gold[k] * (1 - w) + s.col[k] * w; c[3 + k] = c[k]; c[6 + k] = C.ember[k]; } l.u.uTG.value.y = s.kind === 'palm' ? s.gain : Math.min(1.2, s.gain); } if (comet) s.main = l; else s.ris = l;
  }
  /** 到点了：爆光、照明、烟、声音必须准时。星点表万一还没做好，星点晚几帧再从爆光里飞出来，绝不当帧硬赶 */
  private boom(s: Shell) {
    const sp = s.spec, form = sp.k === KIND.FORM || sp.k === KIND.HEART; s.st = 3;
    if (s.kind !== 'comet') {
      if (s.kind === 'palm' && !s.ris) { s.rise = s.T * 0.9; s.from.copy(s.pos); s.from.y -= s.size * 1.35; s.from.x += s.size * 0.06; this.startRise(s); }
      const f = form ? (s.form && s.form.key === s.fkey ? s.form : this.form(s)) : null; s.wait = !!f?.job; if (!s.wait && !this.stars(s)) { this.free(s); return; }
      this.pulse(s); if (sp.flash > 0) this.addFlash(s, sp.flash); if (sp.smoke > 0) this.addSmoke(s, sp.smoke);
    }
    if (!s.silent && this.onBoom) { const e = this.ev; e.kind = s.kind; e.pos[0] = s.pos.x; e.pos[1] = s.pos.y; e.pos[2] = s.pos.z; e.size = s.size; e.seed = s.seed; this.onBoom(e); }
  }
  /** 领两层绘制，把星点放出来 */
  private stars(s: Shell) {
    const sp = s.spec, f = s.form, lod = clamp(this.pxR(s) / 170, 0.38, 1), l = (s.main = this.take(this.rib, RIBS[this.q], s)); if (!l) return false;
    let n = f ? f.n : Math.max(12, Math.round(sp.n * NQ[this.q] * lod * s.dens)); // 形状和文字要靠整张星点表读形，不按远近减
    const g = sp.q[22]; if (sp.k === KIND.PALM || sp.k === KIND.THOU) n = Math.max(g * 6, Math.round(n / g) * g); if (sp.k === KIND.CROSS) n = Math.max(40, Math.round(n / 5) * 5); this.setup(l, s, sp.k, sp.q, n, sp.seg);
    if (f) { l.u.uForm.value = f.tex; if (sp.k === KIND.FORM) l.u.uQ.value[4] = clamp(f.gap * 0.34, 0.0015, 0.013); if (s.kind === 'shape') for (let k = 0; k < 3; k++) s.col[k] = s.col[3 + k] = f.avg[k]; }
    if (sp.glit && !(this.q === 0 && sp.gilt)) { const gl = (s.glit = this.take(this.spr, SPRS[this.q], s)); if (gl) { const per = sp.glit.s[1], c = s.kind === 'crackle' ? n * per : s.kind === 'thousand' ? n / g : s.kind === 'crossette' ? n / 5 : s.kind === 'strobe' ? n : Math.round(sp.glit.n * NQ[this.q] * lod * s.dens); this.setup(gl, s, sp.k, l.u.uQ.value, c, 1); gl.u.uN.value = n; gl.u.uS.value.set(sp.glit.s); if (f) { gl.u.uForm.value = f.tex; gl.u.uS.value[2] = clamp(f.gap * 0.42, 0.003, sp.glit.s[2]); } } }
    this.orient(s, true, 0); return true;
  }
  /** 光敏保护：天上静了一秒以上，头一朵可以把世界照得雪亮；紧接着连放的只给柔光，雪地不会一秒闪好几下 */
  private pulse(s: Shell) { const d = this.cam.distanceTo(s.pos) / (s.size * 2.6), near = 1 / (1 + d * d * 0.35); this.calm = Math.min(1, this.calm + (this.time - this.calmT) / 1.2); this.calmT = this.time; s.pk = 2.2 + 3 * this.calm * this.calm; this.calm *= 1 - 0.8 * near; }
  private addFlash(s: Shell, k: number) { const i = this.flI++ % NFL, a = this.flash, o = i * 12, full = (s.pk - 2.2) / 3; a[o] = s.pos.x; a[o + 1] = s.pos.y; a[o + 2] = s.pos.z; a[o + 3] = s.size * (0.68 + 0.27 * full); a[o + 4] = 0.5 + 0.5 * s.col[0]; a[o + 5] = 0.42 + 0.5 * s.col[1]; a[o + 6] = 0.3 + 0.55 * s.col[2]; a[o + 7] = 24 * k * Math.min(1.5, s.gain) * (0.8 + 0.2 * full); a[o + 8] = s.t0; a[o + 9] = Math.min(0.16, s.T * 0.03); }
  private addSmoke(s: Shell, k: number) {
    const n = this.q === 0 ? 1 : 3; for (let j = 0; j < n; j++) { const i = this.smI++ % NSM, a = this.smoke, o = i * 16, r = this.rng, sz = s.size; const d = j ? 0.42 : 0; a[o] = s.pos.x + r.range(-1, 1) * d * sz; a[o + 1] = s.pos.y + r.range(-0.8, 0.8) * d * sz; a[o + 2] = s.pos.z + r.range(-1, 1) * d * sz; a[o + 3] = sz * (j ? 0.62 : 0.95) * r.range(0.9, 1.15); a[o + 4] = s.t0; a[o + 5] = s.T * r.range(1.9, 2.8) * (s.spec.k === KIND.FORM ? 1.6 : 1); a[o + 6] = k * (j ? 0.75 : 1); a[o + 7] = r.next() * TAU; a[o + 8] = r.next(); a[o + 9] = r.next(); a[o + 10] = r.range(-0.2, 0.2); a[o + 11] = sz; a[o + 12] = s.T; }
  }

  /** 这朵花此刻有多亮、什么颜色、光从哪儿来 */
  private light(s: Shell) {
    const sp = s.spec, t = (this.time - s.t0) / s.T, L = sp.light; let I = 0; s.lx = s.pos.x; s.ly = s.pos.y; s.lz = s.pos.z;
    if (s.kind === 'comet' || s.st === 2) { const tr = s.kind === 'comet' ? s.t0 : s.t0 - s.rise, u = (this.time - tr) / s.rise, e = Math.pow(1 - sat(u), s.kind === 'comet' ? 1.3 : 1.75); s.lx += (s.from.x - s.pos.x) * e; s.ly += (s.from.y - s.pos.y) * e; s.lz += (s.from.z - s.pos.z) * e; I = (s.kind === 'comet' ? 2.2 : 0.35) * smooth(0, 0.08, u) * (1 - smooth(0.88, 1.12, u)); s.lr = 1; s.lg = 0.55; s.lb = 0.2; s.lum = I * s.gain; return; }
    const f = (1 - Math.exp(-t / 0.03)) * Math.exp(-t / 0.12), g = (1 - Math.exp(-t / 0.045)) * Math.pow(Math.max(0, 1 - t / L[2]), 1.5); I = L[0] * s.pk * f + L[1] * 2.4 * g; const c = s.col, w = 0.25 + 0.75 * Math.exp(-t / 0.07), ct = sp.q[16], m = sp.k === KIND.THOU ? 0.4 : sp.k === KIND.FORM ? 0.5 : sp.k === KIND.CROSS ? 0.6 * smooth(0.35, 0.5, t) : 0.1 + 0.8 * smooth(ct - 0.1, ct + 0.1, t); // 变色之后，照到地上的光也跟着变
    if (s.kind === 'crackle' && t > 0.45) I *= 0.86 + 0.28 * flick(this.time * 14, s.seed); else if (s.kind === 'strobe' || s.kind === 'fountain') I *= 0.88 + 0.24 * flick(this.time * 10, s.seed); // 噼啪和喷花的光轻轻抖，幅度压在光敏安全线以内
    s.lr = (c[0] * (1 - m) + c[3] * m) * (1 - w) + w; s.lg = (c[1] * (1 - m) + c[4] * m) * (1 - w) + w * 0.86; s.lb = (c[2] * (1 - m) + c[5] * m) * (1 - w) + w * 0.66; s.lum = I * s.gain; if (s.kind === 'fountain') s.ly += s.size * 0.4;
  }

  update(dt: number, camera: THREE.PerspectiveCamera) {
    this.time += Math.max(0, dt); const now = this.time, e = camera.matrixWorld.elements; this.cam.setFromMatrixPosition(camera.matrixWorld); const cy = Math.atan2(e[8], e[10]), ct = Math.asin(clamp(e[9], -1, 1)); this.cut = Math.abs(Math.sin((cy - this.cy) / 2)) + Math.abs(ct - this.ct) > 0.25; this.cy = cy; this.ct = ct; // 一帧里转了二三十度就是切镜头
    if (this.warm < 4 && ++this.warm === 4) { for (const l of this.rib) if (!l.busy) this.drop(l); for (const l of this.spr) if (!l.busy) this.drop(l); }
    const S = this.shells; this.bank.tick(this.bank.pending > 5 ? 3.2 : 1.8, now, dt);
    for (let i = 0; i < S.length; i++) if (S[i].st) this.step(S[i], now, dt);
    this.makeRoom(now); this.pickLights(); this.updFlash(now); this.updSmoke(now);
  }
  /** 一朵花的一帧。st：1 等着 → 2 升空 → 3 爆开 → 0 收回 */
  private step(s: Shell, now: number, dt: number) {
    const comet = s.kind === 'comet', form = s.spec.k === KIND.FORM;
    if (s.st === 1 && comet && now >= s.t0) { this.startRise(s); if (s.hasFrom) { this.fireRise(s); s.st = 2; } else this.boom(s); }
    if (s.st === 1 && !comet && now >= s.t0 - s.rise) { if (s.hasFrom) { s.st = 2; this.startRise(s); this.fireRise(s); } else if (now >= s.t0) this.boom(s); }
    if (s.st === 2 && now >= s.t0 + (comet ? s.rise : 0)) this.boom(s);
    if (!s.st) return; if (s.st < 3 && !s.form && form && s.t0 - now < 4) this.form(s); if (s.form) this.bank.touch(s.form); if (s.st >= 2) this.light(s); else s.lum = 0;
    if (s.ris) { const u = (now - (s.t0 - s.rise)) / s.rise; if (u > (s.kind === 'palm' ? TRUNK.end : RISER.end)) { this.drop(s.ris); s.ris = null; } else s.ris.u.uTG.value.x = u; }
    if (comet) { const u = (now - s.t0) / s.rise; if (s.main) s.main.u.uTG.value.x = u; if (u > s.spec.end) this.free(s); return; }
    if (s.st < 3) return; const t = (now - s.t0) / s.T, by = s.bye < 0 ? 1 : 1 - (now - s.bye) / 0.7; if (t > s.spec.end || by <= 0) { this.free(s); return; }
    if (s.wait && !s.form!.job) { s.wait = false; s.late = now; if (!this.stars(s)) { this.free(s); return; } }
    if (s.late >= 0 || by < 1) { const k = s.gain * by * (s.late < 0 ? 1 : smooth(0, 0.12, now - s.late)); s.lum *= by; if (s.main) s.main.u.uTG.value.y = k; if (s.glit) s.glit.u.uTG.value.y = k; }
    if (s.main) s.main.u.uTG.value.x = t; if (s.glit) s.glit.u.uTG.value.x = t; if (form || s.spec.k === KIND.HEART) this.orient(s, this.cut, dt);
  }
  /** 有人按住不放一直连发时，带子快用完了就让最老的几朵先慢慢淡掉，免得到时候整朵突然消失 */
  private makeRoom(now: number) {
    let n = RIBS[this.q]; for (const l of this.rib) if (l.busy) n--; if (n > 5) return;
    let d: Shell | null = null, w = 0.9; for (const x of this.shells) { if (x.st !== 3 || !x.main || x.spec.k === KIND.FORM) continue; if (x.bye >= 0) { n++; continue; } const left = 1 - (now - x.t0) / (x.T * x.spec.end); if (left < w) { w = left; d = x; } } if (d && n <= 5) d.bye = now;
  }
  private fireRise(s: Shell) { if (s.silent || !this.onRise) return; const e = this.er; e.from[0] = s.from.x; e.from[1] = s.from.y; e.from[2] = s.from.z; e.to[0] = s.pos.x; e.to[1] = s.pos.y; e.to[2] = s.pos.z; e.rise = s.rise; e.size = s.size; this.onRise(e); }

  /** 对镜头附近影响最大的 4 朵。减掉第 5 名的强度，进出名单时不会跳 */
  private pickLights() {
    const W = this.lw, I = this.li, S = this.shells, X = this.extra; W.fill(0); I.fill(-1); const c = this.cam;
    for (let i = 0; i < S.length + X.length; i++) {
      let w: number, r: number, d: number; if (i < S.length) { const s = S[i]; if (s.st < 2 || s.lum <= 0.002) continue; r = s.size * 2.6; d = len(s.lx - c.x, s.ly - c.y, s.lz - c.z); w = s.lum; } else { const x = X[i - S.length]; if (!x.on) continue; r = 1 / x.pos.w; d = len(x.pos.x - c.x, x.pos.y - c.y, x.pos.z - c.z); w = Math.max(x.col.x, x.col.y, x.col.z); }
      w /= 1 + (d * d) / (r * r) * 0.35; if (w <= W[NL]) continue; let k = NL; while (k > 0 && W[k - 1] < w) { W[k] = W[k - 1]; I[k] = I[k - 1]; k--; } W[k] = w; I[k] = i;
    }
    for (let k = 0; k < NL; k++) { const p = this.lights.pos[k], q = this.lights.col[k], i = I[k]; if (i < 0) { p.set(0, 1e4, 0, 1); q.set(0, 0, 0); continue; } const f = 1 - W[NL] / W[k]; if (i < S.length) { const s = S[i]; p.set(s.lx, s.ly, s.lz, 1 / (s.size * 2.6)); q.set(s.lr, s.lg, s.lb).multiplyScalar(s.lum * f); } else { const x = X[i - S.length]; p.copy(x.pos); q.copy(x.col).multiplyScalar(f); } }
  }
  private updFlash(now: number) {
    const a = this.flash, [P, K] = this.fl.a, p = P.array as Float32Array, c = K.array as Float32Array; let n = 0;
    for (let i = 0; i < NFL; i++) { const o = i * 12; if (a[o + 7] <= 0) continue; const t = (now - a[o + 8]) / a[o + 9]; if (t < 0) continue; if (t > 7) { a[o + 7] = 0; continue; } const I = a[o + 7] * Math.exp(-t * 1.1) * (1 - t / 7), j = n++ * 4; p[j] = a[o]; p[j + 1] = a[o + 1]; p[j + 2] = a[o + 2]; p[j + 3] = a[o + 3] * (0.55 + 0.45 * sat(t * 0.8)); c[j] = a[o + 4] * I; c[j + 1] = a[o + 5] * I; c[j + 2] = a[o + 6] * I; c[j + 3] = 1 + t * 0.5; }
    this.fl.g.instanceCount = this.warm < 4 ? Math.max(1, n) : n; this.fl.mesh.visible = n > 0 || this.warm < 4; if (n) { P.needsUpdate = true; K.needsUpdate = true; }
  }
  private updSmoke(now: number) {
    const a = this.smoke, [P, K, D] = this.sm.a, p = P.array as Float32Array, c = K.array as Float32Array, d = D.array as Float32Array, S = this.shells, X = this.extra, few = Math.min(1, 30 / Math.max(1, this.puffs)); let n = 0; // 烟团多了各自让一让，单团亮度也封顶：花再多，烟也只是淡淡一层
    for (let i = 0; i < NSM; i++) {
      const o = i * 16; if (a[o + 6] <= 0) continue; const age = now - a[o + 4], u = age / a[o + 5]; if (u < 0) continue; if (u >= 1) { a[o + 6] = 0; continue; } const T = a[o + 12], sz = a[o + 11], t = age / T, x = a[o] + this.wind.x * sz * t * 1.3, y = a[o + 1] + sz * 0.05 * t, z = a[o + 2] + this.wind.z * sz * t * 1.3; let r = 0.0035, g = 0.0045, b = 0.01;
      for (let k = 0; k < S.length; k++) { const s = S[k]; if (s.st !== 3 || s.lum < 0.01) continue; const dx = s.lx - x, dy = s.ly - y, dz = s.lz - z, f = s.lum / (1 + (dx * dx + dy * dy + dz * dz) / (s.size * s.size * 0.8)) * 0.055; r += s.lr * f; g += s.lg * f; b += s.lb * f; }
      for (let k = 0; k < X.length; k++) { const e = X[k]; if (!e.on) continue; const dx = e.pos.x - x, dy = e.pos.y - y, dz = e.pos.z - z, f = 0.05 / (1 + (dx * dx + dy * dy + dz * dz) * e.pos.w * e.pos.w * 6); r += e.col.x * f; g += e.col.y * f; b += e.col.z * f; }
      const m = Math.max(r, g, b) / 0.24, w = few / Math.sqrt(1 + m * m); r *= w; g *= w; b *= w;
      const j = n++ * 4; p[j] = x; p[j + 1] = y; p[j + 2] = z; p[j + 3] = a[o + 3] * (0.35 + 0.65 * (1 - Math.exp(-t * 7)) + 0.22 * t); c[j] = r; c[j + 1] = g; c[j + 2] = b; c[j + 3] = a[o + 6] * smooth(0, 0.05, u) * Math.pow(1 - u, 1.4); d[j] = a[o + 7] + a[o + 10] * t; d[j + 1] = a[o + 8]; d[j + 2] = a[o + 9]; d[j + 3] = t * 0.035;
    }
    this.puffs = n; this.sm.g.instanceCount = this.warm < 4 ? Math.max(1, n) : n; this.sm.mesh.visible = n > 0 || this.warm < 4; if (n) { P.needsUpdate = true; K.needsUpdate = true; D.needsUpdate = true; }
  }
  dispose() { for (const m of [...this.rib, ...this.spr, this.sm, this.fl]) (m.mesh.material as THREE.Material).dispose(); for (const g of [...this.geos, this.quad, this.sm.g, this.fl.g]) g.dispose(); ((this.sm.mesh.material as THREE.RawShaderMaterial).uniforms.uNoise.value as THREE.Texture).dispose(); this.bank.dispose(); }
}
const fract = (x: number) => x - Math.floor(x), len = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
/** 平滑的 0~1 抖动 */ const hash = (k: number, s: number) => fract(Math.sin(k * 91.7 + (s % 997)) * 4375.5), flick = (x: number, s: number) => { const i = Math.floor(x), a = hash(i, s); return a + (hash(i + 1, s) - a) * smooth(0, 1, x - i); };
/** 可平铺的烟噪声，两路不同的分形 */
function noiseTex() {
  const N = 128, d = new Uint8Array(N * N * 4), r = new Rng(9), lay = (f: number) => { const g = new Float32Array(f * f); for (let i = 0; i < f * f; i++) g[i] = r.next(); return (x: number, y: number) => { const u = (x / N) * f, v = (y / N) * f, a = Math.floor(u), b = Math.floor(v), s = smooth(0, 1, u - a), t = smooth(0, 1, v - b), at = (i: number, j: number) => g[(j % f) * f + (i % f)]; return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t; }; };
  const oct = () => [4, 8, 16, 32, 64].map(lay), A = oct(), B = oct(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, b = 0, w = 0.5; for (let k = 0; k < 5; k++) { a += A[k](x, y) * w; b += B[k](x, y) * w; w *= 0.55; } const o = (y * N + x) * 4; d[o] = clamp((a - 0.12) * 330, 0, 255); d[o + 1] = clamp((b - 0.12) * 330, 0, 255); d[o + 2] = 128; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
