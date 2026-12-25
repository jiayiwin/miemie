/** 地面、天空、饭桌、转盘 */
import * as THREE from 'three';
import { LAKE, TABLE } from '../level/world';
import type { Assets } from './assets';
import { GLSL_LIGHT, GLSL_NOISE, HEAD, LIGHT_U, NFW, U, pickU } from './shared';
import { tune } from './tune';

const DETAIL = /* glsl */ `
uniform sampler2D uWool; uniform float uXray;
// 屏幕上密度恒定的绒感：镜头拉多远都有纤维
float feltD(vec2 p){float L=log2(max(length(fwidth(p)),1e-6))+8.3;float k=floor(L),f=L-k;float a=texture(uWool,p*exp2(-k)).r,b=texture(uWool,p*exp2(-k-1.)).r;return mix(a,b,f)-.5;}
`;
const VS = `${HEAD} uniform mat4 viewMatrix,projectionMatrix,modelMatrix; in vec3 position; in vec3 normal; in vec2 uv; out vec3 vP; out vec3 vN; out vec2 vU; void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;vU=uv;gl_Position=projectionMatrix*viewMatrix*w;}`;
const mat = (fs: string, u: Record<string, THREE.IUniform>, o: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: `${HEAD} uniform vec3 cameraPosition; ${GLSL_NOISE} ${GLSL_LIGHT} ${DETAIL} in vec3 vP; in vec3 vN; in vec2 vU; layout(location=0) out vec4 o; ${fs}`, uniforms: { ...pickU(...LIGHT_U, 'uWool', 'uXray'), ...u }, ...o });
const XR = `{vec3 a=uBall.xyz-cameraPosition;float L=length(a);a/=L;vec3 q=vP-cameraPosition;float t=dot(q,a),d=length(q-a*t);float k=smoothstep(uBall.w*2.4,uBall.w*1.3,d)*smoothstep(L-uBall.w*1.05,L-uBall.w*2.,t)*uXray;if(k>.02&&(k>.93||h12(floor(gl_FragCoord.xy))<k*1.04))discard;}`;

