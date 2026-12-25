/** 小游戏的入口：先亮出载入页，再下分包、搭三维，次序跟 src/main.ts 一样 */
import { desk, docHub, document as page, hub, platform, screen, win } from './env';
import * as box from './box'; /* 排在这儿：赶在建画布之前开张 */
import * as THREE from 'three';
import { App } from '../src/app';
import { makeAudio, makeFireworks, makeUI } from '../src/mods';
import type { Quality, Stage } from '../src/render/stage';
import { loadHero } from './assets';
import { go, wait as hold, work } from './audio/bank';
import { able as audible, thin } from './audio/nodes';
import { tame } from './caps';
import { ui as root } from './dom';
import { body } from './dom/dom';
import { hit } from './dom/paint';
import { probe } from './dom/canvas';
import { begin, cost, redo, under } from './dom/frame';
import { able, adopt, gl, leave, mem, target, wipe } from './dom/gpu';
import { fetchPack } from './files';
import { sharing } from './host';
import { felted, grid, slim } from './lite';
import { mode } from './mode';
import { recall } from './turn';
/** 自测才带的东西，正式版打包时整段去掉 */ declare const WX_DEV: boolean;
const G = GameGlobal as Record<string, unknown>;
const wait = (ms: number) => new Promise<void>((f) => setTimeout(f, ms)), beat = () => new Promise<void>((f) => requestAnimationFrame(() => f()));

/* ================= 出了事怎么说 ================= */
const api = wx as unknown as { restartMiniProgram?: (o: { path: string; fail?: () => void }) => void; exitMiniProgram?: (o: object) => void; getDeviceBenchmarkInfo?: (o: { success(r: { benchmarkLevel: number; modelLevel?: number }): void; fail(): void }) => void };
const again = () => { box.bye(); if (api.restartMiniProgram) api.restartMiniProgram({ path: '', fail: () => say('没能重开', '点右上角关掉，再打开一次就好。', false) }); else api.exitMiniProgram?.({}); };
const say = (title: string, content: string, retry: boolean) => wx.showModal({ title, content, showCancel: false, confirmText: retry ? '再来' : '知道了', success: () => { if (retry) again(); } });

/* ================= 画布 ================= */
/** 界面按画布的清晰度画，三维另算（见下面的 Stage.resize）：省的是三维的力气，字不能糊 */
const ev = (v: number) => Math.max(2, Math.round(v)) & ~1; let q: Quality = 1, app: App | null = null, /** 游戏自己一帧帧跑起来以后，画布尺寸归它管；在那之前（载入时转了屏、开合了折叠屏）都归 fit */ live = false;
const fit = () => { if (live) return; const k = Math.min(win.dpr, grid.out[q]), w = ev(win.w * k), h = ev(win.h * k); if (screen.width !== w || screen.height !== h) { screen.width = w; screen.height = h; redo(); } };

/* ================= 画布还在不在 ================= */
/** 在后台被系统收走，是手机的事，不怪跑法；好好在前台忽然没了，下回换省的 */ let gone: 0 | 1 | 2 = 0, back = -1e9;
/** 0 还在；1 在后台没的，或者刚回来就发现没了；2 在前台没的 */ const peek = () => { if (!gone && able && gl.isContextLost()) gone = page.hidden || performance.now() - back < 5000 ? 1 : 2; return gone; };
docHub.addEventListener('visibilitychange', () => { if (!page.hidden) back = performance.now(); peek(); }); (screen.real as unknown as { addEventListener?: (k: string, f: () => void) => void }).addEventListener?.('webglcontextlost', () => peek());

/* ================= 该用哪档画质 ================= */
async function guess(): Promise<Quality> {
  if (!mode.pic) return 0; /* 以前断过，黑匣子说往省里来（设置里还能自己调高） */
  let n = ''; try { const x = gl.getExtension('WEBGL_debug_renderer_info'); n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* 有的不让看 */ }
  if (/SwiftShader|llvmpipe|Basic Render|Software/i.test(n)) return 0; if (desk) return (/Intel/i.test(n) && !/Arc/i.test(n)) || /Radeon(\(TM\))? (Graphics|Vega|R\d)/i.test(n) ? 1 : 2;
  // 微信给设备打的分：苹果 30、安卓 23 以下算低档
  const s = await Promise.race([new Promise<number>((ok) => { if (!api.getDeviceBenchmarkInfo) return ok(-1); api.getDeviceBenchmarkInfo({ success: (r) => ok(r.modelLevel === 3 ? 1 : r.benchmarkLevel), fail: () => ok(-1) }); }), wait(300).then(() => -1)]);
  return (s > 0 && s < (platform === 'ios' ? 30 : 23)) || /Mali-(T|G[35]\d\b|G7[126]\b)|Adreno \(TM\) ([3-5]\d\d|61\d)|PowerVR/i.test(n) ? 0 : 1;
}

