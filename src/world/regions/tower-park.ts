import * as THREE from 'three';
import { noise2, rng } from '../../core/math';
import { Water } from '../../render/water';
import { StreetKit, akachochin, planter, streetLamp } from '../city';
import type { Stander } from '../crowd';
import { FONT, Kit } from '../kit';
import { Flora, inRect, type TreeSpot } from '../nature';
import * as P from '../props';
import type { Sky } from '../sky';
import * as T from '../temple-kit';
import { AXIS, POND, RISE, STEPS, TOWER_AT, height, inCourt, inPit, onRoad, pathDist, pondDist } from './tower-layout';
import { bench } from './tower-temple';

const EASTW = -Math.PI / 2, WESTW = Math.PI / 2;

// ——— Cây ———
const row = (x: number, z0: number, z1: number, step: number, s: number, seed: number): TreeSpot[] => { const r = rng(seed), out: TreeSpot[] = []; for (let z = z0; z > z1; z -= step) out.push({ x: x + (r() - 0.5) * 0.9, z: z + (r() - 0.5) * 1.4, s: s * (0.92 + r() * 0.18) }); return out; };
/** Anh đào: hầm hoa dọc bãi cỏ, sân chùa, lối Địa Tạng, quanh ao, triền dốc và quảng trường. */
export const SAKURA: TreeSpot[] = [
  ...row(35.9, 142, 24, 8.2, 1.2, 1), ...row(43.4, 124, 34, 8.4, 1.12, 2),
  // Phía đông bãi cỏ
  { x: 57.8, z: 133.2, s: 1.15 }, { x: 68, z: 126, s: 1.35 }, { x: 72.5, z: 114, s: 1.2 }, { x: 70, z: 88, s: 1.4 }, { x: 76, z: 76, s: 1.25 }, { x: 69.5, z: 58, s: 1.3 }, { x: 74, z: 40, s: 1.35 }, { x: 68, z: 24, s: 1.15 }, { x: 95, z: 124, s: 1.3 }, { x: 97, z: 100, s: 1.25 }, { x: 95, z: 76, s: 1.35 }, { x: 98, z: 54, s: 1.2 }, { x: 93, z: 30, s: 1.3 }, { x: 80, z: 141, s: 1.1 },
  // Sân chùa
  { x: -22, z: 129, s: 1.25 }, { x: -33, z: 98, s: 1.2 }, { x: 28.6, z: 104, s: 1.15 }, { x: 28.6, z: 133, s: 1.2 }, { x: -36.5, z: 129, s: 1.2 }, { x: 6.6, z: 123.6, s: 1.2 },
  // Lối Địa Tạng
  { x: -42.6, z: 48, s: 1.15 }, { x: -42.9, z: 33, s: 1.2 }, { x: -42.9, z: 24, s: 1.1 }, { x: -42.8, z: 14.5, s: 1.2 }, { x: -42.4, z: 4, s: 1.15 }, { x: -29.4, z: 41, s: 1.1 }, { x: -27.6, z: 2, s: 1.15 }, { x: -41, z: -8, s: 1.2 },
  // Khu vườn sau chính điện và quanh ao
  { x: -12, z: 1, s: 1.25 }, { x: 3, z: -6, s: 1.3 }, { x: -20, z: -22, s: 1.2 }, { x: 4, z: -26, s: 1.25 }, { x: 24.5, z: 16, s: 1.15 }, { x: 12, z: 18, s: 1.05 }, { x: 66.5, z: 6, s: 1.2 }, { x: 72.5, z: -22, s: 1.25 }, { x: 27, z: -44, s: 1.1 }, { x: 10, z: -47, s: 1.15 }, { x: -8, z: -46, s: 1.2 }, { x: 66, z: -47, s: 1.1 }, { x: 80, z: -45, s: 1.2 }, { x: 94, z: -42, s: 1.25 }, { x: 88, z: 4, s: 1.3 }, { x: 95, z: -18, s: 1.25 }, { x: -28, z: -46, s: 1.15 }, { x: -39, z: -38, s: 1.2 }, { x: -40.5, z: -53, s: 1.15 },
  // Quảng trường và quanh chân tháp
  { x: -12, z: -82, s: 1.25 }, { x: -14, z: -98, s: 1.3 }, { x: 107, z: -84, s: 1.2 }, { x: 108, z: -101, s: 1.25 }, { x: 106.5, z: -118, s: 1.3 }, { x: -11, z: -120, s: 1.3 }, { x: 17, z: -133, s: 1.2 }, { x: 88, z: -134, s: 1.2 },
];
/** Anh đào rủ: một cây ở sân chùa đón khách, một cây nghiêng xuống mặt ao. */
export const WEEPING: TreeSpot[] = [{ x: -15.5, z: 111, s: 1.3 }, { x: 22.5, z: 2.5, s: 1.05 }];

