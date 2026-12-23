/** 烟花着色器。一颗星 = 一条朝镜头的带子，弹道全在顶点里直接算，不存任何状态。
 *  长度单位 = 这朵花的半径，时间单位 = 这朵花的时间尺度，所以 0.3 米和 90 米共用一套手感参数。 */
export const KIND = { SPHERE: 0, RING: 1, SATURN: 2, HEART: 3, PALM: 4, CROSS: 5, SWARM: 6, THOU: 7, FORM: 8, RISE: 9, FOUNT: 10 } as const;
export const MODE = { CRACK: 0, STROBE: 1, GLIT: 2, TWINK: 3, MINI: 4 } as const;
const consts = (o: Record<string, number>, p = '') => Object.entries(o).map(([k, v]) => `const int ${p}${k}=${v};`).join('');

export const HEAD = /* glsl */ `precision highp float; precision highp int; precision highp sampler2D;
uint pcg(uint v){uint s=v*747796405u+2891336453u,w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
`;

/** 四路随机数，按（实例号, 路数, 种子）散列 */
export const RND = `vec4 rnd(uint a,uint b){uvec4 v=uvec4(a,b,uSeed,a^0x9E3779B9u)*1664525u+1013904223u; v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z; v^=v>>16u; v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z; return vec4(v>>8u)/16777216.;}`;

