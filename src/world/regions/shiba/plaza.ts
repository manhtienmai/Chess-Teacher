import * as THREE from 'three';
import { StreetKit, busStop, manhole, planter, streetLamp } from '../../city';
import { fence, masonry, type Height } from '../../street';
import * as T from '../../temple-kit';
import { parked, type VehicleKind } from '../../traffic';
import type { Sky } from '../../sky';
import type { XZ } from '../../../core/path';
import { cloths } from '../tower-life';
import { bench } from '../tower-props';
import { footTownShops, vendingBox } from '../tower-shops';
import { frontOf, frontage } from './fronts';
import { areaMap, compassRose, flagPole, gachaWall, parasolTable, roundBed, towerBoard } from './furniture';
import { COMPASS, FORECOURT, LEG_BASE, TOWER_AT, height } from './layout';
import { mark } from './map';
import type { Parts } from './parts';
import { KOI } from './summit';
import { quadYard, strip, type Yard } from './yards';

const Y = TOWER_AT.y, SUNK = FORECOURT.sunk[2], ASPHALT = '#64656b', PAINT = '#efebdd';
const LOT = { west: [[-53.5, -48], [-35, -48], [-6.9, -43.2], [-6.5, -56], [-53.5, -56]] as XZ[], east: [[-2.8, -42.9], [12.8, -41.4], [24.5, -37], [24.5, -52], [-2.8, -52]] as XZ[] };
/** Chỗ đỗ trong bãi xe sau tháp: tâm ô, xe quay đầu ra đường. */
const SLOTS: XZ[] = [...Array.from({ length: 16 }, (_, i): XZ => [-49.6 + i * 2.7, -53.1]), ...Array.from({ length: 9 }, (_, i): XZ => [-0.6 + i * 2.7, -49.2])];
const RANK = { x0: -36, x1: -11.5, z0: 41.5, z1: 45.2 };

/** Mặt lát quanh tháp. */
export const PLAZA_YARDS: Yard[] = [
  { pts: [[-49, 23.1], [39.2, 23.1], [39.2, SUNK[1]], [3, SUNK[1]], [3, 45], [-10, 45.5], [-20, 46], [-28, 46.5], [-38, 47.1], [-38, 38], [-49, 38]], tone: '#c9beac', trim: '#a39c90' },
  { pts: [[-57.6, 47], [-52.9, 47], [-52.9, 36.8], [-49.1, 36.8], [-49.1, 23], [-38.4, 23], [-38.4, 0.6], [-57.2, 0.6]], tone: '#bdb4a5', trim: '#a39c90' },
  // Dải gạch đỏ chia ô sân
  ...[-36, -24, -12, 12, 24, 36].map((x): Yard => ({ pts: strip([[x, 23.4], [x, x > 3 ? 41.6 : x < -30 ? 40.6 : 41.4]], 0.55), tone: '#b3705a', kind: 1, up: 0.056 })),
  ...[30, 37].map((z): Yard => ({ pts: strip([[-48.6, z], [39, z]], 0.55), tone: '#b3705a', kind: 1, up: 0.058 })),
  { pts: quadYard(-3, 29.4, 3, 44.8), tone: '#d8cfbf', up: 0.062 },
  // Bến taxi
  { pts: quadYard(RANK.x0, RANK.z0, RANK.x1, RANK.z1), tone: ASPHALT, kind: 0, up: 0.07, trim: '#b9b3a7' },
  ...[RANK.z0 + 0.35, RANK.z1 - 0.35].map((z): Yard => ({ pts: strip([[RANK.x0 + 0.4, z], [RANK.x1 - 0.4, z]], 0.12), tone: PAINT, kind: 2, up: 0.09 })),
  ...[-30, -24, -18].map((x): Yard => ({ pts: strip([[x, RANK.z0 + 0.35], [x, RANK.z1 - 0.35]], 0.12), tone: PAINT, kind: 2, up: 0.09 })),
  // Bãi xe sau tháp
  ...[LOT.west, LOT.east].map((pts): Yard => ({ pts, tone: '#6d6e74', kind: 0, trim: '#a39c90' })),
  ...[...SLOTS, [SLOTS[15][0] + 2.7, SLOTS[15][1]] as XZ, [SLOTS[24][0] + 2.7, SLOTS[24][1]] as XZ].map(([x, z]): Yard => ({ pts: strip([[x - 1.35, z - 2.4], [x - 1.35, z + 2.4]], 0.11), tone: PAINT, kind: 2, up: 0.07 })),
];

