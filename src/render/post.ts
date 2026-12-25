/** 后期：HDR 主缓冲 → 泛光 → 移轴景深 → 色调映射 */
import * as THREE from 'three';
import { GLSL_NOISE, HEAD } from './shared';
import { tune } from './tune';

const TRI = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g; })();
const VS = `${HEAD} in vec3 position; out vec2 u; void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
export class Pass {
  static scene = new THREE.Scene(); static cam = new THREE.Camera(); static mesh = new THREE.Mesh(TRI); m: THREE.RawShaderMaterial; u: Record<string, THREE.IUniform>;
  constructor(frag: string, u: Record<string, THREE.IUniform>, o: Partial<THREE.ShaderMaterialParameters> = {}) { this.u = u; this.m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: `${HEAD} in vec2 u; layout(location=0) out vec4 o; ${frag}`, uniforms: u, depthTest: false, depthWrite: false, ...o }); }
  draw(r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null) { if (!Pass.mesh.parent) { Pass.scene.add(Pass.mesh); Pass.mesh.frustumCulled = false; } Pass.mesh.material = this.m; r.setRenderTarget(to); r.render(Pass.scene, Pass.cam); }
}
const rt = (w: number, h: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });

export interface Look { focus: number; aperture: number; bloom: number; exposure: number; vignette: number; radial: number; fade: number; fadeCol: THREE.Color; sat: number; flash: number; bars: number; grain: number }
export class Post {
  hdr!: THREE.WebGLRenderTarget; private down: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = []; /** 不用景深的时候不建 */ private dofA: THREE.WebGLRenderTarget | null = null; private dofB: THREE.WebGLRenderTarget | null = null; w = 0; h = 0;
  /** 系统开了“减少动态效果”：不要冲刺拉丝，整屏白光压到三分之一 */ private calm: { matches: boolean } = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };
  look: Look = { focus: 1, aperture: 0, bloom: 0.07, exposure: 1, vignette: 0.55, radial: 0, fade: 0, fadeCol: new THREE.Color(0x05070f), sat: 1.06, flash: 0, bars: 0, grain: 1 };
  useDof = true; samples = 4; levels = 6; private key = '';
  private pDown: Pass; private pFirst: Pass; private pUp: Pass; private pCoc: Pass; private pDof: Pass; private pOut: Pass;
  constructor(private r: THREE.WebGLRenderer) {
    const t = () => ({ value: null as THREE.Texture | null }), v2 = () => ({ value: new THREE.Vector2() });
    const D = `uniform sampler2D t; uniform vec2 px; vec3 s(vec2 a){return max(texture(t,u+a*px).rgb,0.);}`;
    this.pFirst = new Pass(`${D} vec3 k(vec3 a,vec3 b,vec3 c,vec3 d){vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b))));return (a*w.x+b*w.y+c*w.z+d*w.w)/(w.x+w.y+w.z+w.w);} void main(){vec3 c=k(s(vec2(-1,-1)),s(vec2(1,-1)),s(vec2(-1,1)),s(vec2(1,1)));o=vec4(min(c,vec3(60.)),1.);}`, { t: t(), px: v2() });
    this.pDown = new Pass(`${D} void main(){vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2)),j=s(vec2(-1,1)),k=s(vec2(1,1)),l=s(vec2(-1,-1)),m=s(vec2(1,-1)); o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);}`, { t: t(), px: v2() });
    this.pUp = new Pass(`${D} uniform sampler2D b; uniform float k; void main(){vec3 c=s(vec2(0))*4.+(s(vec2(-1,0))+s(vec2(1,0))+s(vec2(0,-1))+s(vec2(0,1)))*2.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)); o=vec4(mix(texture(b,u).rgb,c/16.,k),1.);}`, { t: t(), b: t(), px: v2(), k: { value: 0.7 } });
    const Z = `uniform highp sampler2D dz; uniform vec2 nf; uniform vec2 fa; float lin(vec2 q){float z=texture(dz,q).r*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));} float coc(vec2 q){float z=lin(q);return clamp((z-fa.x)/z*fa.y,-1.,1.);}`;
    this.pCoc = new Pass(`uniform sampler2D t; uniform vec2 px; ${Z} void main(){vec3 c=vec3(0.);float w=0.,m=0.;for(int i=0;i<4;i++){vec2 q=u+(vec2(i&1,i>>1)-.5)*px;vec3 a=clamp(texture(t,q).rgb,0.,40.);float k=coc(q);float ww=1./(1.+max(a.r,max(a.g,a.b))*.25);c+=a*ww;w+=ww;m=abs(k)>abs(m)?k:m;}o=vec4(c/w,m);}`, { t: t(), px: v2(), dz: t(), nf: v2(), fa: v2() });
    this.pDof = new Pass(`uniform sampler2D t; uniform vec2 px; uniform float R; ${GLSL_NOISE} void main(){vec4 c=textureLod(t,u,0.);float cr=abs(c.a)*R,lod=clamp(log2(max(max(cr,-textureLod(t,u,3.6).a*R*1.6),1.)*.34),0.,2.4); // 越糊取越粗的一级，亮点才能铺成圆斑而不是一圈散点
      vec3 a=c.rgb;float w=1.,bg=0.; float an=h12(gl_FragCoord.xy)*6.283;
      for(int i=0;i<40;i++){float r=sqrt((float(i)+.6)/40.);float th=float(i)*2.39996+an*.12;vec2 d=vec2(cos(th),sin(th))*r*R;vec4 s=textureLod(t,u+d*px,lod);float sr=abs(s.a)*R;float l=r*R; float ok=s.a>c.a?min(sr,max(cr,sr*.0)+1.5*step(0.,-s.a)*sr):sr; ok=s.a<0.?sr:min(sr,cr+.5); float k=smoothstep(l-1.2,l+.6,ok); a+=s.rgb*k; w+=k; bg+=k*step(s.a,-.02);}
      o=vec4(a/w,max(abs(c.a),clamp(bg/18.,0.,1.)));}`, { t: t(), px: v2(), R: { value: 14 } });
    this.pOut = new Pass(`uniform sampler2D t,bl,df; uniform vec2 res; uniform float time,bloom,ex,vig,rad,fade,sat,fl,useD,bars,grain,aa; uniform vec3 fc; ${GLSL_NOISE}
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      vec3 get(vec2 q){vec3 c=max(texture(t,q).rgb,0.); if(useD>.5){vec4 d=texture(df,q);c=mix(c,d.rgb,smoothstep(.06,.3,d.a));} return c;}
      // 看四个角找出边的走向，顺着它糊一小段（FXAA 的路子）。亮度先压到 0~1 再平均，不然灯笼那样的亮边抹不开
      vec3 sq(vec2 q){vec3 c=get(q)*ex;return c/(1.+max(c.r,max(c.g,c.b)));} float lu(vec3 c){return sqrt(dot(c,vec3(.299,.587,.114)));}
      vec3 soft(vec2 q){ vec2 p=1./res; vec3 M=sq(q),A,B; float m=lu(M),a=lu(sq(q-p)),b=lu(sq(q+vec2(p.x,-p.y))),e=lu(sq(q+vec2(-p.x,p.y))),f=lu(sq(q+p)),lo=min(m,min(min(a,b),min(e,f))),hi=max(m,max(max(a,b),max(e,f)));
        if(hi-lo>max(.035,hi*.09)){ vec2 d=vec2((e+f)-(a+b),(a+e)-(b+f)); d=clamp(d/(min(abs(d.x),abs(d.y))+max((a+b+e+f)*.03125,.0078)),-8.,8.)*p; A=.5*(sq(q-d/6.)+sq(q+d/6.)); B=A*.5+.25*(sq(q-d*.5)+sq(q+d*.5)); float l=lu(B); M=mix(B,A,smoothstep(0.,.05,max(lo-l,l-hi))); }
        return M/(max(1.-max(M.r,max(M.g,M.b)),.004)*ex); }
      void main(){ vec2 q=u; vec3 c; vec2 d=q-.5;
        if(rad>.003){c=vec3(0.);float n=h12(gl_FragCoord.xy+time);for(int i=0;i<8;i++){float k=(float(i)+n)/8.;c+=get(.5+d*(1.-rad*k*dot(d,d)*1.6));}c/=8.;}
        else c=aa>.5?soft(q):get(q);
        vec3 b=texture(bl,q).rgb; c=mix(c,b,bloom)+b*bloom*.6;
        c*=ex; float v=dot(d*vec2(res.x/res.y*.72+.28,1.),d*vec2(res.x/res.y*.72+.28,1.)); c*=mix(1.,smoothstep(1.05,.12,v),vig);
        float m=max(c.r,max(c.g,c.b)); vec3 A=aces(c),B=c/max(m,1e-4)*aces(vec3(m)).r; c=mix(A,B,.32); c=mix(c,c*c*(3.-2.*c),.35);
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); 
        c+=vec3(-.004,-.001,.012)*(1.-l)*(1.-l); c=max(c,0.);
        c=mix(c,vec3(1.,.96,.88),fl); c=mix(c,fc,fade);
        c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
        c+=(h12(gl_FragCoord.xy+fract(time*7.3)*311.)-.5)*(.016*grain+.004);
        float bb=bars*.105; if(u.y<bb||u.y>1.-bb) c=vec3(0.);
        o=vec4(c,1.);}`, { t: t(), bl: t(), df: t(), res: v2(), time: { value: 0 }, bloom: { value: 0 }, ex: { value: 1 }, vig: { value: 0 }, rad: { value: 0 }, fade: { value: 0 }, fc: { value: this.look.fadeCol }, sat: { value: 1 }, fl: { value: 0 }, useD: { value: 0 }, bars: { value: 0 }, grain: { value: 1 }, aa: { value: 0 } });
  }
  resize(w: number, h: number) {
    const key = `${w} ${h} ${this.samples} ${this.levels} ${this.useDof}`; if (key === this.key) return; this.key = key; this.w = w; this.h = h; this.dispose();
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); dt.format = THREE.DepthFormat; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.hdr = rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.samples });
    let a = w >> 1, b = h >> 1; this.down = []; this.up = []; for (let i = 0; i < this.levels && Math.min(a, b) > 3; i++) { this.down.push(rt(a, b)); if (i) this.up.push(rt(this.down[i - 1].width, this.down[i - 1].height)); a >>= 1; b >>= 1; }
    if (this.useDof) { this.dofA = rt(w >> 1, h >> 1); this.dofA.texture.generateMipmaps = true; this.dofA.texture.minFilter = THREE.LinearMipmapLinearFilter; this.dofB = rt(w >> 1, h >> 1); }
  }
  private dispose() { this.hdr?.depthTexture?.dispose(); this.hdr?.dispose(); [...this.down, ...this.up].forEach((x) => x.dispose()); this.dofA?.dispose(); this.dofB?.dispose(); this.dofA = this.dofB = null; }
  render(cam: THREE.PerspectiveCamera, time: number, to: THREE.WebGLRenderTarget | null = null) {
    const r = this.r, L = this.look, H = this.hdr; let src = H.texture; const D = this.down;
    const set = (p: Pass, t: THREE.Texture, w: number, h: number) => { p.u.t.value = t; (p.u.px.value as THREE.Vector2).set(1 / w, 1 / h); };
    set(this.pFirst, src, this.w, this.h); this.pFirst.draw(r, D[0]); for (let i = 1; i < D.length; i++) { set(this.pDown, D[i - 1].texture, D[i - 1].width, D[i - 1].height); this.pDown.draw(r, D[i]); }
    let last = D[D.length - 1].texture; for (let i = D.length - 2; i >= 0; i--) { set(this.pUp, last, D[i + 1].width, D[i + 1].height); this.pUp.u.b.value = D[i].texture; this.pUp.draw(r, this.up[i]); last = this.up[i].texture; }
    const A = this.dofA, B = this.dofB, dof = !!A && !!B && this.useDof && L.aperture > 0.02;
    if (dof) { const u = this.pCoc.u; set(this.pCoc, src, this.w, this.h); u.dz.value = H.depthTexture; (u.nf.value as THREE.Vector2).set(cam.near, cam.far); (u.fa.value as THREE.Vector2).set(L.focus, L.aperture); this.pCoc.draw(r, A); set(this.pDof, A.texture, A.width, A.height); this.pDof.u.R.value = Math.max(5, A.height / 38); this.pDof.draw(r, B); }
    const o = this.pOut.u; o.t.value = src; o.bl.value = last; o.df.value = B?.texture ?? src; o.useD.value = dof ? 1 : 0; (o.res.value as THREE.Vector2).set(this.w, this.h); o.time.value = time % 100; o.bloom.value = L.bloom; o.ex.value = L.exposure; o.vig.value = L.vignette; o.rad.value = this.calm.matches ? 0 : L.radial; o.fade.value = L.fade; o.sat.value = L.sat; o.fl.value = L.flash * (this.calm.matches ? 0.35 : 1); o.bars.value = L.bars; o.grain.value = L.grain; o.aa.value = tune.smooth && !H.samples ? 1 : 0; this.pOut.draw(r, to);
  }
}
