import * as THREE from 'three';
import { rng } from '../../core/math';
import * as B from '../buildings';
import * as C from '../city';
import type { Lamps } from './skytree-ground';

/** Tên quán theo loại; mỗi lần dùng lấy tên kế tiếp nên hai quán gần nhau không trùng biển. */
const NAMES: Partial<Record<C.ShopKind, string[]>> = {
  izakaya: ['居酒屋 川風', '酒処 はな', 'やきとり 一番', '居酒屋 まる'], ramen: ['ラーメン 隅田', 'らーめん 花', 'ラーメン 一番'], cafe: ['喫茶 もも', 'カフェ すみれ', 'コーヒー つき', '喫茶 花見'],
  florist: ['花屋 はなみ', '花 すみだ', '花屋 さくら'], books: ['本屋 つばめ', '本 雷門'], bakery: ['パン屋 むぎ', 'ベーカリー ほし', 'パン 花丸'], pharmacy: ['くすり', 'くすり 花'],
};
const KINDS: C.ShopKind[] = ['florist', 'izakaya', 'books', 'cafe', 'ramen', 'pharmacy', 'bakery'];
const WALLS = ['#d8cfc0', '#c5b39a', '#e6dfd0', '#a99684', '#dcd6cc', '#c98f72', '#b9b2a6'];
let turn = 0;
/** Đặt lại thứ tự quán trước khi dựng vùng, để lần nào tới cũng thấy cùng một phố. */
export const resetShops = () => { turn = 0; };

/**
 * Dãy nhà phố dài `len` mét dọc trục x, mặt tiền +Z trên z = 0. Bảy loại quán lần lượt thay nhau nên trong năm nhà
 * liền kề không có quán trùng; kiểu mặt tiền được chọn sao cho cục nóng máy lạnh không bao giờ đè lên biển hiệu.
 */
export function shopRow(k: C.StreetKit, len: number, o: { seed: number; floors: [number, number]; depth?: number }) {
  const { seed, floors, depth = 8 } = o, r = rng(seed * 53 + 11), n = Math.max(1, Math.round(len / 6.4)), cuts = Array.from({ length: n }, () => 0.85 + r() * 0.3), sum = cuts.reduce((a, b) => a + b, 0);
  let x = -len / 2;
  cuts.forEach((c, i) => {
    const w = (c / sum) * len, kind = KINDS[turn % KINDS.length], names = NAMES[kind]!, front = (['glass', 'balcony', 'window'] as const)[(turn + (turn / 7 | 0)) % 3], d = depth * (0.9 + r() * 0.1), nf = floors[0] + Math.floor(r() * (floors[1] - floors[0] + 1));
    // Mặt tiền cửa sổ thường có máy lạnh giữa tường: bỏ biển tầng trên. Hai kiểu còn lại giữ cột biển dọc.
    k.at(x + w / 2, 0, -d / 2 - r() * 0.2, 0, () => C.zakkyo(k, { w: Math.min(w - 0.12, 9.4), d, floors: nf, seed: seed * 17 + i, wall: WALLS[(turn * 3 + seed) % WALLS.length], front, shop: kind, name: names[Math.floor(turn / KINDS.length) % names.length], signs: front === 'window' ? [] : undefined, side: i % 2 ? 1 : -1 }));
    x += w; turn++;
  });
}

/** Tấm kimono treo trên giá, vẽ phẳng với nền trong suốt. */
const kimono = (n: number) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  const [base, deep, sash] = [['#c8506a', '#8f2f4a', '#f2c85a'], ['#2f4b7e', '#1f3258', '#f0a4b6'], ['#f3e3cf', '#d9a5b7', '#5b3a78']][n % 3], r = rng(n * 9 + 4);
  c.clearRect(0, 0, w, h);
  c.fillStyle = base; c.fillRect(w * 0.27, h * 0.06, w * 0.46, h * 0.9); c.fillRect(w * 0.02, h * 0.06, w * 0.96, h * 0.4);
  c.fillStyle = deep; c.fillRect(w * 0.265, h * 0.46, w * 0.012, h * 0.5); c.fillRect(w * 0.725, h * 0.46, w * 0.012, h * 0.5); c.fillRect(w * 0.02, h * 0.43, w * 0.25, h * 0.03); c.fillRect(w * 0.73, h * 0.43, w * 0.25, h * 0.03);
  for (let i = 0; i < 46; i++) { const x = w * (0.05 + r() * 0.9), y = h * (0.1 + r() * 0.84); if (y > h * 0.44 && (x < w * 0.3 || x > w * 0.7)) continue; const s = h * (0.012 + r() * 0.02); c.fillStyle = i % 3 ? '#fbe3ea' : sash; for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(x + Math.cos(j * 1.257) * s, y + Math.sin(j * 1.257) * s, s * 0.75, 0, 7); c.fill(); } }
  c.fillStyle = '#fbf6ea'; c.beginPath(); c.moveTo(w * 0.42, h * 0.06); c.lineTo(w * 0.5, h * 0.24); c.lineTo(w * 0.58, h * 0.06); c.lineTo(w * 0.54, h * 0.06); c.lineTo(w * 0.5, h * 0.16); c.lineTo(w * 0.46, h * 0.06); c.fill();
  c.fillStyle = sash; c.fillRect(w * 0.27, h * 0.4, w * 0.46, h * 0.11); c.fillStyle = deep; c.fillRect(w * 0.27, h * 0.445, w * 0.46, h * 0.018);
};