/** Cánh phụ phía sau FootTown, bệ chân tháp, tường kè, giàn cờ cá: phần xây cứng, thấy từ xa. */
function frame(parts: Parts, deckOnly: { k: StreetKit }) {
  const { k } = deckOnly, wall = '#e6dac4', trim = '#f6f0e3', glass = '#4f6a80';
  // Cánh phụ 21 × 5 m, bốn tầng
  k.at(-27.7, Y, -25.4, Math.PI, () => {
    const w = 21, d = 5.6, h = 18.6; k.box(wall, w, h, d); k.box(trim, w + 0.3, 0.35, d + 0.3, 0, h - 0.1); k.box('#b7b0a4', w - 0.6, 0.06, d - 0.6, 0, h + 0.24);
    for (let f = 1; f < 4; f++) { const y = f * 4.7; k.box(trim, w + 0.1, 0.18, d + 0.12, 0, y - 0.1); for (let i = 0; i < 6; i++) { k.box(glass, 2.5, 2, 0.08, -8.7 + i * 3.48, y + 1.1, d / 2); k.box(trim, 2.7, 0.12, 0.2, -8.7 + i * 3.48, y + 0.98, d / 2); k.box(trim, 0.08, 2, 0.12, -8.7 + i * 3.48, y + 1.1, d / 2 + 0.02); } }
    k.box('#4f6a72', 2.2, 2.6, 0.12, -3, 3.4, d / 2); k.box(trim, 3, 0.16, 1.3, -3, 6.15, d / 2 + 0.6); for (const x of [2, 5.4, 8.6]) { k.box('#8f959a', 1.8, 1.1, 0.9, x, h + 0.3, -0.6); k.box('#6f757a', 1.4, 0.06, 0.7, x, h + 1.42, -0.6); }
    k.block(w, d + 1, 0, 0.5, h);
  });
  // Bệ chân tháp trước bên trái
  { const { x0, z0, x1, z1 } = LEG_BASE, { k: q, s } = parts.at(-44, 44, 400), top = () => Y - 0.02, low = (a: XZ, b: XZ) => (t: number) => Math.min(Y - 0.1, height(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
    for (const [a, b] of [[[x0, z0], [x0, z1]], [[x0, z1], [x1, z1]], [[x1, z1], [x1, z0 + 6]]] as [XZ, XZ][]) masonry(s, a, b, low(a, b), top, { cope: '#c8c2b5', col: 1.3 });
    s.quad('#bcb5a8', [x0, Y, z1], [x1, Y, z1], [x1, Y, z0], [x0, Y, z0]); q.at((x0 + x1) / 2, 12.8, (z0 + z1) / 2, 0, () => q.block(x1 - x0, z1 - z0, 0, 0, 3.9)); }
  // Tường kè quanh phần sân lõm dưới mặt đường
  { const [, [X1], [, Z1]] = FORECOURT.sunk, foot = () => Y, y43 = (x: number) => Math.max(Y + 0.35, height(x, Z1 + 1.8) + 0.22), side = (z: number) => Math.max(Y + 0.35, height(1.6, z) + 0.25), east = (z: number) => height(X1 + 1.6, z) + 0.25;
    for (let x = 3; x < X1 - 0.1; x += (X1 - 3) / 3) { const b = x + (X1 - 3) / 3, { s } = parts.at((x + b) / 2, Z1, 260); masonry(s, [b, Z1], [x, Z1], foot, (t) => y43(b + (x - b) * t)); }
    const { k: q, s } = parts.at(X1 - 1, 33, 260); masonry(s, [X1, 23.4], [X1, Z1], foot, (t) => east(23.4 + (Z1 - 23.4) * t)); const { s: s2, k: q2 } = parts.at(3, 38, 260); masonry(s2, [3, Z1], [3, 35.6], foot, (t) => side(Z1 + (35.6 - Z1) * t)); masonry(s2, [2.66, 35.6], [2.66, Z1], (t) => height(2, 35.6 + (Z1 - 35.6) * t) - 0.1, (t) => side(35.6 + (Z1 - 35.6) * t), { cope: null });
    const solid = (kk: StreetKit, a: XZ, b: XZ, top: number) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); kk.at((a[0] + b[0]) / 2, Y - 0.3, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), () => kk.block(l, 0.5, 0, 0, top - Y + 1.2)); };
    for (let x = 3; x < X1; x += 6) solid(q2, [x, Z1 + 0.1], [Math.min(X1, x + 6), Z1 + 0.1], y43(x + 6)); solid(q, [X1, 23.4], [X1, Z1], east(30)); solid(q2, [2.85, 35.6], [2.85, Z1], side(Z1));
    const f = parts.at(20, Z1, 90, false); fence(f.k, f.s, [[4, Z1 + 0.7], [X1, Z1 + 0.7], [X1 + 0.8, 26]], 1.05, (x, z) => height(x + (x > X1 ? 1 : 0), z + (x > X1 ? 0 : 1)), '#7a3a2c', false);
  }
  // Giàn cột giữ dây cờ cá chép
  { const { k: q } = parts.at(0, KOI.z, 400), H = KOI.y;
    for (const x of [-KOI.half - 0.9, -8, 8, KOI.half + 0.9]) q.at(x, 0, KOI.z, 0, () => { const g = Math.min(height(x, KOI.z), Y) - 0.2; q.cyl('#efe9dc', 0.12, 0.17, Y + H + 1 - g, 0, g, 0, 10); q.cyl('#8d7f69', 0.3, 0.34, 0.75, 0, g, 0, 10); q.ball('#e4b33e', 0.17, 0, Y + H + 1.1, 0); q.at(0, g, 0, 0, () => q.block(0.6, 0.6, 0, 0, 3)); });
    q.at(0, Y, KOI.z, 0, () => { const X = KOI.half + 0.9; q.box('#efe9dc', X * 2, 0.16, 0.16, 0, H - 0.02); q.box('#efe9dc', X * 2, 0.1, 0.1, 0, H + 0.72); for (let i = 0; i < 24; i++) { const a = -X + (i * X) / 12; q.rod('#efe9dc', 0.03, [a, H + (i % 2 ? 0.75 : 0.06), 0], [a + X / 12, H + (i % 2 ? 0.06 : 0.75), 0], 4); } });
  }
}