/** Đêm hội hoa: đèn dưới gốc hắt ấm lên tán, phía dưới sáng hơn phía trên. */
function litBlossom(m: THREE.MeshLambertMaterial) {
  const base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}:yozakura`;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLow=1.-smoothstep(2.2,6.2,position.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLow; uniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.10,.05,.09),vec3(.78,.37,.31),vLow)*pow(uGlow,5.)*.82;');
  };
}

export function planting(scene: THREE.Scene, glow: { value: number }, blocked: (x: number, z: number, pad: number) => boolean, lite: boolean): { posts: { x: number; z: number; r: number }[]; tufts: THREE.Group } {
  const posts: { x: number; z: number; r: number }[] = [], f = new Flora(height), tufts = new Flora(height), r = rng(77);
  for (const m of [f.leafMaterial(1), f.leafMaterial(1.7)]) { litBlossom(m); const b = m.onBeforeCompile; m.onBeforeCompile = (s, q) => { s.uniforms.uGlow = glow; b(s, q); }; }
  // Cây đứng xa mọi lối đi dùng bản ít lá
  const trees = lite ? SAKURA.filter((_, i) => i % 5 !== 4) : SAKURA, remote = (t: TreeSpot) => t.z < 62 && t.z > -60 && pathDist(t.x, t.z) > 9 || t.x < -8 || t.x > 104;
  f.sakura(trees.filter((t) => !remote(t))); f.sakura(trees.filter(remote), { far: true }); f.weeping(WEEPING);
  for (const t of [...SAKURA, ...WEEPING]) posts.push({ x: t.x, z: t.z, r: 0.42 * t.s });
  const g = new Flora(height);
  const pines: TreeSpot[] = [{ x: 27, z: 141.5, s: 1.35 }, { x: -29, z: 141, s: 1.4 }, { x: 25.6, z: -17, s: 1.05 }, { x: 60, z: -30.5, s: 1.1 }, { x: 70.6, z: -8, s: 1.0 }, { x: -24.5, z: 73, s: 1.15 }, { x: 27, z: 74, s: 1.15 }];
  g.pine(pines); for (const t of pines) posts.push({ x: t.x, z: t.z, r: 0.35 * t.s });
  const street: TreeSpot[] = [];
  // Cây lá rộng khép kín rìa công viên, che chỗ giáp phố
  const wood: TreeSpot[] = [], spot = (x: number, z: number, s: number, gap: number) => { if (onRoad(x, z, 1.2) || blocked(x, z, 1.3) || pathDist(x, z) < 1.8 || pondDist(x, z) < 1.25 || [...SAKURA, ...WEEPING, ...wood].some((t) => Math.hypot(t.x - x, t.z - z) < gap)) return; wood.push({ x, z, s }); };
  for (let i = 0; i < 200; i++) spot(103 + r() * 6, 146 - r() * 200, 1.25 + r() * 0.6, 4.4);
  // Chừa đường nhìn từ hàng Địa Tạng tới tháp
  const sight = (x: number, z: number) => { const dx = AXIS + 36, dz = TOWER_AT.z - 36, l = Math.hypot(dx, dz); return Math.abs((x + 36) * dz - (z - 36) * dx) / l < 13 + (36 - z) * 0.08; };
  for (let i = 0; i < 240; i++) { const x = -24 + r() * 52, z = 26 - r() * 72; if (!sight(x, z)) spot(x, z, 1.2 + r() * 0.6, 7.5); }
  for (let i = 0; i < 190; i++) { const x = -44 + r() * 154, z = -138 - r() * 84; if (Math.hypot(x - TOWER_AT.x, z - TOWER_AT.z) > 72 || z < -205) spot(x, z, 1.4 + r() * 0.8, 6); }
  for (let i = 0; i < 90; i++) spot(-43 + r() * 24, -78 - r() * 130, 1.4 + r() * 0.7, 6);
  for (let i = 0; i < 40; i++) spot(-43.4 + r() * 2, 140 - r() * 80, 1.2 + r() * 0.5, 5);
  // Hàng cây bên kia hai con đường hông, khép tầm nhìn cuối đại lộ
  for (const [x, z0, z1, step] of [[-61.8, 176, -66, 9.4], [127.6, 178, -66, 10.6]] as const) for (let z = z0, i = 0; z > z1; z -= step, i++) (i % 3 === 1 ? street : wood).push({ x: x + (r() - 0.5), z: z + (r() - 0.5) * 2, s: 1.2 + r() * 0.35 });
  f.sakura(street, { far: true });
  g.broadleaf(wood, { tints: ['#8fbf62', '#79ad58', '#a6c96c', '#6a9f58', '#b4cf78'] }); for (const t of wood) posts.push({ x: t.x, z: t.z, r: 0.35 });
  // Bụi đỗ quyên trên triền dốc, dưới gốc cây và quanh ao
  const bush: TreeSpot[] = [];
  for (let i = 0; i < 1500 && bush.length < (lite ? 90 : 190); i++) {
    const bank = i % 3 === 0, x = bank ? -34 + r() * 140 : -42 + r() * 150, z = bank ? -46 - r() * 8 : 146 - r() * 190;
    const d = pathDist(x, z), p = pondDist(x, z); if (onRoad(x, z, 0.8) || blocked(x, z, 1.35) || d < 0.7 || p < 1.12 || inPit(x, z, 1) || Math.abs(x - STEPS.x) < STEPS.w / 2 + 0.8 && z < -42) continue;
    if (!bank && d > 2.2 && p > 1.35 && !(x > 100)) continue; if (inCourt(x, z) && x > -30) continue; if (x > 44 && x < 64 && z > 6 || Math.hypot(x - 42, z - 2) < 9) continue;
    bush.push({ x, z, s: 0.85 + r() * 0.7, tint: bank && noise2(x * 0.12, 3) > 0.45 ? ['#ee7fa6', '#e8628f', '#f6a6c1'][i % 3] : undefined });
  }
  const before = g.group.children.length; g.bushes(bush); for (const m of g.group.children.slice(before)) m.castShadow = false;
  const bare = (x: number, z: number) => inCourt(x, z) || x < -36.9 && z > 5 && z < 42 || x > 44.5 && x < 59.5 && z < -54 || pathDist(x, z) < 0.15 || pondDist(x, z) < 1.12 || onRoad(x, z, 0.1) || blocked(x, z, 0.1) || inPit(x, z, 0.6) || Math.abs(x - STEPS.x) < STEPS.w / 2 + 0.3 && z < STEPS.z0 && z > STEPS.z1;
  tufts.meadow(lite ? 2000 : 4000, { x0: 34, x1: 109, z0: -61, z1: 150 }, bare, { flowers: 0.22 }); tufts.meadow(lite ? 600 : 1300, { x0: -44, x1: 34, z0: -61, z1: 62 }, bare, { flowers: 0.2 });
  scene.add(f.group, g.group, tufts.group);
  return { posts, tufts: tufts.group };
}

// ——— Ao ———
/** Hai mặt nước trùng chỗ: mặt soi bóng thật khi đứng gần, mặt rẻ khi nhìn từ xa hay từ đài quan sát. */
export function pond(sky: Sky): { near: Water; far: Water } {
  const s = new THREE.Shape(); const n = 72;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, R = 1.07 * (1 + 0.09 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2)), x = Math.cos(a) * R * POND.rx, y = -Math.sin(a) * R * POND.rz; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  const make = (mirror: number) => { const w = new Water(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), sky.colors, { deep: '#2c6670', alpha: 0.62, ripple: 0.24, mirror, scale: 0.62, petals: 0.13, flow: [0.05, 0.02] }); w.position.set(POND.x, POND.level, POND.z); return w; };
  const near = make(0.94), far = make(0); near.name = 'ao'; return { near, far };
}
/** Đá xếp quanh bờ, đèn đá tuyết, hoa diên vĩ. */
function pondEdge(k: Kit) {
  const r = rng(91), n = 84, C = ['#8f8b80', '#a19c8f', '#7f7c73', '#97917f'];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.03, R = (1.07 + r() * 0.05) * (1 + 0.09 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2)), x = POND.x + Math.cos(a) * R * POND.rx, z = POND.z + Math.sin(a) * R * POND.rz, s = 0.42 + r() * 0.5;
    k.put(new THREE.DodecahedronGeometry(s, 0), C[i % 4], x, POND.level + 0.08 + r() * 0.12, z, r() * 3, r() * 3, r() * 3, 1.3, 0.62, 1);
  }
  for (let i = 0; i < 46; i++) { const a = 2.0 + r() * 1.5, R = 0.94 + r() * 0.1, x = POND.x + Math.cos(a + (i % 2 ? 2.6 : 0)) * R * POND.rx, z = POND.z + Math.sin(a + (i % 2 ? 2.6 : 0)) * R * POND.rz; for (let j = 0; j < 3; j++) k.put(new THREE.ConeGeometry(0.03, 0.8 + r() * 0.4, 3), '#5d8a4a', x + j * 0.09 - 0.1, POND.level + 0.4, z + (r() - 0.5) * 0.2, (r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4); if (i % 2) k.ball(['#7a5fc0', '#f3eefc', '#9a7fd6'][i % 3], 0.09, x, POND.level + 0.95, z, 1, 1.3, 1, 0); }
}

// ——— Công viên ———
/** Tấm trải ngắm hoa: hộp cơm, trà, bánh. Trả về những người ngồi quanh. */
function hanami(k: Kit, x: number, z: number, color: string, n: number, seed: number): Stander[] {
  const y = height(x, z) + 0.03, r = rng(seed * 13), out: Stander[] = [];
  k.at(x, y, z, 0, () => {
    k.box(color, 3.6, 0.04, 2.8); k.box('#f7f1e4', 3.6, 0.044, 0.12, 0, 0, 1.2); k.box('#f7f1e4', 3.6, 0.044, 0.12, 0, 0, -1.2);
    k.at(0, 0.05, 0, seed, () => { k.box('#1f1c22', 0.62, 0.15, 0.62); k.box('#c8321f', 0.54, 0.02, 0.54, 0, 0.145, 0); for (let i = 0; i < 9; i++) k.ball(['#f6f2e6', '#f19a7b', '#8fb655'][i % 3], 0.075, -0.17 + (i % 3) * 0.17, 0.19, -0.17 + Math.floor(i / 3) * 0.17, 1, 0.7, 1, 0); });
    k.at(0.75, 0.05, 0.35, 0, () => P.teaSet(k), 1.4); k.cyl('#3f7d56', 0.05, 0.05, 0.26, -0.72, 0.05, 0.3, 8); k.cyl('#e9e2d0', 0.045, 0.05, 0.24, -0.6, 0.05, 0.42, 8);
    for (const s of [-1, 1]) k.box('#7a4a3a', 0.12, 0.06, 0.26, s * 0.1 + 1.95, 0, 0.9);
    k.block(1.7, 1.2, 0, 0, 0.5);
  });
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + 0.5 + r() * 0.3, px = x + Math.cos(a) * 1.35, pz = z + Math.sin(a) * 0.98; out.push({ x: px, z: pz, face: Math.atan2(x - px, z - pz), pose: 'sit', lift: 0.05, yukata: i % 3 === 0 }); }
  return out;
}
/** Dây đèn lồng lễ hội chạy hai bên hầm hoa. */
function festival(k: StreetKit, x: number, z0: number, z1: number, seed: number) {
  const step = 11, n = Math.round((z0 - z1) / step), Y = 3.0, tones = ['#ef4a32', '#fff0cf', '#f58fae', '#fff0cf'];
  for (let i = 0; i <= n; i++) {
    const z = z0 - i * step, y = height(x, z); k.cyl('#6d4b38', 0.045, 0.06, Y + 0.25, x, y, z, 6); k.ball('#d9a441', 0.07, x, y + Y + 0.28, z, 1, 1, 1, 0);
    if (i === n) break; const zb = z - step, yb = height(x, zb); k.wire([x, y + Y + 0.1, z], [x, yb + Y + 0.1, zb], 0.42, 12);
    for (let j = 1; j < 5; j++) { const t = j / 5, yy = y + (yb - y) * t + Y + 0.1 - Math.sin(t * Math.PI) * 0.42; akachochin(k, x, yy - 0.27, z - step * t, 0.42, tones[(i * 4 + j + seed) % 4]); }
  }
}

export function park(k: StreetKit): Stander[] {
  // Bia đá tên công viên ở lối vào
  k.at(50, 0, 148.6, 0.06, () => {
    k.put(new THREE.DodecahedronGeometry(1.2, 0), '#8d897e', 0, 0.42, -0.5, 0.3, 0.4, 0.1, 1.6, 0.8, 0.45); k.box('#a39e92', 2.5, 0.86, 0.3, 0, 0.35, 0.42);
    k.label({ key: 'shibakoen', res: 240, glow: 0.18, draw: (c, W, H) => { c.fillStyle = '#a39e92'; c.fillRect(0, 0, W, H); c.fillStyle = '#2f2c28'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.56}px ${FONT.body}`; c.fillText('芝 公 園', W / 2, H * 0.4); c.font = `600 ${H * 0.17}px ${FONT.body}`; c.fillText('Shiba Park', W / 2, H * 0.83); } }, 2.3, 0.76, 0, 0.78, 0.585);
    k.block(3.2, 1.2, 0, 0.1, 1.2);
  });
  festival(k, 37.6, 137.5, 39, 0); festival(k, 41.7, 137.5, 39, 2);
  const lamp = (x: number, z: number) => k.at(x, height(x, z), z, 0, () => streetLamp(k, 'post', '#4b5450'));
  for (const [x, z] of [[46.4, 144.5], [64, 143.6], [84.5, 126], [84.9, 104], [89.2, 82], [84.8, 58], [83.2, 36], [79.2, 14], [75, -8], [73, -27], [29.4, 21], [17.6, -10], [30.6, -38.4], [45, -42.4], [59, -42.2], [-9, 7.4], [12, -36.6], [-24.5, -27], [-32.6, -4], [-20, 14.4], [36.8, 32]]) lamp(x, z);
  const seat = (x: number, z: number, ry: number) => k.at(x, height(x, z), z, ry, () => bench(k));
  seat(45.8, 112, EASTW + Math.PI); seat(45.8, 86, WESTW); seat(45.8, 62, WESTW); seat(83.6, 116, EASTW); seat(83.6, 70, EASTW); seat(26.8, 8.6, WESTW + 0.6); seat(48, -39.2, Math.PI); seat(36, 5.6, Math.PI - 0.2); seat(-32.3, 28, EASTW); seat(80.6, 26, EASTW);
  const people = [
    ...hanami(k, 58.6, 118.2, '#3f7fb8', 3, 1), ...hanami(k, 66.2, 99.6, '#d8573f', 3, 2), ...hanami(k, 76.4, 93.4, '#3f7fb8', 3, 3), ...hanami(k, 66.6, 71.5, '#5a9a68', 3, 4), ...hanami(k, 67, 44.8, '#e0a03a', 3, 6),
  ];
  // Biển nhỏ lễ hội hoa
  k.at(47.4, 0, 142.6, 0.2, () => { for (const e of [-0.7, 0.7]) k.box('#6d4b38', 0.1, 2.3, 0.1, e); k.box('#6d4b38', 1.7, 0.08, 0.16, 0, 2.3); k.label({ text: 'さくら祭り', sub: '夜桜ライトアップ', bg: '#f8d9e1', fg: '#b3355c', glow: 0.7, size: 0.5 }, 1.5, 0.8, 0, 1.72, 0.03); k.label({ text: 'さくら祭り', bg: '#f8d9e1', fg: '#b3355c', glow: 0.7, size: 0.5 }, 1.5, 0.8, 0, 1.72, -0.03, Math.PI); k.block(1.6, 0.2, 0, 0, 2); });
  return people;
}

