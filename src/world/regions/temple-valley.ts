import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, noise2, rng, smooth } from '../../core/math';
import { canvasTexture, shared } from '../kit';
import { height } from './temple-layout';

/*
 * Thung lũng nhìn từ đài ngắm: phố chính chạy thẳng tới chân núi Phú Sĩ, sông nhỏ viền anh đào,
 * ruộng nước, vài trăm mái nhà tan dần vào sương, đêm xuống thành một thảm đèn.
 */
/** Thung lũng trải dài về phía tây (bên phải khung nhìn từ đài ngắm) để khung hình đầy từ mép này sang mép kia. */
export const BOX = { x0: -900, x1: 360, z0: 93, z1: 640 };
type XZ = [number, number];
/** Phố chính, hơi lượn. */
const mainX = (z: number) => 7 * Math.sin((z - 100) * 0.0105);
/** Tim sông trong thung lũng. */
const riverZ = (x: number) => 262 + Math.max(x, -300) * 0.24 + Math.min(0, x + 300) * 0.03 + 26 * Math.sin(x * 0.0125 + 1.1);
/** Phố ngang và phố dọc phụ. */
const CROSS = [176, 218, 306, 352, 402, 456, 514], SIDE = [-712, -636, -560, -486, -416, -350, -286, -226, -168, -112, -56, 56, 112, 168, 226];
const wob = (v: number, k: number) => 5 * Math.sin(v * 0.017 + k);
/** Độ đông của nhà cửa 0..1. */
const reach = (x: number) => (x > -8 ? smooth(300, 110, x + 8) : lerp(1, 0.62, smooth(-110, -420, x)) * smooth(-860, -520, x));
const urban = (x: number, z: number) => reach(x) * smooth(150, 190, z) * smooth(575, 470, z) * (0.35 + 0.65 * smooth(0.3, 0.5, noise2(x * 0.014 + 5, z * 0.014 + 2) + 0.24 * smooth(150, 30, Math.abs(x))));

function groundTexture(lite: boolean) {
  const k = lite ? 1.4 : 2.4, W = Math.round((BOX.x1 - BOX.x0) * k), H = Math.round((BOX.z1 - BOX.z0) * k), px = (x: number) => (x - BOX.x0) * k, pz = (z: number) => (z - BOX.z0) * k, r = rng(19);
  return canvasTexture(W, H, (c) => {
    c.fillStyle = '#8fae62'; c.fillRect(0, 0, W, H);
    // Thửa ruộng: nước soi trời, mạ non, cải vàng, đất vừa cày
    const crops = ['#a9c56e', '#98b763', '#b8cf78', '#88a85a', '#e2cf57', '#b79c74', '#9db9b6', '#a7c2bf', '#8fb06a'];
    for (let x = BOX.x0; x < BOX.x1; x += 21) for (let z = BOX.z0 + 34; z < BOX.z1; z += 15) {
      const v = noise2(x * 0.021 + 11, z * 0.023 + 4), i = Math.floor((v * 1.5 + r() * 0.5) * crops.length * 0.62) % crops.length;
      c.save(); c.translate(px(x + 10), pz(z + 7)); c.rotate(0.05 + 0.08 * Math.sin(x * 0.01)); c.fillStyle = crops[i]; c.fillRect(-9.7 * k, -6.8 * k, 19.4 * k, 13.6 * k);
      c.strokeStyle = 'rgba(70,86,50,.28)'; c.lineWidth = 1; for (let q = -6; q < 6; q += 1.7) { c.beginPath(); c.moveTo(-9.5 * k, q * k); c.lineTo(9.5 * k, q * k); c.stroke(); }
      c.restore();
    }
    // Nền phố
    for (let x = BOX.x0; x < BOX.x1; x += 6) for (let z = BOX.z0; z < BOX.z1; z += 6) { const u = urban(x, z); if (u > 0.3) { c.fillStyle = `rgba(${176 + r() * 16},${170 + r() * 14},${152 + r() * 12},${(u - 0.2) * 0.75})`; c.beginPath(); c.arc(px(x), pz(z), 6.2 * k, 0, 7); c.fill(); } }
    const line = (pts: XZ[], w: number, color: string) => { c.strokeStyle = color; c.lineWidth = w * k; c.lineJoin = c.lineCap = 'round'; c.beginPath(); pts.forEach(([x, z], i) => (i ? c.lineTo(px(x), pz(z)) : c.moveTo(px(x), pz(z)))); c.stroke(); };
    const run = (a: number, b: number, f: (t: number) => XZ): XZ[] => Array.from({ length: 60 }, (_, i) => f(lerp(a, b, i / 59)));
    for (const z of CROSS) line(run(BOX.x0, BOX.x1, (x) => [x, z + wob(x, z)]), 4.4, '#a8a49b');
    for (const x of SIDE) line(run(165, BOX.z1, (z) => [x + wob(z, x), z]), 4, '#aaa69d');
    line(run(BOX.x0, BOX.x1, (x) => [x, riverZ(x)]), 19, '#7fa06a'); line(run(BOX.x0, BOX.x1, (x) => [x, riverZ(x)]), 11, '#6f9fb2'); line(run(BOX.x0, BOX.x1, (x) => [x, riverZ(x) - 1.5]), 3, '#a5c8d0');
    line(run(BOX.z0, BOX.z1, (z) => [mainX(z), z]), 15, '#d2cbbd'); line(run(BOX.z0, BOX.z1, (z) => [mainX(z), z]), 8.6, '#a9a59d');
  });
}