/** Tiệm cho thuê kimono cạnh cổng Kaminarimon. */
export function kimonoShop(k: C.StreetKit, L: Lamps) {
  B.machiya(k, { w: 6.6, d: 6.2, tall: true, wall: '#f1e4cf', tile: ['#59626d', '#4b535d'], noren: { text: '着物', bg: '#5b3a78' }, sign: { text: '着物 さくら屋' }, lanterns: '#fff0c9' });
  const f = 3.1;
  // Ô cửa kính sáng đèn bên trái với ba tấm áo treo
  k.box('#4b3328', 3.3, 2.2, 0.12, -1.42, 0.3, f + 0.08); k.lit('#f0c88a', 3.05, 1.95, 0.05, -1.42, 0.42, f + 0.13);
  for (let i = 0; i < 3; i++) { const x = -2.42 + i * 1.0; k.label({ key: `kimono${i}`, draw: kimono(i), bg: null, glow: 0.8, res: 170 }, 0.94, 1.5, x, 1.46, f + 0.2); k.box('#7a5238', 0.98, 0.035, 0.035, x, 2.2, f + 0.21); }
  k.box('#7a5238', 3.3, 0.1, 0.4, -1.42, 0.3, f + 0.24);
  k.at(-3.0, 0, f + 1.1, 0.25, () => C.menuBoard(k, 'きもの', false)); k.at(3.0, 0, f + 0.6, 0, () => C.pot(k, 1.3, '#f3a3ba'));
  const p = k.world(-0.6, 1.9, f + 1.4); L.add(p.x, p.y, p.z, 6.4, 1.8, '#ffb870');
}

/** Tiệm bánh gạo nướng cạnh cổng: quầy mở, lọ bánh xếp tầng, vỉ than hồng. */
export function senbeiShop(k: C.StreetKit, L: Lamps) {
  B.machiya(k, { w: 6.6, d: 6.2, tall: true, wall: '#ead9bd', tile: ['#6b5a4c', '#5c4c40'], noren: { text: '煎餅', bg: '#2f4b6e' }, sign: { text: '手焼き煎餅 雷屋' }, lanterns: '#e6492f' });
  const f = 3.1, wood = '#6f4a34';
  k.box('#4b3328', 3.3, 2.2, 0.1, -1.42, 0.3, f + 0.06); k.lit('#e9b872', 3.05, 1.2, 0.05, -1.42, 1.2, f + 0.1);
  k.box(wood, 3.3, 0.92, 0.72, -1.42, 0, f + 0.52); k.box('#b58a62', 3.4, 0.06, 0.82, -1.42, 0.92, f + 0.52); for (let i = 0; i < 6; i++) k.box('#4b3328', 0.05, 0.86, 0.03, -2.9 + i * 0.59, 0.03, f + 0.89);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = -2.78 + i * 0.36, y = 0.98 + j * 0.42, z = f + 0.42; k.cyl('#b9c9c6', 0.15, 0.15, 0.34, x, y, z, 10); k.cyl('#cf9450', 0.135, 0.135, 0.24, x, y + 0.02, z, 10); k.cyl('#c8402f', 0.13, 0.155, 0.06, x, y + 0.34, z, 10); }
  k.box('#3a3634', 1.35, 0.18, 0.5, -0.62, 0.98, f + 0.56); k.lit('#e0602c', 1.2, 0.02, 0.38, -0.62, 1.15, f + 0.56);
  for (let i = 0; i < 10; i++) k.put(new THREE.CylinderGeometry(0.1, 0.1, 0.022, 10), i % 3 ? '#cf9450' : '#a8682e', -1.12 + (i % 5) * 0.25, 1.21, f + (i < 5 ? 0.46 : 0.68));
  for (const x of [-2.6, -1.7, -0.8, 0.1]) C.akachochin(k, x, 2.34, f + 0.95, 0.42, '#c8281c', '煎');
  k.block(3.4, 0.9, -1.42, f + 0.55, 1.2); k.at(2.9, 0, f + 0.6, 0, () => C.pot(k, 1.2, '#e8604f'));
  const p = k.world(-0.8, 1.9, f + 1.5); L.add(p.x, p.y, p.z, 6.4, 1.9, '#ffa860');
}

