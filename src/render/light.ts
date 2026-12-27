/** 影子和俯视灯光图 */
import * as THREE from 'three';
import { CATALOG } from '../level/catalog';
import { FL_HANG, FL_SUSAN, World } from '../level/world';
import { HEAD, U } from './shared';
import { tune } from './tune';

export class Shadow {
  rt: THREE.WebGLRenderTarget; cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10); ext = 1; private m = new THREE.Matrix4(); /** 不画影子的时候只留一张小的占位，擦一次就不再动它 */ private off: boolean; private clean = false;
  constructor(size = 2048) {
    this.off = size < 1; size = this.off ? 4 : size; U.uShadowOn.value = this.off ? 0 : 1;
    const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    this.rt = new THREE.WebGLRenderTarget(size, size, { format: tune.wide ? THREE.RGBAFormat : THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }); U.uShadow.value = d; U.uShadowTx.value = 1 / size;
  }
  update(x: number, y: number, z: number, R: number, range: number) {
    const e = (this.ext = Math.pow(2, Math.ceil(Math.log2(R * range) * 3) / 3)), c = this.cam, D = U.uKeyDir.value, k = e * 3.2; c.left = c.bottom = -e; c.right = c.top = e; c.near = 0.05 * e; c.far = k * 2.2;
    const up = Math.abs(D.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), rt = new THREE.Vector3().crossVectors(up, D).normalize(), u2 = new THREE.Vector3().crossVectors(D, rt); const tx = (2 * e) / this.rt.width, P = new THREE.Vector3(x, y, z); const a = Math.round(P.dot(rt) / tx) * tx, b = Math.round(P.dot(u2) / tx) * tx, d = P.dot(D);
    P.set(0, 0, 0).addScaledVector(rt, a).addScaledVector(u2, b).addScaledVector(D, d); c.position.copy(P).addScaledVector(D, k); c.up.copy(u2); c.lookAt(P); c.updateMatrixWorld(); c.updateProjectionMatrix(); this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); U.uShadowMat.value.copy(this.m);
  }
  render(r: THREE.WebGLRenderer, scenes: THREE.Scene[]) { if (this.off) { if (this.clean) return; this.clean = true; scenes = []; } r.setRenderTarget(this.rt); r.setClearColor(0xffffff, 1); r.clear(true, true, false); r.sortObjects = false; for (const s of scenes) r.render(s, this.cam); r.sortObjects = true; }
}

