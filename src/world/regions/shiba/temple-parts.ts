import * as THREE from 'three';
import { rng } from '../../../core/math';
import { akachochin, type StreetKit } from '../../city';
import { FONT, type Kit } from '../../kit';
import * as T from '../../temple-kit';
import { TEMPLE_TURN } from './layout';

/** Đồ và chi tiết riêng của chùa Zōjō-ji, dùng chung cho sân dưới, các điện và khu lăng. */

/** Hai hướng chính của chùa: mặt trước quay ra Hibiya-dōri, và mặt bên quay về lối đi chính. */
export const FRONT = TEMPLE_TURN - Math.PI / 2, SIDE = TEMPLE_TURN;
export const WOOD = '#6d4636', DARKWOOD = '#4b3329', PLASTER = '#efe9db', STONE = '#a9a396', TILES = '#565c62';

/** Đèn đồng cao: bệ đá tám cạnh, thân đồng xanh gỉ, lồng đèn sáng, mái cong có búp sen. */
export function bronzeLantern(k: Kit) {
  const B = '#55705f', D = '#3f5548', G = '#c39a3f', pts = (l: [number, number][]) => l.map(([x, y]) => new THREE.Vector2(x, y));
  k.cyl('#a29c8f', 0.95, 1.05, 0.3, 0, 0, 0, 8); k.cyl('#b1ab9d', 0.74, 0.86, 0.26, 0, 0.3, 0, 8);
  k.put(new THREE.LatheGeometry(pts([[0.52, 0], [0.56, 0.1], [0.3, 0.26], [0.2, 0.42], [0.17, 0.95], [0.25, 1.02], [0.25, 1.1], [0.17, 1.17], [0.2, 1.55], [0.4, 1.74], [0.56, 1.8], [0.56, 1.9], [0, 1.9]]), 12), B, 0, 0.56, 0);
  k.cyl(G, 0.262, 0.262, 0.05, 0, 1.59, 0, 12); k.lit('#ffd994', 0.56, 0.62, 0.56, 0, 2.5, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; k.at(0, 2.46, 0, a, () => { k.box(D, 0.07, 0.72, 0.07, 0.24, 0, 0.42); k.box(D, 0.5, 0.05, 0.03, 0, 0.32, 0.44); k.box(D, 0.03, 0.66, 0.03, 0, 0.03, 0.44); k.box(D, 0.5, 0.12, 0.03, 0, 0, 0.44); }); }
  k.put(new THREE.LatheGeometry(pts([[0, 0.02], [0.86, 0], [0.9, 0.09], [0.62, 0.2], [0.34, 0.42], [0.18, 0.66], [0.1, 0.72], [0.17, 0.82], [0.13, 0.96], [0, 1.12]]), 6), D, 0, 3.18, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; k.ball(G, 0.055, Math.sin(a) * 0.88, 3.27, Math.cos(a) * 0.88, 1, 1.2, 1, 0); } k.ball(G, 0.1, 0, 4.32, 0, 1, 1.4, 1, 1);
  k.lamp(0, 2.82, 0, 3.4); k.block(1.7, 1.7, 0, 0, 3.6);
}

/** Giàn đèn lồng cúng dường: hai hàng đèn giấy mang tên người tặng, sáng ấm về đêm. */
export function donationRack(k: StreetKit, len: number, seed: number) {
  const n = Math.round(len / 0.62), names = ['松', '竹', '梅', '桜', '芝', '港', '東', '山', '川', '本', '田', '森'], r = rng(seed);
  for (const x of [-len / 2, 0, len / 2]) { k.box(WOOD, 0.16, 2.75, 0.16, x, 0, 0); k.box('#8c877c', 0.4, 0.16, 0.4, x, 0, 0); } for (const y of [0.5, 1.46, 2.42]) k.box(WOOD, len, 0.09, 0.1, 0, y, 0);
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) k.boxr(i % 2 ? '#535a60' : '#454b51', len / n + 0.02, 0.06, 0.52, -len / 2 + ((i + 0.5) * len) / n, 2.82, e * 0.2, e * 0.42); k.box('#3b4146', len + 0.3, 0.1, 0.16, 0, 2.93, 0);
  for (const y of [1.08, 2.04]) for (let i = 0; i < n; i++) { const x = -len / 2 + ((i + 0.5) * len) / n; akachochin(k, x, y, 0.02, 0.5, i % 5 === 2 ? '#d99a6c' : '#d8b57c', names[Math.floor(r() * 12)]); }
  k.label({ text: '献灯', bg: WOOD, fg: '#f3e6c8', glow: 0.3, size: 0.7 }, 0.9, 0.36, 0, 2.62, 0.075); k.block(len + 0.2, 0.5, 0, 0, 2.6);
}

