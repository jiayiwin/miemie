/** 毛毡印刷机：一块共用的小 WebGL 画布把任意形状压成羊毛毡（厚度、绒毛、投影），针脚和绣花再用 2D 画布缝上去。
 *  界面上每一块布都是按实际像素现做的，所以任何尺寸、任何分辨率都清楚。 */
import { EMB, type Atlas } from './atlas';

export type RGB = [number, number, number];
export type FeltKey = 'red' | 'cream' | 'gold' | 'orange' | 'night' | 'green' | 'wine' | 'blue' | 'tan' | 'ink';
/** 底色、暗部、绒毛亮色、纹理对比 */
const FELT: Record<FeltKey, [RGB, RGB, RGB, number]> = {
  red: [[205, 30, 38], [112, 8, 20], [255, 104, 88], 0.95],
  cream: [[249, 236, 213], [196, 166, 126], [255, 252, 243], 0.42],
  gold: [[244, 176, 46], [164, 92, 14], [255, 222, 132], 0.72],
  orange: [[238, 104, 34], [150, 40, 10], [255, 176, 96], 0.8],
  night: [[35, 45, 98], [10, 14, 40], [104, 122, 196], 0.85],
  green: [[56, 122, 88], [18, 54, 40], [132, 196, 156], 0.8],
  wine: [[124, 14, 26], [58, 4, 14], [196, 60, 58], 0.9],
  blue: [[62, 98, 176], [20, 34, 86], [150, 186, 246], 0.8],
  tan: [[226, 202, 164], [160, 126, 84], [250, 236, 206], 0.55],
  ink: [[18, 24, 58], [6, 8, 26], [62, 76, 138], 0.8],
};
export const feltColor = (k: FeltKey) => `rgb(${FELT[k][0].join(',')})`;

