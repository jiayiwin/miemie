/** 在模拟的微信小游戏环境里跑 dist-wx。不是微信，只用来证明没有依赖网页、把流程走通、截图。
 *  node tools/wxsim/run.mjs [--size 390x844] [--dpr 3] [--q "键=值&键=值"] [--wait js] [--run js] [--t 秒] [--shot 文件.png] [--fps 秒] [--headed]
 *  --serve [端口] [--open]  开服务，自己拿浏览器玩（try.html，手机大小的框）；--open 顺便把浏览器打开
 *  --run 里能用 S（模拟环境）、G（游戏的 GameGlobal）、wait(秒)、tap(x,y)、shot(文件名)、until(函数, 秒) */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ttf': 'font/ttf' };
const PAGE = '<!doctype html><meta charset="utf-8"><title>模拟小游戏</title><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden;touch-action:none;overscroll-behavior:none;user-select:none}</style><body><script src="/__sim/host.js"></script>';
export function serve(root = 'dist-wx', port = 0) {
  root = path.resolve(root); const br = new Map();
  const s = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), p = decodeURIComponent(u.pathname), send = (b, t) => { r.writeHead(200, { 'content-type': t ?? 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); }, safe = (base, x) => { const f = path.resolve(base, x); if (!f.startsWith(base)) throw new Error('越界'); return f; };
    try {
      if (p === '/') return send(PAGE, MIME['.html']); if (p === '/favicon.ico') { r.writeHead(204); return r.end(); }
      if (p.startsWith('/__sim/')) { const f = safe(here, p.slice(7)); return send(fs.readFileSync(f), MIME[path.extname(f)]); }
      if (p.startsWith('/__br/')) { const f = safe(root, p.slice(6)); let b = br.get(f); if (!b) br.set(f, (b = zlib.brotliDecompressSync(fs.readFileSync(f)))); return send(b); }
      if (p.startsWith('/pkg/')) { const f = safe(root, p.slice(5)); return send(fs.readFileSync(f), MIME[path.extname(f)]); }
    } catch (e) { if (e.code !== 'ENOENT') console.error(e); }
    r.writeHead(404); r.end();
  });
  // 端口被占了（多半是已经开着一个）就随便换一个
  return new Promise((ok, no) => { s.on('error', (e) => (e.code === 'EADDRINUSE' && port ? s.listen((port = 0), '127.0.0.1') : no(e))); s.on('listening', () => ok({ s, base: `http://127.0.0.1:${s.address().port}/` })); s.listen(port, '127.0.0.1'); });
}
export const ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-background-timer-throttling'];
/** 开一页。返回 { p, errs, done }；转屏由外面改窗口尺寸来装 */
export async function open(o = {}) {
  const { chromium } = await import('playwright-core'), v = o.srv ?? (await serve(o.root)), [w, h] = (o.size ?? '390x844').split('x').map(Number), b = o.browser ?? (await chromium.launch({ channel: 'chrome', headless: !o.headed, args: ARGS }));
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: o.dpr ?? 3, hasTouch: true, isMobile: true, userAgent: 'sim' }), errs = []; if (o.init) await c.addInitScript(...o.init); const p = await c.newPage();
  p.on('pageerror', (e) => errs.push('抛错 ' + String(e.stack || e).slice(0, 900))); p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errs.push(t.slice(0, 900)); else if (m.type() === 'warning' && !/GPU stall|swiftshader|ReadPixels/i.test(t)) errs.push('警告 ' + t.slice(0, 500)); else if (t.startsWith('[log]')) console.log(t); });
  let cur = [w, h]; await p.exposeFunction('__simTurn', async (d) => { const [a, z] = cur, wide = d === 'landscape'; if (wide !== a > z) { cur = [z, a]; await p.setViewportSize({ width: z, height: a }); } }); p.setDefaultTimeout(o.timeout ?? 50000);
  await p.goto(v.base + '?' + (o.q ?? ''), { waitUntil: 'load' }); return { p, c, b, errs, base: v.base, done: async () => { await c.close(); if (!o.browser) await b.close(); if (!o.srv) v.s.close(); } };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : (a[i + 1] ?? ''); }, has = (k) => a.includes('--' + k);
  if (has('serve')) { const v = await serve(opt('root', 'dist-wx'), +opt('serve', '5630') || 5630), u = v.base + '__sim/try.html'; console.log('在浏览器里打开 ' + u + ' （玩完在这里按 Ctrl+C 结束）'); if (has('open')) { const [c, x] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [u]]; spawn(c, x, { stdio: 'ignore', detached: true }).unref(); } }
  else {
    const T = setTimeout(() => { console.log('超时'); process.exit(2); }, +opt('timeout', 58) * 1000), g = await open({ size: opt('size', '390x844'), dpr: +opt('dpr', 3), q: opt('q', ''), headed: has('headed'), root: opt('root', 'dist-wx') }), { p, errs } = g; let code = 0;
    const cdp = await g.c.newCDPSession(p); await p.exposeFunction('shot', (f) => p.screenshot({ path: f })); await p.exposeFunction('tap', (x, y) => p.touchscreen.tap(x, y)); await p.exposeFunction('touch', (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) }));
    const js = (s) => p.evaluate(`(async()=>{const S=__sim,G=S.G,wait=(s)=>new Promise(f=>setTimeout(f,s*1000)),until=async(f,s=20)=>{const t=performance.now();while(!f()){if(performance.now()-t>s*1000)throw new Error('等不到 '+f);await wait(.05)}};${s}})()`);
    try { const w = opt('wait', ''); if (w) await p.waitForFunction(`(()=>{const S=window.__sim,G=S&&S.G;return ${w}})()`, null, { timeout: 45000 }); if (opt('t')) await p.waitForTimeout(+opt('t') * 1000); const r = opt('run', ''); if (r) { const x = await js(r); if (x !== undefined) console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 1)); } } catch (e) { code = 1; console.log('没跑通', String(e.message ?? e).slice(0, 900)); }
    if (has('fps')) console.log('帧率', await js(`let n=0;const s=${+opt('fps', 3) || 3},t=performance.now();while(performance.now()-t<s*1000){await new Promise(f=>requestAnimationFrame(f));n++}return (n/((performance.now()-t)/1000)).toFixed(1)`)); if (opt('shot')) await p.screenshot({ path: opt('shot') });
    const badList = await p.evaluate(() => window.__sim?.bad ?? ['没起来']); console.log(badList.length ? '不合规 ' + badList.length + ' 条\n' + badList.join('\n').slice(0, 3000) : '合规：没用到官方定义以外的东西'); if (errs.length) console.log('报错 ' + errs.length + ' 条\n' + [...new Set(errs)].slice(0, 10).join('\n').slice(0, 5000)); clearTimeout(T); await g.done(); process.exit(code);
  }
}
