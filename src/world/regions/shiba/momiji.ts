import * as THREE from 'three';
import { rng } from '../../../core/math';
import { along, offset, resample, type XZ } from '../../../core/path';
import { noMirror, Water } from '../../../render/water';
import { StreetKit, streetLamp } from '../../city';
import type { Sky } from '../../sky';
import { barrier, type Height } from '../../street';
import * as T from '../../temple-kit';
import { bench, boulder } from '../tower-props';
import { brook, cascade } from './brook';
import { BROOK, SLAB, WELL, bare, height } from './layout';
import { ways } from './map';
import type { Parts } from './parts';
import { apron, stairwell } from './stairwell';
import type { Yard } from './yards';

const { pond: POND, basins: BASINS, stream: STREAM } = BROOK;
/** Sân bê tông quanh miệng hố thang bãi xe ngầm. */
export const MOMIJI_YARDS: Yard[] = apron(WELL, 4.4, '#b6b0a4');

/** Điện Quan Âm Như Ý Luân trên mép vách, cạnh chân tháp: miếu gỗ nhỏ mái đồng, hộp công đức, đèn đá. */
function kannon(k: StreetKit, ground: Height) {
  const x = -71.8, z = -37, rot = (43.9 * Math.PI) / 180, y = Math.max(ground(x, z), height(x - 1.5, z), height(x + 1.5, z)), wood = '#7a4f36', dark = '#553526';
  k.at(x, y, z, rot + Math.PI / 2, () => {
    k.box('#a09a8d', 4.6, 0.9, 4.8, 0, -0.6, 0); k.box('#b2ab9d', 2, 0.16, 0.6, 0, 0, 2.65); k.box(dark, 3.5, 0.16, 3.8, 0, 0.42, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(wood, 0.2, 2.7, 0.2, a * 1.5, 0.3, b * 1.6); for (const a of [-0.62, 0.62]) k.box(wood, 0.13, 2.4, 0.13, a, 0.5, 1.6);
    k.box('#e9dfc9', 2.9, 2.2, 0.08, 0, 0.6, -1.6); for (const e of [-1, 1]) { k.box('#e9dfc9', 0.08, 2.2, 3.1, e * 1.5, 0.6, 0); k.box(wood, 0.12, 0.14, 3.3, e * 1.5, 1.5, 0); k.box(wood, 0.12, 0.18, 3.4, e * 1.5, 2.72, 0); }
    for (const e of [-1, 1]) { k.box('#e9dfc9', 0.76, 2.2, 0.07, e * 1.06, 0.6, 1.58); for (let i = 0; i < 5; i++) k.box(wood, 0.035, 1.5, 0.1, e * 1.06 - 0.3 + i * 0.15, 0.9, 1.6); }
    k.lit('#ffcf8a', 1.05, 1.7, 0.04, 0, 0.7, -0.2); k.box('#c9a24a', 0.5, 0.95, 0.3, 0, 0.9, 0.1); k.ball('#d8b25a', 0.17, 0, 2, 0.1, 1, 1.15, 1, 1); for (const e of [-1, 0, 1]) k.box(wood, 0.05, 2.1, 0.06, e * 0.42, 0.55, 1.6);
    k.box(wood, 3.4, 0.22, 0.2, 0, 2.68, 1.62); k.box('#2f2620', 1.5, 0.42, 0.07, 0, 2.36, 1.74); k.label({ text: '如意輪観音', bg: '#2f2620', fg: '#e8c878', glow: 0.25, size: 0.66 }, 1.42, 0.36, 0, 2.57, 1.785);
    T.irimoya(k, { w: 5.4, d: 5.6, y: 3.05, h: 1.75, kind: 'skirt', run: 2.7, body: { w: 3.2, d: 3.4 }, reach: 0.5 }); k.box('#b08d3c', 0.42, 0.24, 0.42, 0, 4.72, 0); k.ball('#d8b25a', 0.2, 0, 5.1, 0, 1, 1.2, 1, 1);
    k.box(dark, 1.15, 0.6, 0.6, 0, 0, 2.95); for (let i = 0; i < 6; i++) k.box('#a8744a', 0.07, 0.04, 0.52, -0.44 + i * 0.175, 0.6, 2.95); k.rod('#d8432c', 0.045, [0, 2.6, 2.1], [0, 1.2, 2.25], 6); k.ball('#d8b25a', 0.14, 0, 2.55, 2.08, 1, 1, 1, 1);
    k.at(-1.85, 0, 2.9, 0, () => T.stoneLantern(k, 'kasuga', { s: 0.8, seed: 3 })); k.at(1.85, 0, 2.9, 0, () => T.stoneLantern(k, 'kasuga', { s: 0.8, seed: 6 })); k.lamp(0, 1.8, 1.2, 3); k.pool(0, 3.4, 3, '#ffb566', 0.4); k.block(3.6, 3.9, 0, 0, 4); k.block(1.2, 0.6, 0, 2.95, 0.8);
  });
  return { x, z, rot: 43.9, top: y + 4.7 };
}

/** Khe Momiji: hồ, suối, thác ba bậc, đá, cầu phiến, lối mòn, miếu Quan Âm và cầu thang bãi xe ngầm. */
export function momiji(sky: Sky, parts: Parts, ground: Height, lite: boolean) {
  const k = new StreetKit(), group = new THREE.Group(), r = rng(47); k.oriented = true; group.name = 'momiji';
  const stone = (x: number, y: number, z: number, s: number, seed: number, moss = 0.6, flat?: number, reach = 130) => boulder(parts.at(x, z, reach).k, x, y, z, s, seed, { moss, flat });
  const path = ways.filter((w) => w.pts.some(([x, z]) => x > -142 && x < -66 && z > -100 && z < 60)), onPath = (x: number, z: number, pad: number) => path.some((w) => along(w.pts, x, z).d < (w.width || 2) / 2 + pad);
  // Hồ: đá xếp quanh bờ, chặn bước chân
  const ring = resample([...POND.pts, POND.pts[0]], 1.15), mouth: XZ = [STREAM[4][0], STREAM[4][2]];
  ring.slice(1).forEach(([x, z], i) => { if (Math.hypot(x - mouth[0], z - mouth[1]) < 1.3) return; const s = 0.36 + r() * 0.4 + (i % 7 === 0 ? 0.35 : 0); stone(x, POND.y + 0.06 + r() * 0.1, z, s, i, 0.35 + r() * 0.5); });
  barrier(parts.at(-112, -27, 130).k, [...POND.pts, POND.pts[0]], 0.7, 0.6, () => POND.y, 2.4);
  for (const [x, z, s] of [[-113.6, -30.6, 0.75], [-114.4, -29.7, 0.45], [-111.2, -22.4, 0.5]]) stone(x, POND.y - 0.1, z, s, 4, 0.55, 0.6);
  // Suối
  const line = STREAM.map(([x, , z]): XZ => [x, z]), level = (x: number) => STREAM[0][1] + ((STREAM[4][1] - STREAM[0][1]) * (STREAM[0][0] - x)) / (STREAM[0][0] - STREAM[4][0]);
  for (const e of [-1, 1]) resample(offset(line, e * 1.32), 0.85).forEach(([x, z], i) => { if (Math.abs(x - SLAB.x) > SLAB.w / 2 + 0.25) stone(x, level(x) + 0.08 + r() * 0.1, z, 0.3 + r() * 0.34, i * 3 + e + 1, 0.4 + r() * 0.4); });
  { const { k: q } = parts.at(-104, -27, 130); for (const part of [line.slice(0, 3).map(([x, z], i): XZ => (i === 2 ? [x - 0.35, z] : [x, z])), [[-105.9, -27.6], line[4]] as XZ[]]) barrier(q, part, 2.2, 0.6, (x) => level(x), 1.6); barrier(q, [[-99, -28.4], [-91, -28.2]], 5, 0.7, () => BASINS[0].y, 3); }
  // Thác ba bậc: đá kè sau và hai bên từng gờ
  const lips = [[-81.4, 16.2, -27.3, 1.3], [-85.7, 12.9, -27.8, 1.7], [-90.3, 9.4, -28.1, 2.1]] as const;
  for (const [i, [x, y, z, w]] of lips.entries()) {
    const drop = i < 2 ? y - lips[i + 1][1] : y - BASINS[0].y;
    for (const e of [-1, 1]) for (const [dx, dy, dz, s] of [[0.5, 0.1, 0.95, 1.05], [-0.35, -0.4, 1.35, 0.9], [-0.9, -0.62, 1.9, 1.15], [0.9, 0.35, 2, 1.2], [-1.2, -0.95, 1.35, 0.7]]) stone(x + dx, y + dy * drop, z + e * (w / 2 - 0.4 + dz * 0.85), s * (0.85 + r() * 0.25), i * 11 + Math.round(dz * 5) + e, 0.35 + r() * 0.35, 0.85, 180);
    for (const [dy, s] of [[0.28, 0.85], [0.62, 1.0], [0.9, 0.9]]) stone(x + 0.55 + dy * 0.1, y - dy * drop, z + (r() - 0.5) * 0.4, s, i * 5 + 40, 0.12, 0.9, 180); // vách sau màn nước
  }
  for (const [x, z, s] of [[-79.4, -25.9, 1.1], [-79.2, -28.7, 1.25], [-78.4, -27.2, 0.9]]) stone(x, bare(x, z) + 0.1, z, s, 21, 0.7, 0.7, 180);
  resample([[-91.6, -31.4], [-94.4, -32], [-97.6, -31.3], [-98.9, -30]] as XZ[], 1).concat(resample([[-91.8, -25.3], [-95, -24.9], [-97.9, -25.4], [-99, -26.2]] as XZ[], 1)).forEach(([x, z], i) => stone(x, BASINS[0].y + 0.1, z, 0.42 + r() * 0.45 + (x > -93.5 ? 0.35 : 0), i + 60, 0.5));
  const falls = cascade(sky, lips.map(([x, y, z, w], i) => ({ at: [x - 0.35, y + 0.02, z] as [number, number, number], ry: Math.PI / 2, w, drop: (i < 2 ? y - BASINS[2 - i].y : y - BASINS[0].y) + 0.05, out: 1.05 + i * 0.15 })));
  const flow = brook(sky, [
    { pts: [[-78.9, 16.25, -27.1], [-80.3, 16.23, -27.2], [-81.8, 16.2, -27.3]], w: 1.3 }, { pts: [[-82.4, BASINS[2].y, -27.4], [-84.2, BASINS[2].y - 0.02, -27.6], [-86.1, 12.92, -27.8]], w: 2.6 }, { pts: [[-86.7, BASINS[1].y, -27.8], [-88.6, BASINS[1].y - 0.03, -28], [-90.7, 9.42, -28.1]], w: 3.1 },
    { pts: [[-91.5, BASINS[0].y + 0.01, -28.2], [-95, BASINS[0].y, -28.4], [-98.4, BASINS[0].y - 0.01, -28.4]], w: 5.8 }, { pts: STREAM.map((p): [number, number, number] => [...p]), w: BROOK.w + 0.5 },
  ], [[-99.4, -24.2], [-107.4, -30.6]]);
  group.add(falls, flow); for (const o of [falls, flow]) { noMirror(o); parts.hang(o, -95, -28, 120); }
  // Mặt hồ
  const shape = new THREE.Shape(POND.pts.map(([x, z]) => new THREE.Vector2(x + 112, -(z + 27)))), pool = new Water(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).scale(1.06, 1, 1.04), sky.colors, { deep: '#38605a', alpha: 0.66, ripple: 0.2, mirror: lite ? 0.55 : 0.92, scale: 0.5, petals: 0.12, flow: [0.06, 0.01], reach: lite ? 0 : 9 });
  pool.position.set(-112, POND.y, -27); pool.name = 'ho-momiji'; group.add(pool); parts.hang(pool, -112, -27, 110);
  // Cầu đá phiến
  { const { k: q } = parts.at(SLAB.x, SLAB.z, 130); q.at(SLAB.x, SLAB.y, SLAB.z, 0, () => { for (const e of [-1, 1]) { q.box('#a8a295', 0.8, 0.3, SLAB.half * 2 + 0.3, e * 0.42, -0.28, 0); q.box('#8c877a', 1.9, 0.9, 0.6, 0, -1.15, e * (SLAB.half - 0.35)); for (const f of [-1, 1]) { q.box('#9d978a', 0.2, 0.55, 0.2, e * 0.95, -0.2, f * (SLAB.half - 0.2)); } } });
    for (const e of [-1, 1]) for (const f of [-1, 1]) stone(SLAB.x + e * 1.35, 5.75, SLAB.z + f * SLAB.half, 0.5, 30 + e + f * 2, 0.7); }
  // Đá lộ trên sườn
  for (let i = 0, n = 0; i < 400 && n < (lite ? 26 : 44); i++) { const x = -97 + r() * 21, z = -62 + r() * 92, g = Math.abs(bare(x + 1.5, z) - bare(x - 1.5, z)) / 3; if (g < 0.42 || onPath(x, z, 1.4) || Math.abs(z + 28) < 5.5) continue; n++; const s = 0.7 + r() * 1.15; stone(x, bare(x, z) + s * 0.05, z, s, i, 0.5 + r() * 0.4, 0.8, 150); }
  // Chỗ ngồi ngắm thác, đèn đá, đèn đường, biển tên
  const put = (x: number, z: number, ry: number, fn: () => void) => k.at(x, ground(x, z), z, ry, fn);
  put(-101.6, -20.8, 2.6, () => bench(k)); put(-120.8, -31.5, Math.PI / 2, () => bench(k)); put(-115.2, 7, Math.PI / 2 + 0.3, () => bench(k)); put(-99.4, -24.2, 0, () => T.stoneLantern(k, 'yukimi', { s: 1.1, seed: 9 })); put(-107.4, -31.4, 0, () => T.stoneLantern(k, 'kasuga', { s: 0.95, seed: 4 })); put(-118.9, -21.6, 0, () => T.stoneLantern(k, 'yukimi', { s: 1.15, seed: 7 }));
  for (const [x, z] of [[-125.6, -48.6], [-107.2, -40.4], [-107.6, -14.6], [-119.6, 12.4], [-120.4, 36], [-121.2, -64]] as const) put(x, z, 0, () => streetLamp(k, 'post', '#4b5450'));
  put(-129.6, -45.8, -Math.PI / 2 - 0.2, () => { for (const e of [-0.72, 0.72]) k.box('#6d4b38', 0.11, 1.75, 0.11, e); k.boxr('#7a5a42', 1.85, 0.06, 0.36, 0, 1.8, 0, 0.18); k.box('#c9a67a', 1.5, 0.86, 0.06, 0, 0.78, 0); k.label({ text: 'もみじ谷', sub: 'Momiji-dani', bg: '#c9a67a', fg: '#3a2418', glow: 0.12, size: 0.6 }, 1.42, 0.78, 0, 1.21, 0.035); k.block(1.7, 0.3, 0, 0, 1.8); });
  const marks = { nyoirin: kannon(k, ground) }, stairs = { garage: stairwell(k, parts, WELL, { sign: ['地下駐車場', 'Underground Parking'], blue: true }) };
  return { group, kit: k, marks, stairs, water: pool };
}