/* ================= 给三维改几处 ================= */
function fitStage(st: Stage) {
  const S = st as unknown as { q: Quality; scale: number; res: { w: number; h: number }; px: number; out: { w: number; h: number }; r: THREE.WebGLRenderer; rig: { aspect: number }; resize(w: number, h: number, dpr: number): void };
  S.resize = (w, h, dpr) => {
    if (w < 16 || h < 16) return; const k = Math.min(dpr, grid.out[S.q]), i = Math.min(dpr, grid.in[S.q]) * S.scale, cw = ev(w * k), ch = ev(h * k), W = ev(w * i), H = ev(h * i); S.rig.aspect = w / h;
    if (cw !== S.out.w || ch !== S.out.h || screen.width !== cw || screen.height !== ch) { S.out.w = cw; S.out.h = ch; S.r.setSize(cw, ch, false); } if (W !== S.res.w || H !== S.res.h) { S.res = { w: W, h: H }; S.px = H; }
  };
}
/** three 等着色器编好是没有期限的：有的手机一直不说“好了”，载入页就永远停在 95%。最多等八秒，剩下的用到时再编，顿一下总比进不去强。等空过一回，往后就不指望它答话了 */
function patient(r: THREE.WebGLRenderer) {
  const ask = r.compileAsync.bind(r); let most = 8000; r.compileAsync = (async (...a: Parameters<typeof ask>) => { let ok = false; await Promise.race([ask(...a).then(() => { ok = true; }), wait(most)]); if (!ok && (most = 300)) for (const p of (r.info.programs ?? []) as unknown as { isReady(): boolean }[]) p.isReady = () => true; /* 不然 three 会一直问下去 */ return a[0]; }) as typeof r.compileAsync;
}
/** 暂停时三维停画，可界面还要一遍遍重画，底下得有东西垫着：停的那一刻画一张存起来 */
function still(a: App) {
  let rt: THREE.WebGLRenderTarget | null = null; const P = a.st.post, r = a.st.r, draw = P.render.bind(P), pause = a.pause.bind(a), W = a as unknown as { resized: boolean };
  P.render = (cam, time, to = null) => { if (!a.paused || to) { if (rt && !a.paused) { rt.dispose(); rt = null; } draw(cam, time, to); return; } const w = screen.width, h = screen.height; if (!rt || rt.width !== w || rt.height !== h) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter }); } draw(cam, time, rt); r.setRenderTarget(null); redo(); };
  a.pause = (on) => { const was = a.paused; pause(on); if (a.paused && !was) W.resized = true; };
  under.pic = () => { const id = rt && (r.properties.get(rt.texture) as { __webglTexture?: WebGLTexture }).__webglTexture; return rt && id ? { id, w: rt.width, h: rt.height } : null; };
}

/* ================= 记着走到哪儿了 ================= */
const DOING: Record<App['mode'], string> = { boot: '载入', title: '标题', intro: '开场', play: '滚着', finale: '放烟花', result: '结算', free: '烟花工坊' }, WHERE = ['饭桌', '小院', '庙会街', '全城'];
/** 换场的那一刻先记下再动手；路上隔几秒记一回近况。真机上突然断了，就靠这些知道断在哪儿（box.ts） */
function watch(a: App) {
  let m = a.mode; Object.defineProperty(a, 'mode', { configurable: true, get: () => m, set: (v: App['mode']) => { if (v === m) return; m = v; box.step(DOING[v]); } });
  // 重来一局要扔掉上一局的整座城：趁这时候画面本来就要顿一下，叫微信收一回垃圾
  const reset = a.reset.bind(a); a.reset = () => { if (m !== 'boot') box.step(DOING[m] + '以后重摆场地'); reset(); wx.triggerGC?.(); };
  let n = cost.n, t = performance.now(); setInterval(() => {
    const now = performance.now(), fps = Math.round(((cost.n - n) * 1000) / (now - t)); n = cost.n; t = now; if (page.hidden || a.paused) return; const s = a.sim, S = a.st, u = thin()?.busy;
    box.quality(S.q); box.beat(`${DOING[m]}${m === 'play' ? `，${WHERE[s.zone] ?? ''}，这局 ${Math.round(s.time)} 秒，滚了 ${s.picks} 件，直径 ${(s.R * 2).toFixed(2)} 米` : ''}，${fps} 帧，清晰度 ${S.scale}，贴图 ${S.r.info.memory.textures} 张，界面 ${Math.round(mem.bytes / 1048576)} 兆${u === undefined ? '' : `，${u} 声`}${work.on ? '，还在解声音' : ''}`);
  }, 2500);
}

