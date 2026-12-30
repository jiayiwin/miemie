/** 身后的红线：也是引线。每段一个实例，顶点着色器里做样条和朝镜头的带子 */
import * as THREE from 'three';
import { GLSL_LIGHT, GLSL_NOISE, HEAD, LIGHT_U, pickU } from './shared';
export class Thread {
  mesh: THREE.Mesh; shade: THREE.Mesh; cap: number; buf: Float32Array; ib: THREE.InstancedInterleavedBuffer; geo: THREE.InstancedBufferGeometry; n = 0; u: Record<string, THREE.IUniform>;
  constructor(cap = 14000) {
    this.cap = cap; this.buf = new Float32Array((cap + 4) * 4); this.ib = new THREE.InstancedInterleavedBuffer(this.buf, 4, 1); this.ib.setUsage(THREE.DynamicDrawUsage); const K = 4, P: number[] = [], I: number[] = []; for (let i = 0; i <= K; i++) { P.push(i / K, -1, 0, i / K, 1, 0); if (i < K) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    // 同一份缓冲错位读取：前一点、起点、终点、后一点（各自是独立的交错视图）
    for (let k = 0; k < 4; k++) { const b = new THREE.InterleavedBufferAttribute(this.ib, 4, 0); g.setAttribute('p' + k, k === 1 ? b : b); }
    this.u = { uPx: { value: 0.001 }, uBurn: { value: -1 }, uBurnA: { value: 0 }, uThick: { value: 0.052 }, uAoPass: { value: 0 }, uN: { value: 0 }, uGold: { value: 0 }, tP: { value: null }, uW: { value: 256 }, uMin: { value: 1 }, uMaxR: { value: 1e9 }, uGlowW: { value: 1 }, /** 还热乎的线从第几点起，亮多少 */ uHotI: { value: 1e9 }, uHotK: { value: 0 }, /** 刚合上的那一圈：从、到、多亮 */ uLp: { value: new THREE.Vector3(0, 0, 0) } };
    // 错位读取用数据纹理更省事：每行 256 点
    const H = Math.ceil((cap + 4) / 256); this.tex = new THREE.DataTexture(new Float32Array(256 * H * 4), 256, H, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true; this.u.tP.value = this.tex; for (let k = 0; k < 4; k++) g.deleteAttribute('p' + k);
    const vs = `${HEAD} uniform mat4 viewMatrix,projectionMatrix; uniform vec3 cameraPosition; uniform float uPx,uThick,uAoPass,uN,uMin,uMaxR,uGlowW,uBurn,uHotK; /* 一定要 highp：半径上加了 4096 做记号，有的手机按半精度读，零头就没了 */ uniform highp sampler2D tP; in vec3 position; out vec3 vP; out vec3 vS; out vec3 vU; out float vX; out float vI; out float vF; out float vL; out float vK; out float vB;
      /* 半径是负的：这一点系着结 */ vec4 raw(int i){i=clamp(i,0,int(uN)-1);return texelFetch(tP,ivec2(i&255,i>>8),0);} vec4 pt(int i){vec4 v=raw(i);v.w=abs(v.w);if(v.w>2048.)v.w-=4096.;return v;} /* 半径加了 4096：着着火滚过的 */ float fi(int i){return step(2048.,abs(raw(i).w));}
      void main(){ int i=gl_InstanceID; vec4 a=pt(i-1),b=pt(i),c=pt(i+1),d=pt(i+2); float t=position.x; 
        vec4 m0=(c-a)*.5,m1=(d-b)*.5; float t2=t*t,t3=t2*t; vec4 p=(2.*t3-3.*t2+1.)*b+(t3-2.*t2+t)*m0+(-2.*t3+3.*t2)*c+(t3-t2)*m1; vec3 T=normalize((6.*t2-6.*t)*b.xyz+(3.*t2-4.*t+1.)*m0.xyz+(-6.*t2+6.*t)*c.xyz+(3.*t2-2.*t)*m1.xyz+vec3(1e-7));
        float r=max(b.w,1e-4)*uThick*mix(1.,c.w/max(b.w,1e-4),t); vec3 V=normalize(cameraPosition-p.xyz); vec3 S=normalize(cross(T,V)+vec3(1e-6)); float dist=length(cameraPosition-p.xyz); r=min(r,min(uMaxR,dist*mix(1.,.017,uHotK))); /* 玩的时候，贴着镜头的线收细，免得像根棍子横在眼前 */ float hot=uBurn>float(i)?uGlowW:1.; float w=max(r*mix(1.,1.35,step(1.01,hot)),uPx*dist*uMin*hot); vK=max(raw(i).w<0.?exp(-t*t*14.):0.,raw(i+1).w<0.?exp(-(1.-t)*(1.-t)*14.):0.); vB=mix(fi(i),fi(i+1),t); w*=1.+vK*2.1+vB*.2; r*=1.+vK*2.1+vB*.2; vF=r/w; vec3 q=p.xyz+vec3(0.,r*.75,0.);
        if(uAoPass>.5){ S=normalize(cross(T,vec3(0.,1.,0.))+vec3(1e-6)); w=r*3.4; q=p.xyz+vec3(0.,r*.06,0.); }
        vP=q+S*position.y*w; vS=S; vU=normalize(cross(S,T)); if(dot(vU,V)<0.)vU=-vU; vX=position.y; vI=float(i)+t; vL=(float(i)+t)*(length(c.xyz-b.xyz)/max(r,1e-6)); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); if(uAoPass<.5) gl_Position.z-=.00002*gl_Position.w; }`;
    const fs = `${HEAD} uniform vec3 cameraPosition; ${GLSL_NOISE} ${GLSL_LIGHT} uniform float uBurn,uBurnA,uAoPass,uGold,uHotI,uHotK,uXray; uniform vec3 uLp; in float vK; in vec3 vP; in vec3 vS; in vec3 vU; in float vX; in float vI; in float vF; in float vL; in float vB; layout(location=0) out vec4 o;
      void main(){ float x=clamp(vX,-1.,1.); /* 多重采样时，边缘像素的插值会冲出 ±1 很远 */ if(uAoPass>.5){ float a=1.-abs(x); if(uBurn>vI) discard; o=vec4(vec3(.012,.012,.03),a*a*.5*smoothstep(.12,.4,vF)); return; }
        float nr=uHotK>0.?smoothstep(1.7,4.,length(cameraPosition-vP)/max(uBall.w,1e-4)):1.; /* 玩的时候，凑到镜头跟前的那截化掉，别挡着球 */ if(uHotK>0.&&vP.y>uBall.y-uBall.w*.5){ /* 高处的线（桌上的）挡在球前头，跟桌布一块儿化开 */ vec3 a=uBall.xyz-cameraPosition;float L=length(a);a/=L;vec3 q=vP-cameraPosition;float t=dot(q,a); nr*=1.-smoothstep(uBall.w*3.,uBall.w*1.6,length(q-a*t))*smoothstep(L-uBall.w*.8,L-uBall.w*1.6,t)*uXray; } if(mix(1.,nr,uHotK)<h12(floor(gl_FragCoord.xy))) discard;
        vec3 V=normalize(cameraPosition-vP); vec3 N=normalize(vS*x+vU*sqrt(max(0.,1.-x*x))); float tw=x*2.2+vL*1.1; float ply=.5+.5*cos(tw*2.); vec3 alb=vec3(.72,.035,.05)*mix(.5,1.2,mix(1.,ply,smoothstep(.3,.8,vF))); float kn=smoothstep(.2,.7,vK); alb=mix(alb,vec3(1.,.5,.08),kn); vec3 c=shade(vP,N,V,alb,mix(.55,1.,1.-abs(x)*.6),1.,1.); c=mix(c,alb*1.15+vec3(.05,0.,.01),(1.-vF)*.6); 
        if(uHotK>0.){ float h=uHotK*smoothstep(uHotI,uHotI+26.,vI),gl=pow(.5+.5*sin(vI*.9-uTime*9.),6.); c+=(vec3(.26,.06,.012)+vec3(1.1,.5,.12)*gl)*h*(1.-abs(x)*.5); if(vI>uLp.x&&vI<uLp.y) c+=vec3(4.6,1.9,.35)*uLp.z; }
        if(vB>.01){ float e=.5+.5*sin(vL*.55-uTime*5.+sin(vI*2.7)*3.); c=mix(c,c*vec3(1.5,1.25,.7),vB)+vec3(.85,.3,.035)*vB*(.2+.8*e*e)*(1.-abs(x)*.45); }
        c+=vec3(.75,.32,.05)*kn*(.65+.35*sin(uTime*3.+vI));
        c=fogIt(c,vP,V*.6);
        if(uBurn>=0.){ float d=uBurn-vI; if(d>0.){ float hot=exp(-d*.05); float em=.5+.5*sin(vL*.7+uTime*6.+sin(vI*3.)*4.); vec3 g=mix(vec3(1.25,.42,.07),vec3(1.4,.8,.26),hot); c=dot(c,vec3(.62,.25,.13))*vec3(1.75,1.02,.42)*(1.-hot)+g*(uBurnA*(.7+.5*em)*1.7*mix(1.,.35+.9*ply,smoothstep(.3,.8,vF))+hot*9.)*(1.+vB*.8); } else if(d>-1.2) c+=vec3(3.,1.3,.4)*(1.2+d)*.6; }
        o=vec4(c,1.); }`;
    const mk = (ao: boolean) => { const u = { ...pickU(...LIGHT_U, 'uXray'), ...this.u, uAoPass: { value: ao ? 1 : 0 } }; const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: u, side: THREE.DoubleSide, transparent: ao, depthWrite: !ao, blending: ao ? THREE.NormalBlending : THREE.NoBlending })); m.frustumCulled = false; m.renderOrder = ao ? 12 : 6; return m; };
    this.mesh = mk(false); this.shade = mk(true); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  }
  tex: THREE.DataTexture; private sent = 0; /** 每回要传的那几行抄到这里，长度正好：有的平台不认“从大数组中间切一段”的传法 */ private row = new Float32Array(1024);
  /** path 是模拟层的 [x,y,z,R,t]*；末尾补一个当前触地点 */
  update(r: THREE.WebGLRenderer, path: number[], x: number, y: number, z: number, R: number, knots: readonly { i: number }[] = [], burnt: (t: number) => boolean = () => false) {
    const n = Math.min(this.cap - 2, path.length / 5), D = this.tex.image.data as Float32Array; let from = this.sent; if (n < this.sent) from = 0; for (let i = from; i < n; i++) { const o = i * 4, p = i * 5; D[o] = path[p]; D[o + 1] = path[p + 1]; D[o + 2] = path[p + 2]; D[o + 3] = path[p + 3] + (burnt(path[p + 4]) ? 4096 : 0); } for (let k = knots.length - 1; k >= 0 && knots[k].i >= from; k--) if (knots[k].i < n) { const q = knots[k].i * 4 + 3; D[q] = -Math.abs(D[q]); } const o = n * 4; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = R; this.sent = n; this.n = n + 1; this.u.uN.value = this.n; this.geo.instanceCount = Math.max(0, n);
    // 只传改动过的行
    const props = r.properties.get(this.tex) as { __webglTexture?: WebGLTexture }; if (!props.__webglTexture || from === 0) { this.tex.needsUpdate = true; return; } const gl = r.getContext() as WebGL2RenderingContext, r0 = from >> 8, r1 = n >> 8; r.state.bindTexture(gl.TEXTURE_2D, props.__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); const m = (r1 - r0 + 1) * 1024; if (this.row.length !== m) this.row = new Float32Array(m); this.row.set(D.subarray(r0 * 1024, (r1 + 1) * 1024)); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, 256, r1 - r0 + 1, gl.RGBA, gl.FLOAT, this.row); r.state.unbindTexture();
  }
  /** 刚合上的一圈亮一下 */ flash(a: number, b: number) { this.u.uLp.value.set(a, b, 1); }
  /** 改动了旧点（比如桌子没了，线掉到地上）就整条重传 */
  resend() { this.sent = 0; }
  /** 从第 k 点往后重传 */ rewind(k: number) { if (this.sent > k) this.sent = Math.max(1, k); }
}
