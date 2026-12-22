import * as THREE from 'three';
import { lerp, noise2, rng, smooth } from '../../core/math';
import { FONT, canvasTexture, textSign, type Color, type Kit } from '../kit';
import * as P from '../props';
import * as T from '../temple-kit';
import { rock } from './fuji-flora';
import { nobori } from './fuji-hanami';
import { BEND, BOAT_DOCK, BONBORI, CAFE, CAPE_TORII, CLEARING, GATE, HOKORA_AT, LOOKOUT, PIER, PLATFORM, PLAZA_Y, RAIL_Z, RYOKAN, STAIR, SWAN_DOCK, TRAIL_STEPS, TUNNEL_X, WINDOWS, gardenWalk, height, railZ, sakuraWalk, shore } from './fuji-layout';

/* Công trình ven hồ. Mỗi hàm vẽ thẳng vào toạ độ thế giới, trừ khi có ghi chú khác. */
const DARK = '#2c2726', BEAM = '#4d3528', WOOD = '#7a583e', WOOD_L = '#a7825f', PLASTER = '#f1e6d0', RED = '#c93a22', IRON = '#3f444c', STONE = '#a7a298', STONE_D = '#86827a', WHITE = '#f5f1e8';
const LAMP: Color[] = ['#f1cf9b', '#e9bf86', '#f6dab0', '#dfb079', '#f1c98f'];
/** Ván cầu phơi nắng gió: mỗi tấm một sắc. */
const PLANKS: Color[] = ['#a98f71', '#9d8367', '#b39a7c', '#a2886c', '#93795e'];
type V3 = [number, number, number];

// ——— Khối dựng hay dùng ———
/** Dầm cong theo trục x: mặt cắt chữ nhật chạy theo `y(u)`, u từ -1 tới 1. */
function curvedBeam(k: Kit, c: Color, W: number, y: (u: number) => number, h: (u: number) => number, d: number, seg = 16, slant = 0) {
  const pos: number[] = [], ring = (i: number) => { const u = (i / seg) * 2 - 1, x = (u * W) / 2, lo = y(u), hi = lo + h(u), s = Math.abs(u) > 0.999 ? Math.sign(u) * slant : 0; return [[x, lo, -d / 2], [x, lo, d / 2], [x + s, hi, d / 2], [x + s, hi, -d / 2]]; };
  const quad = (a: number[], b: number[], e: number[], f: number[]) => pos.push(...a, ...b, ...e, ...a, ...e, ...f);
  for (let i = 0; i < seg; i++) { const A = ring(i), B = ring(i + 1); for (let j = 0; j < 4; j++) { const q = (j + 1) % 4; quad(A[j], B[j], B[q], A[q]); } }
  const L = ring(0), R = ring(seg); quad(L[0], L[1], L[2], L[3]); quad(R[1], R[0], R[3], R[2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.put(g, c);
}
/** Mái hắt dốc ra trước, lợp từng dải ngói. */
function skirtRoof(k: Kit, w: number, reach: number, y: number, z: number, a: Color, b: Color, pitch = 0.36) {
  const n = Math.max(4, Math.round(w / 0.62));
  for (let i = 0; i < n; i++) k.boxr(i % 2 ? a : b, w / n, 0.13, reach, -w / 2 + ((i + 0.5) * w) / n, y, z + reach * 0.46, pitch);
  k.boxr(BEAM, w, 0.1, 0.08, 0, y - Math.sin(pitch) * reach * 0.5 - 0.02, z + reach * 0.92, pitch);
}
const FLAT = new THREE.PlaneGeometry(1, 1);
/** Nan cửa dẹt: chỉ một mặt trước, vì ba mặt kia không bao giờ thấy. */
const slat = (k: Kit, c: Color, w: number, h: number, x: number, y: number, z: number) => k.put(FLAT, c, x, y + h / 2, z, 0, 0, 0, w, h, 1);
/** Song lan can vuông, bỏ hai đầu. */
const BALUSTER = new THREE.CylinderGeometry(0.707, 0.707, 1, 4, 1, true).rotateY(Math.PI / 4);
const baluster = (k: Kit, c: Color, t: number, h: number, x: number, y: number, z: number) => k.put(BALUSTER, c, x, y + h / 2, z, 0, 0, 0, t, h, t);
/** Cửa giấy sáng đèn sau nan gỗ. `lit` = false: phòng tối. */
function shoji(k: Kit, w: number, h: number, x: number, y: number, z: number, bars = 4, rows = 2, lit = true, frame: Color = BEAM) {
  // Mỗi khung giấy một sắc đèn, dãy cửa sổ đêm không đều tăm tắp
  if (lit) k.lit(LAMP[Math.abs(Math.round(x * 7.3 + y * 5.1 + w * 3)) % LAMP.length], w, h, 0.05, x, y, z); else k.box('#6f7683', w, h, 0.05, x, y, z);
  for (let i = 0; i <= bars; i++) slat(k, frame, 0.05, h, x - w / 2 + (w * i) / bars, y, z + 0.075);
  for (let i = 0; i <= rows; i++) slat(k, frame, w + 0.05, 0.05, x, y + ((h - 0.05) * i) / rows, z + 0.08);
}
/** Cột cầu cắm xuống lòng hồ. */
const pile = (k: Kit, x: number, z: number, top: number, r = 0.1, c: Color = '#6a5645') => { k.cyl(c, r, r * 1.08, top + 3.2, x, -3.2, z, 8); k.cyl('#4b3d33', r * 1.05, r * 1.1, 0.5, x, -0.32, z, 8); k.cyl('#8a745c', r * 0.8, r * 1.02, 0.05, x, top, z, 8); };
/** Sàn ván: mỗi tấm nằm ngang lối đi, chạy dọc z. */
function deckZ(k: Kit, x: number, half: number, z0: number, z1: number, y: number, seed: number) {
  const r = rng(seed); let i = 0;
  for (let z = z0 + 0.12; z < z1 - 0.06; z += 0.235) k.boxr(PLANKS[Math.floor(r() * 5)], half * 2 + (r() - 0.5) * 0.09, 0.055, 0.205, x + (r() - 0.5) * 0.03, y - 0.028 + (i++ % 7 === 0 ? 0.006 : 0), z, 0, (r() - 0.5) * 0.012);
  for (const s of [-1, 1]) k.box('#6d5846', 0.13, 0.17, z1 - z0, x + s * (half - 0.2), y - 0.24, (z0 + z1) / 2);
}
/** Ngưỡng gỗ nơi lối đá gặp tấm ván đầu tiên. */
const sill = (k: Kit, x: number, half: number, y: number, z: number) => k.box('#6d5846', half * 2 + 0.12, 0.3, 0.34, x, y - 0.24, z);
function deckX(k: Kit, x0: number, x1: number, z: number, half: number, y: number, seed: number) {
  const r = rng(seed);
  for (let x = x0 + 0.12; x < x1 - 0.06; x += 0.235) k.boxr(PLANKS[Math.floor(r() * 5)], 0.205, 0.055, half * 2 + (r() - 0.5) * 0.08, x, y - 0.028, z, 0, (r() - 0.5) * 0.012);
  for (const s of [-1, 1]) k.box('#6d5846', x1 - x0, 0.17, 0.13, (x0 + x1) / 2, y - 0.24, z + s * (half - 0.2));
}
/** Dây chùng giữa hai điểm. */
function rope(k: Kit, a: V3, b: V3, sag: number, c: Color = '#c9b58e', r = 0.022, n = 7) {
  const at = (t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t)];
  for (let i = 0; i < n; i++) k.rod(c, r, at(i / n), at((i + 1) / n), 5);
}
/** Biển gỗ hai chân, chữ ngang, mặt hướng +Z. */
export function woodSign(k: Kit, text: string, w = 1.7, h = 0.5, y = 1.15, o: { bg?: string; fg?: string; sub?: string } = {}) {
  const { bg = '#e9d6b0', fg = '#3a2a20', sub } = o;
  for (const s of [-1, 1]) k.box(BEAM, 0.09, y + h + 0.12, 0.09, s * (w / 2 - 0.12), 0, -0.06);
  k.box('#cdb387', w, h, 0.06, 0, y, 0.02); k.boxr('#8a6a4a', w + 0.2, 0.07, 0.3, 0, y + h + 0.12, 0, 0.16);
  const px = Math.round((h / w) * 640);
  k.sign(canvasTexture(640, px, (c, W, H) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    let fs = H * (sub ? 0.46 : 0.6); c.font = `${fs}px ${FONT.display}`; const m = c.measureText(text).width; if (m > W * 0.86) { fs *= (W * 0.86) / m; c.font = `${fs}px ${FONT.display}`; }
    c.fillText(text, W / 2, sub ? H * 0.38 : H * 0.53); if (sub) { c.font = `700 ${H * 0.2}px ${FONT.body}`; c.fillText(sub, W / 2, H * 0.79); }
  }, text + (sub ?? '')), w - 0.1, h - 0.08, 0, y + h / 2, 0.056);
}
/** Đèn bonbori: hộp giấy lục giác trên cột thấp. */
export function bonbori(k: Kit, paper: Color = '#ffd9c2', h = 1.45) {
  k.box(BEAM, 0.3, 0.08, 0.3); k.box(BEAM, 0.08, h, 0.08);
  k.put(new THREE.CylinderGeometry(0.19, 0.13, 0.42, 6, 1), paper, 0, h + 0.21, 0, 0, 0, 0, 1, 1, 1, true);
  k.cyl(DARK, 0.15, 0.15, 0.04, 0, h - 0.02, 0, 6); k.cyl(DARK, 0.06, 0.27, 0.12, 0, h + 0.42, 0, 6); k.ball('#d9a93f', 0.035, 0, h + 0.57, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.rod(DARK, 0.009, [Math.sin(a) * 0.132, h, Math.cos(a) * 0.132], [Math.sin(a) * 0.194, h + 0.42, Math.cos(a) * 0.194], 3); }
  k.lamp(0, h + 0.2, 0, 1.25);
}
/** Dây đèn lồng nhỏ treo giữa hai điểm. */
export function lanternString(k: Kit, a: V3, b: V3, n: number, sag: number, colors: Color[] = ['#ffd3dc', '#fff1d2']) {
  rope(k, a, b, sag, '#4a4038', 0.01, 10);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag - 0.24, z = lerp(a[2], b[2], t); k.lantern(colors[i % colors.length], 0.135, 0.3, x, y, z); }
}
export function bench(k: Kit, w = 1.6) {
  for (let i = 0; i < 3; i++) k.box(PLANKS[i], w, 0.05, 0.13, 0, 0.42, -0.16 + i * 0.16);
  for (const s of [-1, 1]) { k.box(IRON, 0.07, 0.42, 0.44, s * (w / 2 - 0.2)); k.boxr(IRON, 0.06, 0.46, 0.06, s * (w / 2 - 0.2), 0.66, -0.28, -0.2); }
  for (let i = 0; i < 2; i++) k.boxr(PLANKS[i + 1], w, 0.12, 0.045, 0, 0.62 + i * 0.17, -0.27 - i * 0.035, -0.2);
}
/** Chậu gỗ trồng hoa. */
export function flowerTub(k: Kit, w = 1.3, colors: Color[] = ['#e85a7a', '#f7c948', '#fbf3f0', '#b78bdc'], seed = 1) {
  const r = rng(seed); k.box('#8a6a4a', w, 0.36, 0.46); for (const s of [-1, 1]) k.box('#6d5239', 0.06, 0.4, 0.5, s * (w / 2 - 0.05)); k.box('#5a4634', w - 0.08, 0.03, 0.38, 0, 0.34, 0);
  for (let i = 0; i < w * 17; i++) { const x = (r() - 0.5) * (w - 0.14), z = (r() - 0.5) * 0.36, h = 0.42 + r() * 0.14; k.ball(i % 3 ? colors[Math.floor((x / w + 0.5) * colors.length * 0.999)] : '#6a9a52', 0.065 + r() * 0.025, x, h - (i % 3 ? 0 : 0.05), z, 1, 0.8, 1, 0); }
}

// ——— Ga Kawaguchiko: ga cuối nhỏ kiểu nhà gỗ miền núi ———
const nameBoard = () => canvasTexture(900, 330, (c, w, h) => {
  c.fillStyle = '#fdfdfb'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#2f6fa8'; c.fillRect(0, h * 0.7, w, h * 0.11); c.fillStyle = '#e0556f'; c.fillRect(w / 2 - 26, h * 0.7, 52, h * 0.11);
  c.fillStyle = '#1b2536'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `104px ${FONT.display}`; c.fillText('かわぐちこ', w / 2, h * 0.26);
  c.font = `700 40px ${FONT.body}`; c.fillText('河口湖  Kawaguchiko', w / 2, h * 0.56);
  c.font = `700 34px ${FONT.body}`; c.textAlign = 'left'; c.fillText('さくらまち', 36, h * 0.91); c.textAlign = 'right'; c.fillText('さくらでら', w - 36, h * 0.91);
  c.strokeStyle = '#7fa6c9'; c.lineWidth = 7; c.lineJoin = 'round'; c.beginPath(); c.moveTo(36, h * 0.44); c.lineTo(92, h * 0.2); c.lineTo(112, h * 0.2); c.lineTo(168, h * 0.44); c.stroke(); // núi nhỏ ở góc biển
}, 'かわぐちこ河口湖さくらまちでらKawaguchiko');

