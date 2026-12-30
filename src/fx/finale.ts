/** 零点：火沿着你走过的整条路烧回来 → 升空 → 寂静 → 炸开 → 全城 → 写字 → 火花大羊 → 小未睡着。
 *  时钟跟着终场曲走，所有爆点提前“升空时间”发射，爆在拍子上。 */
import * as THREE from 'three';
import type { App } from '../app';
import type { BurstOpt, HeroState, Mood, ShellKind, V3 } from '../contracts';
import { Rng, TAU, clamp, damp, easeInOut, lerp, smooth } from '../core/math';
import { KNOCK } from '../game/knock';
import { SAY, SAYS, lines } from '../game/luck';
import { CATALOG, idx } from '../level/catalog';
import { groundHeight } from '../level/world';
import { PT } from '../render/particles';
import { U } from '../render/shared';
import { BIG, C, fitText } from './show';
/** 终场曲的关键时刻（秒） */
export interface Cues { silence: number; boom: number; breath: number; climax: number; last: number; end: number }
export const CUES: Cues = { silence: 16, boom: 18, breath: 40, climax: 52, last: 66, end: 72 };
interface Pose { p: V3; l: V3; fov: number }
interface Shot { a: number; b: number; near: number; d: number; vR: number; cam: (u: number) => Pose }
const PRE = 4.8, LAUNCH = 2.0, CHARGE = 2.0, APEX: V3 = [66, 200, 66];
const m3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const GOLD = [1, 0.62, 0.16] as const;
/** 最后一击时，这些东西的轮廓认得出来 */ export const NICE = new Set(['peanut', 'dumpling', 'mahjong_fa', 'hongbao', 'candy_red', 'orange', 'coin', 'tanghulu', 'crab', 'teapot', 'hotpot', 'fish', 'chicken', 'lantern', 'hen', 'cat', 'dog', 'snowman', 'cabbage', 'bike', 'grandma', 'kid', 'table', 'gate', 'lion', 'drum', 'lamp_rabbit', 'lamp_fish', 'lamp_horse', 'lamp_dragon', 'car', 'bus', 'arch', 'stonelion', 'nian', 'shop', 'house', 'pagoda', 'ferris', 'tvtower', 'train', 'drumtower', 'citygate', 'temple', 'apartment', 'boat']);
/** 吉祥话写在当中，它的料围着字摆：[横屏, 竖屏, 横屏有小未在左边, 竖屏有小未在左边]，画面坐标 */
const RIM: [number, number][][] = [[[-0.7, 0.5], [0.7, 0.5], [-0.33, -0.06], [0.33, -0.06], [0, -0.1], [-0.66, -0.04], [0.66, -0.04]], [[-0.56, -0.17], [0.56, -0.17], [0, -0.2], [-0.32, -0.42], [0.32, -0.42]], [[0.72, 0.34], [0.52, -0.06], [0.2, -0.08], [-0.1, -0.1], [0.82, -0.04], [-0.42, 0.46], [0.36, -0.4]], [[0.6, 0.02], [0.62, -0.24], [0.18, -0.3], [0.6, -0.5], [-0.3, -0.52]]];
export class Finale {
  t = -PRE; on = false; after = false; shotD = 300; private q: { t: number; f: () => void }[] = []; private cue = { ...CUES }; private g = new Rng(20270206);
  private cx = 0; private cy = 0; private cz = 0; private ch = 0.1; private N = 1; private F = new THREE.Vector3(); private D = 1; private b0 = { x: 0, y: 0, z: 0, R: 1, yaw: 0 }; private ctr = new THREE.Vector3(); private full = 300; private shots: Shot[] = []; private flash = 0; private ed = 0; private vc = new THREE.PerspectiveCamera(); private lastMt = 0; private ign = false; private boomed = false; /** 收镜头的方向照球停稳的地方挑过了 */ private faced = false; private tint0 = new THREE.Color();
  constructor(private a: App) {}
  /** 曲子的重音 [时刻, 强度]：花就炸在这些点上 */ private hits: (readonly [number, number])[] = [];
  setCues(c: Partial<Cues>, hits: readonly (readonly [number, number])[] = []) { Object.assign(this.cue, c); this.hits = hits.slice(); }
  /** a~b 之间该放花的时刻：重音打底，空档按半拍补弱的 */
  private beats(a: number, b: number, gap = 0.5): (readonly [number, number])[] { const o = this.hits.filter((h) => h[0] >= a && h[0] < b), r: (readonly [number, number])[] = []; let t = a; for (const h of [...o, [b, 0] as const]) { while (h[0] - t > gap * 1.35) { t += gap; if (h[0] - t > gap * 0.4) r.push([t, 0.35]); } if (h[1] > 0) r.push(h); t = h[0]; } return r.sort((x, y) => x[0] - y[0]); }
  /** 路径上第 i 点（可带小数） */
  private pt(i: number, o = this.ctr.clone()) { const p = this.a.sim.path, n = p.length / 5 - 1, k = clamp(i, 0, n), a = Math.floor(k), b = Math.min(n, a + 1), f = k - a, A = a * 5, B = b * 5; o.set(lerp(p[A], p[B], f), lerp(p[A + 1], p[B + 1], f), lerp(p[A + 2], p[B + 2], f)); return { v: o, R: lerp(p[A + 3], p[B + 3], f) }; }
  start(from = -PRE) {
    const A = this.a, s = A.sim, w = A.world, st = A.st; this.on = true; this.after = this.faced = false; /* 着着火进的零点：球先凉下来，蓄力时再烧亮 */ st.hot = st.gild = 0; this.t = from; this.q = []; this.forms = []; this.ign = this.boomed = false; this.flash = 0; this.lastMt = 0; this.resync = 0; this.g = new Rng(20270206 + (A.night.seed % 9973) * 7 + s.picks); /* 滚得不一样，花也不一样 */
    const tc = idx('candle'); for (let i = 0; i < w.n; i++) if (w.T[i] === tc) { this.cx = w.X[i]; this.cy = w.Y[i]; this.cz = w.Z[i]; this.ch = w.H[i]; break; }
    const v = Math.hypot(s.vx, s.vz); this.b0 = { x: s.x, y: s.y, z: s.z, R: s.R, yaw: v > 0.01 ? Math.atan2(s.vx, s.vz) : st.rig.yaw }; this.b0.yaw = this.clearYaw(this.b0.yaw); s.running = false; s.vx = s.vz = s.inX = s.inZ = 0;
    const P = s.path; this.N = P.length / 5 - 1; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < P.length; i += 5) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
    this.ctr.set((x0 + x1) / 2, 0, (z0 + z1) / 2); this.full = Math.max(8, Math.hypot(x1 - x0, z1 - z0) * 0.5); this.F.set(this.cx, this.cy, this.cz); this.D = 0.6;
    st.tail = { x: s.x, y: s.y - s.R * 0.999, z: s.z, R: s.R }; st.fw?.clear(); st.view.on = true; (st.ball.mat.uniforms.uTint.value as THREE.Color).copy(this.tint0.set(0xd81f28)); A.world.ST[0] || st.thread.resend(); this.plan(); st.thread.u.uBurnA.value = 0.55;
  }
  /** 蓄力和升空的机位很低：转着圈找一个山和楼都不挡球、机位也不会埋进雪丘的方向 */
  private clearYaw(a0: number) {
    const w = this.a.world, B = this.b0, R = B.R, seg = [[0.74, R * 7.1, B.y + R * 1.25], [0.9, R * 7 + 3, R * 0.5 + 0.3]]; let best = a0, bs = 1e9;
    for (let k = 0; k < 12; k++) {
      const a = a0 + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6); let v = k * 0.05;
      for (const [off, d, h] of seg) {
        const ux = Math.sin(a + off), uz = Math.cos(a + off); v += clamp((groundHeight(B.x + ux * d, B.z + uz * d) + 1 - h) / (R * 0.5), 0, 1);
        for (let i = 0; i < w.n; i++) {
          if (!w.ST[i]) continue; const r = w.BR[i], ex = w.X[i] - B.x, ez = w.Z[i] - B.z, al = ex * ux + ez * uz; if (al < R * 0.5 - r || al > d + r) continue; const lat = Math.abs(ex * uz - ez * ux), lim = r * 0.85 + R * 0.35; if (lat > lim) continue;
          const top = w.Y[i] + w.H[i], ln = lerp(B.y, h, clamp(al / d, 0, 1)); if (top > ln - R * 0.4) v += Math.min(1, (top - ln + R * 0.4) / R) * (1 - (lat / lim) * 0.5);
        }
      }
      if (v < bs) { bs = v; best = a; }
    }
    return best;
  }
  /** 直接跳到结算画面 */
  skip() { if (!this.on || this.after) return; const A = this.a; A.st.fw?.clear(); A.au.fuse(false); this.q = []; this.t = this.cue.end + 3; this.boomed = true; A.st.hot = 0; A.st.clouds.mesh.visible = false; A.st.env.skyU.uWarm.value = 0.5; A.st.env.skyU.uDim.value = 0.6; A.st.thread.u.uMaxR.value = 1.4; A.st.ballVis = 0; A.st.thread.u.uBurn.value = this.N + 5; A.st.thread.u.uBurnA.value = 1; U.uFlash.value.set(0, 0, 0); A.ui.caption(null); A.st.lamps.warm = 1.5; A.st.lamps.all(); this.end(); }
  private end() { this.after = true; this.ed = 0.6; this.a.ui.skippable(false); this.a.showResult(); }
  tap(x: number, y: number) { if (!this.boomed) return; const A = this.a, g = A.show.g, cam = A.st.rig.cam, d = this.shotD * g.range(0.85, 1.1), H = d * Math.tan((cam.fov * Math.PI) / 360) * Math.min(1, cam.aspect), pos = A.show.screen(cam, x * 2 - 1, 1 - y * 2, d, 30), kind = g.pick(BIG); A.show.burst({ kind, pos, size: H * g.range(0.26, 0.4), colors: A.show.pal(kind), from: [pos[0], 1, pos[2]], rise: 0.45, density: 0.8, seed: g.int(1e6) }); }
  /** t 时刻爆开；要升空的提前发射 */
  private sh(t: number, o: BurstOpt) { if (o.kind === 'shape' || o.kind === 'text') this.forms.push(o); this.q.push({ t: t - (o.from ? o.rise ?? 1 : 0), f: () => this.a.show.burst({ seed: this.g.int(1e6), ...o }) }); }
  private forms: BurstOpt[] = []; /** 编排时的画幅；中途转屏要重排 */ private asp = 1; private resync = 0;
  private at(t: number, f: () => void) { this.q.push({ t, f }); }
  /** 在某个镜头的画面坐标里定位（按镜头中点的机位算），任何宽高比都不会放到画外 */
  private place(s: Shot, u: number, sx: number, sy: number, d = s.d, floor = 24): V3 { const c = this.vc, P = s.cam(u); c.position.set(...P.p); c.up.set(0, 1, 0); c.lookAt(...P.l); c.fov = this.a.st.rig.lens(P.fov); c.aspect = this.a.st.rig.aspect; c.updateProjectionMatrix(); c.updateMatrixWorld(); return this.a.show.screen(c, sx, sy, d, floor); }
  private half(s: Shot, d = s.d) { return d * Math.tan((this.a.st.rig.lens(s.cam(0.5).fov) * Math.PI) / 360) * Math.min(1, this.a.st.rig.aspect * 0.85); }
  /** 一发：画面坐标 + 相对画面半高的大小 */
  private one(s: Shot, t: number, sx: number, sy: number, k: number, o: Partial<BurstOpt> = {}, d = s.d) { const u = clamp((t - s.a) / (s.b - s.a), 0, 1), pos = this.place(s, u, sx, sy, d), H = this.half(s, d); if (o.kind === 'shape') Object.assign(o, this.a.show.flat(this.vc)); this.sh(t, { kind: 'peony', pos, size: H * k, colors: this.a.show.pal(o.kind), from: [pos[0] + this.g.range(-0.1, 0.1) * H, 1, pos[2] + this.g.range(-0.1, 0.1) * H], rise: 1.05, ...o }); }
  /** 把一行字写在镜头当中 */
  private write(S: Shot, t: number, tx: string, fill: number, tall: number, y: number, x = 0, /** 切了镜头还挂在天上的：一直朝着镜头，不然下一镜从背后看是反的 */ turn = false) { const asp = this.a.st.rig.aspect, H = S.d * Math.tan((this.a.st.rig.lens(S.cam(0.5).fov) * Math.PI) / 360), f = fitText(tx, H * asp, H, fill, tall), pos = this.place(S, clamp((t + (turn ? 3 : 1.6) - S.a) / (S.b - S.a), 0, 1), x, y); this.sh(t, { kind: 'text', text: f.text, pos, ...(turn ? {} : this.a.show.flat(this.vc)), size: f.size, from: [pos[0], 2, pos[2]], rise: 1.0, gain: 1.15 }); }
  private plan() {
    this.asp = this.a.st.rig.aspect;
    const Q = this.cue, g = this.g, s = this.a.sim, port = Math.max(0, 1 - this.a.st.rig.aspect), /* 比 4:5 还窄就按竖屏排：平板竖着正好 3:4，照横屏排字顶上会切掉一截 */ narrow = this.a.st.rig.aspect < 0.8, /* 横着但不够宽（平板、折叠屏）：料放在字底下，放两边会压着头尾的字 */ tight = this.a.st.rig.aspect < 1.65, z = (k: number, p: V3, l: V3): V3 => { const q = m3(p, l, -k * port); return [q[0], p[1] < 40 ? p[1] : q[1], q[2]]; }; // 低机位只水平后退，不然竖屏会退到地底下
    const mk = (a: number, b: number, d: number, vR: number, near: number, A: Pose, B: Pose, back = 0.25): Shot => ({ a, b, d, vR, near, cam: (u) => { const l = m3(A.l, B.l, u); return { p: z(back, m3(A.p, B.p, u), l), l: [l[0], l[1] + port * 30, l[2]], fov: lerp(lerp(A.fov, B.fov, u), 68, port) }; } });
    const b = Q.boom, br = Q.breath, w1 = b + 5, span = (br - w1) / 3, c1 = w1 + span, c2 = c1 + span, cl = Q.climax;
    // 一共六个机位：湖面大全景 / 庙会街仰望 / 跟着小未飘 / 高空 / 湖面写字 / 高潮
    const up0 = 26 * smooth(20, 45, s.R); // 花越大，镜头越往上抬
    const lake = mk(b, w1, 400, 32, 0.8, { p: [369, 5.5, 110], l: [104, 102 + up0, 60], fov: 68 }, { p: [365, 7.5, 98], l: [104, 100 + up0, 60], fov: 66 });
    const street = mk(w1, c1, 250, 9, 0.12, { p: [-2.2, 2.6, 27], l: [6, 74, 205], fov: 62 }, { p: [1.8, 3.4, 40], l: [-4, 84, 215], fov: 58 }, 0); // 再退就退进院门里了
    const fly = mk(c1, c2, 260, 30, 0.6, { p: [-150, 185, -190], l: [40, 128, 130], fov: 52 }, { p: [-118, 158, -160], l: [58, 118, 150], fov: 52 });
    const sky = mk(c2, br, 330, 34, 1.2, { p: [250, 210, 420], l: [10, 128, 60], fov: 54 }, { p: [170, 176, 440], l: [10, 122, 60], fov: 54 });
    const text = mk(br, cl, 330, 32, 0.8, { p: [367, 6, 100], l: [96, 84, 58], fov: 60 }, { p: [363, 8, 88], l: [96, 84, 58], fov: 57 });
    const top = mk(cl, Q.last + 2.6, 380, 32, 0.8, { p: [372, 6, 116], l: [100, 96, 60], fov: 68 }, { p: [364, 9, 84], l: [100, 100, 60], fov: 64 });
    this.shots = [lake, street, fly, sky, text, top];
    /* 炸开：你滚过的一切 */
    const A = APEX, big = 102 * lerp(0.66, 1.16, smooth(2, 45, s.R)); this.at(b - 0.02, () => this.boom()); const all: BurstOpt = { kind: 'chrys', pos: A, size: big };
    this.sh(b, { ...all, colors: [C.gold, C.white, C.orange], gain: 1.5, density: 1.4 }); this.sh(b + 0.03, { ...all, kind: 'peony', size: big * 0.62, colors: [C.red, C.gold], gain: 1.3 }); this.sh(b + 0.06, { ...all, kind: 'ring', size: big * 1.12, colors: [C.white, C.gold], tilt: 0.5 }); this.sh(b + 0.42, { ...all, kind: 'willow', size: big * 1.05, colors: [C.gold, C.orange], density: 1.3 }); this.sh(b + 0.9, { ...all, kind: 'crackle', size: big * 0.8, colors: [C.red, C.gold] });
    // 球越大，这一下开得越满
    if (s.R > 10) this.sh(b + 0.55, { ...all, kind: 'ring', size: big * 1.2, colors: [C.red, C.gold], tilt: -0.7 }); if (s.R > 25) this.sh(b + 1.15, { ...all, kind: 'thousand', size: big, colors: [C.gold, C.white], density: 0.8 }); if (s.R > 40) for (const q of [-1, 1]) this.sh(b + 1.5, { ...all, kind: 'chrys', pos: [A[0], A[1] - big * 0.35, A[2] + q * big * 1.35], size: big * 0.6, colors: [C.gold, C.red] });
    // 凑成的吉祥话：打头的一句留给写字那一段，剩下的分到三波里
    const LK = this.a.luck, up = LK.sky().slice(0, lines(s.R)), lead = up[0] ?? -1, say = [-1, -1, -1]; for (const i of up.slice(1)) { let k = [0, 0, 1, 2, 2][SAYS[i].set]; while (say[k] >= 0) k = (k + 1) % 3; say[k] = i; }
    /** 这一句的料，滚得越多上得越多 */ const stuff = (i: number) => { const P = SAYS[i].parts, o: number[] = []; P.forEach((p, j) => { /* 料是绕圈攒下的大花：-1，放的时候就开真的大花 */ const flower = p.by === 'knots'; const L = p.ids.filter((t) => s.cnt[t]).sort((x, y) => s.cnt[y] - s.cnt[x]), k = LK.have[i][j] / p.need, n = P.length === 1 ? (p.need === 1 ? 1 : clamp(Math.round(3 * k), 3, 7)) : P.length > 2 ? 2 : p.need === 1 ? 1 : clamp(Math.round(2 * k), 2, 4); for (let q = 0; q < n; q++) o.push(flower ? -1 : L.length ? L[q % Math.min(3, L.length)] : p.t); }); return g.shuffle(o); }, bit = (t: number): Partial<BurstOpt> => (t < 0 ? { kind: 'chrys', colors: [C.gold, C.red], density: 0.8 } : { kind: 'shape', shape: t, colors: undefined, gain: 0.62 });
    // 挑每个区滚到的东西：认得出轮廓的、个头大的先上
    const all0 = new Uint16Array(CATALOG.length), own = new Set(SAYS[SAY.get(this.a.night.luck) ?? 0].parts.flatMap((p) => p.ids)); for (let i = 0; i < this.a.world.n; i++) all0[this.a.world.T[i]]++;
    const pick = (zn: number, n: number) => { const L = CATALOG.map((d, t) => ({ t, d, v: s.cnt[t] ? (NICE.has(d.id) ? 3 : 1) * (d.sheep ? 2 : 1) * (own.has(t) ? 1.6 : 1) * (0.25 + (s.cnt[t] / Math.max(1, all0[t])) ** 1.5) * (0.55 + 0.9 * g.next()) : 0 })).filter((x) => x.v > 0 && x.d.zone === zn).sort((p, q) => q.v - p.v).slice(0, n).map((x) => x.t); return L; };
    const its = [pick(0, 9), pick(1, 9), pick(2, 8), pick(3, 8)]; const out = [...its[0].slice(0, 3), ...its[1].slice(0, 3), ...its[2].slice(0, 3), ...its[3].slice(0, 3)]; out.forEach((t, i) => { const a = (i / out.length) * TAU + 0.3, r = big * g.range(1.05, 1.35); this.sh(b + 1.45 + (i % 4) * 0.12, { kind: 'shape', shape: t, pos: [A[0] + g.range(-20, 20), Math.max(46, A[1] + Math.sin(a) * r * 0.78), A[2] + Math.cos(a) * r * 1.25], from: A, rise: 1.2, size: 25, gain: 0.6 }); });
    /* 三波：桌上的、院里的、街上和城里的 */
    // 物件站中间几列，花让到两边，不然认不出是什么
    const spot = (i: number): [number, number] => (narrow ? [[-0.4, 0.42, 0][i % 3], g.range(0.1, 0.2) + [0, 0.17, 0.36][(i * 2) % 3]] : [[-0.46, 0.16, -0.16, 0.46][i % 4], g.range(0.16, 0.42)]);
    const cap = (t: number, x: string, d: number) => this.at(t, () => this.a.ui.caption(x, d));
    const wave = (S: Shot, items: number[], big2: ShellKind[], tail: number, i: number) => {
      if (i >= 0) { // 有吉祥话的一波：料先一样样上来，再把字写在当中，花只在两边开
        const B = this.beats(S.a + 0.1, S.b - tail), M = stuff(i), T0 = S.a + 0.2, far = S !== street, w0 = S.a + (far ? 1.1 : 1.6) /* 字要亮三四秒，得早点放，不然没看清就切镜，或者切了还挂着，挡住“2027” */, tw = B.reduce((b, h) => (Math.abs(h[0] - w0) - h[1] * 0.3 < Math.abs(b[0] - w0) - b[1] * 0.3 ? h : b), B[0] ?? ([w0, 1] as const))[0]; M.slice(0, tight ? 5 : 7).forEach((t, k) => { const [x, y] = (S === fly ? (narrow ? RIM[3] : tight ? RIM[2].filter((_, q) => q && q !== 5) /* 这两处会盖住末一个字 */ : RIM[2]) : RIM[tight ? 1 : 0])[k] ?? [0, 0]; this.one(S, T0 + (k * 1.7) / M.length, x, y, narrow ? 0.3 : 0.23, bit(t)); }); if (narrow) this.write(S, tw, SAYS[i].say, S === fly ? 0.6 : 0.72, S === fly ? 0.33 : 0.38, S === fly ? 0.43 : 0.36, 0, far); else this.write(S, tw, SAYS[i].say, 0.7, 0.4, 0.46, S === fly ? 0.2 : 0, far); cap(S.a + 0.4, LK.tally(i), 3.6);
        B.forEach(([t, f], k) => { if (f > 0.45) this.one(S, t, (k % 2 ? 1 : -1) * g.range(0.84, 1.04), g.range(-0.1, 0.9), lerp(0.2, 0.38, f) * g.range(0.85, 1.1), { kind: g.pick(big2), density: 0.8 }, S.d * g.range(1, 1.3)); }); return;
      }
      const L = g.shuffle(items.slice()), B = this.beats(S.a + 0.1, S.b - tail); let li = 0; const item = (t: number) => { const [x, y] = spot(li); this.one(S, t, x, y, 0.25, { kind: 'shape', shape: L[li++], colors: undefined, gain: 0.62 }); }; B.forEach(([t, f], k) => { const side = k % 2 ? 1 : -1; if (k % 2 === 0 && li < L.length) item(t); if (f > 0.9 && k % 3 === 1 && li < L.length) item(t + 0.02); if (f > 0.5) this.one(S, t, side * g.range(0.72, 0.98), g.range(0.1, 0.9), lerp(0.2, 0.4, f) * g.range(0.85, 1.1), { kind: g.pick(big2), density: 0.8 }, S.d * g.range(0.95, 1.25)); }); };
    this.at(w1 - 0.02, () => { const c = street.cam(0.4); this.a.st.clearSky(c.p[0], c.p[1], c.p[2], c.l[0], c.l[2]); }); wave(street, its[0], ['peony', 'chrys', 'crackle', 'palm', 'heart'], 0.5, say[0]); wave(fly, its[1], ['chrys', 'willow', 'strobe', 'saturn', 'crossette'], 0.5, say[1]); wave(sky, [...its[2], ...its[3].slice(0, 5)], ['peony', 'thousand', 'crackle', 'ring', 'palm'], 1.7, say[2]);
    for (let k = 0; k < 5; k++) this.sh(w1 + 0.1 + k * 0.5, { kind: 'fountain', pos: [(k % 2 ? 1 : -1) * 4.2, 0, 46 + k * 13], size: 9, colors: [C.gold, C.white] });
    /* 写字 */
    const wish = (this.a.save.wish || '羊年大吉').trim(), T = [...(lead < 0 ? ['丁未', '2027', '羊年大吉'] : ['2027', '羊年大吉', SAYS[lead].say])]; if (!T.includes(wish)) T.push(wish); const st = (cl - br - 0.6) / T.length;
    T.forEach((tx, i) => { const t = br + 1.0 + i * st, mine = lead >= 0 && tx === SAYS[lead].say; this.write(text, t, tx, 0.82, 0.6, 0.25); if (mine) { cap(t - 0.3, LK.tally(lead), Math.min(3.2, st)); stuff(lead).slice(0, 4).forEach((m, q) => this.one(text, t + 0.25 + q * 0.14, (tight ? [-0.66, 0.66, -0.23, 0.23] : [-0.74, 0.74, -0.74, 0.74])[q], tight ? (q < 2 ? -0.38 : -0.46) : q < 2 ? 0.52 : 0.02, 0.2, bit(m), text.d * 1.1)); } else for (const q of [-1, 1]) this.one(text, t + st * 0.5, q * g.range(0.62, 0.9), g.range(0.1, 0.5), 0.26, { kind: i % 2 ? 'willow' : 'palm', colors: [C.gold, C.orange], density: 0.7 }, text.d * 1.2); });
    /* 高潮：大羊跑过，满天花，最后一击 */
    const sk = 0.42 * (1 + port * 1.1), sd = Math.min(10.5, Q.last - cl - 1.5), asp = this.a.st.rig.aspect, hm = Math.min(1, asp * 0.85); this.at(cl + 0.1, () => this.a.sparkSheep(this.place(top, 0.4, 0, 0.12, 330), this.half(top, 330) * sk, sd));
    // 花不能开在羊脸上：按时间算出羊头在画面哪儿（它从左跑到右），接下来一秒半会经过的地方都让开
    const S = sk * hm, face = (t: number) => { const u = (t - cl - 0.1) / sd; return u > 0 && u < 1 ? [(u - 0.5) * 1.82 + (S * 0.8) / asp, 0.12 + S * (0.55 + 0.34 * (1 - 4 * (u - 0.5) ** 2))] : null; };
    const clear = (t: number, k: number, sx: number, sy: number) => { const rx = (S * 0.42 + k * hm * 0.85) / asp, ry = S * 0.42 + k * hm * 0.85; let m = 9; for (let i = 0; i <= 5; i++) { const f = face(t + i * 0.3); if (f) m = Math.min(m, Math.hypot((sx - f[0]) / rx, (sy - f[1]) / ry)); } return m; };
    const crosses = (t: number, sx: number) => [0, 0.3, 0.6, 0.9].some((b) => { const f = face(t - b); return !!f && Math.abs(sx - f[0]) < (S * 0.62) / asp; }); // 升空的尾巴会不会划过羊脸
    const spotTop = (t: number, k: number, sd2: number, lo: number): [number, number] => { let b: [number, number] = [0, 0], bm = -1; for (let i = 0; i < 14 && bm < 1; i++) { const x = (i % 3 === 2 ? -sd2 : sd2) * g.range(0.1, 0.94), y = g.range(i > 8 ? 0.1 : lo, 0.98), m = clear(t, k, x, y); if (m > bm) { bm = m; b = [x, y]; } } return b; };
    this.beats(cl + 0.4, Q.last - 0.3, 0.5).forEach(([t, f], k) => { const u = (t - cl) / (Q.last - cl), late = u > 0.62, n = late && f > 0.6 ? 2 : 1; for (let j = 0; j < n; j++) { const sz = lerp(0.2, late ? 0.44 : 0.36, f), [sx, sy] = spotTop(t, sz, (k + j) % 2 ? 1 : -1, late ? 0.1 : 0.4); this.one(top, t + j * 0.03, sx, sy, sz, { kind: late ? g.pick(['chrys', 'crackle', 'thousand', 'peony', 'willow']) : g.pick(BIG), density: 0.75, ...(crosses(t, sx) ? { from: undefined } : {}) }, top.d * g.range(1.05, 1.35)); } });
    const F = this.place(top, 0.9, 0, 0.42, 400), H2 = this.half(top, 400); this.sh(Q.last, { kind: 'willow', pos: F, size: H2 * 0.95, colors: [C.gold, C.white, C.orange], gain: 1.5, density: 1.5 }); this.sh(Q.last + 0.02, { kind: 'chrys', pos: F, size: H2 * 0.8, colors: [C.gold, C.white], gain: 1.5, density: 1.3 }); { /* 压轴：最后一分钟里最后圈住的那件（没圈过就用最后滚走的大件），开在最当中 */ const z = this.a.coda; if (z >= 0) { const c = this.place(top, 0.9, 0, narrow ? 0.42 : 0.2 /* 横屏上放高了，顶会伸进黑边里 */, 380); this.sh(Q.last + 0.38, { kind: 'shape', shape: z, pos: c, size: this.half(top, 380) * 0.52, ...this.a.show.flat(this.vc), gain: 2.1, density: 1.2 }); } else this.sh(Q.last + 0.05, { kind: 'peony', pos: F, size: H2 * 0.45, colors: [C.red, C.pink], gain: 1.4 }); } for (const q of [-0.72, 0.72]) this.one(top, Q.last + 0.12, q, 0.3, 0.42, { kind: 'chrys', colors: [C.gold, C.red] }, 420); this.at(Q.last, () => { this.flash = 0.52; });
    /* 字幕 */
    cap(-PRE + 0.7, '零点。', 2.2); cap(2.4, '你走过的路，都是引线。', 3.6); if (s.knots.length > 2) cap(7.2, '圈过的地方，都开了花。', 3.4); else if (s.fires.length > 2) cap(7.2, '着过火的路，烧得最旺。', 3.4); cap(Q.silence + 0.35, '嘘——', Math.max(0.9, b - Q.silence - 0.7)); cap(b + 2.4, '全城的人，都醒了。', 2.8); { const k = say.indexOf(-1, 1); if (k > 0) cap([w1, c1, c2][k] + 0.6, '滚走的每一样东西，都在天上。', 3.4); } if (this.a.coda >= 0) { const d = CATALOG[this.a.coda]; cap(Q.last + 0.9, `压轴：${d.name}。${d.line ?? ''}`, 2.5); } cap(Q.last + 3.6, '晚安，小未。新年快乐。', 4);
    // 路上攒下的结：火烧到哪一个，哪一个就开一朵大花，里头是那一圈套住的最大的一件
    { const TB = Q.silence - LAUNCH - CHARGE, idxAt = (p: number) => this.N * (0.965 * Math.pow(p, 1.85) + 0.035 * p) + 1.2 * (1 - p), /** 火几秒时烧到第 q 点 */ reach = (q: number) => { let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (idxAt(m) < q) lo = m; else hi = m; } return Math.min(lo * TB, TB - 0.3); /* 最后那几步上的，赶在升空前开 */ }, /** 镜头收回球那儿以前都得开出来：路尾上的提前，挤在一块儿的错开 */ soon = <T>(L: { at: number; v: T }[]) => { if (KNOCK.on) { let cap = TB - 2; for (const e of L.slice().sort((x, y) => y.at - x.at)) { if (e.at <= cap) break; e.at = cap; cap -= 0.16; } } return L; }; this.kt = []; for (const { at, v } of soon(s.knots.map((v) => ({ at: reach(v.i), v })))) if (at > 0.25) { this.kt.push(at); this.at(at, () => this.bloom(v)); }
      /* 当时着着火滚过去的那几段：烧到跟前，立起一只金轮 */ const F = s.fires, L = s.path, W: [number, number][] = []; for (let k = 0; k + 1 < F.length; k += 2) { const m = (F[k] + F[k + 1]) / 2; let i = 0; while (i < this.N && L[i * 5 + 4] < m) i++; W.push([i, F[k + 1] - F[k]]); } W.sort((x, y) => y[1] - x[1]); for (const { at, v } of soon(W.slice(0, 7).map((v) => ({ at: reach(v[0]), v })))) if (at > 0.25) { this.kt.push(at); this.at(at, () => this.wheel(...v)); } }
    this.at(-0.4, () => this.ignite()); this.at(0, () => this.a.ui.skippable(true)); // 不能一开演就给：手机上它和炮仗键在同一个角，最后几秒连点会误跳
    this.at(b + 1.6, () => { const L = this.a.st.lamps; L.warm = 1.55; L.all(); }); this.forms.forEach((o, i) => this.at(0.3 + i * Math.min(0.4, (Q.silence - 4) / this.forms.length), () => this.a.st.fw?.prepare?.(o))); this.q.sort((x, y) => x.t - y.t);
  }
  /** 引线上的结什么时候烧到（秒） */ private kt: number[] = [];
  private bloom(k: { i: number; n: number; big: number; t: number }) {
    const A = this.a, g = this.g, S = this.pt(k.i), cam = A.st.rig.cam, v = lerp(0.8, 1.35, smooth(1, 40, k.n)), sz = clamp(this.D * 0.19 * Math.min(1, A.st.rig.aspect * 1.5), 0.12, 90) * v, pos: V3 = [S.v.x, S.v.y + sz * 1.15, S.v.z], from: V3 = [S.v.x, S.v.y, S.v.z], d = CATALOG[k.t]; if (this.t > (this.cue.silence - LAUNCH - CHARGE) - 0.2) return;
    A.show.burst({ kind: g.pick(['chrys', 'peony', 'willow', 'crossette', 'saturn']), pos, from, rise: 0.32, size: sz, colors: k.big ? [C.gold, C.red, C.white] : A.show.pal(), density: 1, gain: 2.3, seed: g.int(1e6) });
    if (d && (NICE.has(d.id) || d.sheep)) A.show.burst({ kind: 'shape', shape: k.t, pos, from, rise: 0.34, size: sz * 0.6, ...A.show.flat(cam), gain: 1.7, seed: g.int(1e6) });
  }
  /** 风火轮滚过的地方：两圈金边红边，迎着镜头立起来 */
  private wheel(i: number, sec: number) {
    const A = this.a, g = this.g, S = this.pt(i), cam = A.st.rig.cam, s0 = clamp(this.D * 0.15 * Math.min(1, A.st.rig.aspect * 1.5), 0.1, 74) * lerp(0.8, 1.3, smooth(4, 30, sec)), /* 跟圈上的大花开在一处：放大些，套在花外头 */ sz = A.sim.knots.some((k) => { const q = this.pt(k.i).v; return Math.hypot(q.x - S.v.x, q.z - S.v.z) < s0; }) ? s0 * 1.6 : s0, /* 省着画的手机上点子少，补到认得出是个圈 */ lo = !A.st.q, pos: V3 = [S.v.x, S.v.y + sz * 1.1, S.v.z], from: V3 = [S.v.x, S.v.y, S.v.z]; if (this.t > this.cue.silence - LAUNCH - CHARGE - 0.2) return;
    A.show.burst({ kind: 'ring', pos, from, rise: 0.28, size: sz, colors: [C.red, C.gold], ...A.show.flat(cam), density: lo ? 2.5 : 1.3, gain: 2.4, seed: g.int(1e6) }); A.show.burst({ kind: 'ring', pos, from, rise: 0.36, size: sz * 0.6, colors: [C.gold, C.white], ...A.show.flat(cam), density: lo ? 2.5 : 1.1, gain: 2.2, seed: g.int(1e6) });
  }
  private ignite() { const A = this.a, P = A.st.parts, p = this.pt(0).v; this.ign = true; A.au.fuse(true, 0.3); P.burst(26, p.x, p.y + 0.006, p.z, 0.16, { type: PT.spark, s0: 0.0032, s1: 0.0008, life: 0.55, c: [9, 4, 1], g: 0.5, drag: 1.4, up: 0.7 }); }
  private boom() { const A = this.a, st = A.st; this.boomed = true; { const c = this.shots[0].cam(0).p; st.clearView(c[0], c[2], 100, 60, 88 + Math.hypot(c[0] - 368, c[2] - 100), 4); } st.thread.u.uMaxR.value = 1.4; this.flash = 1; st.ballVis = 0; st.props.att.length = 0; A.au.fuse(false); st.rig.kick(1.2); A.ui.skippable(true); st.thread.u.uBurnA.value = 1; }
  private fly(t: number) { const R = this.b0.R, u = clamp(t / LAUNCH, 0, 1), e = Math.pow(u, 1.9) * (1 - 0.0) * (2 - u) * 0.5 + u * u * (3 - 2 * u) * 0.5; return { x: lerp(this.b0.x, APEX[0], u * u * (3 - 2 * u)), y: lerp(this.b0.y, APEX[1] + R, Math.min(1, e)), z: lerp(this.b0.z, APEX[2], u * u * (3 - 2 * u)) }; }
  private hero(o: Partial<HeroState> & { mood: Mood }) { this.a.heroOv = o; }
  private cam(p: V3, l: V3, fov: number, dt: number, near: number, rr: number) { const r = this.a.st.rig; r.R = rr; r.t += dt; r.cam.position.set(p[0], p[1], p[2]); r.look.set(l[0], l[1], l[2]); r.fov = fov; r.finish(dt, near, Math.max(90, near * 26000 > 3200 ? 3200 : near * 26000)); }
  update(dt: number) {
    const A = this.a, st = A.st, Q = this.cue, L = st.post.look, V = st.view, B = this.b0, R = B.R, P = st.parts;
    // 时钟：以音乐为准，慢慢对齐
    this.t += dt; const mt = A.au.musicTime(); if (!this.after && this.t > 0.3 && Number.isFinite(mt) && mt > 0.2 && mt !== this.lastMt) {
      if (Math.abs(mt - this.t) < 1.5) this.t += clamp(mt - this.t, -0.08, 0.08) * Math.min(1, dt * 5);
      else if (this.t < Q.end - 1 && this.t > this.resync) { this.resync = this.t + 1.5; A.au.music('finale', { now: true, at: this.t, fade: 0.1 }); } // 画面停过几秒（滚出视口、卡住）：让音乐回到画面这一刻
    }
    this.lastMt = mt; const t = this.t;
    if (!this.after && Math.abs(st.rig.aspect - this.asp) > 0.05) { this.q = []; this.forms = []; this.plan(); this.q = this.q.filter((x) => x.t > t); }
    if (t >= 0 && t - dt < 0) A.au.music('finale', { now: true, fade: 0.02 }); while (this.q.length && this.q[0].t <= t) this.q.shift()!.f();
    this.flash = Math.max(0, this.flash - dt * (this.flash > 0.4 ? 2.6 : 0.9)); L.flash = Math.pow(this.flash, 1.6) * 0.85; U.uFlash.value.set(1.6, 1.05, 0.55).multiplyScalar(this.flash * 1.1); L.bars = damp(L.bars, this.after ? 0 : 1, 3, dt); L.fade = damp(L.fade, 0, 4, dt); L.radial = damp(L.radial, 0, 4, dt); L.vignette = 0.55; L.sat = 1.08; V.on = true; /* 引线烧着的时候天压暗些，火和花才显得亮 */ L.exposure = damp(L.exposure, this.after || t < 0.3 || t > Q.silence - LAUNCH ? 1 : 0.62, 2.2, dt);
    const TB = Q.silence - LAUNCH - CHARGE, TL = Q.silence - LAUNCH, burn = st.thread.u.uBurn; const tint = st.ball.mat.uniforms.uTint.value as THREE.Color, tint2 = st.ball.mat2.uniforms.uTint.value as THREE.Color;
    if (t < 0) { // 蜡烛
      st.thread.u.uMaxR.value = 0.0017;
      const u = clamp((t + PRE) / PRE, 0, 1), e = u * u * (3 - 2 * u), h = this.ch, x = this.cx, y = this.cy, z = this.cz, p = this.pt(0).v; const port = Math.max(0, 1 - st.rig.aspect); if (t < -1.35 && t + dt >= -1.35) P.spawn({ x: x - 0.004, y: y + h * 0.86, z: z - 0.008, vx: (p.x - x) * 0.7, vy: 0.02, vz: (p.z - z) * 0.7 - 0.01, life: 1.05, s0: 0.0042, s1: 0.003, g: (h * 0.86 + 0.02) * 2.1, drag: 0.02, type: PT.spark, c: [12, 5, 1.2] });
      if (this.ign) { burn.value = Math.min(1.2, (t + 0.4) * 3); this.sparks(p.x, p.y + 0.004, p.z, 0.5, dt); } else burn.value = -1; const k = 1 + port * 0.5; const e2 = smooth(-1.75, -0.15, t), d0 = lerp(0.34, 0.25, e) * k, an = lerp(0.9, 0.55, e); this.cam([x - Math.sin(an) * d0, y + h * lerp(0.98, 0.42, e2), z - Math.cos(an) * d0], [x - 0.02 * e2, y + h * lerp(1.0, 0.2, e2), z], 30, dt, 0.006, 0.02); L.aperture = 0.55; L.focus = Math.hypot(st.rig.cam.position.x - x, st.rig.cam.position.z - z); V.x = x; V.y = y + 0.03; V.z = z; V.R = 0.03; this.hero({ mood: 'idle', speed: 0 }); this.F.set(p.x, p.y, p.z); return;
    }
    if (t < TL) { // 引线：镜头一边跟一边拉远，从一张桌子拉到一座城
      /* 零点那一刻球可能还腾着空、正往坡下滚：停在哪儿，就从哪儿升空 */ if (t < TB) { const s = A.sim; B.x = s.x; B.y = s.y; B.z = s.z; st.tail = { x: s.x, y: s.y - R * 0.999, z: s.z, R: s.R }; if (!this.faced && t > TB - 1.8) { this.faced = true; B.yaw = this.clearYaw(B.yaw); } }
      const p = clamp(t / TB, 0, 1), i = this.N * (0.965 * Math.pow(p, 1.85) + 0.035 * p) + 1.2 * (1 - p), S = this.pt(i), asp = Math.min(1, st.rig.aspect * 0.9); burn.value = p >= 1 ? this.N + 5 : i; st.thread.u.uMin.value = 1 + smooth(0.1, 0.6, p) * 1.5;
      const w = smooth(0.42, 0.86, p), full = Math.min(1150, this.full / (Math.tan((46 * Math.PI) / 360) * asp) * 1.06 + 6), want = Math.exp(lerp(Math.log(clamp(S.R * 58, 0.5, full)), Math.log(full), w)), /* 往全城当中挪，挪到火头快出画面就先等镜头拉远 */ ox = (this.ctr.x - S.v.x) * w * 0.92, oz = (this.ctr.z - S.v.z) * w * 0.92, lim = this.D * Math.tan((st.rig.lens(46) * Math.PI) / 360) * Math.min(1, st.rig.aspect) * 0.72, hold = KNOCK.on ? Math.min(1, lim / Math.max(1e-6, Math.hypot(ox, oz))) : 1, tx = S.v.x + ox * hold, tz = S.v.z + oz * hold, ty = lerp(S.v.y, 0, w);
      const k = lerp(5, 2.6, p); this.F.x = damp(this.F.x, tx, k, dt); this.F.y = damp(this.F.y, ty, k, dt); this.F.z = damp(this.F.z, tz, k, dt); this.D = Math.exp(damp(Math.log(this.D), Math.log(want), 2.6, dt));
      const e = easeInOut(clamp((t - (TB - 1.7)) / 2.1, 0, 1)), D2 = R * 7.1, D = Math.exp(lerp(Math.log(this.D), Math.log(D2), e)), pit = lerp(lerp(0.42, 1.02, smooth(0, 0.7, p)), 0.06, e), yaw = lerp(-0.4 + p * 0.95, this.near(B.yaw + 0.62 + (t - TB) * 0.12, -0.4 + p * 0.95), e), fx = lerp(this.F.x, B.x, e), fy = lerp(this.F.y, B.y + R * 0.82, e), fz = lerp(this.F.z, B.z, e);
      st.thread.u.uMaxR.value = Math.max(0.0017, D * 0.0042); st.thread.u.uGlowW.value = 1.3;
      const c = Math.max(0, t - TB) / CHARGE; if (c > 0) st.rig.kick(dt * (0.8 + c * 2.4)); this.cam([fx + Math.sin(yaw) * Math.cos(pit) * D, Math.max(fy + Math.sin(pit) * D, (R * 0.25 + 0.02) * e), fz + Math.cos(yaw) * Math.cos(pit) * D], [fx, fy, fz], lerp(46, 42, e), dt, D * 0.03, D / 9);
      V.x = fx; V.y = fy; V.z = fz; V.R = clamp(D / 26, 0.03, 34); L.aperture = lerp(0.35, 0.05, smooth(0, 0.3, p)); L.focus = D; if (p < 1) { this.sparks(S.v.x, S.v.y + S.R * 0.05, S.v.z, clamp(D * (A.sim.burnt(A.sim.path[Math.floor(i) * 5 + 4]) ? 1.45 : 0.9), 0.4, 300), dt); if (this.g.next() < dt * 5) A.au.crackers(1 + this.g.int(3), this.g.range(-0.6, 0.6)); A.au.fuse(true, 0.35 + p * 0.65); }
      if (p < 1 && Math.floor(p * 15) !== Math.floor(clamp((t - dt) / TB, 0, 1) * 15) && !this.kt.some((x) => Math.abs(x - t) < 0.35)) { const sz = clamp(D * 0.075, 0.05, 34), g = this.g; A.show.burst({ kind: g.pick(['peony', 'crackle', 'chrys', 'ring']), pos: [S.v.x + g.range(-1, 1) * sz, S.v.y + sz * 1.9, S.v.z + g.range(-1, 1) * sz], from: [S.v.x, S.v.y, S.v.z], rise: 0.4, size: sz, colors: A.show.pal(), density: 0.6, seed: g.int(1e6) }); }
      if (c > 0) { tint.set(0xd81f28).lerp(new THREE.Color(1.1, 0.24, 0.06), c); tint2.copy(tint); st.hot = c * c * 0.9; for (let j = 0; j < 7; j++) { const a = t * 9 + j * 0.9, y = ((t * 0.9 + j * 0.143) % 1) * 2 - 1, q = Math.sqrt(1 - y * y) * R * 1.12; P.spawn({ x: B.x + Math.cos(a) * q, y: B.y + y * R, z: B.z + Math.sin(a) * q, vx: -Math.sin(a) * R * 2, vy: R * 1.6, vz: Math.cos(a) * R * 2, life: 0.5, s0: R * 0.05, s1: 0, type: PT.spark, c: [10, 5, 1.4], drag: 1.5 }); } const j = R * 0.018 * c; A.ballOv = { x: B.x + Math.sin(t * 61) * j, y: B.y + Math.abs(Math.sin(t * 47)) * j, z: B.z + Math.cos(t * 53) * j }; }
      this.hero({ mood: p > 0.85 ? 'scared' : 'idle', speed: 0, ember: smooth(0, 1, c), yaw: B.yaw }); return;
    }
    tint.setRGB(1.1, 0.24, 0.06); tint2.copy(tint); st.hot = t < Q.silence ? 1.1 : t < Q.boom ? lerp(0.55, 0.8, 0.5 + 0.5 * Math.sin(t * 5.5)) + smooth(Q.boom - 0.55, Q.boom, t) * 3.2 : 0;
    if (t < Q.silence) { // 升空
      const u = t - TL, p = this.fly(u), q = this.fly(u - 0.05); if (t - dt < TL) { A.au.rise(60, 60, 0, LAUNCH); A.au.baa('yelp'); A.au.boom('comet', 30, 40, 0); st.rig.kick(1.3); A.show.burst({ kind: 'comet', pos: [APEX[0], APEX[1], APEX[2]], from: [B.x, B.y, B.z], rise: LAUNCH, size: R * 2, colors: [C.gold, C.white] }); P.burst(46, B.x, 0.1, B.z, R * 9, { type: PT.puff, s0: R * 0.8, s1: R * 2.6, life: 1.5, c: [1, 0.9, 0.8], drag: 2.4, up: 0.12 }); }
      A.ballOv = p; for (let k = 0; k < 16; k++) { const g = this.g; P.spawn({ x: lerp(p.x, q.x, g.next()) + g.range(-0.5, 0.5) * R, y: lerp(p.y, q.y, g.next()) - R * 0.8, z: lerp(p.z, q.z, g.next()) + g.range(-0.5, 0.5) * R, vx: g.range(-1, 1) * R * 2.2, vy: -R * g.range(1, 7), vz: g.range(-1, 1) * R * 2.2, life: g.range(0.5, 1.3), s0: R * g.range(0.06, 0.16), s1: 0, g: R * 3, drag: 0.8, type: PT.spark, c: [9, 4 + g.next() * 2, 1] }); }
      const cut = LAUNCH * lerp(0.12, 0.44, smooth(0.1, 2, R)); if (u < cut) { const a = B.yaw + 0.9, d = R * 7 + 3; this.cam([B.x + Math.sin(a) * d, R * 0.5 + 0.3, B.z + Math.cos(a) * d], [p.x, p.y + R * 0.4, p.z], 52, dt, d * 0.02, d / 6); st.rig.kick(dt * 5); } else { const a = B.yaw + 2.5 + (u - cut) * 0.25, d = R * 6.6 + 2; this.cam([p.x + Math.sin(a) * d * 0.86, p.y + d * 0.44, p.z + Math.cos(a) * d * 0.86], [p.x, p.y + R * 0.95, p.z], 58, dt, d * 0.03, d / 8); L.radial = 0.9; }
      V.x = p.x; V.y = 0; V.z = p.z; V.R = clamp(p.y / 9, R, 34); L.aperture = 0.04; L.focus = R * 5; this.hero({ mood: 'fly', speed: 1.4, ember: 1, pitch: -0.12, yaw: B.yaw }); return;
    }
    st.clouds.mesh.visible = t < Q.boom; st.env.skyU.uWarm.value = t < Q.boom ? 0.35 : 0.5; st.env.skyU.uDim.value = t < Q.boom ? 0.8 : 0.6;
    if (t < Q.boom) { // 寂静
      const u = (t - Q.silence) / (Q.boom - Q.silence), y = APEX[1] + R + Math.sin(u * 2.4) * R * 0.05; if (t - dt < Q.silence) { P.group.visible = true; } A.ballOv = { x: APEX[0], y, z: APEX[2] }; const a = -2.35 + u * 0.16, pu = smooth(0.12, 1, u), d = R * lerp(7.4, 5.0, pu), fy = R * lerp(0.82, 1.72, pu); this.cam([APEX[0] + Math.sin(a) * d, y + fy + R * lerp(0.5, 0.25, pu), APEX[2] + Math.cos(a) * d], [APEX[0], y + fy, APEX[2]], 44, dt, d * 0.03, d / 8); { const c = st.clouds.u; c.uC.value.set(APEX[0], y - R * 1.5 - 34, APEX[2]); c.uP.value.set(APEX[0], y, APEX[2], R); c.uHot.value = st.hot * 1.25; }
      if (u > 0.5 && u - dt / (Q.boom - Q.silence) <= 0.5) A.au.baa('small', 1.15); L.sat = lerp(1.08, 0.94, smooth(0, 0.3, u)); L.vignette = 0.8; L.aperture = 0.03; L.focus = d; V.x = APEX[0]; V.y = 0; V.z = APEX[2]; V.R = 32; this.hero({ mood: 'idle', speed: 0, yaw: a + 0.5 + Math.sin(u * 5) * 0.5, ember: 1 }); return;
    }
    A.ballOv = null; const S = this.shots.find((s) => t >= s.a && t < s.b);
    if (S && !this.after) { const u = (t - S.a) / (S.b - S.a), P2 = S.cam(u); this.shotD = S.d; st.reflect = S === this.shots[0] || S === this.shots[4] || S === this.shots[5] ? 1 : 0; st.thread.mesh.visible = P2.p[1] > 40; this.cam(P2.p, P2.l, P2.fov, dt, S.near, S.vR * 0.35); L.aperture = 0; L.focus = S.d; V.x = lerp(P2.p[0], P2.l[0], 0.5); V.y = 0; V.z = lerp(P2.p[2], P2.l[2], 0.5); V.R = S.vR;
      if (S === this.shots[2]) this.float(u, dt); else this.hero({ mood: 'float', h: 0.0001, x: 0, y: -500, z: 0 }); return; }
    this.home(dt, t);
  }
  /** 换算到离参考角最近的等价角 */
  private near(a: number, r: number) { while (a - r > Math.PI) a -= TAU; while (a - r < -Math.PI) a += TAU; return a; }
  private sparks(x: number, y: number, z: number, D: number, dt: number) { const g = this.g, P = this.a.st.parts, n = dt > 0.03 ? 6 : 4; for (let k = 0; k < n; k++) { const a = g.range(0, TAU), v = D * g.range(0.03, 0.16); P.spawn({ x, y, z, vx: Math.cos(a) * v, vy: D * g.range(0.04, 0.2), vz: Math.sin(a) * v, life: g.range(0.25, 0.6), s0: D * g.range(0.0022, 0.005), s1: 0, g: D * 0.32, drag: 1.2, type: PT.spark, c: [10, 4.5 + g.next() * 2, 1.2] }); } P.spawn({ x, y, z, life: 0.12, s0: D * 0.026, s1: D * 0.012, type: PT.glint, c: [7, 4, 1.6] }); }
  /** 小未挂着围巾从花海里飘下来 */
  private float(u: number, dt: number) { const cam = this.a.st.rig.cam, h = 9, d = 27, sx = lerp(-0.42, -0.26, u) + Math.sin(this.t * 0.9) * 0.05, sy = lerp(0.2, -0.32, u) + Math.sin(this.t * 1.6) * 0.03, p = this.a.show.screen(cam, sx, sy, d, -999), yw = Math.atan2(-cam.position.x + p[0], -cam.position.z + p[2]); this.hero({ mood: 'float', x: p[0], y: p[1] - h * 0.5, z: p[2], h, yaw: yw + 1.15 + Math.sin(this.t * 0.7) * 0.35, roll: Math.sin(this.t * 1.3) * 0.16, pitch: 0.08, speed: 0.4, ember: 0 }); void dt; }
  /** 回到红蜡烛边，睡着了。结算卡就叠在这个画面上 */
  private home(dt: number, t: number) {
    this.a.st.candleK = 0.52;
    { const T = this.a.st.thread; this.a.st.reflect = 0; T.mesh.visible = true; T.u.uMaxR.value = 0.0015; T.u.uGlowW.value = 1; T.u.uBurnA.value = 0.16; } // 烧完的引线只剩一道余烬
    const A = this.a, L = A.st.post.look, V = A.st.view, Q = this.cue, x = this.cx - 0.075, y = this.cy, z = this.cz + 0.01, t0 = Q.last + 2.6, u = clamp((t - t0) / 2.6, 0, 1), e = 1 - Math.pow(1 - u, 2.2), h = 0.05, port = Math.max(0, 1 - A.st.rig.aspect), d = 0.212 * (1 + port * 0.75), sway = Math.sin(t * 0.13) * 0.012;
    this.cam([x + 0.01 + sway, y + 0.032 + lerp(0.012, 0, e), z - d], [x + 0.027, y + 0.056 + port * 0.02, z + 0.1], 46, dt, 0.008, 0.02); L.aperture = 0.22; L.focus = d; V.x = x; V.y = y + 0.02; V.z = z; V.R = 0.03; this.shotD = 260;
    const land = smooth(0.72, 1, u); this.hero({ mood: u < 0.86 ? 'float' : t < t0 + 4 ? 'happy' : 'sleep', x: x + Math.sin(t * 1.7) * 0.012 * (1 - land), y: y + (1 - e) * 0.15, z, h, yaw: Math.PI - lerp(1.1, 0.42, land), roll: Math.sin(t * 1.4) * 0.14 * (1 - land), pitch: 0, speed: 0, ember: 0 });
    // 远处的烟花一直放到天亮
    this.ed -= dt; if (this.ed <= 0) { const g = A.show.g; this.ed = this.after ? g.range(0.5, 1.3) : 0.4; const D = g.range(210, 330), cam = A.st.rig.cam, pos = A.show.screen(cam, g.range(-0.95, 0.95), g.range(0.15, 0.95), D, 40), H = D * Math.tan((cam.fov * Math.PI) / 360) * Math.min(1, cam.aspect); A.show.burst({ kind: g.pick(BIG), pos, size: H * g.range(0.2, 0.36), colors: A.show.pal(), from: [pos[0], 3, pos[2]], rise: 1, density: 0.8, seed: g.int(1e6) }); }
    if (!this.after && t > Q.end + 2.2) this.end();
  }
}
