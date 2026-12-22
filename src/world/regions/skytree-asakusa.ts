import * as THREE from 'three';
import { rng } from '../../core/math';
import * as B from '../buildings';
import * as C from '../city';
import { FONT, Kit, type Color } from '../kit';
import { pagoda, pagodaFar, pagodaFloor } from '../landmarks/pagoda';
import * as P from '../props';
import * as T from '../temple-kit';
import type { Lamps } from './skytree-ground';
import { kimonoShop, senbeiShop, shopRow, subway } from './skytree-shops';
import { CROSS, GARDEN, HALL, HOZO, KAMI, LANE, PAGODA, POND, SAKASA, SHIDARE, pondDist } from './skytree-layout';

const WEST = Math.PI / 2, EAST = -Math.PI / 2, BACK = Math.PI; // mặt tiền quay về +X, -X, -Z
const RED = '#c5432e', RED_D = '#8e2c24', GOLD = '#c9a24a';

// ——— Phố Kaminarimon-dōri ———
/** 駅名標 kiểu tàu điện ngầm. */
const stationPlate = (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#f39700'; c.fillRect(0, h * 0.62, w, h * 0.13);
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(w * 0.12, h * 0.27, h * 0.19, 0, 7); c.fill(); c.strokeStyle = '#f39700'; c.lineWidth = h * 0.06; c.stroke();
  c.fillStyle = '#1c2233'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `800 ${h * 0.13}px ${FONT.body}`; c.fillText('G', w * 0.12, h * 0.2); c.fillText('19', w * 0.12, h * 0.35);
  c.font = `${h * 0.32}px ${FONT.display}`; c.fillText('浅草', w * 0.52, h * 0.25);
  c.font = `800 ${h * 0.12}px ${FONT.body}`; c.fillText('あさくさ   Asakusa', w * 0.52, h * 0.51);
  c.font = `800 ${h * 0.12}px ${FONT.body}`; c.textAlign = 'left'; c.fillText('◀ とうきょうタワー', w * 0.03, h * 0.875);
  c.textAlign = 'right'; c.fillText('スカイツリー前', w * 0.97, h * 0.875);
};

/** Biển tên ga đứng riêng, hai chân thép. */
function stationSign(k: C.StreetKit) {
  for (const s of [-1, 1]) k.box('#dfe3e4', 0.1, 2.15, 0.1, s * 1.5);
  k.box('#dfe3e4', 3.3, 1.2, 0.09, 0, 0.92, 0);
  for (const s of [1, -1]) k.label({ key: 'ekimei', glow: 0.7, res: 260, draw: stationPlate, text: undefined }, 3.14, 1.08, 0, 1.52, s * 0.055, s > 0 ? 0 : BACK);
  k.block(3.4, 0.3, 0, 0, 2);
}

/** 人力車: xe kéo sơn đen, mui đỏ, bánh nan lớn. Càng xe chìa về +Z. */
function rickshaw(k: Kit) {
  const lac = '#1d1a1f', red = '#b8322a';
  for (const s of [-1, 1]) {
    k.put(new THREE.TorusGeometry(0.6, 0.032, 5, 22), lac, s * 0.62, 0.63, -0.1, 0, WEST); k.put(new THREE.TorusGeometry(0.57, 0.018, 4, 22), GOLD, s * 0.62, 0.63, -0.1, 0, WEST);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI; k.rod('#7a2a22', 0.012, [s * 0.62, 0.63 + Math.sin(a) * 0.58, -0.1 + Math.cos(a) * 0.58], [s * 0.62, 0.63 - Math.sin(a) * 0.58, -0.1 - Math.cos(a) * 0.58], 4); }
    k.put(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8), GOLD, s * 0.62, 0.63, -0.1, 0, 0, WEST);
    k.rod(lac, 0.028, [s * 0.38, 0.62, -0.3], [s * 0.34, 0.5, 1.2], 6); k.rod(lac, 0.028, [s * 0.34, 0.5, 1.2], [s * 0.3, 0.12, 2.05], 6);
  }
  k.rod(lac, 0.025, [-0.3, 0.12, 2.05], [0.3, 0.12, 2.05], 6); k.rod(lac, 0.03, [-0.62, 0.63, -0.1], [0.62, 0.63, -0.1], 6);
  k.box(lac, 0.98, 0.1, 0.95, 0, 0.66, 0.05); k.box(red, 0.92, 0.16, 0.6, 0, 0.92, -0.12); k.box(lac, 0.98, 0.18, 0.66, 0, 0.75, -0.12);
  k.boxr(red, 0.92, 0.66, 0.13, 0, 1.36, -0.46, -0.16); k.boxr(lac, 1.0, 0.72, 0.06, 0, 1.36, -0.55, -0.16);
  for (const s of [-1, 1]) { k.box(lac, 0.07, 0.4, 0.62, s * 0.47, 0.86, -0.12); k.box(GOLD, 0.08, 0.03, 0.64, s * 0.47, 1.25, -0.12); }
  for (let i = 0; i < 5; i++) { const a = -0.25 + i * 0.36, b = a + 0.36, q = (t: number, r: number): [number, number] => [1.45 + Math.sin(t) * r, -0.45 + Math.cos(t + Math.PI / 2) * -r]; const [y0, z0] = q(a, 0.75), [y1, z1] = q(b, 0.75); k.boxr(i % 2 ? '#a92c26' : red, 1.06, Math.hypot(y1 - y0, z1 - z0) + 0.03, 0.035, 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, y1 - y0)); }
  k.box('#efe2c8', 0.5, 0.06, 0.4, 0, 0.71, 0.5);
}

