/** 游戏规则与物理。纯逻辑、定步长、可复现；画面、声音都只听它发出的事件。 */
import { Rng, TAU, angDiff, clamp, damp, lerp } from '../core/math';
import { CATALOG, idx } from '../level/catalog';
import { FL_FIXED, FL_HANG, FL_LIE, FL_SUSAN, LAKE, Shape, TABLE, World, YARD, SQUARE, groundHeight } from '../level/world';
import { START, ANCHOR } from '../level/layout';
import { BEAT, CARVE, DRUM, FIRE, KNOCK, Knock, POUND, SLAM, SPIN, VAULT } from './knock';

export type SimEvent =
  | { k: 'pick'; i: number; t: number; x: number; y: number; z: number; s: number; first: boolean; combo: number }
  | { k: 'bump'; p: number; x: number; y: number; z: number; t: number }
  | { k: 'rim'; p: number } | { k: 'lose'; n: number } | { k: 'land'; p: number }
  | { k: 'dash' } | { k: 'nodash' } | { k: 'charge'; n: number } | { k: 'cake'; x: number; y: number; z: number }
  | { k: 'mile'; r: number } | { k: 'zone'; z: number } | { k: 'combo'; n: number } | { k: 'comboEnd'; n: number }
  | { k: 'sheep'; n: number; t: number } | { k: 'person'; t: number; x: number; y: number; z: number }
  | { k: 'nianSee' } | { k: 'nianBite'; /** 第几口 */ n: number } | { k: 'nianStun'; /** 怎么吓趴的：炮仗、鼓声、火 */ by: 'bang' | 'drum' | 'fire' } | { k: 'nianFear' } | { k: 'nianCaught' }
  | { k: 'loop'; n: number; big: number; /** 里头最大的一件 */ t: number; poly: number[]; ys: number[]; from: number; to: number } | { k: 'loopEnd'; n: number }
  | { k: 'knock'; /** 撞飞的是第几件、什么、多重、个头是球的几倍 */ i: number; t: number; p: number; rel: number; x: number; y: number; z: number } | { k: 'thud'; i: number; t: number; p: number; rel: number; x: number; y: number; z: number } | { k: 'clack'; a: number; b: number; p: number; x: number; y: number; z: number } | { k: 'still'; i: number }
  | { k: 'slam'; /** 多重 0~1、震松几件、圈多大（米） */ p: number; n: number; r: number; x: number; y: number; z: number } | { k: 'drum'; i: number; p: number; rel: number; x: number; y: number; z: number } | { k: 'fire'; on: number; /** 灭的时候：连滚了几件、烧了几秒 */ n: number; s: number }
  | { k: 'vault'; /** 从哪件头顶蹦过去、蹦多高（几个半径） */ i: number; t: number; h: number; rel: number; x: number; y: number; z: number } | { k: 'dive' } | { k: 'toss'; /** 撞松了又碰上，蹿起来往球上落 */ i: number; t: number; rel: number; x: number; y: number; z: number }
  | { k: 'top'; /** 合圈转成了陀螺：1 刚转起来，2 正转着又合了一圈，0 停了 */ n: number } | { k: 'slack'; /** 搭在它身上的线掉回地上：从第几点起 */ from: number } | { k: 'tableGone' } | { k: 'sec'; left: number } | { k: 'end' };

export const TUNE = {
  /** 比球小到这个份上的，粘不上了 */ tiny: 0.022,
  time: 360, r0: 0.028, pick: 0.52, pickDash: 0.7,
  /** 每一站长个的快慢 */ gain: [0.78, 1.05, 1.1, 0.47] as number[], gainExp: 0.95, parEnd: 32, parPow: 0.95, /** 落后时追得多猛、领先时压得多轻 */ band: 1.5, bandUp: 1.5, bandLo: 0.12, bandHi: 5,
  /** 桌沿的卷边：半径到这么大才翻得过去 */ rim: 0.142,
  vBase: 7.2, vExp: -0.15, dashT: 0.8, dashMul: 2.35, comboGap: 1.25,
};
/** 绕圈收线：球碰到自己刚走过的线，就合成一圈，圈里的一把收走 */
export const LOOP = {
  /** 线热乎多少秒，凉了就套不住 */ live: 14, /** 圈最小多大：跟它一样大的圆，半径是球的几倍 */ min: 1.5, /** 离自己的线多近算碰上 */ near: 1.1,
  /** 圈里多大的收得走：跟球一般大的也行（平时滚，只滚得走 0.52 倍的） */ pick: 1.15, /** 一件最多让球胖这么多 */ cap: 1.2, /** 跑在时间表前头也不压得比这更狠：圈住一把，得看得出胖了 */ floor: 0.5, /** 套几件才在引线上打个结 */ knot: 3,
};
/** 滚法：0 是没有这一批之前的样子，1 是正式的，2 再加上蹦过去、踩鼓、往下砸。下一局起作用（撒鼓在摆东西的时候定） */
export const rolling = (m: number) => { const on = m > 0; for (const q of [KNOCK, SLAM, BEAT, CARVE, SPIN, FIRE]) q.on = on; for (const q of [VAULT, POUND, DRUM]) q.on = m > 1; TUNE.gain = on ? [0.78, 1.05, 1.1, 0.47] : [1.3, 1.25, 1.25, 0.5]; };
export const ZONE_R = [0, 0.17, 1.05, 6.2];
export const MILES = [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 15, 25, 40, 60].map((d) => d); // 按半径
const rVol = (r: number) => (4 / 3) * Math.PI * r * r * r;
const volR = (v: number) => Math.cbrt((3 * v) / (4 * Math.PI));
export const vmax = (R: number) => TUNE.vBase * R * Math.pow(R / 0.025, TUNE.vExp);
export const gravity = (R: number) => 9.8 * (R < 1 ? Math.pow(R, 0.35) : Math.pow(R, 0.68));

/** 绕年兽多少弧度算捆住 */ export const WIND = 4.6;
export interface Nian { on: boolean; x: number; y: number; z: number; yaw: number; st: 'roam' | 'chase' | 'bite' | 'stun' | 'fear' | 'tied' | 'gone'; t: number; tx: number; tz: number; sp: number; s: number; /** 歇口气，这段时间不追人 */ cool: number }

export class Sim {
  w: World; g = new Rng(7);
  x = START.x; y = TABLE.y + TUNE.r0; z = START.z; vx = 0; vy = 0; vz = 0; R = TUNE.r0; vol = rVol(TUNE.r0);
  q = [0, 0, 0, 1]; grounded = false; onIce = false;
  time = 0; running = false; ended = false;
  inX = 0; inZ = 0; wantDash = false;
  private rimCd = 0;
  dashT = 0; charges = 1; regen = 0;
  combo = 0; comboT = 0; maxCombo = 0; picks = 0; sheep = 0; persons = 0; bumps = 0; dashes = 0;
  cnt: Uint16Array; /** 其中跟着饭桌一起端走的 */ swept: Uint16Array; seen: Uint8Array; zone = 0; mile = 0; stuckT = 0; bumpCd = 0; susanA = 0;
  /** 走过的路：x,y,z,R,t 一组 */
  path: number[] = [];
  /** 引线上的结：系在第几个点、那一圈套住几件、里头几件是平时滚不动的 */ knots: { i: number; n: number; big: number; t: number }[] = []; /** 从第几点起线还热乎 */ hot = 0; /** 还有几件正拽过来 */ get reeling() { return this.reel.length; } loops = 0; bestLoop = 0; private looped = 0;
  /** 合过的圈不再算数：从第 k 点往回走，直接跳到第 j 点 */ private skip = new Map<number, number>();
  /** 正被线拽过来的 */ private reel: { i: number; w: number; u: number; d: number; x: number; y: number; z: number; a: number }[] = []; private tied: Uint8Array; private nianDue = 1e9; /** 被年兽咬过几口 */ private bites = 0; /** 绕着趴下的年兽转了多少（弧度，带正负）、此刻在它哪个方向、从线的第几点绕起 */ wind = 0; wa = NaN; private wi = 0;
  nian: Nian = { on: false, x: SQUARE.x + 12, y: 0, z: SQUARE.z - 2, yaw: 0, st: 'roam', t: 0, tx: 0, tz: SQUARE.z, sp: 0, s: 1.55, cool: 0 };
  private cloud = CATALOG.map((d) => d.anim === 'float'); /** 院墙和院门挤不过去；门口的金桔要等球半米多才肯让 */ private firm = CATALOG.map((d) => d.id === 'wall' || d.id === 'gate'); private pot = CATALOG.findIndex((d) => d.id === 'kumquat'); /** 舞羊正在表演，只管跳，不躲 */ private show = CATALOG.map((d) => d.id === 'sheep_dance'); susan: number[] = []; critters: number[] = []; CV: Float32Array; HOP: Float32Array; YAW0: Float32Array;
  falling: number[] = []; /** 刚落地的，画面取走后清空 */ landed: number[] = []; fv: Float32Array;
  private squeeze = 0; private ancX = 0; private ancZ = 0; private ancT = 0; private act: number[] = []; private actT = 0; private ev: SimEvent[] = []; private secMark = 1e9;
  readonly tTable = idx('table'); readonly tNian = idx('nian'); lastSurfV = 0; kn: Knock; G = 9.8; /** 线落在多高的地方 */ lay = 0;
  /** 这一跳最高到哪、离地几秒 */ apex = 0; airT = 0; slams = 0; bounces = 0; readonly tDrum = idx('drum'); private boing = -1; private boingT = 0;
  /** 正从哪件头顶蹦过去、这一跳用多大的重力 */ over = -1; private overG = 0; private overT = 0; private overAt = -9; private ox = 0; private oz = 0; vaults = 0; /** 上回滚着的那一层有多高 */ base = TABLE.y; /** 顶着哪件、顶了几秒 */ private pushI = -1; private pushT = 0; /** 刚在这儿蹦过没挪窝的，先当墙 */ private ban = new Map<number, number>();
  /** 正往下砸；砸的是哪件 */ diving = false; private aim = -1; dives = 0; /** 撞松了又碰上，正蹿起来往球上落的 */ private tosses: { i: number; u: number; x: number; y: number; z: number; a: number; w: number }[] = []; tossed = 0; /** 线搭在哪件东西身上：第几件、从第几点到第几点 */ private drape: { i: number; a: number; b: number }[] = [];
  /** 风火轮：点着没有、烧得多旺 0~1、这一回从几时烧起、烧过的几段路（起止时刻） */ fire = 0; heat = 0; fireAt = 0; fires: number[] = []; /** 连滚多久不沾东西就断 */ get gap() { return this.fire ? FIRE.gap : TUNE.comboGap; }