export class Env {
  scene = new THREE.Scene(); ground: THREE.Mesh; sky: THREE.Mesh; table: THREE.Mesh; susan: THREE.Mesh; skyU: Record<string, THREE.IUniform>; gU: Record<string, THREE.IUniform>; tableDepth: THREE.Mesh;
  track: { rt: THREE.WebGLRenderTarget; size: number; mesh: THREE.Mesh; scene: THREE.Scene; mat: THREE.RawShaderMaterial; lx: number; lz: number };
  constructor(a: Assets) {
    const T = a.tex;
    // 地面：一圈圈放射状网格，中间平、外圈起山
    const rs = [0, 6, 14, 30, 60, 110, 180, 260, 340, 420, 470, 500, 530, 560, 600, 640, 690, 740, 800, 900, 1100, 1500], seg = 160, P: number[] = [], I: number[] = [];
    const gh = (x: number, z: number) => { const r = Math.hypot(x, z); if (r < 470) return 0; const t = Math.min(1, (r - 470) / 330), an = Math.atan2(z, x), n = 0.55 + 0.25 * Math.sin(an * 5 + 1.3) + 0.2 * Math.sin(an * 11 + r * 0.008); return t * t * (3 - 2 * t) * 150 * n; };
    rs.forEach((r, j) => { for (let i = 0; i <= seg; i++) { const an = (i / seg) * Math.PI * 2, x = Math.cos(an) * r, z = Math.sin(an) * r; P.push(x, gh(x, z), z); if (j && i < seg) { const p = j * (seg + 1) + i; I.push(p - seg - 1, p + 1, p, p - seg - 1, p - seg, p + 1); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.setIndex(I); g.computeVertexNormals();
    this.gU = { tSnow: { value: T.snow }, tBrick: { value: T.brick }, tSlab: { value: T.slab }, uTrack: { value: null }, uTrk: { value: new THREE.Vector4(0, 0, 1, 0) }, uIce: { value: 1 }, tRefl: { value: null }, uRefl: { value: 0 }, uInv: { value: new THREE.Vector2(1, 1) } };
    this.ground = new THREE.Mesh(g, mat(`uniform sampler2D tSnow,tBrick,tSlab,uTrack,tRefl; uniform vec4 uTrk; uniform float uRefl; uniform vec2 uInv;
      float boxD(vec2 p,vec2 c,vec2 h){vec2 d=abs(p-c)-h;return length(max(d,0.))+min(max(d.x,d.y),0.);}
      void main(){ vec2 p=vP.xz; vec3 V=normalize(cameraPosition-vP); vec3 N=normalize(vN); float px=length(fwidth(p));
        float fd=feltD(p), big=fbm(p*.11+3.), mid=vn(p*.9), fine=vn(p*6.3);
        // 雪
        vec3 snow=texture(tSnow,p*.23).rgb*mix(vec3(.93),texture(tSnow,p*.031).rgb,.6); snow*=mix(vec3(.74,.8,.95),vec3(1.,.985,.96),.35+.65*big); snow*=.86;
        // 小院青砖
        float dy=boxD(p,vec2(0.,.2),vec2(7.75,8.6)); float eY=smoothstep(.0,-1.6,dy+ (big-.5)*2.6+(mid-.5)*.7);
        vec3 brick=texture(tBrick,p*.52).rgb; brick=mix(brick*vec3(.78,.8,.9),vec3(.42,.3,.28),.16); 
        // 庙会街石板 + 广场 + 胡同
        float ds=min(boxD(p,vec2(0.,114.),vec2(9.2,100.)),length(p-vec2(0.,122.))-27.); ds=min(ds,boxD(p,vec2(0.,13.4),vec2(64.,2.9))); ds=min(ds,boxD(p,vec2(0.,20.),vec2(4.2,8.)));
        float eS=smoothstep(.4,-1.4,ds+(big-.5)*3.4+(mid-.5)*1.2);
        // 城里的路：60 米一格
        vec2 cr=abs(mod(p-vec2(30.,54.),60.)-30.); float rd=30.-max(cr.x,cr.y); float far=step(26.,abs(p.x))+step(228.,p.y)+step(p.y,-26.); float eR=smoothstep(3.9,2.7,rd+(mid-.5)*1.6)*step(.5,far)*smoothstep(405.,380.,length(p));
        vec3 slab=texture(tSlab,p*.27).rgb*vec3(.82,.72,.7); vec3 road=mix(vec3(.2,.2,.27),slab*.55,.35)*(.8+.4*big);
        float bare=max(eY,max(eS,eR)); float patchy=smoothstep(.56,.72,fbm(p*.62+9.)+(fine-.5)*.12); bare*=1.-patchy*.75;
        vec3 base=eY>.01?brick:eS>eR?slab:road; vec3 alb=mix(snow,base,smoothstep(.25,.62,bare));
        float snowy=1.-smoothstep(.25,.62,bare); 
        // 冰湖
        float lk=length((p-vec2(${LAKE.x}.,${LAKE.z}.))*vec2(1.,1.06))-${LAKE.r}.+(big-.5)*16.; float ice=smoothstep(1.2,-1.2,lk); float drift=smoothstep(.52,.7,fbm(p*.045+vec2(2.,7.))); drift*=1.-uRefl*.62;
        // 滚过的雪辙
        vec2 q=(p-uTrk.xy)/uTrk.z; float tk=max(abs(q.x),abs(q.y))<.48?texture(uTrack,fract(p/uTrk.z)).r:0.; tk*=smoothstep(.48,.4,max(abs(q.x),abs(q.y)));
        alb=mix(alb,alb*mix(vec3(.93,.92,.96),vec3(.66,.7,.86),snowy),tk);
        alb*=1.+fd*mix(.62,.34,snowy);
        vec4 lm=lampRaw(vP); float ao=lm.a; vec3 n2=normalize(N+vec3(dFdx(fd),0.,dFdy(fd))*0.+vec3((mid-.5)*.16,0.,(fine-.5)*.16)*snowy);
        vec3 c=shade(vP,n2,V,alb,ao*mix(1.,.82,tk*snowy),.16,0.);
        // 雪粒闪
        float cs=exp2(floor(log2(max(px*2.6,1e-5)))); vec2 gi=floor(p/cs); float gl=h12(gi+17.); float gg=step(.9965,gl)*pow(max(0.,sin(gl*913.+dot(V.xz,vec2(37.,53.))*9.+uTime*.7)),18.); c+=gg*snowy*(uKeyCol*2.4+lm.rgb*1.6+uFwCol[0]*.4)*uSnowAmt*(1.-ice);
        if(ice>.003){ vec3 R=reflect(-V,normalize(vec3((mid-.5)*.03,1.,(fine-.5)*.03))); float fr=.09+.91*pow(1.-max(V.y,0.),4.); vec3 ic=mix(vec3(.03,.055,.13),vec3(.09,.15,.27),big)*(1.+fd*.35); vec3 rc=mix(vec3(.12,.12,.26),vec3(.02,.03,.09),smoothstep(0.,.5,R.y));
          for(int i=0;i<${NFW};i++){vec3 d=uFwPos[i].xyz-vP;float l=length(d);d/=l;float az=dot(normalize(d.xz+1e-5),normalize(R.xz+1e-5));rc+=uFwCol[i]*.6*pow(max(az,0.),260.)*smoothstep(.55,.0,abs(d.y-R.y))/(1.+pow(l*uFwPos[i].w*.35,2.));}
          if(uRefl>.01){ // 冰面映着满天花：竖着拖长，近处糊、远处清
            vec2 su=gl_FragCoord.xy*uInv; float dd=length(cameraPosition-vP); su+=vec2((mid-.5)*.012+(vn(p*2.7)-.5)*.007,(fine-.5)*.016+(vn(p*vec2(.35,2.1))-.5)*.03); vec3 rf=vec3(0.); float ws=0.; for(int k=0;k<9;k++){ float a=float(k)/8.-.35,wq=exp(-a*a*3.2); vec2 q=su+vec2((h12(gl_FragCoord.xy+float(k)*7.)-.5)*.006,a*.075); rf+=texture(tRefl,clamp(q,.002,.998)).rgb*wq; ws+=wq; } rf/=ws; rc=mix(rc,rc*.35,uRefl); rc+=rf*uRefl*.8*(.55+.45*smoothstep(220.,20.,dd)); fr=mix(fr,max(fr,.42),uRefl); }
          ic=ic*(uSkyCol+uKeyCol*.5+lm.rgb*.7)+rc*fr; c=mix(c,mix(ic,c,drift*.9),ice); }
        o=vec4(fogIt(c,vP,V),1.); }`, this.gU));
    this.ground.frustumCulled = false; this.ground.renderOrder = 5; this.scene.add(this.ground);
    // 天空
    this.skyU = { ...pickU('uTime', 'uFwPos', 'uFwCol', 'uFogCol', 'uFogGlow', 'uFlash', 'uWool'), iVP: { value: new THREE.Matrix4() }, uWarm: { value: 1 }, uStars: { value: 1 }, uMtn: { value: 1 }, uDawn: { value: 0 }, uDim: { value: 1 }, uStitch: { value: 1 } };
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
    this.sky = new THREE.Mesh(sg, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: this.skyU,
      vertexShader: `${HEAD} in vec3 position; out vec2 v; void main(){v=position.xy;gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: `${HEAD} uniform vec3 cameraPosition,uFogCol,uFogGlow,uFlash; uniform mat4 iVP; uniform float uTime,uWarm,uStars,uMtn,uDawn,uDim,uStitch; uniform vec4 uFwPos[${NFW}]; uniform vec3 uFwCol[${NFW}]; uniform sampler2D uWool; in vec2 v; layout(location=0) out vec4 o; ${GLSL_NOISE}
      void main(){ vec4 a=iVP*vec4(v,1.,1.); vec3 d=normalize(a.xyz/a.w-cameraPosition); float h=d.y; float az=atan(d.z,d.x);
        vec3 c=mix(uFogCol*1.25,vec3(.03,.042,.125),smoothstep(-.02,.3,h)); c=mix(c,vec3(.0085,.012,.045),smoothstep(.18,.95,h));
        c+=vec3(.2,.085,.045)*uWarm*exp(-max(h,0.)*8.5); c=mix(c,vec3(.62,.3,.25)*exp(-max(h,0.)*2.4)+vec3(.09,.12,.3),uDawn*.7); c*=uDim;
        // 星星：大小不一，慢慢眨
        if(h>0.){ vec3 ad=abs(d); vec2 uv=ad.y>max(ad.x,ad.z)?d.xz/ad.y:ad.x>ad.z?vec2(d.z,d.y)/ad.x+vec2(3.*sign(d.x),9.):vec2(d.x,d.y)/ad.z+vec2(17.*sign(d.z),5.); float mk=smoothstep(.35,.75,fbm(uv*2.1+4.)); for(int k=0;k<2;k++){ float s=k==0?17.:46.; vec2 g=uv*s,id=floor(g); vec2 r=h22(id+float(k)*31.); vec2 q=g-id-.15-.7*r; float b=h12(id+91.+float(k)*7.),th=k==0?.8:.8-.24*mk; float m=clamp((b-th)/(1.-th),0.,1.); float on=step(th,b)*(.16+1.5*m*m*m); float tw=.6+.4*sin(uTime*(1.+r.x*2.4)+b*60.); float rr=length(q); float sp=exp(-rr*rr*(k==0?mix(520.,190.,m):230.)); if(k==0){float cr=exp(-abs(q.x)*52.)*exp(-abs(q.y)*7.)+exp(-abs(q.y)*52.)*exp(-abs(q.x)*7.); sp+=cr*.3*step(.86,m);} c+=on*sp*tw*mix(vec3(.75,.85,1.25),vec3(1.3,1.05,.8),r.y)*(k==0?1.5:.55)*smoothstep(.02,.25,h)*uStars; } }
        // 薄云：平时几乎看不见，被烟花照亮
        vec2 cp=d.xz/(max(h,0.)+.16); float cl=smoothstep(.42,.86,fbm(cp*1.25+vec2(uTime*.008,0.))); cl*=smoothstep(.0,.12,h)*smoothstep(1.,.4,h); c=mix(c,c*1.2+vec3(.018,.02,.042),cl*.7);
        vec3 F=uFlash; for(int i=0;i<${NFW};i++){vec3 q=uFwPos[i].xyz-cameraPosition;float l=length(q);float m=max(dot(d,q/l),0.);float at=1./(1.+pow(l*uFwPos[i].w*.22,2.));F+=uFwCol[i]*at*(pow(m,14.)*.05+pow(m,3.)*.012);} c+=F*(.42+cl*1.8);
        // 剪纸山：三层，边上一圈缝线
        for(int i=2;i>=0;i--){ float fi=float(i); float r=.022+fi*.023+(.022+fi*.012)*(sin(az*(3.+fi*2.)+fi*2.1)*.5+sin(az*(7.+fi*3.)+fi)*.28+sin(az*(17.+fi*4.))*.1); r*=uMtn; float e=r-h; float aa=fwidth(h)*1.2; float m=smoothstep(-aa,aa,e); if(m>0.){ float w=texture(uWool,vec2(az*5.,h*5.)+fi*.3).r-.5; vec3 mc=mix(vec3(.05,.065,.17),vec3(.1,.11,.23),fi*.5)*(1.+w*.7); mc=mix(mc,uFogCol*1.2,.35+.18*fi); mc+=vec3(.13,.14,.2)*smoothstep(.012,.0,e)*(.6+w); float ds=step(.45,fract(az*(120.-fi*18.))); mc+=uStitch*vec3(.42,.36,.26)*.42*ds*smoothstep(aa*1.4,0.,abs(e-.0058)); mc+=vec3(.2,.085,.04)*uWarm*.5*exp(-max(h,0.)*26.); mc+=F*(.4+.9*smoothstep(.02,0.,e)); c=mix(c,mc,m); } }
        c=mix(c,uFogCol+uFogGlow+uFlash*.35,smoothstep(.012,-.02,h)); o=vec4(c,1.); }` }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 10; this.scene.add(this.sky);
    // 饭桌：车削的圆桌布
    const tg = a.geo.find((q) => q.meta.id === 'table')!, tq = tg.meta.q; const src = tg.lod[0], pos = src.attributes.position, np = new Float32Array(pos.count * 3), nn = new Float32Array(pos.count * 3), nu = new Float32Array(pos.count * 2); for (let i = 0; i < pos.count; i++) { np[i * 3] = pos.getX(i) * tq; np[i * 3 + 1] = pos.getY(i) * tq + tg.meta.half[1]; np[i * 3 + 2] = pos.getZ(i) * tq; nn[i * 3] = src.attributes.normal.getX(i); nn[i * 3 + 1] = src.attributes.normal.getY(i); nn[i * 3 + 2] = src.attributes.normal.getZ(i); nu[i * 2] = src.attributes.uv.getX(i); nu[i * 2 + 1] = src.attributes.uv.getY(i); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(np, 3)); cg.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); cg.setAttribute('uv', new THREE.BufferAttribute(nu, 2)); cg.setIndex(src.index);
    this.table = new THREE.Mesh(cg, mat(`uniform sampler2D tC; void main(){ ${XR} vec3 V=normalize(cameraPosition-vP),N=normalize(vN); if(!gl_FrontFacing)N=-N; vec3 alb=texture(tC,vU).rgb; vec2 p=vP.y>.74?vP.xz:vec2(atan(vP.z,vP.x)*1.15,vP.y); float fd=feltD(p); float w1=texture(uWool,p*9.).r-.5,w2=texture(uWool,p*34.).r-.5;
        // 近看能看见的织纹
        float px=length(fwidth(p)); vec2 wv=sin(p*2200.); float weave=(wv.x*wv.y)*smoothstep(.0011,.0003,px)*.16; alb*=1.+fd*.55+w1*.22+w2*.26+weave; N=normalize(N+vec3(w1,0.,w2)*.22);
        float ao=vP.y>.745?lampRaw(vP).a:1.; ao*=smoothstep(.0,.35,vP.y)*.6+.4; vec3 c=shade(vP,N,V,alb,ao,.35,0.); o=vec4(fogIt(c,vP,V),1.); }`, { tC: { value: T.cloth } }, { side: THREE.DoubleSide }));
    this.table.renderOrder = 4; this.scene.add(this.table); this.tableDepth = new THREE.Mesh(cg, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: `${HEAD} uniform mat4 viewMatrix,projectionMatrix,modelMatrix; in vec3 position; void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}`, fragmentShader: `${HEAD} layout(location=0) out vec4 o; void main(){o=vec4(1.);}` }));
    // 转盘
    const pr = [[0, TABLE.susanY], [0.2, TABLE.susanY], [0.485, TABLE.susanY], [0.497, TABLE.susanY - 0.004], [0.5, TABLE.susanY - 0.011], [0.492, TABLE.susanY - 0.018], [0.2, TABLE.susanY - 0.02], [0.19, TABLE.y]].map(([x, y]) => new THREE.Vector2(x, y)); const lg = new THREE.LatheGeometry(pr.reverse(), 96);
    this.susan = new THREE.Mesh(lg, mat(`uniform float uA; void main(){ ${XR} vec3 V=normalize(cameraPosition-vP),N=normalize(vN); if(!gl_FrontFacing)N=-N; float c0=cos(uA),s0=sin(uA); vec2 p=vec2(vP.x*c0-vP.z*s0,vP.x*s0+vP.z*c0); float r=length(p),a=atan(p.y,p.x); float fd=feltD(p); float g=texture(uWool,vec2(p.x*2.,p.y*14.)).r-.5;
        vec3 alb=mix(vec3(.42,.15,.08),vec3(.62,.27,.13),.5+g*1.3); alb=mix(alb,vec3(.95,.62,.2),smoothstep(.004,.0,abs(r-.455))*step(.3,fract(a*22.))); alb=mix(alb,vec3(.95,.62,.2),smoothstep(.003,.0,abs(r-.235))*step(.3,fract(a*12.))); float pet=cos(a*8.)*.02; alb=mix(alb,vec3(.85,.42,.12),smoothstep(.004,.0,abs(r-.17-pet))*.9); alb*=1.+fd*.6; vec3 c=shade(vP,N,V,alb,.92,.3,0.); vec3 H=normalize(V+uKeyDir); c+=pow(max(dot(N,H),0.),40.)*uKeyCol*.25; o=vec4(fogIt(c,vP,V),1.); }`, { uA: { value: 0 } }, { side: THREE.DoubleSide })); this.susan.renderOrder = 3; this.scene.add(this.susan);
    // 雪辙：跟着球走的环绕贴图
    const rt = new THREE.WebGLRenderTarget(512, 512, { format: tune.wide ? THREE.RGBAFormat : THREE.RedFormat, type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); this.gU.uTrack.value = rt.texture;
    const tm = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { a: { value: new THREE.Vector4() }, w: { value: 0.01 } }, vertexShader: `${HEAD} in vec3 position; out vec2 v; void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `${HEAD} in vec2 v; uniform vec4 a; uniform float w; layout(location=0) out vec4 o; void main(){vec2 p=v-a.xy;p-=floor(p+.5);vec2 b=a.zw;float t=clamp(dot(p,b)/max(dot(b,b),1e-9),0.,1.);float d=length(p-b*t);o=vec4(smoothstep(w,w*.55,d)*.9);}` });
    const ts = new THREE.Scene(), tme = new THREE.Mesh(sg, tm); tme.frustumCulled = false; ts.add(tme); this.track = { rt, size: 0, mesh: tme, scene: ts, mat: tm, lx: 0, lz: 0 };
  }
  /** 雪辙：每帧画一小段；尺度变了就按路径重画 */
  updTrack(r: THREE.WebGLRenderer, x: number, z: number, R: number, ground: boolean, path: number[]) {
    const T = this.track, want = Math.pow(2, Math.ceil(Math.log2(R * 34) * 1)); const cam = Pcam; const seg = (x0: number, z0: number, x1: number, z1: number, rr: number) => { const S = T.size, u = T.mat.uniforms; (u.a.value as THREE.Vector4).set(x0 / S, z0 / S, (x1 - x0) / S, (z1 - z0) / S); u.w.value = (rr * 0.62) / S; r.render(T.scene, cam); };
    r.setRenderTarget(T.rt); if (want !== T.size) { T.size = want; r.setClearColor(0, 1); r.clear(true, false, false); for (let i = path.length - 10, k = 0; i >= 0 && k < 260; i -= 5, k++) { if (Math.abs(path[i] - x) > want * 0.5 || Math.abs(path[i + 2] - z) > want * 0.5) break; if (path[i + 1] < 0.08) seg(path[i], path[i + 2], path[i + 5], path[i + 7], path[i + 3]); } T.lx = x; T.lz = z; }
    // 环绕贴图：把新进入视野的那一条先擦干净
    const S = T.size, N = T.rt.width, wipe = (ax: 0 | 1, from: number, to: number) => { let a0 = Math.floor((from / S) * N), n = Math.min(N, Math.ceil((to / S) * N) - a0 + 1); a0 = ((a0 % N) + N) % N; r.setClearColor(0, 1); T.rt.scissorTest = true; for (const [q, c] of [[a0, Math.min(n, N - a0)], [0, n - (N - a0)]]) if (c > 0) { if (ax) T.rt.scissor.set(0, q, N, c); else T.rt.scissor.set(q, 0, c, N); r.setRenderTarget(T.rt); r.clear(true, false, false); } T.rt.scissorTest = false; T.rt.scissor.set(0, 0, N, N); r.setRenderTarget(T.rt); };
    if (x > T.lx) wipe(0, T.lx + S / 2, x + S / 2); else if (x < T.lx) wipe(0, x - S / 2, T.lx - S / 2); if (z > T.lz) wipe(1, T.lz + S / 2, z + S / 2); else if (z < T.lz) wipe(1, z - S / 2, T.lz - S / 2);
    const dx = x - T.lx, dz = z - T.lz; if (dx * dx + dz * dz > 0) { if (ground) seg(T.lx, T.lz, x, z, R); T.lx = x; T.lz = z; } (this.gU.uTrk.value as THREE.Vector4).set(x, z, T.size, 0);
  }
  update(cam: THREE.PerspectiveCamera, susanA: number) { (this.skyU.iVP.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); (this.susan.material as THREE.RawShaderMaterial).uniforms.uA.value = susanA; }
}
const Pcam = new THREE.Camera();
void U;