/** Bảng bản đồ khu phố: sông, cầu, cổng, tháp. Mặt hướng +Z. */
function mapBoard(k: C.StreetKit) {
  for (const s of [-1, 1]) k.box('#6a4632', 0.12, 2.1, 0.12, s * 1.05);
  k.box('#6a4632', 2.3, 1.36, 0.1, 0, 0.72, 0);
  k.box('#5d676c', 2.6, 0.1, 0.5, 0, 2.12, 0.02);
  k.label({ key: 'map', glow: 0.7, res: 240, draw: (c, w, h) => {
    c.fillStyle = '#f3ead2'; c.fillRect(0, 0, w, h); c.fillStyle = '#9cc6d2'; c.fillRect(0, h * 0.3, w, h * 0.2);
    c.strokeStyle = '#f2b7c5'; c.lineWidth = h * 0.035; for (const y of [0.27, 0.53]) { c.beginPath(); c.moveTo(0, h * y); c.lineTo(w, h * y); c.stroke(); }
    c.strokeStyle = '#c5432e'; c.lineWidth = h * 0.04; c.beginPath(); c.moveTo(w * 0.78, h * 0.25); c.lineTo(w * 0.78, h * 0.56); c.stroke(); c.beginPath(); c.moveTo(w * 0.68, h * 0.78); c.lineTo(w * 0.36, h * 0.78); c.stroke();
    c.fillStyle = '#c5432e'; c.fillRect(w * 0.67, h * 0.72, w * 0.035, h * 0.12); c.fillRect(w * 0.31, h * 0.7, w * 0.05, h * 0.16);
    c.fillStyle = '#5f7f96'; c.beginPath(); c.moveTo(w * 0.55, h * 0.03); c.lineTo(w * 0.575, h * 0.22); c.lineTo(w * 0.525, h * 0.22); c.fill();
    c.fillStyle = '#2a2430'; c.textAlign = 'center'; c.font = `800 ${h * 0.075}px ${FONT.body}`;
    for (const [t, x, y] of [['スカイツリー', 0.7, 0.14], ['隅田川', 0.3, 0.42], ['吾妻橋', 0.89, 0.42], ['雷門', 0.76, 0.8], ['仲見世', 0.52, 0.9], ['浅草寺', 0.2, 0.8], ['現在地', 0.89, 0.93]] as const) c.fillText(t, w * x, h * y);
    c.fillStyle = '#e0402f'; c.beginPath(); c.arc(w * 0.8, h * 0.91, h * 0.025, 0, 7); c.fill();
  } }, 2.14, 1.22, 0, 1.4, 0.06);
  k.block(2.4, 0.3, 0, 0, 2);
}

export function buildAvenue(k: C.StreetKit, L: Lamps) {
  // Ánh đèn cửa hàng tràn ra vỉa hè
  for (let z = 27; z < 104; z += 5.2) if (Math.abs(z - KAMI.z) > 9) { L.add(78.6, 2.0, z, 6.6, 0.95, '#ffb46a'); L.add(114.4, 2.2, z, 7, 0.9, '#ffc07a'); }
  for (const x of [80, 86, 92, 97]) L.add(x, 2.0, 105.2, 6, 0.8, '#ffb46a');
  // Hai tiệm gỗ sát cổng: thuê kimono và bánh gạo nướng; xa hơn là nhà thấp để không che tháp khi đi trong Nakamise
  k.at(73.1, 0, 52.4, WEST, () => kimonoShop(k, L)); k.at(73.1, 0, 75.8, WEST, () => senbeiShop(k, L));
  k.at(76.2, 0, 36.6, WEST, () => shopRow(k, 24.4, { seed: 5, floors: [2, 3] }));
  k.at(76.2, 0, 93, WEST, () => shopRow(k, 27.2, { seed: 9, floors: [2, 3] }));
  k.at(116.4, 0, 80, EAST, () => shopRow(k, 52, { seed: 14, floors: [5, 8], depth: 11 }));
  k.at(122.6, 0, 44, EAST, () => C.towerBlock(k, { w: 17, d: 12.4, floors: 9, seed: 38, name: 'すみだビル' })); k.at(122.2, 0, 26, EAST, () => C.towerBlock(k, { w: 16, d: 12, floors: 7, seed: 39, name: '吾妻ホテル' }));
  k.at(88, 0, 107.4, BACK, () => shopRow(k, 23.6, { seed: 21, floors: [4, 6], depth: 9 }));
  // Đoạn phố phía sau, chỉ thấy từ xa
  for (let i = 0; i < 3; i++) {
    k.at(92.2, 0, 135 + i * 17, WEST, () => C.towerBlock(k, { w: 16, d: 13, floors: 9 + ((i * 5) % 4), seed: 31 + i, name: ['浅草ビル', '雷門ビル', '隅田ビル'][i] }));
    k.at(121.5, 0, 121 + i * 18, EAST, () => C.towerBlock(k, { w: 17, d: 13, floors: 10 + ((i * 3) % 4), seed: 41 + i, name: ['花川戸ビル', '駒形ビル', '並木ビル'][i] }));
  }
  k.at(106, 0, 186, BACK, () => C.towerBlock(k, { w: 24, d: 14, floors: 13, seed: 51, name: '東京ホテル' }));
  // Đèn đường thấp, băng chỉ phố
  for (const z of [30, 46, 81, 95]) for (const x of [79.2, 99.2]) L.add(x, 3.6, z, 12, 1.5, '#ffad66'), k.at(x, 0, z, x < 90 ? WEST : EAST, () => { C.streetLamp(k, 'post', '#5a3a34'); k.box('#5a3a34', 0.05, 0.05, 0.62, 0, 3.05, 0.32); k.label({ text: '雷門通り', bg: RED, fg: '#fff7e6', vertical: true, glow: 0.7 }, 0.42, 1.35, 0.03, 2.33, 0.36, WEST); });
  for (const z of [26, 42, 58, 74, 90, 106]) k.at(100.5, 0, z, WEST, () => C.guardPipe(k, 7.5, false, '#7a3a30'));
  for (const z of [77.2, 101]) k.at(98.4, 0, z, WEST, () => { k.box('#8f8a80', 2.2, 0.34, 1.5); k.box('#6b5a48', 1.96, 0.02, 1.26, 0, 0.33, 0); k.block(2.2, 1.5, 0, 0, 0.6); });
  k.at(88.5, 0, 99.4, BACK, () => subway(k));
  k.at(98.5, 0, 91.2, EAST, () => stationSign(k)); // dọc mép đường, không chắn lối nhìn về cổng và tháp
  k.at(82.4, 0, 97.4, BACK, () => mapBoard(k));
  k.at(80.7, 0, 72.2, 0.9, () => rickshaw(k)); k.at(81.2, 0, 56.4, 1.9, () => rickshaw(k));
  k.block(2, 2.4, 81, 72.4, 1); k.block(2.4, 2, 81.6, 56.2, 1);
  // Bồn tròn có băng ngồi quanh gốc anh đào rủ
  k.cyl('#b9b1a2', 2.1, 2.15, 0.42, SHIDARE.x, 0, SHIDARE.z, 20); k.cyl('#b5805a', 2.15, 2.15, 0.06, SHIDARE.x, 0.42, SHIDARE.z, 20); k.cyl('#7f9a58', 1.5, 1.6, 0.14, SHIDARE.x, 0.46, SHIDARE.z, 16);
  L.add(SHIDARE.x + 1.8, 0.6, SHIDARE.z + 1.2, 7, 1.6, '#ff9d7a'); L.add(SHIDARE.x - 1.6, 0.6, SHIDARE.z - 1.4, 7, 1.6, '#ff9d7a');
  k.at(98.9, 0, 66, EAST, () => C.busStop(k, '雷門前'));
  for (const [x, z, c] of [[78.3, 87, '#d8432c'], [78.3, 88.3, '#2f6fb5']] as const) k.at(x - 0.6, 0, z, WEST, () => { P.vending(k, c, c === '#d8432c' ? 'つめたい' : 'あたたかい'); k.block(1.2, 0.9, 0, 0, 2); });
}

