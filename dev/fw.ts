/** 烟花调试台：夜空 + 雪地 + 简单 HDR 管线。window.demo(名字, 选项) 放一种；window.freeze(t) 停在爆开后 t 秒；window.gpu() 量显卡耗时。
 *  ?post=main 用正式后期（src/render/post.ts）看最终观感；?clean 不显示按钮；?q=0|1|2 */
import { b64 } from '../src/render/assets';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { BurstOpt, ShellKind } from '../src/contracts';
import { CATALOG, idx } from '../src/level/catalog';
import { Fireworks } from '../src/fx/fireworks';
import { SparkSheep } from '../src/fx/sparksheep';
import { Post } from '../src/render/post';

const Qs = new URLSearchParams(location.search), $ = (s: string) => document.querySelector(s) as HTMLElement, cv = $('#c') as HTMLCanvasElement, q = Number(Qs.get('q') ?? 2) as 0 | 1 | 2, useMain = Qs.get('post') === 'main';
const r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.setPixelRatio(1); r.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, 0.05, 5000);

/* 夜空、雪地、远处的房子 */
const LU = { uP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 0, 1)) }, uC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uS: { value: 1 } };
const NO = `float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`;
const LIT = `uniform vec4 uP[4];uniform vec3 uC[4];uniform float uS;vec3 lit(vec3 p,vec3 n){vec3 L=vec3(.045,.06,.15)*(.6+.4*n.y);for(int i=0;i<4;i++){vec3 d=uP[i].xyz-p;float l=length(d);L+=uC[i]*clamp((dot(n,d/l)+.4)/1.4,0.,1.)/(1.+pow(l*uP[i].w,2.));}return L;}`;
const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: LU, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 v;${NO}uniform vec3 uC[4];void main(){vec3 d=normalize(v);float y=max(d.y,0.);vec3 c=mix(vec3(.022,.030,.085),vec3(.0045,.0065,.026),pow(y,.45));vec3 g=(uC[0]+uC[1]+uC[2]+uC[3]);c+=g*.0022*exp(-y*4.);vec2 q=vec2(atan(d.z,d.x)*90.,d.y*140.),i=floor(q),f=fract(q)-.5;float s=h(i);c+=vec3(.5,.6,.9)*step(.985,s)*exp(-dot(f,f)*60.)*.5*smoothstep(.05,.4,y);gl_FragColor=vec4(c,1.);}` })); scene.add(sky);
const ground = new THREE.Mesh(new THREE.CircleGeometry(3000, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: LU, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w;${NO}${LIT}void main(){vec2 p=w.xz/uS;float a=.8+.12*h(floor(p*9.));vec3 c=vec3(.80,.86,1.)*a*lit(w,vec3(0,1,0));float f=1.-exp(-pow(length(w-cameraPosition)/uS*.05,2.));gl_FragColor=vec4(mix(c,vec3(.022,.030,.085),f),1.);}` })); scene.add(ground);
const N = 260, box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ uniforms: LU, vertexShader: 'varying vec3 w,n,o;varying float s;void main(){vec4 p=instanceMatrix*vec4(position,1.);s=instanceMatrix[3].x*.37+instanceMatrix[3].z;n=normal;o=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));w=(modelMatrix*p).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: `varying vec3 w,n,o;varying float s;${NO}${LIT}void main(){vec3 c=(n.y>.5?vec3(.75,.82,1.):vec3(.32,.26,.26))*lit(w,normalize(n));if(n.y<.5){vec2 q=vec2(abs(n.x)>.5?o.z:o.x,o.y)*14.,i=floor(q),f=abs(fract(q)-.5);float k=h(i+floor(s*77.));c+=step(f.x,.26)*step(f.y,.3)*step(.55,k)*vec3(1.,.5,.16)*(.5+k);}float f=1.-exp(-pow(length(w-cameraPosition)/uS*.05,2.));gl_FragColor=vec4(mix(c,vec3(.022,.030,.085),f*.8),1.);}` }), N);
{ const m = new THREE.Matrix4(); let s = 5; const rd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < N; i++) { const a = (rd() * 2 - 1) * 1.9 - Math.PI / 2, d = 5 + rd() * 9, w = 0.35 + rd() * 0.6; m.makeScale(w, 0.22 + rd() * rd() * 1.5, w); m.setPosition(Math.cos(a) * d, 0, Math.sin(a) * d); box.setMatrixAt(i, m); } } box.frustumCulled = false; scene.add(box);

