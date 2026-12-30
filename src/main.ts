import { App } from './app';
import { guard } from './core/turn';
import { Bot } from './game/bot';
import { asset, makeAudio, makeFireworks, makeHero, makeUI } from './mods';
const P = new URLSearchParams(location.search), num = (k: string, d: number) => (P.has(k) ? +P.get(k)! : d); /** 开局用哪档画质：先看显卡名字猜一个，之后由帧率说了算。null = 没有 WebGL 2 */
const guess = (): 0 | 1 | 2 | null => {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return null; let n = ''; try { const x = g.getExtension('WEBGL_debug_renderer_info'); n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* 有的浏览器不让看显卡名 */ }
  if (/SwiftShader|llvmpipe|Basic Render|Software/i.test(n)) return 0;
  if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return /Mali-(T|G[35]\d\b|G7[126]\b)|Adreno \(TM\) ([3-5]\d\d|61\d)|PowerVR/i.test(n) ? 0 : 1;
  return (/Intel/i.test(n) && !/Arc/i.test(n)) || /Radeon(\(TM\))? (Graphics|Vega|R\d)/i.test(n) ? 1 : 2;
};
const root = document.getElementById('ui')!;
/** 盖住整个画面的一句话：加载失败、显卡断线、浏览器太旧时用 */
const say = (t: string, again = false) => { document.getElementById('boot')?.remove(); const d = document.createElement(again ? 'button' : 'div'), p = document.createElement('p'), i = new Image(); d.id = 'boot'; d.className = 'say'; i.alt = ''; i.onerror = () => i.remove(); i.src = asset('logo.webp'); p.textContent = t; d.append(i, p); if (again) d.addEventListener('click', () => location.reload()); (document.getElementById('stage') ?? document.body).append(d); };
const wait = (ms: number) => new Promise<void>((f) => setTimeout(f, ms));
guard(); (window as unknown as { __up: number }).__up = 1; // 首屏的兜底提示到此为止，后面出错由 say() 说
async function main() {
  const cv = document.getElementById('gl') as HTMLCanvasElement, auto = guess(), q = num('q', auto ?? 0) as 0 | 1 | 2; if (auto === null) { say('这个浏览器开不了 WebGL 2。打开“硬件加速”，或者换成新版 Chrome、Edge、Safari 再来滚。'); return; }
  let app!: App; cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); app?.halt(); say('画面断了一下。点一下，从头来过。', true); });
  const hooks = new Proxy({}, { get: (_, k) => (...a: unknown[]) => (app?.hooks as unknown as Record<string, (...x: unknown[]) => void>)[k as string]?.(...a) });
  const ui = makeUI(root, hooks as never), au = makeAudio(); app = new App(cv, ui, au, q); (window as unknown as { __baang: App }).__baang = app; /* 调试：?night=daji&seed=8020 指定过哪一晚 */ if (P.has('night')) app.force.luck = P.get('night')!; if (P.has('seed')) app.force.seed = num('seed', 1); if (P.has('roll')) { const m = num('roll', 1); app.roll = m === 0 || m === 2 ? m : 1; }
  // 界面的小图先到齐再换成载入页（首屏那张一直垫着），模型晚一步开始下，不跟它们抢带宽
  const art = ui.ready ?? wait(0); let shown = false, prog = 0; const load = (p: number) => { prog = Math.max(prog, p); if (shown) ui.loading(prog); }; const reveal = Promise.race([art, wait(2500)]).then(() => { shown = true; load(0); }); await Promise.race([art, wait(900)]);
  const hero = makeHero(); hero.catch(() => undefined); /* 试三次还没下到就停下来请玩家重试：没有小羊的羊年游戏，不如不开 */ await app.load((p) => load(p * 0.96)); app.st.hero = await hero; await app.st.warm(); await reveal; load(0.99); const fw = await makeFireworks(app, q); if (P.has('warp') || P.has('fin') || P.has('free')) await fw.ready; app.reset(); app.tick(1 / 60); load(1);
  if (P.has('auto')) app.bot = new Bot(num('skill', 0.8), num('seed', 5));
  if (P.has('warp')) { app.warp(num('warp', 60), num('skill', 0.85)); app.mode = 'play'; app.sim.running = true; ui.hud(true); }
  else if (P.has('fin')) { app.warp(num('fin', 330)); app.mode = 'play'; app.sim.time = 1e4; app.sim.running = true; }
  else if (P.has('free')) app.toFree(); else if (P.has('play')) { app.mode = 'title'; app.toIntro(true); } else app.toTitle();
  app.run(); (window as unknown as { READY: boolean }).READY = true;
}
main().catch((e) => { console.error(e); say('毛线打结了，没能加载出来。点一下再试试。（' + (e?.message ?? e) + '）', true); });