/** Hàng rào cây cắt tỉa dọc trục z, bám theo mặt đất. */
function trimmedHedge(k: Kit, x: number, z0: number, z1: number) {
  const n = Math.round((z0 - z1) / 1.05), r = rng(Math.round(x));
  for (let i = 0; i < n; i++) { const z = z0 - (i + 0.5) * ((z0 - z1) / n), y = height(x, z); k.ball(['#4f8048', '#5a8c50', '#47763f'][i % 3], 0.72, x + (r() - 0.5) * 0.1, y + 0.46, z, 0.72, 0.8, 1.05, 0); if (r() < 0.3) k.ball(['#e8628f', '#f39ab8'][i % 2], 0.1, x + (r() - 0.5) * 0.5, y + 0.98, z, 1, 0.8, 1, 0); }
  k.block(0.8, z0 - z1, x, (z0 + z1) / 2, 1);
}

export function parkStone(k: Kit): { stair: T.Stair } {
  pondEdge(k); trimmedHedge(k, 110, 150, -60.8); trimmedHedge(k, -44.5, -35, -60.8);
  k.at(32.4, height(32.4, -1.4), -1.4, 0, () => T.stoneLantern(k, 'yukimi', { s: 1.25, pool: false })); k.at(65, height(65, -27.5), -27.5, 0, () => T.stoneLantern(k, 'yukimi', { s: 1.1, seed: 4, pool: false }));
  const slope = (_x: number, z: number) => (RISE * (STEPS.z0 - z)) / (STEPS.z0 - STEPS.z1);
  const stair = T.stoneStair(k, { from: [STEPS.x, STEPS.z0], to: [STEPS.x, STEPS.z1], height: slope, w: STEPS.w, rail: 'sides', railColor: '#c9ccc8', moss: 0.35 });
  for (const e of [-1, 1]) k.at(STEPS.x + e * (STEPS.w / 2 + 0.9), 0, STEPS.z0 + 1.2, 0, () => T.stoneLantern(k, 'tachi', { seed: 5 + e, s: 0.95 }));
  return { stair };
}

