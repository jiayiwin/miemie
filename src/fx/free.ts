/** 烟花工坊：冰湖边，隔着湖看全城。点哪儿在哪儿放 */
import type { App } from '../app';
import type { BurstOpt, ShellKind, V3 } from '../contracts';
import { clamp, damp, lerp } from '../core/math';
import { idx } from '../level/catalog';
import { BIG, fitText } from './show';
export const LAKE_VIEW = { p: [368, 6.5, 100] as V3, l: [100, 78, 58] as V3, fov: 62 };
export class Workshop {
  t = 0; kind = 'peony'; text = '新年快乐'; auto = true; next = 1.2; idle = 0; px = 0; py = 0; hold: { x: number; y: number } | null = null; private ht = 0; private n = 0;
  constructor(private a: App) {}
  start() { const st = this.a.st; st.clearView(368, 100, 100, 58, 88, 4); st.reflect = 1; st.env.skyU.uWarm.value = 0.5; st.env.skyU.uDim.value = 0.6; this.t = 0; this.next = 0.6; this.idle = 9; }
  tap(x: number, y: number) { this.idle = 0; this.launch(x * 2 - 1, 1 - y * 2, this.kind, 1); }
  private launch(sx: number, sy: number, kind: string, k: number) {
    const A = this.a, g = A.show.g, cam = A.st.rig.cam, asp = Math.min(1, cam.aspect), d = 330 + g.range(-40, 60), H = d * Math.tan((cam.fov * Math.PI) / 360), pos = A.show.screen(cam, clamp(sx, -0.96, 0.96), clamp(sy, -0.1, 0.94), d, 40);
    const o: BurstOpt = { kind: 'peony', pos, size: H * asp * g.range(0.3, 0.4) * k, colors: A.show.pal(kind), from: [pos[0] + g.range(-14, 14), 2, pos[2] + g.range(-14, 14)], rise: g.range(0.85, 1.15), seed: g.int(1e6) };
    if (kind.startsWith('shape:')) { o.kind = 'shape'; o.shape = idx(kind.slice(6)); o.size = H * asp * 0.34 * k; o.gain = 0.7; Object.assign(o, A.show.flat(cam)); } else if (kind === 'text') { const f = fitText(this.text || '新年快乐', H * cam.aspect, H, 0.74); o.kind = 'text'; o.text = f.text; o.size = f.size; o.colors = undefined; const s0 = f.size * 0.98, c = Math.max(0, H * cam.aspect * 0.88 * (1 - (s0 * 0.21) / d) - s0); /* 放在边上离镜头更近，会显得更大 */ if (cam.aspect < 1.2) sx = 0; else sx = clamp(sx, -c / (H * cam.aspect), c / (H * cam.aspect)); o.pos = A.show.screen(cam, sx, clamp(sy, 0.12, 0.6), d, 40); o.from = [o.pos[0], 2, o.pos[2]]; Object.assign(o, A.show.flat(cam)); } else if (kind === 'fountain') { o.kind = 'fountain'; o.pos = [pos[0], 1, pos[2]]; o.from = undefined; o.size = H * 0.5; } else { o.kind = kind as ShellKind; if (kind === 'willow' || kind === 'thousand') o.size *= 1.25; }
    A.show.burst(o);
  }
  update(dt: number) {
    this.t += dt; this.idle += dt; const A = this.a, rig = A.st.rig, L = A.st.post.look, V = LAKE_VIEW, port = Math.max(0, 1 - rig.aspect), a = Math.sin(this.t * 0.05) * 0.05;
    const dx = V.p[0] - V.l[0], dz = V.p[2] - V.l[2]; rig.cam.position.set(V.l[0] + dx * Math.cos(a) - dz * Math.sin(a), V.p[1] + Math.sin(this.t * 0.11) * 1.5, V.l[2] + dx * Math.sin(a) + dz * Math.cos(a)); this.px = damp(this.px, 0, 2, dt); rig.look.set(V.l[0], V.l[1] - port * 78, V.l[2]); rig.fov = lerp(V.fov, 66, port); rig.R = 4; rig.finish(dt, 0.8, 3200); L.aperture = 0; L.focus = 300; L.bars = 0;
    const v = A.st.view; v.on = true; v.x = 180; v.y = 0; v.z = 70; v.R = 32;
    if (this.hold && this.kind !== 'text') { this.ht -= dt; if (this.ht <= 0) { this.ht = 0.2; this.tap(this.hold.x, this.hold.y); } } else this.ht = 0.28;
    if (this.auto && this.idle > 2.2) { this.next -= dt; if (this.next <= 0) { const g = A.show.g; this.n++; const big = this.n % 9 === 0; this.next = big ? 1.6 : g.range(0.35, 0.95); const k = big ? 'text' : g.next() < 0.28 ? 'shape:' + g.pick(['sheep_orange', 'dumpling', 'lantern', 'lion', 'cat', 'pagoda', 'lamp_fish', 'mahjong_fa', 'hongbao', 'teapot', 'snowman', 'sheep_cotton']) : g.pick(BIG); this.launch(big ? 0 : g.range(-0.8, 0.8), big ? 0.5 : g.range(0.1, 0.85), k, big ? 1 : g.range(0.75, 1.15)); } }
  }
}
