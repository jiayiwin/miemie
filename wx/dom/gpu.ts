/** 界面用的显卡活。小游戏只有一块上屏画布，界面和三维共用它的 WebGL2 上下文：
 *  轮到界面画，enter() 把状态全设成自己要的；轮到三维，leave() 还回去，再叫 three 忘掉它记着的状态。
 *
 *  约定：贴图里第 0 行是图的顶。颜色一律乘过透明度 */
import { screen } from '../env';
import type { M } from './geo';
declare const WX_DEV: boolean;

/** 跟 src/render/stage.ts 建渲染器时要的一样：谁先要，后来的那个拿到的都是同一个上下文 */
const ATTR = { alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false };
const got = (() => { try { return screen.getContext('webgl2', ATTR) as WebGL2RenderingContext | null; } catch { return null; } })();
/** 微信或系统太旧就没有 WebGL2，main.ts 会先查这个 */ export const able = !!got;
export const gl = got as WebGL2RenderingContext;
/** 真机上，“屏幕”其实也是一张离屏的画布：three 每回切到屏幕都说一句 drawBuffers([BACK])，那边不认，记一条 1282 的错。屏幕本来就画在那儿，这句不用说 */
if (got) try { const say = got.drawBuffers.bind(got), B = got.BACK; got.drawBuffers = (l: GLenum[]) => { if (l.length !== 1 || l[0] !== B) say(l); }; } catch { /* 不让改就由它说 */ }
const ONE = got ? [got.COLOR_ATTACHMENT0] : [];

/* ================= 跟三维换手 ================= */
interface Three { resetState(): void; [k: string]: unknown }
let mine = false, three: Three | null = null; /** 三维这一帧往屏幕上画过没有 */ export const seen = { drawn: false };
/** 还攒着没画的，换手之前先画掉（canvas.ts 填） */ let settle = () => { /* 还没有 */ }; export const onLeave = (f: () => void) => { settle = f; };
export function enter() {
  if (lent) back(); if (mine) return; mine = true; const g = gl;
  for (const c of [g.DEPTH_TEST, g.CULL_FACE, g.SCISSOR_TEST, g.STENCIL_TEST, g.POLYGON_OFFSET_FILL, g.SAMPLE_ALPHA_TO_COVERAGE]) g.disable(c); g.enable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); mode = 0; g.colorMask(true, true, true, true);
  for (const [k, v] of [[g.UNPACK_FLIP_Y_WEBGL, 0], [g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0], [g.UNPACK_ALIGNMENT, 4], [g.UNPACK_ROW_LENGTH, 0], [g.UNPACK_IMAGE_HEIGHT, 0], [g.UNPACK_SKIP_PIXELS, 0], [g.UNPACK_SKIP_ROWS, 0], [g.UNPACK_SKIP_IMAGES, 0], [g.PACK_ALIGNMENT, 4]]) g.pixelStorei(k, v); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
  g.bindVertexArray(null); g.bindBuffer(g.PIXEL_UNPACK_BUFFER, null); cur = undefined; prog = null; bare();
}
export function leave() {
  if (lent) back(); if (!mine) return; settle(); mine = false; const g = gl; g.bindVertexArray(null); g.bindBuffer(g.ARRAY_BUFFER, null); g.bindFramebuffer(g.FRAMEBUFFER, null); for (let i = 0; i < 4; i++) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, null); } g.activeTexture(g.TEXTURE0);
  g.useProgram(null); g.disable(g.BLEND); g.blendFunc(g.ONE, g.ZERO); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.BROWSER_DEFAULT_WEBGL); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0); three?.resetState();
}
/** 三维渲染器建好以后来登记：它每次动显卡之前，先把状态要回去 */
export function adopt(r: unknown) {
  const T = (three = r as Three); let to: unknown = null;
  for (const k of ['render', 'setRenderTarget', 'clear', 'clearColor', 'clearDepth', 'clearStencil', 'compile', 'compileAsync', 'initTexture', 'initRenderTarget', 'copyTextureToTexture', 'copyFramebufferToTexture', 'readRenderTargetPixels', 'readRenderTargetPixelsAsync', 'getContext', 'setViewport', 'setScissor', 'setSize']) {
    const f = T[k]; if (typeof f !== 'function') continue; let errLogged = 0; T[k] = (...a: unknown[]) => { leave(); if (k === 'setRenderTarget') to = a[0]; else if (k === 'render' && !to) seen.drawn = true; const res = (f as (...a: unknown[]) => unknown).apply(T, a); if (errLogged < 3) { const e = gl.getError(); if (e) { errLogged++; console.warn("[wx-gl-err]", k, e, !!to); } } return res; };
  }
}

