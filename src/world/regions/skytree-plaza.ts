import * as C from '../city';
import { FONT } from '../kit';
import type { TreeSpot } from '../nature';
import * as P from '../props';
import type { Lamps } from './skytree-ground';
import { PLAZA_Y, TOWER } from './skytree-layout';

const X = TOWER.x, Z = TOWER.z, STEEL = '#5b666e';
/** Hai hàng anh đào dẫn thẳng tới cửa tháp, và hàng cây viền quảng trường. */
export function plazaTrees(): TreeSpot[] {
  const out: TreeSpot[] = [];
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) out.push({ x: X + s * (10.6 + (i % 2) * 0.5), z: Z + 62 + i * 8.6, s: 1.2 + (i % 3) * 0.08 });
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) out.push({ x: X + s * (22 + i * 7.4), z: Z + 104 + (i % 2) * 2.4 - (i > 5 ? (i - 5) * 6 : 0), s: 1.25 + (i % 3) * 0.12 });
  // Hai bãi cỏ hai bên lối vào
  for (const s of [-1, 1]) for (const [x, z, k] of [[31, 66, 1.3], [41, 74, 1.45], [54, 66, 1.35], [33, 84, 1.4], [47, 88, 1.3], [60, 80, 1.45], [28, 95, 1.2]]) out.push({ x: X + s * x, z: Z + z, s: k });
  return out;
}

/** Quảng trường chân tháp: đèn, ghế, bảng chiều cao, quầy nhỏ. */
export function buildPlaza(k: C.StreetKit, L: Lamps) {
  const y = PLAZA_Y;
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const x = X + s * 7.4, z = Z + 66 + i * 8.6;
    k.at(x, y, z, 0, () => { k.cyl(STEEL, 0.05, 0.07, 3, 0, 0, 0, 8); k.lit('#ffeccb', 0.16, 0.5, 0.16, 0, 3, 0); k.box(STEEL, 0.24, 0.06, 0.24, 0, 3.5, 0); k.block(0.3, 0.3, 0, 0, 3); });
    L.add(x, y + 3.1, z, 8, 1.7, '#ffc98a', 1.7);
    k.at(X + s * 10.6, y, Z + 62 + i * 8.6, 0, () => { k.box('#b9b1a4', 2.2, 0.4, 2.2); k.box('#6b5a48', 1.9, 0.02, 1.9, 0, 0.4, 0); for (const [ox, oz, w, d] of [[0, 1.32, 2.2, 0.42], [0, -1.32, 2.2, 0.42]]) k.box('#b5805a', w, 0.06, d, ox, 0.4, oz); k.block(2.3, 3, 0, 0, 0.7); });
  }
  // Viền bãi cỏ: bó vỉa làm ghế, đèn thấp, bạt ngắm hoa
  for (const s of [-1, 1]) {
    k.box('#c9c3b6', 0.7, 0.42, 42, X + s * 25, y, Z + 83); k.box('#b5805a', 0.6, 0.05, 40, X + s * 25, y + 0.42, Z + 83); k.block(0.7, 42, X + s * 25, Z + 83, 0.6);
    k.box('#c9c3b6', 44, 0.42, 0.7, X + s * 47, y, Z + 62); k.box('#b5805a', 42, 0.05, 0.6, X + s * 47, y + 0.42, Z + 62); k.block(44, 0.7, X + s * 47, Z + 62, 0.6);
    for (const [x, z] of [[30, 71], [38, 66], [48, 72], [37, 91], [57, 70]] as const) { k.box(STEEL, 0.14, 0.6, 0.14, X + s * x, y, Z + z); k.lit('#ffd9a0', 0.16, 0.14, 0.16, X + s * x, y + 0.6, Z + z); L.add(X + s * x, y + 0.8, Z + z, 7, 1.5, '#ffb48a', 0.9); }
    k.at(X + s * 36, y, Z + 78, s * 0.3, () => P.picnic(k)); k.at(X + s * 44, y, Z + 82, -s * 0.2, () => P.picnic(k));
  }
  // Ánh đèn sảnh và đèn cọc loang trên nền đá quanh chân tháp
  const warm = (x: number, z: number, r: number, p: number) => k.pool(X + x, Z + z, r, '#ffb066', p, 0.075);
  warm(0, 24, 11, 0.5); warm(0, 33, 9, 0.26); for (const s of [-1, 1]) { warm(s * 13, 20, 8, 0.22); warm(s * 24, 40, 9, 0.24); warm(s * 9, 46, 8, 0.24); warm(s * 38, 34, 9, 0.2); warm(s * 30, 14, 9, 0.16); }
  // Bảng 634 m: nơi mọi người chụp ảnh
  k.at(X - 17, y, Z + 74, 0.5, () => {
    k.box('#1f4468', 3.4, 2.1, 0.3, 0, 0.2, 0); k.box('#b9b1a4', 3.9, 0.22, 1);
    k.label({ key: 'musashi', glow: 0.9, res: 200, draw: (c, w, h) => { c.fillStyle = '#1f4468'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${h * 0.4}px ${FONT.display}`; c.fillText('634m', w / 2, h * 0.38); c.font = `800 ${h * 0.13}px ${FONT.body}`; c.fillStyle = '#ffd98a'; c.fillText('む  さ  し', w / 2, h * 0.76); } }, 3.2, 1.9, 0, 1.25, 0.16);
  });
  k.block(3.4, 1.8, X - 17, Z + 74, 2.3);
  k.at(X + 17.5, y, Z + 76, -0.5, () => { P.vending(k, '#f4f7f8', 'つめたい'); }); k.block(1.5, 1.3, X + 17.5, Z + 76, 2);
  // Cổng chào bằng thép trắng ở đầu lối vào
  for (const s of [-1, 1]) { k.box('#e9eef0', 0.4, 5.2, 0.4, X + s * 5.6, y, Z + 103); k.lit('#ffd9e4', 0.06, 4.6, 0.06, X + s * 5.37, y + 0.3, Z + 103.22); k.block(0.5, 0.5, X + s * 5.6, Z + 103, 5); }
  k.box('#e9eef0', 11.6, 1.1, 0.3, X, y + 5.2, Z + 103);
  for (const ry of [0, Math.PI]) k.label({ text: '東京スカイツリー', bg: '#1f4468', fg: '#ffffff', glow: 0.9, size: 0.7 }, 7.4, 0.86, X, y + 5.76, Z + 103 + (ry ? -0.17 : 0.17), ry);
  L.add(X, y + 4.6, Z + 104, 9, 1.4, '#ffd0d8');
}