  constructor(w: World) {
    this.w = w; this.cnt = new Uint16Array(CATALOG.length); this.swept = new Uint16Array(CATALOG.length); this.seen = new Uint8Array(CATALOG.length);
    this.CV = new Float32Array(w.cap * 3); this.HOP = new Float32Array(w.cap); this.fv = new Float32Array(w.cap); this.tied = new Uint8Array(w.cap); this.YAW0 = w.YAW.slice(); this.kn = new Knock(this);
    for (let i = 0; i < w.n; i++) { if (CATALOG[w.T[i]].anim === 'hop') this.critters.push(i); if (w.FL[i] & FL_SUSAN) this.susan.push(i); }
    this.path.push(ANCHOR.x, TABLE.y + 0.012, ANCHOR.z, this.R, 0);
  }
  drain(): SimEvent[] { const e = this.ev; this.ev = []; return e; }
  get left() { return Math.max(0, TUNE.time - this.time); }
  get ratio() { return this.dashT > 0 || this.topT > 0 ? TUNE.pickDash : TUNE.pick; }
  /** 陀螺：还转几秒、转得多足 0~1、往哪边转、转过几回 */ topT = 0; topK = 0; topS = 1; tops = 0;
  canPick(i: number) { const s = this.w.S[i] / this.R; return (s <= this.ratio || (s <= KNOCK.pick && this.kn.loose(i))) && !(this.w.FL[i] & FL_FIXED) && !(this.w.T[i] === this.pot && this.guard(i)); }
  /* ---- 给 knock.ts 用的 ---- */
  /** 守门的金桔：球不够大，推不开 */ guard(i: number) { const w = this.w; return KNOCK.on && w.T[i] === this.pot && this.R < 0.7 && Math.abs(w.Z[i] - YARD.z1) < 0.9 && Math.abs(w.X[i]) < 1.6; }
  isTied(i: number) { return this.tied[i] === 1; } icy(x: number, z: number) { return Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r; } /** 它一走，上面的就掉下来 */ lift(i: number) { this.unprop(i, this.act); }
  /** 落在转盘上了，跟着转 */ reseat(i: number) { const w = this.w, c = Math.cos(this.susanA), q = Math.sin(this.susanA); w.HX[i] = w.X[i] * c - w.Z[i] * q; w.HZ[i] = w.X[i] * q + w.Z[i] * c; this.YAW0[i] = w.YAW[i] - this.susanA; w.FL[i] |= FL_SUSAN; if (!this.susan.includes(i)) this.susan.push(i); }
  still(i: number) { this.ev.push({ k: 'still', i }); } thud(i: number, p: number, rel: number) { const w = this.w; this.ev.push({ k: 'thud', i, t: w.T[i], p, rel, x: w.X[i], y: w.Y[i], z: w.Z[i] }); } clack(i: number, j: number, p: number) { const w = this.w; this.ev.push({ k: 'clack', a: w.T[i], b: w.T[j], p, x: (w.X[i] + w.X[j]) / 2, y: w.Y[i] + w.H[i] * 0.5, z: (w.Z[i] + w.Z[j]) / 2 }); }