/** 顶点公共库：随机数、发射、弹道 */
const LIB = /* glsl */ `${HEAD}${consts(KIND)}
uniform mat4 modelViewMatrix,projectionMatrix; uniform mat3 uRot;
uniform vec4 uPos,uFrom,uQ[6]; uniform vec3 uCol[3],uWind;
uniform vec2 uTG; uniform float uN,uVh; uniform uint uSeed; uniform int uKind; uniform sampler2D uForm;
#define uT uTG.x
#define uGain uTG.y
in vec3 position;
const float TAU=6.2831853;
${RND}
vec3 fib(float i,float n,vec3 j){float z=1.-(2.*i+1.)/n,r=sqrt(max(0.,1.-z*z)),a=i*2.39996323;return normalize(vec3(r*cos(a),z,r*sin(a))+(j-.5)*2.4/sqrt(n));}
// 当前这颗星：原点、终点位移、两段颜色、散射方向 / 阻力 重力 出生 寿命 拖尾时长 粗细 亮度 乱窜幅度 变色时刻 开始飘落
vec3 O,D,C0,C1,SD; vec4 H,H2,F0,F1,AP; float K,G,TB,LF,TL,WM,IM,SW,CT,TH;
vec3 fall(float s){float e=1.-exp(-K*s);vec3 p=D*e;p.y-=G/K*(s-e/K);return p;} // 离开原点后的位移，不含风
void emit(uint id){
  float i=float(id),n=uN; H=rnd(id,0u); H2=rnd(id,1u);
  O=vec3(0.);SD=O;K=uQ[0].x;G=uQ[0].y;LF=uQ[0].z*(1.+(H.x-.5)*uQ[3].x);TL=uQ[0].w;TB=0.;TH=0.;SW=0.;
  WM=.75+.5*H.y;IM=.55+.9*H.z*H.z+.15*H.y;CT=uQ[4].x;C0=uCol[0];C1=uCol[1]; float sp=1.+(H.w-.5)*uQ[3].y;
  if(uKind==SPHERE){
    float np=floor(n*uQ[4].y);
    if(i<np){D=fib(i,np,H2.xyz)*uQ[4].z*sp;C0=C1=uCol[1];LF*=.9;IM*=1.15;}
    else D=fib(i-np,n-np,H2.xyz)*sp;
    D=uRot*D;
  }else if(uKind==RING){
    float a=TAU*(i+(H2.x-.5)*.5)/n; D=uRot*vec3(cos(a),sin(a),(H2.y-.5)*.04)*sp;
  }else if(uKind==SATURN){
    float nr=floor(n*uQ[4].y);
    if(i<nr){float a=TAU*(i+(H2.x-.5)*.6)/nr;D=uRot*vec3(cos(a),(H2.y-.5)*.03,sin(a))*(.97+.06*H.w);C0=C1=uCol[1];TL*=.5;}
    else D=uRot*fib(i-nr,n-nr,H2.xyz)*uQ[4].z*sp;
  }else if(uKind==HEART){
    F0=texelFetch(uForm,ivec2((int(id)&63)*2,int(id)>>6),0); D=uRot*vec3(F0.xy,F0.z*.5+(H2.y-.5)*.05)*sp; IM*=F0.w; if(F0.w<.9)C0=C1=uCol[1];
  }else if(uKind==PALM){
    uint M=uint(uQ[5].z),b=id/M,s=id%M; vec4 hb=rnd(b,3u); float nb=n/float(M),y=mix(-.16,.93,pow((float(b)+.5)/nb,.85)),r=sqrt(1.-y*y),a=float(b)*2.39996+hb.x*.7;
    D=vec3(r*cos(a),y+.12,r*sin(a))*(1.05+.22*hb.y); if(s>0u){D+=(H2.xyz-.5)*.2;D*=.7+.32*H.w;WM*=.5;IM*=.85;LF*=.7+.3*H.x;}else{WM*=1.45;IM=1.5;}
  }else if(uKind==CROSS){
    uint p=id/5u,s=id%5u; vec4 hp=rnd(p,3u); vec3 d=uRot*fib(float(p),floor(n/5.),hp.xyz); float ts=uQ[5].z*(1.+(hp.w-.5)*.1),e=exp(-K*ts);
    if(s==0u){D=d;LF=ts;TL*=.9;WM*=1.25;IM=1.2;}
    else{O=d*(1.-e);O.y-=G*(ts-(1.-e)/K)/K; vec3 v=d*K*e; v.y-=G*(1.-e)/K; vec3 a=normalize(cross(d,abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0))),b=cross(d,a); float w=hp.y*TAU; vec3 q=a*cos(w)+b*sin(w),k=cross(d,q);
      K=uQ[5].w;D=(s==1u?q:s==2u?-q:s==3u?k:-k)*uQ[4].z*(.92+.16*H.w)+v/K;TB=ts;LF=(uQ[0].z-ts)*(.8+.4*H.x);C0=C1=uCol[1];IM=.9;WM*=.72;}
  }else if(uKind==SWARM){
    D=normalize(H2.xyz-.5+1e-4)*(.22+.5*H.w);SW=uQ[4].z*(.7+.6*H.x);SD=H2.xyz*TAU; C0=H.y<.5?uCol[0]:uCol[1];C1=C0;
  }else if(uKind==THOU){
    uint M=uint(uQ[5].z),c=id/M,s=id%M; vec4 a=rnd(c,3u),b=rnd(c,4u); float nc=floor(n/float(M));
    O=fib(float(c),nc,b.xyz)*pow(a.x,.42)*vec3(.92,.66,.92); TB=(a.y*a.y*.55+.2*a.y+.25*length(O))*uQ[5].w;
    D=uRot*fib(float(s),float(M),H2.xyz)*uQ[4].z*(.72+.56*a.z)*sp; C0=a.w<.36?uCol[0]:a.w<.7?uCol[1]:uCol[2];C1=C0;
  }else if(uKind==FORM){
    ivec2 q=ivec2((int(id)&63)*2,int(id)>>6);F0=texelFetch(uForm,q,0);F1=texelFetch(uForm,q+ivec2(1,0),0);
    SD=normalize(H2.xyz-.5+1e-4);K*=.85+.3*H.y+F1.w*.12;TH=uQ[5].z+uQ[5].w*(H.x*.6+.4*(.5+.5*F0.y));LF=TH+uQ[0].z*(.7+.6*H.w);IM=(.8+.4*H.z)*F0.w;WM=.85+.3*H.y;C0=C1=F1.rgb;
    TL=mix(mix(TL,.02,smoothstep(.3,.62,uT)),uQ[4].z,smoothstep(0.,.35,uT-TH));
  }else if(uKind==RISE){
    if(id>0u){WM*=.45;IM*=.55;SW=.018+.03*H.x;SD=H2.xyz*TAU;TL*=.5+.6*H.w;LF*=.8+.2*H.y;}else{WM=1.;IM=1.;}
  }else if(uKind==FOUNT){
    float c=LF+TL,t=uT-H.x*c,m=floor(max(t,0.)/c);TB=H.x*c+m*c; H=rnd(id,5u+uint(m));H2=rnd(id,99u+uint(m)); if(TB>uQ[5].w||t<0.)TB=1e6;
    float a=H.x*TAU,r=sqrt(H.y)*uQ[4].z; D=vec3(cos(a)*r,1.,sin(a)*r)*(.62+.42*H.w)*uQ[5].z; IM=.5+H.z; C0=mix(uCol[0],uCol[1],step(.72,H2.x));C1=uCol[1]; LF*=.65+.45*H.w;
  }
  AP=vec4(0.,0.,0.,1e9); if(uKind!=FORM&&uKind!=RISE&&D.y>0.){AP.w=log(1.+D.y*K*K/G)/K;AP.xyz=fall(AP.w);} // 往上飞的星会到顶：记下那一刻和位置
}
vec3 formP(float s){
  float e=1.-exp(-K*s)*cos(K*.5*s),h=exp(-K*.8*s)-exp(-K*2.*s); vec3 q=F0.xyz*e+SD*h*.85;
  float a=(1.-e)*(SD.x>0.?.9:-.9),c=cos(a),d=sin(a);q.xy=mat2(c,d,-d,c)*q.xy; q+=vec3(sin(s*2.1+H.x*TAU),sin(s*1.7+H.y*TAU),sin(s*1.9+H.z*TAU))*uQ[1].x*.5*e; // 悬停时的轻微浮动，幅度跟着点粗走，字小了也不糊
  float f=max(0.,s-TH),g=1.-exp(-2.4*f); q+=(SD*.2+F0.xyz*.14)*g;
  a=.21*sin((s-.35)*uQ[4].x)*smoothstep(.2,1.1,s);c=cos(a);d=sin(a);q.xz=mat2(c,d,-d,c)*q.xz;
  q=uRot*q;q.y-=G*(f-g/2.4)/2.4;return q;
}
vec3 riseP(float s){
  float u=min(s,1.),e=pow(1.-u,uFrom.w);vec3 q=uFrom.xyz*e; float l=length(uFrom.xyz),w=float(uSeed%97u)+s*11.;
  q+=vec3(sin(w)+.5*sin(w*2.3),0.,cos(w*.9)+.5*sin(w*1.9+1.))*l*.0055*(1.-u)*smoothstep(0.,.15,s);
  if(SW>0.)q+=vec3(sin(s*17.+SD.x),.3*sin(s*13.+SD.y),cos(s*15.+SD.z))*SW*smoothstep(0.,.1,s)*smoothstep(-.015,.24,uT-s)*1.35*uQ[4].z; return q; // 几股火花在弹体处合拢，越往后越散
}
vec3 P(float s){ // 出生后 s 时刻的位置
  vec3 p;
  if(uKind==FORM)p=formP(s); else if(uKind==RISE)p=riseP(s);
  else{float e=1.-exp(-K*s),f=s-e/K; p=O+D*e+uWind*f*.5;p.y-=G*f/K;
    if(SW>0.){vec3 w=s*(vec3(7.,8.3,6.4)+H.zxy*5.)+SD;p+=smoothstep(.05,.6,s)*SW*(sin(w)+.55*sin(w.yzx*1.83+1.3)+.25*sin(w.zxy*3.7));}}
  return p;
}
float arc(float s){ // 走过的路程，拿来均匀撒火花。到顶前后分两段量，掉头的地方火花才不会挤成一条亮杠
  if(uKind==RISE)return length(uFrom.xyz)*(1.-pow(1.-min(s,1.),uFrom.w)); if(uKind==FORM)return s;
  vec3 p=fall(s);return (s<AP.w?length(p):length(AP.xyz)+distance(p,AP.xyz))+SW*s*9.;
}
vec3 sag(float a,float s){ // 尾巴上的火花离开星体以后：下坠、被风带走、微微散乱
  vec3 q=uWind*a*.5;q.y-=uQ[3].w*(a-(1.-exp(-4.*a))*.25);float l=arc(s)*(uKind==RISE?4.:13.);return q+vec3(sin(l+H.x*50.),sin(l*.83+H.y*50.),sin(l*1.21+H.z*50.))*min(a,.6)*uQ[1].z*.5;
}
float blink(float s){return H2.w<uQ[4].w&&s>LF*.5?step(.42,fract(H2.x*9.+s*(14.+12.*H.y)))*1.5:1.;}
float lumi(float s){return (1.-smoothstep(uQ[5].x,1.,s/LF))*blink(s);} // 星体亮度随年龄
vec3 tint(float s){ // 星体颜色：白热 → 本色 → 变色 → 暗红。留在爆心的旧火花离体后也会冷下来，不然几百条叠成一个白球
  float u=s/LF; vec3 c=mix(C0,C1,smoothstep(CT-.05,CT+.05,u+(H.y-.5)*.1)); c*=.86+.28*H2.xyz;
  c=mix(c,vec3(1.,.9,.74),exp(-s/uQ[5].y-max(uT-TB-s,0.)*5.)); return mix(c,vec3(1.,.16,.03)*max(c.r,max(c.g,c.b))*.7,smoothstep(.68,1.,u)*.7);
}
float pxPer(vec3 c){return projectionMatrix[1][1]*uVh*.5/max(-c.z,1e-4);} // 每米多少像素
const vec4 CULL=vec4(0.,0.,2.,1.);
`;