/* ================= 开局 ================= */
async function main() {
  box.step('画第一笔'); fit(); if (able) { target(null); wipe(0.071, 0.102, 0.278, 1); leave(); } if (box.fell && box.trial && (await box.tell())) box.back(); slim();
  if (!able) { box.bye(); say('画不出来', '这台手机上的微信开不了 WebGL 2。把微信和手机系统更新到最新再来滚；iPhone 要 iOS 15.5 以上。', false); return; }
  hub.addEventListener('resize', fit); docHub.addEventListener('visibilitychange', () => { if (!page.hidden) redo(); });
  sharing(); recall(); q = await guess(); box.quality(q); fit(); box.step('试着传图'); await probe('probe.png'); box.step('试压毛毡'); felted(); box.step('摆载入页'); begin(); hold();
  const hooks = new Proxy({}, { get: (_, k) => (...a: unknown[]) => (app?.hooks as unknown as Record<string, (...x: unknown[]) => void> | undefined)?.[k as string]?.(...a) });
  const ui = makeUI(root as unknown as HTMLElement, hooks as never), au = makeAudio(); let shown = false, prog = 0, down = 0, up = 0; const load = (d: number, u: number) => { down = Math.max(down, d); up = Math.max(up, u); prog = Math.max(prog, down * 0.5 + up * 0.5); if (shown) ui.loading(prog); };
  // 素材分包一边下，载入页一边亮出来；声音不急，等素材下完再下
  const stage = fetchPack('stage', true, (k) => load(k, 0)).then(() => { load(1, 0); if (audible()) void fetchPack('sound'); /* 放不了音效的就别下了 */ if (mode.music) void fetchPack('music'); }); await Promise.race([ui.ready ?? wait(0), wait(2500)]); shown = true; load(0, 0); await beat(); await beat();
  box.step('开三维'); leave(); const a = (app = new App(screen as unknown as HTMLCanvasElement, ui, au, q)), r = a.st.r; adopt(r); patient(r); box.step('试显卡'); const caps = tame(r, mode.pic > 1 ? 4 : 0, mode.pic > 0); fitStage(a.st); still(a); if (WX_DEV) Object.assign(G, { __baang: a, THREE, caps, q, body, hit, cost, mem, mode, thin });
  box.step('等素材下完'); await stage; await a.load((p) => load(1, p * 0.85)); await beat(); a.st.hero = await loadHero(r); load(1, 0.9); wx.triggerGC?.(); await beat(); box.step('编着色器'); await a.st.warm(); load(1, 0.97); box.step('做烟花'); const fw = await makeFireworks(a, q); box.step('摆好饭桌'); a.reset(); a.tick(1 / 60); load(1, 1); watch(a); a.toTitle(); box.inside(); live = true; a.run();
  // 进了标题歇一口气，再去解声音：别跟着色器、贴图挤在同一刻
  setTimeout(() => { wx.triggerGC?.(); work.begin = () => { if (a.mode === 'title') box.step('标题，正在解声音'); }; work.over = () => { if (a.mode === 'title') box.step(DOING.title); }; go(); }, 1200); if (WX_DEV) { const { Bot } = await import('../src/game/bot'); G.Bot = Bot; await fw.ready; G.READY = true; }
  let warned = 0; wx.onMemoryWarning?.(() => { wx.triggerGC?.(); const t = Date.now(); if (t - warned < 60000 && a.st.autoQ && a.st.q > 0) { a.st.setQuality((a.st.q - 1) as Quality); console.warn('内存又告急，画质降一档'); } warned = t; });
  let lost = false; const check = () => { if (lost || !peek()) return; lost = true; a.halt(); let s = '画布在后台被系统收走了'; if (gone === 1) box.bye(); else s = box.broken(DOING[a.mode] + '，显卡断了线'); say('画面断了一下', '从头来过吧。羊册和纪录都还在。' + (box.trial ? '\n\n' + s : ''), true); }; (screen.real as unknown as { addEventListener?: (k: string, f: () => void) => void }).addEventListener?.('webglcontextlost', check); docHub.addEventListener('visibilitychange', check); setInterval(check, 4000);
}
main().catch((e: unknown) => { console.error(e); G.FAIL = String((e as Error)?.stack ?? e); const m = String((e as Error)?.message ?? e); /* 文件没读到，多半是没下全；画布在后台被收走了，也接不下去。都不怪跑法 */ if (/没读到/.test(m) || peek() === 1) box.bye(); else box.broken('没载入成：' + m.slice(0, 120)); say('毛线打结了', '没能加载出来，再试一次。（' + m + '）', true); });