/* 管线 */
let composer: EffectComposer, post: Post; const W = () => innerWidth, H = () => innerHeight;
if (useMain) { post = new Post(r); post.useDof = false; } else {
  composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 })); composer.addPass(new RenderPass(scene, cam)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.07, 0.6, 1));
  composer.addPass(new ShaderPass(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;${NO}vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}void main(){vec3 c=texture2D(tDiffuse,u).rgb;float m=max(c.r,max(c.g,c.b));c=mix(aces(c),c/max(m,1e-4)*aces(vec3(m)).r,.32);c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c+(h(gl_FragCoord.xy)-.5)*.008,1.);}` })));
}
const resize = () => { r.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); if (useMain) post.resize(W(), H()); else composer.setSize(W(), H()); }; addEventListener('resize', resize); resize();
const draw = () => { for (let i = 0; i < 4; i++) { LU.uP.value[i].copy(fw.lights.pos[i]); LU.uC.value[i].copy(fw.lights.col[i]); } r.info.reset(); if (useMain) { r.autoClear = true; r.setRenderTarget(post.hdr); r.clear(); r.render(scene, cam); r.autoClear = false; post.render(cam, T); r.autoClear = true; } else composer.render(); };

let fw: Fireworks, sheep: SparkSheep, T = 0, paused = false, boomT = 0, S = 60, starter: () => void = () => {}, speed = 1, spin = 0;
/** 镜头：离爆点 dist 个半径，低机位略仰 */
const view = (size: number, dist = 3.1, h = 1.55, eye = 0.35, side = 0) => { S = size; cam.near = size * 0.02; cam.far = 6000; cam.position.set(size * side, size * eye, size * dist); cam.lookAt(0, size * h * 0.94, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); LU.uS.value = size; box.scale.setScalar(size); };
type Opt = Partial<BurstOpt> & { dist?: number; rise?: number; up?: boolean; h?: number; eye?: number; span?: number };
const demo = (name: string, o: Opt = {}) => {
  const [k, arg] = name.split(':'), size = o.size ?? 60, h = o.h ?? 1.55, y = size * h; view(size, o.dist ?? 3.1, h, o.eye);
  starter = () => {
    fw.clear(); const b: BurstOpt = { seed: 3, ...o, kind: k as ShellKind, pos: o.pos ?? [0, y, 0], size };
    if (o.up) { b.from = [size * 0.12, 0, 0]; b.rise = o.rise ?? 1.6; }
    if (k === 'shape') b.shape = arg ? (isNaN(+arg) ? idx(arg) : +arg) : idx('lantern'); if (k === 'text') b.text = arg || '羊年大吉'; boomT = (b.delay ?? 0) + (b.from ? b.rise ?? 1 : 0);
    if (k === 'comet' && !o.from) { b.from = [-size * 1.6, size * 0.4, 0]; b.pos = [size * 0.9, size * 2.1, 0]; b.rise = o.rise ?? 1.4; b.size = size * 0.6; boomT = 0; }
    if (k === 'fountain') b.pos = [0, 0, 0];
    sheep.stop(); if (k === 'sheep') { boomT = 0; sheep.start({ pos: [0, size * (o.h ?? 1.55), 0], yaw: 0, size, dur: o.rise ?? 9, dist: o.span ? o.span * size : undefined }); return; }
    if (k === 'thirty') { boomT = 0; const ks = (arg ? arg.split(',') : ['peony', 'chrys', 'willow', 'palm', 'ring', 'saturn', 'heart', 'crackle', 'strobe', 'crossette', 'swarm', 'thousand']) as ShellKind[]; for (let i = 0; i < 30; i++) { const a = ((i * 0.618) % 1) * 2 - 1, d = ((i * 0.381) % 1); fw.burst({ kind: ks[i % ks.length], pos: [a * size * 3.4, size * (1.1 + ((i * 0.27) % 1) * 1.9), -d * size * 3], size: size * (0.55 + ((i * 0.71) % 1) * 0.5), seed: i * 7 + 1, delay: o.delay ? ((i * 0.77) % 1) * o.delay : 0 }); } return; }
    if (k === 'forms') { const [a, n] = arg.split('-').map(Number), C = 8; view(size, 5.2, 2.4, 2.4); boomT = 0; for (let i = 0; i < n; i++) fw.burst({ kind: 'shape', shape: a + i, pos: [((i % C) - (C - 1) / 2) * size * 1.12, size * (4.0 - Math.floor(i / C) * 1.12), 0], size: size * 0.5, seed: i + 1, yaw: 0, tilt: 0 }); return; }
    if (k === 'kinds') { const ks: ShellKind[] = ['peony', 'chrys', 'willow', 'palm', 'ring', 'saturn', 'heart', 'crackle', 'strobe', 'crossette', 'swarm', 'thousand']; view(size, 7.6, 3.1, 1.4); boomT = 0; ks.forEach((kk, i) => fw.burst({ kind: kk, pos: [((i % 4) - 1.5) * size * 2.5, size * (5.1 - Math.floor(i / 4) * 2.2), 0], size, seed: 3 + i, ...o } as BurstOpt)); return; }
    fw.burst(b);
  };
  paused = false; starter(); return name;
};
/** 重放当前这朵，停在爆开后 t 秒（带升空时可以给负数，看爆开之前）；不给参数就继续播放 */
const freeze = (t?: number) => { if (t === undefined || boomT + t < 0) { paused = false; return; } starter(); const end = boomT + t; let a = 0; while (a < end - 1e-6) { const d = Math.min(1 / 60, end - a); fw.update(d, cam); sheep.update(d, cam); a += d; } paused = true; fw.update(0, cam); draw(); };
/** 单独画烟花和火花羊这一层，返回显卡毫秒数 */
const gpu = async (n = 40, w = 1920, h = 1080, samples = 0) => {
  const gl = r.getContext() as WebGL2RenderingContext, ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return 'no timer'; const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }), sc = new THREE.Scene(), par = fw.group.parent; sc.add(fw.group, sheep.group); const a = cam.aspect; cam.aspect = w / h; cam.updateProjectionMatrix(); const qs: WebGLQuery[] = []; let cpu = 0;
  for (let i = 0; i < n; i++) { const t0 = performance.now(); const st = paused ? 0 : 1 / 60; fw.update(st, cam); sheep.update(st, cam); r.setRenderTarget(rt); const Q = gl.createQuery()!; gl.beginQuery(ext.TIME_ELAPSED_EXT, Q); r.info.reset(); r.render(sc, cam); gl.endQuery(ext.TIME_ELAPSED_EXT); cpu += performance.now() - t0; qs.push(Q); r.setRenderTarget(null); await new Promise((f) => requestAnimationFrame(f)); }
  const calls = r.info.render.calls, tris = r.info.render.triangles; await new Promise((f) => setTimeout(f, 200)); const v = qs.map((Q) => gl.getQueryParameter(Q, gl.QUERY_RESULT) / 1e6).sort((x, y) => x - y); par?.add(fw.group, sheep.group); rt.dispose(); cam.aspect = a; cam.updateProjectionMatrix(); return { med: +v[n >> 1].toFixed(2), p90: +v[(n * 0.9) | 0].toFixed(2), max: +v[n - 1].toFixed(2), cpu: +(cpu / n).toFixed(2), calls, tris, alive: fw.alive };
};
(async () => {
  const pts = b64((await (await fetch('/data/points.json')).json()).xyzrgb); const icons = Qs.has('cloud') ? null : await createImageBitmap(await (await fetch('/data/icons.webp')).blob()); fw = new Fireworks({ pts, types: CATALOG.length, quality: q, icons }); sheep = new SparkSheep(q); fw.extra.push(sheep.light); scene.add(fw.group, sheep.group); view(60); Object.assign(window, { fw, sheep, demo, freeze, gpu, view, cam, THREE, renderer: r, scene, draw, setSpeed: (v: number) => (speed = v), setSpin: (v: number) => (spin = v) });
  let last = performance.now(), nf = 0; const loop = () => { requestAnimationFrame(loop); const n = performance.now(), dt = Math.min(0.05, (n - last) / 1000) * speed; last = n; if (paused) return; T += dt; sheep.update(dt, cam); fw.update(dt, cam); draw(); if (++nf === 6) (window as unknown as { READY: boolean }).READY = true; if (nf % 20 === 0 && !Qs.has('clean')) $('#info').textContent = `${fw.alive} 朵  ${r.info.render.calls} 次绘制  ${(r.info.render.triangles / 1000) | 0}k 三角`; }; loop();
  if (Qs.has('clean')) { $('#bar').remove(); $('#info').remove(); return; }
  const add = (t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; $('#bar').append(b); }; let sz = 60; for (const [t, v] of [['0.3 米', 0.3], ['8 米', 8], ['60 米', 60]] as const) add(t, () => { sz = v; view(v); });
  for (const [t, k] of Object.entries({ 牡丹: 'peony', 菊: 'chrys', 垂柳: 'willow', 棕榈: 'palm', 环: 'ring', 土星: 'saturn', 心: 'heart', 爆裂菊: 'crackle', 频闪: 'strobe', 十字: 'crossette', 蜂群: 'swarm', 千轮: 'thousand', 彗尾: 'comet', 喷花: 'fountain', 灯笼: 'shape:lantern', 饺子: 'shape:dumpling', 舞狮: 'shape:lion', 羊年大吉: 'text:羊年大吉', 火花羊: 'sheep', '30 朵': 'thirty', 全部花型: 'kinds' })) add(t, () => demo(k, { size: sz, seed: Math.floor(Math.random() * 1e6), up: !/fountain|comet|thirty|kinds|sheep/.test(k) }));
})();
