/** 羊毛毡材质：实例化道具、滚球、主角共用一套光照 */
import * as THREE from 'three';
import { GLSL_LIGHT, GLSL_NOISE, HEAD, LIGHT_U, U, pickU } from './shared';

const VERT = /* glsl */ `${HEAD}
uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform vec3 cameraPosition; uniform float uTime; uniform float uMapUV;
#ifdef INST
uniform vec4 uWave,uRum; uniform float uWaveW,uPick,uWaveB;
#endif
in vec4 position; in vec4 normal; in vec2 uv;
#ifdef INST
in vec4 iM0; in vec4 iM1; in vec4 iM2; in vec4 iA;
#endif
out vec3 vP; out vec3 vN; out vec3 vO; out vec2 vU; out float vAO; flat out vec4 vI;
void main(){
  vec3 p=position.xyz; vec3 n=normal.xyz; vU=uv; vAO=normal.w; vO=p;
#ifdef INST
  vI=iA; vI.y=fract(iA.y); float ph=vI.y*6.283, am=mod(floor(iA.z+.5),16.);
  if(am==1.){float b=sin(uTime*1.7+ph);p.y*=1.+b*.018*smoothstep(-1.,1.,p.y);p.xz*=1.+b*.012;}
  else if(am==2.){float a=sin(uTime*1.15+ph)*.075+sin(uTime*2.7+ph*2.)*.02;float d=1.-p.y;p.x+=a*d;p.z+=a*.6*d;}
  else if(am==5.){p.y+=sin(uTime*.6+ph)*.12;}
  vec4 lp=vec4(p,1.); p=vec3(dot(iM0,lp),dot(iM1,lp),dot(iM2,lp)); n=vec3(dot(iM0.xyz,n),dot(iM1.xyz,n),dot(iM2.xyz,n));
  if(iA.z<15.5){ vec2 o=vec2(iM0.w,iM2.w); if(uWave.w>0.){float f=(length(o-uWave.xy)-uWave.z)/uWaveW;float c=floor(iA.y),k=step(1024.,c);p.y+=uWave.w*exp(-f*f)*mix(uWaveB,1.+k,step(c-k*1024.,uPick)); /* iA.y 的整数部分是个头码：滚得走的蹦，滚不走的几乎不动；加了 1024 的是今晚正凑的，蹦得高一倍 */} if(uRum.z>0.){vec2 d=o-uRum.xy;p.y+=uRum.z*exp(-dot(d,d)*uRum.w)*abs(sin(uTime*34.+vI.y*40.));} }
#else
  vI=vec4(0.);
#endif
  vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; vN=mat3(modelMatrix)*n; gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FRAG = /* glsl */ `${HEAD}