export function station(k: Kit) {
  const Y = PLAZA_Y;
  k.at(-13.4, Y, 47.6, Math.PI, () => {
    const w = 13.4, d = 6.2, f = d / 2, H = 3.05;
    k.box('#8c877d', w + 0.5, 0.34, d + 0.5, 0, -0.04, 0); k.box(PLASTER, w, H, d, 0, 0.3, 0); k.box(WOOD, w + 0.06, 0.92, d + 0.06, 0, 0.3, 0);
    for (let i = 0; i <= 8; i++) { const x = -w / 2 + (w * i) / 8; for (const s of [-1, 1]) k.box(BEAM, 0.15, H, 0.12, x, 0.3, s * (f + 0.02)); }
    for (const s of [-1, 1]) { for (const z of [-f, -f / 3, f / 3, f]) k.box(BEAM, 0.12, H, 0.15, s * (w / 2 + 0.02), 0.3, z); for (const y of [1.2, 3.18]) { k.box(BEAM, w + 0.1, 0.14, 0.13, 0, y, s * (f + 0.03)); k.box(BEAM, 0.13, 0.14, d, s * (w / 2 + 0.03), y, 0); } }
    for (const i of [0, 1, 2, 5, 6, 7]) { const x = -w / 2 + (w * (i + 0.5)) / 8; for (const s of [-1, 1]) k.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => shoji(k, 1.42, 1.62, x, 1.36, f + 0.03, 2, 3)); }
    // Lối vào giữa, mái đón có đầu hồi và đồng hồ
    k.box(BEAM, 3.0, 2.35, 0.04, 0, 0.34, f + 0.02); glowPane(k, 3.0, 2.35, 0, 0.34, f + 0.05, '#eebf84', '#a87340'); for (let i = 0; i <= 4; i++) k.box(BEAM, 0.08, 2.4, 0.12, -1.5 + i * 0.75, 0.32, f + 0.06); k.box(BEAM, 3.2, 0.14, 0.14, 0, 2.68, f + 0.06); k.box(BEAM, 3.0, 0.07, 0.1, 0, 1.42, f + 0.07);
    for (const s of [-1, 1]) { k.box('#8c877d', 0.5, 0.5, 0.5, s * 2.15, 0, f + 1.75); k.box(BEAM, 0.2, 2.6, 0.2, s * 2.15, 0.5, f + 1.75); k.boxr(BEAM, 0.1, 0.8, 0.1, s * 1.85, 2.75, f + 1.75, 0, 0, s * 0.7); }
    k.box(BEAM, 4.9, 0.2, 0.2, 0, 3.02, f + 1.75); k.box('#8c877d', 5, 0.14, 2.3, 0, 0, f + 1.1);
    k.at(0, 0, f + 0.95, Math.PI / 2, () => k.roof(3.9, 5.7, 1.75, 3.1, { a: '#7f473a', b: '#6e3c32', lift: 0.05, sag: 0.08, gable: null }));
    k.at(0, 0, f + 1.86, 0, () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-2.3, 3.2, 0, 2.3, 3.2, 0, 0, 4.66, 0], 3)); g.computeVertexNormals(); k.put(g, PLASTER); k.box(BEAM, 0.14, 1.4, 0.1, 0, 3.2, 0.04); k.box(BEAM, 3.1, 0.12, 0.1, 0, 3.66, 0.04); });
    k.put(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 24), '#fffaf0', 0, 3.98, f + 1.98, Math.PI / 2, 0, 0, 1, 1, 1, true); k.put(new THREE.TorusGeometry(0.37, 0.05, 6, 24), DARK, 0, 3.98, f + 2.02); k.boxr(DARK, 0.035, 0.24, 0.02, 0.055, 4.07, f + 2.05, 0, 0, -0.5); k.boxr(DARK, 0.028, 0.3, 0.02, -0.12, 3.92, f + 2.05, 0, 0, 1.9);
    k.roof(w + 1.7, d + 2.1, 2.35, H + 0.28, { a: '#7f473a', b: '#6e3c32', lift: 0.1, sag: 0.1, gable: PLASTER });
    k.box('#e9d6b0', 3.5, 0.62, 0.08, 0, 2.28, f + 1.92); k.sign(textSign({ text: '河口湖駅', bg: '#f3e7cb', fg: '#33241c', w: 640, h: 112, size: 0.76 }), 3.4, 0.54, 0, 2.59, f + 1.97);
    k.lamp(0, 2.4, f + 2.1, 3); for (const s of [-1, 1]) k.lantern('#fff0cc', 0.17, 0.4, s * 2.15, 2.36, f + 2.02);
    k.block(w + 0.2, d + 0.2, 0, 0, 6.5); for (const s of [-1, 1]) k.block(0.5, 0.5, s * 2.15, f + 1.75, 2);
    k.at(4.6, 0.02, f + 0.75, 0, () => { bench(k, 2); k.block(2, 0.7, 0, 0, 1); }); k.at(-4.7, 0, f + 0.62, 0, () => { flowerTub(k, 2.2, undefined, 5); k.block(2.2, 0.5, 0, 0, 0.8); });
  });
  // Sân ga thấp, chạy dọc đường ray
  const L = PLATFORM.x1 - PLATFORM.x0, cx = (PLATFORM.x0 + PLATFORM.x1) / 2, D = PLATFORM.z1 - PLATFORM.z0, h = PLATFORM.y - Y;
  k.box('#b5b0a5', L, h + 0.4, D, cx, Y - 0.4, (PLATFORM.z0 + PLATFORM.z1) / 2); k.box('#cfcabf', L, 0.04, D - 0.7, cx, PLATFORM.y - 0.015, PLATFORM.z0 + D / 2 - 0.25); k.box('#e6bf3c', L, 0.03, 0.34, cx, PLATFORM.y, PLATFORM.z1 - 0.72); k.box('#8f8a80', L, 0.16, 0.24, cx, PLATFORM.y - 0.14, PLATFORM.z1 - 0.06);
  for (let i = 0; i < 3; i++) k.box('#c0bbb0', PLATFORM.stepX * 2, h * ((i + 1) / 4), 0.42, 0, Y, PLATFORM.z0 - 1.05 + i * 0.36);
  // Hàng rào gỗ thấp giữa quảng trường và sân ga
  const fence = (x0: number, x1: number) => { const n = Math.round((x1 - x0) / 0.42); for (let i = 0; i <= n; i++) baluster(k, i % 4 ? WHITE : '#d9d2c4', 0.08, 0.95, lerp(x0, x1, i / n), PLATFORM.y - 0.05, PLATFORM.z0 + 0.12); for (const y of [0.3, 0.7]) k.box(WHITE, x1 - x0, 0.08, 0.05, (x0 + x1) / 2, PLATFORM.y + y, PLATFORM.z0 + 0.15); k.block(x1 - x0, 0.9, (x0 + x1) / 2, PLATFORM.z0 - 0.15, 1.2); };
  fence(PLATFORM.stepX + 0.2, PLATFORM.x1 - 0.2); fence(PLATFORM.x0 + 0.2, -PLATFORM.stepX - 0.2);
  // Mái che và biển tên ga
  for (const x of [7.4, 12.2, 17, 21.8]) { k.box(BEAM, 0.17, 2.75, 0.17, x, PLATFORM.y, 54.5); k.boxr(BEAM, 0.1, 0.1, 1.5, x, PLATFORM.y + 2.5, 55.1, -0.5); k.block(0.3, 0.3, x, 54.5, 2); }
  k.at(14.6, PLATFORM.y + 2.75, 55.2, 0, () => { const n = 26; for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.boxr(i % 2 ? '#7f473a' : '#6e3c32', 16.4 / n, 0.1, 1.95, -8.2 + ((i + 0.5) * 16.4) / n, 0.18, s * 0.86, s * 0.26); k.box(BEAM, 16.6, 0.12, 0.2, 0, 0.42, 0); });
  k.at(6, PLATFORM.y, 54.2, Math.PI, () => { for (const s of [-1, 1]) k.box('#e4e6e6', 0.1, 1.95, 0.1, s * 1.42); k.box('#e4e6e6', 3.1, 1.2, 0.09, 0, 0.88, 0); k.sign(nameBoard(), 2.98, 1.09, 0, 1.48, 0.062); k.sign(nameBoard(), 2.98, 1.09, 0, 1.48, -0.062, Math.PI); k.block(3, 0.3, 0, 0, 1.6); });
  for (const x of [10.6, 18.6]) k.at(x, PLATFORM.y, 54.7, 0, () => { bench(k, 2.2); k.block(2.2, 0.6, 0, 0, 1); });
  for (const x of [9.8, 14.6, 19.4]) { k.lit('#fff0cc', 0.9, 0.07, 0.16, x, PLATFORM.y + 2.62, 55.2); k.lamp(x, PLATFORM.y + 2.5, 55.2, 2.4); }
  rails(k);
}

function rails(k: Kit) {
  const x0 = -25, len = TUNNEL_X + 6 - x0, cx = x0 + len / 2, y = PLAZA_Y;
  k.box('#8f877c', len, 0.16, 3.1, cx, y - 0.02, RAIL_Z);
  for (let x = x0 + 0.4; x < TUNNEL_X; x += 0.95) k.box(Math.round(x * 3) % 3 ? '#6b4f3c' : '#5e4636', 0.24, 0.09, 2.2, x, y + 0.13, RAIL_Z);
  for (const s of [-0.62, 0.62]) { k.box('#8b7a6c', len, 0.12, 0.09, cx, y + 0.2, RAIL_Z + s); k.box('#b9bfc4', len, 0.02, 0.06, cx, y + 0.315, RAIL_Z + s); }
  // Ụ chắn cuối đường ray
  for (const s of [-0.7, 0.7]) { k.box('#c93a22', 0.16, 1.1, 0.16, x0 + 0.6, y + 0.1, RAIL_Z + s); k.rod('#c93a22', 0.06, [x0 + 0.6, y + 1.05, RAIL_Z + s], [x0 - 0.7, y + 0.1, RAIL_Z + s]); }
  for (let i = 0; i < 6; i++) k.box(i % 2 ? '#fbf7ee' : '#c93a22', 0.12, 0.34, 0.36, x0 + 0.68, y + 0.82, RAIL_Z - 0.9 + i * 0.36);
  for (let x = 2; x < TUNNEL_X - 4; x += 27) { k.cyl('#8b8a86', 0.09, 0.12, 6.4, x, y, RAIL_Z + 2.5, 7); k.rod('#8b8a86', 0.04, [x, y + 5.7, RAIL_Z + 2.5], [x, y + 5.9, RAIL_Z - 0.2], 5); if (x + 27 < TUNNEL_X) { rope(k, [x, y + 5.7, RAIL_Z], [x + 27, y + 5.7, RAIL_Z], 0.34, '#9aa3a8', 0.012, 6); } }
  // Cửa hầm đá, tàu từ lòng đồi chui ra. Vách khoét lỗ thật, bên trong là vòm gạch tối dần
  k.at(TUNNEL_X + 0.6, y - 0.4, RAIL_Z, -Math.PI / 2, () => {
    const W = 1.78, S = 3.5, arch = (R: number, foot: number, n = 18) => [new THREE.Vector2(R, foot), ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return new THREE.Vector2(Math.cos(a) * R, S + Math.sin(a) * R); }), new THREE.Vector2(-R, foot)];
    const face = new THREE.Shape([new THREE.Vector2(-6.5, -0.3), new THREE.Vector2(6.5, -0.3), new THREE.Vector2(6.5, 7.6), new THREE.Vector2(-6.5, 7.6)]); face.holes.push(new THREE.Path(arch(W, -0.1)));
    k.put(new THREE.ExtrudeGeometry(face, { depth: 1.1, bevelEnabled: false }), '#8a857b', 0, 0, -0.7); k.box('#9d978c', 13.4, 0.5, 1.6, 0, 7.5, -0.15); k.box('#7d786f', 13.2, 0.2, 1.4, 0, 7.3, -0.15);
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const x = -5.8 + i * 1.45 + (j % 2) * 0.7, yy = 0.5 + j * 0.8; if (Math.hypot(x, Math.max(0, yy - S)) < 3.1 || Math.abs(x) > 6 || (i * 7 + j * 5) % 4 === 0) continue; k.box(['#938e84', '#827d74', '#8f897d'][(i + j) % 3], 1.36, 0.72, 0.06, x, yy - 0.36, 0.41); } // đá hộc so le
    const rim = arch(W, 0), tone = (d: number) => new THREE.Color('#5a5048').multiplyScalar(Math.pow(1 - d, 2.2) * 0.9 + 0.02), pos: number[] = [], col: number[] = [];
    for (let q = 0; q < 6; q++) for (let i = 0; i < rim.length - 1; i++) { const a = rim[i], b = rim[i + 1], z0 = 0.4 - q * 0.55, z1 = z0 - 0.55, A = [a.x, a.y, z0], B = [b.x, b.y, z0], C = [b.x, b.y, z1], D = [a.x, a.y, z1], c0 = tone(q / 6), c1 = tone((q + 1) / 6); for (const [v, c] of [[A, c0], [C, c1], [D, c1], [A, c0], [B, c0], [C, c1]] as const) { pos.push(...v); col.push(c.r, c.g, c.b); } }
    const barrel = new THREE.BufferGeometry(); barrel.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); barrel.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); barrel.computeVertexNormals(); k.put(barrel, null); k.box('#020203', 3.8, 5.6, 0.1, 0, 0, -2.95);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(i % 2 ? '#b3ada0' : '#a49e92', 0.52, 0.57, 0.3, s * 2.03, 0.1 + i * 0.57, 0.45);
    for (let i = 0; i <= 13; i++) { const a = (i / 13) * Math.PI, soot = Math.pow(Math.sin(a), 6); k.boxr(new THREE.Color(i % 2 ? '#b3ada0' : '#a49e92').lerp(new THREE.Color('#544c46'), soot * 0.8), 0.5, i === 6 || i === 7 ? 0.72 : 0.58, 0.3, Math.cos(a) * 2.03, S + Math.sin(a) * 2.03, 0.45, 0, 0, a - Math.PI / 2); }
    for (let i = 0; i < 7; i++) { const u = (i - 3) / 3; k.boxr(['#6b645b', '#5f5850'][i % 2], 0.34, 1.5 - Math.abs(u) * 0.9, 0.03, u * 0.98, 6.15 - Math.abs(u) * 0.35, 0.415, 0, 0, -u * 0.12); } // vệt khói ám trên đỉnh vòm
    k.at(3.3, 0.4, 1.3, 0, () => { k.cyl(IRON, 0.05, 0.07, 2.5, 0, 0, 0, 7); k.box(DARK, 0.36, 0.82, 0.2, 0, 2.3, 0); k.put(new THREE.SphereGeometry(0.1, 10, 8), '#ff5b46', 0, 2.88, 0.1, 0, 0, 0, 1, 1, 0.5, true); k.put(new THREE.SphereGeometry(0.1, 10, 8), '#2b4c3a', 0, 2.55, 0.1, 0, 0, 0, 1, 1, 0.5); });
    for (const s of [-1, 1]) k.block(4.6, 1.4, s * 4.1, -0.2, 8);
  });
}