const WALL = '#e6ddcc', GLASS = '#5c6570';
/** Ghép nhà: tường, mái, cửa sổ vào một hình; `aWin` = 1 ở cửa sổ sáng đèn. */
class House {
  private list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string, win = 0, tint = 0) {
    const n = g.index ? g.toNonIndexed() : g, k = n.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(k * 3), w = new Float32Array(k * 2);
    n.deleteAttribute('uv');
    for (let i = 0; i < k; i++) { c.toArray(col, i * 3); w[i * 2] = win; w[i * 2 + 1] = tint; }
    n.setAttribute('color', new THREE.BufferAttribute(col, 3)); n.setAttribute('aWin', new THREE.BufferAttribute(w, 2));
    this.list.push(n); return this;
  }
  box(color: string, w: number, h: number, d: number, x: number, y: number, z: number, win = 0, tint = 0) { return this.add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color, win, tint); }
  /** Ô cửa sổ phẳng trên mặt trước hoặc sau (s = ±1). */
  pane(w: number, h: number, x: number, y: number, z: number, s: number, win: number, color = GLASS) { return this.add(new THREE.PlaneGeometry(w, h).rotateY(s > 0 ? 0 : Math.PI).translate(x, y + h / 2, z), color, win); }
  /** Mái hai dốc hoặc bốn dốc (`hip` là độ thụt của nóc). */
  roof(w: number, d: number, h: number, y: number, hip: number) {
    const X = w / 2, Z = d / 2, R = X - hip, g = new THREE.BufferGeometry(), a = [-X, y, Z], b = [X, y, Z], c = [X, y, -Z], e = [-X, y, -Z], p = [-R, y + h, 0], q = [R, y + h, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, q, a, q, p, c, e, p, c, p, q, b, c, q, e, a, p].flat(), 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(36), 2));
    return this.add(g, '#ffffff', 0, 1);
  }
  done() { const g = mergeGeometries(this.list)!; this.list.forEach((q) => q.dispose()); return g; }
}
/** Bốn kiểu nhà; mặt trước +Z. */
const HOUSES: { w: number; d: number; build: () => THREE.BufferGeometry }[] = [
  { w: 9, d: 8, build: () => { const h = new House().box(WALL, 8, 5.4, 6.8, 0, -1, 0).roof(9.4, 8.4, 2.3, 4.3, 0.2); for (const s of [-1, 1]) for (const [x, y] of [[-2.2, 0.8], [1.6, 0.8], [-2.2, 2.9], [0.2, 2.9], [2.4, 2.9]]) h.pane(1.5, 1.1, x * s, y, s * 3.46, s, 1); return h.done(); } },
  { w: 11, d: 8, build: () => { const h = new House().box(WALL, 9.6, 3.9, 6.6, 0, -1, 0).roof(11.4, 8.4, 2.5, 2.7, 3).box(WALL, 5, 2.4, 5, -1.6, 2.8, 0).roof(6.4, 6.4, 1.9, 5.1, 1.9); for (const s of [-1, 1]) { h.pane(3.4, 1.3, 2 * s, 0.7, s * 3.36, s, 1).pane(1.4, 1, -2.6, 3.5, s * 2.56, s, 1); } return h.done(); } },
  { w: 13, d: 11, build: () => { const h = new House().box('#d9d4ca', 11, 12, 9, 0, -1, 0).box('#ffffff', 11.5, 0.5, 9.5, 0, 11, 0, 0, 1).box('#bfbab0', 3, 1.9, 3, 2, 11.5, -1); for (let f = 0; f < 4; f++) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) h.pane(2.4, 1.3, (i - 1) * 3.4, 0.9 + f * 2.7, s * 4.56, s, i === f % 3 ? 0.35 : 1); return h.done(); } },
  { w: 17, d: 8, build: () => { const h = new House().box('#d8c9b0', 15.6, 4, 6.6, 0, -1, 0).roof(17, 8.2, 2, 2.8, 0.2); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) h.pane(2.6, 1.7, (i - 1.5) * 3.7, 0.3, s * 3.36, s, i % 2 ? 0.5 : 1, i % 2 ? '#7a5a40' : GLASS); return h.done(); } },
];
const ROOFS = ['#5d6873', '#6f7a84', '#4f5a68', '#7d6a60', '#8d6b5c', '#697a78', '#8f9392', '#59626f', '#6c6374', '#a4705a'];

function houseMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aWin; varying float vWin;')
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb=mix(color.rgb,vColor.rgb,aWin.y); float hid=fract(sin(dot(instanceMatrix[3].xz+floor(position.xy*.6)*3.1,vec2(12.9898,78.233)))*43758.5453); vWin=aWin.x*step(.38,hid)*(.55+.6*hid);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWin; uniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(vec3(1.9,1.02,.42),vec3(1.5,1.25,.9),fract(vWin*7.))*vWin*smoothstep(.2,1.,uGlow)*1.25;');
  };
  return m;
}

export interface Valley { group: THREE.Group; lamps: { p: THREE.Vector3; r: number }[]; /** Gốc các cây anh đào trong thung lũng. */ blossoms: { x: number; z: number; s: number }[]; greens: { x: number; z: number; s: number }[] }

export function valley(lite: boolean): Valley {
  const group = new THREE.Group(), r = rng(404), lamps: Valley['lamps'] = [], blossoms: Valley['blossoms'] = [], greens: Valley['greens'] = [];
  // Tấm đất chính, vẽ phố và ruộng bằng một ảnh
  const nx = 84, nz = 48, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = Math.pow(j / nz, 1.35), x = lerp(BOX.x0, BOX.x1, u), z = lerp(BOX.z0, BOX.z1, v);
    pos.push(x, height(x, z) + lerp(-0.1, 0.12, smooth(96, 104, z)), z); uv.push(u, 1 - v); // mép trước luồn dưới bãi cỏ sau đường ray, không hở khe
    if (i < nx && j < nz) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const land = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: groundTexture(lite) }));
  land.material.map!.anisotropy = 8; land.receiveShadow = true;
  group.add(land);

  // Nhà dọc hai bên phố, mặt quay ra đường
  type Plot = { x: number; z: number; ry: number; kind: number; s: number };
  const plots: Plot[] = [], free = (x: number, z: number, d: number) => Math.abs(z - riverZ(x)) > 13 && plots.every((p) => Math.hypot(p.x - x, p.z - z) > d);
  const put = (x: number, z: number, ry: number, kind: number, dense: number) => {
    const H = HOUSES[kind], s = 0.86 + r() * 0.3;
    if (x > 335 || x < -850 || z < 150 || z > 600 || r() > dense || !free(x, z, H.w * 0.92)) return;
    if (Math.abs(x - mainX(z)) < 5 + H.d * 0.5 && Math.abs(Math.sin(ry)) > 0.7) return;
    plots.push({ x, z, ry, kind, s });
  };
  const pick = (core: number) => { const v = r(); return v < 0.1 * core ? 2 : v < 0.42 ? 0 : v < 0.78 ? 1 : 3; };
  for (const side of [-1, 1]) for (let z = 156; z < 560; z += 11.5) put(mainX(z) + side * (14.6 + r() * 1.5), z + r() * 2, -side * Math.PI / 2, r() < 0.4 ? 3 : pick(1.6), 0.95);
  for (const x0 of SIDE) for (const side of [-1, 1]) for (let z = 172; z < 570; z += 12.5) { const x = x0 + wob(z, x0) + side * 9.5; put(x + r() * 2, z + r() * 3, (-side * Math.PI) / 2 + (r() - 0.5) * 0.1, pick(0.7), urban(x, z) * 0.95); }
  for (const z0 of CROSS) for (const side of [-1, 1]) for (let x = -830; x < 300; x += 12.5) { const z = z0 + wob(x, z0) + side * 9.5; put(x + r() * 3, z + r() * 2, (side < 0 ? 0 : Math.PI) + (r() - 0.5) * 0.1, pick(0.7), urban(x, z) * 0.9); }
  for (let i = 0; i < (lite ? 90 : 190); i++) { const x = 320 - r() * 1150, z = 170 + r() * 420; put(x, z, r() * 6.28, r() < 0.6 ? 1 : 0, 0.8); }
  const list = lite ? plots.filter((_, i) => i % 2 === 0) : plots, mat = houseMaterial(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4();
  HOUSES.forEach((H, k) => {
    const mine = list.filter((p) => p.kind === k), mesh = new THREE.InstancedMesh(H.build(), mat, mine.length);
    mine.forEach((p, i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, height(p.x, p.z), p.z), q.setFromAxisAngle(up, p.ry), new THREE.Vector3(p.s, p.s * (0.9 + r() * 0.2), p.s))); mesh.setColorAt(i, new THREE.Color(ROOFS[Math.floor(r() * ROOFS.length)])); });
    mesh.computeBoundingSphere(); mesh.name = 'nha';
    group.add(mesh);
  });

  // Đèn đường: phố chính thành dải sáng dẫn tới chân núi
  const lamp = (x: number, z: number, s: number, up2 = 4.5) => lamps.push({ p: new THREE.Vector3(x, height(x, z) + up2, z), r: s });
  for (let z = 112; z < 600; z += 13) for (const side of [-1, 1]) lamp(mainX(z) + side * 6, z + side * 3, 3.2 + z * 0.006);
  for (const x0 of SIDE) for (let z = 180; z < 560; z += 34) if (urban(x0, z) > 0.4) lamp(x0 + wob(z, x0), z + r() * 9, 3.4);
  for (const z0 of CROSS) for (let x = -790; x < 280; x += 34) if (urban(x, z0) > 0.4) lamp(x + r() * 9, z0 + wob(x, z0), 3.4);

  // Anh đào hai bờ sông, dọc phố chính và lác đác giữa ruộng
  for (let x = -870; x < 330; x += 9) for (const s of [-1, 1]) if (Math.abs(x - mainX(262)) > 8 && r() < 0.88) blossoms.push({ x: x + r() * 3, z: riverZ(x) + s * (8.6 + r() * 1.5), s: 0.95 + r() * 0.35 });
  for (let z = 118; z < 470; z += 10.5) for (const s of [-1, 1]) if (Math.abs(z - riverZ(0)) > 14) blossoms.push({ x: mainX(z) + s * 7.4, z: z + r() * 1.5, s: 0.7 + r() * 0.2 });
  for (let i = 0; i < 430; i++) {
    const x = 340 - r() * 1210, z = 108 + r() * 500, u = urban(x, z);
    if (!free(x, z, 7) || Math.abs(x - mainX(z)) < 9 || r() < u * 0.5) continue;
    (r() < 0.42 ? blossoms : greens).push({ x, z, s: 0.8 + r() * 0.7 });
  }
  return { group, lamps, blossoms, greens };
}

