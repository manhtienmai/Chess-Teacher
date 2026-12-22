import * as THREE from 'three';
import { shared } from '../kit';
import { DETAIL_LAYER } from '../../render/quality';
import { COURT, POND, pondEdge } from './temple-layout';

/** Đá nổi giữa ao [x, z, bán kính]: bè hoa tách ra rồi khép lại quanh chúng. */
export const POND_ROCKS: [number, number, number][] = [[-31.2, -49.6, 1.25], [-30.1, -50.1, 0.8], [-32, -48.8, 0.7], [-19.6, -42.4, 0.75], [-20.4, -41.8, 0.52]];

/**
 * 花筏 Bè hoa: cánh rụng dồn thành những dải rộng liền nhau, trôi rất chậm theo dòng, vòng qua đá và đọng ở bờ cuối gió;
 * giữa các dải là mặt nước trống để soi bóng tháp.
 */
export function petalRafts(water: THREE.BufferGeometry, sky: Record<string, THREE.IUniform>): THREE.Mesh {
  const g = water.clone(), p = g.attributes.position, edge = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) edge[i] = pondEdge(p.getX(i), p.getZ(i));
  g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...sky, uGlow: shared.glow, uRock: { value: POND_ROCKS.map((r) => new THREE.Vector3(...r)) } },
    vertexShader: 'attribute float aEdge; varying float vE; varying vec3 vW; void main(){ vE=aEdge; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `
      varying float vE; varying vec3 vW; uniform vec3 uTop,uMid,uLow,uSun,uDir; uniform float uTime,uNight,uGlow; uniform vec3 uRock[${POND_ROCKS.length}];
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      vec2 petal(vec2 q,float need){ vec2 id=floor(q),o=vec2(h(id),h(id+7.3))-.5,f=fract(q)-.5-o*.5; float g=h(id+3.1)*6.28; f=mat2(cos(g),-sin(g),sin(g),cos(g))*f;
        float w=length(f*vec2(1.55-.5*f.y,1.))+.16*smoothstep(.12,.36,f.y)*smoothstep(.09,.0,abs(f.x)); return vec2(smoothstep(.40,.34,w)*step(h(id+1.7),need),h(id+5.7)-f.y*.5); }
      void main(){
        vec2 p=vW.xz, drift=vec2(.034,.05)*uTime*.6; float ring=0.;
        for(int i=0;i<${POND_ROCKS.length};i++){ vec2 d=p-uRock[i].xy; float l=length(d), R=uRock[i].z; p+=d*min(1.1,R*R/(l*l))*.85; ring=max(ring,smoothstep(R+.55,R+.05,l)*(.5+.5*dot(d/l,normalize(vec2(-.034,-.05))))); }
        vec2 q=mat2(.82,.57,-.57,.82)*(p-drift); q+=1.1*vec2(n(q*.31+3.),n(q*.31+17.))-.55; // dải kéo dài theo dòng chảy
        float band=n(vec2(q.x*.36,q.y*.12)+vec2(4.1,2.6))*.68+n(vec2(q.x*.95,q.y*.36)+1.3)*.24+n(q*2.3)*.08;
        band+=.17*smoothstep(-1.5,-.1,vE)*smoothstep(-.4,.9,dot(normalize(vW.xz-vec2(${POND.x.toFixed(1)},${POND.z.toFixed(1)})),vec2(.45,.89)))+.2*ring;
        band+=(n(q*5.1)-.5)*.045+(n(q*13.)-.5)*.025; float slit=smoothstep(.30,.17,n(vec2(q.x*2.3+2.,q.y*.42)))*smoothstep(.72,.58,band); // khe nước mảnh chạy dọc dòng chảy
        float raft=smoothstep(.535,.575,band)*(1.-slit), core=smoothstep(.555,.64,band)*(1.-slit), stray=.05+.22*smoothstep(.45,.54,band);
        vec2 w=vW.xz-drift; float fw=fwidth(vW.x)+fwidth(vW.z), near=smoothstep(.06,.022,fw), need=max(raft*.94,stray);
        vec2 a=petal(w*11.,need), b=petal(mat2(.8,-.6,.6,.8)*w*12.7+3.7,need*.9), c=petal(mat2(.6,.8,-.8,.6)*w*14.3+11.,need*.82), t=a.x>.5?a:b.x>.5?b:c;
        float one=max(a.x,max(b.x,c.x)), bed=core*(.55+.3*n(w*7.)); // đáy bè là lớp cánh ướt sẫm hơn
        vec3 near3=mix(vec3(.92,.58,.67),vec3(1.,.88,.91),clamp(t.y,0.,1.))*(a.x>.5?1.:b.x>.5?.93:.85); near3=mix(vec3(.80,.47,.56),near3,one);
        vec3 far3=mix(vec3(.82,.49,.58),vec3(.99,.83,.87),clamp(n(w*4.)*.45+n(w*15.)*.35+n(vec2(q.x*1.7,q.y*.5))*.35-.08,0.,1.));
        float A=mix(raft*(.62+.3*core)+stray*.22,max(one*.97,bed),near); if(A<.02||vE>.5) discard;
        vec3 light=mix(uMid,vec3(1.),.55)*.62+uSun*.42*clamp(uDir.y*1.6,.25,1.); light=mix(light,uMid*1.5+vec3(.10,.09,.13),uNight);
        gl_FragColor=vec4(mix(far3,near3,near)*light,A);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 3; m.layers.set(DETAIL_LAYER); m.name = 'be-hoa';
  return m;
}

/** Thác nhỏ ba bậc đổ xuống lạch: mỗi bậc một rèm nước cong, tia nước chạy xuống không ngừng. */
export function cascade(sky: Record<string, THREE.IUniform>): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nu = 8, nv = 7;
  for (let i = 0; i < 3; i++) {
    const w = 1.5 - i * 0.16, z0 = -66.45 - i * 1.5, y0 = COURT + 0.44 + i * 0.86, base = pos.length / 3;
    for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
      const u = a / nu, v = b / nv, run = Math.min(1, v / 0.3), fall = Math.max(0, (v - 0.3) / 0.7); // chảy tràn trên mặt đá rồi rơi thành vòng cung
      pos.push(-27.2 + (u - 0.5) * w * (1 + 0.14 * fall), y0 - 0.05 * run - 0.94 * fall * fall * 0.75 - 0.94 * fall * 0.25, z0 + 0.5 * run + 0.34 * Math.sqrt(fall) + 0.05 * Math.sin(u * 9 + i)); uv.push(u * w + i * 3, v, i);
      if (a < nu && b < nv) { const k = base + b * (nu + 1) + a; idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFall', new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { ...sky },
    vertexShader: 'attribute vec3 aFall; varying vec3 vF; void main(){ vF=aFall; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vF; uniform vec3 uMid,uLow,uSun; uniform float uTime,uNight;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float t=uTime*1.7, s=n(vec2(vF.x*11.,vF.y*1.6-t))*.55+n(vec2(vF.x*29.,vF.y*3.4-t*1.5))*.45, gap=n(vec2(vF.x*5.5+vF.z*7.,vF.y*.7-t*.2));
        float a=smoothstep(.22,.52,gap+.18*s-.1*vF.y)*mix(.45,.95,s)*smoothstep(0.,.08,vF.y); a=max(a,smoothstep(.82,1.,vF.y)*.7*s);
        vec3 c=mix(uMid*vec3(.72,.86,.9),vec3(1.),s*.8+.2*vF.y)*mix(vec3(1.),uMid*1.7+.12,uNight); gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 3; m.name = 'thac';
  return m;
}