// ——— Ryokan 湖月館 ———
/** Bốn mức đèn phòng: [sát trần, sát sàn]. Giấy dán khung nhuộm vàng nghệ, tối dần xuống chiếu. */
const ROOM: [string, string][] = [['#f0c08a', '#a86f3c'], ['#dba56c', '#8a5a34'], ['#b98350', '#6d4529'], ['#f3cf9e', '#c08a52']];
/** Tấm sáng chuyển màu từ trên xuống. */
function glowPane(k: Kit, w: number, h: number, x: number, y: number, z: number, top: string, low: string) {
  const g = new THREE.PlaneGeometry(w, h, 1, 3).toNonIndexed(), p = g.attributes.position, a = new THREE.Color(low), b = new THREE.Color(top), c = new THREE.Color(), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.copy(a).lerp(b, Math.pow(Math.max(0, p.getY(i) / h + 0.5), 1.2)).toArray(col, i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); k.put(g, null, x, y + h / 2, z, 0, 0, 0, 1, 1, 1, true);
}
/** Một gian phòng nhìn từ ngoài: hai cánh giấy, có gian kéo hé, có bóng khách, lọ hoa, đèn treo. */
function room(k: Kit, w: number, h: number, x: number, y: number, z: number, r: () => number, lit: boolean) {
  const [top, low] = ROOM[Math.floor(r() * 4)], ajar = lit && r() < 0.34, half = w / 2;
  k.box(BEAM, w, h, 0.04, x, y, z - 0.03);
  if (!lit) k.box('#59606e', w, h, 0.05, x, y, z);
  else if (ajar) { const s = r() < 0.5 ? -1 : 1; glowPane(k, half, h, x - (s * half) / 2, y, z + 0.03, top, low); glowPane(k, half, h, x + (s * half) / 2, y, z - 0.005, '#8a5c38', '#4a2f1f'); k.lit('#ffd9a0', 0.3, 0.2, 0.02, x + (s * half) / 2, y + h * 0.7, z + 0.01); k.box(DARK, 0.02, h * 0.16, 0.02, x + (s * half) / 2, y + h * 0.83, z + 0.01); }
  else glowPane(k, w, h, x, y, z + 0.03, top, low);
  const act = r(); // bóng in lên giấy
  if (lit && act < 0.2) { const q = x + (r() - 0.5) * half; k.ball('#3b2619', 0.15, q, y + 0.98, z + 0.035, 1, 1.05, 0.06, 2); k.ball('#3b2619', 0.08, q + 0.05, y + 1.14, z + 0.035, 1, 1, 0.06, 1); k.put(new THREE.CylinderGeometry(0.13, 0.3, 0.86, 8), '#3b2619', q, y + 0.43, z + 0.035, 0, 0, 0, 1, 1, 0.04); }
  else if (lit && act < 0.36) { const q = x + (r() < 0.5 ? -1 : 1) * half * 0.55; k.box('#4a2f1f', 0.5, 0.3, 0.015, q, y, z + 0.035); k.cyl('#3b2619', 0.05, 0.09, 0.26, q, y + 0.3, z + 0.035, 8); for (let i = 0; i < 4; i++) k.rod('#3b2619', 0.011, [q, y + 0.54, z + 0.036], [q - 0.22 + i * 0.15, y + 0.92 + (i % 2) * 0.16, z + 0.036], 4); }
  for (let i = 0; i <= 6; i++) slat(k, BEAM, i % 3 ? 0.028 : 0.06, h, x - half + (w * i) / 6, y, z + 0.068); for (const q of [0.3, 0.62]) slat(k, BEAM, w, 0.028, x, y + h * q, z + 0.066); for (const q of [0, h - 0.05]) slat(k, BEAM, w + 0.05, 0.06, x, y + q, z + 0.08);
}
export function ryokan(k: Kit) {
  const TILE: [Color, Color] = ['#4c545d', '#40474f'];
  k.at(RYOKAN.x, 2.4, RYOKAN.z, Math.PI, () => {
    const wing = (w: number, d: number, floors: number, x: number, z: number, seed: number) => k.at(x, 0, z, 0, () => {
      const F = 2.95, f = d / 2, r = rng(seed), bays = Math.round(w / 2.7), bw = w / bays;
      k.box('#8c877d', w + 0.6, 0.4, d + 0.6, 0, -0.1, 0); k.box('#eadfc8', w, F * floors, d, 0, 0.3, 0);
      for (let q = 0; q < floors; q++) {
        const y = 0.3 + q * F, front = q ? f - 0.02 : f + 0.02;
        k.box(q ? WOOD : BEAM, w + 0.04, 0.55, 0.08, 0, y, f + 0.02); k.box(BEAM, w + 0.1, 0.16, 0.12, 0, y + 2.52, f + 0.04);
        for (let i = 0; i <= bays; i++) k.box(BEAM, 0.16, F, 0.2, -w / 2 + i * bw, y, f + 0.05);
        for (let i = 0; i < bays; i++) room(k, bw - 0.42, 1.86, -w / 2 + (i + 0.5) * bw, y + 0.62, front + 0.06, r, q === 0 || r() < 0.72);
        if (q) { // ban công nhìn ra hồ
          k.box('#6a4d38', w, 0.1, 1.1, 0, y + 0.02, f + 0.6); k.box(BEAM, w, 0.09, 0.08, 0, y + 0.98, f + 1.08); k.box(BEAM, w, 0.05, 0.05, 0, y + 0.56, f + 1.08);
          for (let i = 0; i <= bays * 4; i++) baluster(k, BEAM, i % 4 ? 0.045 : 0.1, 0.95, -w / 2 + (w * i) / (bays * 4), y + 0.06, f + 1.08);
        }
        if (q < floors - 1) { k.at(0, 0, 0, 0, () => skirtRoof(k, w + 0.7, 1.75, y + F - 0.12, f + 0.02, ...TILE, 0.3)); k.at(0, 0, 0, Math.PI, () => skirtRoof(k, w + 0.7, 1.2, y + F - 0.12, f + 0.02, ...TILE, 0.3)); }
        for (const s of [-1, 1]) { k.box(BEAM, 0.1, 0.16, d, s * (w / 2 + 0.03), y + 2.52, 0); for (const zz of [-0.5, 0, 0.5]) k.box(BEAM, 0.1, F, 0.16, s * (w / 2 + 0.03), y, zz * d * 0.98); k.at(s * (w / 2 + 0.02), 0, d * 0.25, (s * Math.PI) / 2, () => shoji(k, 1.5, 1.3, 0, y + 0.9, 0, 3, 2, r() < 0.6)); }
        for (let i = 0; i < bays; i += 2) k.at(0, 0, 0, Math.PI, () => shoji(k, 1.4, 1.2, -w / 2 + (i + 0.5) * bw, y + 1, f + 0.02, 3, 2, r() < 0.5));
      }
      k.roof(w + 2, d + 2.6, d * 0.36, 0.3 + F * floors - 0.05, { a: TILE[0], b: TILE[1], lift: 0.4, sag: 0.4, gable: '#eadfc8' });
      k.block(w + 0.4, d + 0.4, 0, 0, F * floors + 3);
    });
    wing(24.3, 10, 4, 3, -0.6, 11); wing(10.8, 8.6, 3, -14.6, 1.4, 23);
    // Tiền sảnh: đầu hồi quay ra hồ, rèm chàm, đèn giấy
    k.at(2.5, 0, 7.3, 0, () => {
      k.box('#8c877d', 6.6, 0.3, 4.6, 0, -0.06, 0); for (const s of [-1, 1]) for (const z of [-1.6, 1.75]) { k.box('#77736a', 0.46, 0.3, 0.46, s * 2.6, 0.2, z); k.box(BEAM, 0.24, 2.85, 0.24, s * 2.6, 0.44, z); }
      k.box(BEAM, 5.8, 0.24, 0.24, 0, 3.05, 1.75); k.at(0, 0, 0, Math.PI / 2, () => k.roof(5.4, 7.4, 1.9, 3.25, { a: '#4c545d', b: '#40474f', lift: 0.12, sag: 0.3, gable: null }));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-2.9, 3.3, 1.95, 2.9, 3.3, 1.95, 0, 4.85, 1.95], 3)); g.computeVertexNormals(); k.put(g, '#eadfc8'); k.box(BEAM, 0.16, 1.5, 0.12, 0, 3.3, 1.98);
      k.box('#e6cfa0', 2.7, 0.7, 0.1, 0, 3.36, 2.08); k.sign(textSign({ text: '湖月館', bg: '#efdcb0', fg: '#2b211c', w: 480, h: 116, size: 0.8 }), 2.6, 0.62, 0, 3.71, 2.14);
      k.sign(textSign({ text: '旅館', bg: '#34507a', fg: '#fbf7ee', w: 512, h: 190, split: 4, size: 0.62 }), 4.6, 1.15, 0, 2.42, 1.62);
      glowPane(k, 4.2, 2.3, 0, 0.3, -1.69, '#e6b274', '#9c6636'); for (let i = 0; i <= 6; i++) k.box(BEAM, 0.07, 2.35, 0.1, -2.1 + i * 0.7, 0.28, -1.68);
      for (const s of [-1, 1]) k.lantern('#fff0cc', 0.26, 0.66, s * 2.6, 2.2, 2.1);
      k.block(0.5, 0.5, -2.6, 1.75, 3); k.block(0.5, 0.5, 2.6, 1.75, 3); k.block(5.4, 0.6, 0, -1.3, 3); k.lamp(0, 2, 0.6, 5);
    });
  });
  const f = RYOKAN.z - 11.4;
  for (const [x, kind, s] of [[-46.6, 'kasuga', 1], [-57.4, 'kasuga', 1.05], [-37.8, 'yukimi', 1]] as const) { const z = f - (kind === 'yukimi' ? 1.2 : 0.4); k.at(x, height(x, z) - 0.03, z, 0.3, () => T.stoneLantern(k, kind, { s, seed: Math.round(-x) })); k.block(0.8, 0.8, x, z, 1.4); }
  // Hàng rào tre thấp hai bên cổng
  for (const [x0, x1] of [[-68, -58.6], [-45.4, -36.4]]) { const n = Math.round((x1 - x0) / 0.3); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n); k.cyl(i % 6 ? '#b7a56a' : '#8a7a4c', 0.045, 0.05, i % 6 ? 0.85 : 1.02, x, height(x, 41.4) - 0.05, 41.4, 6); } for (const y of [0.35, 0.72]) k.rod('#8f8052', 0.035, [x0, height(x0, 41.4) + y, 41.46], [x1, height(x1, 41.4) + y, 41.46], 5); k.block(x1 - x0, 0.3, (x0 + x1) / 2, 41.4, 1); }
}

/** 足湯: bồn ngâm chân nước nóng dưới mái gỗ. Trả về mặt nước bốc hơi. */
export function footbath(k: Kit, x: number, z: number): THREE.Vector3 {
  const y = height(x, z);
  k.at(x, y - 0.04, z, 0, () => {
    k.box('#9d978c', 5.2, 0.12, 4); for (const [a, b] of [[-2.2, -1.6], [2.2, -1.6], [-2.2, 1.6], [2.2, 1.6]]) { k.box(BEAM, 0.18, 2.5, 0.18, a, 0.1, b); k.block(0.3, 0.3, a, b, 2); }
    k.box(BEAM, 4.8, 0.16, 0.16, 0, 2.5, -1.6); k.box(BEAM, 4.8, 0.16, 0.16, 0, 2.5, 1.6); k.roof(5.9, 4.7, 1.15, 2.6, { a: '#6d5140', b: '#5f4637', lift: 0.08, sag: 0.1, gable: null });
    for (const s of [-1, 1]) { k.box(WOOD_L, 3.6, 0.1, 0.46, 0, 0.4, s * 0.98); k.box(WOOD, 3.5, 0.34, 0.1, 0, 0.1, s * 0.82); k.box(STONE, 0.3, 0.42, 1.7, s * 1.72, 0.1, 0); }
    k.box('#5fa3a6', 3.2, 0.03, 1.56, 0, 0.32, 0); k.rod('#8fa25a', 0.055, [1.9, 0.95, 0], [1.2, 0.8, 0], 7); k.rod('#d9f0f0', 0.028, [1.2, 0.79, 0], [1.12, 0.36, 0], 5); k.box(STONE_D, 0.35, 0.95, 0.35, 2, 0.1, 0);
    k.sign(textSign({ text: '足湯 ♨', bg: '#c8503a', fg: '#fff7ea', w: 512, h: 130, size: 0.72, font: 'body' }), 1.7, 0.42, 0, 2.28, -1.7, Math.PI); k.lantern('#fff0cc', 0.17, 0.4, -1.5, 2.12, -1.68); k.lantern('#fff0cc', 0.17, 0.4, 1.5, 2.12, -1.68);
    k.block(3.9, 2.3, 0, 0, 1);
  });
  return new THREE.Vector3(x, y + 0.3, z);
}

// ——— Cầu gỗ chính, bến thiên nga, bến tàu ———
/** Thuyền gỗ nhỏ, mũi hướng +Z. Vẽ quanh gốc, mặt nước ở y = 0. */
export function rowboat(k: Kit, c: Color = '#8a6a4b', inner: Color = '#b0926c') {
  const n = 12, L = 3.7, half = (t: number) => 0.66 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)), 0.72) * (t > 0.96 ? 0.35 : 1), sheer = (t: number) => 0.36 + 0.3 * Math.pow(Math.abs(t - 0.4) / 0.6, 2.4), pos: number[] = [], ins: number[] = [];
  const ring = (i: number, k2: number) => { const t = i / n, z = (t - 0.5) * L, w = half(t) * k2, top = sheer(t); return [[-w, top, z], [-w * 0.74, 0.02 + (1 - k2), z], [0, -0.13 + (1 - k2) * 0.8, z], [w * 0.74, 0.02 + (1 - k2), z], [w, top, z]]; };
  const q = (o: number[], a: number[], b: number[], e: number[], f: number[]) => o.push(...a, ...b, ...e, ...a, ...e, ...f);
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const A = ring(i, 1), B = ring(i + 1, 1), a = ring(i, 0.9), b = ring(i + 1, 0.9); q(pos, A[j], A[j + 1], B[j + 1], B[j]); q(ins, a[j + 1], a[j], b[j], b[j + 1]); if (j === 0) q(ins, A[0], B[0], b[0], a[0]); if (j === 3) q(ins, B[4], A[4], a[4], b[4]); }
  const S = ring(0, 1); q(pos, S[1], S[0], S[4], S[3]); pos.push(...S[1], ...S[3], ...S[2]); { const s = ring(0, 0.9); q(ins, s[0], s[1], s[3], s[4]); }
  for (const [p, col] of [[pos, c], [ins, inner]] as const) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.put(g, col); }
  for (const z of [-1.1, 0.1, 1.1]) k.box(WOOD_L, z > 1 ? 0.86 : 1.14, 0.05, 0.26, 0, 0.27, z);
  for (const s of [-1, 1]) { k.rod('#c4a678', 0.022, [s * 0.36, 0.38, -1.3], [s * 0.2, 0.42, 1.1], 5); k.boxr('#c4a678', 0.13, 0.03, 0.46, s * 0.38, 0.375, -1.5); }
}

