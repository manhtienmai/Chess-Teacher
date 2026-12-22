import * as THREE from 'three';
import { rng } from '../../core/math';
import { machiya } from '../buildings';
import { StreetKit, akachochin } from '../city';
import { Kit, FONT } from '../kit';
import * as P from '../props';
import type { Sky } from '../sky';
import * as T from '../temple-kit';
import type { Glow, Rect } from './tower-ground';
import { GATE, HALL, PRECINCT, height } from './tower-layout';
import type { Cloth } from './tower-life';
import { bench, boulder } from './tower-props';

export interface Temple {
  /** Mọi công trình của chùa, trừ hàng tượng nhỏ. */
  group: THREE.Group;
  bell: T.BellTower; jizo: T.JizoRow;
  /** Chỉ hiện khi tới gần: các hàng tượng nhỏ nằm khuất sau chính điện. */
  shy: THREE.Group;
  floors: T.Floor[];
}

/** Vườn khô nhỏ bên tháp chuông: chỗ duy nhất trong sân có vệt cào, rào lại và không ai bước vào. */
export const ROCK_BED: Rect = { x0: 16.6, x1: 27.6, z0: 85.4, z1: 92.6 };
/** Những mảng rêu trong sân sỏi: quanh gốc cây và vài cồn nhỏ có đá. */
export const MOSS: Glow[] = [
  { x: -8.4, z: 122.6, r: 4.2 }, { x: -22, z: 129, r: 4.4 }, { x: -36.5, z: 129, r: 4.2 }, { x: -33, z: 98, r: 3.8 }, { x: 28.6, z: 104, r: 4.2 }, { x: 28.6, z: 133, r: 4 }, { x: -15.5, z: 111, r: 5 }, { x: -24.5, z: 73, r: 4 }, { x: 27, z: 74, r: 4 }, { x: 27, z: 141.5, r: 4 }, { x: -29, z: 141, r: 4.4 },
  { x: -24.6, z: 90.6, r: 4.6 }, { x: -21.6, z: 92.4, r: 3.2 }, { x: 14.6, z: 128.6, r: 3.8 }, { x: 17.4, z: 130.2, r: 3 }, { x: 19.4, z: 87.6, r: 1.9 }, { x: 24, z: 90, r: 2.1 }, { x: 25.8, z: 87.2, r: 1.4 },
];
/** Màn tím ba lá quỳ của chính điện: hàng ngoài dưới hiên, hàng trong trước cửa. */
export const HALL_CURTAINS: Cloth[] = [0, 1, 2].flatMap((i): Cloth[] => [{ at: [HALL.x - 7.73 + i * 5.4286, 8.42, HALL.z + 19.27], dir: [1, 0], w: 4.61, h: 1.42, cell: 3, kind: 'drape', seed: i }, { at: [HALL.x - 7.7 + i * 5.4286, 8.38, HALL.z + 13.02], dir: [1, 0], w: 4.54, h: 1.38, cell: 3, kind: 'drape', seed: i + 4 }]);

