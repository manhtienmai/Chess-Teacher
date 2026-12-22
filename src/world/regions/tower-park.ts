import * as THREE from 'three';
import { noise2, rng } from '../../core/math';
import { Water } from '../../render/water';
import { StreetKit, akachochin, planter, streetLamp } from '../city';
import type { Stander } from '../crowd';
import { FONT, Kit, shared } from '../kit';
import { Flora, inRect, type TreeSpot } from '../nature';
import * as P from '../props';
import type { TokyoTower } from '../landmarks/tokyo-tower';
import type { Sky } from '../sky';
import * as T from '../temple-kit';
import { DUSK_GRASS, type Glow } from './tower-ground';
import { APRON, AXIS, POND, RISE, STEPS, TOWER_AT, height, inCourt, inPit, onRoad, pathDist, pondDist, streamDist } from './tower-layout';
import type { Cloth } from './tower-life';
import { bench, boulder } from './tower-props';
import { aloftCrowns, greenery, hedges, shrubs, type GreenSpot, type HedgeRun } from './tower-trees';

const EASTW = -Math.PI / 2, WESTW = Math.PI / 2;

// ——— Cây ———
const row = (x: number, z0: number, z1: number, step: number, s: number, seed: number): TreeSpot[] => { const r = rng(seed), out: TreeSpot[] = []; for (let z = z0; z > z1; z -= step) out.push({ x: x + (r() - 0.5) * 0.9, z: z + (r() - 0.5) * 1.4, s: s * (0.92 + r() * 0.18) }); return out; };
/** Anh đào: hầm hoa dọc bãi cỏ, sân chùa, lối Địa Tạng, quanh ao, triền dốc và quảng trường. */
export const SAKURA: TreeSpot[] = [
  // Hai hàng của hầm hoa: tán chụm phía trên lối đi nhưng chừa một khe trời để thấy trọn ngọn tháp
  ...row(35.2, 142, 52, 8.2, 0.98, 1), ...row(46, 121, 56, 8.6, 1.04, 2),
  // Phía đông bãi cỏ
  { x: 57.8, z: 133.2, s: 1.15 }, { x: 68, z: 126, s: 1.35 }, { x: 72.5, z: 114, s: 1.2 }, { x: 70, z: 88, s: 1.4 }, { x: 76, z: 76, s: 1.25 }, { x: 69.5, z: 58, s: 1.3 }, { x: 74, z: 40, s: 1.35 }, { x: 68, z: 24, s: 1.15 }, { x: 95, z: 124, s: 1.3 }, { x: 97, z: 100, s: 1.25 }, { x: 95, z: 76, s: 1.35 }, { x: 98, z: 54, s: 1.2 }, { x: 93, z: 30, s: 1.3 }, { x: 80, z: 141, s: 1.1 },
  // Sân chùa
  { x: -22, z: 129, s: 1.25 }, { x: -33, z: 98, s: 1.2 }, { x: 28.6, z: 104, s: 1.15 }, { x: 28.6, z: 133, s: 1.2 }, { x: -36.5, z: 129, s: 1.2 }, { x: -8.4, z: 122.6, s: 1.25 },
  // Lối Địa Tạng
  { x: -42.6, z: 48, s: 1.15 }, { x: -42.9, z: 33, s: 1.2 }, { x: -42.9, z: 24, s: 1.1 }, { x: -42.8, z: 14.5, s: 1.2 }, { x: -42.4, z: 4, s: 1.15 }, { x: -29.4, z: 41, s: 1.1 }, { x: -27.6, z: 2, s: 1.15 }, { x: -41, z: -8, s: 1.2 },
  // Khu vườn sau chính điện và quanh ao
  { x: -12, z: 1, s: 1.25 }, { x: 3, z: -6, s: 1.3 }, { x: -20, z: -22, s: 1.2 }, { x: 4, z: -26, s: 1.25 }, { x: 24.5, z: 16, s: 1.15 }, { x: 34.4, z: 14.2, s: 1.05 }, { x: 12, z: 18, s: 1.05 }, { x: 66.5, z: 6, s: 1.2 }, { x: 72.5, z: -22, s: 1.25 }, { x: 27, z: -44, s: 1.1 }, { x: 10, z: -47, s: 1.15 }, { x: -8, z: -46, s: 1.2 }, { x: 66, z: -47, s: 1.1 }, { x: 80, z: -45, s: 1.2 }, { x: 94, z: -42, s: 1.25 }, { x: 88, z: 4, s: 1.3 }, { x: 95, z: -18, s: 1.25 }, { x: -28, z: -46, s: 1.15 }, { x: -39, z: -38, s: 1.2 }, { x: -40.5, z: -53, s: 1.15 },
  // Quảng trường và quanh chân tháp
  { x: -11.6, z: -83, s: 1.2 }, { x: 107, z: -84, s: 1.2 }, { x: 108, z: -101, s: 1.25 }, { x: 106.5, z: -118, s: 1.3 }, { x: -11.4, z: -119, s: 1.25 }, { x: 17, z: -133, s: 1.2 }, { x: 88, z: -134, s: 1.2 },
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

/** Cây phong trong khe Momiji: xanh non mùa xuân, điểm vài cây lá đỏ. */
const MAPLES: (TreeSpot & { red?: boolean })[] = [
  { x: -18.4, z: -104.6, s: 1.15 }, { x: -30.4, z: -103.6, s: 1.2, red: true }, { x: -20.2, z: -91, s: 1.2 }, { x: -31.2, z: -88.4, s: 1.05 }, { x: -15.4, z: -110.6, s: 1.25, red: true }, { x: -29.4, z: -117.6, s: 1.15 }, { x: -19.6, z: -122.4, s: 1.3 }, { x: -24, z: -83.6, s: 1.1, red: true }, { x: -39.6, z: -101.2, s: 1.25 }, { x: -40.4, z: -88, s: 1.1 }, { x: -34.8, z: -80.6, s: 1.05 }, { x: -36.4, z: -119.6, s: 1.3 },
];
/** Đèn dạo trong công viên. */
const LAMPS: [number, number][] = [[46.4, 144.5], [64, 143.6], [84.5, 126], [84.9, 104], [89.2, 82], [84.8, 58], [83.2, 36], [79.2, 14], [75, -8], [73, -27], [29.4, 21], [17.6, -10], [30.6, -38.4], [45, -42.4], [59, -42.2], [-9, 7.4], [12, -36.6], [-24.5, -27], [-32.6, -4], [-20, 14.4], [36.8, 32], [-14.6, -95.2], [-39.2, -84.6]];
const STRINGS = [37.6, 41.7] as const;
/** Mọi nguồn sáng hắt xuống cỏ và lối đi, vẽ vào bản đồ sáng của mặt đất. */
export const GLOWS: Glow[] = [
  ...LAMPS.map(([x, z]) => ({ x, z, r: 6.4 })), ...STRINGS.flatMap((x) => Array.from({ length: 34 }, (_, i) => ({ x, z: 136 - i * 2.8, r: 3.2, power: 0.3 }))),
  { x: 42.9, z: 13.9, r: 2.8, power: 0.7 }, { x: 47.7, z: 14.2, r: 2.8, power: 0.7 }, { x: 43.6, z: 10.2, r: 2.8, power: 0.7 }, { x: 32.4, z: -1.4, r: 4, power: 0.8 }, { x: 65, z: -27.5, r: 4, power: 0.8 }, { x: 49.1, z: -44.2, r: 3.4, power: 0.7 }, { x: 54.9, z: -44.2, r: 3.4, power: 0.7 }, { x: -21.2, z: -100.6, r: 4, power: 0.8 }, { x: -32, z: -112.4, r: 4, power: 0.8 }, { x: -29.6, z: -95.2, r: 3.6, power: 0.7 },
];

/** Cho búi cỏ, hoa dại đổi sắc lúc chạng vạng và sáng lên trong vũng đèn giống mặt đất. */
function duskGrass(m: THREE.Material, sky: Sky) {
  const base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}:co`;
  m.onBeforeCompile = (s, r) => { base(s, r); s.uniforms.uGlow = shared.glow; s.uniforms.uNightK = sky.colors.night; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow,uNightK;').replace('#include <color_fragment>', `#include <color_fragment>\n{ ${DUSK_GRASS} }`); };
}