/** 借给别人直接用 GL（毛毡压布机，见 canvas.ts 的 Second）：画到 t 上，用它自己的顶点设置。它用完不用说，这边一动手就自动收回 */
let lent: object | null = null;
export function lend(who: object, t: Tex, va: WebGLVertexArrayObject | null) { if (lent === who) return; enter(); settle(); target(t); lent = who; gl.bindVertexArray(va); blend(0); }
function back() { lent = null; const g = gl; g.disable(g.SCISSOR_TEST); g.bindVertexArray(null); g.bindBuffer(g.ARRAY_BUFFER, null); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); bare(); prog = null; cur = undefined; g.enable(g.BLEND); mode = -1; }

/* ================= 贴图 ================= */
export interface Tex { id: WebGLTexture; w: number; h: number; /** 第 0 行是图的底（按 GL 的朝向画出来的） */ up?: boolean }
/** 一共占着多少，查漏用 */ export const mem = { n: 0, bytes: 0, /** 自测时逐张记着 */ list: new Set<Tex>() };
const units: (WebGLTexture | null)[] = [null, null, null, null];
/** 四个贴图口全拔掉。别人留在上面的图，要是正好是我们接着要画的那张，显卡会报“自己画自己” */
function bare() { for (let i = 3; i >= 0; i--) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); units[i] = null; } }
function bind(i: number, id: WebGLTexture) { if (units[i] === id) return; const g = gl; g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, id); units[i] = id; }
/** 绑到 0 号，并且让 0 号当前可改 */ const hold = (t: Tex) => { enter(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.id); units[0] = t.id; };
export function tex(w: number, h: number, up = false): Tex {
  enter(); const g = gl, t: Tex = { id: g.createTexture()!, w, h, up }; hold(t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
  for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); mem.n++; mem.bytes += w * h * 4; if (WX_DEV) mem.list.add(t); return t;
}
export function drop(t: Tex | null) { if (!t) return; const i = units.indexOf(t.id); if (i >= 0) units[i] = null; if (cur === t) cur = undefined; gl.deleteTexture(t.id); mem.n--; mem.bytes -= t.w * t.h * 4; if (WX_DEV) mem.list.delete(t); }
/** 缩得很小的时候要用 */ export const mips = (t: Tex) => { hold(t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); };
/** 画布、图片传上去以后是什么样，各家不一样：probe() 开局量一次。pre：传的时候要不要叫它乘透明度；mul：传完我们自己再乘；flip：上下是反的；bytes：画布直接传不上去，要先读成字节 */
export interface Way { pre: number; mul: boolean; flip: boolean; bytes: boolean }
export const way: { cv: Way; im: Way } = { cv: { pre: 1, mul: false, flip: false, bytes: false }, im: { pre: 1, mul: false, flip: false, bytes: false } };
/** 把画布或图片原样传进 t（跟 t 一样大），怎么纠正由 fixed() 管 */
export function put(t: Tex, src: TexImageSource, w: Way) { hold(t); const g = gl; if (w.pre) g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, src); if (w.pre) g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0); }
export function putBytes(t: Tex, x: number, y: number, w: number, h: number, d: Uint8Array) { hold(t); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); }
/** t 左上角 w×h 读回来。乘过透明度的，第 0 行在顶 */
export function read(t: Tex, x: number, y: number, w: number, h: number): Uint8Array { target(t); const d = new Uint8Array(w * h * 4); gl.readPixels(x, t.up ? t.h - y - h : y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); if (t.up) { const r = new Uint8Array(d.length), n = w * 4; for (let i = 0; i < h; i++) r.set(d.subarray(i * n, (i + 1) * n), (h - 1 - i) * n); return r; } return d; }

