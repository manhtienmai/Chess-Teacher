import * as THREE from 'three';
import type { StreetKit } from '../../city';
import { FONT, type Kit } from '../../kit';

/** Đồ đạc nhỏ ngoài trời của khu này. Mỗi hàm dựng tại gốc hệ trục hiện tại, mặt chính hướng +Z. */

/** Bảng số đo của tháp: 333 m, 250 m, 150 m. */
export function towerBoard(k: StreetKit) {
  for (const e of [-1.2, 1.2]) k.box('#c43f2b', 0.14, 2.6, 0.14, e); k.box('#c43f2b', 2.6, 0.14, 0.18, 0, 2.6); k.box('#f6efe0', 2.3, 1.75, 0.08, 0, 0.75);
  k.label({ key: 'thongso', res: 260, glow: 0.65, draw: (c, W, H) => {
    c.fillStyle = '#f6efe0'; c.fillRect(0, 0, W, H); c.fillStyle = '#d4432a'; c.fillRect(0, 0, W, H * 0.17); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.1}px ${FONT.body}`; c.fillText('東京タワー', W / 2, H * 0.09);
    const x = W * 0.24, b = H * 0.93, u = (H * 0.7) / 333; c.fillStyle = '#d4432a'; c.beginPath(); c.moveTo(x - 40 * u * 1.2, b); for (const [w, h] of [[26, 40], [13, 90], [11, 125]]) c.lineTo(x - w * u * 1.2, b - h * u); c.lineTo(x - 2.5 * u, b - 250 * u); c.lineTo(x, b - 333 * u); c.lineTo(x + 2.5 * u, b - 250 * u); for (const [w, h] of [[11, 125], [13, 90], [26, 40]]) c.lineTo(x + w * u * 1.2, b - h * u); c.lineTo(x + 40 * u * 1.2, b); c.fill(); c.fillStyle = '#f6efe0'; c.beginPath(); c.ellipse(x, b, 26 * u, 34 * u, 0, Math.PI, 0); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(x - 17 * u, b - 136 * u, 34 * u, 12 * u); c.fillRect(x - 6 * u, b - 230 * u, 12 * u, 8 * u);
    c.textAlign = 'left'; c.fillStyle = '#2b2622'; ([['333 m', 333, 'てっぺん'], ['250 m', 224, 'トップデッキ'], ['150 m', 125, 'メインデッキ']] as const).forEach(([a, h, t]) => { const y = Math.max(b - h * u, H * 0.27); c.strokeStyle = '#8a7f72'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 14 * u, y); c.lineTo(W * 0.44, y); c.stroke(); c.font = `800 ${H * 0.095}px ${FONT.body}`; c.fillText(a, W * 0.47, y - H * 0.015); c.font = `700 ${H * 0.05}px ${FONT.body}`; c.fillText(t, W * 0.475, y + H * 0.07); });
  } }, 2.2, 1.66, 0, 1.63, 0.05); k.block(1.7, 1.7, 0, 0, 2.6);
}
/** Hoa thị la bàn lát trên sân, đường kính 7,6 m. Xoay sao cho −Z của nó chỉ về hướng bắc. */
export function compassRose(k: StreetKit) {
  k.label({ key: 'laban', bg: null, glow: 0.05, res: 90, draw: (c, W) => {
  const R = W / 2, ring = (r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(R, R, R * r, 0, 7); c.fill(); }; ring(0.98, '#8e6a58'); ring(0.93, '#d8cdb8'); ring(0.7, '#b9674f'); ring(0.67, '#e4dac6');
  for (const [n, off, r1, r2, a, b] of [[4, 0.785, 0.5, 0.13, '#8391a3', '#6d7b8e'], [4, 0, 0.64, 0.15, '#c8553c', '#a8402b']] as const) for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const t = off + (i * Math.PI) / 2; c.fillStyle = e > 0 ? a : b; c.beginPath(); c.moveTo(R, R); c.lineTo(R + Math.sin(t) * r1 * R, R - Math.cos(t) * r1 * R); c.lineTo(R + Math.sin(t + e * 0.785) * r2 * R, R - Math.cos(t + e * 0.785) * r2 * R); c.fill(); }
  ring(0.05, '#e4dac6'); c.fillStyle = '#6b4436'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${R * 0.17}px ${FONT.body}`; [...'北東南西'].forEach((t, i) => c.fillText(t, R + Math.sin((i * Math.PI) / 2) * R * 0.815, R - Math.cos((i * Math.PI) / 2) * R * 0.805));
} }, 7.6, 7.6, 0, 0.012, 0, 0, -Math.PI / 2);
}
/** Bồn hoa tròn bó đá. */
export function roundBed(k: Kit, c1: string, c2: string) {
  k.cyl('#a59d8f', 1.75, 1.8, 0.4, 0, 0, 0, 16); k.cyl('#5f4f3e', 1.6, 1.6, 0.03, 0, 0.39, 0, 16); k.ball('#4f8048', 0.62, 0, 0.72, 0, 1, 1, 1, 1);
  for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.72 + ((i * 0.37) % 1) * 0.76, h = 0.62 + ((i * 7) % 5) * 0.03; k.put(new THREE.OctahedronGeometry(0.085, 0), r > 1.12 ? c1 : c2, Math.cos(a) * r, h, Math.sin(a) * r, 0, a, 0, 1, 1.35, 1); if (i % 2) k.put(new THREE.ConeGeometry(0.1, 0.26, 4), '#5d8a4c', Math.cos(a) * r, 0.53, Math.sin(a) * r); }
  k.block(3.2, 3.2, 0, 0, 0.9);
}
/** Bàn cà phê ô che đỏ trắng, ba ghế. */
export function parasolTable(k: Kit) {
  k.cyl('#e9e4d8', 0.42, 0.42, 0.04, 0, 0.72, 0, 14); k.cyl('#8a9299', 0.03, 0.03, 2.5, 0, 0, 0, 6); k.cyl('#8a9299', 0.26, 0.28, 0.05, 0, 0, 0, 10);
  for (let i = 0; i < 8; i++) { const g = new THREE.BufferGeometry(), a = (i / 8) * 6.2832, b = ((i + 1) / 8) * 6.2832, R = 1.35; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.62, 0, Math.sin(a) * R, 2.2, Math.cos(a) * R, Math.sin(b) * R, 2.2, Math.cos(b) * R, 0, 2.6, 0, Math.sin(b) * R, 2.18, Math.cos(b) * R, Math.sin(a) * R, 2.18, Math.cos(a) * R], 3)); g.computeVertexNormals(); k.put(g, i % 2 ? '#f6efe0' : '#d4432a'); }
  for (const e of [0, 2.2, 4.2]) { const cx = Math.sin(e) * 0.85, cz = Math.cos(e) * 0.85; k.box('#f1ece0', 0.42, 0.05, 0.42, cx, 0.43, cz, e); k.boxr('#f1ece0', 0.42, 0.4, 0.04, cx * 1.24, 0.72, cz * 1.24, 0, e, 0); for (const q of [-0.16, 0.16]) k.rod('#8a9299', 0.018, [cx + q, 0, cz + q * 0.6], [cx + q, 0.43, cz + q * 0.6], 4); }
  k.block(1.3, 1.3, 0, 0, 1);
}
/** Dãy máy gacha hai tầng. */
export function gachaWall(k: Kit) {
  for (let i = 0; i < 8; i++) { const x = (i % 4) * 0.56 - 0.84, y = i < 4 ? 0.12 : 0.78, c = ['#d4432a', '#f2c233', '#2f77c4', '#3f9a5f', '#f39ab8', '#7a5fc0', '#ef7f3a', '#59b7c9'][i]; k.box(c, 0.52, 0.62, 0.5, x, y, 0); k.lit('#f7f3e6', 0.44, 0.32, 0.03, x, y + 0.26, 0.25); for (let j = 0; j < 7; j++) k.ball(['#e2574c', '#f2b632', '#4ba06b', '#3c86c4', '#f39ab8'][(i + j) % 5], 0.055, x - 0.15 + (j % 4) * 0.1, y + 0.32 + Math.floor(j / 4) * 0.11, 0.27, 1, 1, 0.7, 0); k.cyl('#e9e4d8', 0.05, 0.05, 0.03, x + 0.1, y + 0.1, 0.25, 8); } k.block(2.3, 0.6, 0, 0, 1.5); k.lamp(0, 1.2, 0.5, 2.4);
}
/** Cột cờ cao 9 m; tấm vải dựng bằng `cloths`. */
export function flagPole(k: Kit) { k.cyl('#a59d8f', 0.42, 0.48, 0.3, 0, 0, 0, 10); k.cyl('#d4d8d6', 0.045, 0.075, 9.1, 0, 0.2, 0, 8); k.ball('#e0ad3d', 0.11, 0, 9.4, 0); k.block(0.7, 0.7, 0, 0, 3); }
/** Bản đồ khu phố trên hai chân thép. `spots`: tên chỗ và vị trí trên bản vẽ, 0..1. */
export function areaMap(k: StreetKit, title: string, spots: readonly [string, number, number][], here: [number, number]) {
  for (const e of [-0.95, 0.95]) k.box('#4a4f55', 0.09, 2.2, 0.09, e); k.box('#4a4f55', 2.05, 1.5, 0.1, 0, 0.72, 0);
  k.label({ key: `bando-${title}`, res: 240, glow: 0.45, draw: (c, W, H) => {
    c.fillStyle = '#f3efe2'; c.fillRect(0, 0, W, H); c.fillStyle = '#24406a'; c.fillRect(0, 0, W, H * 0.14); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.085}px ${FONT.body}`; c.fillText(title, W / 2, H * 0.075);
    c.fillStyle = '#cfe0b4'; c.beginPath(); c.ellipse(W * 0.34, H * 0.62, W * 0.2, H * 0.24, 0.3, 0, 7); c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = H * 0.045; for (const l of [[0.02, 0.4, 0.98, 0.3], [0.62, 0.16, 0.7, 0.98], [0.02, 0.86, 0.98, 0.74], [0.18, 0.16, 0.1, 0.98]]) { c.beginPath(); c.moveTo(l[0] * W, l[1] * H); c.lineTo(l[2] * W, l[3] * H); c.stroke(); }
    c.font = `700 ${H * 0.058}px ${FONT.body}`; for (const [t, x, y] of spots) { c.fillStyle = '#d4432a'; c.beginPath(); c.arc(x * W, y * H, H * 0.018, 0, 7); c.fill(); c.fillStyle = '#2b2622'; c.fillText(t, x * W, y * H + H * 0.052); }
    c.fillStyle = '#d4432a'; c.beginPath(); c.arc(here[0] * W, here[1] * H, H * 0.03, 0, 7); c.fill(); c.font = `800 ${H * 0.055}px ${FONT.body}`; c.fillText('現在地', here[0] * W, here[1] * H - H * 0.06);
  } }, 1.9, 1.36, 0, 1.47, 0.06); k.block(2.1, 0.3, 0, 0, 2);
}
