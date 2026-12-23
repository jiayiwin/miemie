/** 用真显卡的无头 Chrome 打开页面截图。
 * node tools/shot.mjs <url> <out.png|out-%d.png> [--size 1280x720] [--wait js表达式] [--run "js;js"] [--t 秒] [--n 张数 --gap 秒] [--touch] [--fps]
 * 页面报错会打印出来；--run 里的代码在 wait 成立之后执行，可以是 async 表达式 */
import { chromium } from 'playwright-core';
const a = process.argv.slice(2), url = a[0], out = a[1]; const opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }; const has = (k) => a.includes('--' + k);
const [w, h] = opt('size', '1280x720').split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-background-timer-throttling'] });
const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(opt('dpr', 1)), hasTouch: has('touch'), isMobile: has('touch') }); const p = await c.newPage(); let errs = 0;
p.on('pageerror', (e) => { errs++; if (errs < 12) console.log('PAGEERROR', String(e.stack || e).slice(0, 900)); });
p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|swiftshader/i.test(t))) { errs++; if (errs < 12) console.log(m.type().toUpperCase(), t.slice(0, 1500)); } else if (t.startsWith('[log]')) console.log(t); });
const T = setTimeout(async () => { console.log('TIMEOUT'); try { await p.screenshot({ path: out.replace('%d', 'timeout') }); } catch {} await b.close(); process.exit(2); }, Number(opt('timeout', 55)) * 1000);
await p.goto(url, { waitUntil: 'load' });
const wait = opt('wait', ''); if (wait) await p.waitForFunction(wait, null, { timeout: 45000 }).catch((e) => console.log('WAIT FAIL', String(e).slice(0, 200)));
const run = opt('run', ''); if (run) { const r = await p.evaluate(`(async()=>{${/\breturn\b/.test(run) ? run : run}})()`).catch((e) => console.log('RUN FAIL', String(e).slice(0, 600))); if (r !== undefined) console.log('RUN', typeof r === 'string' ? r : JSON.stringify(r)); }
await p.waitForTimeout(Number(opt('t', 0.5)) * 1000);
const n = Number(opt('n', 1)), gap = Number(opt('gap', 0.5)); for (let i = 0; i < n; i++) { await p.screenshot({ path: out.replace('%d', i) }); if (i < n - 1) await p.waitForTimeout(gap * 1000); }
const after = opt('after', ''); if (after) { const r = await p.evaluate(`(async()=>{${after}})()`).catch((e) => console.log('AFTER FAIL', String(e).slice(0, 600))); if (r !== undefined) console.log('AFTER', typeof r === 'string' ? r : JSON.stringify(r)); }
if (has('fps')) console.log('FPS', await p.evaluate(() => new Promise((f) => { let n = 0, t0 = performance.now(); const k = () => { n++; const t = performance.now(); t - t0 > 2000 ? f((n / (t - t0) * 1000).toFixed(1)) : requestAnimationFrame(k); }; requestAnimationFrame(k); })));
console.log('OK', out, 'errors', errs); clearTimeout(T); await b.close(); process.exit(0);
