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

const back = Math.PI, sit = (x: number, z: number, face: number, lift = 0.44, yukata?: boolean): Stander => ({ x, z, face, pose: 'sit', lift, yukata });
/** Phố Kaminarimon-dōri, Nakamise và hai ngõ. */
export const WALKS: Walkway[] = [
  { pts: [[66, 64], [-24, 64]], w: 4.4, count: 13 }, { pts: [[88, 24], [88.5, 60], [88, 97]], w: 6, count: 7 },
  { pts: [[20, 58], [20, 16]], w: 3, count: 3 }, { pts: [[-20.5, 54], [-20.5, 16]], w: 4, count: 3 },
];
export const STANDERS: Stander[] = [
  ...gazers(5, 85, 62, 3, [KAMI.x, KAMI.z], 3), ...gazers(2, 84, 69.5, 1.6, [KAMI.x, KAMI.z], 8), { x: 78.6, z: 78, face: -1.57, pose: 'stand' }, { x: 78.8, z: 50.6, face: -1.57, pose: 'stand', yukata: true }, { x: 79.4, z: 51.6, face: -1.7, pose: 'stand' },
  { x: 30.4, z: 60.7, face: back, pose: 'stand' }, { x: 46.2, z: 67.2, face: 0, pose: 'stand', yukata: true }, { x: 4.6, z: 60.8, face: back, pose: 'stand' }, { x: -6, z: 67.2, face: 0, pose: 'stand' },
];
/** Công viên bờ sông, cầu và bờ đông. */
export const PARK_WALKS: Walkway[] = [
  { pts: [[-108, 4.5], [-40, 4.4], [30, 4.5], [66, 4.4]], w: 2.6, count: 14 }, { pts: [[98.3, 6], [98.3, -138]], w: 1.7, count: 5 },
  { pts: [[-104, -9.6], [22, -9.6]], w: 1.5, count: 3 }, { pts: [[40, -140], [96, -140]], w: 3, count: 5 },
];
export const PARK_STANDERS: Stander[] = [
  ...gazers(4, -18.5, -2.6, 2.4, [TOWER.x, -300], 5), ...gazers(3, 87.5, -2.4, 1.6, [TOWER.x, -300], 11), ...gazers(2, 20.8, -2.8, 1.2, [TOWER.x, -300], 15),
  sit(-92.4, 6, back), sit(-91.6, 6, back), sit(-51.4, 6, back), sit(34.2, 6, back, 0.44, true), sit(35, 6, back, 0.44, true), sit(78.4, 6, back),
  sit(-85, 11, 0.5, 0.05), sit(-83, 12, -1.2, 0.05), sit(-84.6, 12.6, 2.4, 0.05), sit(-59.5, 11.4, 0.8, 0.05, true), sit(-57.6, 12.6, -2, 0.05), sit(49.2, 11, 0.9, 0.05), sit(51.2, 12.4, -1.8, 0.05), sit(61.6, 13, 2.2, 0.05), sit(63.2, 11.5, -0.8, 0.05, true),
];
/** Sân chùa Sensō-ji và vườn Denbōin. */
export const COURT_WALKS: Walkway[] = [{ pts: [[-70, 58], [-46, 58.5], [-46, 69.5], [-70, 70]], closed: true, w: 2, count: 5 }];
export const COURT_STANDERS: Stander[] = [...gazers(3, -61, 61, 2, [-99, 64], 21), { x: -57.6, z: 66.4, face: -2.5, pose: 'stand' }, { x: -85.0, z: 61.6, face: -1.57, pose: 'stand', yukata: true }, { x: -84.8, z: 60.6, face: -1.57, pose: 'stand' }, ...gazers(2, 28, 133.4, 1, [20, 90], 25)];

const X = TOWER.x, Z = TOWER.z;
export const PLAZA_WALKS: Walkway[] = [
  { pts: [[X, Z + 101], [X - 0.5, Z + 30]], w: 7, count: 12 }, { pts: [[X - 24, Z + 57], [X, Z + 56], [X + 24, Z + 57]], w: 3, count: 5 },
  // Lối giữa chợ hoa, và quanh bể nước
  { pts: [[X + 22, Z + 46], [X + 30, Z + 43.4], [X + 54, Z + 43.4]], w: 2.4, count: 6 }, { pts: [[X + 23, Z + 47], [X + 31, Z + 49.2], [X + 54, Z + 49.2]], w: 2.2, count: 5 }, { pts: [[X - 25, Z + 52], [X - 28.4, Z + 44], [X - 28.4, Z + 38]], w: 2, count: 3 },
];
export const PLAZA_STANDERS: Stander[] = [
  ...gazers(6, X - 3, Z + 50, 7, [X, Z], 31), ...gazers(3, X - 18.6, Z + 78, 1.4, [X - 17, Z + 74], 35), ...gazers(3, X + 20, Z + 47, 3, [X, Z], 37), ...gazers(4, X - 44, Z + 57.4, 1.6, [X, Z], 41),
  ...[-1, 1].flatMap((s): Stander[] => [sit(X + s * 35.2, Z + 77.4, s * 0.8, 0.05), sit(X + s * 36.9, Z + 78.8, -s * 1.6, 0.05, true), sit(X + s * 44.4, Z + 81.2, s * 2.2, 0.05), sit(X + s * 24.9, Z + 70, -s * 1.57), sit(X + s * 24.9, Z + 71, -s * 1.57), sit(X + s * 32, Z + 61.9, back)]),
  // Trước các quầy, trên ghế nỉ đỏ, trên thành bể
  { x: X + 32.6, z: Z + 42.4, face: back, pose: 'stand' }, { x: X + 43.6, z: Z + 42.4, face: back, pose: 'stand', yukata: true }, { x: X + 50.6, z: Z + 42.5, face: back, pose: 'photo' }, { x: X + 38.5, z: Z + 50.2, face: 0, pose: 'stand', yukata: true }, { x: X + 49.4, z: Z + 50.2, face: 0, pose: 'stand' },
  sit(X + 34.4, Z + 46.3, 0, 0.44, true), sit(X + 35.7, Z + 46.3, 0.1), sit(X + 46.4, Z + 45.7, back), sit(X + 47.6, Z + 45.7, back, 0.44, true),
  sit(X - 31.3, Z + 39.4, 1.57, 0.6), sit(X - 31.3, Z + 40.4, 1.5, 0.6, true), sit(X - 31.3, Z + 47, 1.57, 0.6), sit(X - 41, Z + 52.7, 0.1, 0.6), sit(X - 39.8, Z + 52.7, -0.2, 0.6, true), sit(X - 52, Z + 52.7, 0, 0.6),
];
/** Khách trên đài 350 m: [phương vị la bàn, bán kính, dáng]. */
export const DECK_GUESTS: [number, number, NonNullable<Stander['pose']>][] = [[238, 21.9, 'photo'], [241.5, 21.6, 'stand'], [283, 21.9, 'look'], [309, 22, 'photo'], [313, 21.7, 'point'], [330, 20, 'stand'], [20, 21.9, 'look'], [60, 21.8, 'photo'], [64, 21.6, 'stand'], [110, 21.9, 'stand'], [160, 21.8, 'look'], [188, 21.9, 'photo']];