/** Màu đất ngoài tấm thung lũng: đồng cỏ rồi rừng thưa. */
export function farGround(x: number, z: number, c: THREE.Color) {
  c.set('#8fae62').lerp(new THREE.Color('#6f9450'), clamp(noise2(x * 0.02, z * 0.02) * 1.4 - 0.2, 0, 1));
  if (z < 96) c.lerp(new THREE.Color('#5f8650'), 0.6);
}

/** 霞 Ba dải sương mềm ở cuối thung lũng: mép xa của cánh đồng tan vào chân đồi, không còn đường cắt thẳng. */
export function mist(sky: Record<string, THREE.IUniform>, eye: [number, number, number], floor: number): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = 40;
  for (const [R, h, a] of [[520, 26, 0.34], [690, 44, 0.62], [860, 62, 0.95]] as const) {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) for (const v of [0, 1]) { const t = lerp(-1.75, 1.2, i / n); pos.push(eye[0] + Math.sin(t) * R, floor - 4 + v * h, eye[2] + Math.cos(t) * R); uv.push(i / 4 + R, v, a); if (i < n && !v) { const k = base + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aMist', new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...sky },
    vertexShader: 'attribute vec3 aMist; varying vec3 vM; void main(){ vM=aMist; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vM; uniform vec3 uLow,uMid; uniform float uTime,uNight;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float w=n(vec2(vM.x*1.3+uTime*.006,3.))*.6+n(vec2(vM.x*4.1-uTime*.009,8.))*.4, top=.3+.7*w;
        float a=smoothstep(0.,.12,vM.y)*smoothstep(top,top*.25,vM.y)*vM.z; gl_FragColor=vec4(mix(uLow,uMid,.5)*(1.+.05*(1.-uNight)),a);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = -1; m.frustumCulled = false; m.name = 'suong';
  return m;
}