/** 带子的网格：段号在 position.x（-1 前帽、SEG+1 后帽），左右在 position.y；position.x = -2 的四个点是星头光晕，单独一张圆贴片，先画、垫在带子下面 */
export const strip = (seg: number, halo = true) => { const p: number[] = [], ix: number[] = [], q = (a: number, b: number, c: number, d: number) => ix.push(a, b, c, c, b, d); if (halo) { p.push(-2, -1, -1, -2, 1, -1, -2, -1, 1, -2, 1, 1); q(0, 1, 2, 3); } const o = p.length / 3; for (let i = -1; i <= seg + 1; i++) p.push(i, -1, 0, i, 1, 0); for (let i = 0; i < seg + 2; i++) { const a = o + i * 2; q(a, a + 1, a + 2, a + 3); } return { p, ix }; };
export const RIBBON_VS = /* glsl */ `${LIB}
uniform float uSeg; out vec4 vC,vG; out vec2 vS; flat out vec4 vF; flat out uint vI;
float S,T0;
vec3 tr(float x){float se=max(S-mix(T0,TL,x*sqrt(x)),0.);return P(se)+sag(S-se,se);}
void main(){
  emit(uint(gl_InstanceID)); S=uT-TB; bool halo=position.x<-1.5; if(S<0.||S>LF+(halo?0.:TL)){gl_Position=CULL;return;}
  T0=max(0.,S-LF); float j=clamp(position.x,0.,uSeg),x=j/uSeg,cap=halo?position.z:position.x<0.?1.:position.x>uSeg?-1.:0.,e=x<1.?.6/uSeg:-.6/uSeg,y=x+e;
  float se=max(S-mix(T0,TL,x*sqrt(x)),0.),age=S-se,fo=1.; vec3 tg=tr(y),p=tr(x),nx=tg; tg=e>0.?p-tg:tg-p; // 切线用旁边一点求，每个顶点只算两次弹道
  bool fd=!halo&&x>0.&&x<1.&&(uQ[0].y>1.8||uKind==SWARM); if(fd)nx=tr(x-e)-p; // 垂柳、棕榈、喷花、蜂群会掉头，多看一眼前面往哪儿走
  mat3 V=mat3(modelViewMatrix); vec3 c=(modelViewMatrix*vec4(uPos.xyz+p*uPos.w,1.)).xyz,vd=normalize(c); float pm=pxPer(c),R=uPos.w*pm;
  tg=V*tg; vec3 al=tg-vd*dot(tg,vd); float l=length(al),len=l*R/max(abs(y*sqrt(y)-x*sqrt(x)),1e-3); al=l*R>.004?al/l:normalize(vec3(0.,1.,0.)-vd*vd.y);
  if(fd){nx=V*nx;nx-=vd*dot(nx,vd);float b=length(nx);if(b*R>.004){nx/=b;b=dot(al,nx);fo=smoothstep(-.95,.1,b);if(b>0.)al=normalize(al+nx);}} vec3 sd=cross(vd,al);
  float rp=uQ[1].x*WM*(1.-.55*x)*R; rp=rp>2.6?2.6+(rp-2.6)*.3:rp; float cw=min(1.,rp/.62); vec2 cm=pow(vec2(cw),2.-smoothstep(vec2(0.),vec2(2.,rp*8.),len*vec2(.06,1.))); rp=max(rp,.62); // 粗细压到下限时把亮度让回来：星头按面积、尾巴按宽度，远近和分辨率高低看着才一样亮
  float gr=uQ[1].w,sw=gr>0.?min((uQ[1].y+uQ[1].z*age)*R,60.):0.,he=rp*2.2+.5+sw+(gr>0.?1.6:0.);
  float k=x*smoothstep(0.,1.,len/(he*3.)); // 尾巴短到只剩一个点时，整条带子都用星头的亮度，保证是个圆点
  if(halo)he=rp*5.2+.5; else if(x>0.&&x<1.){he=min(he,mix(rp*1.1+.4,rp*1.6+.8+l*R*1.2,fo));sw=min(sw,max(he-rp*1.6-.8,0.));} // 弹道在画面上原路折返的地方收窄、变暗，不然会拧出一道硬横杠
  float dt=1.-smoothstep(3.,9.,len/rp); // 正对镜头飞来的星在画面上几乎不动，带子撑不出形，芯子改由光晕那张圆贴片画
  float hd=(.6*exp(-k*17.)+.4*exp(-k*4.5))*(1.-smoothstep(LF*.985,LF,S)),I=(uQ[2].x*hd*cm.x+uQ[2].y*pow(max(1.-k,0.),1.45)*cm.y)*lumi(se)*smoothstep(0.,uQ[5].y*1.6,S)*IM*uGain;
  if(uKind==FORM)I*=.8+.3*sin(uT*(5.+9.*H.x)+H.y*TAU); else if(uKind==RISE)I*=smoothstep(0.,.03,se+.004); else if(uKind==FOUNT)I*=.12+.88*smoothstep(.02,.4,arc(se)); else{float w=smoothstep(.18,.62,S);I*=mix(.25-.21*w,1.,smoothstep(0.,.1+.3*w,arc(se)+.02));} // 靠近爆心的火花先灭，中心不会一直堆着一团白
  I*=smoothstep(.02,.09,-c.z/uPos.w)*(halo?1.:fo*(1.-dt));
  vec3 col=mix(tint(se),uCol[2]*(uKind==THOU?C0:vec3(1.)),smoothstep(0.,.75,k)*uQ[2].w);
  vC=vec4(col*I,halo?dt:gr); vG=vec4(position.y*he,cap*he,halo?-rp:rp,sw); vS=halo?position.yz:vec2(arc(se)*uQ[3].z,k); vF=vec4(uQ[2].z,clamp(.0024*R,.7,2.1),uT,uKind==FORM?.018:.075); vI=uint(gl_InstanceID)*1973u+uSeed;
  gl_Position=projectionMatrix*vec4(c+(sd*position.y+al*cap)*he/pm,1.);
}`;
export const RIBBON_FS = /* glsl */ `${HEAD}
in vec4 vC,vG; in vec2 vS; flat in vec4 vF; flat in uint vI; layout(location=0) out vec4 oC;
void main(){
  vec3 C=max(vC.rgb,0.); float t=clamp(vS.y,0.,1.),gr=clamp(vC.a,0.,1.); // 开多重采样时，细带子边缘的插值会外推成负数，先夹住
  float d2=(vG.x*vG.x+vG.y*vG.y)/(vG.z*vG.z),q=exp(-d2),hd=exp(-t*8.),m=max(C.r,max(C.g,C.b)); const vec3 HOT=vec3(1.,.94,.84);
  if(vG.z<0.){float e=max(1.-dot(vS,vS),0.);C=min((C*vF.w*exp(-d2*.15)+mix(C,HOT*m,vF.x*q*q)*q*gr)*e*e,vec3(48.));m=max(C.r,max(C.g,C.b));oC=vec4(C,.62*m/(m+.55));return;} // 星头光晕，必要时连芯子一起画
  vec3 o=mix(C,HOT*m,vF.x*q*q*hd)*q; // 细线 + 星头白芯
  if(gr>0.){ // 一粒一粒的火花：钉在离开星体的地方，各自熄灭
    float cp=max(length(vec2(dFdx(vS.x),dFdy(vS.x))),1e-4),n=floor(vS.x),s=0.;
    for(int k=0;k<6;k++){int a=k%3-1;float ln=k<3?1.:1.37,nn=k<3?n:floor(vS.x*1.37+.5),cc=nn+float(a);uint h=pcg(uint(int(cc)+8192+k/3*5000)+vI);vec4 r=vec4(h&255u,(h>>8)&255u,(h>>16)&255u,h>>24)/255.;
      float y=((k<3?vS.x:vS.x*1.37+.5)-cc-.5-(r.x-.5)*.9)/(cp*ln),z=vG.x-(r.y*2.-1.)*vG.w*(.35+.65*r.w);
      s+=exp(-(y*y+z*z)/(vF.y*vF.y))*(.25+1.5*r.w*r.w)*smoothstep(-r.z-.12,.22-r.z,-t)*(.7+.3*sin(vF.z*60.+r.x*40.));}
    float far=smoothstep(.2,.55,cp); o=o*(1.-gr)+C*gr*mix(s*1.7,exp(-vG.x*vG.x/(vG.w*vG.w*.5+vG.z*vG.z))*vG.z*1.1/(vG.z+vG.w),far);
  }
  o=clamp(o,0.,48.); m=max(o.r,max(o.g,o.b)); oC=vec4(o,.62*m/(m+.55)); // 亮芯盖住背后：红的在蓝天前还是红的，叠多了也不会一片死白
}`;

