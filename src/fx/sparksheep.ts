/** 火花羊：一只由火花组成的大羊跑过夜空。
 *  造型 = 几百条笔画（羊毛卷、羊角、眉眼、围巾、四条腿），烘进一张小贴图；火花沿着笔画流动。
 *  步态、弹跳、围巾飘动都在顶点里按时间直接算，所以“过去某一刻的姿势”随时可以取到，尾迹和离体的火星就从那一刻飞出来。
 *  局部坐标：x 跑动方向，y 上，z 朝观众；单位 = size（大约是羊的半个身高）。 */
import * as THREE from 'three';
import type { V3 } from '../contracts';
import { Rng, TAU, clamp, smooth } from '../core/math';
import { HEAD, RIBBON_FS, RND, strip } from './glsl';

type Q = 0 | 1 | 2; type P3 = [number, number, number?]; type Col = readonly [number, number, number];
/** 骨头编号：0 身体 1 头 2/3 近远耳 4 脖子 5/6 围巾两条尾巴 7 羊尾 8.. 四条腿（近前、近后、远前、远后） */
const B = { BODY: 0, HEAD: 1, EAR: 2, EAR2: 3, NECK: 4, SCARF: 5, SCARF2: 6, TAIL: 7, LEG: 8 } as const;
/** 四条腿落地时在一个步态周期里的位置：后腿先后蹬地，前腿先后着地 */
const STRIKE = [0.56, 0.06, 0.65, 0.97];

