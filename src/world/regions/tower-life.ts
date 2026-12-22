import * as THREE from 'three';
import { rng } from '../../core/math';
import { shared } from '../kit';

/** Đàn chim lượn vòng trên mái chùa: hai cánh đập, tính hoàn toàn trên GPU, một lệnh vẽ. */
export function flock(center: [number, number, number], count: number, radius: number, color = '#2b2733'): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), r = rng(19);
  // Thân thon và hai cánh; x của đỉnh cánh dùng để vỗ
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, 0.06, 0, 0, -0.06, 0, 0, 0.06, 0, 0, 0, 0, -0.34, -0.06, 0, 0, 0.04, 0, 0.12, 0.62, 0, -0.1, 0.04, 0, -0.1, -0.04, 0, 0.12, -0.04, 0, -0.1, -0.62, 0, -0.1], 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count * 4 }, () => r())), 4));
  g.instanceCount = count;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: shared.time, uC: { value: new THREE.Vector3(...center) }, uR: { value: radius }, uGlow: shared.glow, uCol: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `attribute vec4 aSeed; uniform float uTime,uR; uniform vec3 uC;
      void main(){ float w=.11+aSeed.x*.03, a=uTime*w+aSeed.y*1.5, R=uR*(.55+aSeed.z*.55); vec3 c=uC+vec3(cos(a)*R,sin(uTime*.4+aSeed.w*6.)*1.6+aSeed.w*9.,sin(a)*R*.72);
        vec3 p=position*1.25; float beat=sin(uTime*(6.+aSeed.x*3.)+aSeed.y*20.)*smoothstep(-.35,.5,sin(uTime*.5+aSeed.z*9.)); p.y+=abs(position.x)*beat*.75;
        vec2 f=normalize(vec2(-sin(a),cos(a)*.72)); p=vec3(p.x*f.y+p.z*f.x,p.y,-p.x*f.x+p.z*f.y); gl_Position=projectionMatrix*viewMatrix*vec4(c+p,1.); }`,
    fragmentShader: 'uniform vec3 uCol; uniform float uGlow; void main(){ gl_FragColor=vec4(uCol*(1.-uGlow*.5),1.);\n#include <colorspace_fragment>\n}',
  }));
  m.frustumCulled = false; m.name = 'dan-chim';
  return m;
}