/** Bia đá vuông khắc tên theo hàng dọc, mặt chữ hướng +Z. */
export function pillar(k: StreetKit, text: string, h: number, w = 0.62) {
  k.box('#8f8a7e', w + 0.38, 0.3, w + 0.38); k.box('#b3ada0', w, h, w, 0, 0.3); k.put(new THREE.ConeGeometry(w * 0.71, w * 0.48, 4), '#a49e91', 0, h + 0.3 + w * 0.24, 0, 0, Math.PI / 4);
  k.label({ key: `bia${text}`, res: 200, glow: 0.12, draw: (c, W, H) => { c.fillStyle = '#b3ada0'; c.fillRect(0, 0, W, H); c.fillStyle = '#33302c'; c.textAlign = 'center'; c.textBaseline = 'middle'; const s = H / text.length; c.font = `800 ${Math.min(W * 0.86, s * 0.86)}px ${FONT.body}`; [...text].forEach((ch, i) => c.fillText(ch, W / 2, s * (i + 0.5))); } }, w * 0.8, h * 0.84, 0, 0.3 + h * 0.5, w / 2 + 0.005);
  k.block(w + 0.4, w + 0.4, 0, 0, h);
}
/** Bia đá dẹt trên bệ, không khắc chữ đọc được. */
export function stele(k: Kit, seed: number) {
  const r = rng(seed + 5), h = 1.1 + r() * 0.9, w = 0.6 + r() * 0.35, c = ['#8f8b80', '#7f8480', '#a39d90'][seed % 3];
  k.box('#8a857a', w + 0.5, 0.26, 0.7); k.box('#9c968a', w + 0.24, 0.2, 0.5, 0, 0.26); k.boxr(c, w, h, 0.18, 0, 0.44 + h / 2, 0, 0, 0, 0); k.put(new THREE.CylinderGeometry(w / 2, w / 2, 0.18, 14, 1, false, -Math.PI / 2, Math.PI), c, 0, 0.44 + h, 0, Math.PI / 2, 0, 0);
  k.box('#6e6a61', w * 0.5, h * 0.62, 0.02, 0, 0.44 + h * 0.2, 0.095); k.block(w + 0.4, 0.6, 0, 0, h);
}
/** Biển gỗ giới thiệu: tên lớn, dòng phụ nhỏ. Mặt hướng +Z. */
export function plate(k: StreetKit, text: string, sub: string) {
  for (const e of [-0.5, 0.5]) k.box(DARKWOOD, 0.08, 1.3, 0.08, e); k.box('#d9c39a', 1.16, 0.62, 0.05, 0, 0.66, 0.02); k.boxr(DARKWOOD, 1.4, 0.05, 0.26, 0, 1.36, 0.02, 0.12); k.label({ text, sub, bg: '#d9c39a', fg: '#36241b', glow: 0.14, size: 0.56 }, 1.1, 0.56, 0, 0.97, 0.05); k.block(1.2, 0.24, 0, 0, 1.3);
}

/** Thân nhà gỗ trát trắng kiểu chùa: cột, xà, ván chân tường, ô chấn song. Tâm ở gốc, mặt trước +Z; `open` là số gian cửa ở giữa mặt trước. */
export function timberHall(k: StreetKit, o: { w: number; d: number; h: number; y?: number; bay?: number; open?: number; wood?: string; plaster?: string; glow?: boolean; seed?: number }) {
  const { w, d, h, y = 0, bay = 2.6, open = 1, wood = WOOD, plaster = PLASTER, glow = true, seed = 1 } = o, r = rng(seed * 13);
  k.box(plaster, w - 0.12, h, d - 0.12, 0, y, 0);
  for (const [len, dep, ry, front] of [[w, d, 0, true], [d, w, Math.PI / 2, false], [w, d, Math.PI, false], [d, w, -Math.PI / 2, false]] as const) k.at(0, y, 0, ry, () => {
    const n = Math.max(1, Math.round(len / bay)), s = len / n, z = dep / 2 - 0.02;
    for (let i = 0; i <= n; i++) k.box(wood, 0.24, h, 0.24, -len / 2 + i * s, 0, z - 0.04); for (const [q, t] of [[h - 0.24, 0.24], [h * 0.66, 0.16], [0, 0.22]]) k.box(wood, len, t, 0.2, 0, q, z);
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + (i + 0.5) * s, door = front && Math.abs(i - (n - 1) / 2) < open / 2;
      if (door) { k.box(DARKWOOD, s - 0.3, h * 0.66 - 0.2, 0.08, x, 0.2, z); for (let j = 0; j < 4; j++) for (const [a, b] of [[0.32, 0.62], [0.68, 0.94]]) (glow ? k.lit('#ffd9a0', (s - 0.3) / 4 - 0.12, h * 0.66 * (b - a), 0.02, x - (s - 0.3) / 2 + ((j + 0.5) * (s - 0.3)) / 4, h * 0.66 * a, z + 0.045) : k.box(plaster, (s - 0.3) / 4 - 0.12, h * 0.66 * (b - a), 0.02, x - (s - 0.3) / 2 + ((j + 0.5) * (s - 0.3)) / 4, h * 0.66 * a, z + 0.045)); }
      else { k.box(wood, s - 0.26, h * 0.2, 0.08, x, 0.2, z); if (r() < 0.62) { k.box(DARKWOOD, s * 0.62, h * 0.3, 0.06, x, h * 0.31, z); for (let j = 0; j < 7; j++) k.box(wood, 0.06, h * 0.3, 0.06, x - s * 0.28 + (j * s * 0.56) / 6, h * 0.31, z + 0.05); } }
    }
  });
}
/** Mái chùa kiểu cách nhẹ, dùng lại `irimoya` của bộ dựng chùa. */
export const cover = (k: Kit, o: T.RoofSpec) => T.irimoya(k, { trim: WOOD, tile: TILES, tileDark: '#3c4247', rafter: 0.62, pitch: 0.62, ...o });