/** 头部整体偏移：着色器里的遮挡和这里的笔画共用 */
const HX = -0.12, HY = -0.085, v2 = (x: number, y: number) => `vec2(${(x + HX).toFixed(4)},${(y + HY).toFixed(4)})`;
/** 骨架：给定时刻的整体位置和每根骨头的变换。两个着色器共用 */
const RIG = /* glsl */ `${HEAD}
uniform mat4 modelViewMatrix,projectionMatrix; uniform uint uSeed; uniform sampler2D uTape;
uniform float uT,uDur,uVh,uGain,uSeg,uSize,uSway; uniform vec3 uPos; uniform mat3 uRot; uniform vec4 uPath,uLeap;
in vec3 position; out vec4 vC,vG; out vec2 vS; flat out vec4 vF; flat out uint vI;
const float TAU=6.2831853; const vec4 CULL=vec4(0.,0.,2.,1.); ${RND}
const vec2 BC=vec2(-.08,.02),NK=vec2(.4,.16),E1=${v2(0.6, 0.42)},E2=${v2(1.1, 0.5)},K0=vec2(.33,.37),WT=vec2(-.68,.18);
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float phase(float t){return uPath.w*(t-uLeap.z*smoothstep(uLeap.x-uLeap.y,uLeap.x+uLeap.y,t));}
vec2 root(float t,float p){float u=t/uDur,x=clamp((t-uLeap.x)/(uLeap.y*1.2),-1.,1.),b=1.-x*x;return vec2((u-.5)*uPath.x,uPath.y*(1.-4.*(u-.5)*(u-.5))-.085*cos(p)+.03*cos(2.*p)+uPath.z*b*b);}
mat2 RB,RH; vec2 HN; float KB; // 这一刻的身体旋转、头部旋转、脖子位置、伸缩
vec2 body(vec2 q){return RB*((q-BC)*vec2(KB,1./KB))+BC;}
vec2 head(vec2 q){return HN+RH*(q-NK);}
float wave(float s,float i,float t){float w=s*6.2-t*8.5+i*2.1;return (.46-.26*i)*s-.02*i+.085*pow(max(s,0.),.75)*sin(w)+.025*s*sin(w*2.3+1.);}
vec2 LP; // 局部姿势坐标（不含整体位移），遮挡用
vec3 fig(vec3 q,int b,float t){
  float p=phase(t)*TAU; RB=rot(.15*sin(p+.2));KB=1.-.05*cos(p);HN=body(NK);RH=rot(.05-.09*sin(p-.7));
  if(b<4){ // 身体、头、耳朵：耳朵先绕耳根扇一下
    vec2 e=b==3?E2:E1; float f=b==2?-.12-.34*sin(p+2.3):b==3?.1+.3*sin(p+2.3):0.; vec2 r=e+rot(f)*(q.xy-e); q.xy=b==0?body(q.xy):head(r);
  }else if(b<7){ // 脖子、围巾
    vec2 a=b==4?q.xy:K0; a=mix(body(a),head(a),.6);
    if(b>4){float i=float(b-5),L=.95-.21*i,y0=wave(q.x,i,t),y1=wave(q.x+.03,i,t);vec2 n=normalize(vec2(y0-y1,-L*.03));a+=vec2(-L*q.x,y0)-n*q.y*(.74+.26*cos(q.x*5.-t*7.+i));} q.xy=a;
  }else if(b==7)q.xy=body(WT+rot(.3*sin(p*2.+1.))*(q.xy-WT));
  else{ // 四条腿：髋 → 膝 → 蹄，弯成一根软管
    int l=b-8; bool fr=(l&1)==0; float a=p+(l==0?.28:l==2?-.28:l==1?-.3:.3),th=fr?.42-.64*cos(a):-.36+.62*cos(a),kb=.5+.5*cos(fr?a-1.5:a+1.3),ka=(fr?-1.5:1.05)*kb*kb*sqrt(kb);
    vec2 H0=body(vec2(l==0?.22:l==1?-.44:l==2?.36:-.29,-.19)),K=H0+vec2(sin(th),-cos(th))*.28,F=K+vec2(sin(th+ka),-cos(th+ka))*.25,C=2.*K-(H0+F)*.5; float v=min(q.y,1.); vec2 g=normalize(mix(C-H0,F-C,v)); q.xy=mix(mix(H0,C,v),mix(C,F,v),v)+g*max(q.y-1.,0.)*.5+vec2(-g.y,g.x)*q.x;
  }
  LP=q.xy; float a=uSway*sin(t*.8+.4),c=cos(a),s=sin(a); vec2 o=root(t,p); return vec3(q.x*c+q.z*s+o.x,q.y+o.y,q.z*c-q.x*s);
}
vec4 px(int i,int row){return texelFetch(uTape,ivec2(i&255,(i>>8)*2+row),0);}
float I,rad,hot; vec3 C;
/** 把一颗火花画成朝镜头的带子。p = 这个顶点处的位置，tg = 往前的切线，f = 切线跨过的尾迹比例 */
void ribbon(vec3 p,vec3 tg,float x,float cap,float f,float ember){
  bool halo=position.x<-1.5; if(halo)cap=position.z;
  mat3 M=mat3(modelViewMatrix)*uRot; vec3 c=(modelViewMatrix*vec4(uPos+uRot*p*uSize,1.)).xyz,vd=normalize(c); float pm=projectionMatrix[1][1]*uVh*.5/max(-c.z,1e-4),R=uSize*pm;
  tg=M*tg; vec3 al=tg-vd*dot(tg,vd); float ln=length(al); al=ln*R>.004?al/ln:normalize(vec3(0.,1.,0.)-vd*vd.y); vec3 sd=cross(vd,al);
  float rp=rad*(1.-.5*x)*R;rp=rp>2.6?2.6+(rp-2.6)*.35:rp;vec2 cm=pow(vec2(min(1.,rp/.62)),2.-smoothstep(vec2(0.),vec2(2.,rp*8.),ln*R/f*vec2(.06,1.)));rp=max(rp,.62); float he=rp*2.2+.5,dt=1.-smoothstep(3.,9.,ln*R/(f*rp)),k=x*smoothstep(0.,1.,ln*R/(f*he*3.)),hd=.6*exp(-k*15.)+.4*exp(-k*4.);
  if(halo)he=rp*5.2+.5; else if(x>0.&&x<1.)he=min(he,rp*1.6+.8+ln*R*1.2);
  vC=vec4(mix(C,vec3(1.,.2,.03)*max(C.r,max(C.g,C.b)),smoothstep(0.,.9,k)*ember)*(hd*cm.x+.3*pow(max(1.-k,0.),1.45)*cm.y)*I*uGain*smoothstep(.02,.09,-c.z/uSize)*(halo?1.:1.-dt),halo?dt:0.); vG=vec4(position.y*he,cap*he,halo?-rp:rp,0.); vS=halo?position.yz:vec2(0.,k); vF=vec4(hot,1.,uT,.05); vI=uint(gl_InstanceID);
  gl_Position=projectionMatrix*vec4(c+(sd*position.y+al*cap)*he/pm,1.);
}
`;
/** 羊身上的火花：沿笔画流动 */
const VS_FIG = /* glsl */ `${RIG}
in vec4 aS,aK; float TA,TD,SH; vec4 H,H2; bool CL; int BN;
float at(float dl){float s=SH-aS.w*dl;return aS.x+(CL?fract(s):clamp(s,0.,1.))*(aS.y-1.);}
vec3 P(float t){ // 过去某一刻的位置：沿笔画流动 + 当时的姿势；现身前从身后聚拢，散场后带着惯性飞走
  float now=min(uT,TD),dl=now-min(t,TD),i=at(dl),i0=floor(i); vec3 q=mix(px(int(i0),0).xyz,px(int(i0)+1,0).xyz,i-i0),w=fig(q,BN,now-dl*aK.y);
  float a=max(t-TA,0.),e=exp(-3.8*a)*step(a,1.8); w+=(vec3(-1.05-uPath.x/uDur*a,.1,0.)+(H2.xyz-.5)*vec3(1.5,1.7,1.))*e;
  float f=max(t-TD,0.),g=1.-exp(-1.5*f);w+=(vec3(uPath.x/uDur*.6,.22,0.)+(H2.xyz-.5)*1.5)*g/1.5;w.y-=.5*(f-g/1.5)/1.5; return w;
}
float ell(vec2 q,vec2 c,vec2 r){return length((q-c)/r);}
void main(){
  uint id=uint(gl_InstanceID); H=rnd(id,1u);H2=rnd(id,2u); float j=clamp(position.x,0.,uSeg),x=j/uSeg,cap=position.x<0.?1.:position.x>uSeg?-1.:0.,e=x<1.?.6/uSeg:-.6/uSeg,y=x+e;
  int fl=int(aK.x);CL=fl>=32;BN=fl&31; TA=.05+.5*(1.-aK.z)+H.x*.55;TD=uDur-1.7+.85*aK.z+.55*H.y; float LF=.6+.9*H.z,TL=.3*(.7+.6*H.w),now=min(uT,TD); SH=fract(aS.z+aS.w*now); if(uT<TA||uT>TD+LF){gl_Position=CULL;return;}
  vec3 tg=P(max(uT-TL*y*sqrt(y),TA)),p=P(max(uT-TL*x*sqrt(x),TA)); tg=e>0.?p-tg:tg-p; vec2 b=LP; vec4 cc=px(int(at(0.)),1); C=cc.rgb;
  // 遮挡：头、角、耳、围巾在前，压住身后的羊毛；腿根藏进羊毛里
  float h=1.;
  if(BN==0||BN==7||BN==5||BN==6){vec2 q=transpose(RH)*(b-HN)+NK;h=min(min(ell(q,${v2(0.8, 0.5)},vec2(.36,.355)),ell(q,${v2(0.565, 0.675)},vec2(.21))),ell(q,${v2(0.49, 0.355)},vec2(.15,.088)));
    if(BN==0){h=min(h,ell(q,${v2(0.79, 0.17)},vec2(.315,.145)));vec2 a=mix(body(K0),HN+RH*(K0-NK),.6)-b;vec2 s=a.x/vec2(.95,.74),d=abs(vec2(-a.y)-vec2(wave(s.x,0.,now),wave(s.y,1.,now)))/.075+step(s,vec2(-.02))*9.+step(vec2(1.02),s)*9.;h=min(h,min(d.x,d.y));} h=smoothstep(.96,1.06,h);}
  else if(BN>=8){vec2 q=(transpose(RB)*(b-BC))/vec2(KB,1./KB)/vec2(.62,.475);h=smoothstep(.95,1.03,length(q));}
  float a=uT-TA,f1=max(uT-TD,0.)/LF; I=cc.a*h*(CL?1.:smoothstep(0.,.06,SH)*(1.-smoothstep(.94,1.,SH)))*mix(.3,1.,smoothstep(0.,1.1,a))*smoothstep(0.,.08,a);
  float sh=.5+.5*sin(dot(b,vec2(4.2,2.6))+uT*6.5),tw=step(.965,H2.w),bk=.5+.5*sin(uT*(7.+6.*H.x)+H.y*TAU); I*=.72+.75*sh*sh*sh*sh+.35*H.z; I*=1.+tw*2.6*bk*bk*bk*bk; // 光波从头扫到尾；少数火花一眨一眨
  rad=aK.w*(.8+.4*H.w)*(1.+.7*tw); I*=(1.-f1)*3.2; C=mix(C,vec3(1.,.15,.015),smoothstep(0.,.7,f1)); hot=.7; ribbon(p,tg,x,cap,abs(y*sqrt(y)-x*sqrt(x)),.25);
}`;
/** 离体的火星：0 = 一路甩在身后的尾迹，1 = 蹄子落地溅起的火花 */
const VS_EMB = /* glsl */ `${RIG}
uniform float uM,uHit[8]; uniform int uKind; vec3 O,V; vec4 H,H2; float TA,K,G,WG;
vec3 P(float t){float s=max(t-TA,0.),g=1.-exp(-K*s);vec3 w=O+V*g/K;w.y-=G*(s-g/K)/K;return w+vec3(sin(s*2.7+H.x*TAU),sin(s*3.1+H.y*TAU),sin(s*2.3+H.z*TAU))*WG*s;}
void main(){
  uint id=uint(gl_InstanceID); H=rnd(id,1u);H2=rnd(id,2u); float j=clamp(position.x,0.,uSeg),x=j/uSeg,cap=position.x<0.?1.:position.x>uSeg?-1.:0.,e=x<1.?.6/uSeg:-.6/uSeg,y=x+e,LF,TL; vec3 q; int b; vec4 cc=vec4(1.); int l=int(id)%4; bool ok;
  if(uKind==0){
    float ty=H.w,per=1.5+4.6*H.x*sqrt(H.x)+.8*H.y; per*=ty>.9?1.2:1.; float off=H.z*per,m=floor((uT-off)/per); TA=off+m*per;LF=per*.97; uint um=uint(int(m)+7); H=rnd(id,31u+um*2u);H2=rnd(id,32u+um*2u); H.w=ty; ok=TA>.25&&TA<uDur-.5&&uT-TA<LF;
    int i=int(H.x*uM); vec4 a=px(i,0); q=a.xyz;b=int(a.w);cc=px(i,1);
  }else{TA=uHit[l*2+int((id>>2)&1u)];LF=.28+.55*H.x; ok=TA>.3&&uT-TA<LF&&uT>=TA&&TA<uDur-1.; q=vec3(0.,1.2,l>1?-.06:.06);b=8+l;}
  if(!ok){gl_Position=CULL;return;}
  O=fig(q,b,TA); float u=(uT-TA)/LF,r=uPath.x/uDur;
  if(uKind==0){ // 三种：细尘、火星、几颗拖长尾的大火星
    K=.75;G=.13;WG=.012; V=vec3(r*(.3+.65*H2.w),.03,0.)+(H2.xyz-.5)*vec3(.3,.3,.35); float du=step(H.w,.6),bg=step(.93,H.w),w=.5+.5*sin(uT*(9.+12.*H2.w)+H2.x*TAU);
    TL=mix(.28+.4*H.y,.04,du)*(1.+.6*u)+bg*.5; C=mix(mix(vec3(1.,.5,.13),cc.rgb,.35),vec3(1.,.12,.012),smoothstep(.25,1.,u)); C=mix(C,vec3(1.,.72,.42),du*step(.6,H.y)*.7);
    rad=mix(.0028+.0016*H.y,.0025,du)+bg*.002; I=mix(.55+.8*H.z,.3+2.6*w*w*w*w,du*step(.3,H.z))*(1.+bg*.7)*pow(1.-u,1.1)*smoothstep(0.,.03,u)*smoothstep(0.,.35,cc.a)*6.;
  }else{float a=(H.y-.35)*2.6;K=2.6;G=1.5;WG=.02;TL=.1;V=vec3(-sin(a)*.8-.5,cos(a)*.8,(H2.x-.5)*.9)*(.6+1.5*H2.y*H2.y); C=mix(vec3(1.,.6,.22),vec3(1.,.13,.01),smoothstep(.15,.9,u));rad=.0042*(.7+.6*H.w);I=(1.-u)*(1.-u)*(.5+1.5*H.z)*8.;}
  hot=.7; vec3 tg=P(max(uT-TL*y*sqrt(y),TA)),p=P(max(uT-TL*x*sqrt(x),TA)); if(uKind==0)I*=mix(.22,1.,1.-smoothstep(-1.,.1,p.x-(uT/uDur-.5)*uPath.x)); ribbon(p,e>0.?p-tg:tg-p,x,cap,abs(y*sqrt(y)-x*sqrt(x)),.6);
}`;

