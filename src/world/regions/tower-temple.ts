import * as THREE from 'three';
import { machiya } from '../buildings';
import { StreetKit } from '../city';
import { Kit, FONT } from '../kit';
import * as P from '../props';
import type { Sky } from '../sky';
import * as T from '../temple-kit';
import { GATE, HALL, PRECINCT, height } from './tower-layout';

export interface Temple {
  /** Mọi công trình của chùa, trừ hàng tượng nhỏ. */
  group: THREE.Group;
  bell: T.BellTower; jizo: T.JizoRow;
  /** Chỉ hiện khi tới gần: các hàng tượng nhỏ nằm khuất sau chính điện. */
  shy: THREE.Group;
  floors: T.Floor[];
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
  add(front);

  // ——— Sân chùa ———
  const court = new Kit();
  court.at(24.4, 0, 118, EAST, () => { bell = T.bellTower(court, { s: 1.5 }); });
  court.at(0, 0, 93, 0, () => { burner = T.incenseBurner(court); });
  const rows: [number, number][] = [[115, 2], [104, 3], [82.5, 4]];
  for (const [z, s] of rows) for (const e of [-1, 1]) court.at(e * 6.4, 0, z, 0, () => T.stoneLantern(court, 'tachi', { seed: s * 3 + e, s: 1.06 }));
  T.banners(court, [-1, 1].flatMap((e) => [0, 1].map((i) => ({ x: e * (14.6 + i * 3), z: 76.8, ry: 0 }))), { text: '大本山増上寺', bg: '#5b3a78', h: 4.4, w: 0.72 });
  court.at(-19.4, 0, 101.5, WEST, () => T.omikujiRack(court, { w: 2.2 })); court.at(-22.6, 0, 106.2, WEST, () => T.omikujiChest(court));
  for (const [x, z, s] of [[-27.5, 86, 1], [-30.8, 60, 2], [-31.2, 44, 3], [28.4, 84, 4], [29, 62, 5]] as const) court.at(x, 0, z, 0, () => T.stoneLantern(court, 'kasuga', { seed: s * 5 }));
  add(court);
  group.add(new T.Smoke([burner.smoke], sky.uniforms(), { height: 4.2, alpha: 0.5 }).mesh);

  // ——— Chính điện ———
  const main = new Kit(); main.at(HALL.x, 0, HALL.z, 0, () => { hall = T.daiden(main, { h: HALL.h, lite: true }); }); add(main);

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
  k.at(-17, 0, 121.4, WEST, () => P.temizuya(k)); k.block(2.2, 3, -17, 121.4, 2.5);
  k.at(-36.4, 0, 112, WEST, () => machiya(k, { w: 13, d: 7, tall: false, wall: '#efe6d4', tile: ['#5b6168', '#4d5359'], noren: { text: 'お守り', bg: '#5b3a78' }, sign: { text: '授与所', bg: '#efe2c4' }, lanterns: '#fff0c9' }));
  for (const [x, z, ry] of [[-13.4, 86.5, 0.3], [15.6, 88, -0.35], [16.8, 106, EAST]] as const) k.at(x, 0, z, ry, () => bench(k));
  // Miếu nhỏ cuối hàng tượng
  k.at(-39.4, 0, 38.6, WEST, () => {
    k.box('#8f8a7e', 2.6, 0.32, 2.2); for (const [x, z] of [[-1, -0.8], [1, -0.8], [-1, 0.8], [1, 0.8]]) k.box('#6d4636', 0.12, 2.3, 0.12, x, 0.3, z); k.roof(3.3, 2.9, 0.8, 2.55, { lift: 0.16, sag: 0.12, a: '#5b6168', b: '#4d5359' });
    k.at(0, 0.32, 0, 0, () => P.jizo(k, 1.25)); for (const e of [-0.62, 0.62]) { k.cyl('#7fa0b4', 0.06, 0.05, 0.22, e, 0.32, 0.7, 8); for (let i = 0; i < 4; i++) k.ball(['#f3a3ba', '#ffffff', '#f2c233'][i % 3], 0.06, e + Math.sin(i * 2) * 0.07, 0.62 + (i % 2) * 0.07, 0.7 + Math.cos(i * 2) * 0.07, 1, 1, 1, 0); }
    k.lantern('#fff0c9', 0.16, 0.36, 0, 2.2, 0.95); k.block(2.7, 2.3, 0, 0, 2.6);
  });
  add(k);

  return { group, bell, jizo, shy, floors: [T.placeFloor(gate.floor, GATE.x, 0, GATE.z), T.placeFloor(hall.floor, HALL.x, 0, HALL.z)] };
}

/** Ghế gỗ công viên, mặt ngồi hướng +Z. */
export function bench(k: Kit) {
  for (const z of [-0.14, 0.02, 0.18]) k.box('#a67a52', 1.8, 0.05, 0.13, 0, 0.42, z); for (const y of [0.62, 0.8]) k.boxr('#a67a52', 1.8, 0.12, 0.04, 0, y, -0.27, -0.14);
  for (const e of [-0.72, 0.72]) { k.box('#474c50', 0.07, 0.42, 0.44, e, 0, 0); k.boxr('#474c50', 0.06, 0.5, 0.05, e, 0.66, -0.29, -0.14); } k.block(1.9, 0.6, 0, -0.02, 0.8);
}