/** 闪点：爆裂碎闪、频闪、余火、字上的白星、千轮小爆光 */
export const SPRITE_VS = /* glsl */ `${LIB}${consts(MODE, 'M_')}
uniform vec4 uS[2]; out vec3 vC; out vec4 vG;
void main(){ // 各模式先定下：跟哪颗星、取它哪个时刻、离体多久；发射和弹道只在公共处各算一次
  uint id=uint(gl_InstanceID),M=uint(uS[0].y),star=id; int md=int(uS[0].x); vec4 r=rnd(id,7u),r2=rnd(id,8u); vec3 c=vec3(1.,.94,.82),off=vec3(0.); float I=uS[0].w,rad=uS[0].z,gl=0.,q=0.,w=0.,f,s; bool ok=true,cr=uKind==CROSS;
  float pr=uS[1].x*(.6+.8*r.x),tw=uT/pr+r.y; vec4 a=rnd(id*31u+uint(floor(tw)),9u);
  if(md==M_CRACK)star=id/M; else if(md==M_GLIT)star=id%uint(uN); else if(md==M_TWINK)star=uint(a.x*uN); else if(md==M_MINI)star=id*(cr?5u:uint(uQ[5].z));
  emit(star); s=uT-TB;
  if(md==M_CRACK){
    bool k0=id%M==0u; float dl=k0?0.:r.x*uS[1].x,lf=uS[1].y*(k0?1.4:.5+r.y); s-=LF+dl; ok=s>=0.&&s<=lf; q=LF;w=s+dl; off=k0?off:normalize(r2.xyz-.5)*uS[1].z*(.35+.65*r.z)*(1.-exp(-(s+dl*.5)/uS[1].x*3.));
    f=1.-s/lf; I*=f*f*(k0?1.5:.35+1.3*r.w*r.w); rad*=k0?2.2:1.; c=mix(c,vec3(1.,.62,.2),r2.w*.75); c=mix(c,c*uCol[1]*1.3,.35); gl=.6;
  }else if(md==M_STROBE){
    float ph=fract(s/pr+r.y)*pr; ok=s>=uS[1].z*(.5+r.z)&&s<=LF; q=s; f=exp(-ph/uS[1].y)*smoothstep(0.,.004,ph+.002); I*=(f+.012)*(1.-smoothstep(.72,1.,s/LF))*(.6+.8*r.w); c=mix(vec3(1.,.8,.56),vec3(1.,.97,.93),smoothstep(0.,.3,f)); gl=1.;
  }else if(md==M_GLIT){
    float dl=.02+r.y*uS[1].y,lf=uS[1].z*(.5+r.z); q=mix(uS[1].x,LF,sqrt(r.x)); s-=q+dl; ok=s>=0.&&s<=lf; w=dl+s; off=(r2.xyz-.5)*uS[1].w*(.4+dl); f=1.-s/lf; I*=f*f*(.3+1.5*r.w*r.w); c=mix(vec3(1.,.9,.7),uCol[0],r2.w); gl=.5;
  }else if(md==M_TWINK){
    f=max(0.,1.-abs(fract(tw)*pr-uS[1].y)/uS[1].y); ok=uT>=uS[1].z&&uT<=TH+uS[1].w*a.y&&f>0.; q=uT; I*=f*f*(.3+a.z*a.z); c=mix(vec3(1.,.97,.9),C0,.25); gl=1.;
  }else{
    s-=cr?LF:0.; ok=s>=0.&&s<=uS[1].x; q=cr?LF:0.; f=1.-s/uS[1].x; I*=f*f*f; c=mix(vec3(1.,.95,.85),C0,.55);
  }
  if(!ok){gl_Position=CULL;return;}
  vec3 p=P(q)+(w>0.?sag(w,q):vec3(0.))+off,v=(modelViewMatrix*vec4(uPos.xyz+p*uPos.w,1.)).xyz; float pm=pxPer(v),rp=rad*(.75+.5*r2.y)*uPos.w*pm; if(md!=M_MINI)rp=rp>2.4?2.4+(rp-2.4)*.35:rp; float cm=min(1.,rp/.75);cm*=cm;rp=max(rp,.75);
  float he=rp*(gl>0.?5.:3.)+.7; vC=c*I*uGain*cm*smoothstep(.02,.09,-v.z/uPos.w); vG=vec4(position.xy*he/rp,gl*smoothstep(1.,2.2,rp),0.); gl_Position=projectionMatrix*vec4(v+vec3(position.xy*he/pm,0.),1.);
}`;
export const SPRITE_FS = /* glsl */ `${HEAD}
in vec3 vC; in vec4 vG; layout(location=0) out vec4 oC;
void main(){vec2 a=abs(vG.xy);float d=dot(a,a),f=exp(-d); if(vG.z>0.)f+=vG.z*((exp(-a.x*4.2-a.y*.75)+exp(-a.y*4.2-a.x*.75))*.4*(1.-smoothstep(3.,5.,max(a.x,a.y)))+.035*exp(-d*.16)); oC=vec4(min(vC*f,vec3(48.)),0.);}`;