uniform vec3 cameraPosition; ${GLSL_NOISE} ${GLSL_LIGHT}
uniform sampler2D uWool; uniform float uXray,uFuzz,uSelf,uEmi,uFine; uniform vec3 uTint,uHot,uFill;
#ifdef MAP2D
uniform sampler2D uMap;
#elif defined(INST)
uniform sampler2DArray uAtlas;
#endif
in vec3 vP; in vec3 vN; in vec3 vO; in vec2 vU; in float vAO; flat in vec4 vI;
layout(location=0) out vec4 oC;
void main(){
  vec3 V=normalize(cameraPosition-vP);
#ifdef XRAY
  { // 挡在镜头和球之间的东西，抖动成半透明
    vec3 a=uBall.xyz-cameraPosition; float L=length(a); a/=L; vec3 q=vP-cameraPosition; float t=dot(q,a); float d=length(q-a*t);
    float k=smoothstep(uBall.w*2.3,uBall.w*1.25,d)*smoothstep(L-uBall.w*1.1,L-uBall.w*2.2,t)*uXray; 
    k=max(k,smoothstep(uBall.w*1.1,uBall.w*.5,length(q))*uXray); if(vI.z>15.5) k=0.;
    if(k>.02&&h12(floor(gl_FragCoord.xy))<k*1.04) discard;
  }
#endif
#ifdef MAP2D
  vec4 T=texture(uMap,vU);
#elif defined(INST)
  vec4 T=texture(uAtlas,vec3(vU,vI.x));
#else
  vec4 T=vec4(1.);
#endif
  vec3 alb=T.rgb*uTint; float emi=(1.-T.a)*2.;
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  // 绒毛细节：物体空间三向投影。投影面按物体自己的面来选，用世界法线的话，转过身的东西会被拉出一道道横纹
  vec3 an=abs(cross(dFdx(vO),dFdy(vO))); vec2 fu=an.y>an.x&&an.y>an.z?vO.xz:an.x>an.z?vO.zy:vO.xy; float w=texture(uWool,fu*WS).r-.5; float w2=texture(uWool,fu*WS*3.2+.3).r-.5; float wo=w*.75+w2*.55;
#ifdef YARN
  float c0; { float tw=vU.y*6.2832*2.+vU.x*2.4; c0=.5+.5*cos(tw); alb*=mix(.42,1.2,c0)*(.9+.2*h11(floor(vU.x*.02))); N=normalize(N+vec3(.0,.35*sin(tw),0.)); }
#endif
  alb*=1.+wo*.5; N=normalize(N+(vec3(w,w2,-w)*.32)*uFuzz);
  // 贴图被拉大的地方补一层细绒：粗细跟着屏幕走，凑多近都是毛，不是糊
#ifdef INST
  float mg=smoothstep(1.7,.45,length(fwidth(vU))*float(textureSize(uAtlas,0).x));
#else
  float mg=.6;
#endif
  if(mg>.01){ float q=log2(length(fwidth(vO))+1e-9)+8.3,l0=floor(q),f=q-l0,s=exp2(-l0); float fd=mix(textureLod(uWool,fu*s,.7+f).r,textureLod(uWool,fu*s*.5,max(f-.3,0.)).r,f)-.5; alb*=1.+fd*1.25*mg*uFine; N=normalize(N+vec3(fd,-fd,fd)*.7*mg*uFuzz*uFine); }
  float vA=clamp(vAO,0.,1.); /* 多重采样时，边缘像素的插值会冲出 0~1 很远 */ float ao=mix(.12,1.,vA*vA*.55+vA*.45);
  vec3 c=shade(vP,N,V,alb,ao,uFuzz*(.8+wo),uSelf);
  // 球和粘在上面的东西：从镜头这边补一点光，背着光也看得清滚了些什么
#ifdef YARN
  c+=alb*uFill*(.3+.7*max(dot(N,V),0.))*ao*.7;
#elif defined(INST)
  if(vI.z>15.5) c+=alb*uFill*(.3+.7*max(dot(N,V),0.))*(.35+.65*ao);
#endif
#ifdef INST
  float fl=.88+.12*sin(uTime*(5.+vI.y*3.)+vI.y*50.)*sin(uTime*2.3+vI.y*9.); c+=T.rgb*T.rgb*emi*uEmi*fl*(vI.w);
#else
  c+=T.rgb*T.rgb*emi*uEmi;
#endif
#ifdef YARN
  c+=uHot*mix(1.5,.3,c0)*(1.55-vA)*(.8+.2*sin(uTime*6.+vU.x*.35+vO.y*4.)); // 烧透了：光从线缝里往外漏
#endif
  oC=vec4(fogIt(c,vP,V),1.);
}`;
const DEPTH_FRAG = `${HEAD} layout(location=0) out vec4 o; void main(){o=vec4(1.);}`;

export interface FeltOpt { inst?: boolean; map?: THREE.Texture; xray?: boolean; fuzz?: number; self?: number; emi?: number; tint?: THREE.ColorRepresentation; double?: boolean; yarn?: boolean; wool?: number }
export function felt(o: FeltOpt = {}): THREE.RawShaderMaterial {
  const defines: Record<string, string> = {}; if (o.inst) defines.INST = ''; if (o.map) defines.MAP2D = ''; if (o.xray) defines.XRAY = ''; if (o.yarn) defines.YARN = ''; defines.WS = (o.wool ?? 1.6).toFixed(3);
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines, side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { ...pickU(...LIGHT_U, 'uWool', 'uAtlas', 'uXray', 'uHot', 'uFill', 'uFine', 'uWave', 'uWaveW', 'uPick', 'uWaveB', 'uRum'), uMap: { value: o.map ?? null }, uFuzz: { value: o.fuzz ?? 1 }, uSelf: { value: o.self ?? 0 }, uEmi: { value: o.emi ?? 3.2 }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) } },
  });
}
export function feltDepth(inst: boolean): THREE.RawShaderMaterial {
  return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: DEPTH_FRAG, defines: inst ? { INST: '' } : {}, uniforms: { uTime: U.uTime, uWave: U.uWave, uWaveW: U.uWaveW, uPick: U.uPick, uWaveB: U.uWaveB, uRum: U.uRum }, side: inst ? THREE.BackSide : THREE.DoubleSide }); // 只画背光面：投影用的是低模，画受光面会在高模上投出一块块斑
}