/** 火星河：身体各处和蹄子跑过的路线，撒成一粒粒火星留在天上，越往后越散、越往下沉。一股分 CH 节画 */
const CH = 6, VS_RIV = /* glsl */ `${RIG}
uniform float uM; vec4 H,H2; vec3 Q; int BN; float G;
vec3 riv(float a){ // 离体 a 秒的火星现在在哪儿：散布只跟离体时刻有关，所以每一粒都走自己的一条平滑弧线
  float te=uT-a; G=1.-exp(-1.2*a); vec3 w=fig(Q,BN,te); w.x+=uPath.x/uDur*.28*G; w.y-=.2*(a-G/1.2);
  return w+vec3(sin(te*3.1+H.y*TAU)+.6*sin(te*7.3+H.z*TAU),sin(te*3.7+H.z*TAU)+.6*sin(te*6.1+H.w*TAU),sin(te*2.9+H.w*TAU))*(.012+.1*G);
}
void main(){
  int st=gl_InstanceID/${CH},ck=gl_InstanceID%${CH}; H=rnd(uint(st),3u);H2=rnd(uint(st),4u); bool hoof=st%7==0; int l=(st/7)%4;
  float j=clamp(position.x,0.,uSeg),x=j/uSeg,cap=position.x<0.&&ck==0?1.:position.x>uSeg&&ck==${CH - 1}?-1.:0.,e=x<1.?.6/uSeg:-.6/uSeg,LF=1.8+3.4*H.x*H.x,a=LF*(float(ck)+x)/${CH}.,te=uT-a,u=a/LF;
  vec4 A=px(int(H2.x*uM),0),cc=px(int(H2.x*uM),1); Q=hoof?vec3((H2.y-.5)*.1,1.12,l>1?-.1:.1):A.xyz;BN=hoof?8+l:int(A.w);
  vec3 tg=riv(a+LF*e/${CH}.),p=riv(a); tg=e>0.?p-tg:tg-p;
  float I=pow(1.-u,1.2)*smoothstep(.5,1.4,te)*(1.-smoothstep(uDur-1.5,uDur-.7,te))*(hoof?.8:1.)*(.5+.9*H2.z*H2.z)*7.;
  float bx=p.x-(uT/uDur-.5)*uPath.x; I*=hoof?smoothstep(0.,.1,a)*mix(1.,.3,smoothstep(-1.3,-.7,bx)):1.-smoothstep(-1.35,-.5,bx); // 只在身后亮起来，不盖住羊
  vec3 col=mix(mix(vec3(1.,.6,.24),cc.rgb,hoof?0.:.4),vec3(1.,.13,.012),smoothstep(.12,.95,u));
  mat3 M=mat3(modelViewMatrix)*uRot; vec3 c=(modelViewMatrix*vec4(uPos+uRot*p*uSize,1.)).xyz,vd=normalize(c); float pm=projectionMatrix[1][1]*uVh*.5/max(-c.z,1e-4),R=uSize*pm;
  tg=M*tg; vec3 al=tg-vd*dot(tg,vd); float ln=length(al),cs=(uPath.x/uDur+.35)*40.; I*=1.-smoothstep(.14,.34,cs*LF*abs(e)/(${CH}.*max(ln*R,1e-3))); al=ln*R>.004?al/ln:normalize(vec3(0.,1.,0.)-vd*vd.y); vec3 sd=cross(vd,al); // 折返处挤成一团的地方淡掉
  float rp=max(.0014*R,.6),sw=min((.006+(.02+.075*H2.w)*G)*R,60.),he=rp*2.2+2.1+sw;
  vC=vec4(col*I*uGain*smoothstep(.02,.09,-c.z/uSize),1.); vG=vec4(position.y*he,cap*he,rp,sw); vS=vec2(te*cs,.05+.75*u); vF=vec4(.3,clamp(.0034*R,.75,2.1),uT,0.); vI=uint(st)*977u+3u;
  gl_Position=projectionMatrix*vec4(c+(sd*position.y+al*cap)*he/pm,1.);
}`;

