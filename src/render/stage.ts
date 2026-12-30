/** 舞台：把所有画面部件攒在一起，负责一帧的绘制顺序 */
import * as THREE from 'three';
import { clamp, damp, smooth, lerp } from '../core/math';
import { CATALOG } from '../level/catalog';
import { World } from '../level/world';
import type { FireworksLike, HeroLike } from '../contracts';
import { gravity, Sim, vmax } from '../game/sim';
import { Assets } from './assets';
import { YarnBall } from './ball';
import { Env } from './env';
import { LampMaps, Shadow } from './light';
import { Particles } from './particles';
import { Post } from './post';
import { Props } from './props';
import { Rig } from './rig';
import { NFW, U } from './shared';
import { tune } from './tune';
import { CloudSea } from './clouds';
import { Flame } from './flame';
import { Jelly } from './jelly';
import { Lasso } from './lasso';
import { Thread } from './thread';

export type Quality = 0 | 1 | 2;
/** 自动降分辨率的几档 */ const SCALES = [0.5, 0.58, 0.67, 0.78, 0.89, 1];
const QA = [0, 0, 0, 1];
const GOV = () => ({ f: [] as number[], t: 0, js: 0, i: SCALES.length - 1, good: 0, was: 0, flat: 0, hold: 0, q0: -1, long: false, back: 0, /** 屏幕自己锁在这个帧间隔 */ lock: 0, /** 确认跑得动的最高档 */ ok: -1, /** 最高只许升到 */ cap: SCALES.length - 1 });
export class Stage {
  r: THREE.WebGLRenderer; post: Post; rig = new Rig(); assets: Assets; props!: Props; env!: Env; ball!: YarnBall; thread!: Thread; shadow!: Shadow; lamps!: LampMaps; parts!: Particles; world!: World; fx = new THREE.Scene(); lasso = new Lasso(); /** 球的弹性 */ jelly = new Jelly(); /** 球落在多高的地方（不算颠簸） */ private gy = 0; q: Quality;
  hero: HeroLike | null = null; fw: FireworksLike | null = null; time = 0; px = 720; scale = 1; glowT = 0; ballVis = 1; snowAmt = 0.8; fwGain = 1; res = { w: 0, h: 0 }; private out = { w: 0, h: 0 }; bq = new THREE.Quaternion(); bpos = new THREE.Vector3(); bR = 0.028; fixedNear = 0; autoScale = true; shadowFar = 9; fogMul = 1;
  /** 画面以谁为中心、多大尺度：平时是球；演出时由导演改（影子、雾、飘雪、色调都跟着它） */
  view = { on: false, x: 0, y: 0, z: 0, R: 1 };
  /** 线的末端：null = 连在球底 */ tail: { x: number; y: number; z: number; R: number } | null = null;
  /** 额外的发光大物件（火花羊等） */ extras: THREE.Object3D[] = [];
  constructor(public canvas: HTMLCanvasElement, q: Quality) {
    this.q = q; this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); const r = this.r; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false; r.debug.checkShaderErrors = !!import.meta.env.DEV; r.setPixelRatio(1); r.sortObjects = true;
    // Windows 和苹果的底层都拿三角形的第一个顶点当“平”变量，WebGL 默认要最后一个，浏览器得额外模拟；说明一声就省下来了
    { const pv = (r.getContext() as WebGL2RenderingContext).getExtension('WEBGL_provoking_vertex') as { FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL(m: number): void } | null; if (typeof pv?.provokingVertexWEBGL === 'function') pv.provokingVertexWEBGL(pv.FIRST_VERTEX_CONVENTION_WEBGL); }
    this.assets = new Assets(r); this.post = new Post(r); this.applyQ();
  }
  private applyQ() { this.post.samples = Math.min(tune.msaa, this.q === 2 ? 4 : this.q === 1 ? 2 : 0); this.post.useDof = tune.dof && this.q > 0; this.post.levels = this.q > 0 ? 6 : 5; }
  setQuality(q: Quality) { this.q = q; this.applyQ(); this.fw?.setQuality(q); if (this.props) this.lod(); }
  private lod() { this.props.lodPx = [170, 110, 74][this.q]; this.props.lean = this.q === 0; }
  async load(on: (p: number) => void) { await this.assets.load(Math.min(tune.cell, this.q === 0 ? 256 : this.q === 1 ? 384 : 512), on); U.uAtlas.value = this.assets.atlas; U.uWool.value = this.assets.tex.wool; this.env = new Env(this.assets); this.env.scene.add(this.clouds.mesh); this.ball = new YarnBall(this.q); this.thread = new Thread(); this.shadow = new Shadow(Math.min(tune.shadow, this.q === 2 ? 2048 : 1024)); this.parts = new Particles(this.q === 0 ? 900 : 2600, this.q === 0 ? 350 : 1100); this.fx.add(this.parts.group, this.flame.mesh, this.lasso.group); this.fx.matrixWorldAutoUpdate = true; }
  /** 把一批物件用到的着色器交给显卡驱动并行编译，编完才返回；期间画面照常动 */
  async precompile(objs: THREE.Object3D[], passes = false) {
    const seen = new Set<THREE.Material>(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    const add = (m: THREE.Material) => { seen.add(m); };
    for (const o of objs) o.traverse((x) => { const m = (x as THREE.Mesh).material; if (m) (Array.isArray(m) ? m : [m]).forEach(add); }); if (passes) for (const v of Object.values(this.post)) if (v && (v as { m?: unknown }).m instanceof THREE.RawShaderMaterial) add((v as unknown as { m: THREE.Material }).m);
    const l = [...seen]; for (let i = 0; i < l.length; i += tune.batch) { const S = new THREE.Scene(); for (const m of l.slice(i, i + tune.batch)) S.add(new THREE.Mesh(g, m)); await this.r.compileAsync(S, this.rig.cam); }
  }
  /** 固定机位前面挡镜头的树、牌子先收起来：(x,z) 看向 (lx,lz)，近处 far 米、张角内、比 low 高的 */
  clearView(x: number, z: number, lx: number, lz: number, far: number, low: number) { const w = this.world, H = this.props.hide, d = Math.hypot(lx - x, lz - z), fx = (lx - x) / d, fz = (lz - z) / d; H.clear(); H.add(0); for (let i = 0; i < w.n; i++) { if (!w.ST[i] || w.Y[i] + w.H[i] < low) continue; const ax = w.X[i] - x, az = w.Z[i] - z, t = ax * fx + az * fz, l = Math.abs(ax * fz - az * fx); if ((t > -w.BR[i] - 4 && t < far && l < 12 + w.BR[i] + Math.max(0, t) * 1.25) || (CATALOG[w.T[i]].id === 'sheep_cloud' && t > 0 && t < 260)) H.add(i); } }
  /** 从街上仰头看天：正前方高过视线的树、牌子也收起来（接着上一回的收，不清掉） */
  clearSky(x: number, y: number, z: number, lx: number, lz: number) { const w = this.world, H = this.props.hide, d = Math.hypot(lx - x, lz - z), fx = (lx - x) / d, fz = (lz - z) / d; for (let i = 0; i < w.n; i++) { if (!w.ST[i]) continue; const ax = w.X[i] - x, az = w.Z[i] - z, t = ax * fx + az * fz, l = Math.abs(ax * fz - az * fx), r = w.BR[i]; if (t > -r - 1 && t < 70 && l < 0.6 + r + Math.max(0, t) * 0.4 && w.Y[i] + w.H[i] > y + Math.max(0, t) * 0.26) H.add(i); } }
  /** 冰面倒影：烟花沿 y=0 镜像，画到一张小图上，地面着色器按屏幕位置取 */
  /** 挡镜头的东西要不要变透明（标题页不要） */ xray = 1;
  reflect = 0; private rrt: THREE.WebGLRenderTarget | null = null; private rcam = new THREE.PerspectiveCamera();
  private drawReflect(cam: THREE.PerspectiveCamera) {
    const u = this.env.gU, k = tune.mirror && this.q > 0 && this.fw ? this.reflect : 0; u.uRefl.value = k; if (k <= 0) return; const w = Math.max(2, Math.round(this.res.w / 3)), h = Math.max(2, Math.round(this.res.h / 3)), r = this.r;
    if (!this.rrt) { this.rrt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); u.tRefl.value = this.rrt.texture; } else if (this.rrt.width !== w || this.rrt.height !== h) this.rrt.setSize(w, h);
    const c = this.rcam, S = new THREE.Matrix4().makeScale(1, -1, 1); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; cam.updateMatrixWorld(); // 冰面粗糙，倒影会顺着视线拉长、往地平线收：把地平线以下的竖向压到 1/3，高处的花也映得进来
    const E = cam.matrixWorld.elements, hl = Math.hypot(E[8], E[10]) || 1, hz = new THREE.Vector4(-E[8] / hl, 0, -E[10] / hl, 0).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix), yh = hz.y / hz.w, K = 3.1;
    c.projectionMatrix.copy(cam.projectionMatrix); const pe = c.projectionMatrix.elements; for (let j = 0; j < 4; j++) pe[j * 4 + 1] = pe[j * 4 + 1] / K + (yh - yh / K) * pe[j * 4 + 3]; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.matrixWorld.multiplyMatrices(S, cam.matrixWorld); c.matrixWorldInverse.copy(cam.matrixWorldInverse).multiply(S); u.uInv.value.set(1 / this.res.w, 1 / this.res.h);
    r.setRenderTarget(this.rrt); r.setClearColor(0, 0); r.clear(true, false, false); r.render(this.fwScene, c);
  }
  /** 主场景全部材质 */
  warm() { return this.precompile([this.props.scene, this.props.shadow, this.env.scene, this.env.table, this.env.susan, this.env.tableDepth, this.ball.group, this.ball.shadow, this.thread.mesh, this.thread.shade, this.fx, ...(this.hero ? [this.hero.group] : [])], true); }
  reset(world: World) { this.world = world; if (this.props) { this.props.rebind(world); this.lamps.rebind(world); } else { this.props = new Props(world, this.assets.geo); this.props.hide.add(0); this.lamps = new LampMaps(world, this.q); } this.lod(); this.view.on = false; this.jelly.reset(); this.wv = null; this.rumble = 0; this.clouds.mesh.visible = false; this.env.skyU.uWarm.value = this.env.skyU.uDim.value = 1; this.props.hide.clear(); this.props.hide.add(0); this.candleK = 1; this.reflect = 0; this.thread.mesh.visible = true; this.hot = this.gild = 0; this.tail = null; this.ballVis = 1; this.lamps.warm = 1; this.props.glow = 1; this.thread.u.uBurn.value = -1; this.thread.u.uBurnA.value = 0; this.thread.u.uMin.value = 1; this.thread.u.uMaxR.value = 1e9; this.thread.u.uGlowW.value = 1; this.thread.u.uHotK.value = 0; this.lasso.clear(); this.thread.resend(); this.env.track.size = 0; for (let i = 0; i < 3; i++) this.lamps.update(this.r, 1, true); this.glowT = 0; }
  /** 画布大小只跟窗口和画质走；自动降分辨率只动内部缓冲，因为改画布会卡一下 */
  resize(w: number, h: number, dpr: number) {
    if (w < 16 || h < 16) { w = 320; h = 180; } // 在没展开的面板里加载，尺寸是 0，先按小图起着，展开了会再来
    const k = Math.min(dpr, this.q === 2 ? 2 : this.q === 1 ? 1.5 : 1.15), ev = (v: number) => Math.max(2, Math.round(v)) & ~1, C = this.out, cw = ev(w * k), ch = ev(h * k); this.rig.aspect = w / h;
    if (cw !== C.w || ch !== C.h) { C.w = cw; C.h = ch; this.r.setSize(cw, ch, false); }
    const W = ev(cw * this.scale), H = ev(ch * this.scale); if (W !== this.res.w || H !== this.res.h) { this.res = { w: W, h: H }; this.px = H; }
  }
  /** 帧率不够先降分辨率；降了没用说明瓶颈不在像素，升回去改降画质；画质也到底、脚本又不忙，多半是屏幕自己锁了帧率，就别再动了。够快了再慢慢升回来。
   *  dt 帧间隔，js 这一帧脚本用了多久（秒） */
  adapt(dt: number, js: number) {
    const G = this.gov, long = dt > 0.09, skip = long && !G.long; G.long = long; if (!this.autoScale || skip) return; // 偶尔一帧很长不算数（切回标签页、加载），连着长才是真慢
    dt = Math.min(dt, 2); G.f.push(dt); G.js += js; G.t += dt; if (G.t < 1.2) return;
    const f = G.f.sort((a, b) => a - b), n = Math.max(1, Math.floor(f.length * 0.9)); let a = 0; for (let i = 0; i < n; i++) a += f[i] / n; const busy = G.js / f.length / a; G.f = []; G.t = G.js = 0; if (G.hold > 0) { G.hold--; return; }
    const set = (i: number) => { G.i = clamp(i, 0, SCALES.length - 1); this.scale = SCALES[G.i]; }, top = SCALES.length - 1;
    const drop = (i: number) => { if (G.q0 < 0) G.q0 = this.q; this.setQuality((this.q - 1) as Quality); set(i); G.was = G.flat = 0; G.ok = -1; G.cap = top; }, can = this.autoQ && this.q > 0;
    if (G.back) { if (a > G.back * 1.08) { set(0); G.hold = 1e9; } else G.lock = a; G.back = 0; return; } // 刚把分辨率升回去试过：更慢了就退回最低，不再折腾；没变慢就是屏幕自己锁了帧率
    if (G.lock && a < G.lock * 0.9) { G.lock = 0; return; } const slow = G.lock * 1.08 || 1 / 47, fast = G.lock * 1.08 || 1 / 57; // 锁帧的屏幕按它自己的节拍算快慢
    if (a > slow) {
      G.good = 0; if (a > 1 / 18 && can) { drop(2); return; } // 差得太远，不一步步试了
      if (G.ok >= 0 && G.ok < G.i) { G.cap = G.ok; set(G.ok); return; } // 是刚升上来才慢的：退回上一档，记住别再升
      G.ok = -1; G.flat = G.was && a > G.was * 0.95 ? G.flat + 1 : 0; const stuck = G.flat >= 2;
      if (stuck || G.i === 0) { if (can && !(stuck && busy < 0.35 && G.q0 < 0)) drop(stuck ? top : top - 2); else if (stuck) { G.back = a; set(top); G.was = G.flat = 0; } }
      else { G.was = a; const want = this.scale * clamp(Math.sqrt((G.lock || 1 / 58) / a), 0.6, 0.93); let i = G.i - 1; while (i > 0 && SCALES[i] > want) i--; set(i); }
    } else { G.was = G.flat = 0; if (a < fast) { G.ok = Math.max(G.ok, G.i); if (++G.good >= 40) G.cap = top; if (G.i < G.cap && G.good >= 2) { G.good = 0; set(G.i + 1); } } }
  }
  private gov = GOV();
  /** 玩家改了画质：自动调节从头来 */
  fresh() { this.gov = GOV(); this.scale = 1; }
  /** 玩家没手动选画质时，允许自动降档 */ autoQ = true;
  /** 球、小羊和灯光的每帧状态。alpha 是模拟步之间的插值 */
  sync(dt: number, sim: Sim, p: { x: number; y: number; z: number }, q: THREE.Quaternion) {
    this.time += dt; U.uTime.value = this.time; const R = (this.bR = damp(this.bR, sim.R, 14, dt)); this.bq.copy(q); const J = this.jelly; J.update(dt, sim.grounded && !this.view.on, this.view.on ? 0 : sim.vy / Math.sqrt(6 * gravity(sim.R) * sim.R), R, (gravity(R) / R) * 1.3); { /* 粘着的大件转到底下：咚 */ const v = Math.hypot(sim.vx, sim.vz) || 1, a = this.props.beats.update(dt, this.bq.toArray(QA), sim.vx / v, sim.vz / v, sim.grounded && sim.running && !this.view.on && sim.dashT <= 0 && sim.topK <= 0 && v > vmax(sim.R) * 0.25, J); if (a) this.props.press(a, R); } this.gy = p.y - sim.R; U.uPick.value = Props.code(sim.R * sim.ratio) - 1; const jk = R * J.k; this.bpos.set(p.x + J.x * jk, p.y + (R - sim.R) + J.lift * R + J.y * jk, p.z + J.z * jk); this.ripple(dt);
    if (this.ballVis > 0.01) (U.uBall.value as THREE.Vector4).set(this.bpos.x, this.bpos.y, this.bpos.z, R); else (U.uBall.value as THREE.Vector4).set(0, -9e4, 0, 1); let g = 0; const c = [0, 0, 0]; for (const a of this.props.att) { const L = CATALOG[a.t].light; if (!L) continue; const k = Math.min(0.3, (a.big / R) * (a.big / R) * 1.3); g += k; c[0] += L[0] * k; c[1] += L[1] * k; c[2] += L[2] * k; } const gg = Math.min(1, g); this.glowT = damp(this.glowT, gg, 2, dt); const G = U.uGlow.value as THREE.Vector4; if (g > 0) G.set(c[0] / g, c[1] / g, c[2] / g, 0); G.w = this.glowT * 1.5; const H = this.hot; U.uHot.value.set(5.4, lerp(1.05, 2.3, this.gild), lerp(0.1, 0.42, this.gild)).multiplyScalar(H); if (H > 0) { G.set(lerp(G.x, 1, Math.min(1, H)), lerp(G.y, 0.4, Math.min(1, H)), lerp(G.z, 0.1, Math.min(1, H)), G.w + H * 4.5); }
  }
  /** 砸出来的一圈波：从 (x,z) 推到 r 米远 */
  wave(x: number, z: number, r: number, R: number, p: number) { this.wv = { t: 0, r, R, h: 0.34 * (0.5 + p) }; U.uWave.value.set(x, z, 0, 0); U.uWaveW.value = R * 0.9; U.uWaveB.value = 0.3; }
  /** 粘着的大件咯噔一下砸在地上：跟前滚得走的都蹦一蹦，滚不走的不动 */ beat(p: number) { if (this.wv) return; const B = this.bpos, R = this.bR; this.wv = { t: 0, r: R * (3 + 3 * p), R, h: 0.1 + 0.2 * p }; U.uWave.value.set(B.x, B.z, 0, 0); U.uWaveW.value = R * 0.8; U.uWaveB.value = 0; }
  private wv: { t: number; r: number; R: number; h: number } | null = null; /** 球滚过去地有多颤：0~1 */ rumble = 0;
  private ripple(dt: number) {
    const W = this.wv, u = U.uWave.value, m = U.uRum.value, B = this.bpos, R = this.bR; if (W) { W.t += dt; const q = R * 0.8 + W.t * W.R * 21, k = 1 - q / (W.r * 1.25); u.z = q; u.w = k > 0 ? W.R * W.h * Math.sqrt(k) : 0; if (k <= 0) this.wv = null; } else u.w = 0; m.set(B.x, B.z, this.view.on ? 0 : R * 0.045 * this.rumble, 1 / (R * R * 5)); /* 终场不颤，不然蜡烛会自己蹦 */
  }
  /** 光线随尺度变化：桌边是暖的烛光，越往外越是冷蓝的夜 */
  mood = { key: [[1.0, 0.68, 0.42], [0.82, 0.62, 0.48], [0.46, 0.44, 0.54], [0.2, 0.25, 0.46]], sky: [[0.075, 0.1, 0.27], [0.068, 0.092, 0.26], [0.055, 0.076, 0.225], [0.042, 0.058, 0.185]], gnd: [[0.12, 0.05, 0.05], [0.08, 0.05, 0.065], [0.06, 0.042, 0.055], [0.03, 0.03, 0.06]], k: 1 };
  private palette(R: number) { const l = Math.log10(R / 0.03), t = clamp(l / 0.95, 0, 2.999), i = Math.floor(t), f = t - i, m = (a: number[][], o: THREE.Color, k = 1) => o.setRGB(...(a[i].map((v, c) => (v + (a[Math.min(3, i + 1)][c] - v) * f) * k) as [number, number, number])); m(this.mood.key, U.uKeyCol.value, this.mood.k); m(this.mood.sky, U.uSkyCol.value, this.mood.k); m(this.mood.gnd, U.uGndCol.value, this.mood.k); }
  render(dt: number, sim: Sim, o: { moved?: number[]; hop?: Float32Array | null } = {}) {
    const r = this.r, rig = this.rig, cam = rig.cam, R = this.bR, B = this.bpos, V = this.view.on ? this.view : { x: B.x, y: B.y, z: B.z, R }; r.info.reset(); this.palette(V.R); U.uXray.value = this.view.on ? 0 : this.xray; U.uFill.value.set(0.34, 0.27, 0.25).multiplyScalar(smooth(0.1, 0.8, R) * this.fill);
    U.uFogDen.value = this.fogMul / clamp(24 + V.R * 300, 24, 1500); if (this.fw) { this.fw.update(dt, cam); for (let i = 0; i < NFW; i++) { (U.uFwPos.value[i] as THREE.Vector4).copy(this.fw.lights.pos[i]); (U.uFwCol.value[i] as THREE.Vector3).copy(this.fw.lights.col[i]).multiplyScalar(this.fwGain); } }
    this.props.moved = o.moved ?? []; const tableOn = this.world.ST[0] === 1; this.env.table.visible = this.env.susan.visible = tableOn;
    if (this.candleK < 1 && this.candle >= 0) { const w = this.world, i = this.candle; this.props.hide.add(i); if (w.ST[i]) this.props.extra.push({ t: w.T[i], x: w.X[i], y: w.Y[i], z: w.Z[i], yaw: 0.6, sc: w.SC[i], sy: this.candleK, sx: 1.05 }); }
    this.props.showAtt = this.ballVis > 0.01; this.props.update(dt, cam, { x: B.x, y: B.y, z: B.z, R, q: this.bq, vx: V.x, vy: V.y, vz: V.z, vR: V.R, J: this.jelly }, this.res.h, gravity(R), o.hop ?? null); this.ball.group.visible = this.ball.shadow.visible = this.ballVis > 0.01; this.ball.update(B.x, B.y, B.z, R, this.bq, this.jelly, this.props.att.length); this.env.skyU.uStitch.value = (1 - smooth(0.12, 0.4, this.post.look.aperture)) * (this.view.on ? 0.4 : 1); this.env.update(cam, sim.susanA);
    if (this.env.track) this.env.updTrack(r, B.x, B.z, R, sim.grounded && this.gy < 0.06, sim.path);
    this.thread.u.uPx.value = Math.tan((cam.fov * Math.PI) / 360) / this.res.h * 1.15; { const T = this.tail ?? { x: B.x, y: this.view.on ? B.y - R * 0.999 : this.gy + R * 0.001, z: B.z, R }; this.thread.update(r, sim.path, T.x, T.y, T.z, T.R, sim.knots, sim.burnt); const u = this.thread.u; u.uHotI.value = sim.hot; u.uHotK.value = this.view.on ? 0 : damp(u.uHotK.value, sim.running ? 1 : 0, 3, dt); /* 终场要一下归零：引线全靠它才看得见 */ u.uLp.value.z = Math.max(0, u.uLp.value.z - dt * 1.5); this.lasso.update(dt, B.x, B.y, B.z, R); } this.lamps.update(r, dt);
    this.parts.update(dt, cam.position, clamp(V.R * 14, 0.5, 90), clamp(V.R * 0.02, 0.0006, 0.11), this.snowAmt * smooth(-0.5, 0.4, 1), Math.tan((cam.fov * Math.PI) / 360) / this.res.h);
    { const w = this.world; if (this.candle < 0) this.candle = w.T.indexOf(CATALOG.findIndex((d) => d.id === 'candle')); const i = this.candle, h = w.H[i] * this.candleK; this.flame.mesh.visible = w.ST[i] === 1; this.flame.set(w.X[i], w.Y[i] + h * 0.965, w.Z[i], w.H[i] * 0.3); }
    // 影子
    this.shadow.update(V.x, V.y - V.R * 0.5, V.z, Math.max(V.R, 0.03), this.shadowFar); this.props.shadow.updateMatrixWorld(); const extra: THREE.Scene[] = [this.shScene]; this.shScene.clear(); this.shScene.add(this.ball.shadow); if (tableOn) this.shScene.add(this.env.tableDepth); if (this.hero) { this.hero.shadow(true); this.shScene.add(this.hero.group); } this.shadow.render(r, [this.props.shadow, ...extra]); if (this.hero) { this.hero.shadow(false); this.main.add(this.hero.group); }
    if (this.fw) { if (this.fw.group.parent !== this.fwScene) this.fwScene.add(this.fw.group); for (const e of this.extras) if (e.parent !== this.fwScene) this.fwScene.add(e); } this.drawReflect(cam);
    // 主画面
    this.post.resize(this.res.w, this.res.h); r.setRenderTarget(this.post.hdr); r.setClearColor(0x05070f, 1); r.clear(true, true, false); const m = this.main; if (!m.userData.on) { m.userData.on = true; m.add(this.ball.group, this.thread.mesh); }
    // 全挂在一个根下一次画完：每 render 一次就要做一遍抗锯齿解析。先后靠 renderOrder（线影 12、火苗 30、纸屑飘雪 40、烟花 50）
    const A = this.all; if (!A.children.length) { A.matrixWorldAutoUpdate = false; this.aoScene.add(this.thread.shade); A.add(this.props.scene, m, this.env.scene, this.aoScene, this.fx, this.fwScene); } for (const c of A.children) if (c.matrixWorldAutoUpdate) c.updateMatrixWorld(); r.render(A, cam);
    this.post.render(cam, this.time, null);
  }
  /** 球烧得多烫：0 平时，1 从里往外发光；烧成金的几成 */ hot = 0; gild = 0;
  /** 球身补光 */ fill = 1;
  /** 蜡烛还剩多高：守到天亮时只剩一小截 */ candleK = 1;
  flame = new Flame(); clouds = new CloudSea(); private candle = -1;
  main = new THREE.Scene(); private all = new THREE.Scene(); private aoScene = new THREE.Scene(); private shScene = new THREE.Scene(); private fwScene = new THREE.Scene();
}
