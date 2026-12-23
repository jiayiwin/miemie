/** 蜡烛的火苗：一片朝着镜头的火舌 + 一圈光晕 */
import * as THREE from 'three';
import { GLSL_NOISE, HEAD, pickU } from './shared';
export class Flame {
  mesh: THREE.Mesh; private u = { uC: { value: new THREE.Vector4(0, -99, 0, 0.03) }, uK: { value: 1 } };
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { ...pickU('uTime'), ...this.u },
      vertexShader: `${HEAD} uniform mat4 viewMatrix,projectionMatrix; uniform vec3 cameraPosition; uniform vec4 uC; in vec3 position; out vec2 v; flat out float k; void main(){ k=position.z; vec3 f=normalize(cameraPosition-uC.xyz); vec3 r=normalize(cross(vec3(0.,1.,0.),f)); vec3 p; if(k<.5){ v=vec2(position.x,position.y); p=uC.xyz+r*position.x*uC.w*.5+vec3(0.,1.,0.)*(position.y*1.3-.12)*uC.w; } else { v=vec2(position.x,position.y*2.-1.); vec3 u=cross(f,r); p=uC.xyz+vec3(0.,uC.w*.4,0.)+(r*v.x+u*v.y)*uC.w*3.4; } gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `${HEAD} ${GLSL_NOISE} uniform float uTime; uniform float uK; in vec2 v; flat in float k; layout(location=0) out vec4 o;
        void main(){ if(k>.5){ float d=length(v); float g=exp(-d*d*7.)*.32+exp(-d*2.6)*.16*smoothstep(1.,.5,d); o=vec4(vec3(1.5,.62,.16)*g*uK*(.9+.1*sin(uTime*11.)),1.); return; }
          float y=v.y; float sway=(vn(vec2(uTime*1.7,y*1.6))-.5)*.75*y*y+(vn(vec2(uTime*4.3,y*3.+7.))-.5)*.3*y; float x=v.x+sway; float w=.62*pow(max(y+.02,0.),.42)*pow(max(1.-y/(.84+.12*vn(vec2(uTime*3.,3.))),0.),.72); float e=w>0.?smoothstep(w,w*.35,abs(x)):0.; if(y<.0) e=0.; float core=w>0.?smoothstep(w*.62,0.,abs(x))*smoothstep(.75,.2,y):0.;
          vec3 c=mix(vec3(3.2,.75,.08),vec3(6.5,3.9,1.35),core); c=mix(c,vec3(.12,.24,1.1),smoothstep(.17,.0,y)*.85); o=vec4(c*e*uK,1.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 30;
  }
  set(x: number, y: number, z: number, s: number, k = 1) { this.u.uC.value.set(x, y, z, s); this.u.uK.value = k; }
}