export function planting(scene: THREE.Scene, sky: Sky, blocked: (x: number, z: number, pad: number) => boolean, lite: boolean): { posts: { x: number; z: number; r: number }[]; tufts: THREE.Group; trees: THREE.Object3D[]; /** Tán khối thay cho tán thẻ lá khi nhìn từ đài quan sát. */ aloft: (up: boolean) => void } {
  const posts: { x: number; z: number; r: number }[] = [], f = new Flora(height), tufts = new Flora(height), g = new Flora(height), r = rng(77);
  for (const m of [f.leafMaterial(1), f.leafMaterial(1.7)]) { litBlossom(m); const b = m.onBeforeCompile; m.onBeforeCompile = (s, q) => { s.uniforms.uGlow = shared.glow; b(s, q); }; }
  // Cây đứng xa mọi lối đi dùng bản ít lá
  const remote = (t: TreeSpot) => t.z < 62 && t.z > -60 && pathDist(t.x, t.z) > (lite ? 5 : 9) || (t.x < -8 && t.z > -74) || t.x > 104;
  const trees = lite ? SAKURA.filter((_, i) => i % 5 !== 4) : SAKURA;
  f.sakura(trees.filter((t) => !remote(t))); f.sakura(trees.filter(remote), { far: true }); f.weeping(WEEPING);
  for (const t of [...trees, ...WEEPING]) posts.push({ x: t.x, z: t.z, r: 0.42 * t.s });
  const pines: TreeSpot[] = [{ x: 27, z: 141.5, s: 1.35 }, { x: -29, z: 141, s: 1.4 }, { x: 25.6, z: -17, s: 1.05 }, { x: 60, z: -30.5, s: 1.1 }, { x: 70.6, z: -8, s: 1.0 }, { x: -24.5, z: 73, s: 1.15 }, { x: 27, z: 74, s: 1.15 }, { x: -38.6, z: -113, s: 1.1 }];
  // Long não và bạch quả khép kín rìa công viên, che chỗ giáp phố
  const green: GreenSpot[] = [...MAPLES.map((t): GreenSpot => ({ ...t, kind: 'maple', tint: t.red ? '#c4452f' : undefined })), ...pines.map((t): GreenSpot => ({ ...t, kind: 'pine' }))], taken: TreeSpot[] = [...SAKURA, ...WEEPING, ...pines, ...MAPLES], street: TreeSpot[] = [];
  const plant = (x: number, z: number, s: number, edge = 0.3) => { const t: GreenSpot = { x, z, s: r() < edge ? s * 0.95 : s * 0.8, kind: r() < edge ? 'ginkgo' : 'camphor' }; t.far = lite || t.z < -128 || t.x < -44 || t.x > 110 || t.x < 100 && remote(t); green.push(t); taken.push(t); };
  const spot = (x: number, z: number, s: number, gap: number, edge = 0.3) => { if (onRoad(x, z, 1.2) || pathDist(x, z) < 2 || pondDist(x, z) < 1.25 || streamDist(x, z) < 5 || taken.some((t) => Math.abs(t.x - x) < gap && Math.hypot(t.x - x, t.z - z) < gap) || blocked(x, z, 1.3)) return; plant(x, z, s, edge); };
  for (let i = 0; i < 200; i++) spot(103 + r() * 6, 146 - r() * 200, 1.25 + r() * 0.6, 4.9, 0.25);
  // Chừa đường nhìn từ hàng Địa Tạng tới tháp
  const sight = (x: number, z: number) => { const dx = AXIS + 36, dz = TOWER_AT.z - 36, l = Math.hypot(dx, dz); return Math.abs((x + 36) * dz - (z - 36) * dx) / l < 13 + (36 - z) * 0.08; };
  for (let i = 0; i < 240; i++) { const x = -24 + r() * 52, z = 26 - r() * 72; if (!sight(x, z)) spot(x, z, 1.2 + r() * 0.6, 7.5, 0.15); }
  for (let i = 0; i < 190; i++) { const x = -44 + r() * 154, z = -138 - r() * 84; if (Math.hypot(x - TOWER_AT.x, z - TOWER_AT.z) > 72 || z < -205) spot(x, z, 1.4 + r() * 0.8, 6, 0.2); }
  for (let i = 0; i < 60; i++) spot(-43.5 + r() * 34, -78 - r() * 130, 1.4 + r() * 0.7, 6.5, 0.15);
  for (let i = 0; i < 70; i++) spot(-58 + r() * 11.5, -77 - r() * 57, 1.35 + r() * 0.5, 4.8, 0.25);
  for (let i = 0; i < 60; i++) spot(113.5 + r() * 24, -79 - r() * 54, 1.35 + r() * 0.5, 5.2, 0.2);
  for (let i = 0; i < 40; i++) spot(-43.4 + r() * 2, 140 - r() * 80, 1.2 + r() * 0.5, 5, 0);
  // Hàng cây bên kia hai con đường hông: phía tây khép kín, phía đông để hở vài chỗ cho thấy phố
  for (let z = 176, i = 0; z > -66; z -= 9.4, i++) if (i % 3 === 1) street.push({ x: -61.8, z, s: 1.3 }); else plant(-61.8, z, 1.4, 0.6);
  for (let z = 176, i = 0; z > -66; z -= 9.8, i++) if (i % 7 !== 4) { if (i % 2) street.push({ x: 127.2, z, s: 1.15 + r() * 0.2 }); else plant(127.2, z, 1.35, 1); }
  f.sakura(street, { far: true });
  greenery(g, green, sky); for (const t of green) posts.push({ x: t.x, z: t.z, r: t.kind === 'maple' ? 0.24 * t.s : 0.36 * t.s });
  // Bụi đỗ quyên trên triền dốc, dưới gốc cây, quanh ao và bờ suối
  const bush: TreeSpot[] = [];
  for (let i = 0; i < 1500 && bush.length < (lite ? 90 : 210); i++) {
    const kind = i % 4, bank = kind === 0, glen = kind === 1 && i % 8 === 1, x = glen ? -44 + r() * 36 : bank ? -34 + r() * 140 : -42 + r() * 150, z = glen ? -77 - r() * 50 : bank ? -46 - r() * 8 : 146 - r() * 190;
    const d = pathDist(x, z), p = pondDist(x, z), q = streamDist(x, z); if (onRoad(x, z, 0.8) || blocked(x, z, 1.35) || d < 0.7 || p < 1.12 || q < 3.2 || inPit(x, z, 1) || Math.abs(x - STEPS.x) < STEPS.w / 2 + 0.8 && z < -42 && z > -56) continue;
    if (!bank && !glen && d > 2.2 && p > 1.35 && !(x > 100)) continue; if (inCourt(x, z) && x > -30) continue; if (x > 44 && x < 64 && z > 6 || Math.hypot(x - 42, z - 2) < 9 || Math.hypot(x - 39, z - 18) < 7) continue;
    bush.push({ x, z, s: 0.85 + r() * 0.7, tint: (bank || glen) && noise2(x * 0.12, 3) > 0.45 ? ['#ee7fa6', '#e8628f', '#f6a6c1'][i % 3] : undefined });
  }
  shrubs(g, bush.filter((t) => !inRect(APRON, t.x, t.z, 0.8)), sky);
  const bare = (x: number, z: number) => inCourt(x, z) || inRect(APRON, x, z, 0.1) || x < -36.9 && z > 5 && z < 42 || x > 44.5 && x < 59.5 && z < -54 && z > -62 || pathDist(x, z) < 0.15 || pondDist(x, z) < 1.12 || streamDist(x, z) < 2.6 || onRoad(x, z, 0.1) || blocked(x, z, 0.1) || inPit(x, z, 0.6) || Math.abs(x - STEPS.x) < STEPS.w / 2 + 0.3 && z < STEPS.z0 && z > STEPS.z1, q = lite ? 0.5 : 1;
  tufts.meadow(4600 * q, { x0: 34, x1: 109, z0: -61, z1: 150 }, bare, { flowers: 0.3 }); tufts.meadow(1300 * q, { x0: -44, x1: 34, z0: -61, z1: 62 }, bare, { flowers: 0.24 }); tufts.meadow(900 * q, { x0: -44, x1: -8, z0: -128, z1: -76 }, bare, { flowers: 0.2 });
  // Dải hoa thấp ven lối đi
  tufts.meadow(1500 * q, { x0: -36, x1: 92, z0: -44, z1: 146 }, (x, z) => pathDist(x, z) > 1.5 || bare(x, z), { flowers: 0.95 });
  tufts.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !m.userData.co) { m.userData.co = true; duskGrass(m, sky); } });
  scene.add(f.group, g.group, tufts.group, hedges([{ from: [110, 150], to: [110, -60.8] }, { from: [-44.5, -35], to: [-44.5, -60.8] }], height, sky));
  const pink = new THREE.MeshLambertMaterial({ vertexColors: true, color: '#ffeaee' }), leaf = new THREE.MeshLambertMaterial({ vertexColors: true, color: '#d9dccb' }); litBlossom(pink); const lit = pink.onBeforeCompile; pink.onBeforeCompile = (s, q) => { s.uniforms.uGlow = shared.glow; lit(s, q); };
  const far = [aloftCrowns(f, pink), aloftCrowns(g, leaf)], crowns = new THREE.Group(); for (const q of far) crowns.add(...q.solid); scene.add(crowns);
  return { posts, tufts: tufts.group, trees: [...f.group.children, ...g.group.children], aloft: (up) => { crowns.visible = up; for (const q of far) for (const o of q.cards) o.visible = !up; } };
}