// ——— Nakamise ———
const KINDS: T.StallKind[] = ['senbei', 'fans', 'charms', 'sweets', 'toys', 'tea', 'masks', 'dango'];
const NAMES = ['あられ 金太', '扇 文せん', 'かんざし 花', '人形焼 福', 'おもちゃ 助', 'お茶 みどり', '面 しげ', 'だんご 桃', 'てぬぐい 藍', '豆の木', '和がさ 松', '風りん 涼', 'くし 十三', 'ゆかた 雪', 'まめ大福'];
/** Vị trí tâm từng gian hàng của một dãy. */
export const BAYS = LANE.runs.flatMap(([a, b]) => Array.from({ length: Math.round((b - a) / LANE.bay) }, (_, i) => a + (i + 0.5) * LANE.bay));
export const kindAt = (i: number, side: -1 | 1) => KINDS[(i * 3 + (side > 0 ? 5 : 0)) % KINDS.length];

/** Tranh vẽ trên vách đầu dãy, nối tiếp truyền thống vẽ cửa cuốn ở Nakamise: sông, cầu, hoa, trăng, sóng. */
export const mural = (n: number) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  const sky = [['#f3d9b8', '#e8a48c'], ['#21315f', '#5a6aa6'], ['#cfe4e4', '#f6e3cf'], ['#f0c9a0', '#c8607a']][n % 4], g = c.createLinearGradient(0, 0, 0, h), r = rng(n * 7 + 3);
  g.addColorStop(0, sky[n % 4 === 1 ? 0 : 0]); g.addColorStop(1, sky[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const disc = (x: number, y: number, q: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); };
  disc(w * [0.7, 0.26, 0.62, 0.34][n % 4], h * 0.3, h * 0.13, n % 4 === 1 ? '#f7efd0' : '#d8432c');
  if (n % 4 === 0 || n % 4 === 2) { c.fillStyle = '#5d7f9e'; c.beginPath(); c.moveTo(w * 0.05, h * 0.74); c.quadraticCurveTo(w * 0.26, h * 0.6, w * 0.32, h * 0.38); c.lineTo(w * 0.42, h * 0.38); c.quadraticCurveTo(w * 0.5, h * 0.6, w * 0.74, h * 0.74); c.fill(); c.fillStyle = '#fbf7ee'; c.beginPath(); c.moveTo(w * 0.29, h * 0.47); c.lineTo(w * 0.32, h * 0.38); c.lineTo(w * 0.42, h * 0.38); c.lineTo(w * 0.45, h * 0.47); c.lineTo(w * 0.41, h * 0.44); c.lineTo(w * 0.37, h * 0.5); c.lineTo(w * 0.33, h * 0.44); c.fill(); }
  else { c.fillStyle = '#2c2540'; for (let i = 0; i < 5; i++) { const q = 1 - i * 0.13, y = h * (0.7 - i * 0.085); c.beginPath(); c.moveTo(w * 0.74 - w * 0.13 * q, y); c.quadraticCurveTo(w * 0.74, y - h * 0.045, w * 0.74 + w * 0.13 * q, y); c.lineTo(w * 0.74 + w * 0.09 * q, y - h * 0.03); c.lineTo(w * 0.74 - w * 0.09 * q, y - h * 0.03); c.fill(); c.fillRect(w * 0.74 - w * 0.06 * q, y - h * 0.09, w * 0.12 * q, h * 0.09); } c.fillRect(w * 0.735, h * 0.16, w * 0.01, h * 0.12); }
  c.fillStyle = '#c5432e'; c.beginPath(); c.moveTo(w * 0.1, h * 0.8); c.quadraticCurveTo(w * 0.45, h * 0.62, w * 0.86, h * 0.8); c.lineTo(w * 0.86, h * 0.84); c.quadraticCurveTo(w * 0.45, h * 0.67, w * 0.1, h * 0.84); c.fill();
  for (let j = 0; j < 4; j++) for (let i = 0; i < 13; i++) { const x = (i + (j % 2) * 0.5) * w * 0.083, y = h * (0.86 + j * 0.05); for (const [q, f] of [[1, '#2f5c86'], [0.68, '#f2efe2'], [0.4, '#2f5c86']] as const) { c.fillStyle = f; c.beginPath(); c.arc(x, y, w * 0.045 * q, Math.PI, 0); c.fill(); } }
  c.strokeStyle = '#4a332c'; c.lineWidth = h * 0.022; c.lineCap = 'round'; c.beginPath(); c.moveTo(w, h * 0.06); c.quadraticCurveTo(w * 0.8, h * 0.12, w * 0.56, h * 0.08); c.stroke();
  for (let i = 0; i < 46; i++) { const x = w * (0.52 + r() * 0.5), y = h * (0.02 + r() * 0.2), q = h * (0.016 + r() * 0.014); for (let k = 0; k < 5; k++) disc(x + Math.cos(k * 1.257 + i) * q, y + Math.sin(k * 1.257 + i) * q, q * 0.72, i % 3 ? '#f7bccb' : '#fde4ea'); disc(x, y, q * 0.4, '#e2708f'); }
};