/** 夜幕：羊身后垫几块软边椭圆（头、身子、四条腿），用“取小”混合把那里的烟花压暗。背后开什么花都不会盖住羊脸，本来就暗的夜空不受影响 */
const VS_VEIL = /* glsl */ `${RIG}
in vec4 aE,aB;
void main(){
  int b=int(aB.x); vec3 o=fig(vec3(aE.xy,aB.y),b,uT),u=fig(vec3(aE.x+aE.z,aE.y,aB.y),b,uT)-o,v=fig(vec3(aE.x,aE.y+aE.w,aB.y),b,uT)-o; vS=position.xy*1.5;
  vC=vec4(aB.z,aB.w*smoothstep(.55,1.5,uT)*(1.-smoothstep(uDur-1.6,uDur-.7,uT)),0.,0.); vG=vec4(0.); vF=vec4(0.); vI=0u;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(uPos+uRot*(o+u*vS.x+v*vS.y)*uSize,1.);
}`, FS_VEIL = /* glsl */ `${HEAD}
in vec4 vC; in vec2 vS; layout(location=0) out vec4 oC;
void main(){float k=smoothstep(1.45,.7,length(vS))*vC.y; oC=vec4(exp(mix(4.,log(vC.x),k))*vec3(.8,.82,1.),6e4);}`;
/** 椭圆：中心 xy、半径 xy ／ 骨头、深度、压到多暗、力度 */
const VEIL = [[-0.08, 0.02, 0.74, 0.58, B.BODY, 0, 0.075, 1], [0.69, 0.46, 0.5, 0.42, B.HEAD, 0.05, 0.05, 1], ...[0, 1, 2, 3].map((l) => [0, 0.66, 0.13, 0.62, B.LEG + l, l > 1 ? -0.06 : 0.06, 0.13, 1])];

/** 画笔：一笔一笔把羊写成折线，等距重采样，记进贴图 */
interface Ink { bone: number; c: Col | ((x: number, y: number, u: number) => Col); /** 亮度 */ b?: number | ((x: number, y: number, u: number) => number); /** 每单位长度多少颗火花 */ dens?: number; /** 流速（单位/秒） */ flow?: number; closed?: boolean; /** 尾迹里带多少整体运动 */ mo?: number; w?: number; z?: number | ((x: number, y: number) => number); /** 腿和围巾的笔画坐标一头是比例，折算成长度 */ sx?: number; sy?: number; order?: number }
class Pen {
  /** 头部笔画的偏移和深度压扁 */ zk = 0.35;
  tape: number[] = []; ink: number[] = []; inst: number[][] = []; n = 0; constructor(private g: Rng) {}
  add(pt: P3[], o: Ink) {
    if (o.closed) pt = [...pt, pt[0]]; const sx = o.sx ?? 1, sy = o.sy ?? 1, L = [0]; for (let i = 1; i < pt.length; i++) L.push(L[i - 1] + Math.hypot((pt[i][0] - pt[i - 1][0]) * sx, (pt[i][1] - pt[i - 1][1]) * sy)); const len = L[pt.length - 1]; if (len < 1e-4) return;
    const m = Math.max(3, Math.ceil(len / 0.012) + 1), st = this.n; let k = 0, vis = 0; for (let i = 0; i < m; i++) { const u = i / (m - 1), a = u * len; while (k < pt.length - 2 && L[k + 1] < a) k++; const f = clamp((a - L[k]) / Math.max(1e-6, L[k + 1] - L[k]), 0, 1), x = pt[k][0] + (pt[k + 1][0] - pt[k][0]) * f, y = pt[k][1] + (pt[k + 1][1] - pt[k][1]) * f, z = pt[k][2] ?? (typeof o.z === 'function' ? o.z(x, y) : o.z ?? 0), c = typeof o.c === 'function' ? o.c(x, y, u) : o.c, b = typeof o.b === 'function' ? o.b(x, y, u) : o.b ?? 1; if (b > 0.02) vis++; const hd = o.bone === B.HEAD || o.bone === B.EAR || o.bone === B.EAR2 || o.bone === B.NECK; this.tape.push(hd ? x + HX : x, hd ? y + HY : y, z * this.zk, o.bone); this.ink.push(c[0], c[1], c[2], b); this.n++; }
    const n = Math.max(1, Math.round(len * (o.dens ?? 100) * (0.35 + 0.65 * (vis / m)))), od = o.order ?? clamp((pt[pt.length >> 1][0] + 0.95) / 2, 0, 1), fl = (o.flow ?? 0.15) / len, o0 = this.g.next(); for (let i = 0; i < n; i++) this.inst.push([st, m, (i + this.g.range(-0.3, 0.3)) / n + o0 + 1, fl, o.bone + (o.closed ? 32 : 0), o.mo ?? 0.14, od, o.w ?? 0.0046]);
  }
}
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 24): P3[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as P3; });
const mixc = (a: Col, b: Col, t: number): Col => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const CREAM: Col = [1, 0.74, 0.42], GOLD: Col = [1, 0.36, 0.06], HORN: Col = [1, 0.17, 0.008], SKIN: Col = [1, 0.33, 0.12], PINK: Col = [1, 0.06, 0.09], RED: Col = [1, 0.01, 0.006], REDH: Col = [1, 0.035, 0.012], HOOF: Col = [1, 0.13, 0.01], WHITE: Col = [1, 0.82, 0.6];

