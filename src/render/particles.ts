/** 小粒子：雪尘、碎纸、火花、星芒、飘字；发射后全由显卡算。再加一层跟着镜头走的雪 */
import * as THREE from 'three';
import { GLSL_NOISE, HEAD, NFW, U, pickU } from './shared';
export const PT = { puff: 0, spark: 1, glint: 2, paper: 3, ring: 4, glyph: 5, fluff: 6 } as const;
export const GLYPHS = ['Z', '！', '咩', '♪', '年', '福', '羊', '？', '♥', '春', '…', '+'];
export interface PSpawn { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; life?: number; s0: number; s1?: number; g?: number; drag?: number; type?: number; c?: readonly number[]; a?: number; glyph?: number }
export class Particles {
  group = new THREE.Group(); private buf: Float32Array; private ib: THREE.InstancedInterleavedBuffer; private head = 0; private dirty0 = 1e9; private dirty1 = -1; private cap: number; time = 0; private snowU: Record<string, THREE.IUniform>; snow: THREE.Mesh; private g: THREE.InstancedBufferGeometry;
  constructor(cap: number, flakes: number) {
    this.cap = cap; this.buf = new Float32Array(cap * 16); for (let i = 0; i < cap; i++) this.buf[i * 16 + 3] = -1e6; this.ib = new THREE.InstancedInterleavedBuffer(this.buf, 16, 1); this.ib.setUsage(THREE.DynamicDrawUsage);
    const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g; };
    const g = (this.g = quad()); ['a', 'b', 'c', 'd'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4))); g.instanceCount = cap;
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384; const x = cv.getContext('2d')!; const paint = () => { x.clearRect(0, 0, 512, 384); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '100px KuaiLe, "Microsoft YaHei", sans-serif'; x.lineJoin = 'round'; GLYPHS.forEach((c, i) => { const px = (i % 4) * 128 + 64, py = Math.floor(i / 4) * 128 + 68; x.lineWidth = 16; x.strokeStyle = 'rgba(0,0,0,1)'; x.strokeText(c, px, py); x.fillStyle = '#fff'; x.fillText(c, px, py); }); }; paint(); const gt = new THREE.CanvasTexture(cv); gt.flipY = false; gt.generateMipmaps = true; gt.minFilter = THREE.LinearMipmapLinearFilter; document.fonts?.load('100px KuaiLe').then(() => { paint(); gt.needsUpdate = true; }).catch(() => {});
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: { uNow: { value: 0 }, tG: { value: gt }, ...pickU('uSkyCol', 'uKeyCol', 'uFwPos', 'uFwCol', 'uBall', 'uGlow') },
      vertexShader: `${HEAD} uniform mat4 viewMatrix,projectionMatrix; uniform vec3 cameraPosition; uniform float uNow; in vec3 position; in vec4 a,b,c,d; out vec2 v; flat out vec4 vC; flat out vec2 vT; out vec3 vP; ${GLSL_NOISE}
        void main(){ float t=uNow-a.w, L=b.w; if(t<0.||t>L){gl_Position=vec4(2.,2.,2.,1.);return;} float f=t/L,ty=mod(c.w,16.); float k=max(d.w,.001),e=(1.-exp(-k*t))/k; vec3 p=a.xyz+b.xyz*e; p.y-=d.z*(t-e)/k; vec3 vel=b.xyz*exp(-k*t); vel.y-=d.z*(1.-exp(-k*t))/k;
          float s=mix(d.x,d.y,1.-(1.-f)*(1.-f)); v=position.xy; vec3 F=normalize(cameraPosition-p),R=normalize(cross(vec3(0.,1.,0.),F)),Up=cross(F,R); float an=h11(a.w*77.+a.x*31.)*6.283; 
          if(ty>.5&&ty<1.5){ vec3 vd=vel-F*dot(vel,F);float vl=length(vd);vec3 ax=vl>1e-5?vd/vl:Up;vec3 sd=normalize(cross(ax,F)); p+=ax*position.y*(s+vl*.035)+sd*position.x*s*.32; }
          else if(ty>2.5&&ty<3.5){ float q=an+t*(5.+6.*h11(an)); vec3 A=normalize(vec3(cos(q),sin(q*.7),sin(q))),B=normalize(cross(A,vec3(.3,1.,.2))); p.x+=sin(t*4.+an)*d.x*1.5; p+=(A*position.x+B*position.y*.7)*s; }
          else if(ty>3.5&&ty<4.5) p+=vec3(position.x,0.,position.y)*s; // 气浪贴着地走
          else { float q=ty>4.5&&ty<5.5?sin(t*2.6+an)*.22:an+t*.5; vec2 o=mat2(cos(q),sin(q),-sin(q),cos(q))*position.xy; p+=(R*o.x+Up*o.y)*s; }
          vC=vec4(c.rgb,f); vT=vec2(ty,floor(c.w/16.)); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `${HEAD} uniform sampler2D tG; uniform vec3 uSkyCol,uKeyCol; uniform vec4 uFwPos[${NFW}]; uniform vec3 uFwCol[${NFW}]; in vec2 v; flat in vec4 vC; flat in vec2 vT; in vec3 vP; layout(location=0) out vec4 o; ${GLSL_NOISE}
        void main(){ float f=vC.w,r=length(v),ty=vT.x; vec3 lit=uSkyCol*1.6+uKeyCol*.8+vec3(.25,.16,.1); for(int i=0;i<${NFW};i++){vec3 d=uFwPos[i].xyz-vP;lit+=uFwCol[i]*.6/(1.+pow(length(d)*uFwPos[i].w,2.));}
          if(ty<.5){ float n=vn(v*2.6+vC.rg*9.); float a=smoothstep(1.,.25,r+n*.35)*(1.-f)*(1.-f)*.55; o=vec4(vC.rgb*lit*a,a); }
          else if(ty<1.5){ float a=exp(-v.x*v.x*5.)*smoothstep(1.,.1,abs(v.y))*(1.-f*f); o=vec4(vC.rgb*a,0.); }
          else if(ty<2.5){ float a=(exp(-abs(v.x)*16.)*exp(-abs(v.y)*3.)+exp(-abs(v.y)*16.)*exp(-abs(v.x)*3.)+exp(-r*9.))*smoothstep(1.,.6,r)*sin(3.14159*min(1.,f*1.1)); o=vec4(vC.rgb*max(a,0.),0.); }
          else if(ty<3.5){ float a=smoothstep(1.,.82,f); vec3 c=vC.rgb*lit*(gl_FrontFacing?1.:.62); o=vec4(c*a,a); }
          else if(ty<4.5){ float w=.16*(1.-f)+.02; float a=smoothstep(w,0.,abs(r-.82))*(1.-f); o=vec4(vC.rgb*lit*a*.8,a*.5); }
          else if(ty<5.5){ vec2 c=vec2(mod(vT.y,4.),floor(vT.y/4.)); vec2 uv=(c+vec2(v.x*.5+.5,.5-v.y*.5))/vec2(4.,3.); vec4 g=texture(tG,uv); float a=g.a*smoothstep(0.,.12,f)*smoothstep(1.,.65,f); o=vec4(mix(vec3(.08,.05,.1),vC.rgb,g.r)*a*1.1,a); }
          else { float n=vn(v*4.+vC.rb*20.); float a=smoothstep(.95,.5,r+n*.5)*smoothstep(1.,.6,f); o=vec4(vC.rgb*lit*a,a); }
          if(o.a<.004&&max(o.r,max(o.g,o.b))<.002) discard; }` });
    const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.renderOrder = 40; this.group.add(M); this.mat = m;
    // 雪：镜头周围的一个循环盒子
    const sg = quad(), r = new Float32Array(flakes * 4); for (let i = 0; i < flakes * 4; i++) r[i] = Math.random(); sg.setAttribute('a', new THREE.InstancedBufferAttribute(r, 4)); sg.instanceCount = flakes;
    this.snowU = { uNow: { value: 0 }, uC: { value: new THREE.Vector3() }, uB: { value: 1 }, uS: { value: 0.01 }, uK: { value: 1 }, uPx: { value: 0.001 }, ...pickU('uSkyCol', 'uKeyCol', 'uFwPos', 'uFwCol', 'uGlow', 'uBall') };
    this.snow = new THREE.Mesh(sg, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: this.snowU, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${HEAD} uniform mat4 viewMatrix,projectionMatrix; uniform vec3 cameraPosition,uC; uniform float uNow,uB,uS,uPx; in vec3 position; in vec4 a; out vec2 v; out float vA; out vec3 vP; void main(){ vec3 p=a.xyz*2.*uB; p.y-=uNow*uB*(.075+.07*a.w); p.x+=sin(uNow*(.5+a.w)+a.z*40.)*uB*.05+uNow*uB*.03; p.z+=cos(uNow*(.4+a.w*.6)+a.x*40.)*uB*.05; p=mod(p-uC+uB,2.*uB)-uB+uC; float d=length(p-cameraPosition); vec3 F=normalize(cameraPosition-p),R=normalize(cross(vec3(0.,1.,0.),F)),Up=cross(F,R); float s=uS*(.55+a.w*.9),w=max(s,uPx*d*.8); v=position.xy; vA=min(1.,s/w)*smoothstep(uB,uB*.6,length(p-uC))*smoothstep(uB*.02,uB*.12,d)*smoothstep(-.02*uB,.02*uB,p.y+.0); p+=(R*position.x+Up*position.y)*w; vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `${HEAD} uniform vec3 uSkyCol,uKeyCol; uniform float uK; uniform vec4 uFwPos[${NFW}],uGlow,uBall; uniform vec3 uFwCol[${NFW}]; in vec2 v; in float vA; in vec3 vP; layout(location=0) out vec4 o; void main(){ float a=smoothstep(1.,.2,length(v))*vA*uK*.85; if(a<.004)discard; vec3 l=uSkyCol*2.2+uKeyCol*.9+vec3(.12,.08,.05); for(int i=0;i<${NFW};i++)l+=uFwCol[i]*.7/(1.+pow(length(uFwPos[i].xyz-vP)*uFwPos[i].w,2.)); o=vec4(l*a,a); }` })); this.snow.frustumCulled = false; this.snow.renderOrder = 41; this.group.add(this.snow);
  }
  private mat: THREE.RawShaderMaterial;
  spawn(p: PSpawn) { const o = this.head * 16, b = this.buf, c = p.c ?? [1, 1, 1]; this.dirty0 = Math.min(this.dirty0, this.head); this.dirty1 = Math.max(this.dirty1, this.head); this.head = (this.head + 1) % this.cap; b[o] = p.x; b[o + 1] = p.y; b[o + 2] = p.z; b[o + 3] = this.time; b[o + 4] = p.vx ?? 0; b[o + 5] = p.vy ?? 0; b[o + 6] = p.vz ?? 0; b[o + 7] = p.life ?? 0.6; b[o + 8] = c[0]; b[o + 9] = c[1]; b[o + 10] = c[2]; b[o + 11] = (p.type ?? 0) + (p.glyph ?? 0) * 16; b[o + 12] = p.s0; b[o + 13] = p.s1 ?? p.s0; b[o + 14] = p.g ?? 0; b[o + 15] = p.drag ?? 1; }
  /** 向四周喷一把 */
  burst(n: number, x: number, y: number, z: number, v: number, o: Partial<PSpawn> & { s0: number; up?: number; r?: number; cols?: readonly (readonly number[])[] }) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), k = v * (0.4 + Math.random() * 0.8), r = o.r ?? 0; this.spawn({ ...o, x: x + Math.cos(a) * q * r, y: y + Math.abs(u) * r * 0.5, z: z + Math.sin(a) * q * r, vx: Math.cos(a) * q * k, vy: u * k * 0.6 + (o.up ?? 0.4) * v, vz: Math.sin(a) * q * k, life: (o.life ?? 0.6) * (0.7 + Math.random() * 0.6), s0: o.s0 * (0.6 + Math.random() * 0.8), s1: (o.s1 ?? o.s0) * (0.6 + Math.random() * 0.8), c: o.cols ? o.cols[(Math.random() * o.cols.length) | 0] : o.c }); } }
  update(dt: number, c: THREE.Vector3, box: number, size: number, amt: number, px: number) {
    this.time += dt; this.mat.uniforms.uNow.value = this.time; const u = this.snowU; u.uNow.value = this.time; (u.uC.value as THREE.Vector3).copy(c); u.uB.value = box; u.uS.value = size; u.uK.value = amt; u.uPx.value = px; this.snow.visible = amt > 0.01;
    if (this.dirty1 >= 0) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(this.dirty0 * 16, (this.dirty1 - this.dirty0 + 1) * 16); this.ib.needsUpdate = true; this.dirty0 = 1e9; this.dirty1 = -1; }
  }
}
void U;