// ——— Ao ———
/** Hai mặt nước trùng chỗ: mặt soi bóng thật khi đứng gần, mặt rẻ khi nhìn từ xa hay từ đài quan sát. */
export function pond(sky: Sky): { near: Water; far: Water } {
  const s = new THREE.Shape(); const n = 72;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, R = 1.07 * (1 + 0.09 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2)), x = Math.cos(a) * R * POND.rx, y = -Math.sin(a) * R * POND.rz; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  const make = (mirror: number) => { const w = new Water(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), sky.colors, { deep: '#2c6670', alpha: 0.62, ripple: 0.24, mirror, scale: 0.62, petals: 0.13, flow: [0.05, 0.02] }); w.position.set(POND.x, POND.level, POND.z); return w; };
  const near = make(0.94), far = make(0); near.name = 'ao';
  // Từ trên cao: không soi bóng thật, nhưng vẫn mang màu trời thay vì một đĩa xanh két
  const u = far.material.uniforms; (u.uDeep.value as THREE.Color).set('#4a6470'); u.uMirror.value = 1.9; u.uRipple.value = 0.5;
  return { near, far };
}
/**
 * Bóng nước vẽ sẵn cho mức đồ hoạ Nhẹ, khi mặt ao không soi được cảnh thật: thân dưới của tháp và hàng cây bờ bắc lật ngược, phủ lên mặt nước.
 * Độ sâu tính tại chỗ tia nhìn chạm mặt ao, nên bờ đá, cỏ và người vẫn che đúng phần bóng phía sau.
 */