/** Hai dãy cửa hàng son đỏ, mái ngói xám liền nhau, đèn lồng dưới hiên. */
export function buildNakamise(k: C.StreetKit, goods: Kit, L: Lamps, lite: boolean) {
  const W = LANE.bay, D = 3.4;
  for (const side of [-1, 1] as const) {
    BAYS.forEach((x, i) => { if (!lite || i % 2 === 0) goods.at(x, 0, LANE.z + side * LANE.half, side < 0 ? 0 : BACK, () => goods.at(0, 0, -1.38, 0, () => T.stall(goods, kindAt(i, side), { seed: i * 5 + side }))); });
    BAYS.forEach((x, i) => k.at(x, 0, LANE.z + side * LANE.half, side < 0 ? 0 : BACK, () => {
      const n = (i + (side > 0 ? 7 : 0)) % NAMES.length;
      if (lite && i % 2) { k.box('#b9b2a4', 4.2, 3.0, 0.1, 0, 0.1, -0.4); k.label({ key: `mural${i % 4}`, draw: mural(i % 4), glow: 0.42, res: 130 }, 3.7, 2.4, 0, 1.6, -0.34); k.block(W, 1, 0, -1, 3); }
      for (const s of [-1, 1]) { k.box(RED, 0.2, 3.3, 0.24, s * (W / 2 - 0.1), 0, -0.02); k.box(RED_D, 0.24, 0.24, 0.28, s * (W / 2 - 0.1), 0, -0.02); k.box('#6e3a2c', 0.08, 3.3, D - 0.2, s * (W / 2 - 0.05), 0, -D / 2 - 0.1); }
      k.box('#e6dcc6', W, 3.4, 0.12, 0, 0, -D);
      // Lưng dãy hàng: khung gỗ, chân ván, cửa sổ chấn song sáng đèn xen với tấm liếp tre
      for (const s of [-1, 1]) k.box('#6e3a2c', 0.18, 3.4, 0.1, s * (W / 2 - 0.02), 0, -D - 0.08); k.box('#6e3a2c', W, 0.85, 0.06, 0, 0, -D - 0.07); k.box('#6e3a2c', W, 0.12, 0.09, 0, 2.62, -D - 0.08);
      if (i % 2) { k.lit('#c98f4e', 1.7, 1.1, 0.04, 0, 1.24, -D - 0.08); for (let q = 0; q < 8; q++) k.box('#4b3328', 0.05, 1.14, 0.05, -0.8 + q * 0.229, 1.22, -D - 0.11); k.box('#4b3328', 1.9, 0.09, 0.1, 0, 1.17, -D - 0.1); k.box('#4b3328', 1.9, 0.09, 0.1, 0, 2.34, -D - 0.1); } else { k.box('#c8a86a', 1.9, 1.35, 0.05, 0, 1.05, -D - 0.09); for (let q = 0; q < 4; q++) k.box('#8a6a3c', 1.94, 0.035, 0.03, 0, 1.2 + q * 0.34, -D - 0.12); } k.box('#77736a', W, 0.12, D, 0, 0, -D / 2);
      // Trán nhà: xà son, biển tên, gờ vàng
      k.box(RED, W, 0.92, 0.16, 0, 3.24, -0.02); k.box(RED_D, W, 0.13, 0.34, 0, 4.14, 0.02); k.box(GOLD, W, 0.05, 0.2, 0, 3.2, 0.02);
      k.label({ text: NAMES[n], bg: '#fbf4e2', fg: n % 3 ? '#a02a20' : '#26304c', border: RED_D, glow: 0.85, size: 0.62 }, 2.7, 0.6, 0, 3.72, 0.075);
      for (const s of [-1, 1]) k.box(GOLD, 0.16, 0.16, 0.03, s * 1.85, 3.64, 0.075);
      L.add(x, 3.0, LANE.z + side * (LANE.half - 1.3), 6.4, 1.5);
      L.add(x, 1.7, LANE.z + side * (LANE.half - 1.5), 4.4, 0.55);
      k.block(W, D - 0.3, 0, -D / 2 - 0.15, 5);
    }));
    LANE.runs.forEach(([a, b]) => {
      k.at((a + b) / 2, 0, LANE.z + side * LANE.half, side < 0 ? 0 : BACK, () => k.roof(b - a + 0.9, D + 1.5, 1.2, 4.24, { lift: 0.08, sag: 0.1, a: '#6d757a', b: '#5b6267', under: '#6e3a2c', gable: RED, z: -D / 2 + 0.25 }));
      k.at((a + b) / 2, 0, LANE.z + side * LANE.half, side < 0 ? 0 : BACK, () => { for (const e of [-1, 1]) { const q = e * ((b - a) / 2 + 0.06); k.box('#ece2cb', 0.12, 3.35, D, q, 0, -D / 2); k.box(RED, 0.16, 0.9, D + 0.1, q, 3.3, -D / 2); k.box(RED, 0.18, 3.4, 0.24, q, 0, 0); k.box(RED, 0.18, 3.4, 0.24, q, 0, -D); k.box('#6e3a2c', 0.15, 0.62, D, q, 0, -D / 2); const n = Math.round(a + side + e * 2 + 40) % 4; k.box('#3b2a24', 0.05, 2.36, 3.02, q + e * 0.07, 0.76, -D / 2); k.label({ key: `mural${n}`, draw: mural(n), glow: 0.42, res: 130 }, 2.9, 2.24, q + e * 0.105, 1.94, -D / 2, e * WEST); } });
    });
  }
}

