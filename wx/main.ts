/** 小游戏的入口：先亮出载入页，再下分包、搭三维，次序跟 src/main.ts 一样 */
import { desk, docHub, document as page, hub, localStorage, platform, screen, win } from './env';
import * as THREE from 'three';
import { App } from '../src/app';
import { makeAudio, makeFireworks, makeUI } from '../src/mods';
import type { Quality, Stage } from '../src/render/stage';
import { loadHero } from './assets';
import { tame } from './caps';
import { ui as root } from './dom';
import { body } from './dom/dom';
import { hit } from './dom/paint';
import { probe, tidy } from './dom/canvas';
import { begin, cost, redo, under } from './dom/frame';
import { able, adopt, gl, leave, mem, target, wipe } from './dom/gpu';
import { able as audible } from './audio/nodes';
import { fetchPack } from './files';
import { sharing } from './host';
import { recall } from './turn';
/** 自测才带的东西，正式版打包时整段去掉 */ declare const WX_DEV: boolean;
const G = GameGlobal as Record<string, unknown>;
const wait = (ms: number) => new Promise<void>((f) => setTimeout(f, ms)), beat = () => new Promise<void>((f) => requestAnimationFrame(() => f()));

/* ================= 出了事怎么说 ================= */
const api = wx as unknown as { restartMiniProgram?: (o: { path: string; fail?: () => void }) => void; exitMiniProgram?: (o: object) => void; getDeviceBenchmarkInfo?: (o: { success(r: { benchmarkLevel: number; modelLevel?: number }): void; fail(): void }) => void };
const again = () => { if (api.restartMiniProgram) api.restartMiniProgram({ path: '', fail: () => say('没能重开', '点右上角关掉，再打开一次就好。', false) }); else api.exitMiniProgram?.({}); };
const say = (title: string, content: string, retry: boolean) => wx.showModal({ title, content, showCancel: false, confirmText: retry ? '再来' : '知道了', success: () => { if (retry) again(); } });

/* ================= 画布 ================= */
/** 界面按画布的清晰度画，三维另算（见下面的 Stage.resize）：省的是三维的力气，字不能糊 */
const SHARP = platform === 'android' ? [1.5, 1.75, 2] : [2, 2.5, 3], INNER = platform === 'android' ? [0.95, 1.15, 1.4] : [1.15, 1.5, 2], ev = (v: number) => Math.max(2, Math.round(v)) & ~1; let q: Quality = 1, app: App | null = null, /** 游戏自己一帧帧跑起来以后，画布尺寸归它管；在那之前（载入时转了屏、开合了折叠屏）都归 fit */ live = false;
const fit = () => { if (live) return; const k = Math.min(win.dpr, SHARP[q]), w = ev(win.w * k), h = ev(win.h * k); if (screen.width !== w || screen.height !== h) { screen.width = w; screen.height = h; redo(); } };