export function paintedPond(tower: TokyoTower, trees: THREE.Object3D[]): THREE.Group {
  const group = new THREE.Group(), made = new Map<THREE.Material, THREE.Material>(); group.name = 'bong-nuoc'; group.visible = false; group.position.y = 2 * POND.level; group.scale.y = -1;
  const wet = (m: THREE.MeshLambertMaterial) => {
    if (made.has(m)) return made.get(m)!;
    const w = new THREE.MeshLambertMaterial({ vertexColors: true, map: m.map, alphaTest: m.alphaTest, side: m.side, fog: m.fog, transparent: true, depthWrite: false }), base = m.onBeforeCompile.bind(m), key = `bong:${m.customProgramCacheKey()}`;
    made.set(m, w); w.userData.keep = true; w.customProgramCacheKey = () => key;
    w.onBeforeCompile = (s, r) => {
      base(s, r); s.uniforms.uClock = shared.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPond; uniform float uClock;')
        .replace('#include <normal_vertex>', 'vec3 upright = inverseTransformDirection(transformedNormal, viewMatrix); upright.y = -upright.y; transformedNormal = (viewMatrix * vec4(upright, 0.)).xyz; // ánh sáng của vật thật, không phải của vật lộn ngược\n#include <normal_vertex>')
        .replace('#include <project_vertex>', `
        vec4 pondP = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          pondP = instanceMatrix * pondP;
        #endif
        pondP = modelMatrix * pondP; pondP.x += (sin(pondP.y * .23 + uClock * 1.1) + .6 * sin(pondP.y * .61 - uClock * 1.7)) * .004 * distance(cameraPosition, pondP.xyz);
        vPond = pondP.xyz; vec4 mvPosition = viewMatrix * pondP; gl_Position = projectionMatrix * mvPosition;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vPond; uniform mat4 projectionMatrix; uniform float uClock;
        float rh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float rn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x),f.y); }`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float rise=cameraPosition.y-(${POND.level.toFixed(2)}); vec3 hit=mix(cameraPosition,vPond,clamp(rise/max(cameraPosition.y-vPond.y,.01),0.,1.)); vec4 hitP=projectionMatrix*viewMatrix*vec4(hit,1.); gl_FragDepth=clamp(hitP.z/hitP.w*.5+.5,0.,1.);
        float wave=rn(hit.xz*vec2(1.3,4.2)+uClock*vec2(.2,.5))*.6+rn(hit.xz*vec2(3.1,9.)-uClock*.4)*.4;
        gl_FragColor.a=mix(.5,.92,pow(1.-max(normalize(cameraPosition-hit).y,0.),3.))*mix(.68,1.,smoothstep(.25,.6,wave));`);
    };
    return w;
  };
  for (const o of tower.steel.slice(0, 2)) { const m = new THREE.Mesh(o.geometry, wet(o.material as THREE.MeshLambertMaterial)); m.position.set(TOWER_AT.x, TOWER_AT.y, TOWER_AT.z); m.renderOrder = 3; group.add(m); }
  // Chỉ những cây mà mặt ao thật sự soi tới
  const kinds = new Map<THREE.BufferGeometry, { m: THREE.MeshLambertMaterial; at: THREE.Matrix4[]; tint: THREE.Color[] }>();
  for (const o of trees) if (o instanceof THREE.InstancedMesh) for (let i = 0; i < o.count; i++) {
    const at = new THREE.Matrix4(); o.getMatrixAt(i, at); const x = at.elements[12], z = at.elements[14]; if (z > -8 || z < -60 || Math.abs(x - POND.x) > 44) continue;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (o.geometry.boundingBox!.max.y < 2) break; // bụi thấp
    const k = kinds.get(o.geometry) ?? kinds.set(o.geometry, { m: o.material as THREE.MeshLambertMaterial, at: [], tint: [] }).get(o.geometry)!; k.at.push(at); if (o.instanceColor) { const c = new THREE.Color(); o.getColorAt(i, c); k.tint.push(c); }
  }
  for (const [g, k] of kinds) { const m = new THREE.InstancedMesh(g, wet(k.m), k.at.length); k.at.forEach((q, i) => m.setMatrixAt(i, q)); k.tint.forEach((c, i) => m.setColorAt(i, c)); m.computeBoundingSphere(); m.renderOrder = 4; group.add(m); }
  return group;
}
/** Đá xếp quanh bờ, đèn đá tuyết, hoa diên vĩ. */
function pondEdge(k: Kit) {
  const r = rng(91), n = 78;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.03, R = (1.07 + r() * 0.05) * (1 + 0.09 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2)), x = POND.x + Math.cos(a) * R * POND.rx, z = POND.z + Math.sin(a) * R * POND.rz, s = 0.42 + r() * 0.5;
    if (Math.abs(x - 45) < 4 && z > -4) continue; // chừa chỗ cúi sát mặt nước ngắm bóng tháp
    boulder(k, x, POND.level + 0.1 + r() * 0.12, z, s * 1.12, i, { flat: 0.62, moss: 0.55 });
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

/** Đèn dạo; vũng sáng dưới chân do mặt đất tự vẽ (GLOWS) nên không bị cắt ngang khi đất gợn. */
function lampPost(k: StreetKit, x: number, y: number, z: number, color: string) {
  const pool = k.pool; k.pool = () => {}; k.at(x, y, z, 0, () => streetLamp(k, 'post', color)); k.pool = pool;
}

export function park(k: StreetKit): Stander[] {
  // Bia đá tên công viên ở lối vào
  k.at(50, 0, 148.6, 0.06, () => {
    boulder(k, 0.35, 0.3, -0.5, 1.45, 5, { flat: 0.66, moss: 0.6 }); boulder(k, -1.35, 0.16, -0.35, 0.72, 8, { flat: 0.7, moss: 0.7 }); k.box('#a39e92', 2.5, 0.86, 0.3, 0, 0.35, 0.42);
    k.label({ key: 'shibakoen', res: 240, glow: 0.18, draw: (c, W, H) => { c.fillStyle = '#a39e92'; c.fillRect(0, 0, W, H); c.fillStyle = '#2f2c28'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.56}px ${FONT.body}`; c.fillText('芝 公 園', W / 2, H * 0.4); c.font = `600 ${H * 0.17}px ${FONT.body}`; c.fillText('Shiba Park', W / 2, H * 0.83); } }, 2.3, 0.76, 0, 0.78, 0.585);
    k.block(4.2, 2.6, 0, -0.35, 1.4);
  });
  STRINGS.forEach((x, i) => festival(k, x, 137.5, 39, i * 2));
  for (const [x, z] of LAMPS) lampPost(k, x, height(x, z), z, '#4b5450');
  const seat = (x: number, z: number, ry: number) => k.at(x, height(x, z), z, ry, () => bench(k));
  seat(43.3, 108.4, EASTW); seat(43.3, 82.6, EASTW); seat(43.3, 65.4, EASTW); seat(83.6, 116, EASTW); seat(83.6, 70, EASTW); seat(26.8, 8.6, WESTW + 0.6); seat(48, -39.2, Math.PI); seat(36, 5.6, Math.PI - 0.2); seat(-32.3, 28, EASTW); seat(80.6, 26, EASTW);
  const people = [
    ...hanami(k, 58.6, 118.2, '#3f7fb8', 3, 1), ...hanami(k, 66.2, 99.6, '#d8573f', 3, 2), ...hanami(k, 76.4, 93.4, '#3f7fb8', 3, 3), ...hanami(k, 66.6, 71.5, '#5a9a68', 3, 4), ...hanami(k, 67, 44.8, '#e0a03a', 3, 6), ...hanami(k, 45.4, 12.2, '#d8573f', 3, 8),
  ];
  // Đèn giấy đặt trên cỏ quanh tấm bạt bên ao
  for (const [x, z] of [[42.9, 13.9], [47.7, 14.2], [43.6, 10.2]] as const) k.at(x, height(x, z), z, x, () => { for (const a of [-0.13, 0.13]) for (const b of [-0.13, 0.13]) k.box('#3a2a24', 0.03, 0.62, 0.03, a, 0, b); k.lit('#ffe3b4', 0.24, 0.42, 0.24, 0, 0.13, 0); k.box('#3a2a24', 0.32, 0.03, 0.32, 0, 0.58, 0); k.lamp(0, 0.36, 0, 1.5); });
  // Biển nhỏ lễ hội hoa
  k.at(47.4, 0, 142.6, 0.2, () => { for (const e of [-0.7, 0.7]) k.box('#6d4b38', 0.1, 2.3, 0.1, e); k.box('#6d4b38', 1.7, 0.08, 0.16, 0, 2.3); k.label({ text: 'さくら祭り', sub: '夜桜ライトアップ', bg: '#f8d9e1', fg: '#b3355c', glow: 0.7, size: 0.5 }, 1.5, 0.8, 0, 1.72, 0.03); k.label({ text: 'さくら祭り', bg: '#f8d9e1', fg: '#b3355c', glow: 0.7, size: 0.5 }, 1.5, 0.8, 0, 1.72, -0.03, Math.PI); k.block(1.6, 0.2, 0, 0, 2); });
  return people;
}

