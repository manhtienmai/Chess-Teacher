import * as THREE from 'three';
import * as C from '../city';
import type { Color, Kit } from '../kit';
import type { Lamps } from './skytree-ground';

type P3 = [number, number, number];
const LEN = 18.6, HULL = '#3a2a22', TRIM = '#8a3a2a', POST = '#5b3a28', CABIN = '#8a5a3a', DECK = 0.62;
/** Khoang khách từ đuôi thuyền tới `front`; phía trước là sàn mũi để ngồi ngắm cảnh. */
const BACK = -8.1, FRONT = 1.7;
/** Chỗ người chơi ngồi: trên chiếu ở sàn mũi. */
export const BOAT_SEAT: P3 = [0, DECK + 0.13, 5.7];
/** Khoang thuyền trong hệ của thuyền, để camera không chui vào. */
export const BOAT_CABIN = { x: 2.2, y: 3.15, z0: BACK - 0.6, z1: FRONT + 0.7 };

/** Khách ngồi bệt bên bàn: thân, đầu, tóc và tay áo, khoảng 150 tam giác. Mặt hướng +Z trước khi xoay. */
function guest(k: Kit, x: number, z: number, ry: number, robe: Color, hair: Color, bun = false) {
  k.at(x, DECK, z, ry, () => {
    k.put(new THREE.ConeGeometry(0.33, 0.26, 7), robe, 0, 0.13, 0.05, 0, 0, 0, 1.15, 1, 1.25);
    k.cyl(robe, 0.13, 0.22, 0.42, 0, 0.16, 0, 7); for (const s of [-1, 1]) k.boxr(robe, 0.13, 0.34, 0.15, s * 0.22, 0.42, 0.08, -0.7, 0, s * 0.2);
    k.box('#efe6d4', 0.1, 0.1, 0.02, 0, 0.46, 0.125);
    k.ball('#f0c8a8', 0.2, 0, 0.76, 0.02, 1, 1, 0.95); k.ball(hair, 0.215, 0, 0.81, -0.04, 1.02, 0.95, 1);
    if (bun) k.ball(hair, 0.09, 0, 1.03, -0.09, 1, 1, 1, 0);
  });
}