/* ================= 该用哪档画质 ================= */
/** 上回没走到标题就掉了，多半是内存不够：往后自动按最省的来（设置里还能自己调高） */
const BOOT = 'baang.boot', LOW = 'baang.low', mark = (on: boolean) => { try { if (on) localStorage.setItem(BOOT, '1'); else localStorage.removeItem(BOOT); } catch { /* 记不下就算了 */ } };
async function guess(): Promise<Quality> {
  if (localStorage.getItem(BOOT) && platform !== 'devtools') localStorage.setItem(LOW, '1'); if (localStorage.getItem(LOW)) return 0;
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
    if (w < 16 || h < 16) return; const k = Math.min(dpr, SHARP[S.q]), i = Math.min(dpr, INNER[S.q]) * S.scale, cw = ev(w * k), ch = ev(h * k), W = ev(w * i), H = ev(h * i); S.rig.aspect = w / h;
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

/* ================= 开局 ================= */
async function main() {
  if (!able) { say('画不出来', '这台手机上的微信开不了 WebGL 2。把微信和手机系统更新到最新再来滚；iPhone 要 iOS 15.5 以上。', false); return; }
  fit(); target(null); wipe(0.071, 0.102, 0.278, 1); leave(); hub.addEventListener('resize', fit); docHub.addEventListener('visibilitychange', () => { if (!page.hidden) redo(); });
  sharing(); recall(); q = await guess(); mark(true); wx.onHide(() => mark(false)); fit(); const probed = await probe('probe.png'); console.log('[wx-diag] boot', { q, dpr: win.dpr, win: [win.w, win.h], screen: [screen.width, screen.height], probe: probed }); begin();
  const hooks = new Proxy({}, { get: (_, k) => (...a: unknown[]) => (app?.hooks as unknown as Record<string, (...x: unknown[]) => void> | undefined)?.[k as string]?.(...a) });
  const ui = makeUI(root as unknown as HTMLElement, hooks as never), au = makeAudio(); let shown = false, prog = 0, down = 0, up = 0; const load = (d: number, u: number) => { down = Math.max(down, d); up = Math.max(up, u); prog = Math.max(prog, down * 0.5 + up * 0.5); if (shown) ui.loading(prog); };
  // 素材分包一边下，载入页一边亮出来；声音不急，等素材下完再下
  const stage = fetchPack('stage', true, (k) => load(k, 0)).then(() => { load(1, 0); if (audible()) void fetchPack('sound'); /* 放不了音效的就别下了 */ void fetchPack('music'); }); await Promise.race([ui.ready ?? wait(0), wait(2500)]); shown = true; load(0, 0); await beat(); await beat();
  leave(); const a = (app = new App(screen as unknown as HTMLCanvasElement, ui, au, q)), r = a.st.r; adopt(r); patient(r); const caps = tame(r, platform === 'android' ? 0 : 4); if (platform === 'android') { a.st.autoScale = false; a.st.post.useDof = false; a.st.post.samples = 0; const setQ = a.st.setQuality.bind(a.st); a.st.setQuality = (nq) => { setQ(nq); a.st.post.useDof = false; a.st.post.samples = 0; }; } console.log('[wx-diag] caps', caps, 'memMB', +(mem.bytes / 1048576).toFixed(1)); fitStage(a.st); still(a); if (WX_DEV) Object.assign(G, { __baang: a, THREE, caps, q, body, hit, cost, mem });
  await stage; const hero = loadHero(r); hero.catch(() => undefined); await a.load((p) => load(1, p * 0.9)); a.st.hero = await hero; await a.st.warm(); load(1, 0.97); const fw = await makeFireworks(a, q); a.reset(); a.tick(1 / 60); load(1, 1); a.toTitle(); live = true; a.run();
  setTimeout(() => mark(false), 5000); wx.triggerGC?.(); if (WX_DEV) { const { Bot } = await import('../src/game/bot'); G.Bot = Bot; await fw.ready; G.READY = true; }
  let warned = 0; wx.onMemoryWarning?.((res?: { level?: number }) => { tidy(); tidy(); wx.triggerGC?.(); const t = Date.now(); console.warn('[wx-diag] memWarn', res?.level, 'uiMB', +(mem.bytes / 1048576).toFixed(1)); if ((platform === 'android' || t - warned < 60000) && a.st.autoQ && a.st.q > 0) { a.st.setQuality((a.st.q - 1) as Quality); console.warn('内存告急，画质降一档'); } warned = t; });
  let lost = false; const check = () => { if (lost || !gl.isContextLost()) return; lost = true; a.halt(); say('画面断了一下', '从头来过吧。羊册和纪录都还在。', true); }; (screen.real as unknown as { addEventListener?: (k: string, f: () => void) => void }).addEventListener?.('webglcontextlost', check); docHub.addEventListener('visibilitychange', check); setInterval(check, 4000);
  setInterval(() => {
    const info = r.info.memory, auInfo = (au as unknown as { info?: Record<string, unknown> }).info;
    console.log(`[wx-diag] mode=${a.mode} t=${a.t.toFixed(1)} z=${a.sim?.zone ?? 0} p=${a.sim?.picks ?? 0} R=${(a.sim?.R ?? 0).toFixed(3)} ui=${(mem.bytes / 1048576).toFixed(1)}MB/${mem.n} tex=${info.textures} geo=${info.geometries} gl=${gl.getError()} au=${auInfo?.state ?? "-"}/${auInfo?.bank ?? 0}/${auInfo?.bankMB ?? 0}MB/v${auInfo?.peak ?? 0}`);
  }, 3000);
}
main().catch((e: unknown) => { console.error(e); G.FAIL = String((e as Error)?.stack ?? e); mark(false); say('毛线打结了', '没能加载出来，再试一次。（' + ((e as Error)?.message ?? e) + '）', true); });