// ——— Sensō-ji ———
export interface TempleParts { floors: T.Floor[]; smoke: THREE.Vector3; pagoda: THREE.LOD }
export function buildTemple(k: Kit, L: Lamps, lite: boolean): TempleParts {
  let gate!: T.Gatehouse, hall!: T.Hall, burner!: T.Burner;
  k.at(HOZO.x, 0, HOZO.z, WEST, () => { gate = T.hozomon(k, { lite: true }); });
  k.at(HALL.x, 0, HALL.z, WEST, () => { hall = T.mainHall(k, { w: 30, d: 18, h: 24, floor: 2.2, bays: 7, open: 3, base: 'stone', kohai: 2.4, plaque: '浅草寺', lantern: { dia: 2.6, h: 3.4, text: '志ん橋', back: '志ん橋' }, tile: '#6e7a80', wood: '#b5402c', lite }); });
  k.at(-56, 0, 64, WEST, () => { burner = T.incenseBurner(k); });
  k.block(2.7, 2.7, -56, 64, 3.8); // đủ cao để camera cũng dừng lại
  for (const s of [-1, 1]) {
    k.at(-43.5, 0, 64 + s * 9.5, WEST, () => T.stoneLantern(k, 'tachi', { seed: 3 + s }));
    k.at(-66, 0, 64 + s * 9.5, WEST, () => T.stoneLantern(k, 'tachi', { seed: 7 + s }));
    k.at(-50 + s * 1.2, 0, 64 + s * 15.5, s > 0 ? BACK : 0, () => T.omikujiRack(k, { w: 2.4 }));
  }
  k.at(-56, 0, 47.4, 0, () => T.stall(k, 'charms', { sign: 'お守り', lantern: 'お守り' }));
  k.at(-62, 0, 47.4, 0, () => T.omikujiChest(k));
  k.at(-47, 0, 83.8, BACK, () => T.stall(k, 'tea'));
  T.banners(k, [-20, -24].flatMap((x) => [51.6, 76.4].map((z) => ({ x, z, ry: WEST }))), { text: '南無観世音菩薩', bg: '#c8321f', fg: '#fff3dc', h: 3.8 });
  for (const [x, z] of [[-44, 56], [-44, 72], [-70, 56], [-70, 72], [-56, 64]] as const) L.add(x, 3.4, z, 9, 0.9);
  // Tháp năm tầng: bản kỹ khi đứng trong sân chùa, bản gọn khi nhìn từ xa
  const near = new Kit(), far = new Kit(), lod = new THREE.LOD();
  near.at(0, 0, 0, 0, () => pagoda(near, { lite: true, walls: false }), PAGODA.s); far.at(0, 0, 0, 0, () => pagodaFar(far), PAGODA.s);
  lod.addLevel(near.finish(), 0); lod.addLevel(far.finish(), lite ? 40 : 80, 0.05);
  lod.position.set(PAGODA.x, 0, PAGODA.z);
  // Nền đá đi lên được từ bốn phía: chỉ thân tháp, lan can và thành bậc là vật cản
  const S = PAGODA.s, edge = 4.1 * S, door = 1.05 * S, foot = 5.5 * S;
  k.block(6 * S, 6 * S, PAGODA.x, PAGODA.z, 30);
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const l = edge - door, m = e * (door + l / 2), q = s * edge, r = s * (edge + (foot - edge) / 2), w = foot - edge; k.block(l, 0.4, PAGODA.x + m, PAGODA.z + q, 3); k.block(0.4, l, PAGODA.x + q, PAGODA.z + m, 3); k.block(0.4, w, PAGODA.x + e * door, PAGODA.z + r, 2); k.block(w, 0.4, PAGODA.x + r, PAGODA.z + e * door, 2); }
  // Tường thấp trước tháp chừa lối vào giữa; sân lát đá vòng quanh chân tháp có đèn đá và đèn hắt lên mái
  for (const s of [-1, 1]) {
    k.at(PAGODA.x + s * 9, 0, PAGODA.z - 14.2, 0, () => gardenWall(k, 11.4, 1.5)); k.box('#5b3a28', 0.36, 2.3, 0.36, PAGODA.x + s * 3.1, 0, PAGODA.z - 14.2); k.box('#59636b', 0.6, 0.12, 0.6, PAGODA.x + s * 3.1, 2.3, PAGODA.z - 14.2);
    for (const e of [-1, 1]) { k.at(PAGODA.x + s * 12.6, 0, PAGODA.z + e * 12.2, e > 0 ? BACK : 0, () => T.stoneLantern(k, 'kasuga', { seed: 30 + s + e * 2 })); L.add(PAGODA.x + s * 12.6, 1.5, PAGODA.z + e * 12.2, 7, 1.4); }
    for (const e of [-0.5, 0.5]) L.add(PAGODA.x + s * 11.6, 0.4, PAGODA.z + e * 12, 9, 1.5, '#ffb070');
  }
  k.at(PAGODA.x + 14.2, 0, PAGODA.z - 5, -WEST, () => T.stall(k, 'charms', { sign: '御朱印', seed: 7 })); L.add(PAGODA.x + 12, 2.3, PAGODA.z - 5, 6, 1.7);
  k.at(PAGODA.x - 13.6, 0, PAGODA.z + 1, WEST, () => P.teaBench(k)); k.block(0.9, 1.9, PAGODA.x - 13.6, PAGODA.z + 1, 0.7);
  return { floors: [T.placeFloor(gate.floor, HOZO.x, 0, HOZO.z, WEST), T.placeFloor(hall.floor, HALL.x, 0, HALL.z, WEST), T.placeFloor((x, z) => pagodaFloor(x / S, z / S) * S, PAGODA.x, 0, PAGODA.z)], smoke: burner.smoke, pagoda: lod };
}
export function buildGate(k: Kit, lite: boolean): T.Floor {
  let g!: T.Gatehouse;
  k.at(KAMI.x, 0, KAMI.z, WEST, () => { g = T.kaminarimon(k, { lite }); });
  return T.placeFloor(g.floor, KAMI.x, 0, KAMI.z, WEST);
}