/** 羊毛卷：一团一个螺旋，后画的压住先画的，像叠起来的祥云 */
interface Curl { x: number; y: number; r: number; a: number; d: number; t: number }
function curls(pen: Pen, L: Curl[], bone: number, o: { hide?: (x: number, y: number) => boolean; z: (x: number, y: number) => number; dens: number; order?: number; y0: number; y1: number; b: number }) {
  L.forEach((c, i) => {
    const p: P3[] = []; for (let k = 0; k <= 70; k++) { const t = k / 70, a = c.a + c.d * t * TAU * c.t, r = c.r * (1 - 0.88 * Math.pow(t, 0.8)); p.push([c.x + Math.cos(a) * r, c.y + Math.sin(a) * r]); }
    pen.add(p, { bone, z: o.z, dens: o.dens, order: o.order, flow: 0.17, w: 0.0044, c: (_x, y) => mixc(GOLD, CREAM, smooth(o.y0, o.y1, y)), b: (x, y, u) => { if (o.hide?.(x, y)) return 0; for (let j = i + 1; j < L.length; j++) if ((x - L[j].x) ** 2 + (y - L[j].y) ** 2 < (L[j].r * 0.97) ** 2) return 0; return o.b * (0.62 + 0.6 * smooth(o.y0, o.y1, y)) * (u < 0.45 ? 1.15 : 0.8); } });
  });
}
/** 整只羊 */
function sheep(g: Rng) {
  const pen = new Pen(g), bx = -0.08, by = 0.02, rx = 0.66, ry = 0.51, bz = (x: number, y: number) => 0.36 * Math.sqrt(Math.max(0, 1 - ((x - bx) / (rx + 0.06)) ** 2 - ((y - by) / (ry + 0.06)) ** 2));
  // 身体：外圈一朵朵云，里面再叠两圈
  const L: Curl[] = [], ring = (n: number, k: number, r: number, off: number) => { for (let i = 0; i < n; i++) { const a = ((i + off) / n) * TAU, px = Math.cos(a), py = Math.sin(a); L.push({ x: bx + px * (rx - 0.14) * k, y: by + py * (ry - 0.14) * k, r: r * g.range(0.94, 1.1), a: a + (i % 2 ? 1 : -1) * 1.9, d: i % 2 ? -1 : 1, t: g.range(1.9, 2.3) }); } };
  ring(12, 1, 0.16, 0.3); ring(8, 0.58, 0.15, 0.1); ring(3, 0.2, 0.14, 0.6); curls(pen, L, B.BODY, { z: bz, dens: 74, y0: -0.45, y1: 0.45, b: 1.5 });
  // 尾巴
  curls(pen, [{ x: -0.8, y: 0.22, r: 0.115, a: 0.4, d: 1, t: 2 }], B.TAIL, { z: () => 0.05, dens: 80, y0: 0, y1: 0.4, b: 1.5 });

  // 头：羊毛球 → 脸 → 角 → 耳朵。前面的压住后面的
  const fx = 0.93, fy = 0.45, frx = 0.19, fry = 0.215, face = (x: number, y: number, k = 1) => ((x - fx) / (frx * k)) ** 2 + ((y - fy) / (fry * k)) ** 2 < 1, nx = 0.565, ny = 0.675, inHorn = (x: number, y: number) => (x - nx) ** 2 + (y - ny) ** 2 < 0.205 ** 2, inEar = (x: number, y: number) => ((x - 0.49) / 0.14) ** 2 + ((y - 0.355) / 0.08) ** 2 < 1;
  const hl: Curl[] = []; for (let i = 0; i < 9; i++) { const a = 0.45 + (i / 9) * TAU; hl.push({ x: 0.76 + Math.cos(a) * 0.23, y: 0.5 + Math.sin(a) * 0.23, r: 0.11 * g.range(0.95, 1.08), a: a + (i % 2 ? 1.9 : -1.9), d: i % 2 ? -1 : 1, t: 2 }); }
  hl.push({ x: 0.78, y: 0.79, r: 0.115, a: 2.2, d: -1, t: 2.1 }, { x: 0.93, y: 0.74, r: 0.1, a: 1, d: -1, t: 2 }, { x: 0.83, y: 0.66, r: 0.1, a: 3, d: 1, t: 2 }, { x: 0.7, y: 0.42, r: 0.105, a: 3, d: -1, t: 2 });
  curls(pen, hl, B.HEAD, { z: () => 0.3, dens: 96, order: 0.9, y0: 0.1, y1: 0.8, b: 1.5, hide: (x, y) => face(x, y, 1.04) || inHorn(x, y) || inEar(x, y) });
  const hd = (o: Partial<Ink>): Ink => ({ bone: B.HEAD, c: SKIN, z: 0.36, order: 0.95, mo: 0.04, flow: 0.07, ...o });
  pen.add(arc(fx, fy, frx, fry, 0.35, 0.35 + TAU, 60), hd({ closed: true, dens: 150, b: 1, c: mixc(SKIN, CREAM, 0.3) }));
  for (let i = 0; i < 210; i++) { const r = Math.sqrt((i + 0.5) / 210) * 0.9, a = i * 2.39996, x = fx + Math.cos(a) * frx * r, y = fy + Math.sin(a) * fry * r; pen.add([[x, y], [x + 0.004, y + 0.003]], hd({ dens: 1, b: 0.42, w: 0.0048, flow: 0.0004, closed: true })); } // 脸上淡淡一层底色
  const ex = [fx - 0.064, fx + 0.104], ew = [0.052, 0.043]; for (let e = 0; e < 2; e++) pen.add(arc(ex[e], fy + 0.018, ew[e], 0.056, 0.12, Math.PI - 0.12, 24), hd({ dens: 330, c: WHITE, b: 1.35, flow: 0.04, w: 0.0056, z: 0.4 }));
  pen.add([[fx + 0.01, fy - 0.042], [fx + 0.05, fy - 0.042], [fx + 0.03, fy - 0.064]], hd({ closed: true, dens: 300, c: PINK, b: 0.9, flow: 0.03, z: 0.42 }));
  for (const q of [-1, 1]) pen.add(arc(fx + 0.03 + q * 0.029, fy - 0.074, 0.029, 0.033, Math.PI, TAU, 16), hd({ dens: 260, c: WHITE, b: 1.05, flow: 0.03, w: 0.0046, z: 0.42 }));
  for (const [x, w] of [[fx - 0.122, 0.036], [fx + 0.142, 0.024]]) for (let i = 0; i < 3; i++) pen.add(arc(x, fy - 0.05, w * (1 - i * 0.33), 0.027 * (1 - i * 0.33), 0, TAU, 18), hd({ closed: true, dens: 200, c: PINK, b: 0.6, flow: 0.03, z: 0.38 }));
  // 羊角：粗的一圈半，带横纹
  const horn = (cx: number, cy: number, R: number, a0: number, dir: number, turns: number, o: Partial<Ink>, m: number, hide: (x: number, y: number) => boolean) => {
    const at = (t: number, q: number): P3 => { const a = a0 + dir * t * TAU * turns, r = R * (0.8 * Math.pow(1 - t, 0.85) + 0.12), w = R * (0.3 * Math.pow(1 - t, 0.7) + 0.03); return [cx + Math.cos(a) * (r + q * w), cy + Math.sin(a) * (r + q * w)]; }, base = (b: number) => (x: number, y: number) => (hide(x, y) ? 0 : b * m), col = (_x: number, y: number) => mixc(HORN, [1, 0.36, 0.045], smooth(cy - R, cy + R, y));
    for (const q of [1, -1, 0.33, -0.33]) pen.add(Array.from({ length: 70 }, (_, i) => at(i / 69, q)), hd({ ...o, c: col, dens: Math.abs(q) === 1 ? 150 : 80, b: base(Math.abs(q) === 1 ? 1.15 : 0.45), flow: 0.12 }));
    for (let i = 0; i < 14; i++) { const t = 0.02 + Math.pow(i / 14, 0.9) * 0.88; pen.add([-1, -0.5, 0, 0.5, 1].map((q) => at(t + (1 - q * q) * 0.02, q)), hd({ ...o, c: col, dens: 140, b: base(0.7), flow: 0.04 })); }
    pen.add([at(1, 1), at(1.0, 0), at(1, -1)], hd({ ...o, c: col, dens: 160, b: base(1) })); pen.add([at(0, 1), at(0, 0), at(0, -1)], hd({ ...o, c: col, dens: 160, b: base(0.9) }));
  };
  horn(nx, ny, 0.185, 0.35, 1, 1.32, { z: 0.42 }, 1, () => false); horn(1.1, 0.745, 0.13, Math.PI - 0.5, -1, 1.25, { z: 0.1 }, 0.8, (x, y) => face(x, y, 1.08) || hl.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 < c.r ** 2));
  // 耳朵：叶子形，里面粉的
  const ear = (x: number, y: number, a: number, len: number, w: number, bone: number, z: number, b: number) => { const c = Math.cos(a), q = Math.sin(a), leaf = (k: number): P3[] => Array.from({ length: 41 }, (_, i) => { const t = (i / 40) * TAU, u = 0.5 - 0.5 * Math.cos(t), v = Math.sin(t) * Math.pow(u, 0.25) * (1 - 0.35 * u) * w * k, l = len * (0.5 + (u - 0.5) * (0.5 + 0.5 * k)); return [x + c * l - q * v, y + q * l + c * v]; }); pen.add(leaf(1), { bone, c: mixc(CREAM, SKIN, 0.35), dens: 150, b, z, closed: true, flow: 0.1, order: 0.85, mo: 0.08 }); pen.add(leaf(0.55), { bone, c: PINK, dens: 110, b: b * 0.7, z, closed: true, flow: 0.08, order: 0.85, mo: 0.08 }); };
  ear(0.6, 0.42, Math.PI + 0.45, 0.25, 0.075, B.EAR, 0.44, 1.05); ear(1.1, 0.5, -0.35, 0.16, 0.05, B.EAR2, 0.1, 0.7);

  // 围巾：一圈 + 两条往后飘的尾巴，带穗子和金线
  const sc = (u: number, v: number): P3 => { const a = Math.PI + 0.3 + u * (Math.PI - 0.62), k = 1 + v * 0.2; return [0.785 + Math.cos(a) * 0.285 * (0.97 + 0.03 * k), 0.36 + Math.sin(a) * 0.235 * k]; };
  for (let i = 0; i <= 5; i++) { const v = i / 5, e = i === 0 || i === 5; pen.add(Array.from({ length: 30 }, (_, k) => sc(k / 29, v * 2 - 1)), { bone: B.NECK, z: 0.42, c: e ? REDH : RED, dens: e ? 150 : 100, b: e ? 1.05 : 0.6, flow: 0.14, order: 0.8 }); }
  for (let t = 0; t < 2; t++) { const W = 0.05, SL = t ? 0.74 : 0.95; for (let i = 0; i <= 5; i++) { const v = (i / 5) * 2 - 1, e = Math.abs(v) === 1; pen.add(Array.from({ length: 40 }, (_, k) => [k / 39, v * W * (0.8 + 0.2 * smooth(0, 0.3, k / 39)), 0.4 - t * 0.02]), { bone: B.SCARF + t, sx: SL, c: e ? REDH : RED, dens: e ? 140 : 85, b: e ? 1.05 : 0.55, flow: 0.4, mo: 0.2, order: 0.45 }); }
    for (const q of [0.8, 0.87]) pen.add([-1, 0, 1].map((v) => [q, v * W, 0.42] as P3), { bone: B.SCARF + t, sx: SL, c: GOLD, dens: 220, b: 0.9, flow: 0.03, order: 0.4 });
    for (let i = 0; i < 8; i++) { const v = (i / 7) * 2 - 1; pen.add([[1, v * W, 0.4], [1.1 + 0.03 * (i % 2), v * W * 1.35, 0.4]], { bone: B.SCARF + t, sx: SL, c: RED, dens: 130, b: 0.8, flow: 0.25, mo: 0.4, order: 0.3 }); } }
  // 金铃铛
  pen.add(arc(0.86, 0.065, 0.055, 0.055, 0, TAU, 30), { bone: B.NECK, z: 0.46, closed: true, c: [1, 0.4, 0.05], dens: 220, b: 1.1, flow: 0.08, order: 0.85 }); pen.add([[0.812, 0.066], [0.908, 0.066]], { bone: B.NECK, z: 0.46, c: GOLD, dens: 200, b: 0.7, order: 0.85 }); pen.add(arc(0.86, 0.036, 0.012, 0.012, 0, TAU, 12), { bone: B.NECK, z: 0.46, closed: true, c: WHITE, dens: 200, b: 0.9, order: 0.85 });

  // 四条腿：坐标 = (横向, 沿腿 0~1，>1 是蹄子)
  for (let l = 0; l < 4; l++) {
    const far = l > 1, k = far ? 0.4 : 1, z = far ? -0.18 : 0.18, bone = B.LEG + l, w0 = 0.085, w1 = 0.057, wd = (v: number) => w0 + (w1 - w0) * smooth(0, 0.9, v), LL = 0.53, o = (x: Partial<Ink>): Ink => ({ bone, z, sy: LL, c: SKIN, dens: 110, mo: 0.08, order: l % 2 ? 0.25 : 0.65, flow: 0.18, ...x }), hoof: P3[] = [[-w1 * 1.02, 1.0], [w1 * 1.02, 1.0], [w1 * 1.32, 1.2], [0, 1.23], [-w1 * 1.32, 1.2]];
    for (const q of [-1, 1]) pen.add(Array.from({ length: 26 }, (_, i) => [q * wd(i / 25), i / 25]), o({ c: (_x, y) => mixc(CREAM, SKIN, y), b: 1.05 * k, dens: 140 }));
    for (const q of [-0.5, 0, 0.5]) pen.add(Array.from({ length: 20 }, (_, i) => [q * wd(i / 19), i / 19]), o({ b: 0.25 * k, dens: 60 }));
    pen.add(hoof, o({ closed: true, c: HOOF, b: 1.3 * k, dens: 200, flow: 0.08 })); pen.add([[0, 1.05], [0, 1.22]], o({ c: HOOF, b: 0.8 * k, dens: 160, flow: 0.03 })); pen.add([[-w1 * 1.1, 1.1], [w1 * 1.1, 1.1]], o({ c: HOOF, b: 0.6 * k, dens: 130, flow: 0.05 }));
    pen.add(hoof, o({ closed: true, c: HOOF, b: 0.2 * k, dens: 100, mo: 0.42 })); // 蹄子拉出来的光弧
  }
  return pen;
}

