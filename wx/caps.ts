/** 开局真画一笔，看这台手机的显卡到底行不行。
 *  带小数的画布（RGBA16F）和多重采样，微信没有保证每台都有，问它支不支持也不一定答得准，所以照游戏真正的用法画一遍再读回来 */
import * as THREE from 'three';
import { Pass } from '../src/render/post';

export interface Caps { /** 能存比 1 亮的颜色 */ half: boolean; /** 多重采样最多几倍，0 = 不能用 */ msaa: number }
const near = (a: number, b: number) => Math.abs(a - b) < 14;

function trial(r: THREE.WebGLRenderer, half: boolean, samples: number): boolean {
  const gl = r.getContext() as WebGL2RenderingContext, W = 16, dt = new THREE.DepthTexture(W, W, THREE.UnsignedIntType); dt.format = THREE.DepthFormat; dt.minFilter = dt.magFilter = THREE.NearestFilter;
  const a = new THREE.WebGLRenderTarget(W, W, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, depthTexture: dt, samples, generateMipmaps: false }), b = new THREE.WebGLRenderTarget(W, W, { depthBuffer: false });
  const one = new Pass('void main(){ if(u.x>.5) discard; o=vec4(4.,.5,2.,1.); gl_FragDepth=.25; }', {}, { depthTest: true, depthWrite: true }), two = new Pass('uniform sampler2D t; uniform highp sampler2D z; void main(){ vec3 c=texture(t,u).rgb; o=vec4(c/8.,texture(z,u).r); }', { t: { value: a.texture }, z: { value: dt } }); let ok = false;
  try {
    while (gl.getError()) { /* 先清空旧账 */ } r.setRenderTarget(a); r.setClearColor(0, 1); r.clear(true, true, false); one.draw(r, a); r.setRenderTarget(a); const whole = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; two.draw(r, b);
    const p = new Uint8Array(W * W * 4); r.readRenderTargetPixels(b, 0, 0, W, W, p); const at = (x: number) => p.subarray((8 * W + x) * 4, (8 * W + x) * 4 + 4), L = at(3), R = at(12), k = half ? 1 : 0;
    ok = whole && near(L[0], k ? 128 : 32) && near(L[1], 16) && near(L[2], k ? 64 : 32) && near(L[3], 64) && near(R[0], 0) && R[3] > 240; if (!ok) console.warn('显卡试画没对上', half, samples, whole, [...L], [...R]);
  } catch (e) { console.warn('显卡试画出错', half, samples, e); }
  r.setRenderTarget(null); a.dispose(); dt.dispose(); b.dispose(); one.m.dispose(); two.m.dispose(); while (gl.getError()) { /* 试出来的错不算 */ } return ok;
}

/** 试一遍，再盯着往后建的每张画布：要得过分的，用之前先改小。most：多重采样最多要几倍；half = false：带小数的画布试都不试，直接不用 */
export function tame(r: THREE.WebGLRenderer, most: number, half = true): Caps {
  const c: Caps = { half: true, msaa: most }; c.half = half && trial(r, true, 0); while (c.msaa > 0 && !trial(r, c.half, c.msaa)) c.msaa = c.msaa > 2 ? 2 : 0;
  if (c.half && c.msaa >= 4) return c; const T = r as unknown as { setRenderTarget: (...a: unknown[]) => void }, old = T.setRenderTarget, seen = new WeakSet<object>();
  T.setRenderTarget = (...a) => { const t = a[0] as THREE.WebGLRenderTarget | null; if (t && !seen.has(t)) { seen.add(t); if (!c.half && t.texture.type === THREE.HalfFloatType) t.texture.type = THREE.UnsignedByteType; if (t.samples > c.msaa) t.samples = c.msaa; } old.apply(r, a); }; return c;
}
