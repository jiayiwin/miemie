/** 全局共享的 uniform 和 GLSL 片段。所有材质引用同一批对象，改一处全场生效。 */
import * as THREE from 'three';
export const V2 = THREE.Vector2, V3 = THREE.Vector3, V4 = THREE.Vector4, Col = THREE.Color;
export const NFW = 4;
export const U = {
  uTime: { value: 0 }, uBall: { value: new V4(0, 0, 0, 1) }, uGlow: { value: new V4(1, 0.5, 0.2, 0) },
  uKeyDir: { value: new V3(-0.5, 0.66, 0.5).normalize() }, uKeyCol: { value: new Col(0.95, 0.66, 0.42) },
  uSkyCol: { value: new Col(0.085, 0.115, 0.3) }, uGndCol: { value: new Col(0.11, 0.05, 0.06) },
  uFwPos: { value: Array.from({ length: NFW }, () => new V4(0, 1, 0, 1)) }, uFwCol: { value: Array.from({ length: NFW }, () => new V3()) },
  uFogCol: { value: new Col(0.036, 0.046, 0.125) }, uFogDen: { value: 0.01 }, uFogGlow: { value: new Col(0.0, 0.0, 0.0) },
  uShadow: { value: null as THREE.Texture | null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: { value: 1 }, uShadowTx: { value: 1 / 2048 },
  uLmT: { value: null as THREE.Texture | null }, uLmA: { value: null as THREE.Texture | null }, uLmB: { value: null as THREE.Texture | null }, uLmC: { value: null as THREE.Texture | null },
  uLmRT: { value: new V4(0, 0, 1.25, 1.25) }, uLmRA: { value: new V4(0, 0, 11, 11) }, uLmRB: { value: new V4(0, 112, 48, 112) }, uLmRC: { value: new V4(0, 0, 500, 500) }, uLmK: { value: 0.62 },
  uWool: { value: null as THREE.Texture | null }, uAtlas: { value: null as THREE.Texture | null },
  uXray: { value: 1 }, uHot: { value: new V3() }, /** 砸出来的一圈波：圆心 x、z，推到多远，多高；uRum：球滚过，跟前的小东西跟着颤：x、z、多高、1/远近² */ uWave: { value: new V4(0, 0, 0, 0) }, uWaveW: { value: 1 }, /** 眼下多大的滚得走（对数刻度，跟每件带的个头码比）；滚不走的跟着跳几成 */ uPick: { value: 0 }, uWaveB: { value: 0.3 }, uRum: { value: new V4(0, 0, 0, 1) }, uFill: { value: new V3() }, uFine: { value: 1 }, uFlash: { value: new V3() }, uSnowAmt: { value: 1 },
};
export type UName = keyof typeof U;
export const pickU = (...n: UName[]) => Object.fromEntries(n.map((k) => [k, U[k]])) as Record<string, THREE.IUniform>;

export const GLSL_NOISE = /* glsl */ `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h31(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
`;
/** 受光函数：输入世界坐标、法线、反照率，输出线性 HDR */
export const GLSL_LIGHT = /* glsl */ `
uniform float uTime,uFogDen,uShadowOn,uShadowTx,uLmK,uSnowAmt; uniform vec4 uBall,uGlow; uniform vec3 uKeyDir,uKeyCol,uSkyCol,uGndCol,uFogCol,uFogGlow,uFlash;
uniform vec4 uFwPos[${NFW}]; uniform vec3 uFwCol[${NFW}];
uniform highp sampler2DShadow uShadow; uniform mat4 uShadowMat;
uniform sampler2D uLmT,uLmA,uLmB,uLmC; uniform vec4 uLmRT,uLmRA,uLmRB,uLmRC;
float shadowAt(vec3 wp,vec3 N){
  if(uShadowOn<.5) return 1.;
  vec4 s=uShadowMat*vec4(wp+N*uBall.w*.03,1.); vec3 c=s.xyz/s.w*.5+.5; 
  vec2 e=abs(c.xy-.5); float edge=smoothstep(.5,.42,max(e.x,e.y)); if(edge<=0.||c.z>1.) return 1.;
  float r=0.,t=uShadowTx*1.35; float a=h12(gl_FragCoord.xy)*6.283; vec2 d=vec2(cos(a),sin(a))*t,p=vec2(-d.y,d.x);
  r+=texture(uShadow,vec3(c.xy+d*.6,c.z)); r+=texture(uShadow,vec3(c.xy-d*.6,c.z)); r+=texture(uShadow,vec3(c.xy+p*1.4,c.z)); r+=texture(uShadow,vec3(c.xy-p*1.4,c.z)); r+=texture(uShadow,vec3(c.xy,c.z));
  return mix(1.,r*.2,edge);
}
vec4 lampRaw(vec3 p){ // 俯视辐照图：rgb 灯笼/窗户/摊位的暖光，a 物件脚下的闭塞
  vec2 t=(p.xz-uLmRT.xy)/uLmRT.zw,a=(p.xz-uLmRA.xy)/uLmRA.zw,b=(p.xz-uLmRB.xy)/uLmRB.zw,c=(p.xz-uLmRC.xy)/uLmRC.zw; vec2 qa=abs(a),qb=abs(b); vec4 r;
  if(p.y>.7&&p.y<2.2&&dot(t,t)<.93) r=textureLod(uLmT,t*.5+.5,0.);
  else if(max(qa.x,qa.y)<.98) r=textureLod(uLmA,a*.5+.5,0.);
  else if(max(qb.x,qb.y)<.98) r=textureLod(uLmB,b*.5+.5,0.);
  else r=textureLod(uLmC,clamp(c,-1.,1.)*.5+.5,0.);
  return r;
}
float lampH(vec3 p){vec2 q=abs(p.xz); float h=max(q.x,q.y)<11.?.33:q.x<48.&&p.z<224.&&p.z>0.?.13:.055; float y=p.y>.7&&dot(p.xz,p.xz)<1.45?p.y-.75:p.y; return exp(-max(y,0.)*h);}
vec3 lampLit(vec3 p,vec3 N,float ao){ vec2 q=abs(p.xz); float e=p.y>.7&&dot(p.xz,p.xz)<1.45?.02:max(q.x,q.y)<11.?.16:q.x<48.&&p.z<224.&&p.z>0.?.7:3.; vec3 c=lampRaw(p).rgb; vec3 w=vec3(.4,.4,.2); float gx=dot(lampRaw(p+vec3(e,0.,0.)).rgb-lampRaw(p-vec3(e,0.,0.)).rgb,w),gz=dot(lampRaw(p+vec3(0.,0.,e)).rgb-lampRaw(p-vec3(0.,0.,e)).rgb,w); float l=dot(c,w)+1e-3; vec2 g=vec2(gx,gz)/l*3.; float gl=length(g); g*=min(1.,1.6/max(gl,1e-4)); vec3 D=normalize(vec3(g.x,.55,g.y)); float d=clamp((dot(N,D)+.3)/1.3,0.,1.); return c*lampH(p)*(.22+1.15*d*d)*mix(.35,1.,ao); }
float ballAO(vec3 p,vec3 N){vec3 d=uBall.xyz-p;float l=length(d);return 1.-clamp(dot(N,d)/l,0.,1.)*clamp(uBall.w*uBall.w/(l*l),0.,1.)*.85;}
vec3 shade(vec3 wp,vec3 N,vec3 V,vec3 alb,float ao,float fuzz,float selfBall){
  float wrap=.22,sh=shadowAt(wp,N); float ab=mix(ballAO(wp,N),1.,selfBall); ao*=ab;
  float nk=clamp((dot(N,uKeyDir)+wrap)/(1.+wrap),0.,1.);
  vec3 L=uKeyCol*nk*mix(.1,1.,sh)*mix(.45,1.,ao);
  L+=mix(uGndCol,uSkyCol,N.y*.5+.5)*ao;
  L+=lampLit(wp,N,ao)*uLmK;
  vec3 bd=uBall.xyz-wp; float bl=length(bd); L+=uGlow.rgb*uGlow.w*(1.-selfBall)*clamp(dot(N,bd)/bl*.7+.3,0.,1.)/(1.+pow(bl/(uBall.w*2.6),2.))*ao;
  float rim=pow(1.-clamp(dot(N,V),0.,1.),2.6);
  vec3 F=vec3(0.);
  for(int i=0;i<${NFW};i++){vec3 d=uFwPos[i].xyz-wp;float l=length(d);d/=l;float at=1./(1.+pow(l*uFwPos[i].w,2.));float w=clamp((dot(N,d)+.4)/1.4,0.,1.);F+=uFwCol[i]*at*(w*w*mix(.45,1.,ao)+rim*fuzz*.7*clamp(dot(d,-V)*.5+.75,0.,1.));}
  L+=F+uFlash*(.5+.5*N.y)*ao;
  vec3 c=alb*L; 
  c+=rim*fuzz*(alb*.55+.12)*(uSkyCol*1.5+uKeyCol*.55*clamp(dot(N,uKeyDir)+.55,0.,1.))*ao;
  return c;
}
vec3 fogIt(vec3 c,vec3 wp,vec3 V){float d=length(wp-cameraPosition)*uFogDen;float f=1.-exp(-d*d);return mix(c,uFogCol+uFogGlow+uFlash*.35,f);}
`;
export const LIGHT_U: UName[] = ['uTime', 'uFogDen', 'uShadowOn', 'uShadowTx', 'uLmK', 'uSnowAmt', 'uBall', 'uGlow', 'uKeyDir', 'uKeyCol', 'uSkyCol', 'uGndCol', 'uFogCol', 'uFogGlow', 'uFlash', 'uFwPos', 'uFwCol', 'uShadow', 'uShadowMat', 'uLmT', 'uLmA', 'uLmB', 'uLmC', 'uLmRT', 'uLmRA', 'uLmRB', 'uLmRC'];
export const HEAD = 'precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;\n';
