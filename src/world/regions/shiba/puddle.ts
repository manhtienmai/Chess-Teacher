import * as THREE from 'three';
import { quality } from '../../../render/quality';
import { Water } from '../../../render/water';
import { shared } from '../../kit';
import type { TokyoTower } from '../../landmarks/tokyo-tower';
import type { Sky } from '../../sky';
import { PUDDLE } from './layout';

/** Mép vũng nước: elip méo, `t` là góc so với trục dài. Shader bên dưới dùng cùng công thức. */
const rim = (t: number) => 1 + 0.1 * Math.sin(t * 3 + 0.8) + 0.06 * Math.sin(t * 5 + 2);
const { x: X, z: Z, y: Y, ux, uz, a: A, b: B } = PUDDLE;
const blob = (grow: number) => { const s = new THREE.Shape(); for (let i = 0; i <= 56; i++) { const t = (i / 56) * Math.PI * 2, p = Math.cos(t) * rim(t) * A * grow, q = Math.sin(t) * rim(t) * B * grow; s.lineTo(ux * p - uz * q, -(uz * p + ux * q)); } return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); };

/**
 * Bóng tháp vẽ sẵn cho máy không soi được cảnh thật: thân thép lật ngược dưới mặt nước, chỉ hiện ở chỗ tia nhìn chạm đúng vũng.
 * Độ sâu tính tại điểm chạm nên người và ghế vẫn che đúng phần bóng phía sau.
 */
function painted(tower: TokyoTower): THREE.Group {
  const group = new THREE.Group(); group.name = 'bong-thap'; group.position.y = 2 * Y; group.scale.y = -1;
  const solid: THREE.Mesh[] = []; tower.group.updateMatrixWorld(true); tower.group.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.material instanceof THREE.MeshLambertMaterial && !o.material.transparent) solid.push(o); });
  for (const o of solid) {
    const m = o.material as THREE.MeshLambertMaterial, w = new THREE.MeshLambertMaterial({ vertexColors: true, map: m.map, alphaTest: m.alphaTest, side: m.side, fog: false, transparent: true, depthWrite: false }), base = m.onBeforeCompile.bind(m), key = `vung:${m.customProgramCacheKey()}`;
    w.userData.keep = true; w.customProgramCacheKey = () => key;
    w.onBeforeCompile = (s, r) => {
      base(s, r); s.uniforms.uClock = shared.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWet; uniform float uClock;')
        .replace('#include <normal_vertex>', 'vec3 upright = inverseTransformDirection(transformedNormal, viewMatrix); upright.y = -upright.y; transformedNormal = (viewMatrix * vec4(upright, 0.)).xyz;\n#include <normal_vertex>')
        .replace('#include <project_vertex>', 'vec4 wetP = modelMatrix * vec4(transformed, 1.); wetP.x += sin(wetP.y * .19 + uClock * .9) * .0012 * distance(cameraPosition, wetP.xyz); vWet = wetP.xyz; vec4 mvPosition = viewMatrix * wetP; gl_Position = projectionMatrix * mvPosition;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWet; uniform mat4 projectionMatrix; uniform float uClock;')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float rise=cameraPosition.y-(${Y.toFixed(3)}); vec3 hit=mix(cameraPosition,vWet,clamp(rise/max(cameraPosition.y-vWet.y,.01),0.,1.));
        vec2 e=hit.xz-vec2(${X.toFixed(3)},${Z.toFixed(3)}); vec2 g=vec2(dot(e,vec2(${ux.toFixed(4)},${uz.toFixed(4)}))/${A.toFixed(2)},dot(e,vec2(${(-uz).toFixed(4)},${ux.toFixed(4)}))/${B.toFixed(2)}); float t=atan(g.y,g.x), edge=1.+.1*sin(t*3.+.8)+.06*sin(t*5.+2.);
        if(length(g)>edge) discard;
        vec4 hitP=projectionMatrix*viewMatrix*vec4(hit,1.); gl_FragDepth=clamp(hitP.z/hitP.w*.5+.5-.00002,0.,1.);
        gl_FragColor.a=mix(.4,.88,pow(1.-max(normalize(cameraPosition-hit).y,0.),2.5))*smoothstep(edge,edge-.12,length(g));`);
    };
    const q = new THREE.Mesh(o.geometry, w); q.matrixAutoUpdate = false; q.matrix.copy(o.matrixWorld); q.renderOrder = 3; q.frustumCulled = false; group.add(q);
  }
  return group;
}

/** Vũng nước sau mưa trên lối vườn công viên Prince, soi trọn tháp khi hạ mắt sát mặt nước. */
export function puddle(sky: Sky, tower: TokyoTower, lite: boolean): { group: THREE.Group; see(eye: THREE.Vector3): void } {
  const group = new THREE.Group(), water = new Water(blob(1), sky.colors, { deep: '#6a6c70', alpha: 0.42, ripple: 0.05, mirror: 0.95, scale: 0.6, petals: 0.05, flow: [0.01, 0], reach: lite ? 0 : 7 }), copy = painted(tower);
  water.position.set(X, Y, Z); water.name = 'vung-nuoc'; const damp = new THREE.Mesh(blob(1.13), new THREE.MeshLambertMaterial({ color: '#7d766a', transparent: true, opacity: 0.55, depthWrite: false })); damp.position.set(X, Y - 0.008, Z); damp.renderOrder = 1; damp.receiveShadow = true; group.add(damp, water, copy);
  return { group, see: (eye) => { const d = Math.hypot(eye.x - X, eye.z - Z), on = d < 60 && eye.y < 60; group.visible = on; copy.visible = on && d < 14 && (lite || !quality.mirror); } };
}
