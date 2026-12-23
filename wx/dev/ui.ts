/** 界面自测页的小游戏版：跟 dev/ui.ts 用同一份画面表 */
import { frame, screen, win } from '../env';
import { body, El, ops, Tx, type AnimOpt, type KF } from '../dom/dom';
import { look, window as w } from '../dom';
import { busy, tick } from '../dom/anim';
import { probe } from '../dom/canvas';
import { begin, cost } from '../dom/frame';
import { count, hit, paint } from '../dom/paint';
import { gl, mem, way } from '../dom/gpu';
import { upDown } from '../dom/font';
import { words } from '../dom/geo';
import '../../dev/ui';
const G = GameGlobal as Record<string, unknown>; /* 逐元素比位置的时候，两边都不许动 */ const still = new URLSearchParams(location.search).get('still') !== '0'; if (still) { ops.animate = (_e, _k, o) => { const a = { onfinish: null as null | ((e: unknown) => void), cancel() { a.onfinish = null; }, finish() { /* 直接当它放完了 */ } }; setTimeout(() => a.onfinish?.({ target: a }), (o.duration ?? 0) + (o.delay ?? 0)); return a; }; ops.anims = () => []; ops.moved = () => { /* 不动 */ }; }
body.style.cssText = 'background:radial-gradient(ellipse at 50% 60%,#2a3a78,#0b1030 75%)';
let hold = false; const fit = () => { requestAnimationFrame(fit); const W = Math.round(win.w * win.dpr), H = Math.round(win.h * win.dpr); if (screen.width !== W || screen.height !== H) { screen.width = W; screen.height = H; } };
void probe('probe.png').then((x) => { console.log(x); fit(); begin(); const go = frame.after!; frame.after = (t) => { if (!hold) go(t); }; });
G.hit = (x: number, y: number) => { const e = hit(x, y); return e ? e.tag + '.' + [...e.cls].join('.') : null; };
G.cost = cost; G.count = count; G.mem = mem; G.way = way; G.gl = gl;
G.busy = busy;
/** 同一段动画在几个时刻的位置和透明度，给 tools/wxsim/anim_cmp.mjs 跟 Chrome 比。to：改成这个样式，看过渡 */
G.pose = (css: string, kf: KF[] | null, o: AnimOpt | null, to: string | null, times: number[]) => {
  hold = true; const e = new El('div'); e.style.cssText = css; body.append(e); const t0 = performance.now() + 5000; tick(t0); ops.flush(); paint(); if (kf) e.animate(kf, o!); if (to !== null) e.style.cssText = to; ops.flush(); tick(t0 + 10); const r = times.map((t) => { tick(t0 + 10 + t); ops.flush(); const b = e.getBoundingClientRect(), a = e.fx?.opacity ?? +(e.cs!.own.opacity ?? 1); return [b.left, b.top, b.width, b.height, a * 100]; }); e.remove(); hold = false; return r;
};
G.w = w; G.body = body; G.win = win;
/** 每个元素、每行字在哪儿，给 tools/wxsim/ui_cmp.mjs 跟真网页比 */
const ud = (e: El) => upDown(e.cs!.inh.fs, e.cs!.inh.ff), r1 = (v: number) => Math.round(v * 100) / 100;
G.dump = () => {
  ops.flush(); const o: Record<string, number[]> = {}, t: Record<string, number[]> = {}; const all = new Map<El, [number, number, number, number, number, number]>(); for (const { f, r } of words(body, ud)) { if (!f.s) continue; const q = all.get(f.e); if (q) { q[0] = Math.min(q[0], r[0]); q[1] = Math.min(q[1], r[1]); q[2] = Math.max(q[2], r[2]); q[3] = Math.max(q[3], r[3]); if (Math.abs(q[5] - r[1]) > 3) { q[4]++; q[5] = r[1]; } } else all.set(f.e, [...r, 1, r[1]]); }
  const go = (e: El, path: string) => { let i = 0; for (const c of e.childNodes) { if (!(c instanceof El)) continue; const p = path + '/' + i++ + c.tag + (c.cls.size ? '.' + [...c.cls].join('.') : ''); if (!c.offsetWidth && !c.offsetHeight) continue; const r = c.getBoundingClientRect(); o[p] = [c.offsetWidth, c.offsetHeight, r.left, r.top, r.width, r.height].map(r1); const q = all.get(c); if (q) t[p] = [q[0], q[1], q[2] - q[0], q[3] - q[1], q[4]].map(r1); go(c, p); } }; go(body.childNodes[0] as El, ''); return { o, t };
};
void Tx;