export interface SheepRun { /** 路线正中，世界坐标 */ pos: V3; /** 侧面朝哪边（水平方位角，指向观众） */ yaw: number; /** 羊的半个身高（米） */ size: number; /** 从现身到散尽的秒数，不含最后飘落的火星 */ dur: number; /** 跑过的总路程（米）；不给就按画面宽度，从一头跑到另一头 */ dist?: number; /** 1 = 观众看着往右跑，-1 = 往左 */ dir?: 1 | -1; seed?: number }
/** 步频、整段弧线的高度、大跳的高度（单位都是 size）：着色器和 where() 共用 */
const FREQ = 1.55, ARC = 0.34, LEAP = 0.38, TAIL = 3.4, EMB = [900, 1900, 3000], FIG = [0.42, 0.7, 1], RIV = [24, 52, 88];

export class SparkSheep {
  readonly group = new THREE.Group();
  /** 强光信息。推进 Fireworks.extra 就能照亮世界和烟，fw.clear() 和 fw.setQuality() 也会一起管到羊 */ readonly light = { on: false, pos: new THREE.Vector4(0, 1e4, 0, 1), col: new THREE.Vector3(), stop: () => this.stop(), setQuality: (q: Q) => this.setQuality(q) };
  /** 每次蹄子落地；大跳腾空的那一刻 */ onStep?: (leg: number, pos: V3) => void; onLeap?: (pos: V3) => void;
  /** 亮度倍率 */ gain = 1;
  private t = -1; private dur = 1; private run = false; private size = 1; private pos = new THREE.Vector3(); private right = new THREE.Vector3(1, 0, 0); private dist = 0; private fit = false; private hit = new Float32Array(8).fill(-99); private lp = 0; private leapt = false; private m: THREE.Mesh[] = []; private n: number[] = []; private u: Record<string, THREE.IUniform>; private q: Q; private nFig: number;
  constructor(q: Q = 2) {
    this.q = q; const g = new Rng(2027), pen = sheep(g), rows = Math.ceil((pen.n + 1) / 256), d = new Float32Array(256 * rows * 2 * 4); for (let i = 0; i < pen.n; i++) { const r = i >> 8, c = i & 255; for (let k = 0; k < 4; k++) { d[((r * 2) * 256 + c) * 4 + k] = pen.tape[i * 4 + k]; d[((r * 2 + 1) * 256 + c) * 4 + k] = pen.ink[i * 4 + k]; } }
    const tex = new THREE.DataTexture(d, 256, rows * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    this.u = { uTape: { value: tex }, uSeed: { value: 7 }, uT: { value: -1 }, uDur: { value: 1 }, uVh: { value: 1080 }, uGain: { value: 1 }, uSize: { value: 1 }, uM: { value: pen.n - 1 }, uSway: { value: 0.16 }, uHit: { value: this.hit }, uPos: { value: this.pos }, uRot: { value: new THREE.Matrix3() }, uPath: { value: new THREE.Vector4(8, ARC, LEAP, FREQ) }, uLeap: { value: new THREE.Vector4(1, 1, 0, 0) } };
    const list = g.shuffle(pen.inst), N = (this.nFig = list.length), aS = new Float32Array(N * 4), aK = new Float32Array(N * 4); list.forEach((v, i) => { aS.set(v.slice(0, 4), i * 4); aK.set(v.slice(4), i * 4); });
    const veil = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(VEIL.flatMap((e) => e.slice(k, k + 4))), 4); this.group.renderOrder = 51; // 整只羊画在所有烟花之后
    [6, 6, 5, 12, 0].forEach((seg, k) => {
      const geo = new THREE.InstancedBufferGeometry(), { p, ix } = k < 4 ? strip(seg, k < 3) : { p: [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], ix: [0, 1, 2, 2, 1, 3] };
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(ix); if (k === 0) { geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4)); geo.setAttribute('aK', new THREE.InstancedBufferAttribute(aK, 4)); } if (k === 4) { geo.setAttribute('aE', veil(0)); geo.setAttribute('aB', veil(4)); } geo.instanceCount = 1; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: [VS_FIG, VS_EMB, VS_EMB, VS_RIV, VS_VEIL][k], fragmentShader: k < 4 ? RIBBON_FS : FS_VEIL, uniforms: { ...this.u, uKind: { value: k - 1 }, uSeg: { value: seg } }, transparent: true, depthTest: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: k < 4 ? THREE.AddEquation : THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false });
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = k < 4 ? 51 : 50; mesh.matrixAutoUpdate = false; mesh.onBeforeRender = (r) => { r.getCurrentViewport(VP); this.u.uVh.value = VP.w; geo.instanceCount = this.run ? this.n[k] : 1; }; mesh.onAfterRender = () => { if (!this.run) mesh.visible = false; }; this.m.push(mesh); this.group.add(mesh);
    }); this.setQuality(q);
  }
  /** 一共多少颗火花 */ get sparks() { return this.n[0] + this.n[1] + this.n[2]; }
  get active() { return this.run; }
  setQuality(q: Q) { this.q = q; this.n = [Math.round(this.nFig * FIG[q]), EMB[q], q ? 240 : 96, RIV[q] * CH, VEIL.length]; }
  start(o: SheepRun) {
    const d = o.dir ?? 1; this.run = true; this.t = 0; this.dur = Math.max(3.5, o.dur); this.size = o.size; this.pos.fromArray(o.pos); this.right.set(Math.cos(o.yaw) * d, 0, -Math.sin(o.yaw) * d); (this.u.uRot.value as THREE.Matrix3).set(this.right.x, 0, Math.sin(o.yaw), 0, 1, 0, this.right.z, 0, Math.cos(o.yaw)); this.u.uSeed.value = (o.seed ?? 7) >>> 0; this.hit.fill(-99); this.lp = 0; this.leapt = false;
    this.fit = !o.dist; this.dist = o.dist ? o.dist / o.size : 8; for (const m of this.m) m.visible = true;
    // 大跳：正好落在四蹄腾空的那一拍
    const w = 0.8, D = 0.92, k = Math.round((this.dur * 0.52 - D / 2) * FREQ - 0.5); (this.u.uLeap.value as THREE.Vector4).set((k + 0.5) / FREQ + D / 2, w, D, 0); this.sync();
  }
  stop() { this.run = false; this.light.on = false; for (const m of this.m) m.visible = false; }
  private sync() { const u = this.u; u.uT.value = this.t; u.uDur.value = this.dur; u.uSize.value = this.size; u.uGain.value = this.gain * (this.q === 2 ? 1 : this.q ? 1.25 : 1.6); (u.uPath.value as THREE.Vector4).set(this.dist, ARC, LEAP, FREQ); }
  private phase(t: number) { const L = this.u.uLeap.value as THREE.Vector4; return FREQ * (t - L.z * smooth(L.x - L.y, L.x + L.y, t)); }
  /** 身体中心现在在哪儿（世界坐标） */
  where(t = this.t, o = new THREE.Vector3()) { const L = this.u.uLeap.value as THREE.Vector4, u = t / this.dur, p = this.phase(t) * TAU, x = clamp((t - L.x) / (L.y * 1.2), -1, 1), b = 1 - x * x, X = (u - 0.5) * this.dist, Y = ARC * (1 - 4 * (u - 0.5) ** 2) - 0.085 * Math.cos(p) + 0.03 * Math.cos(2 * p) + LEAP * b * b; return o.copy(this.pos).addScaledVector(this.right, X * this.size).setY(this.pos.y + Y * this.size); }
  update(dt: number, cam: THREE.PerspectiveCamera) {
    if (!this.run) return; if (this.fit) { this.fit = false; const d = V.setFromMatrixPosition(cam.matrixWorld).distanceTo(this.pos), hw = (d * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect) / this.size; this.dist = clamp(hw * 1.82, 3.4, 10); }
    const t0 = this.t; this.t += Math.max(0, dt); const t = this.t; if (t > this.dur + TAIL) { this.stop(); return; }
    const p = this.phase(t), q = this.lp; this.lp = p; for (let l = 0; l < 4; l++) if (Math.floor(p - STRIKE[l]) !== Math.floor(q - STRIKE[l]) && t < this.dur - 1) { const f = p > q ? (Math.floor(p - STRIKE[l]) + STRIKE[l] - q) / (p - q) : 1; this.hit[l * 2 + 1] = this.hit[l * 2]; this.hit[l * 2] = t0 + (t - t0) * clamp(f, 0, 1); if (this.onStep) { this.where(t, V); this.onStep(l, [V.x, V.y - this.size * 0.8, V.z]); } }
    const L = this.u.uLeap.value as THREE.Vector4; if (!this.leapt && t > L.x - L.y * 0.6) { this.leapt = true; if (this.onLeap) { this.where(t, V); this.onLeap([V.x, V.y, V.z]); } }
    const I = smooth(0.1, 1.2, t) * (1 - smooth(this.dur - 1.6, this.dur + 0.8, t)); this.light.on = I > 0.002; this.where(t, V); this.light.pos.set(V.x, V.y, V.z, 1 / (this.size * 3)); this.light.col.set(1, 0.56, 0.24).multiplyScalar(2 * I * this.gain); this.sync();
  }
  dispose() { for (const m of this.m) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } (this.u.uTape.value as THREE.Texture).dispose(); }
}
const VP = new THREE.Vector4(), V = new THREE.Vector3();
