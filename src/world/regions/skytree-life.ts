import * as THREE from 'three';
import { rng } from '../../core/math';
import { gazers, type Stander, type Walkway } from '../crowd';
import { shared } from '../kit';
import { DETAIL_LAYER } from '../../render/quality';
import type { Sky } from '../sky';
import { KAMI, TOWER } from './skytree-layout';

/** Đàn hải âu yurikamome lượn trên sông ban ngày: một lệnh vẽ, vỗ cánh trên GPU. */
export function gulls(sky: Sky, n: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), r = rng(12), w = 0.62;
  // Thân thoi và hai cánh gập, aW: 0 thân, 1 mút cánh
  const v = [[0, 0, 0.34], [0.07, 0, 0], [0, 0, -0.3], [0, 0, 0.34], [0, 0, -0.3], [-0.07, 0, 0], ...[1, -1].flatMap((s) => { const a = [s * 0.04, 0, 0.13], b = [s * 0.04, 0, -0.1], c = [s * w * 0.5, 0, 0.17], d = [s * w * 0.5, 0, 0.0], e = [s * w, 0, -0.06]; return [a, b, d, a, d, c, c, d, e]; })];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(v.map((p) => Math.abs(p[0]) / w), 1));
  const seed = new Float32Array(n * 4); for (let i = 0; i < seed.length; i++) seed[i] = r();
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...sky.uniforms(), uTime: shared.time },
    vertexShader: /* glsl */ `attribute float aW; attribute vec4 aS; uniform float uTime,uNight; varying float vW;
      void main(){ float sp=.10+.07*aS.w, a=uTime*sp*(aS.x>.5?1.:-1.)+aS.y*6.28, R=14.+30.*aS.z; vec3 c=vec3(-60.+150.*aS.x+cos(a)*R*1.6,4.+13.*aS.w+sin(uTime*.4+aS.y*9.)*1.5,-66.+sin(a)*R);
        vec2 d=normalize(vec2(-sin(a)*1.6,cos(a))*(aS.x>.5?1.:-1.)); float beat=sin(uTime*(5.+3.*aS.y)+aS.z*20.)*smoothstep(-.2,.5,sin(uTime*.5+aS.x*30.)); vec3 p=position*1.25; p.y+=aW*(.12+beat*.34)*(.6+aW*.6); p*=1.-smoothstep(.5,.9,uNight);
        vec3 q=c+vec3(d.y*p.x+d.x*p.z,p.y,-d.x*p.x+d.y*p.z); vW=aW; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
    fragmentShader: 'varying float vW; uniform vec3 uSun,uMid; void main(){ vec3 c=mix(vec3(.96),vec3(.72,.76,.8),smoothstep(.2,.7,vW)); c=mix(c,vec3(.12),step(.9,vW)); gl_FragColor=vec4(c*mix(vec3(1.),uSun,.45),1.);\n#include <colorspace_fragment>\n}',
  }));
  m.frustumCulled = false; m.layers.set(DETAIL_LAYER);
  return m;
}

/** Người đi bộ và người đứng ngắm ở Asakusa. */
export const WALKS: Walkway[] = [
  { pts: [[66, 64], [-24, 64]], w: 4.4, count: 13 },
  { pts: [[88, 24], [88.5, 60], [88, 99]], w: 6, count: 7 },
  { pts: [[-108, 4.5], [-40, 4.4], [30, 4.5], [66, 4.4]], w: 2.6, count: 14 },
  { pts: [[98.3, 6], [98.3, -138]], w: 1.7, count: 5 },
  { pts: [[-104, -9.6], [22, -9.6]], w: 1.5, count: 3 },
  { pts: [[-70, 58], [-46, 58.5], [-46, 69.5], [-70, 70]], closed: true, w: 2, count: 4 },
  { pts: [[20, 58], [20, 16]], w: 3, count: 3 }, { pts: [[-20.5, 54], [-20.5, 16]], w: 4, count: 3 },
  { pts: [[40, -140], [96, -140]], w: 3, count: 4 },
];
export const STANDERS: Stander[] = [
  ...gazers(5, 85, 62, 3, [KAMI.x, KAMI.z], 3), ...gazers(3, 84, 70.5, 1.6, [KAMI.x, KAMI.z], 8),
  ...gazers(4, -18.5, -2.6, 2.4, [TOWER.x, -300], 5), ...gazers(3, 87.5, -2.4, 1.6, [TOWER.x, -300], 11), ...gazers(2, 20.8, -2.8, 1.2, [TOWER.x, -300], 15),
  { x: -92.4, z: 6.0, face: Math.PI, pose: 'sit', lift: 0.44 }, { x: -91.6, z: 6.0, face: Math.PI, pose: 'sit', lift: 0.44 }, { x: -51.4, z: 6.0, face: Math.PI, pose: 'sit', lift: 0.44 }, { x: 34.2, z: 6.0, face: Math.PI, pose: 'sit', lift: 0.44, yukata: true }, { x: 35, z: 6.0, face: Math.PI, pose: 'sit', lift: 0.44, yukata: true }, { x: 78.4, z: 6.0, face: Math.PI, pose: 'sit', lift: 0.44 },
  { x: -85, z: 11, face: 0.5, pose: 'sit', lift: 0.05 }, { x: -83, z: 12, face: -1.2, pose: 'sit', lift: 0.05 }, { x: -84.6, z: 12.6, face: 2.4, pose: 'sit', lift: 0.05 },
  { x: -59.5, z: 11.4, face: 0.8, pose: 'sit', lift: 0.05, yukata: true }, { x: -57.6, z: 12.6, face: -2, pose: 'sit', lift: 0.05 }, { x: 49.2, z: 11, face: 0.9, pose: 'sit', lift: 0.05 }, { x: 51.2, z: 12.4, face: -1.8, pose: 'sit', lift: 0.05 }, { x: 61.6, z: 13, face: 2.2, pose: 'sit', lift: 0.05 }, { x: 63.2, z: 11.5, face: -0.8, pose: 'sit', lift: 0.05, yukata: true },
  { x: 30.4, z: 60.7, face: Math.PI, pose: 'stand' }, { x: 46.2, z: 67.2, face: 0, pose: 'stand', yukata: true }, { x: 4.6, z: 60.8, face: Math.PI, pose: 'stand' }, { x: -6, z: 67.2, face: 0, pose: 'stand' },
  ...gazers(3, -61, 61, 2, [-99, 64], 21), { x: -57.6, z: 66.4, face: -2.5, pose: 'stand' }, ...gazers(2, 28, 133.4, 1, [20, 90], 25),
];
export const PLAZA_WALKS: Walkway[] = [
  { pts: [[TOWER.x, TOWER.z + 101], [TOWER.x - 0.5, TOWER.z + 30]], w: 7, count: 12 },
  { pts: [[TOWER.x - 50, TOWER.z + 58], [TOWER.x - 24, TOWER.z + 58], [TOWER.x + 24, TOWER.z + 57], [TOWER.x + 50, TOWER.z + 58]], w: 3.4, count: 8 },
];
export const PLAZA_STANDERS: Stander[] = [...gazers(6, TOWER.x - 3, TOWER.z + 50, 7, [TOWER.x, TOWER.z], 31), ...gazers(3, TOWER.x - 18.6, TOWER.z + 78, 1.4, [TOWER.x - 17, TOWER.z + 74], 35), ...gazers(4, TOWER.x + 26, TOWER.z + 48, 4, [TOWER.x, TOWER.z], 37),
  ...[-1, 1].flatMap((s): Stander[] => [{ x: TOWER.x + s * 35.2, z: TOWER.z + 77.4, face: s * 0.8, pose: 'sit', lift: 0.05 }, { x: TOWER.x + s * 36.9, z: TOWER.z + 78.8, face: -s * 1.6, pose: 'sit', lift: 0.05, yukata: true }, { x: TOWER.x + s * 44.4, z: TOWER.z + 81.2, face: s * 2.2, pose: 'sit', lift: 0.05 }, { x: TOWER.x + s * 24.9, z: TOWER.z + 70, face: -s * 1.57, pose: 'sit', lift: 0.44 }, { x: TOWER.x + s * 24.9, z: TOWER.z + 71, face: -s * 1.57, pose: 'sit', lift: 0.44 }, { x: TOWER.x + s * 32, z: TOWER.z + 61.9, face: Math.PI, pose: 'sit', lift: 0.44 }]),
];
/** Khách trên đài 350 m: [phương vị la bàn, bán kính, dáng]. */
export const DECK_GUESTS: [number, number, NonNullable<Stander['pose']>][] = [[238, 21.9, 'photo'], [241.5, 21.6, 'stand'], [283, 21.9, 'look'], [309, 22, 'photo'], [313, 21.7, 'point'], [330, 20, 'stand'], [20, 21.9, 'look'], [60, 21.8, 'photo'], [64, 21.6, 'stand'], [110, 21.9, 'stand'], [160, 21.8, 'look'], [188, 21.9, 'photo']];