// ——— Vườn Denbōin ———
export function buildGarden(k: Kit, L: Lamps) {
  const { x0, x1, z0, z1 } = GARDEN, gap = CROSS.half - 0.2, r = rng(61);
  const wall = (ax: number, az: number, bx: number, bz: number) => k.at((ax + bx) / 2, 0, (az + bz) / 2, az === bz ? 0 : WEST, () => gardenWall(k, Math.hypot(bx - ax, bz - az)));
  wall(x0, z0, CROSS.x - gap, z0); wall(CROSS.x + gap, z0, x1, z0); wall(x0, z0, x0, z1); wall(x1, z0, x1, z1); wall(x0, z1, x1, z1);
  // Cổng vườn nhỏ mái ngói
  k.at(CROSS.x, 0, z0, 0, () => {
    for (const s of [-1, 1]) { k.box('#5b3a28', 0.34, 3, 0.34, s * 2.6); k.box('#5b3a28', 0.2, 2.4, 0.2, s * 2.6, 0, -0.9); }
    k.box('#5b3a28', 6.4, 0.26, 0.26, 0, 2.75, 0); k.roof(7.4, 2.7, 0.95, 3.05, { lift: 0.22, sag: 0.16, a: '#59636b', b: '#4b545b', gable: '#5b3a28' });
    k.lantern('#fff0cf', 0.24, 0.55, -2.05, 2.25, -0.25); k.lantern('#fff0cf', 0.24, 0.55, 2.05, 2.25, -0.25);
    k.block(0.5, 1.3, -2.6, -0.4, 3); k.block(0.5, 1.3, 2.6, -0.4, 3);
  });
  // Bờ đá quanh hồ
  const stone = ['#a3a097', '#8e8b84', '#b3afa3', '#7f817c'];
  for (let i = 0; i < 74; i++) {
    const a = (i / 74) * Math.PI * 2 + r() * 0.04, u = { x: Math.cos(a) * POND.rx, z: Math.sin(a) * POND.rz }, f = 1.0 / pondDist(POND.x + u.x, POND.z + u.z), s = 0.4 + r() * 0.42, x = POND.x + u.x * f, z = POND.z + u.z * f, low = z > POND.z && Math.abs(x - SAKASA.x) < 4.2; // mép ngắm tháp soi bóng chỉ kè đá phẳng
    k.put(new THREE.IcosahedronGeometry(1, 1), stone[i % 4], x, low ? -0.36 : -0.22, z, low ? 0 : r(), r() * 3, low ? 0 : r(), s * 1.25, low ? 0.3 : s * (0.42 + r() * 0.35), low ? 0.5 : s);
  }
  for (const [x, z, s] of [[-3.5, 98.5, 1.1], [28.6, 97.2, 1.25], [34, 118.6, 1.05]] as const) { for (let i = 0; i < 3; i++) k.put(new THREE.IcosahedronGeometry(1, 1), stone[(i + 1) % 4], x + i * 0.9 * s, 0.2, z + (i % 2) * 0.7, i, i * 2, 0.3, s * (0.8 - i * 0.16), s * (0.95 - i * 0.22), s * 0.7); k.block(3.1 * s, 1.9 * s, x + 0.8 * s, z + 0.3, 1); }
  // Đảo nhỏ với đèn tuyết và cầu đá
  k.put(new THREE.IcosahedronGeometry(1, 2), '#7f9a58', 2.5, -0.75, 106.5, 0, 0.6, 0, 3.4, 1.0, 2.5);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28; k.put(new THREE.IcosahedronGeometry(1, 0), stone[i % 4], 2.5 + Math.cos(a) * 3.1, -0.42, 106.5 + Math.sin(a) * 2.2, a, i, 0, 0.55, 0.36, 0.45); }
  k.at(2.6, 0.18, 106.6, 0.4, () => T.stoneLantern(k, 'yukimi', { s: 1.25, seed: 4, pool: false }));
  k.at(33.4, 0, 124.6, 0, () => T.stoneLantern(k, 'kasuga', { seed: 9 })); k.at(-11.4, 0, 122.5, 0.5, () => T.stoneLantern(k, 'yukimi', { s: 1.2, seed: 12 })); k.at(27.2, 0, 87, 0, () => T.stoneLantern(k, 'kasuga', { seed: 15 })); k.at(12.6, 0, 87.4, 0, () => T.stoneLantern(k, 'kasuga', { seed: 18 }));
  L.add(2.6, 1.3, 106.6, 6, 1.4, '#ffb060', 1.6);
  for (const [x, z] of [[33.4, 124.6], [-11.4, 122.5], [27.2, 87], [12.6, 87.4], [15, 131], [40, 100]] as const) L.add(x, 1.5, z, 6.5, 1.3);
  // Đá bước trên bãi rêu, khóm hoa diên vĩ ven nước
  for (let i = 0; i < 13; i++) { const t = i / 12, x = 33 - t * 44, z = 134 + Math.sin(t * 5) * 1.6; k.put(new THREE.CylinderGeometry(0.42, 0.46, 0.1, 8), stone[i % 3], x, 0.03, z, 0, i * 1.3, 0, 1, 1, 0.78 + (i % 3) * 0.08); }
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, f = 1.05 / pondDist(POND.x + Math.cos(a) * POND.rx, POND.z + Math.sin(a) * POND.rz), x = POND.x + Math.cos(a) * POND.rx * f, z = POND.z + Math.sin(a) * POND.rz * f; if (Math.sin(a) > 0.86) continue; for (let q = 0; q < 3; q++) k.put(new THREE.ConeGeometry(0.035, 0.7 + r() * 0.3, 3), q % 2 ? '#5f8f4a' : '#72a456', x + (q - 1) * 0.12, 0.25, z + (r() - 0.5) * 0.2, (r() - 0.5) * 0.3, 0, (q - 1) * 0.18); if (i % 2) { k.put(new THREE.OctahedronGeometry(0.1, 0), '#6a58b8', x, 0.68, z, 0.3, i, 0, 1, 0.8, 1); k.put(new THREE.OctahedronGeometry(0.05, 0), '#f2d060', x, 0.72, z); } }
  // Trà thất bên bờ phải và ghế ngắm cảnh
  k.at(47, 0, 104, EAST, () => B.machiya(k, { w: 9.5, d: 6, tall: false, wall: '#e9dcc2', tile: ['#6a5a48', '#5b4d3e'], lanterns: '#fff0c9', noren: { text: 'お茶', bg: '#3f6f4d' } }));
  k.at(16.5, 0, 131.8, BACK, () => { P.teaBench(k); k.block(1.9, 0.9, 0, 0, 0.7); });
  k.at(29.5, 0, 130.6, BACK, () => { P.teaBench(k); P.wagasa(k, 1.5, -0.2); k.at(-0.3, 0.5, 0, 0, () => P.teaSet(k)); k.block(1.9, 0.9, 0, 0, 0.8); k.block(0.3, 0.3, 1.5, -0.2, 2); });
}