/** Đèn đồng cao trước chính điện: bệ đá tám cạnh, thân đồng xanh gỉ, lồng đèn sáng, mái cong có búp sen. */
function bronzeLantern(k: Kit) {
  const B = '#55705f', D = '#3f5548', G = '#c39a3f', pts = (l: [number, number][]) => l.map(([x, y]) => new THREE.Vector2(x, y));
  k.cyl('#a29c8f', 0.95, 1.05, 0.3, 0, 0, 0, 8); k.cyl('#b1ab9d', 0.74, 0.86, 0.26, 0, 0.3, 0, 8);
  k.put(new THREE.LatheGeometry(pts([[0.52, 0], [0.56, 0.1], [0.3, 0.26], [0.2, 0.42], [0.17, 0.95], [0.25, 1.02], [0.25, 1.1], [0.17, 1.17], [0.2, 1.55], [0.4, 1.74], [0.56, 1.8], [0.56, 1.9], [0, 1.9]]), 12), B, 0, 0.56, 0);
  k.cyl(G, 0.262, 0.262, 0.05, 0, 1.59, 0, 12); k.lit('#ffd994', 0.56, 0.62, 0.56, 0, 2.5, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; k.at(0, 2.46, 0, a, () => { k.box(D, 0.07, 0.72, 0.07, 0.24, 0, 0.42); k.box(D, 0.5, 0.05, 0.03, 0, 0.32, 0.44); k.box(D, 0.03, 0.66, 0.03, 0, 0.03, 0.44); k.box(D, 0.5, 0.12, 0.03, 0, 0, 0.44); }); }
  k.put(new THREE.LatheGeometry(pts([[0, 0.02], [0.86, 0], [0.9, 0.09], [0.62, 0.2], [0.34, 0.42], [0.18, 0.66], [0.1, 0.72], [0.17, 0.82], [0.13, 0.96], [0, 1.12]]), 6), D, 0, 3.18, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; k.ball(G, 0.055, Math.sin(a) * 0.88, 3.27, Math.cos(a) * 0.88, 1, 1.2, 1, 0); } k.ball(G, 0.1, 0, 4.32, 0, 1, 1.4, 1, 1);
  k.lamp(0, 2.82, 0, 3.4); k.block(1.7, 1.7, 0, 0, 3.6);
}
/** Giàn đèn lồng cúng dường: hai hàng đèn giấy mang tên người tặng, sáng ấm về đêm. */
function donationRack(k: StreetKit, len: number, seed: number) {
  const n = Math.round(len / 0.62), names = ['松', '竹', '梅', '桜', '芝', '港', '東', '山', '川', '本', '田', '森'], r = rng(seed);
  for (const x of [-len / 2, 0, len / 2]) { k.box('#6d4636', 0.16, 2.75, 0.16, x, 0, 0); k.box('#8c877c', 0.4, 0.16, 0.4, x, 0, 0); } for (const y of [0.5, 1.46, 2.42]) k.box('#6d4636', len, 0.09, 0.1, 0, y, 0);
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) k.boxr(i % 2 ? '#535a60' : '#454b51', len / n + 0.02, 0.06, 0.52, -len / 2 + ((i + 0.5) * len) / n, 2.82, e * 0.2, e * 0.42); k.box('#3b4146', len + 0.3, 0.1, 0.16, 0, 2.93, 0);
  for (const y of [1.08, 2.04]) for (let i = 0; i < n; i++) { const x = -len / 2 + ((i + 0.5) * len) / n; akachochin(k, x, y, 0.02, 0.5, i % 5 === 2 ? '#d99a6c' : '#d8b57c', names[Math.floor(r() * 12)]); }
  k.label({ text: '献灯', bg: '#6d4636', fg: '#f3e6c8', glow: 0.3, size: 0.7 }, 0.9, 0.36, 0, 2.62, 0.075); k.block(len + 0.2, 0.5, 0, 0, 2.6);
}

/** Tường bao chùa bản nhẹ: chân đá, vách trắng chia ô gỗ, mái ngói nhỏ. Dọc trục x, tâm ở gốc. */
export function plainWall(k: Kit, len: number, h = 2.1) {
  const n = Math.max(1, Math.round(len / 2.4)), s = len / n;
  k.box('#8c877c', len, 0.42, 0.46); k.box('#eae2d1', len, h - 0.75, 0.3, 0, 0.42); k.box('#6d4636', len, 0.1, 0.36, 0, 0.95); k.box('#6d4636', len, 0.12, 0.38, 0, h - 0.42);
  for (let i = 0; i <= n; i++) k.box('#6d4636', 0.14, h - 0.6, 0.38, -len / 2 + i * s, 0.3);
  for (const e of [-1, 1]) for (let i = 0; i < n * 3; i++) k.boxr(i % 2 ? '#535a60' : '#454b51', s / 3 + 0.005, 0.09, 0.62, -len / 2 + ((i + 0.5) * s) / 3, h - 0.1, e * 0.25, e * 0.5);
  k.box('#3b4146', len + 0.1, 0.16, 0.24, 0, h + 0.02); k.block(len, 0.5, 0, 0, h);
}

