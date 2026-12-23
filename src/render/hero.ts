/** 主角「小未」：踩在毛线球上的卷毛小羊。
 * 身体网格和贴图由 tools/blender/build_hero.py 生成（连腿总高 = 1，脚底 y = 0，正面 +z）。
 * 坐标约定：rest = 归一化静止姿势；hero 空间 = 世界朝向、原点在脚下、以身高为单位。所有模拟都在 hero 空间里算，和真实尺寸无关。 */
import * as THREE from 'three';
import type { HeroLike, HeroState, Mood } from '../contracts';
import { TAU, angDiff, clamp, lerp, sat, smooth } from '../core/math';
import { b64, readJSON } from './assets';
import { GLSL_LIGHT, GLSL_NOISE, HEAD, LIGHT_U, NFW, U, pickU } from './shared';

type N3 = [number, number, number];
interface Meta {
  nv: number; ni: number; S: number; G: number; hip: number; ankle: number; neck: N3; face: number[]; fuse: N3; thr: N3; pom: N3; // fuse 引信线头，thr 线的朝向，pom 尾巴毛团的中心
  piv: Record<PartName, N3>; tip: Record<PartName, N3>; legs: { x: number; z: number }[]; ball: { c: N3; r: N3 }; ringBack: { y: [number, number]; z: number };
}
type PartName = 'earL' | 'earR' | 'hornL' | 'hornR' | 'knot' | 'bell' | 'tail';
const PARTS: PartName[] = ['earL', 'earR', 'hornL', 'hornR', 'knot', 'bell', 'tail']; // 编号从 1 起，和顶点里的部位号一致
const NODE = 10;       // 围巾每条的节点数
const SCARF_LEN = [0.78, 0.63];

/* ================= 着色器 ================= */
const DEFORM = /* glsl */ `
uniform vec4 uPv[8],uRo[8],uHd,uHip[4],uKn[4],uFt[4]; uniform vec3 uNk; uniform mat4 uBd; uniform mat3 uBn; uniform vec2 uLg[4],uLy,uYw; uniform float uBr;
vec3 rotA(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
// w: x 部位号 y 部位权重 z 跟头转的权重
void deform(inout vec3 p,inout vec3 n,vec4 w){
  int id=int(w.x*255.+.5);
  if(id>=8){ // 腿：胯 → 膝 → 脚的软管，蹄子另有朝向
    int i=id-8; float t=w.y; vec3 H=uHip[i].xyz,K=uKn[i].xyz,F=uFt[i].xyz,d=vec3(p.x-uLg[i].x,p.y>uLy.x?p.y-uLy.x:p.y<uLy.y?p.y-uLy.y:0.,p.z-uLg[i].y),r=vec3(uYw.x,0.,-uYw.y);
    d=vec3(d.x*uYw.x+d.z*uYw.y,d.y,-d.x*uYw.y+d.z*uYw.x); n=vec3(n.x*uYw.x+n.z*uYw.y,n.y,-n.x*uYw.y+n.z*uYw.x);
    vec3 a=mix(H,K,t),b=mix(K,F,t),c=mix(a,b,t),T=normalize(b-a),v=vec3(-T.z,0.,T.x); float cs=-T.y,q=1./(1.+max(cs,-.9)),s=smoothstep(.62,1.,t);
    vec3 d1=d*cs+cross(v,d)+v*dot(v,d)*q,n1=n*cs+cross(v,n)+v*dot(v,n)*q,d2=rotA(d,r,uFt[i].w),n2=rotA(n,r,uFt[i].w);
    p=c+mix(d1,d2,s); n=normalize(mix(n1,n2,s)); return;
  }
  if(id>0){ vec3 q=p-uPv[id].xyz; float a=uRo[id].w*w.y; vec3 k=uRo[id].xyz; p=uPv[id].xyz+rotA(q,k,a)*(1.+uPv[id].w*w.y); n=rotA(n,k,a); }
  float b=uBr*smoothstep(.10,.34,p.y)*smoothstep(.60,.42,p.y); p.xz*=1.+b; // 肚子一鼓一鼓
  p=uNk+rotA(p-uNk,uHd.xyz,uHd.w*w.z); n=rotA(n,uHd.xyz,uHd.w*w.z);
  p=(uBd*vec4(p,1.)).xyz; n=normalize(uBn*n);
}
`;
const VHEAD = `${HEAD}uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform vec3 cameraPosition; ${DEFORM}`;
/* vH：烧着的线头；vT：引信那截红棉线 */
const BODY_VS = /* glsl */ `${VHEAD}
in vec3 position; in vec4 normal; in vec2 uv; in vec4 aW; uniform vec3 uFuse;
out vec3 vP,vN,vO; out vec2 vU; out float vAO,vH,vT;
void main(){ vec3 p=position,n=normal.xyz; vO=p; vU=uv; vAO=normal.w; vH=smoothstep(.036,.006,distance(p,uFuse)); vT=abs(aW.x*255.-7.)<.5&&aW.w<.3?1.:0.; deform(p,n,aW);
  vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; vN=n; gl_Position=projectionMatrix*viewMatrix*w; }`;
const BUMP = /* glsl */ `
vec3 bumpN(vec3 N,vec3 p,vec2 uv,vec2 m){ vec3 a=dFdx(p),b=dFdy(p); vec2 c=dFdx(uv),d=dFdy(uv); vec3 x=cross(b,N),y=cross(N,a),T=x*c.x+y*d.x,B=x*c.y+y*d.y; float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-32)); return normalize(T*(m.x*k)+B*(m.y*k)+N*sqrt(max(0.,1.-dot(m,m)))); }
`;
/** 烟花在光滑表面上的反光 */
const SPEC = /* glsl */ `
vec3 fwSpec(vec3 wp,vec3 R,float pw){ vec3 s=vec3(0.); for(int i=0;i<${NFW};i++){vec3 d=uFwPos[i].xyz-wp;float l=length(d);s+=uFwCol[i]*pow(max(dot(R,d/l),0.),pw)/(1.+pow(l*uFwPos[i].w,2.));} return s; }
vec3 fill(vec3 N,vec3 V,float ao){ float d=clamp(dot(N,V)*.6+.4,0.,1.); return (uKeyCol*vec3(.21,.23,.27)+uSkyCol*.55)*d*d*mix(.35,1.,ao); }
vec3 envAt(vec3 R){ return mix(uGndCol*1.6+vec3(.10,.035,.012),uSkyCol*1.7,smoothstep(-.35,.55,R.y))+uKeyCol*(1.1*pow(max(dot(R,uKeyDir),0.),5.)+4.*pow(max(dot(R,uKeyDir),0.),46.)); }
`;
const FHEAD = `${HEAD}uniform vec3 cameraPosition; ${GLSL_NOISE} ${GLSL_LIGHT} ${SPEC} uniform sampler2D uWool; uniform vec4 uSpk; uniform float uSelfE,uLod; vec3 spark(vec3 wp,vec3 N,vec3 a){ if(uSpk.w<=0.) return vec3(0.); vec3 d=(uSpk.xyz-wp)*uSpk.w; float l=length(d); return a*vec3(5.2,1.75,.42)*uSelfE*clamp(dot(N,d)/l*.6+.4,0.,1.)/(1.+pow(l/.085,2.)*(1.+l*3.)); } layout(location=0) out vec4 oC;`;
const BODY_FS = /* glsl */ `${FHEAD} ${BUMP}
uniform sampler2D uMap,uNrm; uniform float uEmber,uBlush; uniform vec3 uChk;
in vec3 vP,vN,vO; in vec2 vU; in float vAO,vH,vT;
void main(){
  vec3 V=normalize(cameraPosition-vP),G=normalize(vN); if(!gl_FrontFacing) G=-G; vec4 T=texture(uMap,vU); float fz=T.a; // a：毛茸程度，羊毛 1、皮肤 .8、角 .5、铃铛 .27
  vec2 m=vec2(texture(uNrm,vec2(vU.x*.5,vU.y)).g,texture(uNrm,vec2(vU.x*.5+.5,vU.y)).g)*2.-1.; vec3 N=bumpN(G,vP,vU,vec2(m.x,-m.y));
  float metal=smoothstep(.42,.30,fz),horn=smoothstep(.12,.04,abs(fz-.52)),skin=smoothstep(.06,.02,abs(fz-.80)),wool=smoothstep(.86,.98,fz);
  // 绒毛细节：两层羊毛噪点，按 uv 铺（uv 密度基本均匀）
  float w1=texture(uWool,vU*5.3).r-.5,w2=texture(uWool,vU*11.7+.31).r-.5,wo=(w1*.7+w2*.45)*(1.-metal);
  vec3 alb=T.rgb*(1.+wo*mix(.22,.34,wool)); N=normalize(N+(vec3(w1,w2,-w1)*.30)*(1.-metal)*mix(.5,1.,wool));
  // 腮红：害羞、高兴时更红
  float ck=exp(-dot(vec2(abs(vO.x)-uChk.x,vO.y-uChk.y),vec2(abs(vO.x)-uChk.x,vO.y-uChk.y))/(uChk.z*uChk.z))*step(.1,vO.z)*skin; alb=mix(alb,alb*vec3(1.05,.62,.58),clamp(ck*uBlush,0.,1.));
  float vA=clamp(vAO,0.,1.),ao=mix(.12,1.,vA*vA*.55+vA*.45);
  vec3 c=shade(vP,N,V,alb,ao,mix(.25,1.,fz)*(.85+wo),1.)+alb*fill(N,V,ao)*mix(1.,1.45,skin);
  // 羊毛和皮肤透一点光；毛线球往上反一点红
  float bk=clamp(dot(-G,uKeyDir)*.6+.4,0.,1.); c+=alb*uKeyCol*(wool*vec3(.10,.075,.055)+skin*vec3(.16,.05,.03))*bk*ao;
  c+=alb*vec3(.40,.075,.055)*(dot(uKeyCol,vec3(.33))+.12)*smoothstep(.40,.02,vO.y)*clamp(.35-.65*N.y,0.,1.)*mix(.4,1.,ao);
  c+=alb*vT*(uKeyCol*.26+uSkyCol*.5)*(.55+.45*dot(N,V)); // 棉线又细又总在背光面，自己带一点光，免得发黑
  vec3 R=reflect(-V,N),H=normalize(V+uKeyDir);
  if(metal>.01){ float fr=.62+.38*pow(1.-max(dot(N,V),0.),3.); vec3 F0=mix(pow(T.rgb,vec3(1.35)),vec3(.95,.60,.20)*dot(T.rgb,vec3(.5)),.35); float kd=max(dot(R,uKeyDir),0.); vec3 E=uSkyCol*mix(.6,2.6,smoothstep(-.1,.9,R.y))+uKeyCol*(1.25*pow(kd,3.)+7.*pow(kd,70.)*smoothstep(35.,150.,uLod)+.65*exp(-R.y*R.y*30.))+uKeyCol*vec3(.62,.13,.08)*smoothstep(.05,-.75,R.y); vec3 M=F0*(E*1.55+fwSpec(vP,R,24.)*2.4)*fr*mix(.45,1.,ao)+alb*(.10*uSkyCol+.12*uKeyCol+fill(N,V,1.)*.9); c=mix(c,M,metal); }
  c+=horn*alb*(pow(max(dot(N,H),0.),22.)*uKeyCol*.75+fwSpec(vP,R,10.)*.35)*ao;
  if(vH>0.&&uEmber>.003){ float e=vH*uEmber,f=.75+.25*sin(uTime*37.)*sin(uTime*23.+vO.y*400.); c=mix(c,vec3(13.,4.6,.9)*f,clamp(e*1.6-.25,0.,1.)); }
  c+=spark(vP,N,alb); oC=vec4(fogIt(c,vP,V),1.);
}`;
const DEPTH_FS = `${HEAD} layout(location=0) out vec4 o; void main(){o=vec4(1.);}`;