/** 把每盏灯的光和每个物件脚下的闭塞泼到俯视图上；物件被滚走就重画 */
export class LampMaps {
  maps: { rt: THREE.WebGLRenderTarget; u: THREE.IUniform; r: THREE.Vector4; dirty: boolean; t: number }[]; private geo: THREE.InstancedBufferGeometry; private buf: Float32Array; private at: THREE.InstancedBufferAttribute; private at2: THREE.InstancedBufferAttribute; private b2: Float32Array; private mesh: THREE.Mesh; private scene = new THREE.Scene(); private cam = new THREE.Camera(); private mat: THREE.RawShaderMaterial; warm = 1;
  constructor(private w: World, q: number) {
    const mk = (a: number, b: number) => new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const s = Math.min(tune.lamp, q > 0 ? 1 : 0.5); this.maps = [[1024 * s, 1024 * s, U.uLmT, U.uLmRT], [1024 * s, 1024 * s, U.uLmA, U.uLmRA], [512 * s, 1024 * s, U.uLmB, U.uLmRB], [1024 * s, 1024 * s, U.uLmC, U.uLmRC]].map(([a, b, u, r]) => { const t = mk(a as number, b as number); (u as THREE.IUniform).value = t.texture; return { rt: t, u: u as THREE.IUniform, r: (r as { value: THREE.Vector4 }).value, dirty: true, t: 0 }; });
    const cap = w.cap * 2; this.buf = new Float32Array(cap * 4); this.b2 = new Float32Array(cap * 4); this.at = new THREE.InstancedBufferAttribute(this.buf, 4); this.at2 = new THREE.InstancedBufferAttribute(this.b2, 4); this.at.setUsage(THREE.DynamicDrawUsage); this.at2.setUsage(THREE.DynamicDrawUsage);
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('a', this.at); g.setAttribute('b', this.at2);
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor, uniforms: { r: { value: new THREE.Vector4() } }, side: THREE.DoubleSide,
      vertexShader: `${HEAD} in vec3 position; in vec4 a; in vec4 b; uniform vec4 r; out vec2 v; flat out vec4 c; void main(){v=position.xy;c=b;gl_Position=vec4((a.xy+position.xy*a.z-r.xy)/r.zw,0.,1.);}`,
      fragmentShader: `${HEAD} in vec2 v; flat in vec4 c; layout(location=0) out vec4 o; void main(){float d=dot(v,v);if(d>1.)discard; if(c.w>0.){float k=smoothstep(1.,.18,sqrt(d));o=vec4(0.,0.,0.,1.-c.w*k*k);} else {float l=1.-d;float f=l*l*(.16+.84/(1.+d*26.));o=vec4(c.rgb*f,1.);} }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
  }
  rebind(w: World) { this.w = w; const cap = w.cap * 2; if (cap * 4 > this.buf.length) { this.buf = new Float32Array(cap * 4); this.b2 = new Float32Array(cap * 4); this.at = new THREE.InstancedBufferAttribute(this.buf, 4); this.at2 = new THREE.InstancedBufferAttribute(this.b2, 4); this.at.setUsage(THREE.DynamicDrawUsage); this.at2.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('a', this.at); this.geo.setAttribute('b', this.at2); /* 见 props.ts 的 fit */ (this.geo as { _maxInstanceCount?: number })._maxInstanceCount = undefined; } this.all(); }
  /** 某物件被滚走：标脏它所在的图 */
  touch(i: number) { const w = this.w, x = w.X[i], z = w.Z[i], L = CATALOG[w.T[i]].light; if (w.Y[i] > 0.7 && w.Y[i] < 1.3 && x * x + z * z < 1.5) { this.maps[0].dirty = true; if (L) this.maps[1].dirty = true; } else for (let k = 1; k < 4; k++) { const r = this.maps[k].r; if (Math.abs(x - r.x) < r.z * 1.1 && Math.abs(z - r.y) < r.w * 1.1) { this.maps[k].dirty = true; if (!L) break; } } }
  all() { this.maps.forEach((m) => (m.dirty = true)); }
  update(r: THREE.WebGLRenderer, dt: number, force = false) {
    const w = this.w; for (let k = 0; k < 4; k++) {
      const M = this.maps[k]; M.t -= dt; if (!M.dirty || (M.t > 0 && !force)) continue; M.dirty = false; M.t = 0.06; let n = 0; const tbl = k === 0;
      for (let i = 0; i < w.n; i++) {
        if (!w.ST[i]) continue; const t = w.T[i], d = CATALOG[t], x = w.X[i], z = w.Z[i], on = w.Y[i] > 0.7 && w.Y[i] < 1.3 && x * x + z * z < 1.5; if (tbl && !on) continue; const L = d.light, R = L ? L[3] * w.SC[i] : 0, reach = Math.max(R, w.BR[i] * 1.5);
        if (Math.abs(x - M.r.x) > M.r.z + reach || Math.abs(z - M.r.y) > M.r.w + reach) continue;
        if (L) { const g = (tbl ? 1.5 : k === 1 ? 1.25 : k === 2 ? 1.35 : 1.25) * this.warm, o = n * 4; this.buf[o] = x; this.buf[o + 1] = z; this.buf[o + 2] = R; this.b2[o] = L[0] * g; this.b2[o + 1] = L[1] * g; this.b2[o + 2] = L[2] * g; this.b2[o + 3] = 0; n++; }
        if (tbl === on && !(w.FL[i] & (FL_HANG | FL_SUSAN)) && d.anim !== 'hop' && d.anim !== 'float' && d.id !== 'table' && w.Y[i] < 1.2) { const o = n * 4; this.buf[o] = x; this.buf[o + 1] = z; this.buf[o + 2] = w.BR[i] * 2.1; this.b2[o] = this.b2[o + 1] = this.b2[o + 2] = 0; this.b2[o + 3] = 0.8; n++; }
      }
      if (k === 1 && w.ST[0]) { const o = n * 4; this.buf[o] = this.buf[o + 1] = 0; this.buf[o + 2] = 1.7; this.b2[o] = this.b2[o + 1] = this.b2[o + 2] = 0; this.b2[o + 3] = 0.85; n++; }
      this.at.clearUpdateRanges(); this.at2.clearUpdateRanges(); this.at.addUpdateRange(0, n * 4); this.at2.addUpdateRange(0, n * 4); this.at.needsUpdate = this.at2.needsUpdate = true; this.geo.instanceCount = n; (this.mat.uniforms.r.value as THREE.Vector4).copy(M.r);
      r.setRenderTarget(M.rt); r.setClearColor(0x000000, 1); r.clear(true, false, false); if (n) r.render(this.scene, this.cam); if (!force) break;
    }
  }
}