  step(dt: number) {
    const w = this.w;
    if (this.running) {
      this.time += dt;
      const l = this.left; if (l < this.secMark - 1) { this.secMark = Math.ceil(l); if (l > 0) this.ev.push({ k: 'sec', left: this.secMark }); }
    }
    // 转盘
    this.susanA += TABLE.susanW * dt; { const c = Math.cos(this.susanA), q = Math.sin(this.susanA); for (const i of this.susan) if (w.ST[i]) { w.X[i] = w.HX[i] * c + w.HZ[i] * q; w.Z[i] = -w.HX[i] * q + w.HZ[i] * c; w.YAW[i] = this.YAW0[i] + this.susanA; /* 倒扣着的，翻倒的那根轴也得跟着转 */ if (w.TA[i]) { const d = TABLE.susanW * dt, e = Math.cos(d), f = Math.sin(d), x = w.TX[i], z = w.TZ[i]; w.TX[i] = x * e + z * f; w.TZ[i] = z * e - x * f; } } }
    this.heat = damp(this.heat, this.fire, this.fire ? 3 : 1.8, dt); const R = this.R, vm0 = vmax(R), vm = vm0 * (1 + (this.zone ? FIRE.speed : 0) * this.heat), G = (this.G = gravity(R));
    // 冲刺
    if (this.running && this.charges < 1) { this.regen += dt / 9; if (this.regen >= 1) { this.regen = 0; this.charges = 1; this.ev.push({ k: 'charge', n: 1 }); } }
    if (this.wantDash && POUND.on && this.running && !this.diving && this.charges >= 1 && this.airT > 0.04 && this.y - R - this.kn.floor(this.x, this.z, this.y - R) > R * POUND.min) this.dive();
    if (this.wantDash && !(KNOCK.on && this.dashT > 0 && this.dashT < 0.25 && this.charges >= 1)) { // 上一支快放完时按的先记着，一放完就接上（旧滚法不认这一按）
      this.wantDash = false;
      if (this.dashT <= 0 && this.running) {
        if (this.charges >= 1) {
          this.charges--; this.dashT = TUNE.dashT; this.dashes++;
          let dx = this.inX, dz = this.inZ; const m = Math.hypot(dx, dz);
          if (m < 0.15) { const v = Math.hypot(this.vx, this.vz) || 1; dx = this.vx / v; dz = this.vz / v; } else { dx /= m; dz /= m; }
          this.vx = dx * vm * TUNE.dashMul; this.vz = dz * vm * TUNE.dashMul; if (this.grounded) this.vy = Math.max(this.vy, Math.sqrt(2 * G * R * 0.16));
          this.ev.push({ k: 'dash' });
          this.scare();
        } else this.ev.push({ k: 'nodash' });
      }
    }
    const dash = this.dashT > 0; if (dash) this.dashT -= dt;
    // 驱动 + 阻力（重了就慢一点）
    const kd = lerp(3.3, 1.75, clamp(Math.log10(R / 0.03) / 3, 0, 1)), ctl = this.grounded ? 1 : this.over >= 0 ? 0.8 : 0.4;
    let ix = this.running ? this.inX : 0, iz = this.running ? this.inZ : 0; const im = Math.hypot(ix, iz); if (im > 1) { ix /= im; iz /= im; }
    const top = dash ? vm * TUNE.dashMul : vm, v0 = Math.hypot(this.vx, this.vz);
    this.vx += ix * top * kd * ctl * dt; this.vz += iz * top * kd * ctl * dt;
    const dr = Math.exp(-kd * (this.grounded ? 1 : this.over >= 0 ? 0.8 : 0.35) * (im < 0.05 ? 1.25 : 1) * dt); this.vx *= dr; this.vz *= dr;
    if (CARVE.on && !dash && im > 0.6 && v0 > vm * CARVE.from && this.airT < 0.05) this.carve(ix, iz, kd, v0, vm, dt);
    this.topT -= dt; { const to = clamp(this.topT / 0.6, 0, 1); if (this.topK > 0 && to <= 0) this.ev.push({ k: 'top', n: 0 }); this.topK = this.topK < to ? Math.min(to, this.topK + dt / 0.2) : to; }
    this.vy -= (this.over >= 0 ? this.overG : G) * dt; if (this.diving) this.plunge(vm, dt);
    const ox = this.x, oy = this.y, oz = this.z;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    // 世界边缘软墙
    const rr = Math.hypot(this.x, this.z), lim = 600 - R; if (rr > lim) { const f = lim / rr; this.x *= f; this.z *= f; }
    /* 金桔都推不开的时候，蹦多高也翻不出院墙。贴着地滚的有真墙挡着，这儿不管 */ if (KNOCK.on && R < 0.7 && this.y - R > 1.2 && ox > YARD.x0 && ox < YARD.x1 && oz > YARD.z0 && oz < YARD.z1) { const a = YARD.x0 + 0.1, b = YARD.x1 - 0.1, c = YARD.z0 + 0.2, d = YARD.z1 - 0.35; if (this.x < a || this.x > b) { this.x = clamp(this.x, a, b); this.vx *= -0.3; } if (this.z < c || this.z > d) { this.z = clamp(this.z, c, d); this.vz *= -0.3; } }

    this.grounded = false; let fell = 0; this.boingT -= dt; let hit = 0, hx = 0, hy = 0, hz = 0, hn = 0, ht = -1;
    // 地面
    const gh = groundHeight(this.x, this.z);
    if (this.y - R < gh) {
      if (this.vy < -vm * 0.55) fell = clamp(-this.vy / (vm * 2.2), 0, 1);
      this.y = gh + R; if (this.vy < 0) this.vy = this.vy < -vm * 0.7 ? -this.vy * 0.26 : 0; this.grounded = true;
      if (gh > 0.01) { const e = R * 0.5, sx = (groundHeight(this.x + e, this.z) - gh) / e, sz = (groundHeight(this.x, this.z + e) - gh) / e; this.vx -= sx * G * 0.35 * dt; this.vz -= sz * G * 0.35 * dt; }
    }
    // 桌沿的卷边：太小翻不过去，软软地弹回来
    if (this.R < TUNE.rim && w.ST[0] && this.y - R > TABLE.y - R * 0.6) {
      const q = Math.hypot(this.x, this.z), lim2 = TABLE.r - 0.028 - R * 0.62; this.rimCd -= dt;
      if (q > lim2 && q < TABLE.r + R) { const nx = this.x / q, nz = this.z / q, vn = this.vx * nx + this.vz * nz; this.x = nx * lim2; this.z = nz * lim2; if (vn > 0) { this.vx -= nx * vn * 1.35; this.vz -= nz * vn * 1.35; if (vn > vm * 0.35 && this.rimCd <= 0) { this.rimCd = 0.5; this.ev.push({ k: 'rim', p: clamp(vn / vm, 0, 1) }); } } }
    }
    // 近邻表
    this.actT -= dt;
    if (this.actT <= 0) {
      const near = this.kn.near; this.actT = 0.1; this.act.length = near.length = 0; const reach = R * 1.4 + vm * TUNE.dashMul * 0.14, minS = R * TUNE.tiny;
      for (let i = 0; i < w.n; i++) { if (!w.ST[i] || w.S[i] < minS) continue; const dx = w.X[i] - this.x, dz = w.Z[i] - this.z, d = dx * dx + dz * dz, q = reach + w.BR[i] * 1.1; if (d < q * q) this.act.push(i); if (w.S[i] > R * 0.1 && d < (R * 9 + w.BR[i]) ** 2) near.push(i); }
    }
    // 转盘台面
    this.tall = false; if (w.ST[0]) { const c = this.contact({ box: false, r: TABLE.susanR, hx: 0, hz: 0, y0: TABLE.y, y1: TABLE.susanY, ox: 0, oz: 0 }, 0, 0, 0, 0, 1); if (c > 0 && this.nY > 0.6) { const a = TABLE.susanW * dt; const px = this.x, pz = this.z; this.x = px * Math.cos(a) + pz * Math.sin(a); this.z = -px * Math.sin(a) + pz * Math.cos(a); } if (c > 0) this.resolve(c, vm, G, ix, iz, dt); }
    for (let a = 0; a < this.act.length; a++) {
      const i = this.act[a]; if (!w.ST[i] || this.tied[i] || (w.FL[i] & FL_FIXED && this.R > 0.24) || (i === this.over && this.time - this.overAt < this.overT)) continue; /* 正从它头顶过，不碰它 */
      const dx = this.x - w.X[i], dz = this.z - w.Z[i], q = R + w.BR[i]; if (dx * dx + dz * dz > q * q) continue;
      const yb = w.Y[i], sc = w.SC[i]; /* 守门的金桔：球不够大的时候，蹦多高也过不去 */ this.tall = w.T[i] === this.pot && this.guard(i); if (!this.tall && (this.y - R > yb + w.H[i] || this.y + R < yb)) continue;
      const can = this.canPick(i); if (!can && this.cloud[w.T[i]]) continue; const soft = !can && (this.squeeze > 0 && w.S[i] < R * 1.5 && !this.firm[w.T[i]] && !(R < 0.6 && w.T[i] === this.pot)), sh = (w.FL[i] & FL_LIE ? w.lie : w.shapes)[w.T[i]];
      for (let s = 0; s < sh.length; s++) {
        const pen = this.contact(sh[s], w.X[i], yb, w.Z[i], w.YAW[i], sc); if (pen <= 0) continue;
        if (this.diving && i === this.aim) { this.grounded = true; break; }
        if (can && this.running) { if (KNOCK.on && !dash && !this.diving && KNOCK.toss > 0 && w.S[i] > this.R * this.ratio) this.toss(i); else this.pick(i); break; }
        if (soft) break;
        if (this.nY < 0.6 && this.leap(i, ix, iz, vm, G, dash)) break;
        const im2 = this.meet(i, pen, vm, G, ix, iz, dt); if (im2 > hit) { hit = im2; hx = this.cX; hy = this.cY; hz = this.cZ; hn = this.nY; ht = w.T[i]; }
      }
    }
    // 落地：从高处下来，砸一圈
    if (!this.grounded) { this.airT += dt; if (this.y > this.apex) this.apex = this.y; } else { this.base = this.y - R; if (this.over >= 0 && this.vy <= 0) { this.over = -1; if (!fell) fell = 0.22; } const h = (this.apex - this.y) / R; if (this.diving) this.crash(h, vm, G); else if (SLAM.on && this.running && h > SLAM.min && this.airT > 0.12) this.slam(h, vm, G); else if (fell) this.ev.push({ k: 'land', p: fell }); this.apex = this.y; this.airT = 0; }
    // 撞击
    this.bumpCd -= dt;
    if (hit > vm * 0.42 && Math.abs(hn) < 0.6 && this.bumpCd <= 0) {
      const p = clamp(hit / (vm * 1.4), 0, 1) * (this.topT > 0 ? 0.4 : 1); this.bumpCd = 0.45; this.bumps++; this.ev.push({ k: 'bump', p, x: hx, y: hy, z: hz, t: ht });
      if (p > 0.55 && !dash && this.running && this.picks > 12) { const n = Math.ceil(p * 4); this.vol *= 1 - 0.0045 * n; this.R = volR(this.vol); this.ev.push({ k: 'lose', n }); }
    }
    // 自旋：无滑动滚动
    const mx = this.x - ox, mz = this.z - oz, ds = Math.hypot(mx, mz); this.lastSurfV = ds / dt;
    if (ds > 1e-9) this.spin(mz / ds, 0, -mx / ds, (ds / R) * (this.grounded ? 1 : 0.8) * (1 - 0.8 * this.topK)); if (this.topK > 0) this.spin(0, 1, 0, TAU * SPIN.rev * this.topK * this.topS * dt); /* 陀螺只是样子，规则不看它 */
    // 三秒没挪窝：周围挡路的小东西不算数，挤出去
    this.squeeze -= dt; this.ancT += this.running && im > 0.5 ? dt : 0; if (Math.hypot(this.x - this.ancX, this.z - this.ancZ) > R * 2.2) { this.ancX = this.x; this.ancZ = this.z; this.ancT = 0; } else if (this.ancT > 2.6) { this.ancT = 0; this.squeeze = 1.6; }
    // 卡住就自己蹦一下
    if (this.running && im > 0.5 && ds / dt < vm * 0.1 && this.grounded) { this.stuckT += dt; if (this.stuckT > 1.5) { this.stuckT = 0; this.vy = Math.sqrt(2 * G * R * 1.1); this.vx += ix * vm * 0.6; this.vz += iz * vm * 0.6; } } else this.stuckT = Math.max(0, this.stuckT - dt * 2);
    // 连滚
    if (this.combo > 0) { if (this.airT < 0.25 || !KNOCK.on) this.comboT -= dt; /* 腾空的时候不算断 */ if (this.comboT <= 0) { if (this.combo >= 5) this.ev.push({ k: 'comboEnd', n: this.combo }); if (this.fire) this.out(); this.combo = 0; } }
    // 线
    /* 蹦到半空时，线自己垂到地上，不跟着悬在天上（旧滚法还是跟着球底走） */ const p = this.path, n = p.length; if (!KNOCK.on) this.lay = this.y - R; else if (this.airT > 0.05) this.lay = this.under(); else { this.lay = Math.max(this.y - R, groundHeight(this.x, this.z)); this.onto = -1; } const qx = this.x - p[n - 5], qy = this.lay - p[n - 4], qz = this.z - p[n - 3];
    if (qx * qx + qy * qy + qz * qz > R * R * 0.075) { p.push(this.x, this.lay + R * 0.001, this.z, R, this.time); /* 从桌上掉到地上：换了一层，上头那段线再也合不拢，别亮着 */ if (KNOCK.on && n >= 5 && this.kn.floor(p[n - 5], p[n - 3], p[n - 4]) - this.kn.floor(this.x, this.z, this.lay) >= R) this.hot = Math.max(this.hot, n / 5); if (KNOCK.on && this.onto < 0 && this.lay > this.kn.floor(this.x, this.z, this.lay) + R * 0.08) this.under(); if (this.onto >= 0) { const e = this.drape[this.drape.length - 1], k = n / 5; if (e && e.i === this.onto && e.b === k - 1) e.b = k; else this.drape.push({ i: this.onto, a: k, b: k }); } if (this.running) this.tie(); } while (p[this.hot * 5 + 4] < this.time - LOOP.live) this.hot++;
    this.haul(dt); this.catchUp(dt); this.kn.update(dt, vm, G); this.updCritters(dt, vm0); this.updNian(dt, vm0); this.updFalling(dt);
    const zn = R >= ZONE_R[3] ? 3 : R >= ZONE_R[2] ? 2 : R >= ZONE_R[1] ? 1 : 0; if (zn > this.zone) { this.zone = zn; this.ev.push({ k: 'zone', z: zn }); if (zn >= 2 && !this.nian.on && this.nian.st !== 'gone') { this.nian.on = true; this.nianDue = this.time + 7; } }
    while (this.mile < MILES.length && R >= MILES[this.mile]) { this.ev.push({ k: 'mile', r: MILES[this.mile] }); this.mile++; }
    /* 零点。圈已经合上、东西还在半路的，全算到手；放在这一步最后，别的事件才不会排到它后头 */ if (this.running && this.left <= 0 && !this.ended) { for (const q of this.reel) { this.tied[q.i] = 0; if (w.ST[q.i]) this.pick(q.i, true); } this.reel.length = 0; for (const q of this.tosses) { this.tied[q.i] = 0; if (w.ST[q.i]) this.pick(q.i); } this.tosses.length = 0; if (this.nian.on && this.nian.st === 'tied') this.gotNian(); this.ended = true; this.running = false; if (this.fire) this.out(); this.ev.push({ k: 'end' }); }
  }

