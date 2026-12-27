import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const arg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const distDir = path.resolve(arg('--dist', 'dist'));
const outDir = path.resolve(arg('--out', 'logs/smoke'));
const only = arg('--only', '').split(',').map(s => s.trim()).filter(Boolean);
const jobs = Math.max(1, parseInt(arg('--jobs', '3'), 10) || 3);

const CSP = "default-src 'self' 'unsafe-inline' data: blob:; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:";
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
};

function startServer(root) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      res.setHeader('Content-Security-Policy', CSP);
      let urlObj;
      try {
        urlObj = new URL(req.url || '/', 'http://127.0.0.1');
      } catch {
        res.writeHead(400);
        return res.end('Bad Request');
      }
      if (urlObj.pathname === '/__host.html') {
        const qs = urlObj.search.replace(/"/g, '&quot;');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0}</style></head><body><iframe id="f" src="/index.html${qs}" sandbox="allow-scripts allow-same-origin" allow="autoplay; fullscreen" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe></body></html>`);
      }
      if (urlObj.pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
      let rel;
      try {
        rel = decodeURIComponent(urlObj.pathname);
      } catch {
        res.writeHead(400);
        return res.end('Bad Request');
      }
      if (rel === '/') rel = '/index.html';
      const filePath = path.resolve(root, '.' + rel);
      if (filePath !== root && !filePath.startsWith(root + path.sep)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      fs.stat(filePath, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404);
          return res.end('Not Found');
        }
        const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
        const range = req.headers.range;
        if (range) {
          const m = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (!m) {
            res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
            return res.end();
          }
          const start = m[1] ? parseInt(m[1], 10) : Math.max(0, st.size - parseInt(m[2], 10));
          const end = m[2] && m[1] ? parseInt(m[2], 10) : st.size - 1;
          if (Number.isNaN(start) || Number.isNaN(end) || start > end || end >= st.size) {
            res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
            return res.end();
          }
          res.writeHead(206, {
            'Content-Type': type,
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes ${start}-${end}/${st.size}`,
            'Content-Length': end - start + 1,
          });
          return fs.createReadStream(filePath, { start, end }).pipe(res);
        }
        res.writeHead(200, {
          'Content-Type': type,
          'Accept-Ranges': 'bytes',
          'Content-Length': st.size,
        });
        fs.createReadStream(filePath).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
const btn = (f, name) => f.getByRole('button', { name, exact: false }).first();
const mode = (f, m, ms = 10000) => until(f, x => window.__baang?.mode === x, m, { timeout: ms });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitHidden(loc, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await loc.isHidden()) return;
    await sleep(100);
  }
  throw new Error('element still visible');
}

async function waitCond(fn, ms = 5000, msg = 'condition timeout') {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return;
    await sleep(100);
  }
  throw new Error(msg);
}

/** 页面的内容安全策略不许 eval，Playwright 的 waitForFunction 会被拦，所以自己轮询 */
async function until(f, fn, a, { timeout = 10000 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await f.evaluate(fn, a)) return;
    if (Date.now() > end) throw new Error('等不到：' + String(fn).replace(/\s+/g, ' ').slice(0, 140));
    await sleep(40);
  }
}

async function getFrame(page) {
  const el = await page.waitForSelector('#f', { timeout: 15000 });
  const f = await el.contentFrame();
  ok(f, 'iframe contentFrame missing');
  await until(f, 'window.READY === true', null, { timeout: 45000 });
  await until(f, () => !document.querySelector('.load.on') && !document.getElementById('boot'), null, { timeout: 12000 }); // 载入页收干净
  await page.waitForTimeout(700);
  await f.evaluate(() => window.focus());
  return f;
}

const MOBILE = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const D1280 = { viewport: { width: 1280, height: 720 } };

function makeTitleCase(w, h, mobile) {
  return {
    name: `title@${w}x${h}`,
    run: async open => {
      const { f } = await open({ viewport: { width: w, height: h }, ...(mobile ? MOBILE : {}) }, '');
      for (const label of ['开滚', '羊册', '烟花工坊', '设置']) {
        const loc = btn(f, label);
        ok(await loc.isVisible(), `${label} not visible`);
        const box = await loc.boundingBox();
        ok(box, `${label} no boundingBox`);
        const pad = label === '开滚' ? 12 : 2;
        ok(
          box.x >= -pad && box.y >= -pad && box.x + box.width <= w + pad && box.y + box.height <= h + pad,
          `${label} out of viewport: ${JSON.stringify(box)}`
        );
        ok(box.width >= 40 && box.height >= 40, `${label} too small: ${box.width}x${box.height}`);
        const hit = await loc.evaluate((el, pt) => {
          const top = document.elementFromPoint(pt.x, pt.y);
          return !!top && (top === el || el.contains(top));
        }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
        ok(hit, `${label} center blocked`);
      }
    },
  };
}

const cases = [
  makeTitleCase(400, 780, true),
  makeTitleCase(844, 390, true),
  makeTitleCase(700, 800, false),
  makeTitleCase(1280, 720, false),
  makeTitleCase(1920, 1080, false),
  {
    name: 'settings',
    run: async open => {
      const { page, f } = await open(D1280, '');
      await btn(f, '设置').click();
      const dlg = f.getByRole('dialog');
      await dlg.waitFor({ state: 'visible', timeout: 5000 });
      await f.getByRole('radio', { name: '低' }).click();
      await until(f, () => window.__baang?.st?.q === 0, null, { timeout: 5000 });
      await page.keyboard.press('Escape');
      await waitHidden(dlg, 5000);
      await page.reload();
      const f2 = await getFrame(page);
      const q = await f2.evaluate(() => window.__baang?.st?.q);
      ok(q === 0, `expected persisted q===0, got ${q}`);
    },
  },
  {
    name: 'album',
    run: async open => {
      const { page, f } = await open(D1280, '');
      await btn(f, '羊册').click();
      const dlg = f.getByRole('dialog');
      await dlg.waitFor({ state: 'visible', timeout: 5000 });
      const count = await f.getByRole('listitem').count();
      ok(count === 42, `expected 42 listitems (12 sheep + 30 sayings), got ${count}`);
      await page.keyboard.press('Escape');
      await waitHidden(dlg, 5000);
    },
  },
  {
    name: 'play',
    run: async open => {
      const { page, f } = await open(D1280, '');
      await f.locator('input:visible').first().fill('发大财');
      await btn(f, '开滚').click();
      await mode(f, 'intro', 10000);
      await page.waitForTimeout(800);
      await page.keyboard.press('Space');
      await mode(f, 'play', 10000);
      const p0 = await f.evaluate(() => ({ x: window.__baang.sim.x, z: window.__baang.sim.z }));
      await page.keyboard.down('KeyW');
      await page.waitForTimeout(2500);
      await page.keyboard.up('KeyW');
      const s1 = await f.evaluate(() => ({
        x: window.__baang.sim.x,
        z: window.__baang.sim.z,
        picks: window.__baang.sim.picks,
        charges: window.__baang.sim.charges,
      }));
      ok(Math.hypot(s1.x - p0.x, s1.z - p0.z) > 0.1, 'player did not move');
      ok(s1.picks >= 1, `expected picks >= 1, got ${s1.picks}`);
      if (s1.charges > 0) {
        await page.keyboard.press('Space');
        await until(f, c => window.__baang.sim.charges === c - 1, s1.charges, { timeout: 1500 });
      }
      await page.keyboard.press('Escape');
      await until(f, () => window.__baang.paused === true, null, { timeout: 3000 });
      await f.getByRole('dialog', { name: '暂停' }).waitFor({ state: 'visible', timeout: 3000 });
      const left1 = await f.evaluate(() => window.__baang.sim.left);
      await page.waitForTimeout(700);
      const left2 = await f.evaluate(() => window.__baang.sim.left);
      ok(left1 === left2, `sim.left changed while paused: ${left1} -> ${left2}`);
      await page.keyboard.press('Escape');
      await until(f, () => window.__baang.paused === false, null, { timeout: 3000 });
      await page.waitForTimeout(500);
      ok(await f.evaluate(() => window.__baang.paused === false), 'paused did not stay false');
      await page.keyboard.press('Escape');
      await until(f, () => window.__baang.paused === true, null, { timeout: 3000 });
      await btn(f, '接着滚').click();
      await until(f, () => window.__baang.paused === false, null, { timeout: 3000 });
      await page.keyboard.press('Escape');
      await until(f, () => window.__baang.paused === true, null, { timeout: 3000 });
      const restartHandle = await btn(f, '重来').elementHandle();
      ok(restartHandle, '重来 button handle missing');
      await restartHandle.click();
      await page.waitForTimeout(750); // 半秒内的第二下算连点，不当确认
      await restartHandle.click();
      await until(f, 
        () => window.__baang.mode === 'play' && window.__baang.sim.picks < 5 && window.__baang.sim.left > 350,
        null,
        { timeout: 10000 }
      );
    },
  },
  {
    name: 'finale',
    run: async open => {
      const { page, f } = await open(D1280, 'fin=300');
      await mode(f, 'finale', 15000);
      await page.waitForTimeout(1500);
      await btn(f, '跳过').click();
      await mode(f, 'result', 15000);
      await f.getByRole('dialog', { name: '结算' }).waitFor({ state: 'visible', timeout: 5000 });
      await btn(f, '存成贺卡').click();
      const cardImg = f.getByRole('dialog', { name: '贺卡' }).locator('img').first();
      await waitCond(async () => (await cardImg.evaluate(el => el.naturalWidth).catch(() => 0)) >= 1000, 10000, 'card img naturalWidth < 1000');
      await btn(f, '收起来').click();
      await btn(f, '烟花工坊').click();
      await mode(f, 'free', 10000);
      await page.mouse.click(1280 * 0.5, 720 * 0.3);
      await until(f, () => window.__baang.st.fw.shells.some(s => s.st > 0), null, { timeout: 1500 });
      await btn(f, '返回').click();
      await mode(f, 'title', 10000);
    },
  },
  {
    name: 'home',
    run: async open => {
      const { page, f } = await open({ viewport: { width: 400, height: 780 }, ...MOBILE }, 'fin=300');
      await mode(f, 'finale', 15000);
      await page.waitForTimeout(1500);
      await btn(f, '跳过').click();
      await mode(f, 'result', 15000);
      await btn(f, '回标题').click();
      await mode(f, 'title', 10000);
      ok(await btn(f, '开滚').isVisible(), '开滚 not visible');
    },
  },
  {
    // 同一次打开里换到新的一晚：这一晚多出来的东西也得画得出来
    name: 'nights',
    run: async open => {
      const { f } = await open(D1280, '');
      for (const luck of ['sanyang', 'wugu', 'hejia', 'ruixue']) {
        const r = await f.evaluate(async luck => {
          const a = window.__baang;
          a.force = { luck };
          a.mode = 'x';
          a.toTitle();
          await new Promise(done => setTimeout(done, 120));
          a.tick(1 / 60);
          const p = a.st.props, short = [p.l0, p.l1, p.l2, p.sh, p.sh2].flat().filter(q => (q.geo._maxInstanceCount ?? 1e9) < q.ib.count).length;
          return { night: a.night.luck, items: a.world.n, short };
        }, luck);
        ok(r.night === luck && r.items > 5000, `night ${JSON.stringify(r)}`);
        ok(r.short === 0, `换到 ${luck} 这晚，有 ${r.short} 批东西画不全`);
      }
    },
  },
  {
    name: 'free',
    run: async open => {
      const { page, f } = await open({ viewport: { width: 844, height: 390 }, ...MOBILE }, '');
      await btn(f, '烟花工坊').click();
      await mode(f, 'free', 10000);
      await f.getByRole('radio', { name: '垂柳' }).click();
      await page.mouse.click(844 * 0.4, 390 * 0.25);
      await f.locator('input:visible').first().fill('恭喜发财');
      await page.mouse.click(844 * 0.5, 390 * 0.3);
      await f.getByRole('switch', { name: '自动连放' }).click();
      await until(f, 
        () => window.__baang.st.fw.shells.filter(s => s.st > 0).length >= 2,
        null,
        { timeout: 3000 }
      );
      await btn(f, '返回').click();
      await mode(f, 'title', 10000);
    },
  },
  {
    name: 'resize',
    run: async open => {
      const { page, f } = await open(D1280, 'warp=120');
      for (const [w, h] of [[400, 780], [844, 390], [700, 800], [1280, 720]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(700);
        const info = await f.evaluate(() => {
          const r = document.querySelector('#gl')?.getBoundingClientRect();
          return { w: r?.width ?? 0, h: r?.height ?? 0, sw: document.documentElement.scrollWidth, iw: window.innerWidth };
        });
        ok(Math.abs(info.w - w) <= 1 && Math.abs(info.h - h) <= 1, `resize ${w}x${h} #gl=${info.w}x${info.h}`);
        ok(info.sw <= info.iw + 1, `scrollWidth ${info.sw} > innerWidth ${info.iw}`);
      }
    },
  },
  {
    // 摇杆：按住划圈，底盘一动不动，方向对，松手归零；竖屏和页面内转横各一遍。手指按着暂停、再接着玩，底盘还在老地方。
    // 顺便查全页有没有会拦滑动的监听：有的话 iOS 26 上触摸会冻住（原因见 src/ui/touch.ts）
    name: 'stick',
    run: async open => {
      const { page, f } = await open({ viewport: { width: 390, height: 844 }, ...MOBILE }, 'play=1&q=0', () => {
        const add = EventTarget.prototype.addEventListener;
        window.__blocking = [];
        EventTarget.prototype.addEventListener = function (type, fn, o) {
          // 自动化工具自己也会往页面里挂监听，不算
          if (/^(touchmove|pointermove|gesture\w+)$/.test(type) && o?.passive !== true && !/InterceptorListeners/.test(new Error().stack)) window.__blocking.push(type);
          return add.call(this, type, fn, o);
        };
      });
      await mode(f, 'play', 20000);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ id: 1, x, y })) });
      const read = () => f.evaluate(async () => {
        // 划动的消息跟着画面走，等两帧才算收到
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const r = document.querySelector('.stb').getBoundingClientRect(), i = window.__baang.input;
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, sx: i.sx, sy: i.sy };
      });
      for (const turned of [false, true]) {
        if (turned) {
          await f.evaluate(() => window.__baang.hooks.pause(true));
          await btn(f, '横屏').click();
          await until(f, () => document.documentElement.classList.contains('turn'), null, { timeout: 4000 });
          await f.evaluate(() => window.__baang.hooks.pause(false));
        }
        await sleep(900);
        const home = await read();
        // 画面里往右、往上推，换成屏幕上的位移
        const at = (right, up) => (turned ? [home.x + up, home.y + right] : [home.x + right, home.y - up]);
        await touch('touchStart', [at(0, 0)]);
        for (let i = 1; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          await touch('touchMove', [at(Math.sin(a) * 150, (1 - Math.cos(a)) * 90)]);
          const p = await read(), d = Math.hypot(p.x - home.x, p.y - home.y);
          ok(d < 1.5, `${turned ? '转横' : '竖屏'}：按住时底盘挪了 ${d.toFixed(1)}px`);
        }
        await touch('touchMove', [at(120, 0)]);
        const right = await read();
        ok(right.sx > 0.9 && Math.abs(right.sy) < 0.1, `${turned ? '转横' : '竖屏'}：推右得到 ${right.sx},${right.sy}`);
        await touch('touchMove', [at(0, 120)]);
        const up = await read();
        ok(up.sy > 0.9 && Math.abs(up.sx) < 0.1, `${turned ? '转横' : '竖屏'}：推上得到 ${up.sx},${up.sy}`);
        await f.evaluate(() => window.__baang.hooks.pause(true));
        await sleep(200);
        const held = await read();
        ok(!held.sx && !held.sy, '暂停了还在推');
        await f.evaluate(() => window.__baang.hooks.pause(false));
        await sleep(200);
        await touch('touchMove', [at(2, 120)]);
        const again = await read();
        ok(again.sy > 0.9 && Math.hypot(again.x - home.x, again.y - home.y) < 1.5, `${turned ? '转横' : '竖屏'}：暂停再接着玩，读数 ${again.sx},${again.sy}，底盘挪了 ${Math.hypot(again.x - home.x, again.y - home.y).toFixed(1)}px`);
        await touch('touchEnd', []);
        const rest = await read();
        ok(!rest.sx && !rest.sy, '松手没归零');
      }
      const blocking = await f.evaluate(() => window.__blocking);
      ok(!blocking.length, `有会拦滑动的监听：${blocking.join('、')}`);
    },
  },
  {
    // 横屏：标题上转过去，画面铺满、按钮都在，再竖回来
    name: 'turn',
    run: async open => {
      const w = 390, h = 780;
      const { f } = await open({ viewport: { width: w, height: h }, ...MOBILE }, '');
      const look = () => f.evaluate(() => {
        const r = document.getElementById('stage').getBoundingClientRect(), g = document.getElementById('gl');
        return { x: r.x, y: r.y, w: r.width, h: r.height, gw: g.clientWidth, gh: g.clientHeight, on: document.documentElement.classList.contains('turn') };
      });
      await btn(f, '横屏').click();
      await until(f, () => document.documentElement.classList.contains('turn'), null, { timeout: 4000 });
      await sleep(600);
      const s = await look();
      ok(Math.abs(s.x) < 1 && Math.abs(s.y) < 1 && Math.abs(s.w - w) < 1 && Math.abs(s.h - h) < 1 && s.gw === h && s.gh === w, `转横没铺满 ${JSON.stringify(s)}`);
      for (const label of ['开滚', '羊册', '烟花工坊', '设置', '竖屏']) {
        const box = await btn(f, label).boundingBox();
        ok(box && box.x >= -12 && box.y >= -12 && box.x + box.width <= w + 12 && box.y + box.height <= h + 12, `转横后 ${label} 出界 ${JSON.stringify(box)}`);
      }
      await btn(f, '羊册').click();
      await f.getByRole('dialog', { name: '羊册' }).waitFor({ state: 'visible', timeout: 3000 });
      await btn(f, '关上').click();
      await sleep(500);
      await btn(f, '竖屏').click();
      await until(f, () => !document.documentElement.classList.contains('turn'), null, { timeout: 4000 });
      await sleep(400);
      const t = await look();
      ok(t.gw === w && t.gh === h && !t.on, `竖不回来 ${JSON.stringify(t)}`);
    },
  },
  {
    name: 'hidden',
    run: async open => {
      const { f } = await open(D1280, 'warp=60');
      await f.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await until(f, () => window.__baang.paused === true, null, { timeout: 3000 });
      await f.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await btn(f, '接着滚').click();
      await until(f, () => window.__baang.paused === false, null, { timeout: 3000 });
    },
  },
  {
    name: 'full',
    timeout: 170000,
    run: async open => {
      const { page, f } = await open(D1280, 'play=1&auto=1&seed=7&skill=0.7');
      await mode(f, 'play', 15000);
      await f.evaluate(() => { window.__baang.speed = 8; });
      await mode(f, 'finale', 90000);
      await f.evaluate(() => { window.__baang.speed = 1; });
      await page.waitForTimeout(6000);
      await btn(f, '跳过').click();
      await mode(f, 'result', 15000);
      const { R, picks } = await f.evaluate(() => ({ R: window.__baang.sim.R, picks: window.__baang.sim.picks }));
      ok(R > 25, `expected R > 25, got ${R}`);
      return `R=${R.toFixed(1)} picks=${picks}`;
    },
  },
];