/** Mái hai dốc gọn (vài chục tam giác) cho nhà chỉ thấy từ xa. */
function simpleRoof(k: Kit, w: number, d: number, h: number, y: number, a: Color, b: Color, wall: Color) {
  const t = Math.atan2(h, d / 2), l = Math.hypot(h, d / 2);
  for (const s of [-1, 1]) k.boxr(s > 0 ? a : b, w, 0.16, l + 0.1, 0, y + h / 2, (s * d) / 4, s * t);
  k.box(b, w + 0.1, 0.22, 0.34, 0, y + h - 0.06, 0);
  for (const s of [-1, 1]) { const x = s * (w / 2 - 0.55), g = new THREE.BufferGeometry(), v = [x, h - 0.1, 0, x, 0, (s * d) / 2 - s * 0.5, x, 0, (-s * d) / 2 + s * 0.5]; g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); k.put(g, wall, 0, y, 0); }
}
/** Tường vườn trát vôi, chân ván, mũ ngói; chạy dọc trục x. */
function gardenWall(k: Kit, len: number, h = 1.9) {
  k.box('#8d877b', len, 0.3, 0.5); k.box('#ece3d0', len, h - 0.4, 0.3, 0, 0.3, 0); k.box('#6b4c38', len, 0.62, 0.36, 0, 0.3, 0);
  for (let x = -len / 2 + 0.1; x <= len / 2; x += 2.4) k.box('#5b3f2e', 0.14, h - 0.2, 0.4, Math.min(x, len / 2 - 0.1), 0.2, 0);
  for (const s of [-1, 1]) k.boxr(s > 0 ? '#5a636a' : '#50595f', len + 0.3, 0.1, 0.62, 0, h + 0.08, s * 0.26, s * 0.42);
  k.box('#444c52', len + 0.36, 0.18, 0.2, 0, h + 0.14, 0);
  k.block(len, 0.5, 0, 0, h + 0.3);
}