// ——— Quảng trường dưới chân tháp ———
export function plaza(k: StreetKit) {
  const Y = TOWER_AT.y + 0.03, at = (x: number, z: number, ry: number, fn: () => void) => k.at(x, Y, z, ry, fn);
  const hedge = (x: number, z: number, len: number, ry = 0) => at(x, z, ry, () => {
    const r = rng(Math.round(x * 3 + z)); k.box('#a59d8f', len, 0.34, 1.3); k.box('#6b5a48', len - 0.16, 0.04, 1.14, 0, 0.32); for (let i = 0; i < len / 0.62; i++) { const u = -len / 2 + 0.4 + i * 0.62; k.ball(i % 3 ? '#4f8048' : '#5f9455', 0.5, u, 0.72, (r() - 0.5) * 0.2, 1, 1.05, 0.95, 0); if (r() < 0.55) k.ball(['#e8628f', '#f39ab8', '#ffffff'][i % 3], 0.11, u + r() * 0.3, 1.12 + r() * 0.12, 0.25 + r() * 0.2, 1, 0.8, 1, 0); }
    k.block(len, 1.4, 0, 0, 1.4);
  });
  hedge(12.5, -128.6, 18); hedge(91.5, -128.6, 18); hedge(-6, -101, 54, WESTW); hedge(110.2, -101, 54, WESTW);
  // Bến taxi
  at(75, -76.2, 0, () => {
    k.cyl('#8a9299', 0.05, 0.06, 2.7, -8.6, 0, 0, 8); k.box('#1d2747', 0.76, 0.76, 0.08, -8.6, 1.9, 0); k.label({ text: 'タクシー\nのりば', bg: '#1d2747', fg: '#ffd23c', glow: 0.9, size: 0.4, font: 'body' }, 0.7, 0.7, -8.6, 2.28, 0.05); k.label({ text: 'TAXI', bg: '#1d2747', fg: '#ffd23c', glow: 0.9, size: 0.5 }, 0.7, 0.7, -8.6, 2.28, -0.05, Math.PI); k.block(0.2, 0.2, -8.6, 0, 1.6);
  });
  // Quầy bánh crepe và bảng số đo của tháp
  at(26.6, -91.4, 0.0, () => T.stall(k, 'sweets')); at(30.9, -91.8, 0.0, () => T.stall(k, 'charms'));
  at(73.5, -84.5, EASTW * 0.5, () => {
    for (const e of [-1.2, 1.2]) k.box('#c43f2b', 0.14, 2.6, 0.14, e); k.box('#c43f2b', 2.6, 0.14, 0.18, 0, 2.6); k.box('#f6efe0', 2.3, 1.75, 0.08, 0, 0.75);
    k.label({ key: 'thongso', res: 260, glow: 0.65, draw: (c, W, H) => {
      c.fillStyle = '#f6efe0'; c.fillRect(0, 0, W, H); c.fillStyle = '#d4432a'; c.fillRect(0, 0, W, H * 0.17); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.1}px ${FONT.body}`; c.fillText('東京タワー', W / 2, H * 0.09);
      const x = W * 0.24, b = H * 0.93, u = (H * 0.7) / 333; c.fillStyle = '#d4432a'; c.beginPath(); c.moveTo(x - 40 * u * 1.2, b); for (const [w, h] of [[26, 40], [13, 90], [11, 125]]) c.lineTo(x - w * u * 1.2, b - h * u); c.lineTo(x - 2.5 * u, b - 250 * u); c.lineTo(x, b - 333 * u); c.lineTo(x + 2.5 * u, b - 250 * u); for (const [w, h] of [[11, 125], [13, 90], [26, 40]]) c.lineTo(x + w * u * 1.2, b - h * u); c.lineTo(x + 40 * u * 1.2, b); c.fill(); c.fillStyle = '#f6efe0'; c.beginPath(); c.ellipse(x, b, 26 * u, 34 * u, 0, Math.PI, 0); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(x - 17 * u, b - 136 * u, 34 * u, 12 * u); c.fillRect(x - 6 * u, b - 230 * u, 12 * u, 8 * u);
      c.textAlign = 'left'; c.fillStyle = '#2b2622'; ([['333 m', 333, 'てっぺん'], ['250 m', 224, 'トップデッキ'], ['150 m', 125, 'メインデッキ']] as const).forEach(([a, h, t]) => { const y = Math.max(b - h * u, H * 0.27); c.strokeStyle = '#8a7f72'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 14 * u, y); c.lineTo(W * 0.44, y); c.stroke(); c.font = `800 ${H * 0.095}px ${FONT.body}`; c.fillText(a, W * 0.47, y - H * 0.015); c.font = `700 ${H * 0.05}px ${FONT.body}`; c.fillText(t, W * 0.475, y + H * 0.07); });
    } }, 2.2, 1.66, 0, 1.63, 0.05); k.block(1.7, 1.7, 0, 0, 2.6);
  });
  for (const [x, z, ry] of [[18, -78.4, 0], [40, -78.4, 0], [64, -78.4, 0], [97, -78.4, 0]] as const) at(x, z, ry, () => planter(k, 3, 0.8, x % 4 ? '#e8628f' : '#f3a3ba'));
  for (const [x, z, ry] of [[22, -79, 0], [44.5, -79, Math.PI], [13.5, -92, WESTW], [90, -92, EASTW]] as const) at(x, z, ry, () => bench(k));
  for (const [x, z] of [[4, -78], [32, -78], [72, -78.6], [100, -78], [21, -98], [83, -98]] as const) at(x, z, 0, () => streetLamp(k, 'post', '#7a3a2c'));
  // Hoa thị la bàn lát giữa sân, dưới vòm cờ cá
  at(AXIS, -91, 0, () => k.label({ key: 'laban', bg: null, glow: 0.05, res: 90, draw: (c, W) => {
    const R = W / 2, ring = (r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(R, R, R * r, 0, 7); c.fill(); }; ring(0.98, '#8e6a58'); ring(0.93, '#d8cdb8'); ring(0.7, '#b9674f'); ring(0.67, '#e4dac6');
    for (const [n, off, r1, r2, a, b] of [[4, 0.785, 0.5, 0.13, '#8391a3', '#6d7b8e'], [4, 0, 0.64, 0.15, '#c8553c', '#a8402b']] as const) for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const t = off + (i * Math.PI) / 2; c.fillStyle = e > 0 ? a : b; c.beginPath(); c.moveTo(R, R); c.lineTo(R + Math.sin(t) * r1 * R, R - Math.cos(t) * r1 * R); c.lineTo(R + Math.sin(t + e * 0.785) * r2 * R, R - Math.cos(t + e * 0.785) * r2 * R); c.fill(); }
    ring(0.05, '#e4dac6'); c.fillStyle = '#6b4436'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${R * 0.17}px ${FONT.body}`; [...'北東南西'].forEach((t, i) => c.fillText(t, R + Math.sin((i * Math.PI) / 2) * R * 0.815, R - Math.cos((i * Math.PI) / 2) * R * 0.805));
  } }, 7.6, 7.6, 0, 0.012, 0, 0, -Math.PI / 2));
  // Bồn hoa tròn
  for (const [x, z, c1, c2] of [[39.5, -106, '#e8455f', '#ffd24d'], [64.5, -106, '#ffd24d', '#e8455f'], [24.5, -104.5, '#f39ab8', '#ffffff'], [80, -106.5, '#ffffff', '#f39ab8']] as const) at(x, z, 0, () => {
    k.cyl('#a59d8f', 1.75, 1.8, 0.4, 0, 0, 0, 16); k.cyl('#5f4f3e', 1.6, 1.6, 0.03, 0, 0.39, 0, 16); k.ball('#4f8048', 0.62, 0, 0.72, 0, 1, 1, 1, 1);
    for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.72 + ((i * 0.37) % 1) * 0.76, h = 0.62 + ((i * 7) % 5) * 0.03; k.put(new THREE.OctahedronGeometry(0.085, 0), r > 1.12 ? c1 : c2, Math.cos(a) * r, h, Math.sin(a) * r, 0, a, 0, 1, 1.35, 1); if (i % 2) k.put(new THREE.ConeGeometry(0.1, 0.26, 4), '#5d8a4c', Math.cos(a) * r, 0.53, Math.sin(a) * r); }
    k.block(3.2, 3.2, 0, 0, 0.9);
  });
  // Bàn cà phê ô che đỏ trắng
  for (const [x, z, s] of [[83.4, -89.6, 0], [87.2, -86.4, 1], [79.2, -92.2, 2]] as const) at(x, z, s, () => {
    k.cyl('#e9e4d8', 0.42, 0.42, 0.04, 0, 0.72, 0, 14); k.cyl('#8a9299', 0.03, 0.03, 2.5, 0, 0, 0, 6); k.cyl('#8a9299', 0.26, 0.28, 0.05, 0, 0, 0, 10);
    for (let i = 0; i < 8; i++) { const g = new THREE.BufferGeometry(), a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832, R = 1.35; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.62, 0, Math.sin(a) * R, 2.2, Math.cos(a) * R, Math.sin(b) * R, 2.2, Math.cos(b) * R, 0, 2.6, 0, Math.sin(b) * R, 2.18, Math.cos(b) * R, Math.sin(a) * R, 2.18, Math.cos(a) * R], 3)); g.computeVertexNormals(); k.put(g, i % 2 ? '#f6efe0' : '#d4432a'); }
    for (const e of [0, 2.2, 4.2]) { const cx = Math.sin(e) * 0.85, cz = Math.cos(e) * 0.85; k.box('#f1ece0', 0.42, 0.05, 0.42, cx, 0.43, cz, e); k.boxr('#f1ece0', 0.42, 0.4, 0.04, cx * 1.24, 0.72, cz * 1.24, 0, e, 0); for (const q of [-0.16, 0.16]) k.rod('#8a9299', 0.018, [cx + q, 0, cz + q * 0.6], [cx + q, 0.43, cz + q * 0.6], 4); }
    k.block(1.3, 1.3, 0, 0, 1);
  });
  // Mặt tiền: máy gacha, cờ dọc, bồn cây
  at(67.6, -125.9, 0, () => { for (let i = 0; i < 8; i++) { const x = (i % 4) * 0.56 - 0.84, y = i < 4 ? 0.12 : 0.78, c = ['#d4432a', '#f2c233', '#2f77c4', '#3f9a5f', '#f39ab8', '#7a5fc0', '#ef7f3a', '#59b7c9'][i]; k.box(c, 0.52, 0.62, 0.5, x, y, 0); k.lit('#f7f3e6', 0.44, 0.32, 0.03, x, y + 0.26, 0.25); for (let j = 0; j < 7; j++) k.ball(['#e2574c', '#f2b632', '#4ba06b', '#3c86c4', '#f39ab8'][(i + j) % 5], 0.055, x - 0.15 + (j % 4) * 0.1, y + 0.32 + Math.floor(j / 4) * 0.11, 0.27, 1, 1, 0.7, 0); k.cyl('#e9e4d8', 0.05, 0.05, 0.03, x + 0.1, y + 0.1, 0.25, 8); } k.block(2.3, 0.6, 0, 0, 1.5); k.lamp(0, 1.2, 0.5, 2.4); });
  T.banners(k, [28.5, 32, 35.5, 72.5, 76].map((x) => ({ x, y: Y, z: -125.2, ry: 0 })), { text: '東京タワー', bg: '#d4432a', h: 3.7, w: 0.66 });
  for (const x of [30.2, 37.6, 74.2, 78.6]) at(x, -126, 0, () => planter(k, 1.9, 0.7, '#f3a3ba'));
  // Cột cờ và thảm xếp hàng trước cửa
  for (const [x, c] of [[24, '#d4432a'], [27.4, '#f6efe0'], [76.6, '#f6efe0'], [80, '#d4432a']] as const) at(x, -100.5, 0, () => { k.cyl('#c9ccc8', 0.05, 0.07, 9, 0, 0, 0, 8); k.ball('#e0ad3d', 0.1, 0, 9.05, 0); k.boxr(c, 1.5, 0.95, 0.03, 0.8, 8.3, 0, 0, 0.12, -0.05); k.block(0.2, 0.2, 0, 0, 3); });
}