const selected = only.length ? cases.filter(c => only.some(p => c.name.startsWith(p))) : cases;

async function runCase(browser, origin, tc) {
  const t0 = Date.now();
  const errs = [];
  let ctx;
  let page;
  let note = '';
  let passed = false;

  const open = async (ctxOptions, query, init) => {
    ctx = await browser.newContext(ctxOptions);
    page = await ctx.newPage();
    if (init) await page.addInitScript(init);
    page.on('pageerror', e => errs.push(`pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errs.push(`console.error: ${m.text()}`); });
    page.on('requestfailed', r => errs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText || ''}`));
    page.on('request', r => {
      const u = r.url();
      if (u.startsWith('data:') || u.startsWith('blob:')) return;
      try {
        if (new URL(u).origin !== origin) errs.push(`external: ${u}`);
      } catch {
        errs.push(`external: ${u}`);
      }
    });
    await page.goto(`${origin}/__host.html${query ? '?' + query : ''}`, { waitUntil: 'domcontentloaded' });
    const f = await getFrame(page);
    return { ctx, page, f };
  };

  let timer;
  try {
    const ms = tc.timeout || 60000;
    const res = await Promise.race([
      tc.run(open),
      new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`timeout ${ms}ms`)), ms); }),
    ]);
    if (typeof res === 'string') note = res;
    if (errs.length) {
      note = errs.slice(0, 3).map(s => s.slice(0, 300)).join(' | ');
    } else {
      passed = true;
    }
  } catch (e) {
    const parts = [String(e?.message || e).slice(0, 300)];
    if (errs.length) parts.push(...errs.slice(0, 3).map(s => s.slice(0, 300)));
    note = parts.join(' | ');
  } finally {
    clearTimeout(timer);
    if (page) {
      await page.screenshot({ path: path.join(outDir, `${tc.name}.jpg`), type: 'jpeg', quality: 80, fullPage: true }).catch(() => {});
    }
    if (ctx) await ctx.close().catch(() => {});
  }

  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`${passed ? '通过' : '失败'}  ${tc.name}  ${sec}s  ${note}`.trimEnd());
  return passed;
}

const tAll = Date.now();
fs.mkdirSync(outDir, { recursive: true });
const { server, origin } = await startServer(distDir);
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});

let failed = 0;
let idx = 0;
await Promise.all(Array.from({ length: Math.min(jobs, selected.length) }, async () => {
  while (idx < selected.length) {
    const tc = selected[idx++];
    if (!(await runCase(browser, origin, tc))) failed++;
  }
}));

const totalSec = ((Date.now() - tAll) / 1000).toFixed(1);
console.log(`共 ${selected.length} 个，失败 ${failed} 个，用时 ${totalSec}s`);
await browser.close().catch(() => {});
await new Promise(r => server.close(r));
process.exit(failed ? 1 : 0);