  private tall = false; private nX = 0; private nY = 0; private nZ = 0; private cX = 0; private cY = 0; private cZ = 0;
  /** 球与形状的最近点；返回穿透深度，并写入法线和接触点 */
  private contact(s: Shape, X: number, Y: number, Z: number, yaw: number, sc: number): number {
    const co = Math.cos(yaw), si = Math.sin(yaw), R = this.R;
    const dx = this.x - X, dz = this.z - Z;
    let lx = dx * co - dz * si - s.ox * sc, lz = dx * si + dz * co - s.oz * sc; // 世界 → 局部（绕 y 旋转 yaw）
    const y0 = Y + s.y0 * sc, y1 = this.tall ? 1e3 : Y + s.y1 * sc, cy = this.y, qy = clamp(cy, y0, y1);
    let qx: number, qz: number;
    if (s.box) { qx = clamp(lx, -s.hx * sc, s.hx * sc); qz = clamp(lz, -s.hz * sc, s.hz * sc); }
    else { const d = Math.hypot(lx, lz), r = s.r * sc; if (d > r) { qx = (lx / d) * r; qz = (lz / d) * r; } else { qx = lx; qz = lz; } }
    let nx = lx - qx, ny = cy - qy, nz = lz - qz, d = Math.sqrt(nx * nx + ny * ny + nz * nz), pen: number;
    if (d > R) return 0;
    if (d < 1e-7) { // 球心在内部：从最近的面推出去
      const up = y1 - cy; let side: number;
      if (s.box) { const ex = s.hx * sc - Math.abs(lx), ez = s.hz * sc - Math.abs(lz); side = Math.min(ex, ez); if (up < side) { nx = 0; ny = 1; nz = 0; pen = up + R; } else if (ex < ez) { nx = Math.sign(lx) || 1; ny = 0; nz = 0; pen = ex + R; } else { nx = 0; ny = 0; nz = Math.sign(lz) || 1; pen = ez + R; } }
      else { const dd = Math.hypot(lx, lz); side = s.r * sc - dd; if (up < side) { nx = 0; ny = 1; nz = 0; pen = up + R; } else { nx = dd > 1e-6 ? lx / dd : 1; ny = 0; nz = dd > 1e-6 ? lz / dd : 0; pen = side + R; } }
    } else { nx /= d; ny /= d; nz /= d; pen = R - d; }
    this.nX = nx * co + nz * si; this.nY = ny; this.nZ = -nx * si + nz * co;
    lx = qx + s.ox * sc; lz = qz + s.oz * sc; this.cX = X + lx * co + lz * si; this.cY = qy; this.cZ = Z - lx * si + lz * co;
    return pen;
  }
  /** 碰上滚不走的：挪得动的，重重一下就撞飞、轻轻的就推着走；挪不动的晃一晃 */
  private meet(i: number, pen: number, vm: number, G: number, ix: number, iz: number, dt: number): number {
    const w = this.w, R = this.R, kn = this.kn, nx = this.nX, nz = this.nZ, l = Math.hypot(nx, nz);
    if (DRUM.on && this.running && w.T[i] === this.tDrum) { // 鼓：咚，弹起来
      if (this.boing === i && this.boingT > 0) return 0; const sp = Math.hypot(this.vx, this.vz), im = Math.hypot(ix, iz), f = this.diving ? DRUM.pound : this.dashT > 0 ? DRUM.dash : 1, h = Math.max(R * DRUM.h * f, w.Y[i] + w.H[i] - (this.y - R) + R * 1.4), dx = im > 0.2 ? ix / im : sp > 1e-6 ? this.vx / sp : 0, dz = im > 0.2 ? iz / im : sp > 1e-6 ? this.vz / sp : 0, v = Math.max(sp, im > 0.2 ? vm * 0.85 : 0);
      this.vx = dx * v; this.vz = dz * v; this.vy = Math.sqrt(2 * G * h); this.over = -1; this.diving = false; this.boing = i; this.boingT = 0.45; this.bounces++; this.scare('drum'); kn.rock(i, dx, dz, 1.6, G); this.apex = this.y; if (this.combo) this.comboT = this.gap; this.ev.push({ k: 'drum', i, p: Math.min(1, h / (R * 5)), rel: w.S[i] / R, x: w.X[i], y: w.Y[i] + w.H[i], z: w.Z[i] }); return 0;
    }
    if (!KNOCK.on || !this.running || l < 0.75) return this.resolve(pen, vm, G, ix, iz, dt);
    const ax = -nx / l, az = -nz / l, b = kn.get(i); if (!kn.movable(i, R) || (b && b.block > 0)) { const v = this.resolve(pen, vm, G, ix, iz, dt); if (v > vm * 0.25) kn.rock(i, ax, az, Math.min(1.5, v / vm), G); return v; }
    const rel = w.S[i] / R, mu = rel * rel * rel * 0.9, m = (mu / (1 + mu)) * (1 - FIRE.keep * this.heat), vx = this.vx, vz = this.vz, sp = Math.hypot(vx, vz) || 1, v = this.resolve(pen, vm, G, ix, iz, dt, m), po = Math.min(pen, vm * 3 * dt) * (1 - m); w.X[i] += ax * po; w.Z[i] += az * po; this.landed.push(i);
    if (v > vm * KNOCK.hit && !(b && b.cd > 0)) {
      const p = Math.min(1.6, v / vm); let dx = ax * 0.7 + (vx / sp) * 0.3, dz = az * 0.7 + (vz / sp) * 0.3; const q = Math.hypot(dx, dz) || 1; dx /= q; dz /= q;
      /* 正对着飞出去会被小羊挡住，看不见：往旁边偏一点，偏得又不出球能扫到的宽度 */ { const off = (vx * az - vz * ax) / sp, g = (Math.abs(off) > 0.12 ? -Math.sign(off) : this.g.sign()) * KNOCK.side * clamp(1.25 - Math.abs(off), 0, 1), c = Math.cos(g), z = Math.sin(g), t = dx * c - dz * z; dz = dx * z + dz * c; dx = t; }
      if (kn.launch(i, dx, dz, vm * Math.min(1.35, (p * (this.dashT > 0 || this.topT > 0 || this.heat > 0.5 ? KNOCK.far : KNOCK.fly) * 1.3) / (1 + mu)), R * KNOCK.hop * Math.min(1.2, p) * clamp(1.5 - rel * 0.85, 0.06, 1) * (rel > KNOCK.pick ? 0.3 : 1), G)) { this.ev.push({ k: 'knock', i, t: w.T[i], p, rel, x: this.cX, y: this.cY, z: this.cZ }); this.unprop(i, this.act); } return 0;
    }
    kn.shove(i, ax, az, Math.max(0, vx * ax + vz * az) * (1 - m)); return 0;
  }
  /** 吓趴年兽：它怕响，也怕火。近处放了一炮、敲了一下鼓，或者着着火滚到它跟前 */
  private scare(by: 'bang' | 'drum' | 'fire' = 'bang') { const n = this.nian, R = this.R; if (n.on && n.st !== 'stun' && n.st !== 'gone' && n.st !== 'tied' && Math.hypot(n.x - this.x, n.z - this.z) < (by === 'fire' ? R * 2 + 4 : R * 5 + 7)) { n.st = 'stun'; n.t = 9; this.wind = 0; this.wa = NaN; this.ev.push({ k: 'nianStun', by }); } }
  /** 滚不走、又没球高的：压一下，从它头顶蹦过去。已经在半空里的，没球高的都不挡路 */
  private leap(i: number, ix: number, iz: number, vm: number, G: number, dash: boolean): boolean {
    const w = this.w, R = this.R, t = w.T[i], kn = this.kn; if (!VAULT.on || !this.running || this.firm[t] || (DRUM.on && t === this.tDrum) || this.guard(i)) return false;
    const top = (w.Y[i] + w.H[i] - this.base) / R; if (top > VAULT.top) return false; if (this.diving || (this.over >= 0 && (!this.grounded || this.vy > 0))) return true; if (kn.light(i, R) || (this.ban.get(i) ?? -1) > this.time) return false;
    const vn = -(this.vx * this.nX + this.vz * this.nZ), push = -(ix * this.nX + iz * this.nZ); if (push > 0.35) { if (this.pushI !== i) { this.pushI = i; this.pushT = 0; } this.pushT += 1 / 120; } if (this.time - this.overAt < VAULT.gap || !(vn > vm * VAULT.hit || (this.pushI === i && this.pushT > VAULT.push))) return false;
    if (this.time - this.overAt < 2.5 && Math.hypot(this.x - this.ox, this.z - this.oz) < R * VAULT.stay) { this.ban.set(i, this.time + VAULT.ban); return false; }
    const h = clamp(top * VAULT.k, VAULT.lo, VAULT.hi) * (dash ? VAULT.dash : 1), T = Math.min(dash ? VAULT.maxDash : VAULT.max, 2 * Math.sqrt((2 * h * R) / G)), sp = Math.hypot(this.vx, this.vz), im = Math.hypot(ix, iz) || 1, go = sp > vm * 0.2, dx = go ? this.vx / sp : ix / im, dz = go ? this.vz / sp : iz / im, v = Math.max(sp, vm * VAULT.keep);
    if (this.R < TUNE.rim && w.ST[0] && this.base > TABLE.y - R && Math.hypot(this.x + dx * v * T, this.z + dz * v * T) > TABLE.r - 0.03 - R * 0.7) return false; // 会撞在桌沿上，不蹦
    this.vx = dx * v; this.vz = dz * v; this.overT = T; this.overG = (8 * h * R) / (T * T); this.vy = (this.overG * T) / 2; this.over = i; this.overAt = this.time; this.ox = this.x; this.oz = this.z; this.pushI = -1; this.pushT = 0; this.vaults++; this.apex = this.y; kn.press(i, 0.32); if (this.combo) this.comboT = Math.max(this.comboT, 0.6);
    this.ev.push({ k: 'vault', i, t, h, rel: w.S[i] / R, x: this.cX, y: this.cY, z: this.cZ }); return true;
  }
  /** 半空里点了炮仗：瞄准正底下最大的那件，直直砸下去 */
  private dive() {
    const w = this.w, R = this.R; this.wantDash = false; this.charges--; this.dashes++; this.dives++; this.diving = true; this.dashT = 0; this.aim = -1; let bs = 0;
    for (const i of this.act) { if (!w.ST[i] || this.tied[i] || w.FL[i] & (FL_FIXED | FL_HANG) || w.S[i] > R * POUND.pick || w.S[i] < R * 0.2 || w.Y[i] > this.y || !this.kn.movable(i, R)) continue; const d = Math.hypot(w.X[i] - this.x, w.Z[i] - this.z); if (d > R * 1.1 + w.BR[i] * 0.7) continue; const v = w.S[i] / R + (i === this.over ? 0.6 : 0) - (d / R) * 0.25; if (v > bs) { bs = v; this.aim = i; } }
    this.ev.push({ k: 'dive' }); this.scare();
  }
  private plunge(vm: number, dt: number) { const w = this.w, i = this.aim, h = Math.max(0, this.y - this.R - this.kn.floor(this.x, this.z, this.y - this.R)); this.vy = Math.min(this.vy, -Math.max(vm * 2.4, h / POUND.t)); const k = i >= 0 && w.ST[i] ? 9 : 0; this.vx = damp(this.vx, k ? (w.X[i] - this.x) * k : this.vx * 0.4, 20, dt); this.vz = damp(this.vz, k ? (w.Z[i] - this.z) * k : this.vz * 0.4, 20, dt); }
  /** 砸到底：底下那件归你，周围震一圈，剩下的劲接着往前冲 */
  private crash(h: number, vm: number, G: number) {
    const w = this.w, i = this.aim; this.diving = false; this.over = -1; this.aim = -1; this.vy = Math.min(Math.max(0, this.vy), Math.sqrt(2 * G * this.R * 0.2)); /* 砸到底只轻轻一颠 */ if (i >= 0 && w.ST[i] && !this.tied[i]) this.pick(i);
    let dx = this.inX, dz = this.inZ; const m = Math.hypot(dx, dz); if (m < 0.15) { const p = this.path, n = p.length; dx = n > 10 ? this.x - p[n - 10] : 0; dz = n > 10 ? this.z - p[n - 8] : 1; } const q = Math.hypot(dx, dz) || 1; this.vx = (dx / q) * vm * TUNE.dashMul; this.vz = (dz / q) * vm * TUNE.dashMul; this.dashT = POUND.dash; this.slam(Math.max(h, POUND.h), vm, G);
  }
  /** 松了的又碰上：蹿起来翻个身，落到球上 */
  private toss(i: number) { const w = this.w; this.tied[i] = 1; const a = w.TA[i]; this.kn.drop(i); w.TA[i] = a; w.TS[i] = 0; this.tossed++; this.tosses.push({ i, u: 0, x: w.X[i], y: w.Y[i], z: w.Z[i], a, w: a > Math.PI ? TAU * 2 - a : TAU - a }); this.comboT = this.gap + KNOCK.toss; this.ev.push({ k: 'toss', i, t: w.T[i], rel: w.S[i] / this.R, x: w.X[i], y: w.Y[i] + w.H[i] * 0.5, z: w.Z[i] }); }
  private catchUp(dt: number) {
    const L = this.tosses, w = this.w, R = this.R; if (!L.length) return; const sp = Math.hypot(this.vx, this.vz) || 1, f = this.vx / sp, g = this.vz / sp; for (let k = L.length - 1; k >= 0; k--) {
      const q = L[k], i = q.i; if (!w.ST[i]) { this.tied[i] = 0; L.splice(k, 1); continue; } q.u += dt / KNOCK.toss; const u = Math.min(1, q.u), e = u * u * (3 - 2 * u); w.X[i] = lerp(q.x, this.x + f * R * 0.75, e); w.Z[i] = lerp(q.z, this.z + g * R * 0.75, e); w.Y[i] = lerp(q.y, this.y + R * 0.7 - w.H[i] * 0.5, e) + Math.sin(u * Math.PI) * R * KNOCK.arc; w.TA[i] = q.a + q.w * u; this.landed.push(i); if (u >= 1) { this.tied[i] = 0; L.splice(k, 1); if (this.running) this.pick(i); }
    }
  }
  /** 腾空的时候，线落在底下哪一层：正底下那件的顶上，没有就是地上 */ private onto = -1;
  private under() { const w = this.w, y = this.y - this.R; let h = this.kn.floor(this.x, this.z, y); this.onto = -1; for (const i of this.act) { if (!w.ST[i] || this.tied[i] || w.FL[i] & FL_HANG || w.S[i] < this.R * 0.3) continue; const t = w.Y[i] + w.H[i]; if (t <= h || t > y + this.R * 1.2) continue; const dx = this.x - w.X[i], dz = this.z - w.Z[i], c = Math.cos(w.YAW[i]), q = Math.sin(w.YAW[i]), lx = dx * c - dz * q, lz = dx * q + dz * c, sc = w.SC[i]; for (const s of (w.FL[i] & FL_LIE ? w.lie : w.shapes)[w.T[i]]) if (s.box ? Math.abs(lx - s.ox * sc) < s.hx * sc && Math.abs(lz - s.oz * sc) < s.hz * sc : Math.hypot(lx - s.ox * sc, lz - s.oz * sc) < s.r * sc) { h = Math.max(h, w.Y[i] + s.y1 * sc); this.onto = i; } } return h; }
  /** 从高处砸下来：地上砸出个坑，圈里滚得走的都蹦起来，往球要去的地方落；大一号的也松了 */
  private slam(h: number, vm: number, G: number) {
    const w = this.w, R = this.R, kn = this.kn, r = clamp(SLAM.r0 + h * SLAM.k, SLAM.r1, SLAM.r2) * R, y = this.y - R, L: [number, number, number, number][] = []; this.slams++; let n = 0;
    for (const i of kn.near) { if (!w.ST[i] || this.tied[i] || Math.abs(w.Y[i] - y) > R * 0.9) continue; const dx = w.X[i] - this.x, dz = w.Z[i] - this.z, d = Math.hypot(dx, dz) || 1e-6; if (d - w.BR[i] * 0.6 < r) L.push([i, dx / d, dz / d, d]); } L.sort((a, b) => w.S[b[0]] - w.S[a[0]]);
    for (const [i, dx, dz, d] of L) { const rel = w.S[i] / R, k = clamp(1.15 - d / r, 0.15, 1), t = Math.max(0, d / R - 1) * SLAM.lag; if (!kn.movable(i, R) || rel > KNOCK.pick || n >= SLAM.most) { kn.rock(i, dx, dz, k * 1.6, G); continue; }
      const hop = R * SLAM.hop * (0.75 + this.g.next() * 0.5) * clamp(1.35 - rel * 0.6, 0.4, 1), T = 2 * Math.sqrt((2 * hop) / G), ahead = Math.min(0.75, T + t) * SLAM.lead, out = R * (SLAM.out + this.g.next() * 0.5), ex = this.x + this.vx * ahead + dx * out - w.X[i], ez = this.z + this.vz * ahead + dz * out - w.Z[i], e = Math.hypot(ex, ez) || 1; if (kn.launch(i, ex / e, ez / e, Math.min(e / T, vm * 1.9), hop, G, 1, t)) n++; }
    this.ev.push({ k: 'slam', p: clamp(h / 4.5, 0.25, 1), n, r, x: this.x, y, z: this.z });
  }
  /** 这一刻是不是着着火在滚 */ burnt = (t: number) => { if (this.fire && t >= this.fireAt) return true; const F = this.fires; for (let k = F.length - 2; k >= 0; k -= 2) if (t >= F[k]) return t <= F[k + 1]; return false; };
  /** 风火轮灭了 */ private out() { this.fires.push(this.fireAt, this.time); this.ev.push({ k: 'fire', on: 0, n: this.combo, s: this.time - this.fireAt }); this.fire = 0; }
  private resolve(pen: number, vm: number, G: number, ix: number, iz: number, dt: number, /** 对方让几成：1 是墙 */ m = 1): number {
    const nx = this.nX, ny = this.nY, nz = this.nZ;
    const po = Math.min(pen, vm * 3 * dt) * m; this.x += nx * po; this.y += ny * po; this.z += nz * po; // 一步最多推这么远：从大东西里出来是滑出来，不是一下弹出好几米
    if (this.diving) { /* 往下砸的劲特别大，不能变成弹起来的劲：碰着顶面就算到底，蹭着侧面只挪开 */ if (ny > 0.3) { this.vy = 0; this.grounded = true; } return 0; }
    const vn = this.vx * nx + this.vy * ny + this.vz * nz;
    if (ny > 0.45) this.grounded = true;
    if (vn < 0) { const e = this.topT > 0 ? 0 : -vn > vm * 0.42 && ny < 0.6 ? 0.42 : 0; const j = -(1 + e) * vn * m; this.vx += nx * j; this.vy += ny * j; this.vz += nz * j; }
    // 往台阶上顶的时候，滚动摩擦会把球带上去
    if (ny > 0.06 && ny < 0.92) { const push = -(ix * nx + iz * nz); if (push > 0.2) { this.vy += push * (G * 1.25 + vm * 3.2) * dt; this.grounded = true; } }
    return vn < 0 ? -vn : 0;
  }
  /** 拐弯不掉速：拐多急都不丢拐弯前的那点速度，往摇杆那边再多拧一点；撞着东西丢的不还，掉头也照旧 */
  private carve(ix: number, iz: number, kd: number, v0: number, vm: number, dt: number) {
    const to = angDiff(Math.atan2(this.vx, this.vz), Math.atan2(ix, iz)), lag = Math.abs(to); if (lag < 0.12 || lag > CARVE.most) return;
    const e = Math.sign(to) * Math.min(lag, CARVE.tight * kd * Math.sin(Math.min(lag, 1.57)) * dt), c = Math.cos(e), q = Math.sin(e), x = this.vx, z = this.vz, v = Math.hypot(x, z), k = Math.max(1, Math.min(v0, vm * CARVE.hold) / v); this.vx = (x * c + z * q) * k; this.vz = (z * c - x * q) * k;
  }
  private spin(ax: number, ay: number, az: number, ang: number) {
    const h = ang / 2, s = Math.sin(h), c = Math.cos(h), bx = ax * s, by = ay * s, bz = az * s, [x, y, z, w] = this.q;
    const q = [c * x + bx * w + by * z - bz * y, c * y + by * w + bz * x - bx * z, c * z + bz * w + bx * y - by * x, c * w - bx * x - by * y - bz * z];
    const l = Math.hypot(q[0], q[1], q[2], q[3]); for (let i = 0; i < 4; i++) this.q[i] = q[i] / l;
  }