/** Người ngồi, đứng ngắm quanh quảng trường. */
export const PLAZA_PEOPLE: Stander[] = [
  { x: 43.5, z: -100, face: Math.PI, pose: 'look' }, { x: 44.4, z: -99.4, face: Math.PI - 0.3, pose: 'photo' }, { x: 60.6, z: -96, face: Math.PI + 0.2, pose: 'photo' }, { x: 61.6, z: -96.6, face: Math.PI + 0.5, pose: 'point' }, { x: 66.4, z: -104.5, face: Math.PI + 0.3, pose: 'look', yukata: true }, { x: 38, z: -108, face: 2.6, pose: 'photo' },
  { x: 26, z: -88.2, face: Math.PI, pose: 'stand' }, { x: 27.3, z: -87.8, face: Math.PI, pose: 'stand', yukata: true }, { x: 31.2, z: -88.6, face: Math.PI, pose: 'stand' }, { x: 18.4, z: -98.6, face: 2.2, pose: 'look' }, { x: 17.6, z: -99.6, face: 2, pose: 'photo' }, { x: 83.4, z: -90.5, face: 0, pose: 'sit', lift: 0.45 }, { x: 84.1, z: -89.1, face: -2.1, pose: 'sit', lift: 0.45 }, { x: 67.4, z: -124.8, face: Math.PI, pose: 'stand' }, { x: 84.6, z: -96.4, face: 2.4, pose: 'look' }, { x: 85.7, z: -96.9, face: 2.3, pose: 'photo' }, { x: 74.2, z: -82.4, face: Math.PI - 0.8, pose: 'stand' },
  { x: AXIS - 7.8, z: -79.2, face: 0, pose: 'sit', lift: 0.44 }, { x: 22.4, z: -79, face: 0, pose: 'sit', lift: 0.44 },
];
export const inPlaza = (x: number, z: number) => inRect({ x0: -6, x1: 110, z0: -128, z1: -74.4 }, x, z);