/* 脸：眼珠、眯眼线、眉毛、嘴。全部贴着脸的曲面生成，不会悬空。aF: x 种类 y 左右 z,w 参数 */
const FACE_VS = /* glsl */ `${VHEAD}
in vec4 aF; uniform float uFc[21],uT,uLod; uniform vec2 uSG; // S、G：归一化坐标换回源坐标
uniform vec4 uE0,uE1,uE2,uE3,uBw,uMo,uMo2; // E0 眼睛位置和大小 E1 睁眼、眼皮、眼皮斜度、瞳孔 E2 线眼四种形状 E3 线眼粗细、转角、视线
out vec3 vP,vN; out vec4 vF; out vec2 vL; flat out int vK;
float fz(vec2 p){ float X=p.x/uSG.x/.2,Y=(p.y/uSG.x+uSG.y-.06)/.2,s=0.,a=1.; int k=0; for(int i=0;i<6;i++){float b=1.; for(int j=0;j<6-i;j++){s+=uFc[k]*a*b;b*=Y;k++;} a*=X;} return s*uSG.x; }
vec3 fn(vec2 p){ const float e=.004; float z=fz(p); return normalize(vec3(z-fz(p+vec2(e,0.)),z-fz(p+vec2(0.,e)),e)); }
vec3 on(vec2 p,float h){ return vec3(p,fz(p))+fn(p)*h; }
vec2 eyeC(float s){ float u=s*2.-1.,q=1.-u*u; vec2 a=vec2(u*1.08,.10-.62*q),b=vec2(u*1.08,.78*q-.34),c=vec2(1.-abs(u)*1.75,u*.74); c.x+=.22*exp(-u*u*60.)*-1.; // ∪ ∩ ＞
  float r=.08+1.12*pow(s,.88),th=s*TAU2+uE3.y; vec2 d=vec2(cos(th),sin(th))*r; return a*uE2.x+b*uE2.y+c*uE2.z+d*uE2.w; }
vec2 mouthC(float s){ float th=s*6.28319,x=cos(th),y=sin(th),b=uMo.y*(x*x-.5)+uMo2.x*sin(x*7.4+uT*uMo2.y); return vec2(x*uMo.x,b+(y>0.?uMo.w:uMo.z)*sign(y)*pow(abs(y),.8)); }
void main(){
  int k=int(aF.x+.5); float sd=aF.y,a=aF.z,b=aF.w; vK=k; vL=vec2(sd,a); vF=vec4(0.); vec3 p,n; vec2 E=vec2(uE0.x*sd,uE0.y)+uE3.zw;
  if(k==0){ // 眼珠：半颗珠子；上眼皮用一条斜线把它削平
    vec2 e=vec2(cos(b),sin(b))*a,q=e; float lid=1.-uE1.y+uE1.z*e.x*sd; q.y=min(q.y,lid)*uE1.x; float cut=smoothstep(lid+.45,lid-.25,e.y),hz=uE0.z*.62*mix(.45,1.,uE1.x); vec2 c=E+q*uE0.zw; vec3 N0=fn(c),X=normalize(cross(vec3(0,1,0),N0)),Y=cross(N0,X);
    p=on(c,hz*(sqrt(max(0.,1.-a*a))*mix(.55,1.,cut)-.16)); n=normalize(X*e.x*.75+Y*e.y*.75/max(uE1.x,.35)+N0*max(.08,sqrt(max(0.,1.-a*a)))); vF=vec4(e,uE1.w,uE1.x);
  } else if(k<=3){ // 毛线条：1 眯眼 2 眉毛 3 嘴
    vec2 c,d; float r; const float h=.004;
    if(k==1){ c=eyeC(a); d=eyeC(min(a+h,1.))-eyeC(max(a-h,0.)); c*=uE0.zw*vec2(sd,1.); d*=uE0.zw*vec2(sd,1.); c+=E; r=uE3.x*mix(1.,.68,uE2.w)*mix(1.,sqrt(max(0.,1.-pow(abs(a*2.-1.),6.))),.9); }
    else if(k==2){ float u=a*2.-1.; vec2 z=vec2(u*.034,-.010*u*u); float cs=cos(uBw.y),sn=sin(uBw.y); z=mat2(cs,sn,-sn,cs)*z; c=vec2((uE0.x+z.x)*sd,uE0.y+uBw.z+z.y); vec2 t=mat2(cs,sn,-sn,cs)*vec2(.034,-.020*u); d=vec2(t.x*sd,t.y); r=uBw.x*sqrt(max(0.,1.-pow(abs(u),3.)))*mix(1.,.72,a); }
    else { c=mouthC(a); d=mouthC(a+h)-mouthC(a-h); c+=vec2(uMo2.z,uMo2.w); r=.0030+.0026*smoothstep(.012,.030,uMo.x); }
    if(r>.0012) r=max(r,.42/uLod); vec2 t=d/max(length(d),1e-6),q=vec2(-t.y,t.x); vec3 N0=fn(c); vec3 S0=normalize(vec3(q,0.)-N0*dot(vec3(q,0.),N0)); p=on(c,r*.25)+(S0*cos(b)+N0*sin(b))*r; n=normalize(S0*cos(b)+N0*sin(b)); vF=vec4(a,b,r,0.);
  } else { // 张开的嘴里
    float th=acos(clamp(a,-1.,1.)); vec2 up=mouthC(th/6.28319),dn=mouthC(1.-th/6.28319),c=mix(up,dn,b)+uMo2.zw; p=on(c,.0012); n=fn(c); vF=vec4(a,b,length(up-dn),0.);
  }
  deform(p,n,vec4(0.,0.,1.,0.)); vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; vN=n; gl_Position=projectionMatrix*viewMatrix*w; if(k==0&&uE1.x<.05) gl_Position=vec4(2.,2.,2.,1.);
}`.replace('TAU2', '13.2');
const FACE_FS = /* glsl */ `${FHEAD}
uniform vec4 uHl; in vec3 vP,vN; in vec4 vF; in vec2 vL; flat in int vK; // uHl: 高光偏移 xy、星星眼、亮度
void main(){
  vec3 V=normalize(cameraPosition-vP),N=normalize(vN),R=reflect(-V,N); vec3 c;
  if(vK==0){
    vec2 e=vF.xy; float r=length(e),pu=vF.z,aa=fwidth(r)*1.2+.01; float wh=smoothstep(pu-aa,pu+aa,length(e-uHl.xy*.35))*smoothstep(1.02,.90,r); // 瞪眼时露出一圈白毡
    vec3 dark=vec3(.013,.009,.010)+vec3(.20,.075,.03)*pow(clamp(1.-abs(r-.72)*2.6,0.,1.),2.)*smoothstep(.1,-.8,e.y)*.55;
    c=dark*(uSkyCol*2.+uKeyCol*1.6)+envAt(R)*(.045+.35*pow(1.-max(dot(N,V),0.),4.))+fwSpec(vP,R,90.)*1.4*smoothstep(35.,150.,uLod);
    vec3 w=shade(vP,N,V,vec3(.93,.90,.86),1.,.25,1.); c=mix(c,w,wh);
    // 高光：一大一小，激动时变成小星星
    float hs=clamp(pu*1.12,.5,1.); vec2 h1=(e/hs-vec2(-.30,.36)-uHl.xy*.25)/vec2(.235,.27),h2=(e/hs-vec2(.34,-.34)-uHl.xy*.18)/.115; float s=uHl.z; float st1=length(h1)*mix(1.,.55+.62*abs(sin(atan(h1.y,h1.x)*2.)),s*.85),f=fwidth(length(h1))+.08; float hi=smoothstep(1.+f,1.-f,st1)+.75*smoothstep(1.35,.65,length(h2)); c=mix(c,vec3(1.35,1.27,1.14)*uHl.w,clamp(hi,0.,1.)*(vF.w>.3?1.:0.)*mix(.2,1.,smoothstep(38.,110.,uLod)));
  } else if(vK==4){ float u=vF.x,v=vF.y; vec2 q=vec2(u*.95,(v-1.05)*1.25); float tg=smoothstep(.92,.74,length(q)); vec3 a=mix(vec3(.105,.012,.014),vec3(.80,.20,.19),tg)*mix(.45,1.,v); c=shade(vP,N,V,a,.75,.1,1.); if(vF.z<.0035) discard; }
  else { float tw=.5+.5*cos(vF.x*(vK==3?150.:90.)+vF.y*1.4),fb=texture(uWool,vec2(vF.x*1.3+vL.x*.2,vF.y*.12)).r-.5; vec3 a=vK==3?vec3(.33,.062,.040):vK==2?vec3(.22,.105,.055):vec3(.040,.022,.020); a*=mix(.62,1.25,tw)*(1.+fb*.7); if(vF.z<.0012) discard; c=shade(vP,N,V,a,.9,.45,1.); }
  oC=vec4(fogIt(c,vP,V),1.);
}`;