/** Bia đá khắc tên. */
function pillar(k: StreetKit, text: string, h: number) {
  k.box('#8f8a7e', 1.0, 0.3, 1.0); k.box('#b3ada0', 0.62, h, 0.62, 0, 0.3); k.put(new THREE.ConeGeometry(0.44, 0.3, 4), '#a49e91', 0, h + 0.45, 0, 0, Math.PI / 4);
  k.label({ key: `bia${text}`, res: 220, glow: 0.12, draw: (c, W, H) => { c.fillStyle = '#b3ada0'; c.fillRect(0, 0, W, H); c.fillStyle = '#33302c'; c.textAlign = 'center'; c.textBaseline = 'middle'; const s = H / text.length; c.font = `800 ${Math.min(W * 0.86, s * 0.86)}px ${FONT.body}`; [...text].forEach((ch, i) => c.fillText(ch, W / 2, s * (i + 0.5))); } }, 0.5, h * 0.84, 0, 0.3 + h * 0.5, 0.315);
  k.block(1, 1, 0, 0, h);
}

export function temple(scene: THREE.Scene, sky: Sky, put: (k: Kit) => THREE.Group, lite: boolean): Temple {
  const group = new THREE.Group(), add = (k: Kit) => { const g = put(k); group.add(g); return g; }; scene.add(group);
  const { x0, x1, z1 } = PRECINCT, WEST = Math.PI / 2, EAST = -Math.PI / 2;
  // ——— Tam môn và tường trước ———
  const front = new Kit(); let gate!: T.Gatehouse, bell!: T.BellTower, burner!: T.Burner, hall!: T.Hall, jizo!: T.JizoRow;
  front.at(GATE.x, 0, GATE.z, 0, () => { gate = T.sangedatsumon(front, { plaque: '三縁山', lite: true }); });
  front.at((x0 - 12.6) / 2, 0, z1, 0, () => T.clayWall(front, -12.6 - x0, { h: 2.4, color: '#e9dfca', lines: 3 }));
  front.at((x1 + 12.6) / 2, 0, z1, 0, () => T.clayWall(front, x1 - 12.6, { h: 2.4, color: '#e9dfca', lines: 3 }));
  for (const e of [-1, 1]) front.block(1.6, 11, GATE.x + e * 11.6, GATE.z, 2.4); // mép nền đá hai bên cổng
  front.box('#3a1c16', 20.3, 1.7, 8.9, GATE.x, 7.35, GATE.z); // vách tối sau đấu củng tầng dưới
  add(front);

  // ——— Sân chùa ———
  const court = new Kit();
  court.at(24.4, 0, 118, EAST, () => { bell = T.bellTower(court, { s: 1.5 }); });
  court.at(0, 0, 93, 0, () => { burner = T.incenseBurner(court); });
  const rows: [number, number][] = [[115, 2], [104, 3]];
  for (const [z, s] of rows) for (const e of [-1, 1]) court.at(e * 6.4, 0, z, 0, () => T.stoneLantern(court, 'tachi', { seed: s * 3 + e, s: 1.06 }));
  for (const e of [-1, 1]) court.at(e * 8.6, 0.06, 81.4, 0, () => bronzeLantern(court));
  T.banners(court, [-1, 1].flatMap((e) => [0, 1].map((i) => ({ x: e * (12.6 + i * 2.6), z: 78.4, ry: 0 }))), { text: '大本山増上寺', bg: '#5b3a78', h: 4.4, w: 0.72 });
  court.at(-19.4, 0, 101.5, WEST, () => T.omikujiRack(court, { w: 2.2 })); court.at(-22.6, 0, 106.2, WEST, () => T.omikujiChest(court));
  for (const [x, z, s] of [[-24.8, 90.8, 1], [-30.8, 60, 2], [-31.2, 44, 3], [18.4, 131, 4], [29, 62, 5]] as const) court.at(x, 0, z, 0, () => T.stoneLantern(court, 'kasuga', { seed: s * 5 }));
  // Vườn khô: năm tảng đá trên sỏi cào, bó vỉa và rào tre thấp
  const R = ROCK_BED, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  ([[19.2, 87.7, 0.95, 1.35], [20.5, 88.1, 0.52, 0.7], [23.9, 90.1, 0.8, 0.62], [25.8, 87.3, 0.62, 1.05], [24.9, 90.7, 0.4, 0.5]] as const).forEach(([x, z, s, h], i) => boulder(court, x, 0.05, z, s, i + 11, { flat: h, moss: 0.35, color: ['#77766f', '#8b877c', '#6c6d6a'][i % 3] }));
  for (const [x, z, w, d] of [[cx, R.z0, R.x1 - R.x0 + 0.5, 0.26], [cx, R.z1, R.x1 - R.x0 + 0.5, 0.26], [R.x0, cz, 0.26, R.z1 - R.z0], [R.x1, cz, 0.26, R.z1 - R.z0]]) court.box('#97917f', w, 0.17, d, x, 0, z);
  const fence = (x0: number, z0: number, x1: number, z1: number) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.1); for (let i = 0; i <= n; i++) court.cyl('#a88a52', 0.035, 0.035, 0.56, x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 6); for (const y of [0.22, 0.46]) court.rod('#c2a566', 0.022, [x0, y, z0], [x1, y, z1], 5); };
  fence(R.x0 - 0.35, R.z0 - 0.35, R.x1 + 0.35, R.z0 - 0.35); fence(R.x0 - 0.35, R.z1 + 0.35, R.x1 + 0.35, R.z1 + 0.35); fence(R.x0 - 0.35, R.z0 - 0.35, R.x0 - 0.35, R.z1 + 0.35); fence(R.x1 + 0.35, R.z0 - 0.35, R.x1 + 0.35, R.z1 + 0.35); court.block(R.x1 - R.x0 + 0.8, R.z1 - R.z0 + 0.8, cx, cz, 0.8);
  // Đá viền các cồn rêu và gốc cây
  const q = rng(7); for (const m of MOSS.slice(0, 12)) for (let i = 0, n = Math.round(m.r * 3); i < n; i++) { if (q() < 0.3) continue; const a = (i / n) * 6.283 + q() * 0.2, d = m.r * (0.6 + q() * 0.05); boulder(court, m.x + Math.cos(a) * d, 0.02, m.z + Math.sin(a) * d, 0.13 + q() * 0.12, i, { moss: 0.5 }); }
  for (const [x, z, s, i] of [[-22.4, 91.4, 0.62, 1], [-25.9, 89.4, 0.45, 2], [15.2, 128.4, 0.6, 3], [16.4, 129.6, 0.36, 5]] as const) { boulder(court, x, 0.08, z, s, i + 30, { flat: 0.85, moss: 0.7 }); court.block(s * 1.5, s * 1.5, x, z, 0.7); }
  add(court);
  group.add(new T.Smoke([burner.smoke], sky.uniforms(), { height: 4.2, alpha: 0.5 }).mesh);

  // ——— Chính điện ———
  const main = new Kit(); main.at(HALL.x, 0, HALL.z, 0, () => { hall = T.daiden(main, { h: HALL.h, lite: true, curtain: null }); });
  main.box('#2b1f1a', 36.6, 4.4, 23.6, HALL.x, 8.92, HALL.z); // vách tối sau hàng đấu củng, không để lọt trời qua khe mái
  add(main);

  // ——— Lối nhỏ Địa Tạng ———
  const row = new Kit(); row.at(-39.3, 0, 23, WEST, () => { jizo = T.jizoRow(row, { cols: lite ? 34 : 56, rows: 3, wheels: 0.85 }); });
  for (const [x, z, s] of [[-32.7, 34, 1], [-32.7, 22, 2], [-32.7, 10, 3], [-37.8, 6.5, 4]] as const) row.at(x, height(x, z), z, 0, () => T.stoneLantern(row, 'kasuga', { seed: s * 7, s: 0.92 }));
  const shy = put(row);

  // ——— Đồ gỗ, tường nhẹ, biển chữ ———
  const k = new StreetKit();
  for (const [a, b] of [[z1, 100.4], [95.8, 15]]) k.at(x1, 0, (a + b) / 2, WEST, () => plainWall(k, a - b));
  k.at(x0, 0, (z1 - 34) / 2, WEST, () => plainWall(k, z1 + 34));
  for (const z of [100.4, 95.8]) { k.box('#6d4636', 0.3, 3, 0.3, x1, 0, z); k.block(0.4, 0.4, x1, z, 3); } k.box('#6d4636', 0.26, 0.24, 5.8, x1, 2.62, 98.1);
  for (const e of [-1, 1]) k.at(x1 + e * 0.42, 2.98, 98.1, 0, () => { for (let i = 0; i < 9; i++) k.boxr(i % 2 ? '#535a60' : '#454b51', 1.02, 0.09, 0.68, 0, 0, -2.72 + i * 0.68, 0, 0, -e * 0.42); }); k.box('#3b4146', 0.26, 0.16, 6.2, x1, 3.14, 98.1);
  k.at(-14, 0, 150.2, 0, () => pillar(k, '大本山増上寺', 2.7)); k.at(13.6, 0, 150.2, 0, () => pillar(k, '浄土宗', 1.7));
  // Lối nghi lễ trước tam môn: ngưỡng đá ngang vỉa hè, hai đèn đá lớn, giàn đèn cúng dường hai bên thềm chính điện
  k.box('#8f897c', 25.6, 0.09, 0.5, 0, 0.12, 151.74); k.box('#cfc7b6', 25, 0.06, 0.9, 0, 0.03, 151.0); for (const e of [-1, 1]) { k.at(e * 11.7, 0.06, 149.2, 0, () => T.stoneLantern(k, 'tachi', { seed: 20 + e, s: 1.25 })); k.at(e * 21.6, 0, 80.4, 0, () => donationRack(k, 8.7, 3 + e)); }
  k.at(-17, 0, 121.4, WEST, () => P.temizuya(k)); k.block(2.2, 3, -17, 121.4, 2.5);
  k.at(-36.4, 0, 112, WEST, () => machiya(k, { w: 13, d: 7, tall: false, wall: '#efe6d4', tile: ['#5b6168', '#4d5359'], noren: { text: 'お守り', bg: '#5b3a78' }, sign: { text: '授与所', bg: '#efe2c4' }, lanterns: '#fff0c9' }));
  for (const [x, z, ry] of [[-14.4, 92.5, WEST], [22, 94.6, Math.PI], [16.8, 106, EAST]] as const) k.at(x, 0, z, ry, () => bench(k));
  // Miếu nhỏ cuối hàng tượng
  k.at(-39.4, 0, 38.6, WEST, () => {
    k.box('#8f8a7e', 2.6, 0.32, 2.2); for (const [x, z] of [[-1, -0.8], [1, -0.8], [-1, 0.8], [1, 0.8]]) k.box('#6d4636', 0.12, 2.3, 0.12, x, 0.3, z); k.roof(3.3, 2.9, 0.8, 2.55, { lift: 0.16, sag: 0.12, a: '#5b6168', b: '#4d5359' });
    k.at(0, 0.32, 0, 0, () => P.jizo(k, 1.25)); for (const e of [-0.62, 0.62]) { k.cyl('#7fa0b4', 0.06, 0.05, 0.22, e, 0.32, 0.7, 8); for (let i = 0; i < 4; i++) k.ball(['#f3a3ba', '#ffffff', '#f2c233'][i % 3], 0.06, e + Math.sin(i * 2) * 0.07, 0.62 + (i % 2) * 0.07, 0.7 + Math.cos(i * 2) * 0.07, 1, 1, 1, 0); }
    k.lantern('#fff0c9', 0.16, 0.36, 0, 2.2, 0.95); k.block(2.7, 2.3, 0, 0, 2.6);
  });
  add(k);

  return { group, bell, jizo, shy, floors: [T.placeFloor(gate.floor, GATE.x, 0, GATE.z), T.placeFloor(hall.floor, HALL.x, 0, HALL.z)] };
}
