/** 星点表：把物件、文字、心形变成均匀的亮点（先描边，再填充），存进小贴图给着色器按实例号取用。
 *  每颗星两个纹素：[x y z 亮度] [r g b 种类]，种类 1 = 描边。
 *  物件有两条路：给了图标图集（icons.webp，12 列）就按图标取轮廓和颜色，深度借点云；没给就只用点云。
 *  做一张表要 4~12 毫秒，所以写成能分段执行的生成器：先排队，每帧做一小会儿（tick），越接近要用的时刻做得越多，从不一口气硬赶。 */
import * as THREE from 'three';
import { Rng, clamp, sat, smooth } from '../core/math';
import { CATALOG } from '../level/catalog';

const TW = 128, TH = 64; export const FORM_MAX = 4096;
export interface Form { key: string; tex: THREE.DataTexture; n: number; /** 点距（半径为 1），决定星点粗细 */ gap: number; /** 平均颜色，照明用 */ avg: [number, number, number]; used: number; /** 还没做完的活；最早哪一刻要用；已经花了几毫秒 */ job: Step | null; due: number; ms: number }
/** 能分段执行的计算：每个 yield 是一处可以停下的地方 */ type Step<T = void> = Generator<void, T>;
export type IconSrc = HTMLImageElement | ImageBitmap | HTMLCanvasElement;

/* 复用的草稿纸，避免每做一张表都产生大块垃圾。fld = 标量场（>0.5 为内部），near = 最近点云点，tag = 内部分界 */
let fld = new Float32Array(0), nxt = new Int32Array(0), aux = new Float32Array(0), tmp = new Float32Array(0), near = new Int32Array(0), tag = new Uint8Array(0), cand = new Int32Array(0), poly = new Float32Array(4096);
const need = (n: number) => { if (fld.length < n) { fld = new Float32Array(n); aux = new Float32Array(n); tmp = new Float32Array(n); near = new Int32Array(n); tag = new Uint8Array(n); cand = new Int32Array(n); nxt = new Int32Array(n * 2); } };