/* 围巾尾巴：四股胖平针 + 流苏 + 颈后的结。aS: x 种类(0/1 带子 2/3 流苏 4 结) y 沿长度 zw 截面 */
const SCARF_VS = /* glsl */ `${VHEAD}
#define M ${NODE}
in vec4 aS; in vec4 aT; uniform vec3 uN[${NODE * 2}],uB[${NODE * 2}],uKc; uniform float uT,uLod; uniform vec2 uLen;
out vec3 vP,vN; out vec2 vU; out float vAO; flat out int vK;
void chain(int k,float t,out vec3 c,out vec3 T,out vec3 B){ float f=clamp(t,0.,.99999)*float(M-1); int i=int(f); f-=float(i); int o=k*M; vec3 a=uN[o+max(i-1,0)],b=uN[o+i],d=uN[o+i+1],e=uN[o+min(i+2,M-1)]; vec3 q=.5*(d-a),r=.5*(e-b); if(i==0)q=(d-b); if(i==M-2)r=(d-b); float g=f*f,h=g*f; c=(2.*h-3.*g+1.)*b+(h-2.*g+f)*q+(-2.*h+3.*g)*d+(h-g)*r; T=normalize((6.*g-6.*f)*b+(3.*g-4.*f+1.)*q+(6.*f-6.*g)*d+(3.*g-2.*f)*r); B=mix(uB[o+i],uB[o+i+1],f); B=normalize(B-T*dot(B,T)); }
void main(){
  int k=int(aS.x+.5); vK=k; vec3 p,n,c,T,B; vAO=1.;
  if(k<4){ int s=k&1; float L=s==0?uLen.x:uLen.y; chain(s,aS.y,c,T,B); vec3 Z=cross(B,T);
    if(k<2){ float g=smoothstep(0.,.20,aS.y),hw=.060*mix(.52,1.,g),x=aS.z; hw*=1.+.018*sin(aS.y*L*${(34 * 6.2832).toFixed(1)})*abs(x); float cup=.012*(x*x-.35)*mix(2.4,1.,g); p=c+B*x*hw+Z*(aS.w*.0135+cup); n=normalize(B*(aT.x*mix(smoothstep(70.,220.,uLod),1.,1.-abs(aT.y))-aT.y*x*.30)+Z*aT.y); /* 远处把一棱一棱的起伏抹平；边上的法线不能动，不然会变成零向量 */ vU=vec2(x*.5+.5,aS.y*L); vAO=mix(.40,1.,smoothstep(0.,.13,aS.y)); }
    else { float q=aT.z,u=aT.w,ph=u*17.3+float(s)*2.1,fa=smoothstep(110.,45.,uLod); // q 沿流苏 0~1，u 第几根；fa 远处把几根并成一片，不然比一个像素还细，会一闪一闪
      c+=B*u*.050*(1.+.16*q); c+=(B*sin(uT*3.1+ph)+Z*sin(uT*4.3+ph*1.7))*.010*q*q+(B*fract(ph*.37)-B*.5+Z*fract(ph*.73)-Z*.5)*.020*q*(1.-fa); float r=.0104*mix(mix(1.,.72,q),1.25,fa)*(1.+.45*exp(-pow((q-.10)/.07,2.)))*(q>.99?.35:1.); p=c+(B*aS.z+Z*aS.w)*r; n=B*aS.z+Z*aS.w; vU=vec2(atan(aS.w,aS.z)/6.283,q*2.); vAO=mix(.55,1.,q); }
  } else { vec3 q=vec3(aS.y,aS.z,aS.w),e=vec3(.054,.056,.040); p=uKc+q*e*(1.+.08*cos(atan(q.y,q.x)*2.)); n=normalize(q/e); vU=vec2(q.y*.40+.5,q.x*.060+.03); vAO=.5+.5*smoothstep(.5,-.6,q.z); deform(p,n,vec4(0.,0.,.5,0.)); }
  vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; vN=normalize(n); gl_Position=projectionMatrix*viewMatrix*w;
}`;
const SCARF_FS = /* glsl */ `${FHEAD} ${BUMP}
in vec3 vP,vN; in vec2 vU; in float vAO; flat in int vK;
// 平针：每列一串 V 字，两股胖毛线斜着扣在一起
float kn(vec2 p){ float x=fract(p.x)-.5,u=abs(x)*2.,y=fract(p.y-u*.70),a=(u-.50)*1.9,b=(y-.5)*1.75; return sqrt(max(0.,1.-a*a*.92))*sqrt(max(0.,1.-b*b*.62)); }
void main(){
  vec3 V=normalize(cameraPosition-vP),N=normalize(vN); float h,fb; vec3 a;
  if(vK==2||vK==3){ float tw=mix(.62,.5+.5*cos(vU.x*6.283*2.+vU.y*21.),smoothstep(80.,240.,uLod)); fb=texture(uWool,vec2(vU.x,vU.y*.8)).r-.5; h=tw; a=vec3(.50,.018,.014)*mix(.42,1.18,tw); }
  else { vec2 q=vec2(vU.x*4.,vU.y*34.); const float e=.06; h=kn(q); float gx=h-kn(q+vec2(e,0.)),gy=h-kn(q+vec2(0.,e)); float lod=smoothstep(.48,.15,max(length(dFdx(q)),length(dFdy(q)))); N=bumpN(N,vP,vU,clamp(vec2(gx,gy)*3.0*lod,-.72,.72)); float u=abs(fract(q.x)-.5)*2.; fb=texture(uWool,vec2(q.x*.27+u*.1,q.y*.07)).r-.5; float st=.5+.5*sin((q.y-u*.70)*6.283*3.+u*9.); h=mix(.72,h,lod); a=vec3(.52,.018,.014)*mix(.26,1.16,h)*(.88+.20*st*lod); }
  a*=1.+fb*.7; a+=vec3(.05,.012,.010)*max(fb,0.); float ao=clamp(vAO,0.,1.)*mix(.5,1.,h);
  vec3 c=shade(vP,N,V,a,ao,.85+fb,1.)+a*fill(N,V,ao); c+=a*uKeyCol*vec3(.30,.10,.08)*clamp(dot(-N,uKeyDir)*.7+.3,0.,1.)*vAO; c+=spark(vP,N,a); oC=vec4(fogIt(c,vP,V),1.);
}`;

/* 毛茸茸的软边：几千根小卷毛。uLod = 主角在屏幕上的像素高度，越小卷得越贴身、根数越少，不到 40 像素就不画，免得闪。
 * 多重采样时按透明度盖采样点，边缘是软的；没有多重采样就随机抽稀 */
const FUR_VS = /* glsl */ `${VHEAD}
in vec2 position; in vec3 iP; in vec4 iN,iW,iR; in vec2 iU; uniform float uLod,uCnt,uH,uSoft,uFluff; uniform vec3 uLag;
out vec3 vP,vN; out vec2 vU; out float vS,vAO,vA; flat out float vF;
void main(){
  vec3 r0=normalize(cross(iN.xyz,abs(iN.y)<.9?vec3(0,1,0):vec3(1,0,0))),r1=cross(iN.xyz,r0); float an=iR.x*6.28319; vec3 p=iP,n=iN.xyz,p2=iP,d=r0*cos(an)+r1*sin(an); deform(p,n,iW); deform(p2,d,iW);
  float s=position.y,px=1./uLod,nr=smoothstep(110.,430.,uLod),g=clamp((uCnt-float(gl_InstanceID))/(uCnt*.3+1.),0.,1.); // g：根数变化时，最后那些慢慢长出来、缩回去；抽稀要整根一起判断，不能带 s，否则半根被扔掉会拉成长丝
  // R 卷的半径（也就是绒边的厚度），k 一共转过多少角度，越到梢卷得越紧
  float R=iW.w*mix(.0100,.0050+.0088*iR.y,nr)*(1.+mix(.5,1.2,nr)*uFluff)*g,k=mix(1.6+.9*iR.z,2.1+3.3*iR.z,nr)*(1.-.4*uFluff),th=k*s*(.8+.2*s),c=R*(1.-.32*s);
  vec3 q=p+n*(sin(th)*c+R*.55*s)+d*((1.-cos(th))*c)+uLag*(R*k*s*s),T=normalize(n*(cos(th)+.18)+d*sin(th)+uLag*s);
  vec4 w=modelMatrix*vec4(q,1.); vec3 E=cameraPosition-w.xyz; float wd=.0022*(1.-.5*s),mn=px*mix(.8,1.1,uSoft),cv=clamp(wd/mn,0.,1.); vA=mix(1.,pow(cv,.45)*mix(.95,.55,s),uSoft); if(g<=0.||(uSoft<.5&&fract(iR.w*7.31)>pow(clamp(.00165/mn,0.,1.),.6))){gl_Position=vec4(2.,2.,2.,1.);return;}
  w.xyz+=normalize(cross(T,E))*position.x*max(wd,mn)*.5*uH; vP=w.xyz; vN=normalize(n+T*.6); vU=iU; vS=s; vAO=iN.w; vF=iW.w; gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FUR_FS = /* glsl */ `${FHEAD} uniform sampler2D uMap; in vec3 vP,vN; in vec2 vU; in float vS,vAO,vA; flat in float vF;