/** Các dãy nhà gỗ hai tầng giữa Nakamise và bờ sông: thấp để tháp luôn nhô lên phía sau. */
export function buildHouses(k: C.StreetKit, L: Lamps) {
  const tiles: [Color, Color][] = [['#59626d', '#4b535d'], ['#6b5a4c', '#5c4c40'], ['#4f6a6a', '#435b5b'], ['#65606e', '#57525f']];
  const shops = [{ t: '天ぷら', s: '天ぷら 大黒', c: '#b8652c' }, { t: 'そば', s: 'そば処 隅田', c: '#2f4b6e' }, { t: '寿司', s: 'すし よし', c: '#2f5a4a' }, { t: '甘味', s: '甘味 さくら', c: '#a83c5c' }, { t: 'お茶', s: '茶房 川風', c: '#3f6f4d' }, { t: '湯', s: '花の湯', c: '#2f5597' }, { t: '傘', s: '和傘 雨月', c: '#5b3a78' }, { t: 'うなぎ', s: 'うなぎ 川松', c: '#7a3a28' }];
  const row: [number, number][] = [[-8.4, 8.2], [0.6, 8.4], [9.4, 8], [30.2, 8.6], [39.4, 8.4], [48.4, 8.2], [57.2, 8], [-33.4, 8.4], [-42.6, 8.6]];
  row.forEach(([x, w], i) => { const s = shops[i % shops.length]; k.at(x, 0, 26.4, BACK, () => B.machiya(k, { w, d: 6.4, tall: i % 3 !== 1, wall: ['#f1e6d0', '#e6d6bd', '#efe0d0'][i % 3], tile: tiles[i % 4], noren: { text: s.t, bg: s.c }, sign: i % 2 ? undefined : { text: s.s }, lanterns: i % 2 ? '#e6492f' : '#fff0c9' })); });
  // Mặt nhà nhìn ra hai con ngõ, và lưng nhà phía trong: chỉ cần mái và tường
  const plain = (x: number, z: number, w: number, d: number, h: number, i: number, ry = 0) => k.at(x, 0, z, ry, () => { k.box(['#e8dcc6', '#d9cbb2', '#cfc0a6'][i % 3], w, h, d); k.box('#6f4a34', w + 0.04, 0.9, d + 0.04); for (const e of [-1, 1]) for (let q = 0; q < Math.floor(w / 2.4); q++) { const px = -w / 2 + 1.4 + q * 2.4; k.lit('#ffdf9e', 1.2, 0.9, 0.05, px, h - 1.45, (e * d) / 2); for (let b = 0; b < 5; b++) k.box('#4b3328', 0.05, 0.92, 0.06, px - 0.5 + b * 0.25, h - 1.46, e * (d / 2 + 0.03)); } simpleRoof(k, w + 1, d + 1.4, 1.9, h, tiles[i % 4][0], tiles[i % 4][1], '#e8dcc6'); k.block(w, d, 0, 0, h + 1); });
  let i = 0;
  for (const [x, z, w, d, h, ry] of [[-8, 37, 7.6, 7, 4.6, 0], [1.4, 38, 9, 7.4, 5, 0], [10.6, 37.4, 6.4, 7.6, 4.4, 0], [-6.6, 48.6, 9, 7, 4.8, 0], [8.6, 48.8, 9.6, 7, 4.4, 0], [30.6, 37.6, 9.6, 7.4, 4.8, 0], [41.4, 37.2, 9, 7.2, 5.1, 0], [51.6, 37.8, 9.2, 7.4, 4.5, 0], [61.6, 37, 8, 7, 5, 0], [31, 48.6, 10, 7, 4.5, 0], [42, 49, 10, 7, 4.9, 0], [53, 48.6, 9.6, 7, 4.4, 0], [62.6, 48.8, 7, 7, 4.8, 0], [61, 78, 9, 7, 5, 0], [61, 88, 9, 7.4, 4.6, 0], [61, 99, 9.6, 8, 5.1, 0], [61, 110, 9, 7.6, 4.8, 0], [61, 122, 9.6, 8, 5, 0]] as const) plain(x, z, w, d, h, i++, ry);
  // Cửa quán nhỏ mở ra ngõ: rèm noren, cửa giấy sáng, mái hiên ngói, đèn lồng
  const front = (x: number, z: number, face: number, text: string, name: string, bg: string) => k.at(x, 0, z, face, () => {
    k.box('#4b3328', 2.6, 2.5, 0.08, 0, 0.1, 0.03); k.lit('#e9b872', 2.0, 1.9, 0.05, 0, 0.2, 0.07); for (let i = 0; i <= 8; i++) k.box('#4b3328', 0.05, 1.95, 0.06, -1 + i * 0.25, 0.2, 0.1); k.box('#4b3328', 2.1, 0.06, 0.06, 0, 1.1, 0.1);
    k.label({ text, bg, fg: '#fff6e4', split: Math.max(2, [...text].length), glow: 0.6, size: 0.7 }, 2.2, 0.72, 0, 1.96, 0.42);
    for (let i = 0; i < 6; i++) k.boxr(i % 2 ? '#5d666d' : '#525b62', 0.56, 0.1, 1.2, -1.4 + i * 0.56, 2.72, 0.5, 0.34); k.box('#4b3328', 3.3, 0.1, 0.1, 0, 2.42, 1.0);
    k.box('#4b3328', 2.1, 0.5, 0.08, 0, 3.0, 0.12); k.label({ text: name, bg: '#e8d2a6', fg: '#2a211d', glow: 0.55, size: 0.66 }, 1.96, 0.4, 0, 3.25, 0.17);
    k.lantern('#d8402c', 0.2, 0.48, 1.32, 1.95, 0.62); k.at(-1.55, 0, 0.5, 0, () => C.pot(k, 1.3, '#f3a3ba')); k.box('#a8a499', 2.6, 0.12, 0.7, 0, 0, 0.5); k.block(0.5, 0.5, -1.55, 0.5, 1);
    const w = k.world(0, 2, 1.4); L.add(w.x, w.y, w.z, 7, 1.7, '#ffa45e');
  });
  front(13.86, 37.4, WEST, 'おでん', 'おでん 丸福', '#2f4b6e'); front(13.46, 49.4, WEST, '煎餅', '手焼き 江戸屋', '#8a3a2a'); front(25.74, 37.6, EAST, 'お茶', '茶寮 すみだ', '#3f6f4d'); front(25.94, 49, EAST, 'そば', 'そば 雷庵', '#26304c');
  front(-11.86, 37, EAST, '寿司', 'すし 浜', '#2f5a4a'); front(-11.16, 48.4, EAST, '団子', '団子 よもぎ', '#a83c5c');
  // Đồ vặt trong hai con ngõ: đèn, chậu hoa, xe đạp, thùng rượu
  const flowers = ['#f3a3ba', '#e8604f', '#f2c85a', '#b78bdc'];
  for (const [x, z, face] of [[25, 31.6, EAST], [15.2, 44, WEST], [25, 52.4, EAST], [-12.6, 41.4, EAST], [-28, 41, WEST], [-12.6, 52, EAST]] as const) { k.at(x, 0, z, face, () => P.lanternPost(k)); k.block(0.3, 0.3, x, z, 2.4); L.add(x + (face > 0 ? 0.6 : -0.6), 2.1, z, 8.5, 1.9, '#ff9a58'); }
  for (const [x, z, n] of [[15.0, 32.2, 4], [25.0, 41, 3], [25.0, 45, 3], [-12.6, 33, 3], [-12.4, 43.4, 4], [14.9, 52.2, 3]] as const) { for (let q = 0; q < n; q++) k.at(x, 0, z + q * 0.55, 0, () => C.pot(k, 1.05 + (q % 2) * 0.25, q % 3 === 2 ? null : flowers[(q + Math.round(z)) % 4])); k.block(0.5, n * 0.55, x, z + (n - 1) * 0.275, 0.7); }
  k.at(24.8, 0, 34.8, 0.1, () => P.bicycle(k)); k.block(0.6, 1.8, 24.8, 34.8, 1); k.at(-27.6, 0, 50, 0.05, () => P.bicycle(k)); k.block(0.6, 1.8, -27.6, 50, 1);
  for (const [x, z] of [[15.2, 41.6], [-27.8, 45]] as const) { for (const [o, y] of [[-0.42, 0], [0.42, 0], [0, 0.72]]) { k.put(new THREE.CylinderGeometry(0.36, 0.33, 0.7, 12), '#efe6d2', x, y + 0.36, z + o); for (const h of [0.12, 0.6]) k.put(new THREE.TorusGeometry(0.355, 0.025, 4, 14), '#c9a66b', x, y + h, z + o, Math.PI / 2); k.label({ text: '酒', bg: null, fg: '#b8322a', glow: 0.2 }, 0.4, 0.4, x + 0.372, y + 0.38, z + o, WEST); } k.block(0.8, 1.7, x, z, 1.4); }
}