export function mainPier(k: Kit) {
  const { x, half, z1, y, end } = PIER;
  deckZ(k, x, half, end.z1, z1 - 1.5, y, 5); deckX(k, end.x0, end.x1, (end.z0 + end.z1) / 2, (end.z1 - end.z0) / 2, y, 8);
  sill(k, x, half, y, 0.58);
  for (let z = z1 - 2.6, i = 0; z > end.z1 - 0.2; z -= 2.62, i++) for (const s of [-1, 1]) pile(k, x + s * (half + 0.06), z, y + (i % 2 ? 0.12 : 0.62));
  for (const [px, pz, t] of [[end.x0 - 0.06, end.z0 + 0.1, 0.92], [end.x1 + 0.06, end.z0 + 0.1, 0.92], [end.x0 - 0.06, end.z1 - 0.1, 0.62], [end.x1 + 0.06, end.z1 - 0.1, 0.62]]) pile(k, px, pz, y + t, 0.115);
  for (const [px, pz] of [[end.x0 - 0.06, end.z0 + 0.1], [end.x1 + 0.06, end.z0 + 0.1]]) for (let i = 0; i < 3; i++) k.put(new THREE.TorusGeometry(0.13, 0.024, 5, 12), '#cdb98f', px, y + 0.62 + i * 0.05, pz, Math.PI / 2, 0, i * 0.5);
  // Một ngọn đèn nhỏ treo ở cọc cuối cầu
  const lx = end.x1 + 0.06, lz = end.z0 + 0.1; k.rod(IRON, 0.018, [lx, y + 0.86, lz], [lx - 0.34, y + 0.92, lz + 0.06], 5); k.lantern('#ffe3ae', 0.13, 0.28, lx - 0.33, y + 0.72, lz + 0.06);
  // Ghế dài thấp cho người ngồi chờ bình minh
  k.at(end.x1 - 0.62, y, end.z1 - 0.95, -Math.PI / 2, () => { k.box(WOOD_L, 1.5, 0.07, 0.34, 0, 0.36, 0); for (const s of [-1, 1]) k.box(WOOD, 0.08, 0.36, 0.28, s * 0.6); });
  k.block(0.4, 1.5, end.x1 - 0.62, end.z1 - 0.95, 1.2);
}

export function swanDock(k: Kit) {
  const { y, walk, tee } = SWAN_DOCK, x = (walk.x0 + walk.x1) / 2, w = (walk.x1 - walk.x0) / 2, tz = (tee.z0 + tee.z1) / 2;
  deckZ(k, x, w, tee.z1, walk.z1 - 1.3, y, 12); deckX(k, tee.x0, tee.x1, tz, (tee.z1 - tee.z0) / 2, y, 15); for (let i = 0; i < 3; i++) k.box(PLANKS[i], w * 2, 0.09, 0.42, x, y + i * 0.17, walk.z1 - 1.25 + i * 0.4);
  for (let z = walk.z1 - 2; z > walk.z0; z -= 3) for (const s of [-1, 1]) pile(k, x + s * (w + 0.06), z, y + 0.4);
  for (let q = tee.x0 + 0.2; q <= tee.x1; q += 3.23) { pile(k, q, tee.z1 + 0.06, y + 0.42); pile(k, q, tee.z0 - 0.06, y + 0.3); }
  // Dây đèn lồng chạy dọc cầu tàu, về đêm soi bóng xuống nước
  const top = y + 2.75, xs = [tee.x0 + 0.15, x - 4.4, x + 4.4, tee.x1 - 0.15]; // chừa giữa bến trống để đỉnh núi đứng một mình
  for (const q of xs) { k.cyl(BEAM, 0.05, 0.065, 2.8, q, y - 0.03, tee.z1 - 0.12, 7); k.ball('#d9a93f', 0.06, q, top + 0.08, tee.z1 - 0.12); }
  xs.slice(1).forEach((q, i) => lanternString(k, [xs[i], top, tee.z1 - 0.12], [q, top, tee.z1 - 0.12], 6, 0.46));
  k.at(x - 2.4, height(x - 2.4, 5.2) - 0.02, 5.2, -0.35, () => woodSign(k, '貸しボート', 1.6, 0.56, 0.95, { sub: 'スワンボート' })); k.block(1.5, 0.4, x - 2.4, 5.2, 1.75);
}

export function boatDock(k: Kit) {
  const { y, walk, tee } = BOAT_DOCK, x = (walk.x0 + walk.x1) / 2, w = (walk.x1 - walk.x0) / 2, tz = (tee.z0 + tee.z1) / 2;
  deckZ(k, x, w, tee.z1, walk.z1, y, 21); deckX(k, tee.x0, tee.x1, tz, (tee.z1 - tee.z0) / 2, y, 22); sill(k, x, w, y, -0.62);
  const rail = (a: V3, b: V3) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.9)); for (let i = 0; i <= n; i++) k.box('#f1ece0', 0.09, 1.02, 0.09, lerp(a[0], b[0], i / n), y, lerp(a[2], b[2], i / n)); for (const h of [0.52, 0.98]) k.rod('#f1ece0', 0.04, [a[0], y + h, a[2]], [b[0], y + h, b[2]], 6); };
  for (const s of [-1, 1]) rail([x + s * (w - 0.08), y, walk.z1 - 0.3], [x + s * (w - 0.08), y, tee.z1 + 0.05]);
  rail([tee.x0 + 0.1, y, tee.z1 - 0.1], [x - w + 0.08, y, tee.z1 - 0.1]); rail([x + w - 0.08, y, tee.z1 - 0.1], [tee.x1 - 0.1, y, tee.z1 - 0.1]);
  for (let z = walk.z1 - 2; z > walk.z0; z -= 3.4) for (const s of [-1, 1]) pile(k, x + s * (w + 0.1), z, y - 0.1, 0.13);
  for (let q = tee.x0 + 0.4; q <= tee.x1; q += 3.6) { pile(k, q, tee.z0 - 0.08, y + 0.35, 0.14); pile(k, q, tee.z1 + 0.08, y - 0.1, 0.13); }
  for (const q of [tee.x0 + 0.3, tee.x1 - 0.3]) { k.cyl(IRON, 0.05, 0.07, 3, q, y, tee.z1 - 0.3, 8); k.ball('#ffe6b0', 0.17, q, y + 3.1, tee.z1 - 0.3); k.put(new THREE.IcosahedronGeometry(0.19, 1), '#ffe2a6', q, y + 3.1, tee.z1 - 0.3, 0, 0, 0, 1, 1, 1, true); k.lamp(q, y + 3.1, tee.z1 - 0.3, 1.9); }
  // Quầy vé
  const bx = 27.2, bz = 8.8, by = height(bx, bz) - 0.05;
  k.at(bx, by, bz, Math.PI, () => {
    k.box('#8c877d', 3, 0.2, 2.6); k.box('#f3ead6', 2.7, 2.35, 2.3, 0, 0.15, 0); k.box(RED, 2.76, 0.75, 2.36, 0, 0.15, 0); for (const s of [-1, 1]) for (const z of [-1, 1]) k.box(BEAM, 0.14, 2.4, 0.14, s * 1.33, 0.15, z * 1.12);
    k.lit('#ffe3b0', 1.5, 0.95, 0.06, 0, 1.15, 1.16); k.box(BEAM, 1.75, 0.08, 0.42, 0, 1.05, 1.3); for (const s of [-1, 0, 1]) k.box(BEAM, 0.06, 1, 0.1, s * 0.75, 1.12, 1.18);
    k.roof(3.7, 3.4, 1.1, 2.45, { a: '#4c545d', b: '#40474f', lift: 0.14, sag: 0.1, gable: '#f3ead6' }); k.sign(textSign({ text: '遊覧船のりば', bg: '#fdf6e6', fg: '#a32a1c', w: 640, h: 120, size: 0.7 }), 2.5, 0.46, 0, 2.16, 1.78);
    k.block(2.9, 2.5, 0, 0, 3.4); k.lamp(0, 1.7, 1.5, 2);
  });
}

// ——— Vật nhỏ trên quảng trường và lối dạo ———
/** Bảng toàn cảnh nghiêng, vẽ núi và ghi tên từng nơi. */
export function panorama(k: Kit) {
  for (const s of [-1, 1]) k.box(STONE_D, 0.22, 0.78, 0.4, s * 0.72);
  k.boxr('#5b4a3c', 2.1, 0.08, 0.86, 0, 0.92, 0, 0.5);
  k.sign(canvasTexture(768, 300, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fb9d8'); g.addColorStop(0.62, '#f6ddcc'); g.addColorStop(0.63, '#7ea4b6'); g.addColorStop(1, '#a9c4cd'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#55738f'; c.beginPath(); c.moveTo(0, h * 0.62); c.bezierCurveTo(w * 0.3, h * 0.52, w * 0.4, h * 0.24, w * 0.47, h * 0.14); c.lineTo(w * 0.53, h * 0.14); c.bezierCurveTo(w * 0.6, h * 0.26, w * 0.7, h * 0.5, w, h * 0.6); c.closePath(); c.fill();
    c.fillStyle = '#fbf4ee'; c.beginPath(); c.moveTo(w * 0.47, h * 0.14); c.lineTo(w * 0.53, h * 0.14); c.lineTo(w * 0.575, h * 0.3); c.lineTo(w * 0.545, h * 0.25); c.lineTo(w * 0.525, h * 0.34); c.lineTo(w * 0.5, h * 0.27); c.lineTo(w * 0.47, h * 0.36); c.lineTo(w * 0.455, h * 0.27); c.lineTo(w * 0.42, h * 0.32); c.closePath(); c.fill();
    c.fillStyle = '#4c6f5c'; c.beginPath(); c.ellipse(w * 0.36, h * 0.625, w * 0.05, h * 0.045, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#22303f'; c.textAlign = 'center'; c.font = `700 25px ${FONT.body}`; c.fillText('富士山 3776m', w * 0.68, h * 0.16); c.fillText('うの島', w * 0.36, h * 0.77); c.fillText('大橋', w * 0.1, h * 0.77); c.fillText('河口湖', w * 0.62, h * 0.9);
  }, '富士山うの島大橋河口湖'), 1.96, 0.74, 0, 0.972, 0.024, 0, -Math.PI / 2 + 0.5);
}
/** Ống nhòm công cộng. Ống kính hướng +Z. */
export function telescope(k: Kit) {
  k.cyl(IRON, 0.2, 0.26, 0.08, 0, 0, 0, 12); k.cyl('#4f7f93', 0.06, 0.08, 1.12, 0, 0.05, 0, 10); k.boxr('#5f94a8', 0.36, 0.26, 0.42, 0, 1.3, 0, -0.12);
  for (const s of [-1, 1]) { k.rod('#5f94a8', 0.085, [s * 0.1, 1.3, -0.16], [s * 0.1, 1.37, 0.4], 10); k.rod(DARK, 0.06, [s * 0.1, 1.295, -0.3], [s * 0.1, 1.31, -0.18], 8); }
  k.box('#d9c26a', 0.12, 0.06, 0.02, 0, 1.18, -0.215);
}
/** Giá vẽ với bức tranh núi đang vẽ dở, mặt tranh hướng +Z. */
export function easel(k: Kit) {
  for (const s of [-1, 1]) k.rod(WOOD, 0.026, [s * 0.42, 0, 0.1], [s * 0.07, 1.62, -0.12], 6); k.rod(WOOD, 0.026, [0, 0, -0.62], [0, 1.55, -0.14], 6); k.box(WOOD, 0.95, 0.05, 0.12, 0, 0.7, 0.03);
  k.boxr('#efe7d6', 0.92, 0.66, 0.035, 0, 1.08, -0.02, -0.14);
  k.sign(canvasTexture(384, 272, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6d9fca'); g.addColorStop(0.55, '#f8dcc9'); g.addColorStop(0.56, '#8fb0bd'); g.addColorStop(1, '#6f98ab'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const peak = (up: number, a: string, b: string) => { const y = h * 0.56, q = (v: number) => y - v * h * up; c.fillStyle = a; c.beginPath(); c.moveTo(0, q(0.04)); c.bezierCurveTo(w * 0.28, q(0.12), w * 0.4, q(0.7), w * 0.46, q(1)); c.lineTo(w * 0.54, q(1)); c.bezierCurveTo(w * 0.6, q(0.7), w * 0.74, q(0.16), w, q(0.06)); c.closePath(); c.fill(); c.fillStyle = b; c.beginPath(); c.moveTo(w * 0.46, q(1)); c.lineTo(w * 0.54, q(1)); c.lineTo(w * 0.6, q(0.66)); c.lineTo(w * 0.55, q(0.74)); c.lineTo(w * 0.51, q(0.6)); c.lineTo(w * 0.47, q(0.72)); c.lineTo(w * 0.41, q(0.62)); c.closePath(); c.fill(); };
    peak(0.4, '#56759a', '#fff6ee'); c.globalAlpha = 0.45; peak(-0.36, '#5f7f9c', '#e8dfe2'); c.globalAlpha = 1;
    for (let i = 0; i < 70; i++) { c.fillStyle = ['#f7c3d2', '#fde4ea', '#ee9fb8'][i % 3]; c.beginPath(); c.arc(w * (0.02 + (i % 23) * 0.013), h * (0.05 + ((i * 7) % 17) * 0.018), 6 + (i % 4), 0, 6.3); c.fill(); }
  }), 0.86, 0.6, 0, 1.08, 0.004, 0, -0.14);
  k.boxr('#caa77a', 0.3, 0.03, 0.22, 0.3, 0.735, 0.08); for (const [i, c] of ['#e2574c', '#f2b632', '#3c86c4', '#f7f1e4', '#4ba06b'].entries()) k.ball(c, 0.026, 0.2 + i * 0.05, 0.76, 0.08 + (i % 2) * 0.05, 1, 0.5, 1, 0);
}