void main(){ vec3 V=normalize(cameraPosition-vP),N=normalize(vN); vec3 a=textureLod(uMap,vU,2.).rgb; a=mix(a,vec3(.87,.75,.58),.55*smoothstep(.75,.9,vF))*mix(.86,1.06,vS); float k=clamp(vAO,0.,1.),ao=mix(mix(.12,1.,k*k*.55+k*.45),1.,.25+.55*clamp(vS,0.,1.)); vec3 c=shade(vP,N,V,a,ao,.30,1.)+a*fill(N,V,ao);
  c+=a*uKeyCol*vS*(.05+.42*pow(clamp(dot(-V,uKeyDir)*.5+.5,0.,1.),4.)); c+=spark(vP,N,a); oC=vec4(fogIt(c,vP,V),vA); }`;

/* 引线上的火星：一颗星芒 + 往后甩的火花。只画够亮的像素并写深度，后画的天空、地面盖不掉它；光晕交给后期泛光 */
const GLOW_VS = /* glsl */ `${HEAD}uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform vec3 cameraPosition,uTip,uVel; uniform float uT,uEmber; in vec2 position; in vec2 iA; out vec2 vQ; out vec3 vC; flat out float vK; ${GLSL_NOISE}
void main(){ vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),Z=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); vec3 c=uTip,q; vK=iA.x; vQ=position; float fl=.78+.22*sin(uT*41.)*sin(uT*27.3+1.);
  if(iA.x<.5){ q=(X*position.x+Y*position.y)*.135*mix(.35,1.,uEmber)*fl+Z*.02; vC=vec3(13.,5.,1.2)*mix(.5,1.,uEmber)*fl; }
  else { float T=.24+.30*h11(iA.y*7.1),a=uT/T+iA.y*3.7,i=floor(a),f=a-i; vec3 r=h31(i*1.37+iA.y*19.3)*2.-1.; vec3 v=normalize(r+vec3(0.,.35,0.))*(.35+.55*h11(i+iA.y*5.))-uVel*.42; v.y-=1.5*f*T; c+=v*f*T; float life=(1.-f)*step(h11(i*3.1+iA.y),uEmber*1.1); vec3 F=normalize(cameraPosition-(modelMatrix*vec4(c,1.)).xyz),D=v-F*dot(v,F); D=normalize(D+1e-5); vec3 S=normalize(cross(D,F)); q=(D*position.y*(.010+.014*length(v))+S*position.x*.0055)*(.4+.6*life); vC=mix(vec3(9.,2.2,.4),vec3(13.,8.,3.),life)*life; }
  gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(c+q,1.); }`;
const GLOW_FS = /* glsl */ `${HEAD} in vec2 vQ; in vec3 vC; flat in float vK; uniform float uT; layout(location=0) out vec4 o; ${GLSL_NOISE}
void main(){ float r=length(vQ),a; if(r>1.) discard;
  if(vK<.5){ float an=atan(vQ.y,vQ.x),fr=floor(uT*22.); a=exp(-r*11.)*1.5; for(int i=0;i<5;i++){ float g=(float(i)+h11(float(i)*7.7+fr)*.9)*.6283,l=.40+.60*h11(float(i)*3.3+fr*1.7); vec2 d=vec2(cos(g),sin(g)); float x=abs(dot(vQ,vec2(-d.y,d.x))),y=abs(dot(vQ,d)); a+=exp(-x*62.)*smoothstep(l,0.,y)*.62; } a*=smoothstep(1.,.6,r); }
  else a=smoothstep(1.,.0,r);
  vec3 c=vC*a; if(max(c.r,c.g)<.9) discard; o=vec4(c,1.); }`;

/* ================= 姿势 ================= */
/** 一帧姿势。每种心情各自算一份，再按权重混合，所以切换总是连续的 */
const POSE = {
  bx: 0, by: 0, bz: 0, q: 1, l: 1, pit: 0, rol: 0, yw: 0,        // 身体：位移、竖向伸缩、前后拉长、俯仰、侧倾、偏航
  hp: 0, hy: 0, hr: 0, br: 0, air: 0,                             // 头：点头、转头、歪头；肚子；脚跟身体走的程度
  ep: 0, es: 0, wag: 0, wx: 0, wy: 0, wz: 0, gv: 1, wv: 0, fz: 0, // 耳朵抬起、后掠；尾巴；附加风（羊自己的朝向）；围巾重力、波浪；炸毛
  op: 1, ss: 1, sq: 1, pu: 1.4, lid: 0, la: 0, st: 0,             // 眼：睁开、大小、高宽比、瞳孔（>1 全黑）、上眼皮、斜度、线眼
  s0: 0, s1: 0, s2: 0, s3: 0, lx: 0, ly: 0, star: 0,              // 线眼形状 ∪ ∩ ＞ 蚊香；视线；星星眼
  bw: 0, ba: 0, bh: 0, mw: 1, mc: 1, mo: 0, mt: 0, mv: 0, bl: 0,  // 眉毛：粗细、角度、高度；嘴：宽、弯、张开（下、上）、波浪；腮红
};
type Pose = typeof POSE; type Key = keyof Pose; const KEYS = Object.keys(POSE) as Key[];
const MOODS: Mood[] = ['sleep', 'idle', 'run', 'dash', 'bump', 'happy', 'scared', 'fly', 'float'];
interface Ctx { t: number; mt: number; sp: number; ph: number; lookY: number; lookX: number; jump: number; big: boolean; Rb: number; rest: { x: number; z: number }[] }
const sin = Math.sin, cos = Math.cos, PI = Math.PI;
/** 球面上的落脚高度 */
const ballY = (x: number, z: number, R: number) => Math.sqrt(Math.max(0, R * R - x * x - z * z)) - R;

/** 站着：四脚贴在球面上 */
function legsStand(L: Float64Array, c: Ctx, dx = 0, dz = 0) { for (let i = 0; i < 4; i++) { const r = c.rest[i], x = r.x + Math.sign(r.x) * dx, z = r.z + Math.sign(r.z) * dz, o = i * 4; L[o] = x; L[o + 1] = ballY(x, z, c.Rb); L[o + 2] = z; L[o + 3] = Math.asin(clamp(z / c.Rb, -0.8, 0.8)); } }
/** 倒着蹬：球顶往前走，踩住时脚跟着球面从后滑到前，抬起来再收回去。对角的两条腿同相 */
function legsTrot(L: Float64Array, c: Ctx, A: number, lift: number, wide = 0) {
  for (let i = 0; i < 4; i++) {
    const r = c.rest[i], o = i * 4, f = (c.ph + (i === 0 || i === 3 ? 0 : 0.5) + (i < 2 ? 0.04 : -0.04) + 2) % 1, st = f < 0.54, u = st ? f / 0.54 : (f - 0.54) / 0.46, e = u * u * (3 - 2 * u);
    const z = r.z * 0.92 + (st ? lerp(-A, A, u) : lerp(A, -A, e)), x = r.x + Math.sign(r.x) * wide, up = st ? 0 : sin(u * PI) * lift; L[o] = x; L[o + 1] = ballY(x, z, c.Rb) + up; L[o + 2] = z; L[o + 3] = Math.asin(clamp(z / c.Rb, -0.8, 0.8)) + (st ? 0 : sin(u * PI) * 0.75);
  }
}
type MoodFn = (p: Pose, L: Float64Array, c: Ctx) => void;
const walk = (p: Pose, L: Float64Array, c: Ctx, k: number) => { // 小碎步：身体颠、前后点、左右摇
  const s = Math.min(c.sp, 1.35), a = c.ph * TAU, B = (0.012 + 0.026 * s) * k; legsTrot(L, c, (0.035 + 0.062 * s) * k, (0.030 + 0.040 * s) * k);
  p.by = B * (0.35 + cos(a * 2 + 0.6)); p.q = 1 + 0.052 * k * s * cos(a * 2 + 0.1); p.pit = 0.05 * s + 0.052 * k * sin(a * 2 - 0.4); p.rol = 0.062 * k * sin(a); p.hp = -0.03 * s - 0.075 * k * sin(a * 2 - 1.3); p.hr = -0.05 * k * sin(a - 0.5); p.hy = 0.035 * k * sin(a + 0.4); p.wag = 0.35 * k * sin(a);
};
/** 站着不动时也有一丝风，围巾轻轻飘 */
const breeze = (p: Pose, t: number, k: number) => { const g = 0.75 + 0.45 * sin(t * 0.47) + 0.25 * sin(t * 1.13 + 2); p.wx = k * g * (0.95 * sin(t * 0.61) + 0.45 * sin(t * 1.57 + 1)); p.wz = -k * g * 1.15; p.wy = k * g * 0.45; p.gv = 1 - 0.22 * k; };
const MOOD: Record<Mood, MoodFn> = {
  idle(p, L, c) {
    const t = c.t, m = smooth(0.03, 0.25, c.sp); if (m > 0.001) walk(p, L, c, m); const S = SCR2; legsStand(S, c); for (let i = 0; i < 16; i++) L[i] = m > 0.001 ? lerp(S[i], L[i], m) : S[i]; const k = 1 - m;
    p.br = 0.012 * k * sin(t * 2.3); p.q = lerp(1 + 0.012 * sin(t * 2.3 + 0.5), p.q, m); p.bx = 0.007 * k * sin(t * 0.9); p.rol += k * (0.022 * sin(t * 0.9 + 0.3) + 0.012 * sin(t * 2.17)); p.pit += k * 0.016 * sin(t * 1.27);
    p.hy += c.lookY; p.hp += k * (c.lookX + 0.018 * sin(t * 1.1)); p.hr += k * (0.05 * sin(t * 0.61) + c.lookY * 0.22); p.lx = c.lookY * 0.012; p.wag += k * 0.38 * sin(t * 9) * smooth(0.35, 0.8, sin(t * 0.53)); breeze(p, t, 0.66 * k);
  },
  run(p, L, c) { const m = smooth(0.02, 0.2, c.sp); if (m < 1) MOOD.idle(p, L, c); else walk(p, L, c, 1); p.hy += c.lookY * 0.3; const j = smooth(0.55, 1, c.sp); p.mo = 0.013 * j; p.mc = 1.1; p.es = 0.12 * c.sp; },
  dash(p, L, c) {
    const a = c.ph * TAU; legsTrot(L, c, 0.125, 0.075); p.l = 1.17; p.q = 0.95 + 0.03 * cos(a * 2); p.pit = 0.20 + 0.03 * sin(a * 2); p.bz = 0.03; p.by = 0.008 + 0.014 * cos(a * 2); p.rol = 0.03 * sin(a); p.hp = -0.17 + 0.03 * sin(a * 2 + 1); p.es = 0.5; p.ep = -0.12; p.wz = -3.2;
    p.lid = 0.62; p.la = 0.52; p.sq = 0.98; p.ss = 1.08; p.bw = 0.0082; p.ba = -0.42; p.bh = 0.041; p.mw = 0.92; p.mc = 0.9; p.mo = 0.007; p.bl = 0.35;
  },
  bump(p, L, c) {
    const t = c.mt, hit = Math.exp(-t * 5.5), wob = Math.exp(-t * 1.3); walk(p, L, c, 0.35 * smooth(0, 0.3, c.sp)); const S = SCR2; legsStand(S, c, 0.035, 0.03); for (let i = 0; i < 16; i++) L[i] = lerp(S[i], L[i], 0.3 * smooth(0, 0.3, c.sp));
    p.l = 1 - 0.36 * hit * cos(t * 17); p.q = 1 + 0.10 * hit * cos(t * 17) - 0.03; p.pit = -0.16 * hit; p.rol = 0.13 * wob * sin(t * 8.5); p.hr = 0.20 * wob * sin(t * 8.5 - 0.9); p.hy = 0.16 * wob * cos(t * 8.5 - 0.9); p.hp = 0.10 * hit;
    const d = smooth(0.42, 0.56, t); p.op = 0; p.st = 1; p.s2 = 1 - d; p.s3 = d; p.ss = 1.14 + 0.12 * d; p.sq = 0.92; p.mw = 0.78; p.mc = -0.25; p.mv = 0.0058; p.mo = 0.010 * hit; p.bl = 0.5; p.es = -0.3 * hit; p.fz = 0.9 * wob;
  },
  happy(p, L, c) { // 一个大转圈，接两个小蹦
    const u = c.jump, g = c.big ? 0.24 : 0.34, k = c.big ? 1 : 0.55, air = u > g ? (u - g) / (1 - g) : 0, y = 4 * air * (1 - air), cr = u < g ? sin((u / g) * PI) : 0; legsStand(L, c, 0.016 * cr);
    p.by = 0.30 * k * y; p.q = 1 - 0.18 * cr + 0.11 * k * (u > g ? Math.abs(1 - 2 * air) : 0); p.air = u > g ? Math.min(1, y * 2.2) : 0; for (let i = 0; i < 4; i++) { const o = i * 4; L[o + 1] += 0.055 * k * y; L[o] *= 1 + 0.35 * k * y; L[o + 2] *= 1 + 0.40 * k * y; L[o + 3] += (i < 2 ? -0.5 : 0.7) * k * y; }
    p.rol = 0.07 * sin(c.t * 5.1) * y; p.yw = c.big ? 0 : 0.16 * sin(c.t * 5.6) * y; p.hp = -0.13 * y + 0.10 * cr; p.hr = 0.09 * sin(c.t * 5.1); p.ep = 0.25 * y; p.wag = 0.7 * sin(c.t * 22);
    p.op = 0; p.st = 1; p.s1 = 1; p.ss = 1.06; p.mo = 0.030; p.mt = 0.001; p.mc = 1.05; p.mw = 0.98; p.bl = 0.9;
  },
  scared(p, L, c) {
    const t = c.t, z = sin(t * 83) * 0.6 + sin(t * 57 + 1) * 0.4; const m = smooth(0.05, 0.3, c.sp); walk(p, L, c, 0.8 * m); const S = SCR2; legsStand(S, c, -0.018, -0.012); for (let i = 0; i < 16; i++) L[i] = lerp(S[i] + (i % 4 === 0 ? 0.0035 * sin(t * 83 + i) : 0), L[i], m);
    p.bx += 0.0066 * z; p.rol += 0.015 * sin(t * 71); p.by -= 0.042; p.q *= 0.92 + 0.010 * sin(t * 61); p.pit -= 0.17; p.bz -= 0.012; p.hp += 0.10; p.hr += 0.024 * sin(t * 66 + 2); p.ep = -0.62; p.es = 0.30; p.wag = 0.25 * sin(t * 70); p.fz = 1; breeze(p, t, 0.5);
    p.ss = 1.34; p.sq = 0.93; p.pu = 0.52 + 0.02 * sin(t * 40); p.bw = 0.0074; p.ba = 0.42; p.bh = 0.066 + 0.002 * sin(t * 50); p.mw = 0.66; p.mc = -0.62; p.mv = 0.0014; p.mo = 0.004; p.mt = 0.006; p.lx = 0.003 * sin(t * 31);
  },
  fly(p, L, c) {
    const t = c.t; for (let i = 0; i < 4; i++) { const r = c.rest[i], o = i * 4, a = t * 31 + i * 2.2, f = i < 2 ? 1 : -1; L[o] = r.x * (1.02 + 0.22 * sin(a * 0.5 + i)); L[o + 1] = 0.052 + 0.075 * sin(a); L[o + 2] = r.z * 1.05 + 0.115 * cos(a) * f; L[o + 3] = 0.7 * cos(a + 0.6) * f; }
    p.air = 1; p.q = 0.93 + 0.035 * sin(t * 15); p.l = 0.96; p.fz = 0.6; p.by = 0.035 + 0.010 * sin(t * 13); p.pit = -0.15 + 0.07 * sin(t * 5.3); p.rol = 0.09 * sin(t * 6.7) + 0.02 * sin(t * 41); p.bx = 0.0035 * sin(t * 77); p.hp = -0.10 + 0.05 * sin(t * 8); p.hy = 0.10 * sin(t * 3.1); p.ep = 0.15; p.wy = -3.6; p.gv = 0.5; p.wag = 0.7 * sin(t * 26);
    const e = 0.5 + 0.5 * sin(t * 7.5); p.ss = 1.24; p.pu = 0.80; p.star = 1; p.bw = 0.0072; p.ba = 0.30; p.bh = 0.066; p.mw = 0.86; p.mc = 0.55; p.mo = 0.030 + 0.012 * e; p.mt = 0.004; p.bl = 0.6;
  },
  float(p, L, c) {
    const t = c.t; for (let i = 0; i < 4; i++) { const r = c.rest[i], o = i * 4, a = t * 1.5 + i * 1.7, sx = Math.sign(r.x), sz = Math.sign(r.z); L[o] = r.x + sx * (0.088 + 0.016 * sin(a)); L[o + 1] = 0.068 + 0.022 * cos(a * 1.1); L[o + 2] = r.z + sz * (0.105 + 0.018 * cos(a)); L[o + 3] = -sz * 0.55 + 0.12 * sin(a); }
    p.air = 1; p.by = 0.03 + 0.030 * sin(t * 1.05); p.pit = 0.07 + 0.075 * sin(t * 0.63); p.rol = 0.12 * sin(t * 0.71 + 1); p.yw = 0.16 * sin(t * 0.39); p.br = 0.016 * sin(t * 1.9); p.q = 1 + 0.012 * sin(t * 1.9); p.hy = 0.42 * sin(t * 0.83) + 0.10 * sin(t * 1.9); p.hp = -0.08 + 0.12 * sin(t * 0.57 + 1); p.hr = 0.10 * sin(t * 0.7);
    p.ep = 0.30 + 0.06 * sin(t * 1.3); p.wy = 0.34; p.wx = 0.40 * sin(t * 0.8); p.wz = -0.42; p.gv = 0.05; p.wv = 1.5; p.wag = 0.15 * sin(t * 2.2); p.ss = 1.10; p.pu = 1.4; p.star = 0.35; p.lx = 0.010 * sin(t * 0.83 + 0.5); p.ly = 0.004; p.mw = 0.5; p.mc = 0.3; p.mo = 0.013; p.mt = 0.005; p.bw = 0.0050; p.ba = 0.12; p.bh = 0.066;
  },
  sleep(p, L, c) {
    const T = 3.8, u = (c.t % T) / T, nod = u < 0.74 ? Math.pow(u / 0.74, 1.6) : 1 - smooth(0.74, 0.83, u) * (1 + 0.25 * sin(((u - 0.74) / 0.26) * PI * 3) * (1 - u) * 4), b = sin((c.t / T) * TAU * 1 - 0.6); for (let i = 0; i < 4; i++) { const r = c.rest[i], o = i * 4, x = r.x * (i < 2 ? 1.30 : 1.42), z = r.z * (i < 2 ? 1.75 : 1.30); L[o] = x; L[o + 1] = ballY(x, z, c.Rb) + 0.004; L[o + 2] = z; L[o + 3] = Math.asin(clamp(z / c.Rb, -0.8, 0.8)) - (i < 2 ? 0.55 : 0); } breeze(p, c.t, 0.55); // 一屁股坐在球上，蹄子往外摊
    p.by = -0.130 + 0.006 * b; p.br = 0.045 * b + 0.01; p.q = 1 + 0.022 * b; p.hp = 0.05 + 0.30 * nod; p.hr = 0.10 * nod + 0.03; p.pit = 0.035 * nod; p.rol = 0.03 * sin(c.t * 0.8); p.ep = -0.16; p.wag = 0;
    p.op = 0; p.st = 1; p.s0 = 1; p.mw = 0.46; p.mc = 0.45; p.mo = 0.0045 + 0.0075 * sat(b); p.mt = 0.002; p.bl = 0.30;
  },
};
const SCR2 = new Float64Array(16);

/* ================= 小工具 ================= */
const V = () => new THREE.Vector3(), v0 = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), e0 = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), YUP = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), SZ = new THREE.Vector2();
/** 弹簧小尾巴：耳朵、铃铛、顶髻这些。末端是一个质点，被弹簧拉向静止位置，自己带惯性 */
class Jig {
  p = V(); v = V(); a = V(); b = V(); on = false; // a/b：上一帧、这一帧的静止位置
  constructor(public k: number, public c: number, public wind: number, public max: number, public gain = 1) {}
  step(h: number, f: number, W: THREE.Vector3, A: THREE.Vector3) { v0.lerpVectors(this.a, this.b, f).sub(this.p).multiplyScalar(this.k).addScaledVector(this.v, -this.c - this.wind).addScaledVector(W, this.wind).addScaledVector(A, -this.gain); this.v.addScaledVector(v0, h); const l = this.v.length(); if (l > 14) this.v.multiplyScalar(14 / l); this.p.addScaledVector(this.v, h); }
}
/** 围巾的一条：位置动力学链条 */
class Ribbon {
  x = Array.from({ length: NODE }, V); v = Array.from({ length: NODE }, V); o = Array.from({ length: NODE }, V); on = false; r0 = V(); r1 = V(); d0 = V(); d1 = V();
  /** sd = ±1：往哪一边分叉 */
  constructor(public len: number, public sd: number) {}
  step(h: number, f: number, t: number, wv: number, W: THREE.Vector3, A: THREE.Vector3, g: number, side: THREE.Vector3, C: THREE.Vector3, hit: (p: THREE.Vector3, sd: number) => void) {
    const n = NODE, sg = this.len / (n - 1), x = this.x, v = this.v, o = this.o, ws = W.length(), sd = this.sd, root = v3.lerpVectors(this.r0, this.r1, f), dir = v4.lerpVectors(this.d0, this.d1, f).normalize(), kd = 0.30 + 0.25 * Math.min(1, ws / 5); x[0].copy(root);
    for (let i = 1; i < n; i++) {
      // 空气阻力 + 重力 + 兜风的升力 + 沿带子往下跑的波浪；左右两条各自往外分，成一个「人」字
      const s = i / (n - 1), ph = t - s * 6.4 + sd * 1.4, fl = (0.55 + ws * 2.1) * (0.25 + s) * (1 + wv); o[i].copy(x[i]); const xl = v0.subVectors(x[i], C).dot(side), xt = sd * (0.030 + 0.112 * smooth(0, 0.42, s) + 0.25 * s * Math.min(1, ws * 0.26)); // 风大时往两边张开，从背后看是一个 V
      v0.copy(W).sub(v[i]).multiplyScalar(4.6); v0.y += -g + ws * (1.25 + 1.9 * s) * Math.min(1, g * 0.16) + fl * sin(ph) * 1.15; v0.addScaledVector(side, fl * 0.55 * sin(ph * 0.63 + 1.1 * sd) + (xt - xl) * 42 * (1 - 0.4 * s)).addScaledVector(A, -0.55);
      v[i].addScaledVector(v0, h); const l = v[i].length(); if (l > 12) v[i].multiplyScalar(12 / l); x[i].addScaledVector(v[i], h);
    }
    for (let k = 0; k < 6; k++) {
      v0.copy(root).addScaledVector(dir, sg); x[1].lerp(v0, kd);
      for (let i = 1; i < n; i++) { v0.subVectors(x[i], x[i - 1]); const d = v0.length() || 1e-6, c = (d - sg) / d; if (i === 1) x[1].addScaledVector(v0, -c); else { x[i].addScaledVector(v0, -c * 0.5); x[i - 1].addScaledVector(v0, c * 0.5); } }
      for (let i = 1; i < n - 1; i++) { v0.subVectors(x[i + 1], x[i - 1]); const d = v0.length() || 1e-6, mn = sg * 1.74; if (d < mn) { const c = ((mn - d) / d) * 0.32; x[i + 1].addScaledVector(v0, c); if (i > 1) x[i - 1].addScaledVector(v0, -c); } }
      if (k > 2) for (let i = 1; i < n; i++) hit(x[i], sd);
    }
    for (let i = 1; i < n; i++) { v0.subVectors(x[i], x[i - 1]); const d = v0.length(); if (d > sg * 1.03) x[i].copy(x[i - 1]).addScaledVector(v0, (sg * 1.03) / d); v[i].subVectors(x[i], o[i]).divideScalar(h); }
  }
}

/* ================= 主角 ================= */
export class Hero implements HeroLike {
  /** 平移 + 等比缩放；朝向和动作都在着色器的变形里 */
  readonly group = new THREE.Group();
  /** 加色的火星。默认挂在 group 下；如果后面还要画天空地面，可以把它挪到最后画的场景里（矩阵自己算好，不依赖父节点） */
  readonly glow: THREE.Mesh;
  body: THREE.Mesh; face: THREE.Mesh; scarf: THREE.Mesh; fur: THREE.Mesh;
  private mb: THREE.RawShaderMaterial; private ms: THREE.RawShaderMaterial; private db: THREE.RawShaderMaterial; private ds: THREE.RawShaderMaterial;
  private u: Record<string, THREE.IUniform>; private jig: Record<PartName, Jig>; private rib: Ribbon[];
  private w = new Float64Array(MOODS.length); private poses = MOODS.map(() => ({ ...POSE })); private legsM = MOODS.map(() => new Float64Array(16)); private P: Pose = { ...POSE }; private L = new Float64Array(16);
  private t = 0; private mt = 0; private mood: Mood = 'idle'; private ph = 0; private jump = 0; private jn = 0; private spin = 0; private first = true; private furN = 0; private furQ = -1;
  private pos = V(); private vel = V(); private velS = V(); private acc = V(); private sp = 0; private yaw = 0; private pitch = 0; private roll = 0; private sqz = 0; private sqzV = 0; private lsz = 0; private lszV = 0;
  private blink = 1.6; private bl = 0; private look = { y: 0, x: 0, ty: 0, tx: 0, t: 1 }; private W = V(); private seed = 7; private Bd = new THREE.Matrix4(); private Bi = new THREE.Matrix4(); private hd = new THREE.Quaternion(); private hdA = V(); private hdW = 0; private wph = 0; private emb = 0; private knotC: THREE.Vector3; private kc = V(); private neck: THREE.Vector3;

  static async load(getFile: (name: string) => Promise<Blob>): Promise<Hero> {
    const [j, c, n] = await Promise.all(['hero.json', 'hero.webp', 'hero.n.webp'].map((f) => getFile(f))), m = await readJSON<Meta & { mesh: string }>(j); const img = (x: Blob) => createImageBitmap(x, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    return new Hero(m, b64(m.mesh).buffer, await img(c), await img(n));
  }
  constructor(private m: Meta, bin: ArrayBuffer, map: ImageBitmap, nrm: ImageBitmap) {
    if (new Uint32Array(bin, 0, 1)[0] !== 0x4f524548) throw new Error('主角数据损坏');
    const tex = (i: ImageBitmap, srgb: boolean) => { const t = new THREE.Texture(i as unknown as HTMLImageElement); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
    const tm = tex(map, true), tn = tex(nrm, false), v = (a: N3) => new THREE.Vector3(...a), arr = <T>(n: number, f: () => T) => Array.from({ length: n }, f);
    this.neck = v(m.neck); this.knotC = new THREE.Vector3(0, m.ringBack.y[1] - 0.045, m.ringBack.z - 0.004);
    // 变形用的 uniform，几个材质共用
    const D = (this.u = {
      uPv: { value: arr(8, () => new THREE.Vector4()) }, uRo: { value: arr(8, () => new THREE.Vector4(0, 1, 0, 0)) }, uHd: { value: new THREE.Vector4(0, 1, 0, 0) }, uHip: { value: arr(4, () => new THREE.Vector4()) }, uKn: { value: arr(4, () => new THREE.Vector4()) }, uFt: { value: arr(4, () => new THREE.Vector4()) },
      uNk: { value: this.neck }, uBd: { value: this.Bd }, uBn: { value: new THREE.Matrix3() }, uLg: { value: m.legs.map((l) => new THREE.Vector2(l.x, l.z)) }, uLy: { value: new THREE.Vector2(m.hip, m.ankle) }, uYw: { value: new THREE.Vector2(1, 0) }, uBr: { value: 0 },
      uMap: { value: tm }, uNrm: { value: tn }, uFuse: { value: v(m.fuse) }, uEmber: { value: 0 }, uBlush: { value: 0 }, uChk: { value: new THREE.Vector3(0.146, 0.594, 0.052) }, uT: { value: 0 }, uLod: { value: 400 }, uCnt: { value: 0 }, uH: { value: 1 }, uSoft: { value: 0 }, uFluff: { value: 0 }, uLag: { value: V() },
      uFc: { value: m.face }, uSG: { value: new THREE.Vector2(m.S, m.G) }, uE0: { value: new THREE.Vector4() }, uE1: { value: new THREE.Vector4() }, uE2: { value: new THREE.Vector4() }, uE3: { value: new THREE.Vector4() }, uBw: { value: new THREE.Vector4() }, uMo: { value: new THREE.Vector4() }, uMo2: { value: new THREE.Vector4() }, uHl: { value: new THREE.Vector4(0, 0, 0, 1) },
      uN: { value: arr(NODE * 2, V) }, uB: { value: arr(NODE * 2, V) }, uKc: { value: this.knotC }, uLen: { value: new THREE.Vector2(...SCARF_LEN) }, uTip: { value: V() }, uSpk: { value: new THREE.Vector4() }, uSelfE: { value: 0 }, uVel: { value: V() },
    } as Record<string, THREE.IUniform>);
    PARTS.forEach((k, i) => (D.uPv.value[i + 1] as THREE.Vector4).set(...m.piv[k], 0));
    const lit = pickU(...LIGHT_U, 'uWool'), mk = (vs: string, fs: string, o: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...lit, ...D }, ...o });
    this.mb = mk(BODY_VS, BODY_FS, { side: THREE.DoubleSide }); this.ms = mk(SCARF_VS, SCARF_FS); this.db = mk(BODY_VS, DEPTH_FS, { side: THREE.DoubleSide }); this.ds = mk(SCARF_VS, DEPTH_FS, { side: THREE.DoubleSide });
    const bg = bodyGeo(m, bin); this.body = new THREE.Mesh(bg.geo, this.mb); this.face = new THREE.Mesh(faceGeo(), mk(FACE_VS, FACE_FS, { side: THREE.DoubleSide })); this.scarf = new THREE.Mesh(scarfGeo(), this.ms);
    const fg = furGeo(bg, 6500); this.furN = fg.instanceCount; this.fur = new THREE.Mesh(fg, mk(FUR_VS, FUR_FS, { side: THREE.DoubleSide, alphaToCoverage: true })); this.glow = new THREE.Mesh(glowGeo(16), mk(GLOW_VS, GLOW_FS, { side: THREE.DoubleSide }));
    this.body.onBeforeRender = (r, _s, cam) => this.lod(r, cam as THREE.PerspectiveCamera); // 身体最先画，它一画就把这一帧的 LOD 定下来
    this.glow.renderOrder = 30; this.fur.renderOrder = 2; this.group.matrixAutoUpdate = false; this.glow.matrixWorldAutoUpdate = false; for (const o of [this.body, this.face, this.scarf, this.fur, this.glow]) { o.frustumCulled = false; o.matrixAutoUpdate = false; o.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1); this.group.add(o); }
    this.jig = { earL: new Jig(150, 5.5, 3.2, 1.35), earR: new Jig(150, 5.5, 3.2, 1.35), hornL: new Jig(3200, 36, 0, 0.05), hornR: new Jig(3200, 36, 0, 0.05), knot: new Jig(420, 10, 1.6, 0.34), bell: new Jig(130, 3.4, 1.2, 1.15), tail: new Jig(420, 10, 1.4, 0.45) };
    this.rib = [new Ribbon(SCARF_LEN[0], 1), new Ribbon(SCARF_LEN[1], -1)];
  }
  /** 细绒的多少：0 关，1 一半，2 全开。不调用时按渲染目标的采样数自动选（4 / 2 / 0 → 全开 / 一半 / 三成）；传 -1 恢复自动 */
  setQuality(q: -1 | 0 | 1 | 2) { this.furQ = q; }
  /** 按主角在屏幕上的像素高度定细绒的根数，小到 40 像素以下就一根不画；没有多重采样时细绒边缘是硬的，要到 150 像素以上才长出来 */
  private lod(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    if (!cam.isPerspectiveCamera) return; const D = this.u, t = r.getRenderTarget(), sm = t ? t.samples : 0, H = t ? t.height : r.getDrawingBufferSize(SZ).y, e = this.group.matrix.elements, c = cam.matrixWorld.elements, h = e[0];
    const px = (H * cam.projectionMatrix.elements[5] * h) / (2 * Math.max(Math.hypot(c[12] - e[12], c[13] - e[13] - h * 0.5, c[14] - e[14]), h * 0.2)), k = this.furQ < 0 ? (sm > 2 ? 1 : sm > 1 ? 0.55 : 0.32) : [0, 0.5, 1][this.furQ];
    const n = Math.floor(this.furN * k * (sm > 1 ? smooth(40, 90, px) : smooth(150, 300, px)) * lerp(0.5, 1, smooth(120, 450, px))); D.uLod.value = Math.max(px, 1); D.uSoft.value = sm > 1 ? 1 : 0; D.uCnt.value = n; (this.fur.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
  }
  /** 阴影 pass 用的深度材质 */
  shadow(on: boolean) { this.body.material = on ? this.db : this.mb; this.scarf.material = on ? this.ds : this.ms; this.face.visible = !on; this.fur.visible = !on; this.glow.visible = !on && this.emb > 0.004; }

  private rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  /** rest 坐标 → hero 空间；hw = 跟头转的权重 */
  private xf(p: THREE.Vector3, hw: number, o: THREE.Vector3) { o.copy(p); if (hw > 0) { o.sub(this.neck).applyAxisAngle(this.hdA, this.hdW * hw).add(this.neck); } return o.applyMatrix4(this.Bd); }

  update(dt: number, s: HeroState): void {
    dt = clamp(dt, 0, 0.1); const h = Math.max(s.h, 1e-5), T = (this.t += dt), D = this.u, m = this.m;
    // ---- 运动：从位置、朝向、相对速度推出 hero 空间里的速度和加速度（尺度差几千倍，先归一化再压一压）----
    const fresh = this.first || v0.set(s.x, s.y, s.z).distanceTo(this.pos) > h * 4; if (fresh) { this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); this.yaw = s.yaw; this.sp = s.speed; this.pitch = s.pitch; this.roll = s.roll; }
    this.sp = lerp(this.sp, s.speed, 1 - Math.exp(-dt * 9)); const dy = angDiff(this.yaw, s.yaw); this.yaw += dy * (1 - Math.exp(-dt * 24)); this.pitch = lerp(this.pitch, s.pitch, 1 - Math.exp(-dt * 16)); this.roll = lerp(this.roll, s.roll, 1 - Math.exp(-dt * 16));
    const cy = cos(this.yaw), sy = sin(this.yaw), sp = this.sp;
    if (dt > 1e-4) {
      const nk = Math.pow(h / 0.04, 0.2) / (h * dt); v0.set(s.x, s.y, s.z).sub(this.pos).multiplyScalar(fresh ? 0 : nk); const hl = Math.hypot(v0.x, v0.z); if (hl > 7) { v0.x *= 7 / hl; v0.z *= 7 / hl; } v0.y = clamp(v0.y, -7, 7);
      const k = smooth(0.02, 0.2, s.speed), V0 = 4.6; v0.x = lerp(v0.x, sy * s.speed * V0, k); v0.z = lerp(v0.z, cy * s.speed * V0, k); v1.copy(this.vel); this.vel.lerp(v0, 1 - Math.exp(-dt * 20)); v1.subVectors(this.vel, v1).divideScalar(dt); const al = v1.length(); if (al > 60) v1.multiplyScalar(60 / al); this.acc.lerp(v1, 1 - Math.exp(-dt * 30)); this.velS.lerp(this.vel, 1 - Math.exp(-dt * 7));
    }
    this.pos.set(s.x, s.y, s.z);
    // ---- 心情 ----
    if (s.mood !== this.mood || this.first) { this.mood = s.mood; this.mt = 0; if (s.mood === 'happy') { this.jump = 0.06; this.jn = 0; } if (s.mood === 'bump') this.lszV -= 3; } this.mt += dt;
    const fr = s.mood === 'dash' ? 6.6 : 1.5 + 3.5 * Math.pow(clamp(sp, 0, 1.6), 0.8); this.ph = (this.ph + dt * fr * (sp > 0.02 || s.mood === 'dash' ? 1 : 0)) % 1; { const j0 = this.jump; let big = this.jn % 3 === 0; this.jump += dt / (big ? 0.80 : 0.47); if (this.jump >= 1) { this.jump -= 1; this.jn++; if (big && s.mood === 'happy') this.spin = 0; big = this.jn % 3 === 0; } const a = (x: number) => { const e = clamp((x - 0.22) / 0.74, 0, 1); return e * e * (3 - 2 * e) * TAU; };
      if (s.mood === 'happy') { if (big && this.jump > j0) this.spin += a(this.jump) - a(j0); } else if (this.spin) { const e = Math.round(this.spin / TAU + 0.2) * TAU; this.spin = lerp(this.spin, e, 1 - Math.exp(-dt * 9)); if (Math.abs(e - this.spin) < 0.004) this.spin = 0; } }
    const lk = this.look; lk.t -= dt; if (lk.t < 0) { lk.t = 1.2 + this.rnd() * 2.6; const c = this.rnd() < 0.4; lk.ty = c ? 0 : (this.rnd() - 0.5) * 0.9; lk.tx = c ? 0 : (this.rnd() - 0.6) * 0.22; } lk.y = lerp(lk.y, lk.ty, 1 - Math.exp(-dt * 5.5)); lk.x = lerp(lk.x, lk.tx, 1 - Math.exp(-dt * 5.5));
    const near = v0.set(s.x, s.y - U.uBall.value.w, s.z).distanceTo(v1.set(U.uBall.value.x, U.uBall.value.y, U.uBall.value.z)) < U.uBall.value.w * 0.7, Rb = near ? clamp(U.uBall.value.w / h, 0.36, 6) : 1e3; // 不在球上就当脚下是平地
    const ctx: Ctx = { t: T, mt: this.mt, sp, ph: this.ph, lookY: lk.y, lookX: lk.x, jump: this.jump, big: this.jn % 3 === 0, Rb, rest: m.legs }; const P = this.P, L = this.L; let sum = 0; for (const k of KEYS) P[k] = 0; L.fill(0);
    MOODS.forEach((k, i) => { const on = k === s.mood ? 1 : 0; this.w[i] = this.first ? on : this.w[i] + (on - this.w[i]) * (1 - Math.exp(-dt * (s.mood === 'bump' ? 26 : 13))); if (this.w[i] < 0.004 && !on) this.w[i] = 0; sum += this.w[i]; });
    MOODS.forEach((k, i) => { const w = this.w[i] / sum; if (!w) return; const p = this.poses[i], l = this.legsM[i]; Object.assign(p, POSE); MOOD[k](p, l, ctx); for (const q of KEYS) P[q] += p[q] * w; for (let j = 0; j < 16; j++) L[j] += l[j] * w; });
    // 落地挤压、起跳拉长：竖直加速度推一根弹簧
    { let r = dt; while (r > 1e-6) { const q = Math.min(r, 1 / 120); r -= q; this.sqzV += (-this.sqz * 260 - this.sqzV * 13 - this.acc.y * 0.75) * q; this.sqz = clamp(this.sqz + this.sqzV * q, -0.30, 0.24); const af = this.acc.x * sy + this.acc.z * cy; this.lszV += (-this.lsz * 240 - this.lszV * 13 + clamp(af, -30, 30) * 0.28) * q; this.lsz = clamp(this.lsz + this.lszV * q, -0.26, 0.2); } }
    const q = P.q * (1 + this.sqz) * (1 + clamp(this.vel.y, -4, 4) * 0.012), l = P.l * (1 + this.lsz), S1 = 1 / Math.sqrt(q), S2 = 1 / Math.sqrt(l);
    // ---- 身体矩阵：贴着脚下的点倾，绕肚子转 ----
    const Y0 = 0.46, B = this.Bd; m0.makeRotationY(this.yaw); B.makeTranslation(0, P.by, 0).multiply(m0); e0.set(this.pitch, 0, this.roll, 'XYZ'); B.multiply(m0.makeRotationFromEuler(e0)).multiply(m0.makeTranslation(P.bx, Y0 * q * S2, P.bz)); e0.set(P.pit, P.yw + this.spin, P.rol, 'YXZ'); B.multiply(m0.makeRotationFromEuler(e0)).multiply(m0.makeTranslation(0, -Y0 * q * S2, 0)).multiply(m0.makeScale(S1 * S2, q * S2, l * S1));
    this.Bi.copy(B).invert(); (D.uBn.value as THREE.Matrix3).setFromMatrix4(m0.copy(this.Bi).transpose());
    e0.set(P.hp, P.hy, P.hr, 'YXZ'); this.hd.setFromEuler(e0); const ha = 2 * Math.acos(clamp(this.hd.w, -1, 1)), hs = Math.sqrt(Math.max(0, 1 - this.hd.w * this.hd.w)); if (hs > 1e-5) this.hdA.set(this.hd.x / hs, this.hd.y / hs, this.hd.z / hs); else this.hdA.set(0, 1, 0); this.hdW = ha; (D.uHd.value as THREE.Vector4).set(this.hdA.x, this.hdA.y, this.hdA.z, ha); D.uBr.value = P.br; (D.uYw.value as THREE.Vector2).set(cos(this.yaw + this.spin), sin(this.yaw + this.spin));
    // ---- 腿 ----
    const yw2 = this.yaw + this.spin, c2 = cos(yw2), s2 = sin(yw2);
    for (let i = 0; i < 4; i++) {
      const o = i * 4, r = m.legs[i], H = D.uHip.value[i] as THREE.Vector4, F = D.uFt.value[i] as THREE.Vector4, K = D.uKn.value[i] as THREE.Vector4; v0.set(r.x, m.hip, r.z).applyMatrix4(B); H.set(v0.x, v0.y, v0.z, 0);
      const x = L[o], y = L[o + 1] + m.ankle, z = L[o + 2]; v1.set(x * c2 + z * s2, y, -x * s2 + z * c2); v2.set(x, y, z).applyMatrix4(B); v1.lerp(v2, P.air); // 踩地 ↔ 跟着身体走
      v3.subVectors(v1, v0); const d = v3.length(), mx = 0.30; if (d > mx) v1.copy(v0).addScaledVector(v3, mx / d); F.set(v1.x, v1.y, v1.z, L[o + 3] + this.pitch * P.air);
      const bend = Math.max(0, 0.175 - d) * 0.8, f = i < 2 ? 1 : -1; v2.addVectors(v0, v1).multiplyScalar(0.5); K.set(v2.x + (s2 * f * bend) + (v0.x - v1.x) * 0.12, v2.y - 0.01, v2.z + (c2 * f * bend) + (v0.z - v1.z) * 0.12, 0);
    }
    // ---- 次级动画：耳朵、顶髻、铃铛、尾巴、围巾，小步长积分 ----
    const W = this.W; W.copy(this.vel).multiplyScalar(-1); v0.set(P.wx * cy + P.wz * sy, P.wy, -P.wx * sy + P.wz * cy); W.add(v0); let wl = W.length(); if (wl > 7.5) { W.multiplyScalar(7.5 / wl); wl = 7.5; } const wf = (5.2 + wl * 1.15) * (1 - 0.32 * P.wv), wp0 = this.wph; this.wph = (wp0 + dt * wf) % (TAU * 100);
    PARTS.forEach((k) => { const j = this.jig[k], hw = k === 'bell' ? 0.5 : k === 'tail' ? 0 : 1; j.a.copy(j.b); this.restTip(k, P, v1); this.xf(v1, hw, j.b); if (!j.on || fresh) { j.on = true; j.a.copy(j.b); j.p.copy(j.b); j.v.set(0, 0, 0); } });
    const Be = B.elements, side = new THREE.Vector3(Be[0], Be[1], Be[2]).normalize(), kr = Rb + 0.020, pom = m.pom, hit = (p: THREE.Vector3, sd: number) => { // 不许扎进身体和脚下的球；从毛团和引信两边绕过去，不挡住尾巴
      v0.copy(p).applyMatrix4(this.Bi); let ch = false; const ty = v0.y - pom[1], tz = v0.z - pom[2]; if (tz > -0.14 && tz < 0.14 && ty > -0.15) { const u = ty / (m.fuse[1] - pom[1]), e = (ty < 0 ? 0.178 * Math.sqrt(1 - (ty * ty) / 0.0225) * smooth(-0.14, -0.06, tz) : u < 1.15 ? lerp(0.178, 0.092, u) : 0) - v0.x * sd; if (e > 0) { v0.x += sd * e * 0.5; ch = true; } }
      const c = m.ball.c, r = m.ball.r, mg = 0.024, x = (v0.x - c[0]) / (r[0] + mg), y = (v0.y - c[1]) / (r[1] + mg), z = (v0.z - c[2]) / (r[2] + mg), d = Math.sqrt(x * x + y * y + z * z); if (d < 1 && d > 1e-4) { v0.set(c[0] + (x / d) * (r[0] + mg), c[1] + (y / d) * (r[1] + mg), c[2] + (z / d) * (r[2] + mg)); ch = true; } if (ch) p.copy(v0).applyMatrix4(B);
      const q2 = Math.hypot(p.x, p.y + Rb, p.z); if (q2 < kr && P.air < 0.5) { const e = kr / q2; p.x *= e; p.z *= e; p.y = (p.y + Rb) * e - Rb; }
    };
    const kc = this.xf(this.knotC, 0.5, this.kc), wk = 0.75 * Math.min(1, wl / 3.5);
    this.rib.forEach((r) => { r.r0.copy(r.r1); r.d0.copy(r.d1); const K = this.knotC, sd = r.sd; v0.set(K.x + sd * 0.026, K.y - 0.004, K.z - 0.016); this.xf(v0, 0.5, r.r1); v0.set(K.x + sd * 0.082, K.y - 0.058, K.z - 0.044); this.xf(v0, 0.5, r.d1); r.d1.sub(r.r1).normalize(); if (wl > 1e-3) { v0.copy(W).multiplyScalar(1 / wl).addScaledVector(side, sd * 0.55).normalize(); r.d1.lerp(v0, wk).normalize(); } if (!r.on || fresh) { r.on = true; r.r0.copy(r.r1); r.d0.copy(r.d1); const sg = r.len / (NODE - 1); r.x.forEach((x, i) => { x.copy(r.r1).addScaledVector(r.d1, sg * Math.min(i, 2)); x.y -= sg * Math.max(0, i - 2); r.v[i].set(0, 0, 0); hit(x, sd); }); } });
    const n = fresh ? 90 : Math.min(12, Math.ceil(dt / (1 / 120) - 1e-3)), hh = fresh ? 1 / 120 : dt / Math.max(1, n), G = 9.5 * P.gv; if (dt > 1e-4 || fresh) for (let i = 1; i <= n; i++) { const f = i / n; for (const k of PARTS) this.jig[k].step(hh, f, W, this.acc); for (const r of this.rib) r.step(hh, f, wp0 + hh * i * wf, P.wv, W, this.acc, G, side, kc, hit); }
    PARTS.forEach((k, i) => { // 质点位置 → rest 空间里绕支点的转角
      const j = this.jig[k], hw = k === 'bell' ? 0.5 : k === 'tail' ? 0 : 1, pv = v3.set(...m.piv[k]); v0.copy(j.p).applyMatrix4(this.Bi); if (hw) v0.sub(this.neck).applyAxisAngle(this.hdA, -this.hdW * hw).add(this.neck); v0.sub(pv); v1.set(...m.tip[k]).sub(pv); this.restTip(k, P, v4).sub(pv); const L0 = v1.length(), L1 = v0.length() || 1e-6; v0.divideScalar(L1); v4.normalize();
      if (k === 'bell' && v0.z < v4.z - 0.05) { v0.z = v4.z - 0.05; v0.normalize(); this.xf(v2.copy(v0).multiplyScalar(L0).add(pv), hw, j.p); } const a = v4.angleTo(v0); if (a > j.max) { q0.setFromUnitVectors(v4, v0); q1.identity().slerp(q0, j.max / a); v0.copy(v4).applyQuaternion(q1); this.xf(v2.copy(v0).multiplyScalar(L0).add(pv), hw, j.p); } // 甩过头就卡住
      if (k === 'tail') { // 玩家总在背后看：不管怎么甩，线头离竖直不超过 23 度，不会对着镜头；也不往前倒进身体的毛里
        v1.normalize(); q0.setFromUnitVectors(v1, v0); let fix = this.upright(v0, v2.set(...m.thr).applyQuaternion(q0), 0.40, 1); const fw = Math.atan2(v0.z, v0.y) - Math.atan2(v1.z, v1.y) - 0.08; if (fw > 0) { v0.applyAxisAngle(XAX, -fw); fix = true; }
        if (fix) this.xf(v2.copy(v0).multiplyScalar(L0).add(pv), hw, j.p);
      }
      v1.normalize(); v2.crossVectors(v1, v0); const sn = v2.length(), an = Math.atan2(sn, v1.dot(v0)); if (sn > 1e-6) v2.divideScalar(sn); else v2.set(1, 0, 0); (D.uRo.value[i + 1] as THREE.Vector4).set(v2.x, v2.y, v2.z, an); (D.uPv.value[i + 1] as THREE.Vector4).w = k === 'knot' ? clamp(L1 / L0 - 1, -0.22, 0.3) : 0;
    });
    // 围巾：节点和宽度方向送进着色器，宽度方向沿链条平行移动
    this.rib.forEach((r, k) => { const o = k * NODE, N = D.uN.value as THREE.Vector3[], Q = D.uB.value as THREE.Vector3[]; v1.copy(side).addScaledVector(v2.set(sy, 0, cy), r.sd * 0.30).addScaledVector(YUP, -r.sd * 0.10); for (let i = 0; i < NODE; i++) { N[o + i].copy(r.x[i]); v0.subVectors(r.x[Math.min(i + 1, NODE - 1)], r.x[Math.max(i - 1, 0)]).normalize(); v1.addScaledVector(v0, -v1.dot(v0)); if (v1.lengthSq() < 1e-5) v1.copy(side); v1.normalize(); const tw = 0.30 * sin(T * 3.1 + i * 0.9 + k * 2) * (i / NODE) * Math.min(1, wl * 0.35); Q[o + i].copy(v1).applyAxisAngle(v0, tw); } });
    // ---- 表情 ----
    this.blink -= dt; if (this.blink < 0) { this.bl = 1; this.blink = this.rnd() < 0.18 ? 0.24 : 1.8 + this.rnd() * 3.2; } this.bl = Math.max(0, this.bl - dt / 0.17); const bk = 1 - Math.pow(sin(PI * this.bl), 1.5) * 0.97, sh = smooth(0.30, 0.12, P.op * bk) * (1 - sat(P.st)), st = Math.max(sat(P.st), sh), op = P.op * bk, ex = 0.0290, ey = 0.0345 * P.sq;
    (D.uE0.value as THREE.Vector4).set(0.1085, 0.6655, ex * P.ss * (1 + (1 - bk) * 0.12), ey * P.ss); (D.uE1.value as THREE.Vector4).set(op * (1 - smooth(0.45, 0.95, st)), P.lid, P.la, P.pu); const s0 = P.s0 + sh, sw = s0 + P.s1 + P.s2 + P.s3 || 1; (D.uE2.value as THREE.Vector4).set(s0 / sw, P.s1 / sw, P.s2 / sw, P.s3 / sw); (D.uE3.value as THREE.Vector4).set(0.0070 * smooth(0.35, 0.8, st), -T * 7, P.lx, P.ly);
    (D.uBw.value as THREE.Vector4).set(P.bw, P.ba, P.bh, 0); (D.uMo.value as THREE.Vector4).set(0.0285 * P.mw, 0.0195 * P.mc, P.mo + 0.0010, P.mt + 0.0010); (D.uMo2.value as THREE.Vector4).set(P.mv, s.mood === 'scared' ? 30 : 0, 0.004, 0.6185); (D.uHl.value as THREE.Vector4).set(P.lx * 25, P.ly * 25, P.star, 1);
    // ---- 收尾 ----
    this.emb = s.ember; D.uEmber.value = s.ember; D.uBlush.value = P.bl; D.uFluff.value = P.fz; D.uT.value = T % 1000; D.uH.value = h; (D.uLag.value as THREE.Vector3).copy(W).multiplyScalar(0.075); (D.uVel.value as THREE.Vector3).copy(this.velS); this.glow.visible = s.ember > 0.004;
    v0.set(...m.fuse); { const r = D.uRo.value[7] as THREE.Vector4, pv = v3.set(...m.piv.tail); v0.sub(pv).applyAxisAngle(v1.set(r.x, r.y, r.z), r.w).add(pv).applyMatrix4(B); } (D.uTip.value as THREE.Vector3).copy(v0); (D.uSpk.value as THREE.Vector4).set(s.x + v0.x * h, s.y + v0.y * h, s.z + v0.z * h, s.ember > 0.004 ? 1 / h : 0); D.uSelfE.value = s.ember * (0.78 + 0.22 * sin(T * 41) * sin(T * 27.3 + 1));
    this.group.matrix.makeScale(h, h, h).setPosition(s.x, s.y, s.z); this.group.matrixWorldNeedsUpdate = true; this.glow.matrixWorld.copy(this.group.matrix); this.first = false;
  }
  /** 引信总想朝天：thr 是线的朝向（rest 空间），歪出 keep 弧度以外的部分扳回 k 成。o 是支点 → 线头的向量，跟着一起转 */
  private upright(o: THREE.Vector3, thr: THREE.Vector3, keep: number, k: number) { const l = o.length(), d = thr.transformDirection(this.Bd), a = Math.acos(clamp(d.y, -1, 1)) - keep; if (a > 0) { q1.setFromAxisAngle(d.cross(YUP).normalize(), a * k); o.transformDirection(this.Bd).applyQuaternion(q1).transformDirection(this.Bi).multiplyScalar(l); } return a > 0; }
  /** 带姿势偏移的静止末端：耳朵抬起/后掠、尾巴左右摇 */
  private restTip(k: PartName, P: Pose, o: THREE.Vector3) {
    o.set(...this.m.tip[k]); const pv = this.m.piv[k];
    if (k === 'earL' || k === 'earR') { const sg = k === 'earL' ? -1 : 1; o.x -= pv[0]; o.y -= pv[1]; o.z -= pv[2]; o.applyAxisAngle(v2.set(0, 0, 1), sg * P.ep).applyAxisAngle(YUP, sg * P.es); o.x += pv[0]; o.y += pv[1]; o.z += pv[2]; }
    else if (k === 'tail') { o.x -= pv[0]; o.y -= pv[1]; o.z -= pv[2]; this.upright(o, v2.set(...this.m.thr), 0.10, 0.6); o.x += pv[0] + P.wag * 0.10; o.y += pv[1]; o.z += pv[2]; }
    return o;
  }
}

/* ================= 几何 ================= */
interface BodyGeo { geo: THREE.BufferGeometry; pos: Float32Array; nor: Int8Array; uv: Uint16Array; w: Uint8Array; idx: Uint16Array }
function bodyGeo(m: Meta, b: ArrayBuffer): BodyGeo {
  const n = m.nv; let o = 16; const q = new Int16Array(b, o, n * 3); o += n * 6; o += (4 - (o % 4)) % 4; const nor = new Int8Array(b, o, n * 4); o += n * 4; const uv = new Uint16Array(b, o, n * 2); o += n * 4; const w = new Uint8Array(b, o, n * 4); o += n * 4; const idx = new Uint16Array(b, o, m.ni), pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = q[i] / 16384;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('aW', new THREE.BufferAttribute(w, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return { geo: g, pos, nor, uv, w, idx };
}
function faceGeo() {
  const A: number[] = [], I: number[] = []; const grid = (k: number, sd: number, nu: number, nv: number, fu: (i: number) => number, fv: (j: number) => number) => { const b = A.length / 4; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) A.push(k, sd, fu(i / nu), fv(j / nv)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j, c = a + nv + 1; I.push(a, c, a + 1, a + 1, c, c + 1); } };
  for (const s of [-1, 1]) { grid(0, s, 9, 26, (u) => sin(u * PI * 0.5), (v) => v * TAU); grid(1, s, 44, 6, (u) => u, (v) => v * TAU); grid(2, s, 12, 6, (u) => u, (v) => v * TAU); } grid(4, 0, 18, 6, (u) => -cos(u * PI), (v) => v); grid(3, 0, 56, 6, (u) => u, (v) => v * TAU);
  const g = new THREE.BufferGeometry(); g.setAttribute('aF', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); return g;
}
function scarfGeo() {
  const S: number[] = [], Q: number[] = [], I: number[] = []; const put = (a: number[], b: number[]) => { S.push(...a); Q.push(...b); return S.length / 4 - 1; };
  // 带子截面：四股并排，正反两面都鼓
  const sec: number[][] = [[-1.05, 0, -1, 0]]; for (let i = 0; i <= 12; i++) { const j = i % 3; sec.push([-1 + i / 6, j ? 1 : 0.42, j === 1 ? -0.42 : j === 2 ? 0.42 : i === 0 ? -0.7 : i === 12 ? 0.7 : 0, j ? 0.9 : i % 12 ? 1 : 0.7]); } sec.push([1.05, 0, 1, 0]); for (let i = 13; i >= 1; i--) { const c = sec[i]; sec.push([c[0], -c[1], c[2], -c[3]]); } sec.push(sec[0]);
  const N = sec.length, SEG = 30, END = 0.87;
  for (let k = 0; k < 2; k++) {
    const b = S.length / 4; for (let i = 0; i <= SEG; i++) for (const c of sec) put([k, (i / SEG) * END, c[0], c[1]], [c[2], c[3], 0, 0]); for (let i = 0; i < SEG; i++) for (let j = 0; j < N - 1; j++) { const a = b + i * N + j, c = a + N; I.push(a, a + 1, c, a + 1, c + 1, c); }
    const cap = b + SEG * N; for (let j = 1; j < N - 2; j++) I.push(cap, cap + j, cap + j + 1); // 末端封口
    const NT = 7, SD = 5, SS = 6; for (let f = 0; f < NT; f++) { const u = (f / (NT - 1)) * 2 - 1, o = S.length / 4, end = 0.982 + 0.018 * sin(f * 5.1 + k); for (let i = 0; i <= SS; i++) for (let j = 0; j <= SD; j++) { const a = (j / SD) * TAU, q = i / SS; put([2 + k, lerp(END - 0.014, end, q), cos(a), sin(a)], [0, 0, q, u]); } for (let i = 0; i < SS; i++) for (let j = 0; j < SD; j++) { const a = o + i * (SD + 1) + j, c = a + SD + 1; I.push(a, c, a + 1, a + 1, c, c + 1); } }
  }
  { const nu = 10, nv = 14, o = S.length / 4; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const a = (i / nu) * PI, b = (j / nv) * TAU; put([4, sin(a) * cos(b), cos(a), sin(a) * sin(b)], [0, 0, 0, 0]); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, c = a + nv + 1; I.push(a, a + 1, c, a + 1, c + 1, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4)); g.setAttribute('aT', new THREE.Float32BufferAttribute(Q, 4)); g.setIndex(I); return g;
}
/** 按面积 × 毛茸程度在身体表面撒点，每点长一根弯毛 */
function furGeo(b: BodyGeo, n: number) {
  const { pos, nor, uv, w, idx } = b, nt = idx.length / 3, cdf = new Float64Array(nt); let s = 0, sd = 20270206; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; const a = V(), c = V(), d = V();
  for (let i = 0; i < nt; i++) { const [x, y, z] = [idx[i * 3], idx[i * 3 + 1], idx[i * 3 + 2]]; a.fromArray(pos, x * 3); c.fromArray(pos, y * 3).sub(a); d.fromArray(pos, z * 3).sub(a); const f = (w[x * 4 + 3] + w[y * 4 + 3] + w[z * 4 + 3]) / 765, eye = a.z > 0.2 && Math.abs(Math.abs(a.x) - 0.108) < 0.055 && Math.abs(a.y - 0.665) < 0.06; s += eye ? 0 : c.cross(d).length() * (0.10 + f); cdf[i] = s; }
  const iP = new Float32Array(n * 3), iN = new Int8Array(n * 4), iU = new Float32Array(n * 2), iW = new Uint8Array(n * 4), iR = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    const r = rnd() * s; let lo = 0, hi = nt - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; } const r1 = Math.sqrt(rnd()), r2 = rnd(), B = [1 - r1, r1 * (1 - r2), r1 * r2], t = [idx[lo * 3], idx[lo * 3 + 1], idx[lo * 3 + 2]];
    let best = 0; for (let j = 0; j < 3; j++) { for (let q = 0; q < 3; q++) iP[k * 3 + q] += pos[t[j] * 3 + q] * B[j]; for (let q = 0; q < 2; q++) iU[k * 2 + q] += (uv[t[j] * 2 + q] / 65535) * B[j]; if (w[t[j] * 4 + 1] > w[t[best] * 4 + 1]) best = j; } a.set(0, 0, 0); let ao = 0; for (let j = 0; j < 3; j++) { a.x += nor[t[j] * 4] * B[j]; a.y += nor[t[j] * 4 + 1] * B[j]; a.z += nor[t[j] * 4 + 2] * B[j]; ao += nor[t[j] * 4 + 3] * B[j]; } a.normalize(); iN.set([a.x * 127, a.y * 127, a.z * 127, ao], k * 4);
    const id = w[t[best] * 4]; for (let q = 1; q < 4; q++) { let x = 0; for (let j = 0; j < 3; j++) x += (q === 1 && w[t[j] * 4] !== id ? 0 : w[t[j] * 4 + q]) * B[j]; iW[k * 4 + q] = Math.round(x); } iW[k * 4] = id; for (let q = 0; q < 4; q++) iR[k * 4 + q] = rnd();
  }
  const g = new THREE.InstancedBufferGeometry(), P: number[] = [], I: number[] = [], SEG = 5; for (let i = 0; i <= SEG; i++) { P.push(-1, i / SEG, 1, i / SEG); if (i < SEG) { const q = i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 2)); g.setIndex(I);
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 3)); g.setAttribute('iN', new THREE.InstancedBufferAttribute(iN, 4, true)); g.setAttribute('iU', new THREE.InstancedBufferAttribute(iU, 2)); g.setAttribute('iW', new THREE.InstancedBufferAttribute(iW, 4, true)); g.setAttribute('iR', new THREE.InstancedBufferAttribute(iR, 4)); g.instanceCount = n; return g;
}
function glowGeo(sparks: number) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const a: number[] = [0, 0]; for (let i = 0; i < sparks; i++) a.push(1, (i + 0.5) / sparks); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 2)); g.instanceCount = sparks + 1; return g;
}
