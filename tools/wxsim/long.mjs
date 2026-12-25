/** 原速玩一整局：机器人从开局滚到零点、放完烟花、出结算，一点不快进，约九分钟。看有没有卡顿、报错，烟花跟音乐差多少。
 *  node tools/wxsim/long.mjs [--root build/wx/min] [--size 390x844] [--dpr 3] [--q plat=android] */
import { open } from './run.mjs';
const opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, T = setTimeout(() => { console.log('超时'); process.exit(2); }, 590000);
const g = await open({ size: opt('size', '390x844'), dpr: +opt('dpr', 3), root: opt('root', 'build/wx/min'), q: opt('q', ''), timeout: 60000 }), { p, errs } = g; await p.waitForFunction(() => __sim.G.READY || __sim.G.FAIL, null, { timeout: 45000 }); await p.waitForTimeout(1500);
await p.touchscreen.tap(30, 300); /* 点一下，声音才开得了 */
await p.evaluate(() => {
  const G = __sim.G, a = (window.a = G.__baang), S = (window.S = { seg: {}, off: [], now: '' }); a.bot = new G.Bot(0.85, 5); let last = performance.now();
  const tick = () => { const t = performance.now(), d = t - last; last = t; const k = a.mode === 'play' ? 'play' + (a.sim.zone ?? '') : a.mode, s = (S.seg[k] ??= { n: 0, ms: 0, over34: 0, over100: 0, max: 0 }); if (S.now === k) { s.n++; s.ms += d; if (d > 34) s.over34++; if (d > 100) s.over100++; if (d > s.max) s.max = d; } S.now = k; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  setInterval(() => { if (a.mode === 'finale' && a.fin.t > 1 && a.fin.t < 83) S.off.push(a.fin.t - a.au.musicTime()); }, 500); a.hooks.start('羊年大吉');
});
const t0 = Date.now(), say = async (w) => { const r = await p.evaluate(() => ({ m: a.mode, R: a.sim.R, left: a.sim.left, heap: performance.memory.usedJSHeapSize / 1048576, ui: __sim.G.mem.bytes / 1048576, q: a.st.q, s: __sim.ac?.state })); console.log(`${((Date.now() - t0) / 1000).toFixed(0)} 秒  ${w ?? r.m}  直径 ${(r.R * 2).toFixed(2)} 米  还剩 ${r.left?.toFixed?.(0)} 秒  脚本堆 ${r.heap.toFixed(0)} MB  界面贴图 ${r.ui.toFixed(0)} MB  画质 ${r.q}  声音 ${r.s}`); return r; };
let seen = ''; for (;;) { await p.waitForTimeout(1000); const s = Math.round((Date.now() - t0) / 1000), m = await p.evaluate(() => a.mode); if (m !== seen || s % 60 === 0) { seen = m; await say(); } if (m === 'result') break; }
await p.waitForTimeout(6000); /* 先取数再截图：截图会让画面停一下 */ const r = await p.evaluate(() => JSON.parse(JSON.stringify({ seg: S.seg, off: S.off, bad: __sim.bad, cost: [__sim.G.cost.ms / __sim.G.cost.n, __sim.G.cost.max] }))); await p.screenshot({ path: 'logs/wx/long.png' });
for (const [k, s] of Object.entries(r.seg)) console.log(`${k.padEnd(8)} ${(1000 / (s.ms / s.n)).toFixed(1)} 帧，${s.n} 帧里超过 34 毫秒的 ${s.over34}、超过 100 毫秒的 ${s.over100}，最长 ${s.max.toFixed(0)}`);
if (r.off.length) { const v = r.off.map(Math.abs); console.log(`烟花和音乐差：平均 ${(v.reduce((x, y) => x + y) / v.length * 1000).toFixed(0)} 毫秒，最多 ${(Math.max(...v) * 1000).toFixed(0)}（量了 ${v.length} 回）`); }
console.log('界面每帧', r.cost.map((x) => x.toFixed(2)).join('，最长 '), '毫秒；不合规', r.bad.length, r.bad.slice(0, 5)); const e = errs.filter((x) => !/^警告/.test(x)); const th = await p.evaluate(() => { const t = __sim.G.thin?.(); return t ? { ...t.stat } : null; }); if (th) console.log('薄声卡', JSON.stringify(th)); console.log('黑匣子', await p.evaluate(() => __sim.wx.getStorageSync('baang.box') + ' ' + __sim.wx.getStorageSync('baang.beat'))); console.log('报错', e.length, [...new Set(e)].slice(0, 5).join('\n')); clearTimeout(T); await g.done(); process.exit(0);
