/** 终章寂静那一刻，脚下的一片棉絮云海。高度在顶点着色器里算，不占加载时间 */
import * as THREE from 'three';
import { GLSL_NOISE, HEAD, NFW, pickU } from './shared';
export class CloudSea {
  mesh: THREE.Mesh; u = { uP: { value: new THREE.Vector4(0, 0, 0, 30) }, uC: { value: new THREE.Vector3(66, 150, 66) }, uHot: { value: 1 } };
  constructor() {
    const seg = 260, ring = 130, P: number[] = [], I: number[] = []; for (let j = 0; j <= ring; j++) { const r = 5 + 2900 * Math.pow(j / ring, 2.3); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (j < ring && i < seg) { const k = j * (seg + 1) + i; I.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    const H = `uniform float uTime; float puff(vec2 p,float s,float k){ vec2 q=p/s,c=floor(q); float m=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 o=c+vec2(x,y),h=h22(o+k); float r=.5+.45*h.y; vec2 d=q-o-.15-.7*vec2(h.x,h12(o*1.7+k)); m=max(m,sqrt(max(0.,r*r-dot(d,d)))); } return m*s; }
      float sea(vec2 p){ p+=vec2(uTime*1.6,uTime*.7); return puff(p,150.,1.)*.46+puff(p+30.,62.,5.)*.4+puff(p-11.,27.,9.)*.34; }`;
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...pickU('uTime', 'uWool', 'uFogCol', 'uFwPos', 'uFwCol', 'uFlash'), ...this.u },
      vertexShader: `${HEAD} ${GLSL_NOISE} ${H} uniform mat4 viewMatrix,projectionMatrix; uniform vec3 uC; in vec3 position; out vec3 vP; out vec3 vN; out float vH; void main(){ vec2 p=position.xz+uC.xz; float e=2.2+length(position.xz)*.006,h=sea(p),hx=sea(p+vec2(e,0.)),hz=sea(p+vec2(0.,e)); vN=normalize(vec3(h-hx,e,h-hz)); vH=h; vP=vec3(p.x,uC.y+h*.62-26.+78.*pow(min(1.,length(position.xz)/2700.),2.),p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader: `${HEAD} ${GLSL_NOISE} uniform vec3 cameraPosition,uFogCol,uFlash; uniform sampler2D uWool; uniform vec4 uP,uFwPos[${NFW}]; uniform vec3 uFwCol[${NFW}]; uniform float uHot; in vec3 vP; in vec3 vN; in float vH; layout(location=0) out vec4 o;
        void main(){ vec3 V=normalize(cameraPosition-vP),N=normalize(vN); float d=length(cameraPosition-vP); float w=texture(uWool,vP.xz*.021).r*.6+texture(uWool,vP.xz*.0067).r*.4-.5; N=normalize(N+vec3(w*.5,0.,-w*.4)); float cr=smoothstep(8.,62.,vH);
          vec3 L=mix(vec3(.018,.022,.062),vec3(.06,.072,.175),N.y*.5+.5)*mix(.25,1.,cr); L+=vec3(.05,.045,.075)*max(0.,dot(N,normalize(vec3(-.5,.45,.5))));
          vec3 b=uP.xyz-vP; float bl=length(b); L+=vec3(5.2,1.55,.3)*uHot*pow(clamp(dot(N,b/bl)*.7+.3,0.,1.),1.8)/(1.+pow(bl/(uP.w*2.3),2.6))*mix(.4,1.,cr);
          for(int i=0;i<${NFW};i++){ vec3 q=uFwPos[i].xyz-vP; float l=length(q); L+=uFwCol[i]*clamp(dot(N,q/l)*.6+.4,0.,1.)/(1.+pow(l*uFwPos[i].w*.35,2.)); } L+=uFlash*.5;
          vec3 c=vec3(.9,.88,.95)*(1.+w*.5)*L; c+=vec3(.05,.055,.1)*pow(1.-max(dot(N,V),0.),3.)*cr;
          vec3 F=uFogCol*1.25+vec3(.15,.064,.036); c=mix(c,F,1.-exp(-pow(d/1350.,1.5))); o=vec4(c,1.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4;
  }
}