/** Cột đèn quanh quảng trường. Bên phải đứng lùi lại để không che bia đá khi nhìn từ trục giữa. */
export const PLAZA_LAMPS: [number, number][] = [[-5.4, 17], [5.4, 17], [-5.4, 26], [5.4, 26], [-5.6, 41], [6.2, 41], [-20.6, 9.2], [21.5, 9.2], [46, 7.4]];
export function promenade(k: Kit) {
  const g = (x: number, z: number) => height(x, z) - 0.02;
  // Cọc đá nối xích dọc mép nước, chừa bãi sỏi và các cầu
  const spans: [number, number][] = [[-20.4, -3.2], [24.8, 30.4], [36, 47]];
  for (const [x0, x1] of spans) { const n = Math.max(1, Math.round((x1 - x0) / 2.9)); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = shore(x) + 2.6, y = g(x, z); k.box('#96918a', 0.24, 0.72, 0.24, x, y - 0.1, z); k.cyl('#aaa59c', 0.04, 0.17, 0.1, x, y + 0.62, z, 4); if (i < n) { const X = lerp(x0, x1, (i + 1) / n), Z = shore(X) + 2.6; rope(k, [x, y + 0.5, z], [X, g(X, Z) + 0.5, Z], 0.16, '#5c5a58', 0.02, 6); } } k.block(x1 - x0, 0.3, (x0 + x1) / 2, shore((x0 + x1) / 2) + 2.6, 0.8); }
  // Bia đá tên hồ: tảng đá núi xẻ một mặt phẳng mài bóng, chữ thếp vàng, quay ra đón người từ ga đi tới
  k.at(6.9, g(6.9, 11), 11, -0.32, () => {
    k.box(STONE_D, 2.3, 0.24, 1.3); k.box('#77736b', 1.9, 0.16, 1, 0, 0.24, 0); k.put(rock(21, 2), '#8b887f', 0, 1.42, -0.2, 0.05, 0.4, 0.03, 1.0, 1.42, 0.5); k.put(rock(8, 1), '#7d7a72', 0.86, 0.42, 0.12, 0.2, 1, 0.1, 0.4, 0.34, 0.36); k.put(rock(5, 1), '#6f7a5e', -0.9, 0.4, 0.2, 0.2, 2, 0.1, 0.34, 0.24, 0.3);
    const f = new THREE.Shape(); f.moveTo(-0.5, -1.02); f.lineTo(0.52, -1.02); f.lineTo(0.56, 0.5); f.quadraticCurveTo(0.46, 1.02, 0.02, 1.1); f.quadraticCurveTo(-0.44, 1.02, -0.56, 0.56); f.closePath();
    k.put(new THREE.ExtrudeGeometry(f, { depth: 0.16, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 1 }), '#3e4247', 0, 1.44, 0.3, -0.05);
    k.sign(textSign({ text: '河口湖', bg: null, fg: '#f0cd84', vertical: true, w: 192, h: 480, size: 0.92 }), 0.74, 1.72, 0, 1.44, 0.53, 0, -0.05); k.block(2.1, 1.1, 0, 0, 3);
  });
  k.at(-6.8, g(-6.8, 3.7), 3.7, 0, () => panorama(k)); k.block(2, 0.8, -6.8, 3.7, 1.2);
  for (const [x, z, a] of [[-12.6, 9.6, Math.PI], [17, 9.4, Math.PI], [40, 7.9, Math.PI]] as const) { k.at(x, g(x, z), z, a, () => bench(k, 1.7)); k.block(1.7, 0.6, x, z, 1); }
  // Cột đèn đường dáng cổ
  for (const [x, z] of PLAZA_LAMPS) { k.at(x, g(x, z), z, 0, () => lampPost(k)); k.block(0.3, 0.3, x, z, 2); }
  for (const [x, z, s] of [[-5.4, 21.5, 3], [5.4, 21.5, 4], [-5.3, 34.6, 7], [5.6, 35.4, 9]]) { k.at(x, g(x, z), z, Math.PI / 2, () => flowerTub(k, 1.7, s % 2 ? ['#ef6f93', '#fbe8ee', '#f7c948'] : ['#f7c948', '#e2574c', '#fbf3f0'], s)); k.block(0.6, 1.8, x, z, 0.8); }
  k.at(9.8, g(9.8, 43.4), 43.4, 0, () => { for (const [i, c] of ['#d8573f', '#3f7f9a', '#e0ad3d'].entries()) k.at(i * 0.75, 0, 0, Math.PI / 2 - 0.25, () => bike(k, c)); k.box('#9aa0a4', 2.6, 0.05, 0.05, 0.8, 0.4, 0.5); }); k.block(2.9, 2, 10.6, 43.4, 1.1);
  k.at(-3.9, g(-3.9, 28.6), 28.6, 0, () => P.postbox(k)); k.block(0.6, 0.6, -3.9, 28.6, 1.4);
  // Thuyền gỗ kéo lên bãi sỏi
  k.at(18.8, g(18.8, 2.6) + 0.13, 2.6, 0.9, () => { rowboat(k, '#7c8f96', '#c0a888'); }); k.block(3, 2.2, 18.8, 2.6, 0.8);
  nobori(k, [[-9.4, 10.6, 0.12], [-11.6, 10.9, 0.12], [24.2, 11.6, 0.12], [-7.6, 46.6, 0.5]].map(([x, z, ry]) => ({ x, z, y: g(x, z), ry })), { text: '河口湖さくらまつり', bg: '#e98fa8', fg: '#ffffff', h: 3.4 });
}
function lampPost(k: Kit) {
  k.cyl(IRON, 0.12, 0.18, 0.3, 0, 0, 0, 8); k.cyl(IRON, 0.045, 0.07, 2.6, 0, 0.28, 0, 8); k.ball(IRON, 0.08, 0, 2.86, 0);
  k.put(new THREE.CylinderGeometry(0.2, 0.13, 0.36, 6), '#ffe1ab', 0, 3.1, 0, 0, 0, 0, 1, 1, 1, true); k.cyl(IRON, 0.04, 0.27, 0.16, 0, 3.28, 0, 6); k.cyl(IRON, 0.14, 0.14, 0.04, 0, 2.9, 0, 6); k.ball(IRON, 0.04, 0, 3.47, 0); k.lamp(0, 3.1, 0, 1.9);
}
/** Xe đạp gọn, đầu xe +X. */
function bike(k: Kit, c: Color) {
  for (const x of [-0.52, 0.52]) { k.put(new THREE.TorusGeometry(0.32, 0.026, 5, 16), DARK, x, 0.34, 0); k.boxr('#b9c0c6', 0.6, 0.01, 0.01, x, 0.34, 0, 0, 0, 0.6); k.boxr('#b9c0c6', 0.6, 0.01, 0.01, x, 0.34, 0, 0, 0, 2.1); }
  for (const [a, b] of [[[-0.52, 0.34, 0], [-0.1, 0.34, 0]], [[-0.1, 0.34, 0], [-0.24, 0.84, 0]], [[-0.52, 0.34, 0], [-0.22, 0.74, 0]], [[-0.1, 0.34, 0], [0.34, 0.72, 0]], [[0.52, 0.34, 0], [0.32, 0.95, 0]]] as [V3, V3][]) k.rod(c, 0.024, a, b, 5);
  k.box(DARK, 0.24, 0.07, 0.14, -0.25, 0.84, 0); k.rod('#b9c0c6', 0.016, [0.32, 0.95, -0.23], [0.32, 0.95, 0.23], 5); k.box('#c79b62', 0.24, 0.2, 0.3, 0.52, 0.76, 0);
}

// ——— Lối anh đào ———
export function cherryWalk(k: Kit) {
  BONBORI.forEach(([x, z], i) => { k.at(x, height(x, z) - 0.03, z, i * 0.7, () => bonbori(k, i % 3 === 1 ? '#ffc4cf' : '#ffe0b8')); k.block(0.2, 0.2, x, z, 1.4); });
  for (const x of [-56.4, -76.8, -92.6, -118.8]) { const z = sakuraWalk(x) + 3.3; k.at(x, height(x, z) - 0.02, z, Math.PI, () => bench(k, 1.8)); k.block(1.8, 0.6, x, z, 1); }
  // Ô cửa 2: ghế cho hai người, kê sát mép nước
  const bx = WINDOWS[2] + 1.5, bz = sakuraWalk(bx) - 2.55; k.at(bx, height(bx, bz) - 0.02, bz, Math.PI - 0.12, () => bench(k, 1.7)); k.block(1.7, 0.6, bx, bz, 1);
  // Ô cửa 4: bậc đá xuống nước
  const sx = WINDOWS[4] - 1.2, sz = shore(sx); for (let i = 0; i < 5; i++) k.boxr(i % 2 ? '#9a958a' : '#8b867c', 2.5 - (i % 2) * 0.12, 0.3, 0.52, sx, 0.86 - i * 0.22, sz + 1.5 - i * 0.46, 0, -0.06 + (i % 2) * 0.02); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.put(rock(30 + i, 1), i % 2 ? '#8a857b' : '#77736b', sx + s * (1.55 + i * 0.12), 0.72 - i * 0.24, sz + 1.3 - i * 0.6, i, i * 2, 0, 0.36);
  // Ô cửa 6: dây đèn lồng giăng sát mép nước, đêm đến soi thành hai hàng
  { const L = WINDOWS[6], at = (x: number): V3 => { const z = shore(x) + 1.1; return [x, height(x, z), z]; }, ends = [L - 5.4, L - 1.8, L + 1.8, L + 5.4].map(at); for (const [x, y, z] of ends) { k.cyl(BEAM, 0.05, 0.07, 2.1, x, y - 0.2, z, 7); k.ball('#d9a93f', 0.06, x, y + 1.94, z); } for (let i = 0; i < 3; i++) lanternString(k, [ends[i][0], ends[i][1] + 1.82, ends[i][2]], [ends[i + 1][0], ends[i + 1][1] + 1.82, ends[i + 1][2]], 4, 0.3, ['#ffd3dc', '#fff1d2', '#ffe0b8']); }
  const ex = -25.4, ez = sakuraWalk(-25.4); // cổng vào: hai cột treo dây đèn
  for (const s of [-1, 1]) { const z = ez + s * 2.5; k.cyl(BEAM, 0.08, 0.1, 4.2, ex, height(ex, z) - 0.1, z, 8); k.ball('#d9a93f', 0.09, ex, height(ex, z) + 4.15, z); k.block(0.3, 0.3, ex, z, 2); }
  lanternString(k, [ex, height(ex, ez) + 3.95, ez - 2.5], [ex, height(ex, ez) + 3.95, ez + 2.5], 5, 0.34);
  nobori(k, [[-22.8, 11.6], [-23, 13.6]].map(([x, z]) => ({ x, z, y: height(x, z), ry: Math.PI / 2 })), { text: '桜のトンネル', bg: '#fbf3f4', fg: '#c8506a', h: 3.2 });
  k.at(-61.6, height(-61.6, shore(-61.6) + 2.6) - 0.02, shore(-61.6) + 2.6, 0.2, () => woodSign(k, 'うの島', 1.2, 0.42, 0.72, { sub: 'Unoshima 380m' })); k.block(1.2, 0.3, -61.6, shore(-61.6) + 2.6, 1);
  k.at(-125.2, height(-125.2, 24.2) - 0.02, 24.2, Math.PI * 0.92, () => woodSign(k, '天空の鳥居 ↑', 1.9, 0.5, 1.1, { sub: '徒歩 3分' })); k.block(1.8, 0.4, -125.2, 24.2, 1.85);
}

// ——— Mũi Ubuyagasaki ———
export function cape(k: Kit) {
  const { x, z } = HOKORA_AT, y = height(x, z) - 0.12;
  k.at(x, y, z, -0.3, () => {
    for (let i = 0; i < 2; i++) k.box(i ? '#8d887e' : '#79746c', 2.1 - i * 0.4, 0.32, 1.9 - i * 0.4, 0, i * 0.3, 0);
    k.box('#8b6b4e', 1.05, 0.95, 0.86, 0, 0.72, -0.05); k.box(BEAM, 1.3, 0.08, 1.15, 0, 0.66, 0.02); for (const s of [-1, 1]) { k.box(BEAM, 0.08, 1, 0.08, s * 0.5, 0.7, 0.38); k.box(BEAM, 0.05, 0.42, 0.05, s * 0.6, 0.72, 0.55); }
    k.lit('#ffcf86', 0.6, 0.68, 0.03, 0, 0.78, 0.39); for (let i = 0; i < 5; i++) k.box(BEAM, 0.03, 0.7, 0.03, -0.3 + i * 0.15, 0.77, 0.41);
    k.at(0, 1.6, 0, 0, () => k.roof(4.3, 4.6, 1.75, 0, { a: '#59605f', b: '#4d5453', lift: 0.42, sag: 0.32, gable: '#8b6b4e' }), 0.44);
    for (let i = 0; i < 7; i++) { const u = i / 3 - 1; k.boxr(i % 2 ? '#dcc489' : '#c9ae6d', 0.18, 0.1, 0.1, u * 0.5, 1.58 - (1 - u * u) * 0.09, 0.5, 0.4, 0, u * 0.25); } for (const q of [-0.28, 0, 0.28]) k.boxr('#ffffff', 0.08, 0.16, 0.01, q, 1.42, 0.52, 0, 0, 0.15);
    k.box('#6f4a34', 0.5, 0.26, 0.26, 0, 0.62, 0.78); k.lamp(0, 1.15, 0.55, 1.5);
  });
  k.block(2, 2, x, z, 2.6);
  { const { x, z, ry, w } = CAPE_TORII; k.at(x, height(x, z) - 0.05, z, ry, () => P.torii(k, w, 3.5, 0.12)); }
  for (const [a, b] of [[-175.3, -20.5], [-178.2, -21.3]]) { k.at(a, height(a, b) - 0.04, b, -0.3, () => T.stoneLantern(k, 'kasuga', { s: 0.82, seed: 3, pool: false })); k.block(0.7, 0.7, a, b, 1.6); }
  k.at(-164.6, height(-164.6, -20.4) - 0.02, -20.4, Math.PI - 0.1, () => bench(k, 1.6)); k.block(1.6, 0.6, -164.6, -20.4, 1);
  k.at(-150.2, height(-150.2, 4.6) - 0.02, 4.6, -0.8, () => woodSign(k, '産屋ヶ崎', 1.5, 0.48, 1, { sub: 'うぶやがさき' }));
  for (const [a, b] of [[-147.4, -2.4], [-158.6, -14.6]]) { k.at(a, height(a, b) - 0.02, b, 0, () => bonbori(k, '#ffe0b8', 1.2)); }
}

