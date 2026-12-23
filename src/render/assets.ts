/** 资源加载：几何包、贴图数组、点云、散图。带进度。
 * 几何和点云写成 JSON（数值是 base64），不用 .bin：有的托管站只把网页常见的格式发给访客 */
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import type { Dims } from '../level/world';
import { CATALOG } from '../level/catalog';
export interface PropMeta { id: string; layer: number; half: [number, number, number]; q: number; l0: number[]; l1: number[]; l2: number[]; tex: [number, number, number, number] }
export interface Pack { types: PropMeta[]; pages: [number, number][]; npts: number; layers: number }
export interface TypeGeo { meta: PropMeta; /** 近、中、远三级 */ lod: [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry] }
const BASE = './data/';
export type Progress = (f: number) => void;

/** 单文件离线版把资源以 base64 塞进 window.__BAANG_FILES */
declare global { interface Window { __BAANG_FILES?: Record<string, string> } }
const MIME: Record<string, string> = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg', json: 'application/json' };
export async function getFile(name: string, on?: (n: number) => void): Promise<Blob> {
  const type = MIME[name.split('.').pop()!] ?? 'application/octet-stream', inl = window.__BAANG_FILES?.[name];
  if (inl) { const s = atob(inl), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); on?.(a.length); return new Blob([a], { type }); }
  let last: unknown;
  for (let t = 0; t < 3; t++) {
    try {
      const r = await fetch(BASE + name); if (!r.ok) throw new Error(name + ' ' + r.status); if (!r.body) return await r.blob();
      const rd = r.body.getReader(), ch: BlobPart[] = []; let got = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value as BlobPart); got += value.length; on?.(value.length); } if (!got) throw new Error(name + ' 空文件'); return new Blob(ch, { type });
    } catch (e) { last = e; await new Promise((f) => setTimeout(f, 400 * (t + 1))); }
  }
  throw last;
}
async function inflate(b: Blob): Promise<Uint8Array> {
  const h = new Uint8Array(await b.slice(0, 2).arrayBuffer()); if (h[0] !== 0x1f || h[1] !== 0x8b) return new Uint8Array(await b.arrayBuffer());
  if (typeof DecompressionStream === 'function') { try { return new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); } catch { /* 用下面的 */ } }
  return gunzipSync(new Uint8Array(await b.arrayBuffer()));
}
/** 读一个 JSON 文件（单文件版里是压过的） */
export const readJSON = async <T>(b: Blob): Promise<T> => JSON.parse(new TextDecoder().decode(await inflate(b))) as T;
export function b64(s: string): Uint8Array<ArrayBuffer> {
  const f = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> }).fromBase64; if (f) return f.call(Uint8Array, s);
  const t = atob(s), n = t.length, a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = t.charCodeAt(i); return a;
}
/** 各字段是 base64；小游戏版直接给字节 */
export type Mesh = { verts: number; indices: number } & Record<'x' | 'y' | 'z' | 'u' | 'v' | 'nx' | 'ny' | 'nz' | 'ao' | 'tri', string | Uint8Array>;
/** 几何包是按字段拆开存差分的（tools/squeeze.py），这里还原成一个顶点 16 字节的样子 */
export function unsqueeze(m: Mesh, pack: Pack): ArrayBuffer {
  const nv = m.verts, ni = m.indices, get = (s: string | Uint8Array, n: number) => { const b = typeof s === 'string' ? b64(s) : s; if (b.length !== n) throw new Error('几何包损坏'); return b; };
  const out = new ArrayBuffer(16 + nv * 16 + ni * 2), s16 = new Int16Array(out, 16, nv * 8), u16 = new Uint16Array(out, 16, nv * 8), s8 = new Int8Array(out, 16, nv * 16), idx = new Uint16Array(out, 16 + nv * 16, ni); new Uint32Array(out, 0, 4).set([0x59414e47, nv, ni, pack.types.length]);
  const wide = (s: string | Uint8Array, a: Int16Array | Uint16Array, c: number, k: number) => { const b = get(s, nv * 2); let v = 0; for (let i = 0; i < nv; i++) { const u = b[i] | (b[nv + i] << 8); v += (u >> 1) ^ -(u & 1); a[i * 8 + c] = v * k; } };
  const thin = (s: string | Uint8Array, c: number) => { const b = get(s, nv); let v = 0; for (let i = 0; i < nv; i++) { const u = b[i]; v += (u >> 1) ^ -(u & 1); s8[i * 16 + c] = c === 11 ? v * 4 + (v >> 3) : v * 4; } };
  wide(m.x, s16, 0, 8); wide(m.y, s16, 1, 8); wide(m.z, s16, 2, 8); wide(m.u, u16, 6, 16); wide(m.v, u16, 7, 16); thin(m.nx, 8); thin(m.ny, 9); thin(m.nz, 10); thin(m.ao, 11); const b = get(m.tri, ni * 2);
  const seen = new Set<number>(); for (const t of pack.types) for (const [, , i0, n] of [t.l0, t.l1, t.l2]) { if (seen.has(i0)) continue; seen.add(i0); let top = 0; for (let i = i0; i < i0 + n; i++) { const v = top - (b[i] | (b[ni + i] << 8)); idx[i] = v; if (v === top) top++; } }
  return out;
}
export class Assets {
  pack!: Pack; dims: Dims = {}; geo: TypeGeo[] = []; atlas!: THREE.DataArrayTexture; pts!: Uint8Array; tex: Record<string, THREE.Texture> = {}; img: Record<string, ImageBitmap> = {};
  constructor(protected r: THREE.WebGLRenderer) {}
  async load(layerSize: number, on: Progress, total = 13.2e6) {
    // 文字格式在路上是压着传的，收到的字节打个折再算进度
    let got = 0; const tick = (n: number) => { got += n; on(Math.min(0.97, got / total)); }, soft = (n: number) => tick(n * 0.45);
    const jb = getFile('props.json', soft), bb = getFile('mesh.json', soft), pb = getFile('points.json', soft);
    const tb = [0, 1, 2, 3].map((i) => getFile(`tex${i}.webp`, tick));
    const misc = ['cloth', 'snow', 'brick', 'slab', 'wool'].map(async (n) => { try { const b = await getFile(`${n}.webp`, tick); this.img[n] = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { /* 缺图时用纯色代替 */ } });
    this.pack = await readJSON<Pack>(await jb); const bin = unsqueeze(await readJSON<Mesh>(await bb), this.pack); this.pts = b64((await readJSON<{ xyzrgb: string }>(await pb)).xyzrgb);
    this.build(bin);
    const S = layerSize, A = (this.atlas = new THREE.DataArrayTexture(null as unknown as Uint8Array<ArrayBuffer>, S, S, this.pack.layers));
    A.format = THREE.RGBAFormat; A.type = THREE.UnsignedByteType; A.colorSpace = THREE.SRGBColorSpace; A.generateMipmaps = true; A.minFilter = THREE.LinearMipmapLinearFilter; A.magFilter = THREE.LinearFilter; A.wrapS = A.wrapT = THREE.ClampToEdgeWrapping; A.anisotropy = 4;
    A.source.dataReady = false; A.needsUpdate = true; this.r.initTexture(A);
    const gl = this.r.getContext() as WebGL2RenderingContext;
    await Promise.all(tb.map(async (p, page) => {
      const full = await createImageBitmap(await p, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      for (const m of this.pack.types) {
        if (m.tex[0] !== page) continue; const [, x, y, s] = m.tex;
        const b = await createImageBitmap(full, x, y, s, s, { resizeWidth: S, resizeHeight: S, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        this.r.state.bindTexture(gl.TEXTURE_2D_ARRAY, this.glTex(A)); this.unpack(gl); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, m.layer, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close();
      }
      full.close();
    }));
    this.r.state.bindTexture(gl.TEXTURE_2D_ARRAY, this.glTex(A)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); this.r.state.unbindTexture();
    await Promise.all(misc);
    for (const n in this.img) { const t = new THREE.Texture(this.img[n] as unknown as HTMLImageElement); t.colorSpace = n === 'wool' ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = n === 'cloth' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = 8; t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; this.tex[n] = t; }
    if (!this.tex.wool) { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; this.tex.wool = t; }
    on(1);
  }
  protected glTex(t: THREE.Texture) { return (this.r.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture; }
  private unpack(gl: WebGL2RenderingContext) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0); }
  protected build(bin: ArrayBuffer) {
    const h = new Uint32Array(bin, 0, 4); if (h[0] !== 0x59414e47) throw new Error('几何包损坏'); const nv = h[1], vb = 16, io = vb + nv * 16;
    const mk = ([vo, n, i0, ni]: number[]) => {
      const p = new Int16Array(n * 4), nr = new Int8Array(n * 4), uv = new Uint16Array(n * 2), s16 = new Int16Array(bin, vb + vo * 16, n * 8), s8 = new Int8Array(bin, vb + vo * 16, n * 16), u16 = new Uint16Array(bin, vb + vo * 16, n * 8);
      for (let i = 0; i < n; i++) { p[i * 4] = s16[i * 8]; p[i * 4 + 1] = s16[i * 8 + 1]; p[i * 4 + 2] = s16[i * 8 + 2]; p[i * 4 + 3] = 32767; for (let k = 0; k < 4; k++) nr[i * 4 + k] = s8[i * 16 + 8 + k]; uv[i * 2] = u16[i * 8 + 6]; uv[i * 2 + 1] = u16[i * 8 + 7]; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(io + i0 * 2, io + (i0 + ni) * 2)), 1)); return g;
    };
    const by = new Map(this.pack.types.map((m) => [m.id, m]));
    this.geo = CATALOG.map((d) => {
      const m = by.get(d.id) ?? { ...this.pack.types[0], id: d.id }; this.dims[d.id] = { hx: m.half[0], hy: m.half[1], hz: m.half[2] };
      const a = mk(m.l0), b = m.l1[0] === m.l0[0] ? a : mk(m.l1), c = m.l2[0] === m.l1[0] ? b : mk(m.l2); return { meta: m, lod: [a, b, c] };
    });
  }
}
