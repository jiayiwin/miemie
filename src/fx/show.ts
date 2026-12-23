/** 放烟花的手艺：配色、常用编排。游玩时的小庆祝和终场大演出共用 */
import * as THREE from 'three';
import type { BurstOpt, FireworksLike, ShellKind, V3 } from '../contracts';
import { Rng } from '../core/math';
import { chars } from '../core/text';
export const C: Record<string, V3> = { gold: [1, 0.6, 0.16], red: [1, 0.07, 0.05], pink: [1, 0.22, 0.42], violet: [0.58, 0.2, 1], blue: [0.16, 0.38, 1], teal: [0.1, 0.92, 0.72], green: [0.3, 1, 0.25], white: [1, 0.9, 0.76], orange: [1, 0.34, 0.06] };
export const PAL: V3[][] = [[C.gold, C.red], [C.pink, C.white], [C.violet, C.gold], [C.teal, C.white], [C.red, C.gold], [C.blue, C.white, C.gold], [C.green, C.gold], [C.orange, C.pink], [C.gold, C.white]];
const GILT: V3[][] = [[C.gold, C.orange], [C.gold, C.white], [[1, 0.44, 0.1], C.gold], [[1, 0.78, 0.5], C.gold]], SILVER: V3[] = [C.white];
export const BIG: ShellKind[] = ['peony', 'chrys', 'willow', 'palm', 'saturn', 'crackle', 'strobe', 'crossette', 'thousand', 'heart', 'ring', 'swarm'];
const _v = new THREE.Vector3();
/** 折两行从哪儿断：尽量居中，但不拆开英文单词和数字 */
const fold = (ch: string[]) => { const w = (c: string) => /^[!-~]$/.test(c); let b = 1, bs = 1e9; for (let i = 1; i < ch.length; i++) { const v = Math.abs(i - ch.length / 2) + (w(ch[i - 1]) && w(ch[i]) ? 10 : 0) - (ch[i - 1] === ' ' || ch[i] === ' ' ? 0.6 : 0); if (v < bs) { bs = v; b = i; } } /* 一个英文单词宁可写小一号，也不从中间断开 */ return /[a-z]{2}/i.test((ch[b - 1] ?? '') + (ch[b] ?? '')) ? [ch] : [ch.slice(0, b), ch.slice(b)].map((r) => chars(r.join('').trim())); };
/** 把一句话排进画面，一行放不下就折成两行。tW、tH 是画面在那个距离上的半宽、半高；返回的 size 直接给 burst 用 */
export function fitText(s: string, tW: number, tH: number, fill = 0.82, tall = 0.5) {
  const em = (x: string[]) => x.reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0), ch = chars(s.trim()), opt = (nr: number) => { const rows = nr > 1 ? fold(ch) : [ch], n = Math.max(0.6, ...rows.map(em)), k = rows.length; return { text: rows.map((r) => r.join('')).join('\n'), c: Math.min((2 * tW * fill) / n, (2 * tH * tall) / (k * 1.2), tH * (n > 3 ? 0.4 : 0.46)), n, k }; };
  const a = opt(1), b = ch.length > 3 ? opt(2) : a, o = b.c * 0.8 > a.c ? b : a; return { text: o.text, size: Math.max(0.51 * o.n, 0.6 * (o.k - 1) + 0.47) * o.c };
}
export class Show {
  g = new Rng(2027); fw: FireworksLike | null = null;
  burst(o: BurstOpt) { this.fw?.burst(o); }
  /** 随机配色。垂柳和棕榈只用金、琥珀、银，频闪只用白，换了颜色就不是它们了 */
  pal(kind?: string) { return kind === 'willow' || kind === 'palm' ? this.g.pick(GILT) : kind === 'strobe' ? SILVER : this.g.pick(PAL); }
  /** 让字和图案平行于画面，放在边上也不会被广角拉歪 */
  flat(cam: THREE.PerspectiveCamera) { const e = cam.matrixWorld.elements; return { yaw: Math.atan2(e[8], e[10]), tilt: Math.asin(Math.max(-1, Math.min(1, e[9]))) }; }
  /** 按画面位置放：屏幕坐标（-1~1）+ 离镜头多远，保证一定看得见 */
  screen(cam: THREE.PerspectiveCamera, sx: number, sy: number, dist: number, floor = 0): V3 { _v.set(sx, sy, 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(dist).add(cam.position); if (_v.y < floor) _v.y = floor; return [_v.x, _v.y, _v.z]; }
  /** 游玩时的庆祝：level 1~4 */
  cheer(cam: THREE.PerspectiveCamera, R: number, level: number, ground: number, shape?: number) {
    const g = this.g, n = [0, 3, 6, 10, 16][level], kinds: ShellKind[] = level > 2 ? ['peony', 'chrys', 'willow', 'crackle', 'saturn', 'heart', 'thousand', 'crossette'] : ['peony', 'chrys', 'crackle', 'palm', 'ring'];
    for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, sx = side * g.range(0.12, 0.92), sy = g.range(0.42, 0.98), d = R * g.range(13, 26), size = R * g.range(2.2, 3.6) * (1 + level * 0.12), pos = this.screen(cam, sx, sy, d, ground + size * 0.55); const kind: ShellKind = i === 0 && shape !== undefined ? 'shape' : g.pick(kinds); this.burst({ kind, shape: i === 0 ? shape : undefined, pos, size: i === 0 && shape !== undefined ? size * 1.15 : size, colors: this.pal(kind), from: [pos[0] + g.range(-1, 1) * size * 0.3, ground, pos[2] + g.range(-1, 1) * size * 0.3], rise: g.range(0.45, 0.8), delay: i * (level > 2 ? 0.17 : 0.13) + g.next() * 0.1, density: 0.75, seed: g.int(1e6) }); }
    // 两侧地面喷花
    if (level > 1) for (const s of [-1, 1]) for (let k = 0; k < level - 1; k++) { const p = this.screen(cam, s * (0.55 + k * 0.2), -0.12 + k * 0.1, R * (10 + k * 5), ground); this.burst({ kind: 'fountain', pos: [p[0], ground, p[2]], size: R * 3, colors: [C.gold, C.white], delay: k * 0.25, seed: g.int(1e6) }); }
  }
  /** 礼花箱：一百响里的十几响，从 p 往天上窜 */
  cake(p: V3, R: number, n = 14) { const g = this.g; for (let i = 0; i < n; i++) { const a = g.range(0, 6.28), r = R * g.range(0.5, 4.5), h = R * g.range(4.5, 9), size = R * g.range(1.3, 2.4); const kind = g.pick(['peony', 'crackle', 'chrys', 'ring', 'strobe'] as ShellKind[]); this.burst({ kind, pos: [p[0] + Math.cos(a) * r, p[1] + h, p[2] + Math.sin(a) * r], from: p, rise: g.range(0.35, 0.6), size, colors: this.pal(kind), delay: i * 0.17, density: 0.55, seed: g.int(1e6) }); } }
}