/** 等值线描边：沿轮廓等弧长取点 */
function* contour(W: number, H: number, step: number, put: (x: number, y: number) => void): Step {
  const N = W * H, f = fld; nxt.fill(-1, 0, N * 2);
  for (let y = 0; y < H - 1; y++) { if (y % 90 === 89) yield; for (let x = 0; x < W - 1; x++) {
    const i = y * W + x, c = (f[i] > 0.5 ? 1 : 0) | (f[i + 1] > 0.5 ? 2 : 0) | (f[i + W + 1] > 0.5 ? 4 : 0) | (f[i + W] > 0.5 ? 8 : 0); if (c === 0 || c === 15) continue;
    const T = i, B = i + W, L = N + i, R = N + i + 1; // 每个过零点只有一个后继，连起来就是闭合曲线
    switch (c) { case 1: nxt[T] = L; break; case 14: nxt[L] = T; break; case 2: nxt[R] = T; break; case 13: nxt[T] = R; break; case 4: nxt[B] = R; break; case 11: nxt[R] = B; break; case 8: nxt[L] = B; break; case 7: nxt[B] = L; break; case 3: nxt[R] = L; break; case 12: nxt[L] = R; break; case 6: nxt[B] = T; break; case 9: nxt[T] = B; break; case 5: nxt[T] = L; nxt[B] = R; break; case 10: nxt[R] = T; nxt[L] = B; break; }
  } }
  yield; for (let s = 0; s < N * 2; s++) {
    if (nxt[s] < 0) continue; let n = 0, e = s;
    while (e >= 0 && nxt[e] >= 0) {
      const v = e >= N, i = v ? e - N : e, j = v ? i + W : i + 1, t = (0.5 - f[i]) / (f[j] - f[i]), x = (i % W) + (v ? 0 : t), y = Math.floor(i / W) + (v ? t : 0);
      if (n * 2 + 2 > poly.length) { const q = new Float32Array(poly.length * 2); q.set(poly); poly = q; } poly[n * 2] = x; poly[n * 2 + 1] = y; n++; const k = nxt[e]; nxt[e] = -1; e = k;
    }
    if (n < 5) continue; let len = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; len += Math.hypot(poly[j * 2] - poly[i * 2], poly[j * 2 + 1] - poly[i * 2 + 1]); }
    if (len < Math.max(4, step * 2)) continue; const m = Math.max(3, Math.round(len / step)), d = len / m; let at = d * 0.5, acc = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, x = poly[i * 2], y = poly[i * 2 + 1], dx = poly[j * 2] - x, dy = poly[j * 2 + 1] - y, l = Math.hypot(dx, dy); while (at < acc + l && l > 0) { const t = (at - acc) / l; put(x + dx * t, y + dy * t); at += d; } acc += l; }
  }
}
/** 到外面的距离（像素，倒角近似），写进 aux */
function* dist(W: number, H: number): Step {
  const D = aux, S2 = Math.SQRT2; for (let i = 0; i < W * H; i++) D[i] = fld[i] > 0.5 ? 1e6 : 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (D[i]) D[i] = Math.min(D[i], D[i - 1] + 1, D[i - W] + 1, D[i - W - 1] + S2, D[i - W + 1] + S2); }
  yield; for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; if (D[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + W] + 1, D[i + W + 1] + S2, D[i + W - 1] + S2); }
}
/** 往里收 e 个像素：给光点的粗细留位置，笔画之间的缝才不会糊掉 */
function* inset(W: number, H: number, e: number): Step { yield* dist(W, H); yield; for (let i = 0; i < W * H; i++) { const a = fld[i]; fld[i] = aux[i] <= 0 ? 0 : clamp(0.5 + (aux[i] + Math.min(0, a - 1) - 0.5 - e) * 0.35, 0, 1); } }
function* blur(W: number, H: number, n: number): Step { for (let p = 0; p < n; p++) { yield; const f = fld, q = tmp; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; q[i] = (f[i] * 4 + (f[i - 1] + f[i + 1] + f[i - W] + f[i + W]) * 2 + f[i - W - 1] + f[i - W + 1] + f[i + W - 1] + f[i + W + 1]) / 16; } for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) f[y * W + x] = q[y * W + x]; } }
/** 补掉比 max 小的洞（点云太稀留下的，不是真的洞） */
function plug(W: number, H: number, max: number) {
  const seen = tag; for (let i = 0; i < W * H; i++) seen[i] = fld[i] > 0.5 ? 1 : 0; for (let s = 0; s < W * H; s++) { if (seen[s]) continue; let a = 0, b = 0, edge = false; cand[b++] = s; seen[s] = 2; while (a < b) { const i = cand[a++], x = i % W, y = (i / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { edge = true; continue; } for (const j of [i - 1, i + 1, i - W, i + W]) if (!seen[j]) { seen[j] = 2; cand[b++] = j; } } if (!edge && b < max) for (let k = 0; k < b; k++) fld[cand[k]] = 1; } seen.fill(0, 0, W * H);
}

/** 撒点：两两不靠近 r。先撒 tag=1 的格子（内部的颜色分界），再撒其余 */
class Scatter {
  xs = new Float32Array(FORM_MAX); ys = new Float32Array(FORM_MAX); kind = new Uint8Array(FORM_MAX); n = 0; private g = new Int32Array(0); private c = 1; private gw = 0; private gh = 0;
  begin(W: number, H: number, r: number) { this.n = 0; this.c = r / 1.4143; this.gw = Math.ceil(W / this.c) + 1; this.gh = Math.ceil(H / this.c) + 1; const k = this.gw * this.gh; if (this.g.length < k) this.g = new Int32Array(k); this.g.fill(-1, 0, k); }
  add(x: number, y: number, k: number) { if (this.n >= FORM_MAX) return; this.g[Math.floor(y / this.c) * this.gw + Math.floor(x / this.c)] = this.n; this.xs[this.n] = x; this.ys[this.n] = y; this.kind[this.n++] = k; }
  free(x: number, y: number, r: number) {
    const cx = Math.floor(x / this.c), cy = Math.floor(y / this.c), r2 = r * r;
    for (let j = Math.max(0, cy - 2); j <= Math.min(this.gh - 1, cy + 2); j++) for (let i = Math.max(0, cx - 2); i <= Math.min(this.gw - 1, cx + 2); i++) { const k = this.g[j * this.gw + i]; if (k >= 0) { const dx = this.xs[k] - x, dy = this.ys[k] - y; if (dx * dx + dy * dy < r2) return false; } }
    return true;
  }
  *fill(W: number, H: number, r: number, want: number, kind: number, rng: Rng): Step {
    let m = 0; for (let i = 0; i < W * H; i++) if (fld[i] > 0.5 && tag[i] === want) cand[m++] = i;
    for (let pass = 0; pass < 2; pass++) for (let i = m - 1; i >= 0; i--) { if (i % 3000 === 0) yield; const j = (rng.next() * (i + 1)) | 0, t = cand[j]; cand[j] = cand[i]; cand[i] = t; const x = (t % W) + (rng.next() - 0.5) * 0.98, y = Math.floor(t / W) + (rng.next() - 0.5) * 0.98; if (x > 0 && y > 0 && this.free(x, y, r)) this.add(x, y, kind); }
  }
}
const SC = new Scatter(), N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** 求点距：轮廓长 len、面积 area，要凑够 n 个点 */
const solve = (len: number, area: number, n: number) => { let a = 0.2, b = 200; for (let i = 0; i < 40; i++) { const r = (a + b) / 2, k = len / (0.82 * r) + (0.8 * Math.max(0, area - len * 0.55 * r)) / (r * r); if (k > n) a = r; else b = r; } return b; };
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
/** 面积和周长（像素跳变数 × π/4，够用来定点距，比真描一遍快得多） */
const gauge = (W: number, H: number): [number, number] => { let a = 0, c = 0; const f = fld; for (let y = 0; y < H - 1; y++) for (let x = 0, i = y * W; x < W - 1; x++, i++) { const v = f[i] > 0.5; if (v) a++; if (v !== f[i + 1] > 0.5) c++; if (v !== f[i + W] > 0.5) c++; } return [c * 0.8, a]; };
function* lay(W: number, H: number, n: number, seed: number): Step<{ r: number; rng: Rng }> {
  let [len, area] = gauge(W, H); yield; yield* inset(W, H, solve(len, area, n) * 0.42); yield; [len, area] = gauge(W, H); const r = Math.max(0.9, solve(len, area, n)), rng = new Rng(seed);
  SC.begin(W, H, r * 0.8); yield* contour(W, H, r * 0.84, (x, y) => SC.add(x, y, 1)); yield; yield* SC.fill(W, H, r * 0.86, 1, 2, rng); yield* SC.fill(W, H, r * 0.9, 0, 0, rng); return { r, rng };
}

/** 只用点云时，哪个角度最好认（弧度）；没写的按正面 */
const VIEW: Record<string, number> = { lion: 0.62, nian: 0.6, car: 0.5, van: 0.5, bus: 0.45, trike: 0.5, train: 0.35, loco: 0.35 };
/** 图标的机位，和 tools/blender/icons.py 一致：[水平角, 俯角]（度） */
const ICON: Record<string, [number, number]> = { table: [0, 38], card: [-22, 16], hongbao: [-22, 16], fu: [-18, 16], couplet: [-25, 16], coin: [-28, 38] };

export class FormBank {
  icons: IconSrc | null = null; private slots: Form[] = []; private clock = 0; private npts: number; private cv: HTMLCanvasElement | null = null; private gz = new Float32Array(1681); private gq = new Float32Array(1681); private lum = new Float32Array(0); private col = new Float32Array(0);
  constructor(private pts: Uint8Array, private types: number, private cap = 64) { this.npts = Math.floor(pts.length / 6 / Math.max(1, types)); }
  touch(f: Form) { f.used = ++this.clock; }
  dispose() { for (const s of this.slots) s.tex.dispose(); this.slots.length = this.queue.length = 0; }
  private queue: Form[] = []; /** 还有几张没做完 */ get pending() { return this.queue.length; }
  /** 一张表大约几毫秒，边做边估 */ private cost = 9;
  /** 每帧做一小会儿：平时 ms 毫秒，照剩下的帧数赶不完就加量，最多 9 毫秒。草稿纸是共用的，手上那张先做完，后面的按谁先要用排 */
  tick(ms: number, now: number, dt: number) {
    const Q = this.queue; if (!Q.length) return; if (Q.length > 2) { const h = Q.shift()!; Q.sort((a, b) => a.due - b.due); Q.unshift(h); } const d = dt || 1 / 60; let c = 0; for (const f of Q) { c += Math.max(this.cost - f.ms, this.cost * 0.15); if (f.due < 1e9) ms = Math.max(ms, (c * 1.25 * d) / Math.max(f.due - now, d)); } ms = Math.min(ms, 9);
    for (let t0 = performance.now(), t = t0; Q.length && t - t0 < ms; ) { const f = Q[0], end = f.job!.next().done, u = performance.now(); f.ms += u - t; t = u; if (end) { f.job = null; Q.shift(); this.cost += (f.ms - this.cost) * 0.25; } }
  }
  private start(f: Form, job: Step) { f.job = job; f.due = 1e9; f.ms = 0; this.queue.push(f); return f; }
  private slot(key: string): [Form, boolean] {
    this.clock++; for (const s of this.slots) if (s.key === key) { s.used = this.clock; return [s, true]; }
    let s: Form; if (this.slots.length < this.cap) { const tex = new THREE.DataTexture(new Float32Array(TW * TH * 4), TW, TH, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; s = { key, tex, n: 0, gap: 0.04, avg: [1, 0.6, 0.3], used: 0, job: null, due: 1e9, ms: 0 }; this.slots.push(s); }
    else { s = this.slots[0]; for (const q of this.slots) if (q.used < s.used) s = q; if (s.job) { s.job = null; this.queue.splice(this.queue.indexOf(s), 1); } }
    s.key = key; s.used = this.clock; return [s, false];
  }
  private *write(s: Form, cx: number, cy: number, k: number, gap: number, paint: (x: number, y: number, kind: number, o: Float32Array) => void): Step {
    const d = s.tex.image.data as Float32Array, o = new Float32Array(8), n = (s.n = Math.min(SC.n, FORM_MAX)), A = [0, 0, 0]; s.gap = gap * k;
    for (let i = 0; i < n; i++) { if (i % 900 === 0) yield; const x = SC.xs[i], y = SC.ys[i]; o[0] = (x - cx) * k; o[1] = (cy - y) * k; o[2] = 0; o[3] = 1; o[7] = SC.kind[i] === 1 ? 1 : 0; paint(x, y, SC.kind[i], o); d.set(o, i * 8); for (let j = 0; j < 3; j++) A[j] += o[4 + j] * o[3]; }
    const m = Math.max(A[0], A[1], A[2], 1e-4); s.avg[0] = A[0] / m; s.avg[1] = A[1] / m; s.avg[2] = A[2] / m; s.tex.needsUpdate = true;
  }
  private canvas(w: number, h: number) { const c = (this.cv ??= document.createElement('canvas')); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.clearRect(0, 0, w, h); return g; }

  /** 文字：金边，里面从金到红。可以用换行符分行，各行居中 */
  text(str: string, want: number, top: readonly number[], bot: readonly number[]): Form {
    let room = 12; const rows = str.split('\n').map((l) => { const c = Array.from(l.trim()).slice(0, room); room -= c.length; return c; }).filter((c) => c.length); if (!rows.length) rows.push(['羊']);
    const [s, hit] = this.slot(`t:${rows.map((c) => c.join('')).join('\n')}:${want}:${top.join()}:${bot.join()}`); return hit ? s : this.start(s, this.byText(s, rows, 12 - room || 1, want, top.slice(), bot.slice()));
  }
  private *byText(s: Form, rows: string[][], len: number, want: number, top: number[], bot: number[]): Step {
    const nr = rows.length, mx = Math.max(...rows.map((c) => c.length)), em = clamp(Math.round(Math.min(700 / mx, Math.sqrt(115000 / (mx * nr)))), 92, 190), pad = 10, lh = em * 1.2, font = `${len > 5 ? 400 : 900} ${em}px "PingFang SC","Microsoft YaHei","Noto Sans SC","Source Han Sans SC",sans-serif`; let g = this.canvas(8, 8); g.font = font;
    const sp = em * (len > 5 ? 0.1 : 0.07), adv = rows.map((r) => r.map((c) => g.measureText(c).width + sp)), wd = adv.map((r) => r.reduce((a, b) => a + b, -sp)), W = Math.ceil(Math.max(...wd)) + pad * 2, H = Math.ceil(em * 1.24 + lh * (nr - 1)) + pad * 2, mid = (H - lh * (nr - 1)) / 2, row = (y: number) => clamp(Math.floor((y - mid) / lh + 0.5), 0, nr - 1);
    yield; g = this.canvas(W, H); g.font = font; g.textBaseline = 'middle'; g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = em * 0.026; g.lineJoin = 'round'; for (let j = 0; j < nr; j++) { let x = (W - wd[j]) / 2; const y = mid + j * lh + em * 0.03; for (let i = 0; i < rows[j].length; i++) { const c = rows[j][i]; g.fillText(c, x, y); if (len > 5) g.strokeText(c, x, y); x += adv[j][i]; if (i & 1) yield; } } // 字多时用常规体描一圈边：粗体的缝太窄
    const im = g.getImageData(0, 0, W, H).data, ya = rows.map(() => H), yb = rows.map(() => 0); yield; need(W * H); let x0 = W, x1 = 0;
    for (let i = 0; i < W * H; i++) { const v = im[i * 4 + 3] / 255; fld[i] = v; tag[i] = 0; if (v > 0.5) { const a = i % W, b = (i / W) | 0, j = row(b); if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < ya[j]) ya[j] = b; if (b > yb[j]) yb[j] = b; } }
    yield; const y0 = Math.min(...ya), y1 = Math.max(...yb), { r, rng } = yield* lay(W, H, Math.min(want, FORM_MAX - 60), 7 + len), k = 1 / Math.max((x1 - x0) / 2, (y1 - y0) / 2, 1);
    yield* this.write(s, (x0 + x1) / 2, (y0 + y1) / 2, k, r, (_, py, kind, o) => { const j = row(py), v = sat((py - ya[j]) / Math.max(1, yb[j] - ya[j])), e = kind === 1; for (let i = 0; i < 3; i++) { const q = top[i] + (bot[i] - top[i]) * smooth(0.15, 0.9, v); o[4 + i] = e ? q * 0.5 + [1, 0.42, 0.08][i] * 0.5 : q; } o[2] = (rng.next() - 0.5) * r * k * 0.8; o[3] = e ? 1.15 : 0.8; });
  }

  /** 心形：内外两圈 */
  heart(): Form {
    const [s, hit] = this.slot('heart'); if (hit) return s; const d = s.tex.image.data as Float32Array, M = 4000, px = new Float32Array(M + 1), py = new Float32Array(M + 1), al = new Float32Array(M + 1), N = 300, out = Math.round(N * 0.64);
    for (let i = 0; i <= M; i++) { const a = (i / M) * Math.PI * 2, sn = Math.sin(a); px[i] = (16 * sn * sn * sn) / 16.5; py[i] = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.5) / 16.5; if (i) al[i] = al[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]); }
    s.n = N; s.gap = 0.03; for (let i = 0; i < N; i++) { const o = i < out, q = o ? i / out : (i - out) / (N - out), L = q * al[M]; let a = 0, b = M; while (b - a > 1) { const m = (a + b) >> 1; if (al[m] < L) a = m; else b = m; } const k = o ? 1 : 0.7; d.set([px[a] * k, py[a] * k, 0, o ? 1 : 0.75, 1, 1, 1, o ? 1 : 0], i * 8); }
    s.tex.needsUpdate = true; return s;
  }

  shape(type: number, want: number): Form { const ty = clamp(type | 0, 0, this.types - 1), [s, hit] = this.slot(`s:${ty}:${want}:${this.icons ? 1 : 0}`); return hit ? s : this.start(s, this.icons ? this.byIcon(s, ty, want, this.icons) : this.byCloud(s, ty, want)); }

  /** 点云转到机位坐标，返回 [x, y, z]，单位仍是最大半边长 */
  private turn(ty: number, yaw: number, tilt: number) {
    let zm = 0; const N = this.npts, P = this.pts, o0 = ty * N * 6, c = Math.cos(yaw), sn = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), i8 = (v: number) => (v > 127 ? v - 256 : v) / 127;
    for (let i = 0; i < N; i++) { const o = o0 + i * 6, x = i8(P[o]), y = i8(P[o + 1]), z = i8(P[o + 2]), z1 = z * c - x * sn; X[i] = x * c + z * sn; Y[i] = y * ct - z1 * st; Z[i] = y * st + z1 * ct; if (Math.abs(z) > zm) zm = Math.abs(z); }
    return { N, X, Y, Z, col: o0, thin: zm < 0.17 };
  }
  private zf2(n: number) { if (this.lum.length < n) this.lum = new Float32Array(n); return this.lum; }
  /** 高度场：粗网格上取最靠前的邻近点（点先分桶，只翻周围九格），空处从邻居往外长，再反复抹平；用的时候双线性取 */
  private *relief(G: number, px: Float32Array, py: Float32Array, Z: Float32Array, idx: ArrayLike<number> | null, n: number, sc: number, passes: number): Step<(x: number, y: number) => number> {
    const M = 41, st = (G - 1) / (M - 1), z = this.gz, q = this.gq, R = Math.max(9, G * 0.06), B = Math.ceil(G / R) + 1, hd = new Int16Array(B * B).fill(-1), nx = new Int16Array(n), bk = (v: number) => clamp((v / R) | 0, 0, B - 1); for (let a = 0; a < n; a++) { const c = bk(py[a]) * B + bk(px[a]); nx[a] = hd[c]; hd[c] = a; }
    for (let j = 0; j < M; j++) { if (j % 14 === 13) yield; for (let i = 0; i < M; i++) { const x = i * st, y = j * st, I = bk(x), J = bk(y); let b = 1e9, v = NaN; for (let r = Math.max(0, J - 1); r <= Math.min(B - 1, J + 1); r++) for (let c = Math.max(0, I - 1); c <= Math.min(B - 1, I + 1); c++) for (let a = hd[r * B + c]; a >= 0; a = nx[a]) { const dx = px[a] - x, dy = py[a] - y, d2 = dx * dx + dy * dy; if (d2 >= R * R) continue; const zz = Z[idx ? idx[a] : a] * sc, d = Math.sqrt(d2) - zz * 0.35; if (d < b) { b = d; v = zz; } } z[j * M + i] = v; } }
    yield; for (let p = 0, left = true; left; p++) { left = false; q.set(z); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * M + i; if (q[k] === q[k]) continue; let s = 0, c = 0; for (const [u, v] of N4) { const a = i + u, b = j + v; if (a < 0 || b < 0 || a >= M || b >= M) continue; const w = q[b * M + a]; if (w === w) { s += w; c++; } } if (c) z[k] = s / c; else if (p > M * 2) z[k] = 0; else left = true; } }
    for (let p = 0; p < passes; p++) { for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * M + i, l = i ? k - 1 : k, r = i < M - 1 ? k + 1 : k, u = j ? k - M : k, d = j < M - 1 ? k + M : k; q[k] = z[k] * 0.4 + (z[l] + z[r] + z[u] + z[d]) * 0.15; } z.set(q); }
    return (x: number, y: number) => { const u = clamp(x / st, 0, M - 1.001), v = clamp(y / st, 0, M - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * M + i; return (z[k] * (1 - f) + z[k + 1] * f) * (1 - g) + (z[k + M] * (1 - f) + z[k + M + 1] * f) * g; };
  }

  private *byIcon(s: Form, ty: number, want: number, im: IconSrc): Step {
    const C = im.width / 12, G = 164, W = G, H = G, g = this.canvas(G, G); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, (ty % 12) * C, Math.floor(ty / 12) * C, C, C, 2, 2, G - 4, G - 4); const px = g.getImageData(0, 0, G, G).data; yield; need(W * H);
    if (this.col.length < W * H * 3) this.col = new Float32Array(W * H * 3); const col = this.col, L = this.zf2(W * H); let x0 = W, x1 = 0, y0 = H, y1 = 0; for (let i = 0; i < W * H; i++) { fld[i] = px[i * 4 + 3] / 255; tag[i] = 0; const a = (col[i * 3] = px[i * 4] / 255), b = (col[i * 3 + 1] = px[i * 4 + 1] / 255), c = (col[i * 3 + 2] = px[i * 4 + 2] / 255); L[i] = Math.max(a, b, c); if (fld[i] > 0.5) { const u = i % W, v = (i / W) | 0; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; } }
    // 深度借点云：照图标的机位转过去，按外框对齐
    yield; const [yw, tl] = ICON[CATALOG[ty]?.id] ?? [-24, 16], ya = (yw * Math.PI) / 180, ta = (tl * Math.PI) / 180, { N, X, Y, Z, thin } = this.turn(ty, ya, ta); let ax = 9, bx = -9, ay = 9, by = -9; for (let i = 0; i < N; i++) { if (X[i] < ax) ax = X[i]; if (X[i] > bx) bx = X[i]; if (Y[i] < ay) ay = Y[i]; if (Y[i] > by) by = Y[i]; }
    const sc = Math.max(x1 - x0, y1 - y0) / Math.max(bx - ax, by - ay, 0.01), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ox = (ax + bx) / 2, oy = (ay + by) / 2; for (let a = 0; a < N; a++) { X[a] = mx + (X[a] - ox) * sc; Y[a] = my - (Y[a] - oy) * sc; } const zf = thin ? null : yield* this.relief(G, X, Y, Z, null, N, sc, 7);
    yield; const df = (a: number, b: number) => Math.abs(col[a * 3] - col[b * 3]) + Math.abs(col[a * 3 + 1] - col[b * 3 + 1]) + Math.abs(col[a * 3 + 2] - col[b * 3 + 2]); for (let y = 2; y < H - 3; y++) for (let x = 2; x < W - 3; x++) { const i = y * W + x; if (fld[i] > 0.9 && fld[i + 3] > 0.9 && fld[i + W * 3] > 0.9 && Math.max(df(i, i + 3), df(i, i + W * 3)) > 0.55) tag[i + 1] = 1; }
    // 亮底上的小黑点（眼睛、嘴、字）：黑色没法用火花画，就挖空，让描边替它勾出来
    yield; tmp.fill(0, 0, W * H); for (let y = 3; y < H - 3; y++) { if (y % 24 === 0) yield; for (let x = 3; x < W - 3; x++) { const i = y * W + x; if (L[i] > 0.36 || fld[i] < 0.9) continue; let a = 0, n = 0; for (let j = -12; j <= 12; j += 4) for (let k = -12; k <= 12; k += 4) { const u = x + k, v = y + j; if (u < 0 || v < 0 || u >= W || v >= H) continue; const o = v * W + u; if (fld[o] < 0.5) continue; if (L[o] > 0.55) a++; n++; } if (n && a / n > 0.62) tmp[i] = 1; } }
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; if (tmp[i] || tmp[i - 1] || tmp[i + 1] || tmp[i - W] || tmp[i + W]) fld[i] = 0; }
    const { r } = yield* lay(W, H, Math.min(want, FORM_MAX - 60), 11 + ty), ex = Math.max(bx - ax, by - ay), c = Math.cos(ya), sn = Math.sin(ya), ct = Math.cos(ta), st = Math.sin(ta), k = thin ? 1 / sc : 2 / (ex * sc);
    yield* this.write(s, mx, my, k, r, (x, y, kind, o) => {
      const i = clamp(Math.round(y), 1, H - 2) * W + clamp(Math.round(x), 1, W - 2), R0 = lin(col[i * 3]), G0 = lin(col[i * 3 + 1]), B0 = lin(col[i * 3 + 2]), m = Math.max(R0, G0, B0, 0.004), e = kind === 1; vivid(R0 / m, G0 / m, B0 / m, o); const v = Math.pow(m, 0.62) * 1.25;
      if (thin) { const u = o[0] + ox, w = o[1] + oy; o[0] = u / c; o[1] = (w - o[0] * sn * st) / ct; } else o[2] = zf!(x, y) * k * 0.6; // 深度压扁一点，转动时脸不会被挤到侧面。薄片摆正，其余保留图标的四分之三侧面
      if (e) for (let q = 0; q < 3; q++) o[4 + q] = o[4 + q] * 0.5 + [1, 0.4, 0.075][q] * 0.5; o[3] = e ? Math.max(1.05, v * 1.15) : Math.max(0.05, v * v * (kind === 2 ? 1 : 0.86));
    });
  }

  private *byCloud(s: Form, ty: number, want: number): Step {
    const P = this.pts, G = 184, W = G, H = G, sc = (G - 28) / 2, { N, X, Y, Z, col: o0 } = this.turn(ty, VIEW[CATALOG[ty]?.id] ?? 0, 0);
    // 遮挡：粗格子深度，背面和被挡住的点不要；附近没人顶替的再捡回来，免得留洞
    const B = 26, zb = new Float32Array(B * B).fill(-9), at = (x: number, y: number) => clamp(((y + 1) * 0.5 * B) | 0, 0, B - 1) * B + clamp(((x + 1) * 0.5 * B) | 0, 0, B - 1); for (let i = 0; i < N; i++) { const c = at(X[i], Y[i]); if (Z[i] > zb[c]) zb[c] = Z[i]; }
    const vis: number[] = [], hid: number[] = []; for (let i = 0; i < N; i++) { const c = at(X[i], Y[i]), cx = c % B, cy = (c / B) | 0; let cnt = 0, acc = 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const a = cx + k, b = cy + j; if (a < 0 || b < 0 || a >= B || b >= B) continue; const v = zb[b * B + a]; if (v > -5) { cnt++; acc += v; } } (Z[i] >= Math.max(zb[c] - 0.2, acc / Math.max(1, cnt) - 0.3) ? vis : hid).push(i); }
    hid.sort((a, b) => Z[b] - Z[a]); for (const i of hid) { let ok = true; for (const j of vis) if ((X[i] - X[j]) ** 2 + (Y[i] - Y[j]) ** 2 < 0.0049) { ok = false; break; } if (ok) vis.push(i); }
    // 每点一个圆盘（半径取第 4 近邻，密处细、疏处粗）→ 闭运算 → 抹平，得到轮廓
    need(W * H); fld.fill(0, 0, W * H); aux.fill(1e9, 0, W * H); near.fill(-1, 0, W * H); tag.fill(0, 0, W * H); const V = vis.length, rad = new Float32Array(V), d4 = [0, 0, 0, 0];
    for (let a = 0; a < V; a++) { if (a % 50 === 0) yield; d4.fill(9); for (let b = 0; b < V; b++) { if (a === b) continue; const dx = X[vis[a]] - X[vis[b]], dy = Y[vis[a]] - Y[vis[b]], d = dx * dx + dy * dy; if (d < d4[3]) { let k = 3; while (k > 0 && d4[k - 1] > d) { d4[k] = d4[k - 1]; k--; } d4[k] = d; } } rad[a] = clamp(Math.sqrt(d4[3]) * 1.35, 0.022, 0.12) * sc; }
    for (let a = 0; a < V; a++) { if (a % 100 === 0) yield; const cx = G / 2 + X[vis[a]] * sc, cy = G / 2 - Y[vis[a]] * sc, r = rad[a], R = r * 1.6; for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(H - 1, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(W - 1, cx + R); x++) { const d = Math.hypot(x - cx, y - cy), i = y * W + x; if (d < r) fld[i] = 1; if (d < aux[i]) { aux[i] = d; near[i] = a; } } }
    yield; plug(W, H, 260); yield; yield* dist(W, H); let mr = 0; for (let a = 0; a < V; a++) mr += rad[a] / V; for (let i = 0; i < W * H; i++) { const a = near[i]; fld[i] = a < 0 ? 0 : clamp(0.5 + (aux[i] - rad[a] * 0.62) * 0.3, 0, 1); } yield* blur(W, H, Math.round(clamp(mr * mr * 0.35, 3, 14)));
    const col = new Float32Array(V * 3); for (let a = 0; a < V; a++) { const o = o0 + vis[a] * 6 + 3; for (let k = 0; k < 3; k++) col[a * 3 + k] = lin(P[o + k] / 255); } const qx = new Float32Array(V), qy = new Float32Array(V); for (let a = 0; a < V; a++) { qx[a] = G / 2 + X[vis[a]] * sc; qy[a] = G / 2 - Y[vis[a]] * sc; } const zf = yield* this.relief(G, qx, qy, Z, vis, V, sc, 3); yield;
    const cd = (a: number, b: number) => { let q = 0; for (let k = 0; k < 3; k++) q += Math.abs(Math.sqrt(col[a * 3 + k]) - Math.sqrt(col[b * 3 + k])); return q; };
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (fld[i] < 0.5) continue; const a = near[i]; if (a < 0) continue; for (const j of [i + 1, i + W]) { if (near[j] < 0 || fld[j] < 0.5) continue; if (cd(a, near[j]) > 0.62) { tag[i] = 1; break; } } }
    const { r } = yield* lay(W, H, Math.min(want, FORM_MAX - 60), 11 + ty);
    yield* this.write(s, G / 2, G / 2, 1 / sc, r, (x, y, kind, o) => {
      const i = clamp(Math.round(y), 1, H - 2) * W + clamp(Math.round(x), 1, W - 2); let a = near[i]; if (a < 0) a = 0; const nx = (zf(x - 2, y) - zf(x + 2, y)) * 0.25, ny = (zf(x, y + 2) - zf(x, y - 2)) * 0.25, lam = Math.max(0, (nx * -0.45 + ny * 0.62 + 0.64) / Math.hypot(nx, ny, 1)), e = kind === 1;
      o[2] = zf(x, y) / sc; vivid(col[a * 3], col[a * 3 + 1], col[a * 3 + 2], o); if (e) for (let q = 0; q < 3; q++) o[4 + q] = o[4 + q] * 0.5 + [1, 0.4, 0.075][q] * 0.5; o[3] = e ? 1.25 : kind === 2 ? 0.95 : 0.34 + 0.55 * lam;
    });
  }
}
/** 颜料提纯：越是鲜艳的颜色越要压掉杂色，不然过了色调映射就发白 */
function vivid(r: number, g: number, b: number, o: Float32Array) { const m = Math.max(r, g, b, 1e-4), s = 1 - Math.min(r, g, b) / m, k = 1 + 0.75 * smooth(0.55, 0.98, s); o[4] = m * Math.pow(r / m, k); o[5] = 0.93 * m * Math.pow(g / m, k); o[6] = (0.8 + 0.2 * s) * m * Math.pow(b / m, k); }