const VS = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=vec2(a.x,1.-a.y); gl_Position=vec4(a*2.-1.,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uPx,uTexel; uniform int uKind; uniform vec4 uBox,uMap,uSh,uIn; uniform vec2 uRR,uSh2; uniform vec3 uCol,uDeep,uLite;
uniform float uGrow,uK,uTh,uFuzz,uWob,uSeed,uBody; uniform sampler2D uWool,uSdf; in vec2 v; out vec4 o;
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
float sd(vec2 p){
  if(uKind==0){ vec2 q=p-uBox.xy; float c=cos(uRR.y),s=sin(uRR.y); q=abs(vec2(c*q.x+s*q.y,c*q.y-s*q.x))-uBox.zw+uRR.x; return min(max(q.x,q.y),0.)+length(max(q,0.))-uRR.x-uGrow; }
  vec2 u=(p-uMap.xy)/uMap.zw,c=clamp(u,0.,1.); return texture(uSdf,c).r+length((u-c)*uMap.zw)-uGrow;
}
float wl(vec2 p){ return texture(uWool,p).r; }
void main(){
  vec2 p=v*uSize, wp=(p*uPx*uTexel)/512.+vec2(uSeed*.137,uSeed*.271);
  // 手剪的边：低频起伏
  vec2 q=p+(vec2(vn(p*.043+uSeed),vn(p*.043+uSeed+31.))-.5)*uWob;
  float e=1./uPx, d=sd(q); vec2 g=vec2(sd(q+vec2(e,0.))-sd(q-vec2(e,0.)),sd(q+vec2(0.,e))-sd(q-vec2(0.,e)))/(2.*e);
  float t=1./512.; float f=wl(wp),fx=wl(wp+vec2(t*1.2,0.))-wl(wp-vec2(t*1.2,0.)),fy=wl(wp+vec2(0.,t*1.2))-wl(wp-vec2(0.,t*1.2)); float clump=wl(wp.yx*.21+.4)*.6+vn(p*.03+uSeed*3.)*.4;
  // 毛边：边界跟着纤维进退，再放出几根散毛
  float ed=d+(.52-f)*uFuzz; float a=1.-smoothstep(-.6*e,.6*e+uFuzz*.10,ed);
  float fr=max(d,0.)/(uFuzz*2.4+.001), hr=wl(wp*.83+vec2(.31,.77)); float hair=smoothstep(.60+fr*.26,.74+fr*.24,hr)*(1.-smoothstep(.55,1.,fr))*step(.001,uFuzz); a=max(a,hair*.62);
  // 厚度：圆边截面 + 纤维起伏得到法线，左上打光
  float k=clamp(-d/uTh,0.,1.), ro=(1.-k)/max(sqrt(max(1.-(1.-k)*(1.-k),0.)),.24);
  vec3 N=normalize(vec3(g*min(ro,2.4)*.62-vec2(fx,fy)*uK*1.15,1.)); float df=dot(N,normalize(vec3(-.42,-.62,.78)));
  float lum=.30+.90*df; float fib=1.+(f-.5)*uK*1.35; float cl=1.+(clump-.5)*uK*.42;
  vec3 c=mix(uDeep,uCol,clamp(lum*fib*cl,0.,1.)); c+=(uLite-c)*clamp((lum*fib*cl-1.)*.9,0.,.55);
  c+=(uLite-c)*smoothstep(.70,.92,f)*uK*.22*lum;                     // 浮在表面的亮纤维
  c=mix(c,uLite,hair*(1.-smoothstep(-1.5,.5,-d))*.35);
  if(uIn.w>0.){ float is=smoothstep(-uIn.z,uIn.z*.35,sd(q-uIn.xy)); c=mix(c,uDeep*.55,is*uIn.w); }   // 凹进去的兜、槽
  a*=uBody;
  float s1=uSh.w*(1.-smoothstep(-uSh.z,uSh.z,sd(p-uSh.xy))), s2=uSh2.y*(1.-smoothstep(-uSh2.x*.5,uSh2.x,sd(p-vec2(.4,1.2)))); float s=1.-(1.-s1)*(1.-s2);
  o=vec4(c*a+vec3(.020,.018,.075)*s*(1.-a),a+s*(1.-a));
}`;

export type Shape =
  | { k: 'box'; x: number; y: number; w: number; h: number; r: number; rot?: number }
  | { k: 'sdf'; x: number; y: number; w: number; h: number; tex: WebGLTexture };
export interface Layer {
  shape: Shape; felt: FeltKey; grow?: number;
  /** 毡子厚度、绒毛长度、手剪起伏（css px） */ th?: number; fuzz?: number; wob?: number;
  /** 投影 [dx, dy, 模糊, 浓度]；贴身影 [模糊, 浓度] */ sh?: [number, number, number, number]; sh2?: [number, number];
  /** 内凹阴影 [dx, dy, 模糊, 浓度] */ sink?: [number, number, number, number];
  seed?: number; tint?: RGB; body?: number;
}
export type Thread = 'g' | 'r' | 'c';
export interface Stitch { /** 离边多远 */ in: number; c?: Thread; len?: number; gap?: number; w?: number; /** 首尾相接，拧成一根绳 */ rope?: boolean; a?: number }

class Press {
  cv = document.createElement('canvas'); gl: WebGL2RenderingContext | null = null;
  private pr!: WebGLProgram; private vb!: WebGLBuffer; private U: Record<string, WebGLUniformLocation | null> = {}; private wool!: WebGLTexture; private none!: WebGLTexture;
  woolImg: CanvasImageSource | null = null; emb: CanvasImageSource | null = null; private dead = false;
  init(): boolean {
    if (this.gl || this.dead) return !!this.gl;
    const gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) { this.dead = true; return false; }
    this.gl = gl; const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error('毛毡着色器', gl.getShaderInfoLog(o)); return o; };
    const pr = (this.pr = gl.createProgram()!); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr);
    for (const n of 'uSize,uPx,uTexel,uKind,uBox,uMap,uSh,uSh2,uIn,uRR,uCol,uDeep,uLite,uGrow,uK,uTh,uFuzz,uWob,uSeed,uBody,uWool,uSdf'.split(',')) this.U[n] = gl.getUniformLocation(pr, n);
    const b = (this.vb = gl.createBuffer()!); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(this.U.uWool, 0); gl.uniform1i(this.U.uSdf, 1);
    this.none = this.tex(new Float32Array([1e3]), 1, 1); this.wool = gl.createTexture()!; this.setWool(null);
    this.cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); this.gl = null; });
    this.cv.addEventListener('webglcontextrestored', () => { this.cv = document.createElement('canvas'); Ink.renew(); });
    // 自检：真正压一块 16×16 红色毛毡并回读中心像素，若安卓驱动画不出像素则自动降级为 2D 绘制，绝不让按钮只剩虚线框
    if (typeof gl.readPixels === 'function') {
      this.cv.width = 64; this.cv.height = 64;
      gl.viewport(0, 48, 16, 16); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 48, 16, 16); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const U = this.U; gl.uniform2f(U.uSize, 16, 16); gl.uniform1f(U.uPx, 1); gl.uniform1f(U.uTexel, 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.wool); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.none);
      gl.uniform3f(U.uCol, 0.8, 0.12, 0.15); gl.uniform3f(U.uDeep, 0.44, 0.03, 0.08); gl.uniform3f(U.uLite, 1, 0.4, 0.35);
      gl.uniform1i(U.uKind, 0); gl.uniform4f(U.uBox, 8, 8, 7, 7); gl.uniform4f(U.uMap, 0, 0, 1, 1); gl.uniform2f(U.uRR, 2, 0);
      gl.uniform1f(U.uGrow, 0); gl.uniform1f(U.uK, 0.9); gl.uniform1f(U.uTh, 3); gl.uniform1f(U.uFuzz, 1); gl.uniform1f(U.uWob, 0); gl.uniform1f(U.uSeed, 1); gl.uniform1f(U.uBody, 1);
      gl.uniform4f(U.uSh, 0, 0, 1, 0); gl.uniform2f(U.uSh2, 1, 0); gl.uniform4f(U.uIn, 0, 0, 1, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const px = new Uint8Array(4); gl.readPixels(8, 56, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (px[3] < 100) { console.warn('[wx-press] self-test failed, fallback to 2D', [...px]); this.gl = null; this.dead = true; return false; }
    }
    return true;
  }
  /** 羊毛底纹没到之前先用一格中灰，到了之后全部重压一遍 */
  setWool(img: TexImageSource | null) {
    if (img) this.woolImg = img as CanvasImageSource; if (!this.init()) return; const gl = this.gl!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.wool); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const src = img ?? (this.woolImg as TexImageSource | null);
    if (src) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([128])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  }
  tex(d: Float32Array, w: number, h: number): WebGLTexture {
    const gl = this.gl!, t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v); return t;
  }
  free(t: WebGLTexture) { this.gl?.deleteTexture(t); }
  /** 压出来的东西不对，往后都用 2D 画。小游戏开机会先试压一块（wx/lite.ts） */ quit() { this.dead = true; this.gl = null; }
  /** 把几层毡子压到 ctx 上，w/h 为 css 尺寸，px 为每 css px 的设备像素 */
  print(ctx: CanvasRenderingContext2D, w: number, h: number, px: number, layers: Layer[]) {
    if (!this.init()) return this.plain(ctx, px, layers);
    const gl = this.gl!, U = this.U, W = Math.ceil(w * px), H = Math.ceil(h * px); const CAP = WX_ANDROID ? 1024 : 4096; if (this.cv.width < W || this.cv.height < H) { this.cv.width = Math.min(CAP, Math.max(this.cv.width, W, 512)); this.cv.height = Math.min(CAP, Math.max(this.cv.height, H, 512)); }
    const CH = this.cv.height; gl.viewport(0, CH - H, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, CH - H, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(this.pr); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(U.uSize, W / px, H / px); gl.uniform1f(U.uPx, px); gl.uniform1f(U.uTexel, px >= 1.9 ? 0.74 : px > 1.3 ? 0.86 : 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.wool);
    for (const l of layers) {
      const s = l.shape, F = FELT[l.felt], c = l.tint ?? F[0], v = (n: string, a: RGB) => gl.uniform3f(U[n], a[0] / 255, a[1] / 255, a[2] / 255); v('uCol', c); v('uDeep', F[1]); v('uLite', F[2]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.k === 'sdf' ? s.tex : this.none);
      if (s.k === 'box') { gl.uniform1i(U.uKind, 0); gl.uniform4f(U.uBox, s.x + s.w / 2, s.y + s.h / 2, s.w / 2, s.h / 2); gl.uniform4f(U.uMap, 0, 0, 1, 1); /* 用不上也别留成 0：有的显卡两边都算，除出来的坏数会串过来 */ gl.uniform2f(U.uRR, Math.min(s.r, s.w / 2, s.h / 2), s.rot ?? 0); } else { gl.uniform1i(U.uKind, 1); gl.uniform4f(U.uMap, s.x, s.y, s.w, s.h); }
      gl.uniform1f(U.uGrow, l.grow ?? 0); gl.uniform1f(U.uK, F[3]); gl.uniform1f(U.uTh, l.th ?? 4); gl.uniform1f(U.uFuzz, l.fuzz ?? 2.2); gl.uniform1f(U.uWob, l.wob ?? 2.2); gl.uniform1f(U.uSeed, l.seed ?? 1); gl.uniform1f(U.uBody, l.body ?? 1);
      const sh = l.sh ?? [0, 0, 1, 0], s2 = l.sh2 ?? [1, 0], si = l.sink ?? [0, 0, 1, 0]; gl.uniform4f(U.uSh, sh[0], sh[1], sh[2], sh[3]); gl.uniform2f(U.uSh2, s2[0], s2[1]); gl.uniform4f(U.uIn, si[0], si[1], si[2], si[3]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.cv, 0, 0, W, H, 0, 0, W, H); ctx.restore();
  }
  /** 压布机用不了时的朴素画法：底色、暗边、投影 */
  private plain(ctx: CanvasRenderingContext2D, px: number, layers: Layer[]) {
    ctx.save(); ctx.setTransform(px, 0, 0, px, 0, 0);
    for (const l of layers) {
      const s = l.shape; if (s.k !== 'box') continue; const F = FELT[l.felt], g = l.grow ?? 0, w = s.w + 2 * g, h = s.h + 2 * g, r = Math.min(s.r + g, w / 2, h / 2), sh = l.sh ?? [0, 0, 0, 0], ink = (a: RGB, o: number) => `rgba(${a.join(',')},${o})`; if (w < 4 || h < 4) continue;
      ctx.save(); ctx.translate(s.x + s.w / 2, s.y + s.h / 2); ctx.rotate(s.rot ?? 0); ctx.globalAlpha = l.body ?? 1; ctx.shadowColor = `rgba(5,6,24,${sh[3]})`; ctx.shadowBlur = sh[2] * px; ctx.shadowOffsetX = sh[0] * px; ctx.shadowOffsetY = sh[1] * px; ctx.fillStyle = ink(l.tint ?? F[0], 1); ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, r); ctx.fill();
      ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.lineWidth = 2; ctx.strokeStyle = ink(F[1], 0.42); ctx.beginPath(); ctx.roundRect(1 - w / 2, 1 - h / 2, w - 2, h - 2, Math.max(0, r - 1)); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }
}
export const press = new Press();

/* ================= 针脚 ================= */
let dent: HTMLCanvasElement | null = null;
const dentOf = () => { if (!dent) { dent = document.createElement('canvas'); dent.width = 48; dent.height = 24; const c = dent.getContext('2d')!; c.scale(1, 0.5); const g = c.createRadialGradient(24, 24, 4, 24, 24, 24); g.addColorStop(0, 'rgba(30,8,14,.75)'); g.addColorStop(0.55, 'rgba(30,8,14,.34)'); g.addColorStop(1, 'rgba(30,8,14,0)'); c.fillStyle = g; c.fillRect(0, 0, 48, 48); } return dent; };
const hash = (i: number, s: number) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
/** 沿闭合（或开口）折线均匀地缝一圈；t0/t1 可以只缝一段（进度条用） */
export function sew(ctx: CanvasRenderingContext2D, pts: number[], o: Stitch, closed = true, seed = 1, t0 = 0, t1 = 1) {
  const n = pts.length / 2; if (n < 2) return; const L = [0]; const m = closed ? n : n - 1; for (let i = 0; i < m; i++) { const j = (i + 1) % n; L.push(L[i] + Math.hypot(pts[j * 2] - pts[i * 2], pts[j * 2 + 1] - pts[i * 2 + 1])); }
  const T = L[m], len = o.len ?? 9.5, gap = o.rope ? -len * 0.30 : o.gap ?? 5, cnt = Math.max(1, Math.round(T / (len + gap))), pit = T / cnt, ln = Math.min(len, pit - (o.rope ? -len * 0.30 : 1.2)), w = o.w ?? 3.6, th = o.c ?? 'g'; let k = 0;
  if (ln < 2) return; const A = o.a ?? 1;
  for (let i = 0; i < cnt; i++) {
    const s = (i + 0.5) * pit; if (s < t0 * T || s > t1 * T) continue; while (k < m - 1 && L[k + 1] < s) k++;
    const j = (k + 1) % n, u = (s - L[k]) / (L[k + 1] - L[k] || 1), x = pts[k * 2] + (pts[j * 2] - pts[k * 2]) * u, y = pts[k * 2 + 1] + (pts[j * 2 + 1] - pts[k * 2 + 1]) * u;
    // 方向取前后半针的连线，弯处更顺
    const q = (d: number) => { let z = s + d; if (closed) z = (z + T) % T; else z = Math.max(0, Math.min(T, z)); let a = 0, b = m; while (b - a > 1) { const c = (a + b) >> 1; if (L[c] <= z) a = c; else b = c; } const jj = (a + 1) % n, v = (z - L[a]) / (L[a + 1] - L[a] || 1); return [pts[a * 2] + (pts[jj * 2] - pts[a * 2]) * v, pts[a * 2 + 1] + (pts[jj * 2 + 1] - pts[a * 2 + 1]) * v]; };
    const p0 = q(-ln * 0.45), p1 = q(ln * 0.45), an = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) + (hash(i, seed) - 0.5) * (o.rope ? 0.02 : 0.12) + (o.rope ? 0.16 : 0);
    ctx.save(); ctx.translate(x, y); ctx.rotate(an); ctx.globalAlpha *= A; const l2 = ln * (o.rope ? 1 : 0.94 + hash(i, seed + 7) * 0.12);
    ctx.save(); ctx.globalAlpha *= 0.62; ctx.drawImage(dentOf(), -l2 * 0.68, -w * 0.95 + w * 0.22, l2 * 1.36, w * 2.1); ctx.restore();
    if (press.emb) { const r = EMB.s[`st_${th}${(i * 7 + seed) % 4 | 0}`]; ctx.drawImage(press.emb, r[0] + 0.5, r[1] + 0.5, r[2] - 1, r[3] - 1, -l2 / 2, -w * 0.62, l2, w * 1.24); }
    else { ctx.fillStyle = th === 'g' ? '#FFC145' : th === 'r' ? '#C81E28' : '#FBF1DE'; ctx.beginPath(); ctx.roundRect(-l2 / 2, -w / 2, l2, w, w / 2); ctx.fill(); }
    ctx.restore();
  }
}
/** 圆角矩形的一圈点（可旋转、可内缩），从上边正中开始顺时针 */
export function boxPath(x: number, y: number, w: number, h: number, r: number, rot = 0): number[] {
  r = Math.max(0.01, Math.min(r, w / 2, h / 2)); const p: number[] = [], cx = x + w / 2, cy = y + h / 2, c = Math.cos(rot), s = Math.sin(rot), a = (X: number, Y: number) => { X -= cx; Y -= cy; p.push(cx + X * c - Y * s, cy + X * s + Y * c); };
  a(x + w / 2, y); for (const [ax, ay, a0] of [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]] as const) for (let i = 0; i <= 8; i++) { const t = a0 + (i / 8) * Math.PI / 2; a(ax + Math.cos(t) * r, ay + Math.sin(t) * r); } return p;
}

/* ================= 任意形状的距离场 ================= */
const FAR = 1e20; let fo = new Float64Array(0), fi = fo, lz = fo, lg = fo, lv = new Int32Array(0);
/** 一段格子的抛物线下包络：平方距离就地改成到最近源点的平方距离 */
function low(f: Float64Array, o: number, n: number) {
  let k = -1; for (let q = 0; q < n; q++) { const y = f[o + q]; if (y >= FAR) continue; lg[q] = y; let s = -FAR; while (k >= 0) { const r = lv[k]; s = (y - lg[r] + q * q - r * r) / (q - r) / 2; if (s > lz[k]) break; k--; } if (k < 0) s = -FAR; lv[++k] = q; lz[k] = s; }
  if (k < 0) return; lz[k + 1] = FAR; for (let q = 0, j = 0; q < n; q++) { while (lz[j + 1] < q) j++; const r = lv[j]; f[o + q] = lg[r] + (q - r) * (q - r); }
}
export interface Field { d: Float32Array; w: number; h: number; /** 每 css px 多少格 */ q: number }
/** 透明度图 → 有符号距离（css px，里面为负）。竖着扫两遍找最近的边，再横着逐段做下包络：字里、字外互不相干，每格只算一次 */
export function fieldOf(cv: HTMLCanvasElement, q: number, w = cv.width, h = cv.height): Field {
  const a = cv.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data, n = w * h, d = new Float32Array(n), m = w + 2; if (fo.length < n) { fo = new Float64Array(n); fi = new Float64Array(n); } if (lv.length < m) { lv = new Int32Array(m); lz = new Float64Array(m + 1); lg = new Float64Array(m); }
  const O = fo, I = fi, yo = new Int32Array(w), yi = new Int32Array(w), vo = new Float64Array(w), vi = new Float64Array(w);
  for (const dir of [1, -1]) { yo.fill(-1); yi.fill(-1); for (let y = dir > 0 ? 0 : h - 1; y >= 0 && y < h; y += dir) for (let x = 0, i = y * w; x < w; x++, i++) {
    const t = a[i * 4 + 3], e = 0.5 - t / 255; let o = FAR, u = FAR;
    if (t > 0) { yo[x] = y; o = vo[x] = t < 255 && e > 0 ? e * e : 0; } else if (yo[x] >= 0) { const k = y - yo[x]; o = k * k + vo[x]; }
    if (t < 255) { yi[x] = y; u = vi[x] = t > 0 && e < 0 ? e * e : 0; } else if (yi[x] >= 0) { const k = y - yi[x]; u = k * k + vi[x]; }
    if (dir > 0) { O[i] = o; I[i] = u; } else { if (o < O[i]) O[i] = o; if (u < I[i]) I[i] = u; }
  } }
  for (let y = 0; y < h; y++) for (const f of [O, I]) for (let x = 0, r = y * w; x < w; x++) { if (f[r + x] === 0) continue; const s = Math.max(0, x - 1); while (x < w && f[r + x] !== 0) x++; low(f, r + s, Math.min(w - 1, x) - s + 1); }
  for (let i = 0; i < n; i++) d[i] = (Math.sqrt(O[i]) - Math.sqrt(I[i])) / q; return { d, w, h, q };
}
/** 距离场上某一圈等值线（css px 坐标），用来在布片里侧走针 */
export function contours(F: Field, iso: number): number[][] {
  const { d, w, h, q } = F, next = new Map<number, [number, number, number]>();
  const hE = (x: number, y: number) => (y * w + x) * 2, vE = (x: number, y: number) => (y * w + x) * 2 + 1;
  for (let y = 0; y < h - 1; y++) for (let x = 0, r = y * w, b = d[r] - iso, c = d[r + w] - iso, a = 0, e = 0; x < w - 1; x++) {
    a = b; e = c; b = d[r + x + 1] - iso; c = d[r + w + x + 1] - iso; const m = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (e < 0 ? 8 : 0); if (m === 0 || m === 15) continue;
    const T: [number, number, number] = [hE(x, y), x + a / (a - b), y], R: [number, number, number] = [vE(x + 1, y), x + 1, y + b / (b - c)], B: [number, number, number] = [hE(x, y + 1), x + e / (e - c), y + 1], L: [number, number, number] = [vE(x, y), x, y + a / (a - e)];
    const s = (f: [number, number, number], t: [number, number, number]) => next.set(f[0], t);
    switch (m) { case 1: s(L, T); break; case 2: s(T, R); break; case 3: s(L, R); break; case 4: s(R, B); break; case 5: s(L, T); s(R, B); break; case 6: s(T, B); break; case 7: s(L, B); break; case 8: s(B, L); break; case 9: s(B, T); break; case 10: s(T, R); s(B, L); break; case 11: s(B, R); break; case 12: s(R, L); break; case 13: s(R, T); break; case 14: s(T, L); }
  }
  const out: number[][] = []; while (next.size) { const [k0, p0] = next.entries().next().value!; const l: number[] = [p0[1], p0[2]]; next.delete(k0); let k = p0[0]; for (;;) { const p = next.get(k); if (!p) break; next.delete(k); l.push(p[1], p[2]); k = p[0]; } if (l.length > 12) out.push(l); }
  return out.map((l) => { let p = l; for (let it = 0; it < 3; it++) { const r = p.slice(), n = p.length / 2; for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) r[i * 2 + c] = (p[((i + n - 1) % n) * 2 + c] + p[i * 2 + c] * 2 + p[((i + 1) % n) * 2 + c]) / 4; p = r; } return p.map((x) => x / q); });
}

/** 有向面积：外轮廓为负，字里的洞为正 */
const area = (l: number[]) => { let a = 0; const n = l.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += l[i * 2] * l[j * 2 + 1] - l[j * 2] * l[i * 2 + 1]; } return a / 2; };

/* ================= 毛毡字 ================= */
export interface GlyphStyle { fill: FeltKey; back?: FeltKey; st?: Thread; /** 绳边（福字那种） */ rope?: boolean; /** 加粗、底布外扩、针脚内缩，单位 em */ grow?: number; pad?: number; inset?: number }
export const GS: Record<string, GlyphStyle> = {
  red: { fill: 'red', back: 'cream', st: 'g', grow: 0.026, pad: 0.085, inset: 0.036 },
  gold: { fill: 'gold', back: 'red', st: 'g', rope: true, grow: 0.022, pad: 0.08, inset: 0.006 },
  orange: { fill: 'orange', back: 'cream', st: 'g', rope: true, grow: 0.024, pad: 0.085, inset: 0.006 },
  cream: { fill: 'cream', back: 'red', st: 'r', grow: 0.026, pad: 0.085, inset: 0.036 },
  blue: { fill: 'blue', back: 'cream', st: 'c', grow: 0.026, pad: 0.085, inset: 0.036 },
  /** 只有字没有底布：缝在已有的布上 */
  goldOn: { fill: 'gold', st: 'g', rope: true, grow: 0.022, inset: 0.006 },
  redRope: { fill: 'red', back: 'cream', st: 'g', rope: true, grow: 0.026, pad: 0.085, inset: 0.006 },
  redOn: { fill: 'red', st: 'g', grow: 0.026, inset: 0.036 },
  creamOn: { fill: 'cream', st: 'r', grow: 0.024, inset: 0.034 },
};
/** 一层布：画布，和它相对字身左上角的位置、大小（css px） */
export interface Lay { cv: HTMLCanvasElement; x: number; y: number; w: number; h: number }
export interface Glyph { back: Lay | null; front: Lay; /** 字宽 */ adv: number; /** 字模库里留着的，别人用完别扔 */ kept: boolean }
/** 用完的画布当场清空，占的显存马上还掉：等着垃圾回收的话，苹果手机上和小游戏里会越攒越多 */
export const toss = (...l: (HTMLCanvasElement | null | undefined)[]) => { for (const c of l) if (c) c.width = c.height = 0; };
const scrap = (g: Glyph) => toss(g.back?.cv, g.front.cv);
const glyphs = new Map<string, Glyph>(), meas = document.createElement('canvas').getContext('2d')!, pen = document.createElement('canvas');
export const FONT_T = 'KuaiLe,"PingFang SC","Microsoft YaHei",sans-serif', FONT_B = 'WenKai,"PingFang SC","Microsoft YaHei",sans-serif';
/** 界面整体缩放（虚拟像素 → css 像素），画布按最终像素做 */
export const view = { s: 1 };
const WX_ANDROID = typeof navigator !== 'undefined' && /WeChatMiniGame android/i.test(navigator.userAgent);
export const dpr = () => Math.min(WX_ANDROID ? 1.5 : 2.5, Math.max(1, (window.devicePixelRatio || 1) * view.s));
export const mk = (w: number, h: number, px: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * px)); c.height = Math.max(1, Math.ceil(h * px)); return c; };
/** 会蹦的大字只露脸一秒，像素密度封顶（一个字高不过 170 像素左右），省内存也省时间 */
export const gpx = (size: number) => Math.min(dpr(), Math.max(1.5, 170 / size));
const fontT = (size: number) => `${size}px ${FONT_T}`, gkey = (t: string, size: number, style: string, px: number) => `${t}|${size}|${style}|${px}`;
/** 一行字有多宽（css px），不用真的压出来 */
export const lineW = (t: string, size: number, gap = 0) => { meas.font = fontT(Math.round(size)); return [...t].reduce((a, c) => a + meas.measureText(c).width + gap, -gap); };
/** 一个字做成毛毡：back 是底布层，front 是字层，分开放才能一排字共用底布。keep 的留着下次用 */
export function glyph(text: string, size: number, style: string, px = gpx(size), keep = true): Glyph {
  size = Math.round(size); const key = gkey(text, size, style, px), hit = glyphs.get(key); if (hit) return hit;
  const S = GS[style], pad = (S.pad ?? 0) * size, g0 = (S.grow ?? 0) * size, by = size * 0.93, seed = (text.charCodeAt(0) % 97) + 1, th = Math.max(2.5, size * 0.045), fz = Math.max(0.9, Math.min(2.6, size * 0.02)); meas.font = fontT(size); const M = meas.measureText(text), adv = M.width;
  // 墨迹有多大就算多大：距离场只比底布宽出一圈，影子再往外的部分由着色器顺着推
  const x0 = Math.floor(-M.actualBoundingBoxLeft), y0 = Math.floor(by - M.actualBoundingBoxAscent), x1 = Math.ceil(Math.max(x0 + 1, M.actualBoundingBoxRight)), y1 = Math.ceil(Math.max(y0 + 1, by + M.actualBoundingBoxDescent)), e = Math.ceil(pad + g0 + 2.5), q = Math.min(px, Math.max(0.75, (keep ? 104 : 150) / size)), fw = Math.ceil((x1 - x0 + e * 2) * q), fh = Math.ceil((y1 - y0 + e * 2) * q);
  if (pen.width < fw || pen.height < fh) { pen.width = Math.max(pen.width, fw); pen.height = Math.max(pen.height, fh); } const rc = pen.getContext('2d', { willReadFrequently: true })!; rc.setTransform(1, 0, 0, 1, 0, 0); rc.clearRect(0, 0, pen.width, pen.height); /* 整块都擦：小游戏里只有整块干净的画布，才能不经过显卡直接读回来 */ rc.setTransform(q, 0, 0, q, (e - x0) * q, (e - y0) * q); rc.font = fontT(size); rc.textBaseline = 'alphabetic'; rc.fillText(text, 0, by);
  const F = fieldOf(pen, q, fw, fh); let ink = 0; for (let i = 0; i < F.d.length; i++) if (F.d[i] < 0) ink++; const cov = ink / (q * q) / (adv * size), grow = g0 * (1 - 0.75 * Math.min(1, Math.max(0, (cov - 0.36) / 0.14)));
  // 每层画布裁到毛边和影子够得着的地方
  const lay = (out: number, fuzz: number, dy: number, blur: number): Lay => { const hair = fuzz * 2.2 + 1, b = blur * 0.85, sx = Math.ceil(out + Math.max(hair, b)), top = Math.ceil(out + Math.max(hair, b - dy)), bot = Math.ceil(out + Math.max(hair, b + dy)), cv = mk(x1 - x0 + sx * 2, y1 - y0 + top + bot, px); return { cv, x: x0 - sx, y: y0 - top, w: cv.width / px, h: cv.height / px }; };
  const bs = Math.max(6, size * 0.1), fs = Math.max(2, size * 0.035), back = S.back ? lay(grow + pad, fz, size * 0.05, bs) : null, front = lay(grow, fz * 0.9, size * 0.018, fs), fc = front.cv.getContext('2d')!;
  if (press.init()) {
    const tex = press.tex(F.d, F.w, F.h), shape = (l: Lay): Shape => ({ k: 'sdf', x: x0 - e - l.x, y: y0 - e - l.y, w: F.w / q, h: F.h / q, tex });
    if (back) press.print(back.cv.getContext('2d')!, back.w, back.h, px, [{ shape: shape(back), felt: S.back!, grow: grow + pad, th: th * 0.9, fuzz: fz, wob: 1.4, sh: [0, size * 0.05, bs, 0.55], sh2: [2.5, 0.5], seed: seed + 5 }]);
    press.print(fc, front.w, front.h, px, [{ shape: shape(front), felt: S.fill, grow, th, fuzz: fz * 0.9, wob: 0.8, sh: [0, size * 0.018, fs, 0.6], sh2: [1.6, 0.55], seed }]); press.free(tex);
  } else for (const [l, col, lw] of [[back, S.back, (grow + pad) * 2], [front, S.fill, grow * 2]] as const) if (l && col) { const x = l.cv.getContext('2d')!; x.setTransform(px, 0, 0, px, -l.x * px, -l.y * px); x.font = fontT(size); x.lineJoin = 'round'; x.lineWidth = lw; x.strokeStyle = x.fillStyle = feltColor(col); x.strokeText(text, 0, by); x.fillText(text, 0, by); }
  if (S.st && size >= 26) { const len = S.rope ? Math.max(5, size * 0.066) : Math.max(4.6, size * 0.062), sw = S.rope ? Math.max(2, size * 0.026) : Math.max(1.7, size * 0.021); fc.setTransform(px, 0, 0, px, (x0 - e - front.x) * px, (y0 - e - front.y) * px); for (const l of contours(F, grow - (S.inset ?? 0.036) * size - (S.rope ? sw * 0.2 : 0))) if (S.rope || area(l) < -size * size * 0.004) sew(fc, l, { in: 0, c: S.st, len, gap: len * 0.8, w: sw, rope: S.rope }, true, seed); }
  const g = { back, front, adv, kept: keep }; if (keep) glyphs.set(key, g); return g;
}
/** 这个字压过没有 */
export const has = (text: string, size: number, style: string, px = gpx(size)) => glyphs.has(gkey(text, Math.round(size), style, px));
/** 只留下货单里的字，其余的扔掉 */
export const trim = (list: [string, number, string][]) => { const s = new Set(list.map(([t, z, y]) => gkey(t, Math.round(z), y, gpx(z)))); for (const [k, g] of glyphs) if (!s.has(k)) { scrap(g); glyphs.delete(k); } };
/** 整行毛毡字画到一块画布上（底布先画，字后画）。给了 px 的是长期挂着的字，画完就不留字模 */
export function word(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, style: string, gap = 0, px = 0): number {
  const one = new Map<string, Glyph>(), gs = [...text].map((c) => { let g = one.get(c); if (!g) one.set(c, (g = glyph(c, size, style, px || gpx(size), !px))); return g; }); for (const f of ['back', 'front'] as const) { let X = x; for (const g of gs) { const l = g[f]; if (l) ctx.drawImage(l.cv, X + l.x, y + l.y, l.w, l.h); X += g.adv + gap; } } for (const g of one.values()) if (!g.kept) scrap(g); return gs.reduce((a, g) => a + g.adv + gap, -gap);
}
export const clearGlyphs = () => { for (const g of glyphs.values()) scrap(g); glyphs.clear(); };

/* ================= 毛线 ================= */
const YP = 120, YH = 46, YD = 31; // 毛线贴图：周期、高度、线径（纹素）
/** 沿折线铺一根三股毛线（一片片贴图）。w 是线径，可以按弧长比例变化；s0 是起点的弧长，分段画时接得上 */
export function yarn(ctx: CanvasRenderingContext2D, p: ArrayLike<number>, w: number | ((t: number) => number), o: { sh?: number; total?: number; s0?: number; cap?: boolean } = {}): number {
  const n = p.length / 2, W = typeof w === 'number' ? () => w : w; if (n < 2) return 0; let T = 0; for (let i = 1; i < n; i++) T += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); const s0 = o.s0 ?? 0, tot = o.total ?? T, r = EMB.s.yarn, img = press.emb, sh = o.sh ?? 0.45;
  const line = (col: string, k: number, dy: number) => { ctx.strokeStyle = col; ctx.lineCap = o.cap === false ? 'butt' : 'round'; ctx.lineJoin = 'round'; if (typeof w === 'number') { ctx.lineWidth = w * k; ctx.beginPath(); ctx.moveTo(p[0], p[1] + dy * w); for (let i = 1; i < n; i++) ctx.lineTo(p[i * 2], p[i * 2 + 1] + dy * w); ctx.stroke(); } else { let s = s0; for (let i = 1; i < n; i++) { const ww = W(s / tot); ctx.lineWidth = ww * k; ctx.beginPath(); ctx.moveTo(p[i * 2 - 2], p[i * 2 - 1] + dy * ww); ctx.lineTo(p[i * 2], p[i * 2 + 1] + dy * ww); ctx.stroke(); s += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); } } };
  if (sh) { line(`rgba(4,5,22,${sh * 0.4})`, 1.7, 0.5); line(`rgba(4,5,22,${sh})`, 1.15, 0.22); } line('rgb(150,16,26)', 0.86, 0); if (!img) return s0 + T;
  let s = s0; ctx.save(); const base = ctx.getTransform();
  for (let i = 1; i < n; i++) {
    const x0 = p[i * 2 - 2], y0 = p[i * 2 - 1], dx = p[i * 2] - x0, dy = p[i * 2 + 1] - y0, l = Math.hypot(dx, dy); if (l < 1e-4) continue; const c = dx / l, q = dy / l, ww = W(s / tot), k = ww / YD, m = Math.max(1, Math.ceil(l / Math.max(1.5, ww * 0.5))), st = l / m;
    ctx.setTransform(base.a * c + base.c * q, base.b * c + base.d * q, -base.a * q + base.c * c, -base.b * q + base.d * c, base.a * x0 + base.c * y0 + base.e, base.b * x0 + base.d * y0 + base.f);
    for (let j = 0; j < m; j++) { const sx = ((s + j * st) / k) % YP, sw = Math.min(st / k + 1.2, YP + 9 - sx); ctx.drawImage(img, r[0] + sx, r[1], Math.max(0.5, sw), YH, j * st - 0.25, -YH * k / 2, sw * k + 0.25, YH * k); }
    s += l;
  }
  ctx.restore(); return s;
}

/* ================= 图集取图 ================= */
export function sprite(ctx: CanvasRenderingContext2D, img: CanvasImageSource | null, A: Atlas, name: string, x: number, y: number, w: number, o: { flip?: boolean; vflip?: boolean; rot?: number; a?: number; sh?: number } = {}): number {
  const r = A.s[name], h = (w * r[3]) / r[2]; if (!img) return h; ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(o.rot ?? 0); ctx.scale(o.flip ? -1 : 1, o.vflip ? -1 : 1); if (o.a !== undefined) ctx.globalAlpha *= o.a; if (o.sh !== 0) { const t = ctx.getTransform(), k = Math.hypot(t.a, t.b); ctx.shadowColor = `rgba(24,4,14,${o.sh ?? 0.55})`; ctx.shadowBlur = 3 * k; ctx.shadowOffsetY = 1.6 * k; }
  ctx.drawImage(img, r[0] + 0.5, r[1] + 0.5, r[2] - 1, r[3] - 1, -w / 2, -h / 2, w, h); ctx.restore(); return h;
}

/* ================= 贴在 DOM 元素背后的布片 ================= */
export interface Orn { n: string; /** 0~1 锚点，或负数/像素偏移 */ x: number; y: number; w: number; dx?: number; dy?: number; flip?: boolean; vflip?: boolean; rot?: number; a?: number }
export interface PatchSpec {
  felt: FeltKey; r?: number; rot?: number; /** 底下再垫一层布：颜色、多出来多少 */ back?: [FeltKey, number]; st?: Stitch | Stitch[]; orn?: Orn[] | ((w: number, h: number) => Orn[]); th?: number; fuzz?: number; wob?: number;
  sh?: [number, number, number, number]; sink?: [number, number, number, number]; seed?: number; tint?: RGB; body?: number;
  /** 自定义轮廓：在 w*h 的画布上填出形状（比如燕尾布条） */ path?: (c: CanvasRenderingContext2D, w: number, h: number) => void;
  /** 缝完之后再往上画点什么 */ over?: (c: CanvasRenderingContext2D, w: number, h: number) => void; inset?: number;
  /** 收起来也留着图，再弹出来不用重压 */ keep?: boolean;
}
/** 尺寸或像素密度变了会自己重画的东西：布片、毛毡字标题 */
export interface Inked { draw(): void }
const RO = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((es) => { for (const e of es) Ink.of.get(e.target)?.draw(); });
export const Ink = {
  of: new WeakMap<Element, Inked>(), all: new Set<Inked>(), /** 底纹、针脚、字体每到一样就加一，旧图作废 */ ver: 0, /** 窗口还在拖：旧图先拉伸着用，停下来再重压 */ hold: false,
  add(el: Element, i: Inked) { Ink.of.set(el, i); Ink.all.add(i); RO?.observe(el); }, drop(el: Element, i: Inked) { RO?.unobserve(el); Ink.all.delete(i); },
  /** 素材变了，全部重压 */ renew() { Ink.ver++; for (const i of Ink.all) i.draw(); },
  /** 像素密度变了：不一样的才重压，一帧压几毫秒 */ refresh(ms = 7) { const q = [...Ink.all], my = ++turn, go = () => { if (my !== turn || Ink.hold) return; const t = performance.now(); while (q.length && performance.now() - t < ms) q.shift()!.draw(); if (q.length) requestAnimationFrame(go); }; go(); },
}; let turn = 0;
export class Patch implements Inked {
  cv = document.createElement('canvas'); private key = ''; M: number; private m = 0;
  constructor(public el: HTMLElement, public spec: PatchSpec) {
    this.M = spec.sh ? Math.ceil(Math.abs(spec.sh[1]) + spec.sh[2] * 1.05 + 4 + (spec.back?.[1] ?? 0)) : 22 + (spec.back?.[1] ?? 0); this.cv.className = 'fl'; this.cv.setAttribute('aria-hidden', 'true'); el.classList.add('has-fl'); el.prepend(this.cv); Ink.add(el, this);
    this.cv.addEventListener('contextrestored', () => { this.key = ''; this.draw(); });
  }
  static get all() { return Ink.all; }
  set(s: Partial<PatchSpec>) { Object.assign(this.spec, s); this.key = ''; this.draw(); }
  drop() { Ink.drop(this.el, this); this.cv.remove(); toss(this.cv); }
  draw() {
    const w = this.el.offsetWidth, h = this.el.offsetHeight; if (!w || !h) { if (this.cv.width > 1 && !this.spec.keep) { this.cv.width = this.cv.height = 1; this.key = ''; } return; }
    const big = w * h > 260000, px = big ? Math.min(2, dpr()) : dpr(), key = w + 'x' + h + '@' + px + '#' + Ink.ver; if (key === this.key) return;
    if (Ink.hold && this.key) { const s = this.cv.style; this.key = '?'; s.width = w + this.m * 2 + 'px'; s.height = h + this.m * 2 + 'px'; return; } this.key = key;
    const S = this.spec, sn = Math.abs(Math.sin(S.rot ?? 0)), cs = Math.abs(Math.cos(S.rot ?? 0)), M = this.M + Math.ceil(Math.max(0, (w * cs + h * sn - w) / 2, (w * sn + h * cs - h) / 2)), W = w + M * 2, H = h + M * 2, cv = this.cv; this.m = M; cv.width = Math.ceil(W * px); cv.height = Math.ceil(H * px); cv.style.cssText = `left:${-M}px;top:${-M}px;width:${cv.width / px}px;height:${cv.height / px}px`;
    const c = cv.getContext('2d')!, r = S.r ?? 14, i = S.inset ?? 0, seed = S.seed ?? ((w * 13 + h * 7) % 61) + 1; let shape: Shape = { k: 'box', x: M + i, y: M + i, w: w - i * 2, h: h - i * 2, r, rot: S.rot }, F: Field | null = null, tex: WebGLTexture | null = null;
    if (S.path) { const q = Math.min(px, W * H > 60000 ? 0.9 : 1.5), t = mk(W, H, q), tc = t.getContext('2d', { willReadFrequently: true })!; tc.scale(q, q); tc.translate(M, M); S.path(tc, w, h); F = fieldOf(t, q); toss(t); if (press.init()) { tex = press.tex(F.d, F.w, F.h); shape = { k: 'sdf', x: 0, y: 0, w: F.w / q, h: F.h / q, tex }; } }
    const sh = S.sh ?? [0, 5, 13, 0.5], L: Layer[] = []; if (S.back) L.push({ shape, felt: S.back[0], grow: S.back[1], th: 3.4, fuzz: S.fuzz ?? 2.4, wob: (S.wob ?? 2.2) * 1.3, sh, sh2: [2.4, 0.45], seed: seed + 9 });
    L.push({ shape, felt: S.felt, tint: S.tint, th: S.th ?? 4.5, fuzz: S.fuzz ?? 2.4, wob: S.wob ?? 2.2, sh: S.back ? [0, 1.6, 4, 0.5] : sh, sh2: [2, 0.5], sink: S.sink, seed, body: S.body }); press.print(c, W, H, px, L); if (tex) press.free(tex);
    c.save(); c.scale(px, px); for (const s of S.st ? (Array.isArray(S.st) ? S.st : [S.st]) : []) { if (F) for (const l of contours(F, -s.in)) sew(c, l, s, true, seed); else { const k = i + s.in; sew(c, boxPath(M + k, M + k, w - k * 2, h - k * 2, Math.max(2, r - s.in), S.rot), s, true, seed); } }
    c.translate(M, M); for (const o of typeof S.orn === 'function' ? S.orn(w, h) : S.orn ?? []) { const a = EMB.s[o.n], hh = (o.w * a[3]) / a[2]; sprite(c, press.emb, EMB, o.n, o.x * w - o.w * o.x + (o.dx ?? 0), o.y * h - hh * o.y + (o.dy ?? 0), o.w, o); } S.over?.(c, w, h); c.restore();
  }
}
/** 给元素垫一块毛毡 */
export const felt = (el: HTMLElement, s: PatchSpec) => new Patch(el, s);
const flatKey = (e: HTMLElement) => [dpr(), Ink.ver, e.closest('.yy')?.className].join('|');
/** 藏着的东西也先压好：悄悄摊开（看不见）压一遍再收起来，真亮相时就是现成的。给 Stock 当一件活 */
export const flat = (e: HTMLElement) => ({
  big: true,
  done: () => e.dataset.flat === flatKey(e),
  run: () => { e.dataset.flat = flatKey(e); const up: HTMLElement[] = []; for (let p: HTMLElement | null = e; p && !p.classList.contains('yy'); p = p.parentElement) if (getComputedStyle(p).display === 'none') up.push(p); for (const p of up) p.classList.add('on'); for (const x of [e, ...e.querySelectorAll('*')]) Ink.of.get(x)?.draw(); for (const p of up) p.classList.remove('on'); },
});