const TILE = '#e9e4d8', RED = '#c5432e', RED_D = '#8e2c24';
const FLIGHT = { w: 3.7, steps: 9, rise: 0.19, run: 0.32 };
/** Lỗ khoét trên mặt đất cho cầu thang xuống ga, trong hệ của cửa ga (mặt hướng +Z). */
export const SUBWAY_WELL = { half: FLIGHT.w / 2 + 0.05, z0: -4.6, z1: -0.55 };
/** Cửa ga tàu điện ngầm Asakusa: mái ngói cột son, cầu thang lát gạch sáng đèn đi xuống. */
export function subway(k: C.StreetKit) {
  const W = 4.6, D = 5.4, { w, steps, rise, run } = FLIGHT, z0 = -0.6, low = -steps * rise, land = z0 - steps * run;
  // Giếng thang: hai vách gạch trắng viền xanh, vách cuối sáng đèn, chín bậc có mép vàng, tay vịn thép
  for (const s of [-1, 1]) { k.box(TILE, 0.1, 1 - low + 1.6, 4.1, s * (w / 2 + 0.02), low - 1, -2.55); k.box('#2f7f9a', 0.02, 0.16, 4.05, s * (w / 2 - 0.035), -0.32, -2.55); for (let i = 0; i < 5; i++) k.box('#c9c3b4', 0.015, 1.4, 0.02, s * (w / 2 - 0.035), low, -0.9 - i * 0.8); }
  for (let i = 0; i < steps; i++) { k.box(i % 2 ? '#8d8a85' : '#97948e', w, 0.8, run + 0.01, 0, -(i + 1) * rise - 0.8, z0 - run * (i + 0.5)); k.box('#e8b83a', w - 0.1, 0.02, 0.06, 0, -(i + 1) * rise, z0 - run * i - 0.05); }
  k.box('#a5a29b', w, 0.3, 1.4, 0, low - 0.3, land - 0.7); k.box(TILE, w, 3.6, 0.1, 0, low, -4.62);
  k.lit('#ffe3b0', w - 0.2, 0.08, 0.5, 0, 0.86, -4.2); k.box('#c9c3b4', w, 0.12, 1.2, 0, 0.94, -4.1); // trần thấp giữ ánh đèn
  k.label({ text: '↓ 銀座線  のりば', bg: '#1f2f55', fg: '#ffffff', glow: 1.1, size: 0.6 }, 2.7, 0.44, 0, 0.42, -4.54); k.lit('#9c6c3e', 1.7, 1.15, 0.03, 0, low + 0.02, -4.55); k.lit('#e0a868', 1.5, 0.12, 0.03, 0, low + 0.98, -4.53);
  for (const s of [-1, 0, 1]) { const x = s * (w / 2 - 0.16); k.rod('#c9d0d4', 0.028, [x, 0.84, z0 + 0.1], [x, low + 0.84, land], 6); for (let i = 0; i < 4; i++) { const t = i / 3; k.rod('#c9d0d4', 0.02, [x, low * t - 0.02, z0 + (land - z0) * t], [x, low * t + 0.84, z0 + (land - z0) * t], 5); } }
  // Vỏ nhà ga
  k.box('#8f8a80', W + 0.5, 0.16, 0.62, 0, 0, -0.02); for (const s of [-1, 1]) k.box('#8f8a80', 0.62, 0.16, D + 0.3, s * (W / 2 - 0.05), 0, -D / 2);
  for (const s of [-1, 1]) {
    k.box('#cfc7b8', 0.22, 1.05, D - 0.3, s * (W / 2 - 0.1), 0.16, -D / 2 - 0.1); k.box(RED, 0.3, 0.1, D, s * (W / 2 - 0.1), 1.2, -D / 2);
    for (const z of [-0.1, -D / 2, -D + 0.1]) k.box(RED, 0.24, 3, 0.24, s * (W / 2 - 0.1), 0.16, z);
    k.glassPane(D - 0.6, 1.7, s * (W / 2 - 0.1), 2.2, -D / 2, { ry: (s * Math.PI) / 2, lit: '#ffd9a0', power: 0.35, kind: 'shop' });
  }
  k.box('#e4ddcc', W, 3, 0.2, 0, 0.16, -D + 0.05); k.label({ key: 'metro-map', glow: 0.75, res: 160, draw: metroMap }, 3.2, 1.25, 0, 2.05, -D + 0.17); k.box('#4a5257', 3.36, 1.4, 0.04, 0, 1.35, -D + 0.14);
  k.lit('#fff0cf', W - 1, 0.1, 0.5, 0, 2.95, -2.2); k.lit('#fff0cf', W - 1, 0.1, 0.4, 0, 2.95, -4.2);
  // Biển tên ga treo dưới xà, thấp hơn mép mái
  k.box(RED, W + 0.7, 0.26, 0.3, 0, 3.24, 0); k.box(RED_D, W - 0.3, 0.74, 0.1, 0, 2.46, 0.12);
  k.label({ text: '浅草駅', bg: '#1f2f55', fg: '#ffffff', glow: 0.95, size: 0.76 }, 2.5, 0.62, -0.72, 2.83, 0.2);
  k.label({ text: '地下鉄', sub: 'Subway', bg: '#1b86c9', fg: '#ffffff', glow: 1 }, 1.3, 0.62, 1.42, 2.83, 0.2);
  k.roof(W + 1.6, D + 1.4, 1.35, 3.72, { lift: 0.3, sag: 0.25, a: '#5d676c', b: '#4f585d', gable: '#f4ead6', z: -D / 2 + 0.2 });
  k.lamp(0, 2.3, 0.4, 3); k.block(0.4, D, -W / 2 + 0.1, -D / 2, 3); k.block(0.4, D, W / 2 - 0.1, -D / 2, 3); k.block(W, 0.5, 0, -0.62, 1); k.block(W, 0.4, 0, -D, 3);
  // Dây chắn mềm giữa hai cột: ga chỉ đi bằng bản đồ tuyến
  for (const s of [-1, 1]) k.rod(RED_D, 0.02, [s * 2.1, 0.82, -0.12], [0, 0.66, -0.12], 5);
}
/** Sơ đồ tuyến tàu nhỏ trên vách trong nhà ga. */
const metroMap = (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = '#fbf7ec'; c.fillRect(0, 0, w, h); c.lineWidth = h * 0.05; c.lineCap = 'round';
  for (const [col, pts] of [['#f39700', [0.06, 0.7, 0.3, 0.7, 0.55, 0.42, 0.94, 0.3]], ['#d8432c', [0.1, 0.2, 0.4, 0.3, 0.6, 0.6, 0.9, 0.78]], ['#2f7f9a', [0.2, 0.92, 0.36, 0.5, 0.5, 0.2, 0.7, 0.08]], ['#5f9a6a', [0.05, 0.45, 0.4, 0.5, 0.8, 0.52, 0.95, 0.6]]] as [string, number[]][]) {
    c.strokeStyle = col; c.beginPath(); c.moveTo(pts[0] * w, pts[1] * h); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i] * w, pts[i + 1] * h); c.stroke();
    for (let i = 0; i < pts.length; i += 2) { c.fillStyle = '#ffffff'; c.strokeStyle = '#2a2430'; c.lineWidth = h * 0.012; c.beginPath(); c.arc(pts[i] * w, pts[i + 1] * h, h * 0.035, 0, 7); c.fill(); c.stroke(); c.lineWidth = h * 0.05; }
  }
};