/* ================= 往哪儿画 ================= */
let fbo: WebGLFramebuffer | null = null, cur: Tex | null | undefined, vw = 1, vh = 1;
/** null = 屏幕 */
export function target(t: Tex | null) {
  enter(); const g = gl, w = t ? t.w : screen.width, h = t ? t.h : screen.height; if (cur === t && vw === w && vh === h) return;
  if (t) { for (let i = 0; i < 4; i++) if (units[i] === t.id) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, null); units[i] = null; } g.bindFramebuffer(g.FRAMEBUFFER, (fbo ??= g.createFramebuffer())); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t.id, 0); g.drawBuffers(ONE); } else g.bindFramebuffer(g.FRAMEBUFFER, null);
  cur = t; vw = w; vh = h; g.viewport(0, 0, w, h); prog = null;
}
export function wipe(r = 0, g = 0, b = 0, a = 0) { gl.clearColor(r, g, b, a); gl.clear(gl.COLOR_BUFFER_BIT); }
type Mode = 0 | 1 | 2; let mode = 0; /** 0 叠上去 / 1 直接盖掉 / 2 擦掉 */
export function blend(m: Mode) { if (m === mode) return; mode = m; const g = gl; if (m === 1) g.blendFunc(g.ONE, g.ZERO); else if (m === 2) g.blendFunc(g.ZERO, g.ONE_MINUS_SRC_ALPHA); else g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); }

/* ================= 着色器 ================= */
let prog: WebGLProgram | null = null; interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
/** 顶点的五样东西，位置写死，几个着色器通用 */
function make(vs: string, fs: string, us: string): Prog {
  const g = gl, sh = (t: number, s: string) => { const x = g.createShader(t)!; g.shaderSource(x, '#version 300 es\nprecision highp float;\n' + s); g.compileShader(x); return x; }, a = sh(g.VERTEX_SHADER, vs), b = sh(g.FRAGMENT_SHADER, fs), p = g.createProgram()!; g.attachShader(p, a); g.attachShader(p, b); ['p', 't', 'k', 'c', 'f'].forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('界面着色器没编过：' + g.getProgramInfoLog(p) + g.getShaderInfoLog(a) + g.getShaderInfoLog(b)); const u: Prog['u'] = {}; for (const n of us.split(' ')) u[n] = g.getUniformLocation(p, n); g.useProgram(p); prog = p; ['T0', 'T1', 'T2', 'T3'].forEach((n, i) => { if (n in u) g.uniform1i(u[n], i); }); return { p, u };
}
/** 四边形：p 位置（像素），t 贴图位置，k 贴图上最多取到哪儿，c 颜色，f = 亮度·64、饱和度·64、哪张贴图、0 照常 / 1 只用形状 / 2 替它乘上透明度 */
const VS = `in vec2 p; in vec2 t; in vec4 k; in vec4 c; in vec4 f; uniform vec4 R; out vec2 vp, vt; out vec4 vk, vc, vf;
void main(){ vp=p; vt=t; vk=k; vc=c; vf=f; gl_Position=vec4(p*R.xy+R.zw,0.,1.); }`;
const FS = `in vec2 vp, vt; in vec4 vk, vc, vf; uniform sampler2D T0, T1, T2, T3; uniform vec4 A, B, E, W; uniform float Q; out vec4 o;
void main(){
  vec2 x=dFdx(vt), y=dFdy(vt), u=clamp(vt,vk.xy,vk.zw); vec4 s=vf.z<.5?textureGrad(T0,u,x,y):vf.z<1.5?textureGrad(T1,u,x,y):vf.z<2.5?textureGrad(T2,u,x,y):textureGrad(T3,u,x,y);
  if(vf.w>1.5) s.rgb*=s.a; else if(vf.w>.5) s=vec4(s.a); else if(abs(vf.x-64.)+abs(vf.y-64.)>.5){ float l=dot(s.rgb,vec3(.2126,.7152,.0722)); s.rgb=clamp(mix(vec3(l),s.rgb,vf.y/64.)*vf.x/64.,0.,s.a); }
  s*=vc; if(B.z>0.){ vec2 q=vec2(dot(A.xy,vp)+B.x,dot(A.zw,vp)+B.y); if(Q>0.){ vec2 z=abs(q-(E.xy+E.zw)*.5)-(E.zw-E.xy)*.5+Q; s*=clamp(.5-(length(max(z,0.))+min(max(z.x,z.y),0.)-Q)/W.x,0.,1.); } else { vec4 d=clamp(vec4(q-E.xy,E.zw-q)/W,0.,1.); s*=d.x*d.y*d.z*d.w; } }
  o=s; }`;