/** 爆光：每朵一张公告板，全部合成一次绘制 */
export const FLASH_VS = /* glsl */ `${HEAD}
uniform mat4 modelViewMatrix,projectionMatrix; in vec3 position; in vec4 aP,aC; out vec2 u; out vec4 vC;
void main(){u=position.xy;vC=aC;vec3 c=(modelViewMatrix*vec4(aP.xyz,1.)).xyz;gl_Position=projectionMatrix*vec4(c+vec3(u*aP.w,0.),1.);}`;
export const FLASH_FS = /* glsl */ `${HEAD}
in vec2 u; in vec4 vC; layout(location=0) out vec4 oC;
void main(){float r=dot(u,u); if(r>1.)discard; float e=1.-r,s=exp(-r*vC.a*90.)*1.6+exp(-r*vC.a*14.)*.34+e*e*e*.05; vec3 c=mix(vC.rgb,vec3(1.,.95,.86)*max(vC.r,max(vC.g,vC.b)),exp(-r*vC.a*40.)*.85); oC=vec4(min(c*s,vec3(48.)),0.);}`;

/** 烟：被爆光照亮的一团，慢慢散开 */
export const SMOKE_VS = /* glsl */ `${HEAD}
uniform mat4 modelViewMatrix,projectionMatrix; in vec3 position; in vec4 aP,aC,aD; out vec2 u,w; out vec4 vC,vD;
void main(){float c=cos(aD.x),s=sin(aD.x);u=position.xy;w=mat2(c,s,-s,c)*u;vC=aC;vD=aD;vec3 v=(modelViewMatrix*vec4(aP.xyz,1.)).xyz;gl_Position=projectionMatrix*vec4(v+vec3(u*aP.w,0.),1.);}`;
export const SMOKE_FS = /* glsl */ `${HEAD}
uniform sampler2D uNoise; in vec2 u,w; in vec4 vC,vD; layout(location=0) out vec4 oC;
void main(){float r=length(u); if(r>1.)discard; vec2 q=w*.33+vD.yz,d=normalize(u+1e-4)*.035;
  vec2 b=(texture(uNoise,q*.55+vD.w).rg-.5)*.16; float n=texture(uNoise,q+b).r*.62+texture(uNoise,q*2.3-b+.37).g*.38,m=texture(uNoise,q+b-d).r*.62+texture(uNoise,q*2.3-b+.37-d*2.3).g*.38;
  float a=smoothstep(.40,.78,n+(.30-r*.42)),l=clamp(.55+(n-m)*5.,0.15,1.7)*(.45+.55/(1.+r*r*5.)); a*=(1.-r)*(1.-r*r); oC=vec4(vC.rgb*a*l*vC.a,0.);
}`;