/** Bốt cảnh sát ở góc ngã ba dưới chân dốc: hai tầng ốp gạch trắng, đèn đỏ trên cửa. */
function koban(k: StreetKit) {
  const h = mark('koban'), cx = h.pts.reduce((s, p) => s + p[0], 0) / 4, cz = h.pts.reduce((s, p) => s + p[1], 0) / 4, rot = (43.5 * Math.PI) / 180, y = Math.max(...h.pts.map((p) => height(...p)));
  k.at(cx, y, cz, rot + Math.PI, () => {
    k.box('#8d887e', 4.1, 1.4, 6, 0, -1.35, 0); k.box('#e8e4da', 3.7, 5.2, 5.6); for (let i = 1; i < 9; i++) k.box('#d3cec2', 3.74, 0.02, 5.64, 0, i * 0.58, 0); k.box('#5c6a78', 4.1, 0.28, 6, 0, 5.2, 0); k.box('#6d7a87', 3.4, 0.1, 5.2, 0, 5.48, 0);
    k.box('#5c6a78', 4, 0.16, 1.3, 0, 2.62, 3.2); k.glassPane(2.5, 2.2, 0, 1.25, 2.83, { lit: '#fff0d2', kind: 'shop', tint: '#4a5a62' }); for (const x of [-1.25, -0.42, 0.42, 1.25]) k.box('#8d979f', 0.07, 2.4, 0.1, x, 0.05, 2.84); k.box('#8d979f', 2.6, 0.08, 0.1, 0, 2.4, 2.84);
    for (const x of [-0.95, 0.95]) k.glassPane(1.1, 1.2, x, 4.1, 2.83, { lit: null, kind: 'home', tint: '#3d4d5a' }); for (const z of [-1.4, 1.2]) for (const e of [-1, 1]) k.glassPane(1.3, 1.1, e * 1.88, 1.7, z, { ry: (e * Math.PI) / 2, lit: '#fff0d2', kind: 'office', tint: '#4a5a62' });
    k.label({ text: '交番', sub: 'KOBAN', bg: '#24406a', fg: '#ffffff', glow: 0.8, size: 0.6, font: 'body' }, 1.7, 0.56, 0, 3.05, 2.86); k.rod('#5c6a78', 0.03, [1.45, 3.1, 2.8], [1.45, 3.1, 3.25], 6); k.lit('#ff4a3a', 0.28, 0.34, 0.28, 1.45, 3.14, 3.25); k.put(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 10), '#c9a24a', 0, 3.62, 2.86, Math.PI / 2);
    k.lamp(0, 2, 3.4, 4); k.pool(0, 4, 3.4, '#ffd9a4', 0.45); k.block(3.7, 5.6, 0, 0, 5);
    k.at(2.5, 0, 3.2, 0, () => { k.cyl('#f4f3ee', 0.04, 0.04, 2.3, 0, 0, 0, 6); k.box('#24406a', 0.7, 0.7, 0.05, 0, 1.6, 0); k.label({ text: 'KOBAN', bg: '#24406a', fg: '#ffffff', font: 'body', glow: 0.4, size: 0.42 }, 0.66, 0.66, 0, 1.95, 0.03); });
  });
  return { x: cx, z: cz, rot: 43.5, top: y + 5.5 };
}