/** 把透明度沿一个方向糊开。S = 1/(2σ²)，D = 走一步在贴图上是多远 */
const HAZE = `in vec2 vt; in vec4 vk; uniform sampler2D T0; uniform vec2 D; uniform float S; out vec4 o;
void main(){ float a=0., n=0.; for(int i=-9;i<=9;i++){ float f=float(i), w=exp(-f*f*S); n+=w; a+=w*textureLod(T0,clamp(vt+D*f,vec2(0.),vk.zw),0.).a; } o=vec4(a/n); }`;
let quadP: Prog | null = null, hazeP: Prog | null = null, ibo: WebGLBuffer | null = null;
/** 一串最多这么多块（索引是 16 位的） */ export const MAX = 8192;
const indexes = () => { const g = gl, ix = new Uint16Array(MAX * 6); for (let i = 0, j = 0, k = 0; i < MAX; i++, k += 4) { ix[j++] = k; ix[j++] = k + 1; ix[j++] = k + 2; ix[j++] = k + 2; ix[j++] = k + 1; ix[j++] = k + 3; } const b = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b); g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW); return b; };

/* ================= 一串四边形 ================= */
/** 裁剪：屏幕点乘 inv 以后落在 [x0,y0,x1,y1] 里才画，四边各虚化 f 那么宽。q：圆角 */
export interface Clip { inv: M; r: number[]; f: number[]; q?: number }
interface Run { t: WebGLTexture[]; clip: Clip | null; b: Mode; from: number; n: number }
export const WHITE = 0xffffffff;
/** 颜色（0~255）和透明度（0~1）→ 顶点里放的那个数 */
export const tint = (r: number, g: number, b: number, a: number) => { const k = a < 0 ? 0 : a > 1 ? 1 : a; return ((Math.round(k * 255) << 24) | (Math.round(b * k) << 16) | (Math.round(g * k) << 8) | Math.round(r * k)) >>> 0; };
/** 只变淡 */ export const fade = (a: number) => { const v = Math.round((a < 0 ? 0 : a > 1 ? 1 : a) * 255); return ((v << 24) | (v << 16) | (v << 8) | v) >>> 0; };
/** 亮度、饱和度 */ export const toned = (br: number, sat: number) => Math.min(255, Math.round(br * 64)) | (Math.min(255, Math.round(sat * 64)) << 8);
export const PLAIN = toned(1, 1), FLAT = PLAIN | (1 << 24), MULT = PLAIN | (2 << 24);
/** 一块占 128 字节 = 32 个浮点，四个角各 8 个 */ const Q = 32;
export class List {
  private f = new Float32Array(64 * Q); private u = new Uint32Array(this.f.buffer); private s = new Uint16Array(this.f.buffer); private va: WebGLVertexArrayObject | null = null; private vb: WebGLBuffer | null = null; private room = 0;
  n = 0; runs: Run[] = []; clip: Clip | null = null; b: Mode = 0;
  reset() { this.n = 0; this.runs.length = 0; this.clip = null; this.b = 0; }
  private slot(id: WebGLTexture): number {
    if ((this.n + 1) * Q > this.f.length) { const o = this.f; this.f = new Float32Array(o.length * 2); this.f.set(o); this.u = new Uint32Array(this.f.buffer); this.s = new Uint16Array(this.f.buffer); }
    let r = this.runs[this.runs.length - 1]; if (r && r.clip === this.clip && r.b === this.b) { const i = r.t.indexOf(id); if (i >= 0) return i; if (r.t.length < 4) return r.t.push(id) - 1; } r = { t: [id], clip: this.clip, b: this.b, from: this.n, n: 0 }; this.runs.push(r); return 0;
  }
  /** 把贴图上 (sx,sy,sw,sh) 那块画成 m 变换下的 (x,y,w,h)。inset：取样往里缩多少像素，免得沾上旁边的图 */
  quad(t: Tex, sx: number, sy: number, sw: number, sh: number, m: M, x: number, y: number, w: number, h: number, c = WHITE, fx = PLAIN, inset = 0.5) {
    if (this.n >= MAX) return; const i = this.slot(t.id), f = this.f, u = this.u, s = this.s, U0 = sx / t.w, U1 = (sx + sw) / t.w, ix = Math.min(inset, Math.abs(sw) / 2) / t.w, iy = Math.min(inset, Math.abs(sh) / 2) / t.h; let V0 = sy / t.h, V1 = (sy + sh) / t.h; if (t.up) { V0 = 1 - V0; V1 = 1 - V1; }
    const q = (v: number) => (v <= 0 ? 0 : v >= 1 ? 65535 : (v * 65535 + 0.5) | 0), a = q(Math.min(U0, U1) + ix), b = q(Math.min(V0, V1) + iy), d = q(Math.max(U0, U1) - ix), e = q(Math.max(V0, V1) - iy), z = (fx & 0xff00ffff) | (i << 16); let o = this.n * Q;
    for (let j = 0; j < 4; j++, o += 8) { const X = j & 1 ? x + w : x, Y = j & 2 ? y + h : y, k = (o + 4) * 2; f[o] = m[0] * X + m[2] * Y + m[4]; f[o + 1] = m[1] * X + m[3] * Y + m[5]; f[o + 2] = j & 1 ? U1 : U0; f[o + 3] = j & 2 ? V1 : V0; s[k] = a; s[k + 1] = b; s[k + 2] = d; s[k + 3] = e; u[o + 6] = c; u[o + 7] = z; }
    this.n++; this.runs[this.runs.length - 1].n++;
  }
  private arm(fresh: boolean) {
    enter(); const g = gl; if (!this.va) { this.va = g.createVertexArray(); this.vb = g.createBuffer(); g.bindVertexArray(this.va); g.bindBuffer(g.ARRAY_BUFFER, this.vb); ([[2, g.FLOAT, false, 0], [2, g.FLOAT, false, 8], [4, g.UNSIGNED_SHORT, true, 16], [4, g.UNSIGNED_BYTE, true, 24], [4, g.UNSIGNED_BYTE, false, 28]] as [number, number, boolean, number][]).forEach(([n, t, nm, o], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, t, nm, 32, o); }); if (ibo) g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ibo); else ibo = indexes(); fresh = true; } else g.bindVertexArray(this.va);
    if (fresh) { const d = new Uint8Array(this.f.buffer, 0, this.n * Q * 4); g.bindBuffer(g.ARRAY_BUFFER, this.vb); if (d.length > this.room) this.room = Math.max(8192, d.length * 1.5) & ~3; g.bufferData(g.ARRAY_BUFFER, this.room, g.DYNAMIC_DRAW); g.bufferSubData(g.ARRAY_BUFFER, 0, d); }
  }
  /** 全画到现在的目标上。fresh = false：内容跟上回一样，不用再传 */
  flush(fresh = true) {
    if (!this.n) return; this.arm(fresh); const g = gl; quadP ??= make(VS, FS, 'R A B E W Q T0 T1 T2 T3'); const P = quadP; if (prog !== P.p) { g.useProgram(P.p); prog = P.p; } const U = P.u; if (cur) g.uniform4f(U.R, 2 / vw, 2 / vh, -1, -1); else g.uniform4f(U.R, 2 / vw, -2 / vh, -1, 1); let clip: Clip | null | undefined;
    for (const r of this.runs) {
      if (r.clip !== clip) { clip = r.clip; if (!clip) g.uniform4f(U.B, 0, 0, 0, 0); else { const i = clip.inv, e = clip.r, w = clip.f; g.uniform4f(U.A, i[0], i[2], i[1], i[3]); g.uniform4f(U.B, i[4], i[5], 1, 0); g.uniform4f(U.E, e[0], e[1], e[2], e[3]); g.uniform4f(U.W, w[0], w[1], w[2], w[3]); g.uniform1f(U.Q, clip.q ?? 0); } }
      blend(r.b); for (let i = 0; i < r.t.length; i++) bind(i, r.t[i]); g.drawElements(g.TRIANGLES, r.n * 6, g.UNSIGNED_SHORT, r.from * 12);
    }
    g.bindVertexArray(null);
  }
  /** 糊一个方向：只有一块，专门的着色器 */
  smear(dx: number, dy: number, s: number) { this.arm(true); const g = gl; hazeP ??= make(VS, HAZE, 'R D S T0'); const P = hazeP; if (prog !== P.p) { g.useProgram(P.p); prog = P.p; } g.uniform4f(P.u.R, 2 / vw, 2 / vh, -1, -1); g.uniform2f(P.u.D, dx, dy); g.uniform1f(P.u.S, s); blend(1); bind(0, this.runs[0].t[0]); g.drawElements(g.TRIANGLES, 6, g.UNSIGNED_SHORT, 0); g.bindVertexArray(null); }
}
const ID: M = [1, 0, 0, 1, 0, 0], one = new List();
/** 整块搬过去 */
export function copy(from: Tex, sx: number, sy: number, w: number, h: number, to: Tex, x: number, y: number, m: Mode = 0, fx = PLAIN, flip = false) { target(to); one.reset(); one.b = m; if (flip) one.quad(from, sx, sy + h, w, -h, ID, x, y, w, h, WHITE, fx, 0); else one.quad(from, sx, sy, w, h, ID, x, y, w, h, WHITE, fx, 0); one.flush(); }
/** 把别人的一张贴图（三维那边渲好的整屏画面，第 0 行是底）铺满屏幕，底色全盖掉 */
export function backdrop(id: WebGLTexture, w: number, h: number) { target(null); one.reset(); one.b = 1; one.quad({ id, w, h, up: true }, 0, 0, w, h, ID, 0, 0, vw, vh, WHITE, PLAIN, 0); one.flush(); }

