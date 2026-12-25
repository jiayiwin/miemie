/** src/render/assets.ts 的小游戏版：文件从包里读，数据是二进制，贴图数组让显卡自己铺 */
import * as THREE from 'three';
import { Assets as Web, unsqueeze, type Mesh, type Pack, type Progress } from '../src/render/assets';
import { Hero } from '../src/render/hero';
import { step } from './box';
import { leave } from './dom/gpu';
import { bytes, drop, image, text, unpack, type Pic } from './files';
import { mode } from './mode';
export { b64, readJSON } from '../src/render/assets';
export type { Pack, Progress, PropMeta, TypeGeo } from '../src/render/assets';
/** 共用代码里要“文件”的地方（icons.webp）：小游戏里图片按名字读，这里给个名字就行。包里没有 webp，都换成了 png */
export const getFile = (name: string): Promise<Blob> => Promise.resolve({ name: name.replace(/\.webp$/, '.png') } as unknown as Blob);

/* 微信的包只收 jpg、png，jpg 又没有透明度：物件贴图的发光强弱、小羊身上哪儿毛茸茸，本来都存在透明度里，现在各自单放一张灰度图，进显存的时候再合回去 */

const VS = `#version 300 es
out vec2 v; uniform vec4 r; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); v=r.xy+p*r.zw; gl_Position=vec4(p*2.-1.,0.,1.); }`, FS = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D t,a; uniform vec4 r,g; out vec4 o; void main(){ o=vec4(texture(t,v).rgb,g.z>0.?texture(a,g.xy+(v-r.xy)/r.zw*g.zw).r:1.); }`;
/** 让出一帧：上一步的垃圾有机会收，载入页也动得起来 */
const rest = () => new Promise<void>((f) => { requestAnimationFrame(() => f()); });
/** 传进显存以后，内存里解开的那份就放掉（一张 2048 的要十六兆），但要隔两帧：微信要是在另一个线程上慢一步才去读，当场清空，它读到的就是还回去的内存，整个微信都会被带崩。先放掉再解下一张，内存不会冒尖 */
const free = async (im: Pic) => { await rest(); await rest(); drop(im); };
/** 当场传，不等 three 用到它的那一刻 */
const sent = (r: THREE.WebGLRenderer, t: THREE.Texture, im: Pic) => { r.initTexture(t); t.image = null; return free(im); };
type Page = { tex: [number, number, number, number]; glow?: [number, number, number]; layer: number };

export class Assets extends Web {
  /** 一样一样来：读一个、解一个、传进显存、放掉，再碰下一个。同时解开的话，光图片就要多占上百兆，正好跟网格、着色器挤在同一刻 */
  override async load(S: number, on: Progress) {
    const all = 17.4; let got = 0; const tick = (w: number) => { got += w; on(Math.min(0.97, got / all)); return rest(); };
    step('读网格'); this.pack = JSON.parse(await text('props.json')) as Pack; await tick(0.2);
    { const m = unpack(await bytes('mesh.br')); await tick(2); this.build(unsqueeze({ verts: m.head.verts, indices: m.head.indices, ...m.part } as unknown as Mesh, this.pack)); } await tick(2);
    this.pts = unpack(await bytes('points.br')).part.xyzrgb.slice(); await tick(1);
    step('铺物件贴图'); const A = (this.atlas = new THREE.DataArrayTexture(null as unknown as Uint8Array<ArrayBuffer>, S, S, this.pack.layers));
    A.format = THREE.RGBAFormat; A.type = THREE.UnsignedByteType; A.colorSpace = THREE.SRGBColorSpace; A.generateMipmaps = true; A.minFilter = THREE.LinearMipmapLinearFilter; A.magFilter = THREE.LinearFilter; A.wrapS = A.wrapT = THREE.ClampToEdgeWrapping; A.anisotropy = 4;
    A.source.dataReady = false; A.needsUpdate = true; this.r.initTexture(A);
    const paint = this.painter(A, S), glow = await image('glow.jpg'); paint.glow(glow); await free(glow); for (let i = 0; i < this.pack.pages.length; i++) { const p = await image(`tex${i}.jpg`); paint.page(p, i); await free(p); await tick(i < 2 ? 1.4 : 1.8); } paint.done(); await rest();
    step('铺桌布和地面'); for (const n of ['cloth', 'snow', 'brick', 'slab', 'wool']) {
      try {
        const im = await image(n + '.jpg'), t = new THREE.Texture(im); t.colorSpace = n === 'wool' ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = n === 'cloth' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = mode.pic > 1 ? 8 : 4; t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; await sent(this.r, t, im); this.tex[n] = t;
      } catch (e) { console.warn(e); /* 缺图时用纯色代替 */ } await tick(0.8);
    }
    if (!this.tex.wool) { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; this.tex.wool = t; }
    on(1);
  }
  /** 一整页贴图先传成普通纹理，再让显卡一格格缩进纹理数组。
   *  网页版是切成小图直接往数组里传，小游戏的图片对象不一定认这个用法；用 2D 画布切又要把像素读回来，慢，透明度还会乘进颜色里 */
  private painter(A: THREE.DataArrayTexture, S: number) {
    const gl = this.r.getContext() as WebGL2RenderingContext, d = brush(gl), dst = this.glTex(A), GW = this.pack as unknown as { glowPage: [number, number] }; let gt: WebGLTexture | null = null;
    return {
      glow: (im: Pic) => { gt = d.up(im, false); },
      page: (im: Pic, page: number) => {
        const t = d.up(im, true); d.begin(S, S, t, gt); const [W, H] = this.pack.pages[page], [gw, gh] = GW.glowPage;
        for (const m of this.pack.types as unknown as Page[]) { if (m.tex[0] !== page) continue; const [, x, y, n] = m.tex, g = m.glow; gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, dst, 0, m.layer); d.draw([x / W, y / H, n / W, n / H], g ? [g[0] / gw, g[1] / gh, g[2] / gw, g[2] / gh] : [0, 0, 0, 0]); }
        d.end(); gl.deleteTexture(t);
      },
      done: () => { gl.deleteTexture(gt); d.free(); this.r.resetState(); this.r.state.bindTexture(gl.TEXTURE_2D_ARRAY, dst); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); this.r.state.unbindTexture(); },
    };
  }
}

/** 往贴图上画贴图的小工具，只用来搬素材：不经过 three，用完叫它 resetState。载入页同时还在画，动手前先让界面把显卡的状态还回来 */
function brush(gl: WebGL2RenderingContext) {
  const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); return x; }, pr = gl.createProgram()!; gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('贴图着色器没编过：' + gl.getProgramInfoLog(pr));
  const fb = gl.createFramebuffer(), va = gl.createVertexArray(), [ur, ug, ut, ua] = ['r', 'g', 't', 'a'].map((n) => gl.getUniformLocation(pr, n));
  return {
    up(im: Pic, srgb: boolean) {
      leave(); const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, 0], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_SKIP_PIXELS, 0], [gl.UNPACK_SKIP_ROWS, 0]]) gl.pixelStorei(k, v); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t;
    },
    begin(w: number, h: number, t: WebGLTexture | null, a: WebGLTexture | null) {
      leave(); gl.useProgram(pr); gl.uniform1i(ut, 0); gl.uniform1i(ua, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, a); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.bindVertexArray(va); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(c); gl.colorMask(true, true, true, true);
    },
    draw(r: number[], g: number[]) { gl.uniform4fv(ur, r); gl.uniform4fv(ug, g); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    end() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); }, fb, free() { gl.deleteFramebuffer(fb); gl.deleteVertexArray(va); gl.deleteProgram(pr); },
  };
}

/** 小羊：贴图照常交给 three 传，再把“毛茸程度”补画进透明度 */
export async function loadHero(r: THREE.WebGLRenderer): Promise<Hero> {
  step('装小羊'); const b = await bytes('hero.br'), c = await image('hero.jpg'), n = await image('hero.n.jpg'), m = unpack(b), hero = new Hero(m.head as never, m.part.mesh.slice().buffer, c as unknown as ImageBitmap, n as unknown as ImageBitmap), u = (hero as unknown as { u: Record<string, THREE.IUniform<THREE.Texture>> }).u, map = u.uMap.value, w = c.width, h = c.height;
  await sent(r, map, c); await sent(r, u.uNrm.value, n); await rest(); const a = await image('hero.a.jpg'), gl = r.getContext() as WebGL2RenderingContext, id = (r.properties.get(map) as { __webglTexture: WebGLTexture }).__webglTexture, d = brush(gl), t = d.up(a, false);
  d.begin(w, h, null, t); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, id, 0); gl.colorMask(false, false, false, true); d.draw([0, 0, 1, 1], [0, 0, 1, 1]); gl.colorMask(true, true, true, true); d.end(); d.free(); gl.deleteTexture(t); r.resetState(); r.state.bindTexture(gl.TEXTURE_2D, id); gl.generateMipmap(gl.TEXTURE_2D); r.state.unbindTexture(); await free(a); return hero;
}