/** Nhà bê tông mái ngói kiểu chùa thời nay: khung cột, ban công chạy quanh, sảnh vào giữa mặt trước. `lengthwise`: nóc mái chạy dọc theo chiều sâu. */
export function concreteHall(k: StreetKit, o: { w: number; d: number; floors: number; storey?: number; roof: number; name: string; lengthwise?: boolean; porch?: number }) {
  const { w: W, d: D, floors, storey = 4.4, roof, name, lengthwise = D > W, porch = 5.2 } = o, C = '#e6e0d2', F = '#8a7b6a', dark = '#46525c', H = floors * storey + 0.6;
  k.box('#b9b3a5', W + 1.2, 1.3, D + 1.2, 0, -0.6, 0); k.box(C, W, H, D, 0, 0.6, 0);
  for (const [len, dep, ry] of [[W, D, 0], [D, W, Math.PI / 2], [W, D, Math.PI], [D, W, -Math.PI / 2]] as const) k.at(0, 0.6, 0, ry, () => {
    const n = Math.round(len / 3.4), s = len / n, z = dep / 2; for (let i = 0; i <= n; i++) k.box(F, 0.42, H, 0.36, -len / 2 + i * s, 0, z);
    for (let f = 1; f <= floors; f++) { const y = f * storey - 0.2; k.box(F, len + 0.4, 0.44, 0.4, 0, y, z); if (f === floors) continue; k.box('#d4ccbb', len + 1.6, 0.16, 1.1, 0, y + 0.44, z + 0.5); for (let i = 0; i < n * 3; i++) k.box(F, 0.07, 0.8, 0.07, -len / 2 + ((i + 0.5) * s) / 3, y + 0.6, z + 0.95); k.box(F, len + 1.6, 0.09, 0.1, 0, y + 1.4, z + 0.95); }
    for (let i = 0; i < n; i++) for (let f = 0; f < floors; f++) { if (!ry && !f && Math.abs(i - (n - 1) / 2) < porch / 5.2) continue; const x = -len / 2 + (i + 0.5) * s, y = f * storey + 0.9, on = (i * 7 + ry * 3 + f * 22 + 4.5) % 3 < 1.1; if (on) k.lit('#ffe0a8', s - 1, 2.5, 0.06, x, y, z + 0.02); else k.box(dark, s - 1, 2.5, 0.06, x, y, z + 0.02); for (const e of [-0.25, 0.25]) k.box('#d9d2c2', 0.06, 2.5, 0.1, x + e * (s - 1), y, z + 0.04); }
  });
  k.at(0, 0, 0, lengthwise ? Math.PI / 2 : 0, () => { const a = lengthwise ? D : W, b = lengthwise ? W : D; cover(k, { w: a + 4.6, d: b + 4, y: H + 0.6, h: roof, ridge: a - b * 0.45, body: { w: a, d: b }, reach: 0.9, trim: F }); });
  const z = D / 2, q = porch / 2 - 0.3; k.box(F, porch, 0.3, 3, 0, 3.7, z + 1.5); for (const e of [-1, 1]) k.box(F, 0.3, 3.7, 0.3, e * q, 0, z + 2.8); for (let i = 0; i < 4; i++) k.box('#b3ac9e', porch + 0.2, 0.16, 0.5, 0, 0.5 - i * 0.16, z + 0.7 + i * 0.4);
  k.lit('#ffe6b8', porch - 1.8, 2.5, 0.06, 0, 0.7, z + 0.03); for (const x of [-0.32, 0, 0.32]) k.box(F, 0.1, 2.5, 0.1, x * (porch - 1.8), 0.7, z + 0.06); k.box('#4a3a30', 2.3, 0.7, 0.08, 0, 4, z + 2.97); k.label({ text: name, bg: '#4a3a30', fg: '#f1e2bd', glow: 0.3, size: 0.68 }, 2.2, 0.6, 0, 4.35, z + 3.02);
  k.block(W + 1.2, D + 1.2, 0, 0, H); for (const e of [-1, 1]) k.block(0.4, 0.4, e * q, z + 2.8, 3.7); k.pool(0, z + 3, 3.4, '#ffd9a4', 0.32); k.lamp(0, 3, z + 2, 3.4);
}
