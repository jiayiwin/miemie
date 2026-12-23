// node tools/ev.mjs "query" 秒 "js 表达式" [WxH] [采样次数] [间隔ms]  在真实页面里取值
import { chromium } from 'playwright-core';
const [q, t, js, sz = '1280x720', n = '1', gap = '200'] = process.argv.slice(2), [w, h] = sz.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }); const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
p.on('pageerror', (e) => console.log('ERR', String(e.stack).slice(0, 500)));
await p.goto('http://127.0.0.1:5628/?' + q); await p.waitForFunction('window.READY', null, { timeout: 50000 }); await p.waitForTimeout(+t * 1000);
for (let i = 0; i < +n; i++) { console.log(JSON.stringify(await p.evaluate(js))); if (+n > 1) await p.waitForTimeout(+gap); } await b.close(); process.exit(0);