/* ================= 影子 ================= */
const airs: (Tex | null)[] = [null, null]; const pot = (v: number) => { let p = 64; while (p < v) p *= 2; return p; };
const air = (i: number, w: number, h: number) => { const t = airs[i], W = Math.max(pot(w), t?.w ?? 0), H = Math.max(pot(h), t?.h ?? 0); if (t && t.w === W && t.h === H) return t; drop(t); return (airs[i] = tex(W, H)); };
/** 影子糊到多宽、缩小几倍来糊：q 倍，四周各留 pad 像素（q 的整数倍） */
export const spread = (sigma: number): [q: number, pad: number] => { const q = Math.max(1, Math.ceil(sigma / 3)); return [q, (Math.ceil((sigma * 3) / q) + 1) * q]; };
/** 把 draw 画的东西（w×h 像素见方）糊成影子，σ = sigma 像素。返回的图只有透明度有用，左上角往外多出 pad 像素，图上一格顶原来 1/k 像素。马上用掉，下一次调用会盖掉它 */
export function haze(w: number, h: number, sigma: number, draw: (l: List, m: M) => void): { t: Tex; w: number; h: number; pad: number; k: number } {
  const [n, pad] = spread(sigma), k = 1 / n, s = Math.max(0.05, sigma * k), W = Math.ceil((w + pad * 2) * k), H = Math.ceil((h + pad * 2) * k), a = air(0, W + 2, H + 2), b = air(1, W + 2, H + 2), l = one, q = 1 / (2 * s * s);
  target(a); wipe(); l.reset(); draw(l, [k, 0, 0, k, pad * k, pad * k]); l.flush(); const go = (from: Tex, to: Tex, x: number, y: number) => { target(to); wipe(); l.reset(); l.quad(from, 0, 0, W, H, ID, 0, 0, W, H, WHITE, PLAIN, 0); l.smear(x / from.w, y / from.h, q); };
  go(a, b, 1, 0); go(b, a, 0, 1); return { t: a, w: W, h: H, pad, k };
}
