/** 合圈的那一下：圈里亮一片，金圈往球身上收。只有两个网格、一个着色器，不用贴图 */
import * as THREE from 'three';
import { HEAD } from './shared';
const MAX = 72;
interface One { m: THREE.Mesh; g: THREE.BufferGeometry; a: THREE.BufferAttribute; x: THREE.BufferAttribute; u: { uC: { value: THREE.Vector4 }; uK: { value: number } } }
export class Lasso {
  group = new THREE.Group(); private L: One[] = []; private n = 0;
  constructor() {
    for (let i = 0; i < 2; i++) {
      const g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(new Float32Array(MAX * 12), 4), x = new THREE.BufferAttribute(new Uint16Array(MAX * 9), 1); a.setUsage(THREE.DynamicDrawUsage); x.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', a); g.setIndex(x); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      const u = { uC: { value: new THREE.Vector4(0, 0, 0, 1) }, uK: { value: 1 } }, m = new THREE.Mesh(g, new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        // position.w：0 是圈里那一片，1、2 是圈边的里外两沿
        vertexShader: `${HEAD} uniform mat4 viewMatrix,projectionMatrix; uniform vec4 uC; uniform float uK; in vec4 position; out float vS; out float vD;
          void main(){ float e=smoothstep(.22,1.,uK); e*=e; vec3 p=position.xyz; vD=length(p.xz-uC.xz)/uC.w; p.xz=mix(p.xz,uC.xz,e*.97); p.y=mix(p.y,uC.y,e*.6)+uC.w*.03; vS=position.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
        fragmentShader: `${HEAD} uniform float uK; in float vS; in float vD; layout(location=0) out vec4 o;
          void main(){ float out1=1.-smoothstep(.78,1.,uK); vec3 c;
            if(vS>.5){ float x=(vS-1.5)*2.; c=mix(vec3(6.5,2.7,.45),vec3(3.6,1.05,.2),uK)*exp(-x*x*3.2)*out1; }
            else { float wave=pow(.5+.5*sin(vD*2.2+uK*24.),4.); c=vec3(1.5,.6,.15)*(exp(-uK*6.)*.62+wave*.26*(1.-uK)+.06)*out1; }
            o=vec4(c,0.); }` }));
      m.frustumCulled = false; m.renderOrder = 14; m.visible = false; this.group.add(m); this.L.push({ m, g, a, x, u });
    }
  }
  /** poly 是 x,z 一对一对，ys 是每点的高低；R 球半径 */
  fire(poly: number[], ys: number[], R: number) {
    const q = this.L[(this.n = (this.n + 1) % this.L.length)], N0 = ys.length, st = Math.max(1, Math.ceil(N0 / MAX)), P: THREE.Vector2[] = [], Y: number[] = []; for (let i = 0; i < N0; i += st) { P.push(new THREE.Vector2(poly[i * 2], poly[i * 2 + 1])); Y.push(ys[i]); } const N = P.length; if (N < 6) return;
    const A = q.a.array as Float32Array, X = q.x.array as Uint16Array, w = R * 0.15; for (let i = 0; i < N; i++) { const p = P[i], a = P[(i + N - 1) % N], b = P[(i + 1) % N], dx = b.x - a.x, dz = b.y - a.y, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w; for (let k = 0; k < 3; k++) { const o = (i * 3 + k) * 4, s = k === 1 ? -1 : k === 2 ? 1 : 0; A[o] = p.x + nx * s; A[o + 1] = Y[i]; A[o + 2] = p.y + nz * s; A[o + 3] = k; } }
    let c = 0; for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(P, [])) { X[c++] = i * 3; X[c++] = j * 3; X[c++] = k * 3; } for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = i * 3 + 1, b = j * 3 + 1; X[c++] = a; X[c++] = a + 1; X[c++] = b; X[c++] = a + 1; X[c++] = b + 1; X[c++] = b; }
    q.a.needsUpdate = q.x.needsUpdate = true; q.g.setDrawRange(0, c); q.u.uK.value = 0; q.m.visible = true;
  }
  update(dt: number, x: number, y: number, z: number, R: number) { for (const q of this.L) { if (!q.m.visible) continue; q.u.uK.value += dt / 0.95; q.u.uC.value.set(x, y, z, R); if (q.u.uK.value >= 1) q.m.visible = false; } }
  clear() { for (const q of this.L) { q.u.uK.value = 1; q.m.visible = false; } }
}