/** Bàn dù ở góc sân: x, z, góc xoay. Camera phải tránh vành dù nên nơi dựng vùng cũng cần biết chỗ. */
export const PARASOLS = [[-33.6, 28.8, 0], [-30, 32.4, 1], [-37.8, 32.6, 2]] as const;
/** Sân trước tháp, Tokyo Tower-dōri và bãi xe phía sau. `ground`: cao độ chỗ đặt chân (đường, vỉa hè, nền). */
export function plaza(sky: Sky, parts: Parts, ground: Height) {
  const near = new StreetKit(), street = new StreetKit(), group = new THREE.Group(); near.oriented = street.oriented = true; group.name = 'san-thap';
  const at = (k: StreetKit, x: number, z: number, ry: number, fn: () => void) => k.at(x, ground(x, z) + 0.05, z, ry, fn), solid = { k: new StreetKit() }; solid.k.oriented = true;
  frame(parts, solid);
  footTownShops(near, TOWER_AT);
  // ——— Sân trước ———
  at(near, 21.5, 33.2, (COMPASS * Math.PI) / 180, () => compassRose(near));
  at(near, -7.2, 35.4, 0.25, () => towerBoard(near));
  for (const [x, kind] of [[12.4, 'sweets'], [16.8, 'charms'], [26.4, 'dango'], [30.9, 'senbei']] as const) at(near, x, 39.7, Math.PI, () => T.stall(near, kind));
  for (const [x, z, a, b] of [[34.6, 30.2, '#e8455f', '#ffd24d'], [9.4, 32.4, '#ffd24d', '#e8455f'], [-44.2, 31, '#f39ab8', '#ffffff'], [-20.5, 34, '#ffffff', '#f39ab8']] as const) at(near, x, z, 0, () => roundBed(near, a, b));
  for (const [x, z, s] of PARASOLS) at(near, x, z, s, () => parasolTable(near));
  for (const [x, z, ry] of [[4.6, 38.6, Math.PI / 2], [21.5, 28.2, 0], [28, 33.4, -Math.PI / 2], [-14.5, 33.4, 0], [-42.4, 26, 0], [36.9, 36.5, -Math.PI / 2]] as const) at(near, x, z, ry, () => bench(near));
  for (const [x, z] of [[-46.4, 35.6], [-26, 36.4], [-9.4, 41], [5, 30.6], [37.4, 25.6], [24.2, 38.6]] as const) at(near, x, z, 0, () => streetLamp(near, 'post', '#7a3a2c'));
  for (const x of [-33, -26, 26, 33]) near.at(x, Y, 24.4, 0, () => planter(near, 1.9, 0.7, '#f3a3ba')); near.at(17.4, Y, 24.1, 0, () => gachaWall(near));
  T.banners(near, [-29.6, -22.6, -16.4, 22.6, 29.6].map((x) => ({ x, y: Y, z: 24.6, ry: 0 })), { text: '東京タワー', bg: '#d4432a', h: 3.7, w: 0.66 });
  at(near, -46.6, 24.4, 0, () => vendingBox(near, '#d8432c', 'つめたい', 1)); at(near, -45.3, 24.4, 0, () => { vendingBox(near, '#2f77c4', 'おちゃ', 2); near.block(2.6, 0.9, -0.6, 0, 2); });
  const poles = [[-40.4, 35.6, 0], [-34, 37.6, 1], [31.4, 35, 1], [35.6, 34, 0]] as const; for (const [x, z] of poles) at(near, x, z, 0, () => flagPole(near));
  const flags = cloths(poles.map(([x, z, cell], i) => ({ at: [x + 0.08, ground(x, z) + 8.95, z] as [number, number, number], dir: [1, 0.22] as [number, number], w: 2.25, h: 1.45, cell, kind: 'flag' as const, seed: i * 1.7 })), sky); group.add(flags); parts.hang(flags, 0, 34, 220);
  // Bến taxi: biển, rào xếp hàng
  at(near, -10.7, 40.7, 0, () => {
    near.cyl('#8a9299', 0.05, 0.06, 2.7, 0, 0, 0, 8); near.box('#1d2747', 0.76, 0.76, 0.08, 0, 1.9, 0); for (const e of [1, -1]) near.label({ text: 'タクシー\nのりば', bg: '#1d2747', fg: '#ffd23c', glow: 0.9, size: 0.4, font: 'body' }, 0.7, 0.7, 0, 2.28, 0.05 * e, e > 0 ? 0 : Math.PI); near.lit('#ffd9a0', 0.78, 0.05, 0.1, 0, 2.68, 0); near.block(0.3, 0.3, 0, 0, 2.6);
  });
  for (let x = -27; x < -12.4; x += 3) at(near, x, 40.6, 0, () => { for (const e of [-1.1, 1.1]) near.cyl('#d8dcdc', 0.03, 0.03, 0.9, e, 0, 0, 6); near.rod('#d8dcdc', 0.028, [-1.1, 0.88, 0], [1.1, 0.88, 0], 6); near.rod('#d8dcdc', 0.022, [-1.1, 0.5, 0], [1.1, 0.5, 0], 6); near.block(2.3, 0.14, 0, 0, 0.9); });
  // Góc phố phía dốc: bản đồ khu, biển hiệu tháp
  at(near, -53.4, 38.6, -Math.PI / 2, () => areaMap(near, '東京タワー周辺案内図', [['増上寺', 0.36, 0.6], ['芝公園', 0.32, 0.8], ['もみじ谷', 0.52, 0.5], ['芝公園駅', 0.1, 0.72], ['御成門駅', 0.16, 0.3]], [0.8, 0.5]));
  // ——— Dọc Tokyo Tower-dōri ———
  const face = (m: 'shiba32' | 'shibusawa' | 'kikai', x: number, z: number) => frontOf(mark(m), x, z);
  frontage(street, face('shiba32', -50, 66), [{ kind: 'hall', w: 11, name: '芝公園タワービル', sub: 'Shiba-Kōen' }, { kind: 'glass', w: 7, people: 3 }, { kind: 'konbini', w: 10.5, name: 'コンビニ さくら' }, { kind: 'shop', w: 6, shop: 'cafe', name: 'カフェ すみれ' }], ground, 2);
  frontage(street, face('shibusawa', 4, 62), [{ kind: 'boutique', w: 5.2, trade: 'taiyaki', name: 'たい焼き 福' }, { kind: 'lobby', w: 9, name: '東京タワー前ビル' }, { kind: 'boutique', w: 5.2, trade: 'wagashi', name: '和菓子 さくら屋' }], ground, 3);
  frontage(street, face('kikai', 70, 64), [{ kind: 'garage', w: 6.4 }, { kind: 'glass', w: 6.6 }, { kind: 'hall', w: 14, name: '機械振興会館', sub: 'Kikai Shinkō Kaikan', stone: '#9c8f80' }, { kind: 'glass', w: 6.6, people: 1 }, { kind: 'shop', w: 6, shop: 'books', name: '本屋 つばめ' }, { kind: 'vending', w: 3.2, n: 2 }], ground, 4);
  // Hai lô đất trống: công trường quây tôn trắng, và bãi đỗ xe tính giờ
  { const { k: q, s } = parts.at(-20, 64, 200), a: XZ = [-32.2, 65.4], b: XZ = [-7.4, 63.8], n = 14; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, y = ground(x, z), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); s.box(i % 7 === 3 ? '#dfe3e4' : '#f1f1ec', 1.72, 3, 0.06, x, y - 0.3, z, ry); s.box('#c9cccb', 0.05, 3, 0.1, x + 0.88, y - 0.3, z, ry); s.box('#6fa3c9', 1.72, 0.22, 0.07, x, y + 1.9, z, ry); q.at(x, y, z, ry, () => q.block(1.9, 0.3, 0, 0, 3)); }
    street.at(-19.8, ground(-19.8, 64), 64.45, Math.PI + 0.065, () => { street.label({ text: '安全第一', bg: '#f7f7f2', fg: '#1f7f56', glow: 0.1, size: 0.7, font: 'body' }, 2.4, 0.56, 0, 1.45, 0.02); street.label({ text: '工事中', sub: 'ご協力ください', bg: '#f2c233', fg: '#24262c', glow: 0.1, size: 0.6, font: 'body' }, 1.2, 0.8, 3.4, 1.35, 0.02); }); }
  { const f = parts.at(30, 66, 110, false); fence(f.k, f.s, [[16.4, 63.4], [22, 64.5]], 1.1, ground); fence(f.k, f.s, [[30, 66.2], [45.4, 69.3]], 1.1, ground); f.k.at(26, ground(26, 65.4), 65.4, -0.2, () => { for (const e of [-3.7, -1.2, 1.2, 3.7]) { f.k.cyl('#f2c233', 0.08, 0.08, 0.85, e, 0, 0, 8); f.k.box('#24262c', 0.17, 0.12, 0.17, e, 0.5, 0); } f.k.block(8, 0.3, 0, 0, 0.9); });
    street.at(31.6, ground(31.6, 66), 65.6, Math.PI - 0.2, () => { street.box('#4a4f55', 0.12, 3.6, 0.12); street.box('#f2c233', 1.5, 1.9, 0.14, 0, 1.9, 0); street.label({ text: 'P', sub: '24時間', bg: '#f2c233', fg: '#24262c', glow: 0.8, size: 0.7, font: 'body' }, 1.4, 1.1, 0, 3.2, 0.08); street.label({ text: '空', bg: '#1d2a24', fg: '#59f0a0', glow: 1, size: 0.7 }, 0.9, 0.5, 0, 2.3, 0.08); street.block(0.4, 0.4, 0, 0, 3.4); }); }
  for (const x of [-92, -64, -36, -21, 26, 53, 80]) at(street, x, x < 40 ? 57.2 + Math.max(0, -x - 10) * 0.06 : 57.4 - (x - 40) * 0.055, Math.PI, () => streetLamp(street));
  for (const x of [-26, 9, 38, 66]) at(street, x, x < 40 ? 47.7 : 46, 0, () => streetLamp(street));
  for (const [x, z] of [[-18, 53], [44, 51.4], [-70, 57.6]] as const) street.at(x, ground(x, z), z, 0, () => manhole(street, 0.02));
  // Trạm xe buýt dưới dốc một chiều
  at(street, -65.4, 13.9, Math.PI / 2, () => busStop(street, '東京タワー')); at(street, -66.1, 18.4, Math.PI / 2, () => bench(street));
  const police = koban(street);
  // Lối vào bãi xe tháp
  const garage = new Map<VehicleKind, { x: number; y: number; z: number; ry: number; paint?: string }[]>([['van', [[24, 72, 0.1], [36, 74, -0.15]].map(([x, z, ry], i) => ({ x, y: height(x, z) + 0.02, z, ry, paint: ['#f4f3ee', '#9db38a'][i] }))]]), tints = ['#e9e8e4', '#b9bec2', '#3a3f46', '#7a2a2a', '#2c4a6e', '#d8d2c4', '#1f1f23'];
  SLOTS.forEach(([x, z], i) => { if ([3, 7, 10, 12, 17, 21].includes(i)) return; const kind: VehicleKind = i % 4 === 1 ? 'van' : 'sedan'; (garage.get(kind) ?? garage.set(kind, []).get(kind)!).push({ x, y: ground(x, z) + 0.05, z, ry: 0, paint: tints[(i * 5) % 7] }); street.at(x, ground(x, z), z, 0, () => street.block(1.9, 4.5, 0, 0, 1.5)); });
  at(street, -8.4, -45.6, Math.PI, () => { street.cyl('#8a9299', 0.06, 0.07, 3.1, 0, 0, 0, 8); street.box('#2c6fb0', 1.0, 1.0, 0.1, 0, 2.4, 0); for (const e of [1, -1]) street.label({ text: 'P', sub: '駐車場', bg: '#2c6fb0', fg: '#ffffff', glow: 0.85, size: 0.7, font: 'body' }, 0.94, 0.94, 0, 2.9, 0.055 * e, e > 0 ? 0 : Math.PI); street.block(0.4, 0.4, 0, 0, 3); });
  const cars = [parked('taxi', [-33, -27, -21].map((x, i) => ({ x, y: ground(x, 43.4) + 0.06, z: 43.4, ry: Math.PI / 2, paint: ['#1d2747', '#f2c200', '#1d2747'][i] }))), ...[...garage].map(([kind, spots]) => parked(kind, spots))]; for (const x of [-33, -27, -21]) near.at(x, ground(x, 43.4), 43.4, 0, () => near.block(4.5, 1.9, 0, 0, 1.6));
  cars.forEach((c, i) => { group.add(c); parts.hang(c, i ? -20 : -27, i ? -52 : 43, 170); });
  return { group, kits: [near, solid.k, street] as const, marks: { koban: police } };
}