/** Biển vải dọc in hoa anh đào treo trên vách nhà, hai mặt như nhau. Mặt chính hướng +Z. */
export function bloomBanner(k: C.StreetKit, x: number, y: number, z: number, w: number, h: number, n: number, text = 'さくら祭り') {
  const [bg, fg, petal] = [['#e8708c', '#ffffff', '#ffd9e4'], ['#fdf2ee', '#b8325a', '#f3a3ba'], ['#5b3a78', '#ffe9f0', '#e6a4d0']][n % 3];
  k.box('#4a5257', w + 0.3, 0.09, 0.09, x, y + h / 2 + 0.02, z);
  k.label({ key: `banner${n % 3}${text}`, glow: 0.55, res: 70, draw: (c, W, H) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, H); const r = rng(n * 5 + 2);
    for (let i = 0; i < 34; i++) { const px = r() * W, py = i % 2 ? H * (0.72 + r() * 0.28) : r() * H * 0.18, s = W * (0.05 + r() * 0.07); c.fillStyle = petal; for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(px + Math.cos(j * 1.257 + i) * s, py + Math.sin(j * 1.257 + i) * s, s * 0.72, 0, 7); c.fill(); } }
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; const ch = [...text], step = (H * 0.54) / ch.length, f = Math.min(W * 0.66, step * 0.94); c.font = `${f}px "Dela Gothic One", "M PLUS Rounded 1c", sans-serif`; ch.forEach((q, i) => c.fillText(q, W / 2, H * 0.19 + step * (i + 0.5)));
  } }, w, h, x, y, z);
}