export function parkStone(k: Kit): { stair: T.Stair } {
  pondEdge(k); k.block(0.8, 211, 110, 44.6, 1.1); k.block(0.8, 26, -44.5, -48, 3.2);
  k.at(32.4, height(32.4, -1.4), -1.4, 0, () => T.stoneLantern(k, 'yukimi', { s: 1.25, pool: false })); k.at(65, height(65, -27.5), -27.5, 0, () => T.stoneLantern(k, 'yukimi', { s: 1.1, seed: 4, pool: false }));
  const slope = (_x: number, z: number) => (RISE * (STEPS.z0 - z)) / (STEPS.z0 - STEPS.z1);
  // Lớp đá sẫm lót dưới bậc: khe giữa các phiến không để lọt cỏ xanh
  const run = STEPS.z0 - STEPS.z1, lean = Math.atan(RISE / run); k.boxr('#6f695f', STEPS.w, 0.1, run / Math.cos(lean), STEPS.x, RISE / 2 - 0.09, (STEPS.z0 + STEPS.z1) / 2, lean);
  const stair = T.stoneStair(k, { from: [STEPS.x, STEPS.z0], to: [STEPS.x, STEPS.z1], height: slope, w: STEPS.w, rail: 'sides', railColor: '#c9ccc8', moss: 0.35 });
  for (const e of [-1, 1]) k.at(STEPS.x + e * (STEPS.w / 2 + 0.9), 0, STEPS.z0 + 1.2, 0, () => T.stoneLantern(k, 'tachi', { seed: 5 + e, s: 0.95 }));
  const { x0, x1, z0, z1 } = APRON; k.box('#aaa396', x1 - x0 + 0.22, 0.1, 0.22, AXIS, -0.02, z1); for (const x of [x0, x1]) k.box('#aaa396', 0.22, 0.12, z1 - z0, x, -0.02, (z0 + z1) / 2);
  return { stair };
}

