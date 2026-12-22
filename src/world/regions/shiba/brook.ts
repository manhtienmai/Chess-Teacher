import * as THREE from 'three';
import type { XZ } from '../../../core/path';
import { shared } from '../../kit';
import type { Sky } from '../../sky';

/** Suối và thác nhỏ: mặt nước chảy theo dòng, bọt ở mép, cánh hoa trôi. */
type P3 = [number, number, number];
const noise = 'float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }';
const geo = (p: number[], q: number[], t: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(t); return g; };

/** Các dòng nước chảy, mỗi dòng rộng `w` theo các điểm [x, cao độ mặt nước, z]; chung một lệnh vẽ. `lamps`: tối đa ba ngọn đèn gần nước, đêm có vệt sáng. */
export function brook(sky: Sky, runs: { pts: P3[]; w: number }[], lamps: XZ[] = []): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const { pts, w } of runs) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5), len = curve.getLength(), n = Math.max(8, Math.round(len / 0.8)), P = curve.getSpacedPoints(n), base = pos.length / 3;
    P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, X = -(b.z - a.z) / l, Z = (b.x - a.x) / l; for (const s of [-1, 1]) { pos.push(p.x + (X * s * w) / 2, p.y, p.z + (Z * s * w) / 2); uv.push(s, (i / n) * len); } if (i) { const k = base + i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  }
  const m = new THREE.Mesh(geo(pos, uv, idx), new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: { ...sky.uniforms(), uGlow: shared.glow, uLamp: { value: Array.from({ length: 3 }, (_, i) => new THREE.Vector2(...(lamps[i] ?? [9999, 9999]))) } }, vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vW; uniform vec3 uTop,uMid,uLow,uSun,uDir; uniform float uTime,uNight,uGlow; uniform vec2 uLamp[3]; ${noise}
      void main(){ vec3 v=normalize(cameraPosition-vW); float x=vU.x, y=vU.y-uTime*(.9-.35*x*x);
        vec2 g=vec2(n(vec2(x*3.1,y*1.3))-n(vec2(x*3.1+.3,y*1.3)),n(vec2(x*2.7+4.,y*1.7))-n(vec2(x*2.7+4.,y*1.7+.3))); vec3 nn=normalize(vec3(g.x*.9,1.,g.y*.9));
        float fr=.05+.95*pow(1.-max(dot(v,nn),0.),4.); vec3 sky=mix(uLow,uMid,smoothstep(.0,.35,1.-fr)); sky=mix(sky,uTop,.35);
        vec3 deep=mix(vec3(.16,.26,.21),vec3(.30,.36,.25),smoothstep(.35,.85,abs(x)))*mix(vec3(1.),uMid*.7+.12,.35+uNight*.5); vec3 c=mix(deep,sky*.92,clamp(fr*1.1+.16,0.,1.));
        float st=n(vec2(x*7.+n(vec2(x*2.,y*.6))*2.,y*.55)), fo=smoothstep(.70,.88,st)*.55+smoothstep(.60,.80,abs(x)+(n(vec2(x*5.,y*1.8))-.5)*.35)*smoothstep(.35,.75,n(vec2(x*9.,y*3.)))*.8; fo+=smoothstep(9.,2.,vU.y)*smoothstep(.3,.7,n(vec2(x*8.,y*2.6)));
        vec3 white=mix(vec3(.95,.98,1.),uLow,.25)*mix(1.,.42,uNight); c=mix(c,white,clamp(fo,0.,.9)*.72); c+=uSun*pow(max(dot(reflect(-v,nn),normalize(uDir)),0.),90.)*(1.-uNight*.6)*.8;
        vec2 q=vec2(x*2.7,y*.92)*5., id=floor(q), o=vec2(h(id),h(id+7.3))-.5, f=fract(q)-.5-o*.5; float a=h(id+3.1)*6.28; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f; float pet=smoothstep(.34,.25,length(f*vec2(1.,1.6)))*step(h(id+1.7),.10+.34*smoothstep(.5,.8,n(vec2(x*2.,y*.2)))); c=mix(c,vec3(1.,.76,.83)*mix(1.,.45,uNight),pet*.95);
        float gl=0.; for(int i=0;i<3;i++){ vec2 q0=vW.xz-uLamp[i]; gl+=exp(-dot(q0,q0)*.10); } c+=vec3(1.,.5,.2)*uGlow*uGlow*gl*(.10+.5*smoothstep(.55,.85,st));
        gl_FragColor=vec4(c,.90);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 2; m.name = 'suoi'; return m;
}
/** Một bậc thác: `at` là giữa gờ đổ, nước rơi `drop` mét và văng ra `out` mét về phía −Z sau khi xoay `ry`. */
export interface Fall { at: P3; ry: number; w: number; drop: number; out: number }
/** Mọi bậc thác trong một lệnh vẽ. */
export function cascade(sky: Sky, falls: Fall[]): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const { at: [x, y, z], ry, w, drop, out } of falls) {
    const base = pos.length / 3, c = Math.cos(ry), s = Math.sin(ry);
    for (let j = 0; j <= 10; j++) for (let i = 0; i <= 6; i++) { const t = j / 10, u = i / 6 - 0.5, X = u * w * (1 + t * 0.25), Z = -(0.12 + Math.sqrt(t) * out - u * u * 0.6); pos.push(x + X * c + Z * s, y - drop * (t * t * 0.96 + t * 0.04), z - X * s + Z * c); uv.push(i / 6, t); if (i < 6 && j < 10) { const k = base + j * 7 + i; idx.push(k, k + 7, k + 1, k + 1, k + 7, k + 8); } }
  }
  const m = new THREE.Mesh(geo(pos, uv, idx), new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: { ...sky.uniforms(), uGlow: shared.glow }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; uniform vec3 uMid,uLow; uniform float uTime,uNight,uGlow; ${noise} void main(){ float s=n(vec2(vU.x*17.,vU.y*2.2-uTime*2.6))*.6+n(vec2(vU.x*41.,vU.y*3.-uTime*3.6))*.4, e=smoothstep(0.,.12,vU.x)*smoothstep(1.,.88,vU.x);
      vec3 c=mix(mix(uMid,vec3(.52,.68,.70),.6),vec3(1.),smoothstep(.34,.72,s+vU.y*.25)); c*=mix(1.,.40,uNight); c+=vec3(1.,.55,.25)*uGlow*uGlow*.10*vU.y; gl_FragColor=vec4(c,e*(.55+.45*smoothstep(.3,.6,s+vU.y*.3)));
      #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 3; m.name = 'thac'; return m;
}