/** Thuyền mui dài, đèn lồng đỏ dưới hiên, mũi hướng +Z; y = 0 là mặt nước. */
export function yakatabune(k: C.StreetKit, L: Lamps, name: string) {
  // Vỏ thuyền: mười lát cắt, mũi hếch
  const beam = (z: number) => { const u = z / LEN + 0.5; return 2.05 * Math.min(1, 0.72 + u * 1.6, (1 - u) * 3.6 + 0.12); };
  const st = Array.from({ length: 13 }, (_, i) => { const u = i / 12, z = -LEN / 2 + u * LEN, w = beam(z), top = 0.72 + 0.8 * Math.max(0, (u - 0.8) / 0.2) ** 1.7 + 0.22 * Math.max(0, (0.12 - u) / 0.12); return { z, w, top }; });
  const pos: number[] = [], col: number[] = [], quad = (a: P3, b: P3, c: P3, d: P3, h: Color) => { const q = new THREE.Color(h); for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(q.r, q.g, q.b); } };
  for (let i = 0; i < 12; i++) {
    const a = st[i], b = st[i + 1];
    for (const s of [-1, 1]) {
      const v = (e: typeof a, f: number, y: number): P3 => [s * e.w * f, y, e.z], strip = (f0: number, y0: number, f1: number, y1: number, h: Color) => { const A = v(a, f0, y0), B = v(b, f0, y0), D = v(a, f1, y1), E = v(b, f1, y1); if (s > 0) quad(A, D, E, B, h); else quad(A, B, E, D, h); };
      strip(0.55, -0.5, 0.86, 0.05, '#2c201b'); strip(0.86, 0.05, 1, 0.72, HULL);
      const A = v(a, 1, 0.72), B = v(b, 1, 0.72), D = v(a, 1.02, a.top), E = v(b, 1.02, b.top), I = v(a, 0.94, a.top), J = v(b, 0.94, b.top), M = v(a, 0.94, DECK), N = v(b, 0.94, DECK);
      if (s > 0) { quad(A, D, E, B, TRIM); quad(D, I, J, E, '#a5543c'); quad(I, M, N, J, '#6f4a34'); } else { quad(A, B, E, D, TRIM); quad(D, E, J, I, '#a5543c'); quad(I, J, N, M, '#6f4a34'); }
    }
    quad([-a.w, DECK, a.z], [-b.w, DECK, b.z], [b.w, DECK, b.z], [a.w, DECK, a.z], i % 2 ? '#b08a64' : '#a98560');
  }
  const s0 = st[0]; quad([-s0.w, -0.5, s0.z], [-s0.w, s0.top, s0.z], [s0.w, s0.top, s0.z], [s0.w, -0.5, s0.z], HULL);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); k.put(g, null);

  // Khoang: vách thấp, cửa sổ mở nửa dưới, nửa trên là giấy dầu sáng, mái cong
  const cz = (BACK + FRONT) / 2, cl = FRONT - BACK, bays = 8;
  k.box('#c9b27e', 3.3, 0.05, cl, 0, DECK, cz);
  for (const s of [-1, 1]) {
    k.box(CABIN, 0.08, 0.5, cl, s * 1.7, DECK, cz); k.box(POST, 0.16, 0.08, cl + 0.1, s * 1.72, DECK + 0.5, cz);
    k.lit('#c98a48', 0.05, 0.44, cl - 0.2, s * 1.68, 1.84, cz); k.box(POST, 0.1, 0.06, cl, s * 1.7, 1.8, cz); k.box(POST, 0.12, 0.1, cl + 0.2, s * 1.7, 2.28, cz);
    for (let i = 0; i <= bays; i++) k.box(POST, 0.13, 1.24, 0.12, s * 1.7, DECK + 0.5, BACK + 0.06 + (i * (cl - 0.12)) / bays);
    for (let i = 0; i < bays * 3; i++) k.box(POST, 0.07, 0.44, 0.03, s * 1.715, 1.84, BACK + ((i + 0.5) * cl) / (bays * 3));
    k.box('#c5432e', 0.08, 0.2, cl + 0.6, s * 1.98, 2.36, cz + 0.1);
  }
  // Vách sau và vách trước; vách trước có rèm noren
  k.box(CABIN, 3.4, 1.7, 0.08, 0, DECK, BACK); k.lit('#c98a48', 2.2, 0.7, 0.05, 0, 1.34, BACK - 0.05); for (let i = -2; i <= 2; i++) k.box(POST, 0.05, 0.74, 0.07, i * 0.55, 1.32, BACK - 0.05);
  for (const s of [-1, 1]) { k.box(CABIN, 0.95, 1.7, 0.08, s * 1.22, DECK, FRONT); k.lit('#c98a48', 0.62, 0.8, 0.05, s * 1.24, 1.3, FRONT + 0.03); k.box(POST, 0.05, 0.84, 0.07, s * 1.24, 1.28, FRONT + 0.03); k.box(POST, 0.12, 1.72, 0.14, s * 0.74, DECK, FRONT); }
  k.label({ text: name, bg: '#26304c', fg: '#ffffff', split: Math.max(2, [...name].length), glow: 0.7, size: 0.62 }, 1.4, 0.5, 0, 2.06, FRONT + 0.06);
  // Trần sáng dịu, mái ngói
  k.lit('#e8b070', 2.6, 0.04, cl - 0.5, 0, 2.5, cz); for (let i = 0; i <= bays; i++) k.box(POST, 3.3, 0.08, 0.08, 0, 2.42, BACK + 0.06 + (i * (cl - 0.12)) / bays);
  for (let i = 0; i < 7; i++) { const x0 = -2.15 + (i * 4.3) / 7, x1 = x0 + 4.3 / 7, y = (x: number) => 2.92 - (x / 2.15) ** 2 * 0.44; k.boxr(i % 2 ? '#4c5b57' : '#55665f', Math.hypot(x1 - x0, y(x1) - y(x0)) + 0.02, 0.09, cl + 1.2, (x0 + x1) / 2, (y(x0) + y(x1)) / 2, cz, 0, 0, Math.atan2(y(x1) - y(x0), x1 - x0)); }
  k.box('#3a4744', 0.3, 0.14, cl + 1.3, 0, 2.92, cz);
  // Bàn tiệc dài, đĩa và cốc, khách ngồi hai bên
  k.box('#6f3b2c', 0.86, 0.06, cl - 1.8, 0, DECK + 0.36, cz); for (let i = 0; i < 4; i++) k.box(POST, 0.6, 0.36, 0.08, 0, DECK, BACK + 1.4 + (i * (cl - 2.8)) / 3);
  for (let i = 0; i < 11; i++) { const z = BACK + 1.2 + (i * (cl - 2.4)) / 10, s = i % 2 ? 1 : -1; k.cyl(['#e9e2d0', '#8fa9a0', '#d8432c'][i % 3], 0.12, 0.09, 0.04, s * 0.2, DECK + 0.42, z, 8); k.ball(['#e98a4a', '#f2c85a', '#7a9c4e'][i % 3], 0.07, s * 0.2, DECK + 0.48, z, 1, 0.6, 1, 0); k.cyl('#e8c050', 0.035, 0.03, 0.12, -s * 0.24, DECK + 0.42, z + 0.2, 6); }
  const robes = ['#3f5f9a', '#c8506a', '#4d7a5c', '#e0a54a', '#7a4a86', '#d8d0c0', '#b8452f', '#4a5a72'], hairs = ['#2a2024', '#3a2a24', '#241c22', '#6a4a36'];
  for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1; guest(k, s * 1.02, BACK + 1.5 + Math.floor(i / 2) * 2.15 + (s > 0 ? 0.55 : 0), (-s * Math.PI) / 2 + (((i * 37) % 10) - 5) * 0.06, robes[(i * 3 + name.length) % 8], hairs[(i * 5 + name.length) % 4], i % 3 === 0); }
  for (let i = 0; i < 4; i++) L.add(0, 2.1, BACK + 1.4 + (i * (cl - 2.8)) / 3, 2.6, 2.4, '#ffb872');
  // Lái đò đứng ở đuôi
  k.at(0.9, DECK, BACK - 0.62, 0.2, () => { k.cyl('#26407a', 0.15, 0.24, 0.82, 0, 0, 0, 7); k.cyl('#26407a', 0.1, 0.16, 0.42, 0, 0.8, 0, 7); k.ball('#dba67e', 0.21, 0, 1.4, 0.02); k.ball('#4a4644', 0.215, 0, 1.45, -0.04, 1, 0.8, 1); k.box('#f4efe4', 0.44, 0.06, 0.44, 0, 1.44, 0); });

  // Đèn lồng đỏ dưới hiên
  const red = '#c8281c', cream = '#e6cfae';
  for (const s of [-1, 1]) for (let i = 0; i < 13; i++) C.akachochin(k, s * 1.98, 2.04, BACK + 0.1 + (i * (cl - 0.2)) / 12, 0.4, i % 6 === 3 ? cream : red);
  for (const x of [-1.2, -0.42, 0.42, 1.2]) { C.akachochin(k, x, 2.06, FRONT + 0.52, 0.4, red); C.akachochin(k, x, 2.06, BACK - 0.48, 0.4, red); }
  for (const s of [-1, 1]) k.label({ text: name, bg: '#1d2742', fg: '#ffffff', glow: 0.8 }, 2.4, 0.4, s * 1.755, 0.9, 0.2, (s * Math.PI) / 2);

  // Sàn mũi: thảm đỏ, chiếu, bàn trà thấp, lan can son, cột đèn mũi
  k.box('#b8322a', 2.7, 0.025, 3.6, 0, DECK, 4.4); k.box('#b8322a', 1.9, 0.025, 0.8, 0, DECK, 6.6);
  k.box('#5b3a78', 0.74, 0.1, 0.74, 0, DECK + 0.04, BOAT_SEAT[2]); // đệm ngồi
  for (const z of [3.7, 5.42]) { k.box('#8ea763', 2.1, 0.05, 1.66, 0, DECK, z); for (const s of [-1, 1]) k.box('#2f4b3a', 0.07, 0.054, 1.66, s * 1.02, DECK, z); }
  k.box('#6f3b2c', 0.5, 0.05, 0.5, -0.8, DECK + 0.24, 5.2); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(POST, 0.05, 0.24, 0.05, -0.8 + a * 0.2, DECK, 5.2 + b * 0.2);
  for (const [x, z, c] of [[-0.9, 5.1, '#8fa9a0'], [-0.68, 5.3, '#e9e2d0']] as const) k.cyl(c, 0.045, 0.035, 0.08, x, DECK + 0.29, z, 8); for (let i = 0; i < 3; i++) k.ball(['#f3a3ba', '#f7f2e8', '#9fbf74'][i], 0.04, -0.92 + i * 0.075, DECK + 0.33, 5.32, 1, 1, 1, 0);
  for (const s of [-1, 1]) { const rail = (z: number) => s * (beam(z) - 0.16), gap = 1.02; for (let i = 0; i < 5; i++) { const z = 2.6 + i * gap; k.box(POST, 0.06, 0.44, 0.06, rail(z), DECK, z); if (i) k.rod(TRIM, 0.04, [rail(z - gap), DECK + 0.45, z - gap], [rail(z), DECK + 0.45, z]); } }
  k.cyl(POST, 0.035, 0.05, 1.5, 0.62, DECK, 7.7, 6); k.box(POST, 0.05, 0.05, 0.42, 0.62, DECK + 1.46, 7.86); C.akachochin(k, 0.62, 1.72, 8.02, 0.5, cream, '花');
  for (const s of [-1, 1]) for (const z of [-7, -4.6, -2.2, 0.4]) L.add(s * 2.7, 1.9, z, 3.6, 1.3, '#ff7a45');
  L.add(0, 2.2, FRONT + 1, 4, 1.7, '#ffb070'); L.add(0.6, 1.7, 7.4, 3.4, 1.5, '#ffc78a'); L.add(0, 2.2, BACK - 0.8, 3, 1.4, '#ff9a5a');
}