  /** 时间表上此刻“应该”有多大 */
  par(t = this.time) { return TUNE.r0 * Math.exp(Math.log(TUNE.parEnd / TUNE.r0) * Math.pow(clamp(t / TUNE.time, 0, 1), TUNE.parPow)); }
  gainOf(s: number, R = this.R, lo = TUNE.bandLo) { const q = this.par() / R, k = clamp(Math.pow(q, q > 1 ? TUNE.band : TUNE.bandUp), lo, TUNE.bandHi); return k * TUNE.gain[this.zone] * 8 * s * s * s * Math.pow(Math.max(1, (0.5 * R) / s), TUNE.gainExp); }
  private pick(i: number, looped = false, /** 撞松了才滚得走的 */ loose = !looped && this.w.S[i] > this.R * this.ratio) {
    const w = this.w, t = w.T[i], d = CATALOG[t]; w.ST[i] = 0;
    const s = w.S[i], first = !this.seen[t]; this.seen[t] = 1; this.cnt[t]++; this.picks++; this.kn.drop(i);
    this.vol += looped ? Math.min(this.gainOf(s, this.R, Math.max(TUNE.bandLo, LOOP.floor)), this.vol * LOOP.cap) : this.gainOf(loose ? Math.min(s, this.R * KNOCK.as) : s); this.R = volR(this.vol);
    this.combo++; if (FIRE.on && !this.fire && this.combo >= FIRE.at) { this.fire = 1; this.fireAt = this.time; this.ev.push({ k: 'fire', on: 1, n: this.combo, s: 0 }); } this.comboT = this.gap; if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (this.combo === 10 || this.combo === 25 || this.combo === 50 || this.combo === 100 || (this.combo > 100 && this.combo % 100 === 0)) { this.ev.push({ k: 'combo', n: this.combo }); /* 连滚攒出一支炮仗 */ if (this.charges < 3) { this.charges++; this.regen = 0; this.ev.push({ k: 'charge', n: this.charges }); } }
    if (this.drape.length) this.unhook(i); this.ev.push({ k: 'pick', i, t, x: w.X[i], y: w.Y[i] + w.H[i] * 0.5, z: w.Z[i], s, first, combo: this.combo });
    if (d.sheep) { this.sheep++; this.ev.push({ k: 'sheep', n: this.sheep, t }); }
    if (d.person) { this.persons++; this.ev.push({ k: 'person', t, x: w.X[i], y: w.Y[i] + w.H[i], z: w.Z[i] }); }
    if (d.charge && this.charges < 3) { this.charges++; this.regen = 0; this.ev.push({ k: 'charge', n: this.charges }); }
    if (d.cake) this.ev.push({ k: 'cake', x: w.X[i], y: w.Y[i] + w.H[i], z: w.Z[i] });
    // 桌子被滚走时，桌上的一起走
    if (t === this.tTable) for (let j = 0; j < w.n; j++) if (w.ST[j] && w.Y[j] > 0.7 && w.Y[j] < 1.4 && Math.hypot(w.X[j], w.Z[j]) < 1.25) { if (w.FL[j] & FL_FIXED) { this.falling.push(j); this.fv[j] = 0; continue; } w.ST[j] = 0; this.cnt[w.T[j]]++; this.swept[w.T[j]]++; this.picks++; const q = CATALOG[w.T[j]]; if (q.sheep) this.sheep++; if (q.person) this.persons++; }
    if (t === this.tTable) { const p = this.path; for (let k = 0; k < p.length; k += 5) if (p[k + 1] > 0.02 && p[k + 1] < 1.2 && Math.hypot(p[k], p[k + 2]) < 3) p[k + 1] = 0.004; this.ev.push({ k: 'tableGone' }); }
    this.unprop(i, this.act);
  }
  private unhook(i: number) { const p = this.path; let from = 1e9; this.drape = this.drape.filter((e) => { if (e.i !== i) return true; for (let k = e.a; k <= e.b; k++) { p[k * 5 + 1] = this.kn.floor(p[k * 5], p[k * 5 + 2], p[k * 5 + 1] /* 桌上的落回桌面，别穿到桌底下 */) + p[k * 5 + 3] * 0.001; } from = Math.min(from, e.a); return false; }); if (from < 1e9) this.ev.push({ k: 'slack', from }); }
  /** 下面被抽走，上面的掉下来 */
  private unprop(i: number, near: ArrayLike<number>) {
    const w = this.w, rx = w.BR[i]; for (let k = 0; k < near.length; k++) { const j = near[k]; if (w.ST[j] && !this.tied[j] && !(w.FL[j] & (FL_HANG | FL_SUSAN)) && w.Y[j] > w.Y[i] + 0.002 && w.Y[j] < w.Y[i] + w.H[i] * 1.6 && Math.abs(w.X[j] - w.X[i]) < (rx + w.BR[j]) * 0.8 && Math.abs(w.Z[j] - w.Z[i]) < (rx + w.BR[j]) * 0.8 && !this.kn.get(j) && !this.falling.includes(j)) { this.falling.push(j); this.fv[j] = 0; } }
  }
  /** 线绕成圈了没有：顺着热乎的线往回走，球碰到哪一点，就从那一点合上 */
  private tie() {
    const p = this.path, k = p.length / 5 - 1, R = this.R, X = this.x, Z = this.z, old = this.time - LOOP.live, /* 在哪一层滚着。旧滚法比的是球底 */ level = (x: number, y: number, z: number) => (KNOCK.on ? this.kn.floor(x, z, y) : y), fl = level(X, this.y - R, Z); let len = 0, A = 0, cx = 0, cz = 0;
    for (let i = k; i > 0; ) {
      const h = this.skip.get(i) ?? i - 1, q = h * 5; if (p[q + 4] < old) return; const x = p[q] - X, z = p[q + 2] - Z; A += cx * z - x * cz; len += Math.hypot(x - cx, z - cz);
      if (len > R * 7 && x * x + z * z < (LOOP.near * R) ** 2 && Math.abs(A) > 2 * Math.PI * (LOOP.min * R) ** 2 && Math.abs(level(p[q], p[q + 1], p[q + 2]) - fl) < R) { this.close(k, h); return; }
      cx = x; cz = z; i = h;
    }
  }
  /** 合上：圈里收得走的全拽过来，引线上系个结 */
  private close(k: number, h: number, beast = false) {
    const p = this.path, w = this.w, R = this.R, y = KNOCK.on ? this.kn.floor(this.x, this.z, this.y - R) : this.y - R, P: number[] = [], Y: number[] = [], add = (i: number) => { P.push(p[i * 5], p[i * 5 + 2]); Y.push(p[i * 5 + 1]); }; /* 往回走可能一步跳过 h（绕年兽的半道上又合过一个圈），所以只能判“过没过”，不能判“到没到”，不然走不到头 */ let i0 = k; for (; i0 > h; i0 = this.skip.get(i0) ?? i0 - 1) add(i0); h = i0; add(h); this.skip.set(k, h);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const N = P.length; for (let m = 0; m < N; m += 2) { x0 = Math.min(x0, P[m]); x1 = Math.max(x1, P[m]); z0 = Math.min(z0, P[m + 1]); z1 = Math.max(z1, P[m + 1]); }
    const within = (X: number, Z: number) => { if (X < x0 || X > x1 || Z < z0 || Z > z1) return false; let c = false; for (let m = 0, n = N - 2; m < N; n = m, m += 2) { const a = P[m + 1], b = P[n + 1]; if (a > Z !== b > Z && X < ((P[n] - P[m]) * (Z - a)) / (b - a) + P[m]) c = !c; } return c; };
    const got: number[] = [], near: number[] = []; let big = 0; for (let i = 0; i < w.n; i++) {
      if (!w.ST[i] || this.tied[i] || !within(w.X[i], w.Z[i])) continue; near.push(i); const s = w.S[i], t = w.T[i]; if (w.FL[i] & FL_FIXED || s > R * LOOP.pick || s < R * 0.03 || w.Y[i] < y - R * 1.5 || w.Y[i] > y + R * 2.2 || this.cloud[t] || this.firm[t] || (t === this.pot && R < 0.6 && w.Z[i] > YARD.z1) /* 守门的那几盆，得滚大了撞开 */) continue; got.push(i); if (s > R * TUNE.pick) big++;
    }
    const D = (i: number) => Math.hypot(w.X[i] - this.x, w.Z[i] - this.z); got.sort((a, b) => D(a) - D(b)); for (const i of got) { this.tied[i] = 1; w.TA[i] = 0; }
    got.forEach((i, m) => { if (w.T[i] === this.tTable) { this.tied[i] = 0; this.pick(i, true); return; } if (!w.ST[i]) { this.tied[i] = 0; return; } this.unprop(i, near); let q = this.susan.indexOf(i); if (q >= 0) this.susan.splice(q, 1); q = this.falling.indexOf(i); if (q >= 0) this.falling.splice(q, 1); this.reel.push({ i, w: 0.14 + (0.62 * m) / Math.max(8, got.length), u: 0, d: clamp(0.24 + (D(i) / R) * 0.022, 0.24, 0.6), x: w.X[i], y: w.Y[i], z: w.Z[i], a: w.YAW[i] }); });
    let top = -1; for (const i of got) if (top < 0 || w.S[i] > w.S[top]) top = i; const n = this.nian, nian = beast || (n.on && n.st !== 'gone' && n.st !== 'tied' && within(n.x, n.z) && n.s < R * 1.75); if (nian) { n.st = 'tied'; n.t = 3; big++; }
    this.loops++; const c = got.length + (nian ? 1 : 0); if (c > this.bestLoop) this.bestLoop = c; this.looped = c;
    if (c >= LOOP.knot || big) { this.knots.push({ i: k, n: c, big, t: nian ? this.tNian : w.T[top] }); if (SPIN.on) { let a = 0; for (let m = 0, n = N - 2; m < N; n = m, m += 2) a += P[n] * P[m + 1] - P[m] * P[n + 1]; this.topS = a < 0 ? -1 : 1; this.tops++; this.ev.push({ k: 'top', n: this.topT > 0 ? 2 : 1 }); this.topT = SPIN.t; } }
    this.ev.push({ k: 'loop', n: c, big, t: nian ? this.tNian : top < 0 ? -1 : w.T[top], poly: P, ys: Y, from: h, to: k });
  }
  /** 线一收，套住的蹦着过来 */
  private haul(dt: number) {
    const L = this.reel, w = this.w; if (!L.length) return; for (let k = 0; k < L.length; k++) {
      const q = L[k], i = q.i; if (!w.ST[i]) { this.tied[i] = 0; L.splice(k--, 1); continue; } if (q.w > 0) { q.w -= dt; this.landed.push(i); w.YAW[i] = q.a + Math.sin(this.time * 46 + i) * 0.12; continue; }
      q.u += dt / q.d; const u = Math.min(1, q.u), e = u * u * (1.6 - 0.6 * u), dx = this.x - q.x, dz = this.z - q.z, d = Math.hypot(dx, dz) || 1, f = Math.max(0, d - this.R * 0.96) / d; w.X[i] = q.x + dx * f * e; w.Z[i] = q.z + dz * f * e; w.Y[i] = Math.max(0, lerp(q.y, this.y - w.H[i] * 0.5, e) + Math.sin(u * Math.PI) * this.R * 0.5); w.YAW[i] = q.a + u * 2.2; this.landed.push(i);
      if (u >= 1) { this.tied[i] = 0; L.splice(k--, 1); if (this.running) this.pick(i, true); }
    }
    if (!L.length) this.ev.push({ k: 'loopEnd', n: this.looped });
  }
  private updFalling(dt: number) {
    for (let k = this.falling.length - 1; k >= 0; k--) {
      const i = this.falling[k], w = this.w; if (!w.ST[i]) { this.falling.splice(k, 1); continue; }
      const base = w.Y[i] > TABLE.y - 0.01 && w.ST[0] && Math.hypot(w.X[i], w.Z[i]) < TABLE.r ? TABLE.y : groundHeight(w.X[i], w.Z[i]);
      this.fv[i] -= (base === TABLE.y ? 3 : 9.8) * dt; w.Y[i] += this.fv[i] * dt; if (w.Y[i] <= base) { w.Y[i] = base; this.falling.splice(k, 1); this.landed.push(i); }
    }
  }
  /** 羊和鸡：平时蹦跶，球一近就跑 */
  private updCritters(dt: number, vm: number) {
    const w = this.w, R = this.R, C = this.CV;
    for (const i of this.critters) {
      if (!w.ST[i] || this.tied[i] || this.kn.get(i)) continue; /* 还没开始滚：镜头贴着小未，桌上跟前的先站着，不然会走过来挡脸 */ if (!this.running && w.Y[i] > 0.5 && Math.hypot(w.X[i] - this.x, w.Z[i] - this.z) < 0.5) continue; const s = w.S[i]; if (s < R * 0.03 || s > R * 14) continue;
      const dx = w.X[i] - this.x, dz = w.Z[i] - this.z, d = Math.hypot(dx, dz) || 1e-6; if (d > R * 46 + 1) continue;
      const k = i * 3; C[k + 2] -= dt; let sp = Math.hypot(C[k], C[k + 1]);
      const near = d - R < R * 3.4 + s * 5 && Math.abs(w.Y[i] - (this.y - R)) < R * 2 + s * 4, can = s <= R * TUNE.pick;
      if (near && can && !this.show[w.T[i]]) { // 逃
        const v = Math.min(vm * 0.6, s * 17), a = Math.atan2(dz, dx) + Math.sin(this.time * 3.1 + i) * 0.7; C[k] = damp(C[k], Math.cos(a) * v, 7, dt); C[k + 1] = damp(C[k + 1], Math.sin(a) * v, 7, dt); C[k + 2] = 0.4;
      } else if (C[k + 2] <= 0) { // 发呆 / 溜达
        if (sp > s * 0.4 || this.g.next() < 0.4) { C[k] = C[k + 1] = 0; C[k + 2] = this.g.range(0.5, 2.2); }
        else { const hx = w.HX[i] - w.X[i], hz = w.HZ[i] - w.Z[i], a = Math.hypot(hx, hz) > s * 9 ? Math.atan2(hz, hx) : this.g.range(0, TAU), v = s * 3.2; C[k] = Math.cos(a) * v; C[k + 1] = Math.sin(a) * v; C[k + 2] = this.g.range(0.5, 1.3); }
      }
      sp = Math.hypot(C[k], C[k + 1]);
      if (sp > s * 0.2) {
        let nx = w.X[i] + C[k] * dt, nz = w.Z[i] + C[k + 1] * dt;
        if (w.Y[i] > 0.5 && w.ST[0]) { /* 被撞到界外的，只拦着不让再往外，不往里拽 */ const r = Math.hypot(nx, nz), o = KNOCK.on ? Math.hypot(w.X[i], w.Z[i]) : 1, c = clamp(r, Math.min(0.56, o), Math.max(1.06, o)) / (r || 1); nx *= c; nz *= c; }
        else if (w.HX[i] > YARD.x0 && w.HX[i] < YARD.x1 && w.HZ[i] > YARD.z0 && w.HZ[i] < YARD.z1) { const a = KNOCK.on ? w.X[i] : 0, b = KNOCK.on ? w.Z[i] : 0; nx = clamp(nx, Math.min(YARD.x0 + 0.6, a), Math.max(YARD.x1 - 0.6, a)); nz = clamp(nz, Math.min(YARD.z0 + 0.6, b), Math.max(YARD.z1 - 0.7, b)); }
        w.X[i] = nx; w.Z[i] = nz; w.YAW[i] += angDiff(w.YAW[i], Math.atan2(C[k], C[k + 1])) * Math.min(1, dt * 10); this.HOP[i] = (this.HOP[i] + dt * clamp(sp / (s * 5), 1.6, 3.6)) % 1;
      } else this.HOP[i] = this.HOP[i] > 0.02 ? Math.min(1, this.HOP[i] + dt * 2.6) % 1 : 0;
    }
  }
  private updNian(dt: number, vm: number) {
    const n = this.nian; if (!n.on || n.st === 'gone' || !this.running) return;
    const R = this.R, dx = this.x - n.x, dz = this.z - n.z, d = Math.hypot(dx, dz), can = n.s <= R * TUNE.pick; n.t -= dt; n.cool -= dt;
    /* 人还在院里就先等着，出了院门再来 */ const home = this.x > YARD.x0 - 0.4 && this.x < YARD.x1 + 0.4 && this.z > YARD.z0 - 0.4 && this.z < YARD.z1 + 1.5; if (home && this.nianDue < 1e9) this.nianDue = Math.max(this.nianDue, this.time + 4);
    let want = 0, a = n.yaw;
    if (n.st === 'tied') { // 被线捆住了，直接拽过来
      const k = Math.min(1, dt * 7), g = R + n.s * 0.6; n.sp = 0; n.y = Math.max(0, n.y + (Math.sin(clamp((3 - n.t) * 3, 0, 1) * Math.PI) * R * 0.8 - n.y) * k); if (d > g) { n.x += (dx / d) * Math.max(vm * 1.6, d * 4) * dt; n.z += (dz / d) * Math.max(vm * 1.6, d * 4) * dt; }
      if (d <= g * 1.1 || n.t <= 0) this.gotNian(); return;
    }
    // 进了庙会街，它一定会来：离得远就挪到街上看得见的地方，再扑过来
    if (this.time > this.nianDue && n.st === 'roam' && !can) { this.nianDue = 1e9; if (d > 44 || d < 16) { let b = -1; /* 人离街还远：过会儿再看 */ if (Math.hypot(this.x - SQUARE.x, this.z - clamp(this.z, 38, 194)) > 42) this.nianDue = this.time + 3; else for (let z = 38; z < 196; z += 3) { const q = Math.hypot(SQUARE.x - this.x, z - this.z), v = q < 24 || q > 44 ? -1 : 1 + ((z - this.z) * this.vz > 0 ? 1 : 0) - Math.abs(q - 32) * 0.02; if (v > b) { b = v; n.x = SQUARE.x + this.g.range(-3, 3); n.z = z; } } } n.cool = 0; }
    if (n.st === 'stun') { // 趴着的时候绕它大半圈，线自己就收紧了
      const b = Math.atan2(dx, dz); if (d > R + n.s * 1.15 + Math.max(R * 4.5, 8)) this.wa = NaN; else { if (this.wa === this.wa) { const o = Math.abs(this.wind); this.wind += angDiff(this.wa, b); if (Math.abs(this.wind) > o) n.t += dt * 0.6; /* 只要还在绕，它就醒得慢 */ } else { this.wind = 0; this.wi = this.path.length / 5 - 1; } this.wa = b; const k = this.path.length / 5 - 1; if (Math.abs(this.wind) > WIND && k - this.wi > 6) { this.close(k, this.wi, true); return; } }
      if (n.t <= 0) { n.st = 'roam'; n.cool = 4; }
    }
    else if (can && n.st !== 'fear') { n.st = 'fear'; this.ev.push({ k: 'nianFear' }); }
    if (n.st === 'roam') { if (n.t <= 0 || Math.hypot(n.tx - n.x, n.tz - n.z) < 3) { n.t = 6; n.tx = SQUARE.x + this.g.range(-7, 7); n.tz = this.g.range(34, 196); } a = Math.atan2(n.tx - n.x, n.tz - n.z); want = 4.5; if (d < 46 && R > 0.95 && n.cool <= 0 && !home && this.bites < 2) { n.st = 'chase'; n.t = 9; this.ev.push({ k: 'nianSee' }); /* 兜里空着就送一支，不然没法应付 */ if (!this.charges) { this.charges = 1; this.regen = 0; this.ev.push({ k: 'charge', n: 1 }); } } }
    else if (n.st === 'chase') { a = Math.atan2(dx, dz); want = Math.max(6, vm * 0.93); if (n.t <= 0) { n.st = 'roam'; n.t = 5; n.cool = 5; } }
    else if (n.st === 'bite') { a = Math.atan2(-dx, -dz); want = vm * 0.9; if (n.t <= 0) { n.st = 'roam'; n.t = 6; n.cool = 7; } }
    else if (n.st === 'fear') { a = d < 70 + R * 4 ? Math.atan2(-dx, -dz) + Math.sin(this.time * 1.7) * 0.6 : n.yaw; const rr = Math.hypot(n.x, n.z - SQUARE.z); if (rr > 210) a = Math.atan2(-n.x, SQUARE.z - n.z); want = d < 70 + R * 4 ? vm * 0.7 : 0; }
    n.sp = damp(n.sp, want, 3, dt); n.yaw += angDiff(n.yaw, a) * Math.min(1, dt * 4.5); n.x += Math.sin(n.yaw) * n.sp * dt; n.z += Math.cos(n.yaw) * n.sp * dt;
    /* 院门上贴着春联，它进不来 */ { const m = n.s * 0.9, a0 = YARD.x0 - m, a1 = YARD.x1 + m, b0 = YARD.z0 - m, b1 = YARD.z1 + m; if (n.x > a0 && n.x < a1 && n.z > b0 && n.z < b1) { const q = [n.x - a0, a1 - n.x, n.z - b0, b1 - n.z], k = q.indexOf(Math.min(...q)); if (k === 0) n.x = a0; else if (k === 1) n.x = a1; else if (k === 2) n.z = b0; else n.z = b1; if (n.st === 'chase') { n.st = 'roam'; n.t = 5; n.cool = 4; } } }
    if (this.fire && !can && (n.st === 'chase' || (n.st === 'roam' && n.cool <= 0))) this.scare('fire');
    if (d < R + n.s * 1.15 && Math.abs(this.y - R - n.y) < n.s * 2 + R) {
      if (can) this.gotNian();
      else if ((n.st === 'chase' || n.st === 'roam') && this.bites < 2 && !this.fire /* 着着火，它不敢下口 */) { n.st = 'bite'; n.t = 7; /* 头一口只吓一跳，不缩圈；最多咬两口 */ if (++this.bites > 1) { this.vol *= 0.88; this.R = volR(this.vol); } const k = vm * 1.5 / (d || 1); this.vx += dx * k; this.vz += dz * k; this.vy = Math.sqrt(2 * gravity(R) * R * 0.7); this.ev.push({ k: 'nianBite', n: this.bites }); }
      else { const k = (R + n.s * 1.15 - d) / (d || 1); this.x += dx * k; this.z += dz * k; }
    }
  }
  /** 年兽到手：滚走的、捆住的都算 */
  private gotNian() {
    const n = this.nian; n.st = 'gone'; n.on = false; this.cnt[this.tNian]++; this.seen[this.tNian] = 1; this.picks++; this.vol += Math.min(this.gainOf(n.s) * 3, this.vol * 1.5); this.R = volR(this.vol); this.combo++; this.comboT = 3;
    this.ev.push({ k: 'pick', i: -1, t: this.tNian, x: n.x, y: n.y + n.s, z: n.z, s: n.s, first: true, combo: this.combo }); this.ev.push({ k: 'nianCaught' });
  }
}
