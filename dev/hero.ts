/** 小未调试台。window.setMood(心情, {speed,turn,h,ember,hop,yaw}) 换动作；window.setView('front'|'back'|'side'|'q'|'game'|'face'|'top'|'bq') 换机位；
 *  window.sheet({mood,views,n,gap,...}) 按固定步长连拍成一张联系表。?clean 不显示按钮，?q=0|1|2 画质，?fur=0|1|2 强制细绒档位，?shadow 打开阴影 */
import * as THREE from 'three';
import type { HeroState, Mood } from '../src/contracts';
import { getFile } from '../src/render/assets';
import { YarnBall } from '../src/render/ball';
import { Hero } from '../src/render/hero';
import { Jelly } from '../src/render/jelly';
import { Shadow } from '../src/render/light';
import { Post } from '../src/render/post';
import { U } from '../src/render/shared';

const Qs = new URLSearchParams(location.search), $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T, cv = $<HTMLCanvasElement>('#c'), q = Number(Qs.get('q') ?? 2) as 0 | 1 | 2; if (Qs.has('clean')) document.body.className = 'clean';
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.setPixelRatio(1); r.autoClear = false; r.info.autoReset = false;
const post = new Post(r); post.samples = q === 2 ? 4 : q === 1 ? 2 : 0; post.look.aperture = 0; post.look.grain = 0.4; post.look.vignette = 0.35; const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100), scene = new THREE.Scene(), heroS = new THREE.Scene(), glowS = new THREE.Scene();

