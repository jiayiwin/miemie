/** 撞得翻：大一号、滚不走的东西，撞一下翻个跟头躺下；躺下的一直算倒着，再碾过去就归你。更大的推得动、拿不走。
 *  纯逻辑，跟着 Sim 的定步长走。歪成什么样写进 World 的 TA/TX/TZ，躺平了的换成 FL_LIE，画面照着摆就行 */
import { TAU, angDiff, clamp, damp } from '../core/math';
import { CATALOG } from '../level/catalog';
import { FL_FIXED, FL_HANG, FL_LIE, FL_SUSAN, TABLE, YARD, groundHeight, type Shape } from '../level/world';
import type { Sim } from './sim';

export const KNOCK = {
  on: true,
  /** 个头在球半径几倍以内的，撞了会挪窝；再大的只晃一晃，晃到几倍为止 */ move: 1.5, shake: 8,
  /** 撞得多重才算（最高速的几成） */ hit: 0.24,
  /** 个头在球半径几倍以内的会倒，倒了就滚得走；刚撞飞的那一小会儿先让它飞；落地后还晃几秒招呼你来 */ pick: 0.86, free: 0.24, loose: 2.5,
  /** 滚走一件大的，最多当成几个半径那么大来长个，免得一下胖太多 */ as: 0.45,
  /** 飞多快、蹦多高（按球半径）、往旁边偏多少弧度。飞得近，老人小孩也追得上；冲刺和着火时飞得远 */ fly: 0.62, far: 1.06, hop: 0.95, side: 0.3,
  /** 松了的再碰一下：蹿上来翻个身落到球上，几秒、弧多高（按球半径） */ toss: 0.4, arc: 1.5,
  /** 沉的和人不翻跟头，歪着多少弧度停住 */ lean: 0.26, /** 同时最多几件在动。躺稳了的不算 */ live: 16,
};
/** 从高处砸下来：落差几个半径以上才算，圈有多大（按球半径：r0 + 落差×k，夹在 r1~r2），震得多高，波每走一个半径要几秒，往球前头落多远（0 是原地，1 是正好赶上），落点离球心几个半径起，一回最多几件 */
export const SLAM = { on: true, min: 1.15, r0: 1.6, k: 0.9, r1: 2.4, r2: 6, hop: 0.75, lag: 0.045, lead: 1, out: 0.1, most: 12 };
/** 粘上大件，球就不圆了：那一面每转到底下，把球顶起一回再落下，咚。一件只敲四下，一下比一下矮，敲完夯平。只动画面和声音。
 *  个头过几个半径才算；同时最多几面；多久没转到底下就算了；两声至少隔几秒；四下各顶多高（按球半径） */
export const BEAT = { on: true, min: 0.48, most: 2, life: 12, gap: 0.4, h: [0.24, 0.17, 0.11, 0.06] };
/** 拐弯不掉速：速度过最高速几成起算，最快夹在几倍，往摇杆那边多拧几成（弯道宽窄跟原来一样），掉头（偏过几弧度）不管 */
export const CARVE = { on: true, from: 0.55, hold: 1.02, tight: 0.6, most: 2.2 };
/** 合圈变陀螺：够打结的圈一合上，球立着转几秒、每秒几圈。转着的时候胃口跟点了炮仗一样，撞上大的贴着滑过去 */
export const SPIN = { on: true, t: 2.4, rev: 2 };
/* ---- 下面三样量下来让球多离地二三十秒，没让空档变少，默认关着 ---- */
/** 蹦过去：滚不走、又比球高不了多少的，把它压扁、从头顶蹦过去。顶不高过几个半径、撞多重（最高速的几成）、顶着推几秒也算；
 *  跳多高 = 它的高 × k，夹在 lo~hi 个半径之间，冲刺再乘 dash；一跳最长几秒；两跳至少隔几秒；落点离上回不到 stay 个半径就先歇着 */