/** Cầu lớn Kawaguchiko: từ mũi đá chạy sang bờ nam, hơi vồng giữa, đèn dọc hai bên. Trả về tim đường cho xe chạy. */
export function greatBridge(k: Kit): THREE.CatmullRomCurve3 {
  const A = new THREE.Vector3(-207, 0, 26), B = new THREE.Vector3(-408, 0, -885), n = 46, at = (t: number) => { const p = A.clone().lerp(B, t); p.y = 8.1 + 3.4 * Math.sin(Math.PI * Math.min(1, t * 1.02)); return p; };
  const yaw = Math.atan2(B.x - A.x, B.z - A.z), side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), CON = '#b8b4ab', CON_D = '#a29e95';
  for (let i = 0; i < n; i++) {
    const p = at(i / n), q = at((i + 1) / n), m = p.clone().add(q).multiplyScalar(0.5), L = p.distanceTo(q) + 0.1, tilt = -Math.asin((q.y - p.y) / L);
    k.boxr('#8f8c86', 9.4, 0.3, L, m.x, m.y, m.z, tilt, yaw); k.boxr(CON, 6.2, 1.25, L, m.x, m.y - 0.75, m.z, tilt, yaw);
    for (const s of [-1, 1]) {
      const o = side.clone().multiplyScalar(s * 4.65); k.boxr(CON, 0.4, 0.55, L, m.x + o.x, m.y + 0.12, m.z + o.z, tilt, yaw);
      const u = side.clone().multiplyScalar(s * 4.6); for (const h of [0.75, 1.15]) k.boxr('#dad6cc', 0.09, 0.09, L, m.x + u.x, m.y + h, m.z + u.z, tilt, yaw);
      if (i < 22) for (let j = 0; j < 7; j++) { const w = p.clone().lerp(q, (j + 0.5) / 7).add(u); baluster(k, '#dad6cc', 0.07, 0.9, w.x, w.y + 0.3, w.z); }
    }
    if (i % 2 === 0) { // trụ cầu
      const w = 7.6; k.boxr(CON_D, w, 1.1, 1.9, p.x, p.y - 1.9, p.z, 0, yaw); for (const s of [-1, 1]) k.cyl(CON_D, 0.85, 0.95, p.y + 1.6, p.x + side.x * s * 2.3, -4, p.z + side.z * s * 2.3, 10);
      if (p.z < 4) k.boxr('#8a867e', 8.4, 1.3, 3.2, p.x, 0.1, p.z, 0, yaw);
    }
    if (i % 2 === 1 || i < 3) for (const s of i < 24 ? [-1, 1] : [1]) { // cột đèn
      const o = p.clone().addScaledVector(side, s * 4.6); k.cyl('#9a9c9c', 0.06, 0.1, 6.4, o.x, o.y + 0.2, o.z, 6); const h = p.clone().addScaledVector(side, s * 3.3); k.rod('#9a9c9c', 0.05, [o.x, o.y + 6.5, o.z], [h.x, h.y + 6.8, h.z], 5);
      const big = 1 + i * 0.035; k.put(new THREE.BoxGeometry(0.85, 0.16, 0.34), '#ffd9a0', h.x, h.y + 6.72, h.z, 0, yaw, 0, big, big, big, true); k.lamp(h.x, h.y + 6.6, h.z, 3.2 + i * 0.11);
    }
  }
  // Mố cầu ăn vào sườn đồi
  const g = at(0); k.boxr(CON, 10.6, 8, 5, g.x, g.y - 4.2, g.z + 1.4, 0, yaw); k.boxr('#8f8c86', 9.4, 0.5, 60, g.x + 6.4, g.y + 0.06, g.z + 29, 0, yaw);
  return new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const p = at(i / 23); p.y += 0.2; return p; }));
}

// ——— Lối mòn và cổng trời ———
/** Vị trí đèn giấy dọc lối mòn, so le hai bên. */
export const footLights = () => TRAIL_STEPS.flatMap((p, i) => (i < 22 || i > TRAIL_STEPS.length - 14 || i % 13 !== 5 ? [] : [{ x: p.x - p.dz * (i % 26 < 13 ? 1.32 : -1.32), z: p.z + p.dx * (i % 26 < 13 ? 1.32 : -1.32), a: Math.atan2(p.dx, p.dz) }]));
export function trail(k: Kit) {
  const r = rng(24), n = TRAIL_STEPS.length;
  TRAIL_STEPS.forEach((p, i) => {
    const q = TRAIL_STEPS[Math.min(n - 1, i + 1)], rise = q.y - p.y; if (i < 26 || i > n - 12 || i % 2 || rise < 0.05) return;
    const a = Math.atan2(p.dx, p.dz); k.boxr(['#7b5e45', '#6b513c', '#866a50'][i % 3], 2.15 + r() * 0.2, 0.17, 0.2, p.x, p.y + 0.02, p.z, 0, a, (r() - 0.5) * 0.03); // bậc gỗ tròn
    for (const s of [-1, 1]) k.cyl('#5c4635', 0.05, 0.05, 0.42, p.x + Math.cos(a) * s * 0.95, p.y - 0.22, p.z - Math.sin(a) * s * 0.95, 5);
  });
  const beside = (i: number, off: number) => { const p = TRAIL_STEPS[i]; return { x: p.x - p.dz * off, z: p.z + p.dx * off, y: p.y, a: Math.atan2(p.dx, p.dz) }; };
  // Dây thừng thấp phía vực: bên nào đất thấp hơn thì căng dây bên đó
  const span = (i0: number, i1: number) => {
    const m = beside((i0 + i1) >> 1, 5), o = beside((i0 + i1) >> 1, -5), off = height(m.x, m.z) < height(o.x, o.z) ? 1.5 : -1.5; let last: ReturnType<typeof beside> | null = null;
    for (let i = i0; i <= i1; i += 4) { const p = beside(i, off); if (Math.hypot(p.x - BEND.x, p.z - BEND.z - 5) < 4.6) { last = null; continue; } k.cyl('#7b5e45', 0.065, 0.075, 1.02, p.x, p.y - 0.25, p.z, 6); if (last) rope(k, [last.x, last.y + 0.62, last.z], [p.x, p.y + 0.62, p.z], 0.12, '#cdb98f', 0.022, 5); last = p; }
  };
  span(48, 76); span(92, 124); span(142, 178); span(196, 232);
  // Tượng Địa Tạng ở khúc quanh đầu, đèn đá dọc đường
  const j = beside(64, 2.1); k.at(j.x, height(j.x, j.z) - 0.05, j.z, Math.PI * 0.75, () => { P.jizo(k, 0.95); k.at(0.75, 0, 0.1, -0.15, () => P.jizo(k, 0.7)); k.at(-0.7, 0, 0.12, 0.2, () => P.jizo(k, 0.62)); });
  for (const [i, off] of [[34, 1.9], [88, 1.85], [140, -1.9], [196, 1.95], [236, -2], [256, 1.9]]) { if (i >= n) continue; const p = beside(i, off); k.at(p.x, height(p.x, p.z) - 0.06, p.z, p.a, () => T.stoneLantern(k, 'kasuga', { s: 0.9, seed: i, pool: false, moss: 1 })); k.block(0.6, 0.6, p.x, p.z, 1); }
  // Đèn giấy nhỏ sát đất dẫn đường ban đêm
  footLights().forEach(({ x, z, a }) => k.at(x, height(x, z) - 0.02, z, a, () => { k.box(BEAM, 0.26, 0.05, 0.26); k.lit('#f1c98f', 0.19, 0.3, 0.19, 0, 0.05, 0); for (const u of [-1, 1]) for (const v of [-1, 1]) k.box(BEAM, 0.03, 0.34, 0.03, u * 0.1, 0.03, v * 0.1); k.box(BEAM, 0.27, 0.04, 0.27, 0, 0.36, 0); k.lamp(0, 0.22, 0, 0.8); }));
  // Khúc quanh nhìn ra hồ: ghế khúc gỗ và biển "nơi ngắm Phú Sĩ"
  { const x = BEND.x + 3.2, z = BEND.z + 1.7, y = height(x, z); k.at(x, y - 0.03, z, 0.12, () => { k.put(new THREE.CylinderGeometry(0.2, 0.22, 1.7, 10), '#8a6a4c', 0, 0.42, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) { k.put(new THREE.CylinderGeometry(0.18, 0.2, 0.02, 10), '#d3b48a', s * 0.855, 0.42, 0, 0, 0, Math.PI / 2); k.put(new THREE.CylinderGeometry(0.12, 0.14, 0.5, 8), '#75583f', s * 0.55, 0.12, 0, Math.PI / 2); } }); k.block(1.7, 0.5, x, z, 0.8); k.at(x + 1.5, height(x + 1.5, z + 0.7) - 0.05, z + 0.7, 0.1, () => woodSign(k, '富士見', 1.15, 0.42, 0.9, { sub: 'ふじみ' })); }
  // Biển báo khu rừng
  const m = beside(40, -1.9); k.at(m.x, height(m.x, m.z) - 0.05, m.z, m.a + Math.PI * 0.75, () => woodSign(k, '森のこみち', 1.4, 0.44, 1, { bg: '#d9c79c' }));
}