/* 夜空和雪地 */
const G = { uH: { value: 1 }, uC: { value: new THREE.Vector3() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=0.;}', fragmentShader: 'varying vec3 v;float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}void main(){vec3 d=normalize(v);vec3 c=mix(vec3(.055,.045,.105),vec3(.006,.009,.032),pow(clamp(d.y*1.5+.12,0.,1.),.55));c+=vec3(.30,.10,.03)*exp(-abs(d.y+.03)*13.)*.35;vec3 q=floor(d*170.);c+=step(.9975,h(q))*.35*smoothstep(.05,.4,d.y);gl_FragColor=vec4(c,1.);}' }));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...G, uBall: U.uBall, uKeyDir: U.uKeyDir, uKeyCol: U.uKeyCol, uSkyCol: U.uSkyCol, uFogCol: U.uFogCol }, vertexShader: 'uniform float uH;uniform vec3 uC;varying vec3 w;void main(){w=vec3(uC.x,0.,uC.z)+position*uH*60.;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;uniform float uH;uniform vec4 uBall;uniform vec3 uKeyDir,uKeyCol,uSkyCol,uFogCol;void main(){vec2 p=w.xz/uH*1.2,g=abs(fract(p)-.5);float d=length(fwidth(p)),s=smoothstep(.10+d,.10-d,length(g))*smoothstep(.6,.1,d);vec3 a=mix(vec3(.60,.62,.70),vec3(.62,.10,.09),s*.8);
  vec3 o=uBall.xyz-w;float b=dot(o,uKeyDir),l=length(o-uKeyDir*b)/uBall.w;float sh=b>0.?smoothstep(.75,1.25,l):1.;float ao=1.-.85*pow(clamp(uBall.w/length(o),0.,1.),4.);vec3 c=a*(uKeyCol*uKeyDir.y*sh+uSkyCol*1.2)*ao;float f=length(w-cameraPosition)/uH;gl_FragColor=vec4(mix(c,vec3(.05,.045,.10),1.-exp(-f*f*.0032)),1.);}` }));
sky.frustumCulled = ground.frustumCulled = false; scene.add(sky, ground); sky.renderOrder = -2;

/* 状态：一个很小的滚球模拟，让位移、转弯、弹跳都是真的 */
const BR = 0.704; // 球半径 / 身高，和正式游戏一致
const S = { mood: 'idle' as Mood, speed: 0, turn: 0, h: 1, ember: 0, hop: 0, yaw: 0, pitch: 0, roll: 0, lean: 1 }, B = { x: 0, y: 0, z: 0, yaw: 0, sp: 0, t: 0, vy: 0, up: 0, q: new THREE.Quaternion(), bumpT: 0, on: 1 }, st: HeroState = { x: 0, y: 0, z: 0, h: 1, yaw: 0, pitch: 0, roll: 0, speed: 0, mood: 'idle', ember: 0, time: 0 };
const DEF: Record<Mood, Partial<typeof S>> = { sleep: { speed: 0 }, idle: { speed: 0 }, run: { speed: 0.9 }, dash: { speed: 1.5, ember: 1 }, bump: { speed: 0.9 }, happy: { speed: 0 }, scared: { speed: 0 }, fly: { speed: 1.4, ember: 1 }, float: { speed: 0 } };
let view = 'q', hero: Hero, ball: YarnBall, shadow: Shadow | null = null, paused = false, T = 0; const tq = new THREE.Quaternion(), ax = new THREE.Vector3();
const vmax = (h: number) => { const R = h * BR; return 7.2 * R * Math.pow(R / 0.025, -0.15); };
function step(dt: number) {
  T += dt; B.t += dt; const h = S.h, R = h * BR, vm = vmax(h); let want = S.speed; if (S.mood === 'bump') { const p = B.t % 2.2; want = p < 0.06 ? -0.6 : 0; if (p < dt) B.sp = -0.45; } const ps = B.sp; B.sp += (want - B.sp) * (1 - Math.exp(-dt * 6)); B.yaw += S.turn * dt; const f = Math.sin(B.yaw + S.yaw), g = Math.cos(B.yaw + S.yaw), v = B.sp * vm, off = S.mood === 'float';
  const roll = S.mood === 'fly' || off ? 0 : 1; B.x += f * v * dt * roll; B.z += g * v * dt * roll; tq.setFromAxisAngle(ax.set(g, 0, -f), (v * dt * roll) / R); B.q.premultiply(tq); 
  if (S.mood === 'fly') B.up += R * 9 * dt; else B.up *= Math.exp(-dt * 5); let hop = 0; if (S.hop > 0) { const u = (B.t % 1.1) / 0.62; if (u < 1) hop = S.hop * 4 * u * (1 - u) * R; } const by = R + B.up + hop; U.uTime.value = T;
  if (off) U.uBall.value.set(0, -9e4, 0, 1); else U.uBall.value.set(B.x, by, B.z, R);
  const fw = (B.sp - ps) / Math.max(dt, 1e-4), tw = S.turn * B.sp; st.pitch += ((Math.min(0.42, Math.max(-0.35, fw * 0.075 + B.sp * 0.1)) + S.pitch) * S.lean - st.pitch) * (1 - Math.exp(-7 * dt)); st.roll += ((Math.max(-0.35, Math.min(0.35, -tw * 0.06)) + S.roll + (off ? Math.sin(T * 1.3) * 0.16 : 0)) * S.lean - st.roll) * (1 - Math.exp(-7 * dt));
  Object.assign(st, { x: B.x, y: off ? h * (0.9 + 0.12 * Math.sin(T * 0.8)) : by + R * 0.985, z: B.z, h, yaw: B.yaw + S.yaw, speed: S.mood === 'fly' ? 1.4 : Math.abs(B.sp), mood: S.mood, ember: S.ember, time: T }); B.on = off ? 0 : 1; hero.update(dt, st); G.uH.value = h; G.uC.value.set(B.x, 0, B.z);
}
const VW: Record<string, [number, number, number, number, number]> = { // 方位角、俯仰、距离、看向高度、视角
  front: [0, 0.06, 4.0, 0.36, 30], back: [Math.PI, 0.16, 4.0, 0.36, 30], side: [Math.PI / 2, 0.08, 4.0, 0.36, 30], q: [0.62, 0.14, 4.0, 0.36, 30], bq: [Math.PI - 0.7, 0.3, 4.0, 0.36, 30], sl: [-Math.PI / 2, 0.08, 4.0, 0.36, 30], top: [Math.PI, 1.15, 4.0, 0.36, 30], face: [0.12, 0.02, 1.75, 0.62, 26], face3: [0.6, 0.06, 1.75, 0.62, 26], feet: [0.5, -0.02, 2.0, 0.08, 26], tail: [Math.PI - 0.35, 0.25, 2.2, 0.55, 28], game: [Math.PI, 0.42, 0, 0, 47], up: [0.4, -0.35, 3.6, 0.4, 30],
};
type View = string | [number, number, number, number, number];
function place(v: View, asp: number) {
  const [a, p, d, y, fov] = typeof v === 'string' ? VW[v] ?? VW.q : v, h = S.h, yw = st.yaw + a, R = h * BR; cam.fov = fov; cam.aspect = asp; const c = new THREE.Vector3(st.x, st.y, st.z);
  if (v === 'game') { const D = R * 5.1 + 0.05 * h * 10 * 0.1, s = Math.sin(st.yaw), k = Math.cos(st.yaw); c.y -= R; cam.position.set(c.x - s * Math.cos(p) * D, c.y + Math.sin(p) * D + R * 0.35, c.z - k * Math.cos(p) * D); cam.up.set(0, 1, 0); cam.lookAt(c.x + s * R * 1.1, c.y + R * 0.95, c.z + k * R * 1.1); cam.near = Math.max(0.0022, R * 0.13); }
  else { c.y += h * y; cam.position.set(c.x + Math.sin(yw) * Math.cos(p) * d * h, c.y + Math.sin(p) * d * h, c.z + Math.cos(yw) * Math.cos(p) * d * h); cam.up.set(0, 1, 0); cam.lookAt(c); cam.near = h * 0.05; }
  cam.far = h * 200; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
const J0 = new Jelly(); let calls = 0, tris = 0;
function draw(w: number, h: number) {
  post.resize(w, h); r.info.reset(); ball.update(B.x, U.uBall.value.y, B.z, S.h * BR, B.q, J0, 0); ball.group.visible = ball.shadow.visible = B.on > 0;
  if (shadow) { hero.shadow(true); const s = new THREE.Scene(); s.add(ball.shadow, hero.group); shadow.update(st.x, st.y - S.h * BR, st.z, S.h * BR, 9); shadow.render(r, [s]); } hero.shadow(false); heroS.add(hero.group); 
  r.setRenderTarget(post.hdr); r.setClearColor(0x05070f, 1); r.clear(true, true, false); scene.remove(ball.group); r.render(scene, cam); const m = new THREE.Scene(); m.add(ball.group); r.render(m, cam); const c0 = r.info.render.calls, t0 = r.info.render.triangles; r.render(heroS, cam); calls = r.info.render.calls - c0; tris = r.info.render.triangles - t0; r.render(glowS, cam); post.render(cam, T, null);
}
const size = () => { r.setSize(innerWidth, innerHeight, false); }; addEventListener('resize', size);
function setMood(m: Mood, o: Partial<typeof S> = {}) { Object.assign(S, { speed: 0, turn: 0, ember: 0, hop: 0, yaw: 0, pitch: 0, roll: 0, lean: 1 }, DEF[m], o, { mood: m }); B.t = 0; ui(); }
interface SheetOpt extends Partial<typeof S> { mood?: Mood; views?: View[]; n?: number; gap?: number; pre?: number; cell?: [number, number]; from?: Mood; cols?: number }
/** 联系表：行 = 机位，列 = 时间 */
function sheet(o: SheetOpt = {}) {
  paused = true; const { mood = 'idle', views = ['front', 'side', 'back', 'bq'], n = 6, gap = 0.1, pre = 1.2, cell = [300, 300], from, cols = 0, ...rest } = o, [w, h] = cell; const s = $<HTMLCanvasElement>('#s'), C = cols || n, rows = cols ? Math.ceil((n * views.length) / cols) : views.length; s.width = w * C; s.height = h * rows; s.style.cssText = `display:block;width:${s.width}px;height:${s.height}px;z-index:5`; const x = s.getContext('2d')!; r.setSize(w, h, false);
  if (from) { setMood(from, rest); run(pre); setMood(mood, rest); } else { setMood(mood, rest); run(pre); } for (let i = 0; i < n; i++) { if (i) run(gap); views.forEach((v, j) => { place(v, w / h); draw(w, h); const k = j * n + i; x.drawImage(cv, (cols ? k % C : i) * w, (cols ? Math.floor(k / C) : j) * h); }); } return { calls, tris };
}
const run = (t: number) => { const n = Math.max(1, Math.round(t * 60)); for (let i = 0; i < n; i++) step(t / n); };
/** 单张大图 */
function still(o: SheetOpt & { view?: View } = {}) { return sheet({ ...o, views: [o.view ?? view], n: 1, cell: o.cell ?? [innerWidth, innerHeight] }); }
function live() { paused = false; $('#s').style.display = 'none'; size(); }

const MO: Mood[] = ['sleep', 'idle', 'run', 'dash', 'bump', 'happy', 'scared', 'fly', 'float'];
function ui() { const b = $('#bar'); if (Qs.has('clean')) return; b.replaceChildren(...MO.map((m) => { const e = document.createElement('button'); e.textContent = m; e.className = m === S.mood ? 'on' : ''; e.onclick = () => setMood(m); return e; }), ...Object.keys(VW).map((v) => { const e = document.createElement('button'); e.textContent = v; e.className = v === view ? 'on' : ''; e.onclick = () => { view = v; ui(); }; return e; }), ...(['speed', 'turn', 'ember', 'hop'] as const).map((k) => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'range'; i.min = k === 'turn' ? '-3' : '0'; i.max = k === 'turn' ? '3' : '1.6'; i.step = '0.01'; i.value = String(S[k]); i.oninput = () => (S[k] = Number(i.value)); l.append(k, i); return l; })); }
Object.assign(window, { scene, setMood, setView: (v: string) => { view = v; ui(); }, sheet, still, live, S, B, U, step: run, stats: () => ({ calls, tris }) });

(async () => {
  const wb = await createImageBitmap(await getFile('wool.webp'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), wt = new THREE.Texture(wb as unknown as HTMLImageElement); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.flipY = false; wt.generateMipmaps = true; wt.minFilter = THREE.LinearMipmapLinearFilter; wt.anisotropy = 8; wt.needsUpdate = true; U.uWool.value = wt; U.uShadowOn.value = 0; U.uFogDen.value = 0;
  hero = await Hero.load(getFile); if (Qs.has("fur")) hero.setQuality(Number(Qs.get("fur")) as 0 | 1 | 2); ball = new YarnBall(q); if (Qs.has('shadow')) { shadow = new Shadow(2048); U.uShadowOn.value = 1; } glowS.add(hero.glow); size(); setMood('idle'); step(1 / 60); (window as unknown as { hero: Hero }).hero = hero; let last = performance.now(), fps = 60;
  const loop = (t: number) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; if (!paused) { fps += ((1 / Math.max(dt, 1e-3)) - fps) * 0.05; step(Math.max(dt, 1e-4)); place(view, innerWidth / innerHeight); draw(innerWidth, innerHeight); $('#info').textContent = `${S.mood}  ${view}  ${fps.toFixed(0)} fps\n主角 ${calls} 次绘制 ${tris} 三角形`; } requestAnimationFrame(loop); }; requestAnimationFrame(loop); setTimeout(() => ((window as unknown as { READY: boolean }).READY = true), 200);
})();