export const VAULT = { on: false, top: 2.6, hit: 0.42, push: 0.3, k: 0.6, lo: 0.45, hi: 1.05, dash: 1.4, max: 0.9, maxDash: 1.2, gap: 0.45, stay: 1.5, ban: 3, keep: 0.95 };
/** 半空里点炮仗：直直砸下去。离地几个半径以上才算，几秒落地，正底下多大的能粘走，当成从几个半径高砸的，落地后接着冲几秒 */
export const POUND = { on: false, min: 0.45, t: 0.12, pick: 1.1, h: 3, dash: 0.5 };
/** 鼓：滚不走的时候一碰就弹。弹多高（按球半径）、冲刺时再乘几 */ export const DRUM = { on: false, h: 2.8, dash: 1.4, pound: 1.7 };
/** 风火轮：连滚到几件点着，快几成（桌上只冒火不加速），多久不沾东西才灭，撞东西时少丢几成速度 */ export const FIRE = { on: true, at: 50, speed: 0.16, gap: 1.5, keep: 0.6 };
/** 圆滚滚的：撞了骨碌碌滚走 */ export const ROLL = new Set(['tangyuan', 'orange', 'apple', 'walnut', 'jujube', 'cabbage']);
/** 沉的、睡着人的，还有底下是空壳的（公交车、小树林、龙灯，躺倒了一眼看穿）：不翻跟头，像不倒翁那样晃 */ const HEAVY = new Set(['bus', 'grove', 'lamp_dragon', 'jar', 'millstone', 'stonelion', 'sheep_stone', 'snowman', 'drum', 'plumtree', 'pine', 'kumquat', 'lion', 'lamppost', 'stall_food', 'stall_goods', 'stall_lantern', 'hawstand', 'woodpile', 'hotpot', 'vendor', 'tv', 'sausage']);
/** 车：侧着躺，不拿车顶的行李当脚立着 */ const CAR = new Set(['car', 'van', 'trike']);
/** 撞不动的：墙、桌子、连着地的大景 */ const STAY = new Set(['table', 'wall', 'gate', 'arch', 'stage', 'bridge', 'hill', 'sheep_hill', 'ferris', 'citywall', 'citygate', 'nian']);

export interface Body { i: number; vx: number; vy: number; vz: number; /** 还松几秒 */ t: number; /** 刚撞飞，先不粘 */ free: number; /** 歇一下再挨下一撞 */ cd: number; /** 顶在墙上了 */ block: number; kind: number; /** 跟头（或滚动）转到哪、转多快、转到多少为止 */ a: number; w: number; to: number; a0: number; /** 边翻边把身子拧正：从哪个朝向起、拧多少、是不是往后仰、原先的俯仰和侧倾 */ y0: number; yd: number; back: boolean; p0: number; q0: number; /** 歪着停在哪 */ lean: number; /** 晃：歪多少、多快 */ r: number; rv: number; /** 晃得多快 */ om: number; air: boolean; /** 往哪边歪（水平方向） */ dx: number; dz: number; /** 波还没推到，再等几秒 */ wait: number; /** 压扁多少、多快 */ sq: number; sv: number }