/** Cổng torii đứng giữa trời, trên gò cao bảy bậc đá: chỉ nhìn thấy núi Phú Sĩ trong khung cổng. */
export function skyGate(k: Kit) {
  const { x, z, w, h } = GATE, Y = CLEARING.y, top = GATE.y, nuki = h * 0.772;
  k.at(x, top, z, -0.0257, () => {
    const lean = 0.13, SH = '#b2331d', R = 0.225;
    for (const s of [-1, 1]) {
      k.cyl('#8c8a84', 0.46, 0.56, 0.2, (s * w) / 2, -0.06, 0, 16); k.cyl(DARK, R * 1.17, R * 1.26, 0.56, (s * w) / 2, 0.12, 0, 18); k.rod(RED, R, [(s * w) / 2, 0.5, 0], [(s * w) / 2 - s * lean, h - 0.46, 0], 18, R * 0.86);
      k.cyl(RED, R * 1.22, R * 1.08, 0.12, (s * w) / 2 - s * lean, h - 0.56, 0, 18); // đĩa đỡ đầu cột
      for (const q of [-1, 1]) k.boxr(SH, 0.12, 0.17, 0.5, (s * w) / 2 - s * (lean * 0.8 + q * 0.27 - 0.02), nuki + 0.35, 0); // nêm
      k.block(0.5, 0.5, (s * w) / 2, 0, 2.6);
    }
    k.box(RED, w + 1.5, 0.36, 0.21, 0, nuki, 0); k.box(RED, 0.28, h - 0.46 - nuki - 0.34, 0.18, 0, nuki + 0.35, 0);
    const W = w + 2.5, rise = (u: number) => 0.28 * Math.pow(Math.abs(u), 2.7);
    curvedBeam(k, RED, W - 0.44, (u) => h - 0.46 + rise(u), () => 0.26, 0.32, 20, 0.07); curvedBeam(k, SH, W - 0.08, (u) => h - 0.2 + rise(u) * 1.06, () => 0.24, 0.42, 20, 0.09); curvedBeam(k, '#2f2a2c', W + 0.08, (u) => h + 0.04 + rise(u) * 1.1, () => 0.11, 0.57, 20, 0.06);
    k.box('#2f2a2c', 0.44, 0.52, 0.07, 0, nuki + 0.4, 0.15); k.box('#d9a93f', 0.37, 0.45, 0.02, 0, nuki + 0.435, 0.187); k.sign(textSign({ text: '富士', bg: '#23304f', fg: '#f3d58c', vertical: true, w: 96, h: 128, size: 0.62 }), 0.32, 0.4, 0, nuki + 0.66, 0.204);
    // Dây thừng thiêng và tua giấy trắng, căng cao ngang cột để không chắn núi
    rope(k, [-w / 2 + 0.2, nuki - 0.1, 0.2], [w / 2 - 0.2, nuki - 0.1, 0.2], 0.16, '#d8c08a', 0.045, 12); for (const u of [-0.8, -0.56, 0.56, 0.8]) { const px = (u * w) / 2, py = nuki - 0.2 - Math.cos((u * Math.PI) / 2) * 0.15; for (let i = 0; i < 3; i++) k.boxr('#fbfaf4', 0.1, 0.13, 0.012, px + (i % 2 ? 0.05 : -0.02), py - 0.08 - i * 0.12, 0.2, 0, 0, i % 2 ? -0.25 : 0.25); }
  });
  // Bậc đá, thành bậc, và tường đá rêu ôm lấy gò
  const { z0, z1, n, rise, half } = STAIR, d = (z1 - z0) / n, q = rng(12);
  for (let i = 0; i < n; i++) { const y = Y + ((i + 1) * rise) / n, zz = z1 - (i + 0.5) * d; for (let j = 0; j < 4; j++) { const a = lerp(-half, half, j / 4), b = lerp(-half, half, (j + 1) / 4); k.box(['#a8a296', '#a09b90', '#aca79b', '#9c978c'][Math.floor(q() * 4)], b - a - 0.012, 0.6, d + 0.05, x + (a + b) / 2, y - 0.6 + (q() - 0.5) * 0.008, zz); } k.box('#7c776d', half * 2 - 0.1, 0.5, d, x, y - 0.53, zz - 0.02); }
  for (const s of [-1, 1]) {
    k.boxr('#8a867b', 0.4, 0.42, Math.hypot(z1 - z0, rise) + 0.5, x + s * (half + 0.2), Y + rise / 2 + 0.06, (z0 + z1) / 2, Math.atan2(rise, z1 - z0)); k.box('#97938a', 0.5, 0.62, 0.5, x + s * (half + 0.2), Y - 0.05, z1 + 0.12); k.box('#97938a', 0.5, 0.56, 0.5, x + s * (half + 0.2), top - 0.12, z0 - 0.05);
    for (let i = 0; i < 26; i++) { const row = i % 3, u = i / 26, along = u < 0.42 ? u / 0.42 : (u - 0.42) / 0.58, px = u < 0.42 ? lerp(half + 0.62, 3.9, along) : 3.95 + along * 0.15, pz = u < 0.42 ? 120.6 - along * 0.9 : lerp(119.6, 114.4, along), c = 0.34 + q() * 0.16; k.put(rock(40 + (i % 5), 1), ['#7f8072', '#8b8a7c', '#6f7663', '#969285'][Math.floor(q() * 4)], x + s * px, Y + 0.16 + row * 0.46, pz, q(), q() * 6, q(), c * 1.15, c * 0.85, c); }
    k.at(x + s * 3.35, top - 0.04, z + 0.9, 0, () => T.stoneLantern(k, 'kasuga', { s: 0.98, seed: 5 + s })); k.block(0.7, 0.7, x + s * 3.35, z + 0.9, 1);
    // Rào khúc gỗ từ chân gò ra mép rừng
    const m = 3, at = (i: number) => { const u = lerp(4.5, 8.6, i / m); return [x + s * u, railZ(u)] as const; };
    for (let i = 0; i <= m; i++) { const [px, pz] = at(i); k.cyl('#7b5e45', 0.085, 0.095, 1.05, px, Math.min(Y, height(px, pz)) - 0.2, pz, 8); if (i < m) { const [qx, qz] = at(i + 1); for (const hh of [0.4, 0.78]) k.rod('#8b6b4f', 0.05, [px, Y + hh, pz], [qx, Y + hh, qz], 6); } }
  }
  k.at(x + 1.75, top, z + 1.15, -0.2, () => { k.box('#6f4a34', 0.8, 0.5, 0.45, 0, 0.12, 0); for (const s of [-1, 1]) k.box(BEAM, 0.08, 0.14, 0.45, s * 0.34); for (let i = 0; i < 6; i++) k.box(BEAM, 0.045, 0.04, 0.45, -0.32 + i * 0.13, 0.62, 0); k.sign(textSign({ text: '奉納', bg: '#6f4a34', fg: '#f3d58c', w: 192, h: 80 }), 0.5, 0.2, 0, 0.38, 0.232); }); k.block(0.9, 0.7, x + 1.75, z + 1.15, 0.8);
  k.at(x - 4.9, Y, z + 3, 0.45, () => woodSign(k, '富士山遥拝所', 1.7, 0.5, 1.05, { sub: 'ふじさんようはいしょ' })); k.block(1.7, 0.6, x - 4.9, z + 3, 1.75);
  // Góc nghỉ: ghế khúc gỗ, giá treo thẻ ema và chuông gió
  k.at(x + 6.3, Y, z + 8.2, -1.25, () => { P.emaRack(k); for (let i = 0; i < 4; i++) { const u = -0.75 + i * 0.5; k.rod('#8d8f92', 0.006, [u, 1.78, 0.32], [u, 1.62, 0.32], 3); k.put(new THREE.SphereGeometry(0.075, 10, 6, 0, 6.3, 0, 1.75), ['#bfe3ea', '#f3c9d4', '#cfe6c4', '#c9d4f0'][i], u, 1.56, 0.32); k.rod('#e8e2d2', 0.004, [u, 1.52, 0.32], [u, 1.36, 0.32], 3); k.box(['#e2574c', '#3c86c4', '#f2b632', '#5f9a6a'][i], 0.055, 0.17, 0.008, u, 1.2, 0.32); } }); k.block(1.4, 2.2, x + 6.3, z + 8.2, 1.6);
  for (const [a, b, ry, L] of [[-3.7, 10.2, 0.16, 2], [3, 10.8, -0.12, 1.7]] as const) k.at(x + a, Y, z + b, ry, () => { k.put(new THREE.CylinderGeometry(0.21, 0.23, L, 10), '#8a6a4c', 0, 0.4, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) { k.put(new THREE.CylinderGeometry(0.19, 0.21, 0.02, 10), '#d3b48a', s * (L / 2 + 0.005), 0.4, 0, 0, 0, Math.PI / 2); k.put(new THREE.CylinderGeometry(0.13, 0.15, 0.5, 8), '#75583f', s * (L / 2 - 0.35), 0.13, 0, Math.PI / 2); } k.block(L, 0.5, 0, 0, 0.8); });
  // Lưng khoảng trống: tường đá rêu thấp, bậc đá cũ dẫn tới miếu nhỏ dưới bóng tuyết tùng
  for (let i = 0; i < 46; i++) { const u = lerp(-9.4, 9.4, i / 45), row = i % 2, zz = 134.4 - u * u * 0.035; if (Math.abs(u) < 1.25) continue; const c = 0.42 + q() * 0.18; k.put(rock(50 + (i % 6), 1), ['#6f7663', '#7f8072', '#646d58', '#868474'][Math.floor(q() * 4)], x + u, Y + 0.18 + row * 0.42, zz + row * 0.2, q(), q() * 6, q(), c * 1.2, c * 0.8, c); }
  for (let i = 0; i < 6; i++) k.box(['#8d897d', '#7d7b6e'][i % 2], 2.1 - i * 0.08, 0.5, 0.46, x, Y - 0.36 + (i + 1) * 0.19, 133.9 + i * 0.4); k.box('#7d7b6e', 2.6, 1.3, 1.9, x, Y - 0.02, 137.1);
  k.at(x, Y + 1.26, 137, Math.PI, () => { k.box('#86817a', 1.3, 0.3, 1.1); k.box('#8b6b4e', 0.85, 0.8, 0.7, 0, 0.3, -0.05); k.lit('#ffcf86', 0.5, 0.56, 0.03, 0, 0.38, 0.32); for (let i = 0; i < 5; i++) k.box(BEAM, 0.025, 0.58, 0.03, -0.25 + i * 0.125, 0.37, 0.34); k.at(0, 1.05, 0, 0, () => k.roof(4.3, 4.6, 1.75, 0, { a: '#59605f', b: '#4d5453', lift: 0.42, sag: 0.32, gable: '#8b6b4e' }), 0.36); k.lamp(0, 0.7, 0.5, 1.4); });
  for (const s of [-1, 1]) k.at(x + s * 1.7, Y, 132.9, Math.PI, () => T.stoneLantern(k, 'kasuga', { s: 0.84, seed: 9 + s, moss: 1 }));
  k.block(3, 2, x, 137, 2.4);
}

// ——— Công viên Oishi ———
export function park(k: Kit) {
  const g = (x: number, z: number) => height(x, z) - 0.02;
  // Cổng vào: biển đá thấp giữa hai bụi hoa
  k.at(53.6, g(53.6, 16.6), 16.6, Math.PI + 0.62, () => { k.box('#8f8a80', 2.9, 0.24, 0.7); k.box('#b3ada0', 2.6, 0.86, 0.34, 0, 0.2, 0); k.sign(textSign({ text: '大石公園', bg: '#b3ada0', fg: '#33302c', w: 512, h: 150, size: 0.76 }), 2.4, 0.7, 0, 0.63, 0.182); }); k.block(2.8, 1.8, 53.6, 16.6, 1.1);
  for (const [x, dz] of [[61, 2.1], [86, 2.1 - 4.2], [104, 2.1 - 4.2]]) { const z = gardenWalk(x) + dz; if (dz < 0) continue; k.at(x, g(x, z), z, Math.PI, () => bench(k, 1.8)); k.block(1.8, 0.6, x, z, 1); }
  // Rào gỗ thấp giữ luống
  for (let x = 55; x < 126.6; x += 2.4) { const z = gardenWalk(x) - 1.5, X = x + 2.4, Z = gardenWalk(X) - 1.5; k.cyl('#a48a68', 0.035, 0.04, 0.42, x, g(x, z) - 0.05, z, 5); rope(k, [x, g(x, z) + 0.32, z], [X, g(X, Z) + 0.32, Z], 0.06, '#d8c9a2', 0.014, 3); }
  for (const [x, dz] of [[58, 1.7], [70, 1.7], [92, -1.62], [106, -1.62], [120, 1.7]]) { const z = gardenWalk(x) + dz; k.at(x, g(x, z), z, 0, () => bonbori(k, '#ffe0b8', 0.85)); }
  cafe(k);
  // Sàn gỗ cuối vườn với ống nhòm
  const { x: dx, z: dz } = LOOKOUT, y = height(dx, dz) + 0.12;
  k.at(dx, y - 0.1, dz, 0, () => { for (let i = 0; i < 20; i++) k.box(PLANKS[i % 5], 0.225, 0.07, 5.2, -2.4 + i * 0.245, 0, 0); for (const s of [-1, 1]) k.box(WOOD, 5, 0.3, 0.12, 0, -0.26, s * 2.5); });
  k.box('#a7a298', 0.5, 0.16, 3.7, dx - 2.86, y - 0.2, gardenWalk(dx - 2.9)); k.box('#8f8a80', 0.34, 0.12, 3.9, dx - 3.2, y - 0.26, gardenWalk(dx - 3.2));
  for (let i = 0; i <= 5; i++) { const x = dx - 2.4 + i; k.box(BEAM, 0.1, 0.95, 0.1, x, y - 0.1, dz - 2.5); } for (const h of [0.45, 0.85]) k.box(BEAM, 5, 0.08, 0.08, dx, y - 0.06 + h, dz - 2.5); k.block(5, 0.3, dx, dz - 2.6, 1);
  k.at(dx - 0.9, y - 0.03, dz - 1.6, Math.PI, () => telescope(k)); k.block(0.4, 0.4, dx - 0.9, dz - 1.6, 1.4); k.at(dx + 1.2, y - 0.03, dz + 1.5, Math.PI, () => bench(k, 1.7)); k.block(1.7, 0.6, dx + 1.2, dz + 1.5, 1);
}

/** カフェ くも: quán nhỏ mái đá phiến, biển hình đám mây. */
function cafe(k: Kit) {
  k.at(CAFE.x, CAFE.y, CAFE.z, Math.PI, () => {
    const w = 10.4, d = 6, f = d / 2, H = 3;
    k.box('#8c877d', w + 0.4, 0.3, d + 0.4, 0, -0.06, 0); k.box('#f4efe4', w, H, d, 0, 0.2, 0); for (let i = 0; i < 8; i++) k.box(i % 2 ? '#ece6d9' : '#f7f3ea', w + 0.05, 0.05, d + 0.05, 0, 0.5 + i * 0.36, 0);
    k.lit('#ffe2ae', 5.6, 1.85, 0.05, -1.7, 0.75, f + 0.03); for (let i = 0; i <= 5; i++) k.box('#5e7c8c', 0.08, 1.95, 0.1, -4.5 + i * 1.12, 0.7, f + 0.06); for (const y of [0.68, 2.6]) k.box('#5e7c8c', 5.8, 0.09, 0.14, -1.7, y, f + 0.06);
    k.lit('#ffe2ae', 1.5, 1.2, 0.05, 2.8, 1.3, f + 0.03); k.box('#5e7c8c', 1.75, 2.35, 0.08, 2.8, 0.2, f + 0.01); k.box('#5e7c8c', 0.07, 1.2, 0.1, 2.8, 1.3, f + 0.05); k.ball('#d9a93f', 0.05, 3.3, 1.15, f + 0.08);
    for (let i = 0; i < 14; i++) k.boxr(i % 2 ? '#fbf7ee' : '#7fa9bd', 0.62, 0.05, 1.5, -4.2 + i * 0.62, 2.78, f + 0.66, 0.3); // mái vải sọc
    k.roof(w + 1.2, d + 1.6, 1.8, H + 0.1, { a: '#5d6f7c', b: '#53636f', lift: 0.05, sag: 0.05, gable: '#f4efe4' });
    // Biển đám mây
    const cloud = canvasTexture(512, 300, (c, W, Q) => { c.fillStyle = '#ffffff'; for (const [x, y, r] of [[130, 190, 74], [220, 130, 96], [330, 140, 88], [400, 200, 66], [265, 205, 80]]) { c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fill(); } c.fillRect(120, 180, 290, 84); c.fillStyle = '#4d6f86'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `92px ${FONT.display}`; c.fillText('くも', W / 2 + 4, Q * 0.56); c.font = `700 34px ${FONT.body}`; c.fillText('CAFE', W / 2 + 4, Q * 0.79); }, 'くもカフェ');
    k.sign(cloud, 2.5, 1.46, -1.7, 3.55, f + 1.02); for (const s of [-1, 1]) k.box(IRON, 0.05, 0.7, 0.05, -1.7 + s * 0.8, 2.6, f + 0.98);
    k.block(w + 0.1, d + 0.1, 0, 0, 4); k.lamp(-1.7, 1.6, f + 0.7, 5);
    // Hiên gỗ và bàn ghế
    for (let i = 0; i < 17; i++) k.box(PLANKS[i % 5], w, 0.07, 0.235, 0, 0.02, f + 0.3 + i * 0.25);
    for (const [x, c] of [[-3.6, '#7fa9bd'], [0.1, '#e98fa8'], [3.7, '#f2d9a0']] as const) k.at(x, 0.09, f + 2.7, 0, () => { k.cyl(WHITE, 0.46, 0.46, 0.05, 0, 0.7, 0, 16); k.cyl(IRON, 0.035, 0.035, 2.3, 0, 0, 0, 7); k.put(new THREE.ConeGeometry(1.25, 0.5, 10, 1, true), c, 0, 2.3, 0); k.put(new THREE.ConeGeometry(1.24, 0.46, 10, 1, true).scale(-1, 1, 1), '#fbf7ee', 0, 2.28, 0); for (const s of [-1, 1]) { k.cyl(WOOD_L, 0.2, 0.2, 0.05, s * 0.85, 0.42, 0, 10); k.cyl(IRON, 0.03, 0.12, 0.42, s * 0.85, 0, 0, 7); } k.cyl('#fdfbf5', 0.05, 0.035, 0.09, 0.15, 0.75, 0.1, 8); k.block(1, 1, 0, 0, 2.4); });
    k.at(3.9, 0.08, f + 0.6, -0.2, () => { k.boxr(BEAM, 0.62, 0.95, 0.05, 0, 0.5, 0, -0.16); k.sign(textSign({ text: 'コーヒー', bg: '#33443d', fg: '#f7f1e4', w: 256, h: 90, font: 'body' }), 0.5, 0.18, 0, 0.72, 0.06, 0, -0.16); });
  });
}