// ——— Quảng trường dưới chân tháp ———
/** Bồn cây viền quảng trường; phía tây chừa lối sang khe phong. */
export const PLAZA_HEDGES: HedgeRun[] = [{ from: [3.5, -128.6], to: [21.5, -128.6] }, { from: [82.5, -128.6], to: [100.5, -128.6] }, { from: [-6, -74.4], to: [-6, -95.9] }, { from: [-6, -100.1], to: [-6, -128] }, { from: [110.2, -74], to: [110.2, -128] }].map((h) => ({ ...h, h: 0.86, w: 0.98 }) as HedgeRun);
const POLES = [[24, 1], [27.4, 0], [76.6, 2], [80, 1]] as const, POLE_Z = -100.5;
/** Cờ trước cửa tháp: quốc kỳ, cờ tháp 333 m và cờ lễ hội hoa, cùng bay một chiều gió với đàn cá. */
export const FLAGS: Cloth[] = POLES.map(([x, cell], i) => ({ at: [x + 0.08, TOWER_AT.y + 8.9, POLE_Z], dir: [1, -0.22], w: 2.25, h: 1.45, cell, kind: 'flag', seed: i * 1.7 }));
/** Dãy quầy ăn vặt, mặt quầy quay ra quảng trường. */
export const STALLS = [[26.6, -91.4, 'sweets'], [30.9, -91.8, 'charms'], [22.3, -91, 'dango'], [18, -90.6, 'senbei']] as const;
export function plaza(k: StreetKit) {
  const Y = TOWER_AT.y + 0.03, at = (x: number, z: number, ry: number, fn: () => void) => k.at(x, Y, z, ry, fn);
  for (const { from: [ax, az], to: [bx, bz] } of PLAZA_HEDGES) { const len = Math.hypot(bx - ax, bz - az), ry = Math.abs(bz - az) > 1 ? WESTW : 0; at((ax + bx) / 2, (az + bz) / 2, ry, () => { k.box('#a59d8f', len, 0.34, 1.3); k.box('#6b5a48', len - 0.16, 0.04, 1.14, 0, 0.32); k.block(len, 1.4, 0, 0, 1.4); }); }
  // Bến taxi
  at(75, -76.2, 0, () => {
    k.cyl('#8a9299', 0.05, 0.06, 2.7, -8.6, 0, 0, 8); k.box('#1d2747', 0.76, 0.76, 0.08, -8.6, 1.9, 0); k.label({ text: 'タクシー\nのりば', bg: '#1d2747', fg: '#ffd23c', glow: 0.9, size: 0.4, font: 'body' }, 0.7, 0.7, -8.6, 2.28, 0.05); k.label({ text: 'TAXI', bg: '#1d2747', fg: '#ffd23c', glow: 0.9, size: 0.5 }, 0.7, 0.7, -8.6, 2.28, -0.05, Math.PI); k.block(0.2, 0.2, -8.6, 0, 1.6);
  });
  // Dãy quầy ăn vặt và bảng số đo của tháp
  for (const [x, z, kind] of STALLS) at(x, z, 0, () => T.stall(k, kind));
  at(73.5, -84.5, EASTW * 0.5, () => {
    for (const e of [-1.2, 1.2]) k.box('#c43f2b', 0.14, 2.6, 0.14, e); k.box('#c43f2b', 2.6, 0.14, 0.18, 0, 2.6); k.box('#f6efe0', 2.3, 1.75, 0.08, 0, 0.75);
    k.label({ key: 'thongso', res: 260, glow: 0.65, draw: (c, W, H) => {
      c.fillStyle = '#f6efe0'; c.fillRect(0, 0, W, H); c.fillStyle = '#d4432a'; c.fillRect(0, 0, W, H * 0.17); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.1}px ${FONT.body}`; c.fillText('東京タワー', W / 2, H * 0.09);
      const x = W * 0.24, b = H * 0.93, u = (H * 0.7) / 333; c.fillStyle = '#d4432a'; c.beginPath(); c.moveTo(x - 40 * u * 1.2, b); for (const [w, h] of [[26, 40], [13, 90], [11, 125]]) c.lineTo(x - w * u * 1.2, b - h * u); c.lineTo(x - 2.5 * u, b - 250 * u); c.lineTo(x, b - 333 * u); c.lineTo(x + 2.5 * u, b - 250 * u); for (const [w, h] of [[11, 125], [13, 90], [26, 40]]) c.lineTo(x + w * u * 1.2, b - h * u); c.lineTo(x + 40 * u * 1.2, b); c.fill(); c.fillStyle = '#f6efe0'; c.beginPath(); c.ellipse(x, b, 26 * u, 34 * u, 0, Math.PI, 0); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(x - 17 * u, b - 136 * u, 34 * u, 12 * u); c.fillRect(x - 6 * u, b - 230 * u, 12 * u, 8 * u);
      c.textAlign = 'left'; c.fillStyle = '#2b2622'; ([['333 m', 333, 'てっぺん'], ['250 m', 224, 'トップデッキ'], ['150 m', 125, 'メインデッキ']] as const).forEach(([a, h, t]) => { const y = Math.max(b - h * u, H * 0.27); c.strokeStyle = '#8a7f72'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 14 * u, y); c.lineTo(W * 0.44, y); c.stroke(); c.font = `800 ${H * 0.095}px ${FONT.body}`; c.fillText(a, W * 0.47, y - H * 0.015); c.font = `700 ${H * 0.05}px ${FONT.body}`; c.fillText(t, W * 0.475, y + H * 0.07); });
    } }, 2.2, 1.66, 0, 1.63, 0.05); k.block(1.7, 1.7, 0, 0, 2.6);
  });
  for (const [x, z, ry] of [[18, -78.4, 0], [40, -78.4, 0], [64, -78.4, 0], [97, -78.4, 0]] as const) at(x, z, ry, () => planter(k, 3, 0.8, x % 4 ? '#e8628f' : '#f3a3ba'));
  for (const [x, z, ry] of [[22, -79, 0], [44.5, -79, Math.PI], [12.4, -92, WESTW], [90, -92, EASTW]] as const) at(x, z, ry, () => bench(k));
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
  // Cột cờ
  for (const [x] of POLES) at(x, POLE_Z, 0, () => { k.cyl('#a59d8f', 0.42, 0.48, 0.3, 0, 0, 0, 10); k.cyl('#d4d8d6', 0.045, 0.075, 9.1, 0, 0.2, 0, 8); k.ball('#e0ad3d', 0.11, 0, 9.4, 0); k.block(0.7, 0.7, 0, 0, 3); });
}

/** Người ngồi, đứng ngắm quanh quảng trường. */
export const PLAZA_PEOPLE: Stander[] = [
  { x: 43.5, z: -100, face: Math.PI, pose: 'look' }, { x: 44.4, z: -99.4, face: Math.PI - 0.3, pose: 'photo' }, { x: 60.6, z: -96, face: Math.PI + 0.2, pose: 'photo' }, { x: 61.6, z: -96.6, face: Math.PI + 0.5, pose: 'point' }, { x: 66.4, z: -104.5, face: Math.PI + 0.3, pose: 'look', yukata: true }, { x: 38, z: -108, face: 2.6, pose: 'photo' },
  { x: 26, z: -88.2, face: Math.PI, pose: 'stand' }, { x: 27.3, z: -87.8, face: Math.PI, pose: 'stand', yukata: true }, { x: 31.2, z: -88.6, face: Math.PI, pose: 'stand' }, { x: 18.4, z: -98.6, face: 2.2, pose: 'look' }, { x: 17.6, z: -99.6, face: 2, pose: 'photo' }, { x: 83.4, z: -90.5, face: 0, pose: 'sit', lift: 0.45 }, { x: 84.1, z: -89.1, face: -2.1, pose: 'sit', lift: 0.45 }, { x: 67.4, z: -124.8, face: Math.PI, pose: 'stand' }, { x: 84.6, z: -96.4, face: 2.4, pose: 'look' }, { x: 85.7, z: -96.9, face: 2.3, pose: 'photo' }, { x: 74.2, z: -82.4, face: Math.PI - 0.8, pose: 'stand' },
  { x: AXIS - 7.8, z: -79.2, face: 0, pose: 'sit', lift: 0.44 }, { x: 22.4, z: -79, face: 0, pose: 'sit', lift: 0.44 },
];
export const inPlaza = (x: number, z: number) => inRect({ x0: -6, x1: 110, z0: -128, z1: -74.4 }, x, z);