export class Knock {
  on: Body[] = []; private slot: Int16Array; /** 球附近一大圈的东西，互相磕碰只看这些 */ near: number[] = []; /** 撞飞过几件（统计用） */ hits = 0; clacks = 0;
  /** 倒下来什么样：0 圆的，骨碌到哪算哪；1 高的，扑倒躺平；2 沉的和人，歪着；3 扁的，翻个底朝天；4 活的，打个滚又站起来 */
  private kind: number[]; private stay = CATALOG.map((d) => STAY.has(d.id) || d.anim === 'float'); private cd = 0; private tick = 0;
  constructor(private s: Sim) { this.slot = new Int16Array(s.w.cap); this.kind = CATALOG.map((d, t) => (ROLL.has(d.id) ? 0 : HEAVY.has(d.id) || d.person || d.snd === 'big' ? 2 : d.snd === 'animal' || d.sheep || d.anim === 'hop' ? 4 : s.w.dims[t].hy >= s.w.dims[t].hz * 0.95 ? 1 : 3)); }
  get(i: number): Body | null { const k = this.slot[i]; return k ? this.on[k - 1] : null; }
  /** 倒着的，或者正顶着推的，而且已经飞过那一小会儿了 */ loose(i: number) { const b = this.get(i); return this.s.w.DN[i] ? !b || b.free <= 0 : !!b && b.t > 0 && b.free <= 0; }
  /** 挪得动吗：钉死的、挂着的、墙都不行；守门的金桔要等球够大 */
  movable(i: number, R: number) { const w = this.s.w, t = w.T[i]; return !this.stay[t] && !(DRUM.on && t === this.s.tDrum) && !(w.FL[i] & (FL_FIXED | FL_HANG)) && w.S[i] < R * KNOCK.move && !this.s.guard(i); }
  drop(i: number) { const k = this.slot[i]; if (!k) return; this.slot[i] = 0; const L = this.on, e = L.pop()!; if (e.i !== i) { L[k - 1] = e; this.slot[e.i] = k; } }
  private add(i: number): Body | null {
    const b = this.get(i); if (b) return b; const L = this.on, w = this.s.w; if (L.length >= KNOCK.live) { let q = -1; for (let k = 0; k < L.length; k++) if (!L[k].air && !L[k].wait && (q < 0 || L[k].t < L[q].t)) q = k; if (q < 0) return null; this.settle(L[q]); this.drop(L[q].i); }
    if (w.FL[i] & FL_SUSAN) { w.FL[i] &= ~FL_SUSAN; const q = this.s.susan.indexOf(i); if (q >= 0) this.s.susan.splice(q, 1); } const f = this.s.falling.indexOf(i); if (f >= 0) this.s.falling.splice(f, 1);
    /* 已经倒着的，接着原来那根轴晃 */ const kind = this.kind[w.T[i]], ta = w.TA[i], lean = kind === 2 ? ta : 0, a = kind === 2 ? 0 : ta; const e: Body = { i, vx: 0, vy: 0, vz: 0, t: 0, free: 0, cd: 0, block: 0, kind, a, w: 0, to: a, a0: a, y0: w.YAW[i], yd: 0, back: false, p0: 0, q0: 0, lean, r: lean, rv: 0, om: 1, air: false, dx: ta ? -w.TZ[i] : 0, dz: ta ? w.TX[i] : 1, wait: 0, sq: 0, sv: 0 }; L.push(e); this.slot[i] = L.length; return e;
  }
  /** 撞飞：往 (dx,dz) 去，v 是水平速度，h 是蹦多高（米） */
  launch(i: number, dx: number, dz: number, v: number, h: number, G: number, spin = 1, wait = 0): Body | null {
    const b = this.add(i); if (!b) return null; const w = this.s.w, R = this.s.R, S = w.S[i], rel = S / R; if (!b.air) this.s.lift(i);
    b.vx = dx * v; b.vz = dz * v; b.vy = Math.sqrt(2 * G * Math.max(0, h)); b.air = b.vy > 0; b.t = KNOCK.loose; b.free = KNOCK.free; b.cd = 0.3; b.wait = wait; b.om = 5.2 * Math.sqrt(G / Math.max(1e-4, S * 2)); this.hits++;
    const fall = rel <= KNOCK.pick, T = Math.max(0.28 * Math.sqrt((9.8 * R) / G), (2 * b.vy) / G); if (fall) w.DN[i] = 1;
    if (b.kind === 0) { b.dx = dx; b.dz = dz; b.w = v / Math.max(1e-4, w.H[i] * 0.5); } else if (fall && b.kind !== 2) this.tumble(b, dx, dz, rel < 0.62 && T > 0.3 ? 1 : 0, T); else { this.face(b, dx, dz); if (fall) b.lean = KNOCK.lean; b.rv += 0.42 * b.om * clamp(1.4 - rel * 0.55, 0.25, 1); } return b;
  }
  /** 往哪边歪：已经歪着的不换轴，不然会跳一下 */ private face(b: Body, dx: number, dz: number) { if (b.a % TAU < 0.01 && Math.abs(b.r) < 0.02) { b.dx = dx; b.dz = dz; } }
  /** 翻跟头，落地正好躺平。more 是多翻几整圈，T 是在天上几秒 */
  private tumble(b: Body, dx: number, dz: number, more: number, T: number) {
    const w = this.s.w, i = b.i, lie = (w.FL[i] & FL_LIE) !== 0; this.face(b, dx, dz); b.a %= TAU; const car = CAR.has(CATALOG[w.T[i]].id); if (car && b.a < 0.01) { const c = Math.cos(w.YAW[i]), q = Math.sin(w.YAW[i]), k = dx * c - dz * q < 0 ? -1 : 1; b.dx = c * k; b.dz = -q * k; } b.a0 = b.a; b.to = (lie || b.kind === 4 ? 0 : b.kind === 1 || car ? Math.PI / 2 : Math.PI) + TAU * more; while (b.to < b.a + 1.2) b.to += TAU; b.w = (b.to - b.a) / T; b.yd = 0; if (b.kind !== 1 || lie) return;
    /* 只有脸朝着或背着飞的方向，才躺得平：拧到近的那一头 */ const f = Math.atan2(b.dx, b.dz); b.y0 = w.YAW[i]; b.p0 = w.PIT[i]; b.q0 = w.ROL[i]; b.yd = angDiff(b.y0, f); b.back = Math.abs(b.yd) > Math.PI / 2; if (b.back) b.yd = angDiff(b.y0, f + Math.PI);
  }
  /** 轻轻推着走，推一小会儿也就松了 */
  shove(i: number, dx: number, dz: number, v: number) { let b = this.get(i); if (!b) { b = this.add(i); if (!b) return; b.free = 0.34; const S = this.s.w.S[i]; b.om = 5.2 * Math.sqrt(this.s.G / (S * 2)); this.face(b, dx, dz); b.rv += b.om * 0.1; } b.t = Math.max(b.t, 1.4); const q = b.vx * dx + b.vz * dz; if (q < v) { b.vx += dx * (v - q); b.vz += dz * (v - q); } }
  /** 给当了跳板的那件压一下 */ press(i: number, k: number) { const w = this.s.w; if (this.stacked(i) || this.stay[w.T[i]] || w.FL[i] & (FL_FIXED | FL_HANG) || w.S[i] > this.s.R * 5) return; const b = this.add(i); if (!b) return; const G = this.s.G; b.om = 5.2 * Math.sqrt(G / (this.s.w.S[i] * 2)); b.sv = Math.max(b.sv, k * 30 * Math.sqrt(G / 9.8 / Math.max(0.02, this.s.R))); }
  /** 滚得走、撞得松的那一档：该撞松，不该蹦过去 */ light(i: number, R: number) { return KNOCK.on && this.s.w.S[i] <= R * KNOCK.pick && this.movable(i, R); }
  /** 摞在别的东西上头：晃它会从底下那件里穿过去 */ private stacked(i: number) { const w = this.s.w; return !this.slot[i] && w.Y[i] > this.floor(w.X[i], w.Z[i], w.Y[i]) + 0.004; }
  /** 只晃不挪 */
  rock(i: number, dx: number, dz: number, p: number, G: number) { const w = this.s.w, t = w.T[i]; if (this.stacked(i) || this.stay[t] || w.FL[i] & (FL_FIXED | FL_HANG) || w.S[i] > this.s.R * KNOCK.shake) return; const b = this.add(i); if (!b) return; this.face(b, dx, dz); b.om = 5.2 * Math.sqrt(G / (w.S[i] * 2)); b.rv = Math.min(b.om * 0.2, b.rv + (b.om * 0.16 * p * this.s.R) / w.S[i]); }
  /** 站着的那一层有多高：桌面、转盘、地面 */
  floor(x: number, z: number, y: number) { const w = this.s.w, q = x * x + z * z; if (w.ST[0] && y > TABLE.y - 0.06 && q < TABLE.r * TABLE.r) return q < TABLE.susanR * TABLE.susanR ? TABLE.susanY : TABLE.y; return groundHeight(x, z); }
  /** 圆柱 (x,z,r) 和第 j 件碰上没有：返回多深，法线写在 nx,nz（从 j 指向它） */
  private nx = 0; private nz = 0;
  private touch(j: number, x: number, z: number, r: number, y0: number, y1: number): number {
    const w = this.s.w, X = w.X[j], Z = w.Z[j], q = r + w.BR[j], ex = x - X, ez = z - Z; if (ex * ex + ez * ez > q * q) return 0; const sc = w.SC[j], yb = w.Y[j], co = Math.cos(w.YAW[j]), si = Math.sin(w.YAW[j]), sh: Shape[] = (w.FL[j] & FL_LIE ? w.lie : w.shapes)[w.T[j]]; let best = 0;
    for (const s of sh) {
      if (y1 < yb + s.y0 * sc || y0 > yb + s.y1 * sc * 0.96) continue; const lx = ex * co - ez * si - s.ox * sc, lz = ex * si + ez * co - s.oz * sc; let nx: number, nz: number, pen: number;
      if (s.box) { const hx = s.hx * sc, hz = s.hz * sc, qx = clamp(lx, -hx, hx), qz = clamp(lz, -hz, hz), d = Math.hypot(lx - qx, lz - qz); if (d > r) continue; if (d > 1e-7) { nx = (lx - qx) / d; nz = (lz - qz) / d; pen = r - d; } else { const px = hx - Math.abs(lx), pz = hz - Math.abs(lz); if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; pen = px + r; } else { nx = 0; nz = Math.sign(lz) || 1; pen = pz + r; } } }
      else { const d = Math.hypot(lx, lz), k = s.r * sc + r; if (d > k) continue; nx = d > 1e-7 ? lx / d : 1; nz = d > 1e-7 ? lz / d : 0; pen = k - d; }
      if (pen > best) { best = pen; this.nx = nx * co + nz * si; this.nz = -nx * si + nz * co; }
    } return best;
  }
  /** 躺平：姿势是接着的，碰撞从站着的换成躺着的 */
  private flat(b: Body) { const w = this.s.w, i = b.i, d = w.dims[w.T[i]], sc = w.SC[i]; w.FL[i] |= FL_LIE; w.YAW[i] = b.y0 + b.yd; w.PIT[i] = b.back ? -Math.PI / 2 : Math.PI / 2; w.ROL[i] = 0; w.BR[i] = Math.hypot(d.hx, d.hy) * sc; w.H[i] = d.hz * 2 * sc; b.a = b.to = b.a0 = b.yd = 0; }
  /** 停稳 */
  private settle(b: Body) {
    const w = this.s.w, i = b.i, k = b.kind; if (k === 1 && b.to > 1 && !(w.FL[i] & FL_LIE)) this.flat(b); if (k) w.TA[i] = k === 2 ? b.lean : b.to % TAU;
    w.TS[i] = 0; w.Y[i] = this.floor(w.X[i], w.Z[i], w.Y[i]); this.s.landed.push(i); if (w.ST[0] && Math.abs(w.Y[i] - TABLE.susanY) < 1e-4 && w.X[i] ** 2 + w.Z[i] ** 2 < TABLE.susanR ** 2) this.s.reseat(i); this.s.still(i);
  }
  update(dt: number, vm: number, G: number) {
    const L = this.on; if (!L.length) return; const s = this.s, w = s.w, R = s.R; this.cd -= dt; this.tick++; const chain = (this.tick & 1) === 0, rim = !!w.ST[0] && R < 0.142;
    for (let k = L.length - 1; k >= 0; k--) {
      const b = L[k], i = b.i; if (!w.ST[i] || s.isTied(i)) { this.drop(i); continue; } if (b.wait > 0) { b.wait -= dt; continue; } b.t -= dt; b.free -= dt; b.cd -= dt; b.block -= dt; const S = w.S[i], y0 = w.Y[i];
      let sp = Math.hypot(b.vx, b.vz); const fl = this.floor(w.X[i], w.Z[i], y0); if (y0 > fl + 1e-4 || b.vy > 0) b.air = true; else if (y0 < fl) w.Y[i] = fl; /* 往坡上滑 */
      if (b.air) { // 在天上
        b.vy -= G * dt; let y = y0 + b.vy * dt; if (y <= fl) { y = fl; const v = -b.vy; if (v > vm * 0.16) { b.vy = v * (b.kind === 0 ? 0.42 : 0.3); s.thud(i, clamp(v / vm, 0, 1.5), S / R); } else { b.vy = 0; b.air = false; } b.vx *= 0.72; b.vz *= 0.72; if (b.kind) b.rv += b.om * 0.14; } w.Y[i] = y;
      } else if (sp > 0) { const f = (b.kind === 0 ? 0.13 : 1) * (s.icy(w.X[i], w.Z[i]) ? 0.16 : 1) * G * dt; if (sp <= f) { b.vx = b.vz = 0; sp = 0; } else { b.vx *= 1 - f / sp; b.vz *= 1 - f / sp; } }
      if (sp > 0) {
        let x = w.X[i] + b.vx * dt, z = w.Z[i] + b.vz * dt; const X0 = w.X[i], Z0 = w.Z[i], r = Math.min(w.BR[i], S * 1.6) * 0.8;
        if (chain) for (const j of this.near) { // 磕碰
          if (j === i || !w.ST[j] || s.isTied(j)) continue; const pen = this.touch(j, x, z, r, y0, y0 + w.H[i]); if (pen <= 0) continue; const nx = this.nx, nz = this.nz, vn = b.vx * nx + b.vz * nz, Sj = w.S[j], c = this.get(j); if (vn >= 0) continue; const hard = -vn;
          if (this.movable(j, R * 1.15) && Sj < S * 2.4) { const m = (Sj * Sj * Sj) / (S * S * S + Sj * Sj * Sj), was = c ? c.vx * nx + c.vz * nz : 0, rel = was - vn; if (rel <= 0) continue; const J = 1.3 * rel; b.vx += nx * J * m; b.vz += nz * J * m; if (J * (1 - m) > vm * 0.1 && !(c && c.cd > 0)) { const v = Math.min(vm * 1.2, J * (1 - m)); this.launch(j, -nx, -nz, v, R * KNOCK.hop * 0.55 * Math.min(1, v / vm), G); if (this.cd <= 0) { this.cd = 0.05; this.clacks++; s.clack(i, j, clamp(hard / vm, 0, 1)); } } }
          else { b.vx -= 1.4 * vn * nx; b.vz -= 1.4 * vn * nz; b.block = 0.12; const po = Math.min(pen, vm * 2 * dt); x += nx * po; z += nz * po; if (hard > vm * 0.25 && this.cd <= 0) { this.cd = 0.05; this.clacks++; s.clack(i, j, clamp(hard / vm, 0, 1)); } }
        }
        /* 院里的留在院里，院外的不进院；球还翻不过桌沿的时候，桌上的也掉不下去 */ const q = r * 0.6, in0 = X0 > YARD.x0 && X0 < YARD.x1 && Z0 > YARD.z0 && Z0 < YARD.z1; if (in0) { const a = clamp(x, YARD.x0 + 0.3 + q, YARD.x1 - 0.3 - q), c = clamp(z, YARD.z0 + 0.3 + q, YARD.z1 - 0.4 - q); if (a !== x) { b.vx *= -0.4; b.block = 0.12; } if (c !== z) { b.vz *= -0.4; b.block = 0.12; } x = a; z = c; } else if (x > YARD.x0 - q && x < YARD.x1 + q && z > YARD.z0 - q && z < YARD.z1 + q) { x = X0; z = Z0; b.vx *= -0.4; b.vz *= -0.4; b.block = 0.12; }
        if (rim && y0 > TABLE.y - 0.03) { const d = Math.hypot(x, z), l = TABLE.r - 0.03 - q; if (d > l) { const nx = x / d, nz = z / d, vn = b.vx * nx + b.vz * nz; x = nx * l; z = nz * l; if (vn > 0) { b.vx -= 1.5 * vn * nx; b.vz -= 1.5 * vn * nz; b.block = 0.12; } } } const far = Math.hypot(x, z); if (far > 560) { x *= 560 / far; z *= 560 / far; }
        w.X[i] = x; w.Z[i] = z;
      }
      // 姿势：跟头、滚动、晃
      if (b.kind === 0) { const h = Math.max(1e-4, w.H[i] * 0.5); const v = Math.hypot(b.vx, b.vz); if (v > 1e-6) { b.dx = b.vx / v; b.dz = b.vz / v; } b.a = (b.a + (v / h) * dt) % TAU; }
      else if (b.a < b.to) { b.a = Math.min(b.to, b.a + b.w * dt); if (b.kind === 1 && !(w.FL[i] & FL_LIE)) { const u = (b.a - b.a0) / (b.to - b.a0); w.YAW[i] = b.y0 + b.yd * u; w.PIT[i] = b.p0 * (1 - u); w.ROL[i] = b.q0 * (1 - u); } }
      else if (b.kind === 1 && b.to > 1 && !b.air && !(w.FL[i] & FL_LIE)) this.flat(b);
      b.rv += (-b.om * b.om * (b.r - b.lean) - 2 * 0.13 * b.om * b.rv) * dt; b.r = clamp(b.r + b.rv * dt, -0.6, 0.6); const grab = b.kind && !b.air && b.t > 0 && S <= R * KNOCK.pick ? 0.07 * Math.min(1, b.t * 2.5) * Math.sin(b.t * 21 + i) : 0; // 刚倒下的晃一会儿：快来
      if (s.over === i) { /* 球正从头上过：一直压着，过去了才弹回来 */ b.sq = damp(b.sq, 0.4, 16, dt); b.sv = 0; } else if (b.sq || b.sv) { const o = 24 * Math.sqrt(G / 9.8 / Math.max(0.02, R)); b.sv += (-o * o * b.sq - 0.35 * o * b.sv) * dt; b.sq = clamp(b.sq + b.sv * dt, -0.18, 0.45); if (Math.abs(b.sq) < 0.004 && Math.abs(b.sv) < 0.05 * o) b.sq = b.sv = 0; } w.TS[i] = b.sq; w.TA[i] = b.a + b.r + grab; w.TX[i] = b.dz; w.TZ[i] = -b.dx; s.landed.push(i);
      if (b.t <= 0 && !b.air && sp === 0 && (b.kind === 0 || b.a >= b.to) && Math.abs(b.r - b.lean) < 0.01 && Math.abs(b.rv) < b.om * 0.01 && !b.sq) { this.settle(b); this.drop(i); }
    }
  }
}