// ——— Thuyền ———
/** Thuyền đạp thiên nga dài 3 m, mũi +Z, mặt nước ở y = 0. */
export function swanBoat(k: Kit, body: Color = '#f7f4ec', shade: Color = '#dfe3e6') {
  k.ball(body, 1, 0, 0.12, -0.1, 0.84, 0.46, 1.5, 2); k.ball(shade, 1, 0, -0.06, -0.1, 0.87, 0.3, 1.54, 1); k.boxr(body, 0.7, 0.5, 0.6, 0, 0.42, -1.38, 0.7);
  k.put(new THREE.ConeGeometry(0.42, 0.95, 7), body, 0, 0.66, -1.58, -0.75, 0, 0, 1, 1, 0.55);
  k.box('#5f8fb0', 1.12, 0.1, 1.25, 0, 0.5, -0.35); k.box('#4f7f9f', 1.12, 0.42, 0.14, 0, 0.55, -0.95); k.box('#6b7480', 1.0, 0.05, 0.7, 0, 0.36, 0.6);
  for (const s of [-1, 1]) { // cánh úp hai bên
    k.ball(body, 0.62, s * 0.72, 0.5, -0.45, 0.22, 0.6, 1.42, 1); for (let i = 0; i < 3; i++) k.ball(i % 2 ? shade : body, 0.4, s * (0.8 + i * 0.015), 0.62 - i * 0.13, -0.86 - i * 0.16, 0.16, 0.36, 1.05, 1);
    for (const z of [-0.95, 0.42]) k.rod('#e8ebec', 0.028, [s * 0.6, 0.55, z], [s * 0.56, 1.62, z * 0.9], 6);
  }
  const roof = new THREE.CylinderGeometry(0.95, 0.95, 1.75, 14, 1, false, -0.72, 1.44); roof.rotateX(Math.PI / 2); roof.rotateZ(Math.PI); k.put(new THREE.BoxGeometry(1.42, 0.07, 1.75), body, 0, 1.62, -0.28); k.ball(body, 0.8, 0, 1.6, -0.28, 0.88, 0.16, 1.1, 1);
  const neck: V3[] = [[0, 0.42, 1.12], [0, 0.78, 1.36], [0, 1.16, 1.34], [0, 1.52, 1.16], [0, 1.84, 1.16], [0, 2.02, 1.32]], rad = [0.26, 0.2, 0.155, 0.135, 0.13, 0.13];
  for (let i = 0; i < neck.length - 1; i++) { k.rod(body, rad[i], neck[i], neck[i + 1], 9, rad[i + 1]); k.ball(body, rad[i + 1], ...neck[i + 1], 1, 1, 1, 0); }
  k.ball(body, 0.18, 0, 2.05, 1.4, 1, 0.92, 1.2, 1); k.put(new THREE.ConeGeometry(0.085, 0.3, 7), '#f0963a', 0, 1.98, 1.7, Math.PI / 2 + 0.16); k.ball(DARK, 0.075, 0, 2.02, 1.57, 1.25, 0.9, 0.7, 1); for (const s of [-1, 1]) k.ball(DARK, 0.026, s * 0.15, 2.1, 1.46, 0.7, 1, 1, 1);
}

/** あっぱれ: thuyền ngắm cảnh dáng thuyền chiến Sengoku, đỏ Takeda. Mũi +Z, mặt nước ở y = 0. */
export const APPARE = { deck: 3.72, seat: [0, 4.12, 3.55] as V3, stern: -7.6 };
export function appare(k: Kit) {
  const BLACK = '#2a2426', LAC = '#b3261e', GOLD = '#e3b64a', CREAM = '#efe4cf', LAC_D = '#8e1f19';
  const st: [number, number, number, number][] = [[-8.1, 1.75, -0.2, 2.35], [-6.4, 2.25, -0.6, 1.95], [-3, 2.5, -0.8, 1.72], [1, 2.52, -0.8, 1.7], [4.2, 2.15, -0.7, 1.86], [6.4, 1.3, -0.45, 2.3], [8.1, 0.32, 0.25, 3.05]];
  const hull = (c: Color, y0: (s: typeof st[0]) => number, y1: (s: typeof st[0]) => number, out: number) => { const pos: number[] = []; for (let i = 0; i < st.length - 1; i++) for (const s of [-1, 1]) { const [A, B] = [st[i], st[i + 1]], w = (q: typeof A, y: number) => (q[1] + out) * lerp(0.62, 1, smooth(q[2], q[3] * 0.6, y)), a = [s * w(A, y0(A)), y0(A), A[0]], b = [s * w(B, y0(B)), y0(B), B[0]], e = [s * w(B, y1(B)), y1(B), B[0]], f = [s * w(A, y1(A)), y1(A), A[0]]; if (s > 0) pos.push(...a, ...e, ...b, ...a, ...f, ...e); else pos.push(...a, ...b, ...e, ...a, ...e, ...f); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.put(g, c); };
  hull(BLACK, (s) => s[2], (s) => s[3] - 0.6, 0); hull('#4a3a36', (s) => s[3] - 0.62, (s) => s[3] - 0.42, 0.05); hull(LAC, (s) => s[3] - 0.44, (s) => s[3], 0.03); hull(GOLD, (s) => s[3] - 0.03, (s) => s[3] + 0.07, 0.06);
  k.box(BLACK, 3.4, 2.4, 0.12, 0, -0.1, -8.06); k.box(LAC, 3.5, 0.5, 0.16, 0, 1.86, -8.1); k.box('#7d5b41', 3.6, 0.1, 13.4, 0, 1.6, -1.2); k.box('#7d5b41', 1.9, 0.1, 2.4, 0, 1.86, 5.6);
  // Mũi thuyền dựng cao với đinh vàng
  k.boxr(LAC, 0.34, 2.5, 0.42, 0, 2.6, 8.05, 0.32); k.boxr(GOLD, 0.4, 0.34, 0.5, 0, 3.66, 8.42, 0.32); k.boxr(GOLD, 0.38, 0.16, 0.48, 0, 1.75, 7.8, 0.32);
  // Khoang dưới: tường ván đỏ có hàng cửa sổ, xen ô trắng mang gia huy bốn hình thoi
  const z0 = -6.6, z1 = 3.9, L = z1 - z0, cz = (z0 + z1) / 2; k.box(LAC_D, 4.36, 1.9, L, 0, 1.68, cz);
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 8; i++) k.box(BLACK, 0.1, 1.95, 0.16, s * 2.2, 1.68, z0 + (L * i) / 8);
    for (let i = 0; i < 8; i++) { const z = z0 + (L * (i + 0.5)) / 8; if (i === 0 || i === 7 || i === 4) { k.box(CREAM, 0.06, 1.25, 1.06, s * 2.2, 1.98, z); for (const [a, b] of [[0, 0.24], [0, -0.24], [0.24, 0], [-0.24, 0]]) k.boxr(GOLD, 0.05, 0.27, 0.27, s * 2.25, 2.6 + b, z + a, Math.PI / 4); } else { k.lit('#ffdca0', 0.05, 0.86, 1.02, s * 2.21, 2.26, z); k.box(BLACK, 0.08, 0.06, 1.1, s * 2.22, 2.66, z); k.box(LAC, 0.09, 0.46, 1.1, s * 2.21, 1.72, z); } }
    k.box(BLACK, 0.16, 0.14, L + 0.2, s * 2.24, 3.5, cz);
  }
  k.box(CREAM, 3.4, 1.2, 0.06, 0, 1.98, z1 + 0.02); k.lit('#ffdca0', 1.6, 0.8, 0.05, 0, 2.3, z1 + 0.05); k.box(BLACK, 4.5, 0.14, 0.16, 0, 3.5, z1 + 0.05);
  // Boong trên để trống phía trước, lan can đỏ đầu đồng
  const Y = APPARE.deck, d0 = -7.2, d1 = 4.7, W = 2.42; k.box('#8d6a4c', W * 2, 0.12, d1 - d0, 0, Y - 0.12, (d0 + d1) / 2); for (let i = 0; i < 18; i++) k.box(i % 2 ? '#9a7655' : '#a37f5d', 0.262, 0.02, d1 - d0 - 0.1, -W + 0.16 + i * 0.268, Y - 0.012, (d0 + d1) / 2); k.box(LAC, W * 2 + 0.16, 0.2, d1 - d0 + 0.16, 0, Y - 0.3, (d0 + d1) / 2);
  const post = (x: number, z: number) => { k.box(LAC, 0.12, 0.82, 0.12, x, Y, z); k.ball(GOLD, 0.085, x, Y + 0.88, z, 1, 1.15, 1, 1); };
  for (const s of [-1, 1]) { for (let i = 0; i <= 8; i++) post(s * W, lerp(d0, d1, i / 8)); for (const h of [0.36, 0.72]) k.box(LAC, 0.08, 0.09, d1 - d0, s * W, Y + h, (d0 + d1) / 2); }
  for (const z of [d0, d1]) { for (let i = 1; i < 4; i++) post(-W + (W * i) / 2, z); for (const h of [0.36, 0.72]) k.box(LAC, W * 2, 0.09, 0.08, 0, Y + h, z); }
  for (const [z, w] of [[3.4, 1.5], [1.1, 2.8]]) { k.box('#c79b62', w, 0.08, 0.42, 0, Y + 0.38, z); for (const s of [-1, 1]) k.box(BEAM, 0.08, 0.38, 0.36, s * (w / 2 - 0.14), Y, z); }
  // Vọng lâu phía sau, mái ngói cong
  k.at(0, Y, -4.1, 0, () => {
    k.box(LAC, 3, 0.42, 3.2, 0, 0, 0); k.box(CREAM, 2.8, 1.5, 3, 0, 0.42, 0); for (const s of [-1, 1]) for (const z of [-1.5, 0, 1.5]) k.box(LAC, 0.16, 1.55, 0.16, s * 1.42, 0.4, z); for (const s of [-1, 1]) for (const z of [-0.75, 0.75]) k.lit('#ffdca0', 0.05, 0.72, 0.86, s * 1.41, 0.82, z);
    k.lit('#ffdca0', 1.5, 0.8, 0.05, 0, 0.8, 1.52); for (const s of [-1, 0, 1]) k.box(LAC, 0.08, 0.86, 0.07, s * 0.75, 0.78, 1.54); for (const y of [0.4, 1.9]) k.box(LAC, 3.02, 0.12, 3.2, 0, y, 0);
    k.at(0, 0, 0, Math.PI / 2, () => k.roof(5, 4.4, 1.3, 2, { a: '#4b4f55', b: '#3f4348', lift: 0.5, sag: 0.28, gable: CREAM, under: LAC_D })); for (const s of [-1, 1]) { k.put(new THREE.ConeGeometry(0.15, 0.62, 6), GOLD, 0, 3.86, s * 2.56, s * 0.42); k.put(new THREE.ConeGeometry(0.1, 0.42, 5), GOLD, 0, 3.72, s * 2.28, s * -0.5); }
  });
  // Bánh lái trước vọng lâu, cờ 風林火山 của nhà Takeda ở đuôi thuyền
  k.box(BEAM, 0.16, 0.86, 0.16, 0, Y, -1.72); k.put(new THREE.TorusGeometry(0.3, 0.03, 6, 18), '#8a5a3c', 0, Y + 0.98, -1.6, -0.2); for (let i = 0; i < 4; i++) k.boxr('#8a5a3c', 0.86, 0.035, 0.035, 0, Y + 0.98, -1.6, -0.2, 0, (i * Math.PI) / 4);
  nobori(k, [[-2.3, -6.9, 0], [1.65, -6.9, 0]].map(([x, z, ry]) => ({ x, z, y: Y, ry })), { text: '風林火山', bg: '#22386e', fg: '#f0cd84', h: 3.5 });
  for (const s of [-1, 1]) for (const z of [-0.9, 1.6, 4.2]) { k.rod(BLACK, 0.025, [s * W, Y + 0.8, z], [s * W, Y + 1.75, z], 5); k.lantern('#ffe6b8', 0.14, 0.32, s * W, Y + 1.5, z); }
  k.sign(textSign({ text: 'あっぱれ', bg: '#b3261e', fg: '#f6dc96', w: 512, h: 128, size: 0.74 }), 2.6, 0.5, 2.48, 1.44, 5.05 - 6.4, Math.PI / 2); k.sign(textSign({ text: 'あっぱれ', bg: '#b3261e', fg: '#f6dc96', w: 512, h: 128, size: 0.74 }), 2.6, 0.5, -2.48, 1.44, 5.05 - 6.4, -Math.PI / 2);
}

/** Đảo Unoshima: gò cây xanh, cổng torii nhỏ sát nước. Cây trồng riêng bằng instancing. */
export const ISLAND = { x: -92, z: -402, rx: 34, rz: 22 };
export const islandHeight = (x: number, z: number) => { const d = Math.hypot((x - ISLAND.x) / ISLAND.rx, (z - ISLAND.z) / ISLAND.rz) + (noise2(x * 0.09, z * 0.09) - 0.5) * 0.22; return 7.4 * (1 - d * d) - 0.6; };
export function island(k: Kit) {
  const n = 22, pos: number[] = [], col: number[] = [], grass = new THREE.Color('#6f8f5c'), rock = new THREE.Color('#6b6664'), c = new THREE.Color();
  const P2 = (i: number, j: number): V3 => { const x = ISLAND.x + ((i / n) * 2 - 1) * ISLAND.rx * 1.25, z = ISLAND.z + ((j / n) * 2 - 1) * ISLAND.rz * 1.3; return [x, Math.max(-1.5, islandHeight(x, z)), z]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = P2(i, j), b = P2(i, j + 1), d = P2(i + 1, j + 1), e = P2(i + 1, j); if (Math.max(a[1], b[1], d[1], e[1]) < -1.2) continue; for (const t of [[a, b, d], [a, d, e]]) for (const p of t) { pos.push(...p); c.copy(rock).lerp(grass, smooth(0.5, 1.8, p[1])).toArray(col, col.length); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); k.put(g, null);
  k.at(ISLAND.x + 9, 0.9, ISLAND.z + ISLAND.rz * 0.93, 0, () => { P.torii(k, 4, 4.6, 0.24); }); k.at(ISLAND.x + 7, islandHeight(ISLAND.x + 7, ISLAND.z + 8) - 0.3, ISLAND.z + 8, 0, () => { k.box('#8b6b4e', 3.4, 2.4, 3, 0, 0.4, 0); k.lit('#ffcf86', 1.6, 1.4, 0.1, 0, 0.6, 1.55); k.roof(5.4, 5.2, 2, 2.6, { a: '#59605f', b: '#4d5453', lift: 0.4 }); });
}
