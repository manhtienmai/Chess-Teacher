import * as THREE from 'three';
import { interior } from './interiors';
import { FONT, canvasTexture, textSign, type Color, type Kit } from './kit';
import { BRIDGE, GARDEN, POND } from './regions/town-layout';
import { bicycle } from './props';

const PLASTER = '#f1eadb', BEAM = '#4b3328', WOOD = '#6f4a34', WOOD_L = '#a3764f', DARK = '#2c2726', RED = '#d8432c', PAPER = '#fff3d6';

/** Lưới gỗ koshi trên nền giấy sáng đèn. */
function lattice(k: Kit, w: number, h: number, x: number, y: number, z: number, bars: number, rows = 2) {
  k.lit(PAPER, w, h, 0.06, x, y, z);
  k.box(BEAM, w + 0.16, 0.1, 0.16, x, y - 0.06, z + 0.02);
  k.box(BEAM, w + 0.16, 0.1, 0.16, x, y + h - 0.02, z + 0.02);
  for (let i = 0; i <= bars; i++) k.box(BEAM, 0.055, h, 0.1, x - w / 2 + (w * i) / bars, y, z + 0.05);
  for (let i = 1; i <= rows; i++) k.box(BEAM, w, 0.045, 0.08, x, y + (h * i) / (rows + 1), z + 0.05);
}

export interface MachiyaSpec {
  w: number; d: number; tall?: boolean; wall?: Color; tile?: [Color, Color];
  noren?: { text: string; bg: string; fg?: string }; sign?: { text: string; bg?: string; fg?: string }; banner?: { text: string; bg: string };
  lanterns?: Color;
}

/** Nhà phố gỗ (machiya): mặt tiền hướng +Z. */
export function machiya(k: Kit, o: MachiyaSpec) {
  const { w, d, tall = true, wall = PLASTER, tile = ['#46536a', '#3a4559'] } = o;
  const f = d / 2, H1 = 2.9, H2 = tall ? 2.0 : 0;
  k.box('#8f8f88', w + 0.3, 0.22, d + 0.3);
  k.box(wall, w, H1, d, 0, 0.2, 0);
  for (const s of [-1, 1]) for (const zz of [-1, 0, 1]) k.box(BEAM, 0.16, H1, 0.2, s * (w / 2), 0.2, zz * (d / 2 - 0.08));
  k.box(WOOD, w + 0.05, 0.95, d - 0.3, 0, 0.2, 0);
  k.box(WOOD, w, H1, 0.12, 0, 0.2, f);
  // Cửa vào lệch phải, cửa lưới bên trái
  const door = w * 0.32, dx = w * 0.24;
  k.box('#1e1a1c', door, 2.25, 0.06, dx, 0.2, f + 0.05);
  k.lit('#ffcf86', door - 0.3, 1.5, 0.03, dx, 0.35, f + 0.08);
  for (const s of [-1, 1]) k.box(BEAM, 0.14, 2.35, 0.2, dx + (s * door) / 2, 0.2, f + 0.08);
  k.box(BEAM, door + 0.3, 0.14, 0.22, dx, 2.48, f + 0.08);
  lattice(k, w * 0.46, 1.6, -w * 0.22, 0.85, f + 0.07, Math.round(w * 2));
  if (o.noren) k.sign(textSign({ text: o.noren.text, bg: o.noren.bg, fg: o.noren.fg ?? '#fbf7ee', w: 512, h: 200, split: Math.min(4, Math.max(2, [...o.noren.text].length)), size: 0.6 }), door + 0.15, 0.95, dx, 2.0, f + 0.26);
  // Mái hiên
  k.at(0, 0, f + 0.55, 0, () => {
    const n = Math.round(w * 1.8);
    for (let i = 0; i < n; i++) k.boxr(i % 2 ? tile[0] : tile[1], (w + 0.5) / n, 0.13, 1.55, -(w + 0.5) / 2 + ((i + 0.5) * (w + 0.5)) / n, 2.98, 0, 0.32);
    k.boxr(BEAM, w + 0.5, 0.12, 0.1, 0, 2.7, 0.7, 0.32);
  });
  if (tall) {
    k.box(wall, w - 0.5, H2, d - 1.1, 0, H1 + 0.1, -0.25);
    lattice(k, w * 0.72, 1.0, 0, H1 + 0.75, f - 0.78, Math.round(w * 2.4), 1);
    for (const s of [-1, 1]) k.box(BEAM, 0.15, H2, 0.18, s * (w / 2 - 0.27), H1 + 0.1, f - 0.8);
  }
  k.roof(w + 1.0, d + 1.0, 1.75, H1 + H2 + 0.15, { a: tile[0], b: tile[1], gable: wall });
  if (o.sign) {
    const y = tall ? 3.72 : 3.55;
    k.box(BEAM, w * 0.52 + 0.16, 0.86, 0.1, -w * 0.12, y, f + 0.62);
    k.sign(textSign({ text: o.sign.text, bg: o.sign.bg ?? '#e8d2a6', fg: o.sign.fg ?? '#2a211d', w: 640, h: 160, size: 0.66 }), w * 0.52, 0.72, -w * 0.12, y + 0.43, f + 0.68);
  }
  if (o.banner) {
    k.rod(DARK, 0.03, [w / 2 + 0.35, 0, f + 0.9], [w / 2 + 0.35, 2.9, f + 0.9]);
    k.sign(textSign({ text: o.banner.text, bg: o.banner.bg, fg: '#fff', vertical: true, w: 128, h: 512 }), 0.52, 2.1, w / 2 + 0.05, 1.78, f + 0.9);
  }
  if (o.lanterns) for (const s of [-1, 1]) k.lantern(o.lanterns, 0.24, 0.56, dx + s * (door / 2 + 0.32), 2.05, f + 0.62);
  k.block(w + 0.2, d + 0.2, 0, 0, 7);
}

export function konbini(k: Kit) {
  const w = 10.5, d = 7.5, f = d / 2;
  k.box('#c9ccd0', w + 0.4, 0.15, d + 0.8, 0, 0, 0.2);
  k.box('#f5f6f5', w, 3.7, d, 0, 0.12, 0);
  k.box('#e4e6e8', w + 0.2, 0.18, d + 0.2, 0, 3.75, 0);
  // Qua cửa kính nhìn thấy tủ lạnh, kệ hàng và khách đang mua đồ
  const glass = (width: number, seed: number, people: number) => canvasTexture(Math.round(width * 90), 202, interior('konbini', seed, 2.25, people));
  for (const e of [-1, 1]) k.sign(glass(3.62, e + 2, 2), 3.62, 2.25, e * 3.1, 1.44, f + 0.03);
  k.sign(glass(2.3, 7, 1), 2.3, 2.25, 0, 1.44, f + 0.03); // cửa tự động
  for (const x of [-4.95, -3.7, -2.45, -1.2, 0, 1.2, 2.45, 3.7, 4.95]) k.box('#8d979f', x ? 0.07 : 0.05, 2.32, 0.1, x, 0.3, f + 0.05);
  for (const y of [0.27, 2.56]) k.box('#8d979f', w - 0.5, 0.08, 0.1, 0, y, f + 0.05);
  const bands: [Color, number][] = [['#2f9e6e', 0.26], ['#ffffff', 0.12], ['#ef7f3a', 0.16]];
  let y = 2.72;
  for (const [c, h] of bands) { k.box(c, w + 0.24, h, d + 0.24, 0, y, 0); y += h; }
  k.box('#ffffff', 5.6, 0.86, 0.14, -1.2, 2.86, f + 0.16);
  k.sign(textSign({ text: 'コンビニ さくら', bg: '#ffffff', fg: '#1f7f56', w: 768, h: 110, size: 0.66 }), 5.4, 0.76, -1.2, 3.29, f + 0.24);
  k.lamp(0, 1.7, f + 0.7, 3);
  k.block(w + 0.1, d + 0.1, 0, 0, 4);
}

/** 駅名標: bảng tên ga với ga kế tiếp trên tuyến. */
const stationBoard = () => canvasTexture(860, 300, (c, w, h) => {
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#e88aa4'; c.fillRect(0, h * 0.66, w, h * 0.13);
  c.fillStyle = '#d8432c'; c.fillRect(w / 2 - 24, h * 0.66, 48, h * 0.13);
  c.fillStyle = '#1c2233'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `96px ${FONT.display}`; c.fillText('さくらまち', w / 2, h * 0.27);
  c.font = `700 34px ${FONT.body}`; c.fillText('Sakuramachi', w / 2, h * 0.54);
  c.font = `700 32px ${FONT.body}`; c.textAlign = 'right'; c.fillText('かわぐちこ', w - 34, h * 0.9);
}, 'さくらまちかわぐこSakuramachi');

export function station(k: Kit) {
  // Nhà ga gỗ ở phía tây lối vào
  k.at(-8.2, 0, 58.2, Math.PI, () => {
    machiya(k, { w: 10, d: 4.6, tall: false, wall: '#efe3cc', tile: ['#8a4a3a', '#793f32'], sign: { text: 'さくらまち駅', bg: '#fbf9f2', fg: '#1c2233' } });
  });
  // Sân ga
  k.box('#b9b5ab', 28, 0.7, 5, 0, 0, 64);
  k.box('#e9c33c', 28, 0.02, 0.4, 0, 0.7, 65.6);
  k.box('#8f8b82', 28, 0.5, 0.2, 0, 0, 66.6);
  for (let i = 0; i < 4; i++) k.box('#a8a499', 5.6, 0.18 * (i + 1), 0.4, 0, 0, 60 + i * 0.4);
  k.box('#a8a499', 5.6, 0.7, 0.4, 0, 0, 61.5);
  // Mái che sân ga
  for (const x of [-11, -6, 6, 11]) { k.box(BEAM, 0.16, 2.9, 0.16, x, 0.7, 63.4); k.boxr(BEAM, 0.1, 0.1, 1.5, x, 3.3, 63.9, -0.4); }
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.boxr(i % 2 ? '#8a4a3a' : '#793f32', 0.63, 0.1, 3.6, s * (8.5 - 3.45 + i * 0.63), 3.72, 63.8, 0.12);
  // Bảng tên ga
  k.at(4.5, 0.7, 64.6, Math.PI, () => {
    for (const s of [-1, 1]) k.box('#e9ebec', 0.1, 1.9, 0.1, s * 1.35);
    k.box('#e9ebec', 3, 1.12, 0.08, 0, 0.86, 0);
    k.sign(stationBoard(), 2.86, 1.0, 0, 1.42, 0.06);
  });
  for (let i = 0; i <= 9; i++) k.box(WOOD_L, 0.1, 0.95, 0.1, 3.6 + i * 1.15, 0, 60.4);
  k.box(WOOD_L, 10.5, 0.1, 0.06, 8.8, 0.75, 60.4); k.box(WOOD_L, 10.5, 0.1, 0.06, 8.8, 0.4, 60.4);
  k.block(10.6, 0.3, 8.8, 60.4, 1.2);
}

export function rails(k: Kit) {
  k.box('#9a9084', 300, 0.12, 3.6, 0, 0, 69.6);
  for (let x = -110; x <= 110; x += 0.9) k.box('#6b4d3a', 0.24, 0.08, 2.3, x, 0.11, 69.6);
  for (const s of [-0.62, 0.62]) k.box('#7c8794', 300, 0.13, 0.08, 0, 0.18, 69.6 + s);
}

export function shrine(k: Kit) {
  const f = 3.6;
  // Bệ đá và bậc thềm
  k.box('#b7b5ac', 13.4, 0.5, 9.4);
  for (let i = 0; i < 3; i++) k.box('#c7c5bc', 4.4, 0.17 * (3 - i), 0.45, 0, 0, 4.9 + i * 0.42);
  k.box(WOOD, 11.2, 0.45, 7.4, 0, 0.5, 0);
  k.box(RED, 11.4, 0.12, 7.6, 0, 0.93, 0);
  k.box('#fbf6ea', 9.2, 3.1, 5.2, 0, 1.05, -0.5);
  for (const x of [-4.7, -2.4, 2.4, 4.7]) for (const z of [f - 0.6, -f + 0.4]) k.cyl(RED, 0.17, 0.17, 3.3, x, 1.0, z, 10);
  for (const y of [1.55, 3.85]) for (const z of [f - 0.6, -f + 0.4]) k.box(RED, 9.9, 0.16, 0.18, 0, y, z);
  // Cửa lưới xanh và cửa chính sáng đèn
  for (const s of [-1, 1]) {
    k.box('#2f7a5f', 1.7, 1.5, 0.08, s * 3.4, 1.85, 2.13);
    for (let i = 0; i < 8; i++) k.box('#4ea382', 0.07, 1.5, 0.06, s * 3.4 - 0.75 + i * 0.215, 1.85, 2.19);
  }
  k.lit('#ffdc95', 3.6, 2.4, 0.08, 0, 1.05, 2.13);
  for (let i = 0; i <= 6; i++) k.box(BEAM, 0.07, 2.4, 0.08, -1.8 + i * 0.6, 1.05, 2.2);
  for (let i = 0; i <= 4; i++) k.box(BEAM, 3.6, 0.06, 0.07, 0, 1.05 + i * 0.58, 2.2);
  // Mái chính
  k.roof(14.2, 11.2, 3.3, 4.25, { lift: 1.05, sag: 0.75, a: '#4b6a63', b: '#405c56', under: '#a83a28', gable: '#fbf6ea' });
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.boxr('#d9a93f', 0.14, 1.9, 0.2, s * 5.6, 8.35, t * 0.35, t * 0.62);
  for (let i = -2; i <= 2; i++) k.put(new THREE.CylinderGeometry(0.17, 0.17, 1.2, 8), '#d9a93f', i * 1.7, 7.86, 0, Math.PI / 2);
  // Hiên trước
  for (const s of [-1, 1]) { k.cyl(RED, 0.16, 0.16, 3.25, s * 2.2, 0.5, 5.3, 10); k.box(DARK, 0.42, 0.18, 0.42, s * 2.2, 0.42, 5.3); }
  k.box(RED, 5.0, 0.24, 0.24, 0, 3.55, 5.3);
  k.at(0, 0, 4.9, 0, () => k.roof(6.2, 3.8, 1.15, 3.75, { lift: 0.5, sag: 0.25, a: '#4b6a63', b: '#405c56', under: '#a83a28', gable: null }));
  // Dây thừng thiêng shimenawa
  for (let i = 0; i < 14; i++) { const u = (i / 13) * 2 - 1; k.boxr(i % 2 ? '#dcc489' : '#c9ae6d', 0.36, 0.24, 0.24, u * 2.1, 3.28 - (1 - u * u) * 0.28, 5.42, 0.5, 0, u * 0.3); }
  for (const x of [-1.2, -0.4, 0.4, 1.2]) { k.boxr('#ffffff', 0.16, 0.26, 0.02, x, 2.72, 5.46, 0, 0, 0.12); k.boxr('#ffffff', 0.16, 0.26, 0.02, x + 0.08, 2.52, 5.46, 0, 0, -0.12); }
  // Hòm công đức
  k.box(WOOD, 1.7, 0.7, 0.8, 0, 0.98, 3.35);
  for (let i = 0; i < 9; i++) k.box(BEAM, 0.06, 0.05, 0.8, -0.76 + i * 0.19, 1.68, 3.35);
  k.sign(textSign({ text: '奉納', bg: '#6f4a34', fg: '#f3d58c', w: 256, h: 96 }), 0.9, 0.34, 0, 1.32, 3.77);
  for (const s of [-1, 1]) k.lantern('#fff0c9', 0.3, 0.75, s * 2.75, 2.95, 5.25);
  k.block(13.4, 8.2, 0, -0.6, 9);
  k.block(1.9, 1.2, 0, 3.6, 2.2);
}

/** Cầu vòm đỏ bắc ngang ao. */
export function bridge(k: Kit) {
  const L = BRIDGE.x1 - BRIDGE.x0, n = 34;
  const y = (t: number) => Math.sin(t * Math.PI) * BRIDGE.rise;
  k.at(BRIDGE.x0, 0, BRIDGE.z, 0, () => {
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, x = ((t0 + t1) / 2) * L, a = Math.atan2(y(t1) - y(t0), L / n), len = Math.hypot(L / n, y(t1) - y(t0));
      k.boxr(i % 2 ? '#b98a5e' : '#ad7f54', len, 0.1, BRIDGE.half * 2 + 0.3, x, (y(t0) + y(t1)) / 2, 0, 0, 0, a);
      for (const s of [-1, 1]) {
        k.boxr(RED, len + 0.03, 0.26, 0.16, x, (y(t0) + y(t1)) / 2 - 0.14, s * (BRIDGE.half + 0.2), 0, 0, a);
        k.boxr(RED, len + 0.03, 0.12, 0.14, x, (y(t0) + y(t1)) / 2 + 0.98, s * (BRIDGE.half + 0.2), 0, 0, a);
        k.boxr(RED, len + 0.03, 0.07, 0.08, x, (y(t0) + y(t1)) / 2 + 0.55, s * (BRIDGE.half + 0.2), 0, 0, a);
      }
    }
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, big = i === 0 || i === 10 || i === 5;
      for (const s of [-1, 1]) {
        k.box(RED, 0.16, big ? 1.3 : 1.05, 0.16, t * L, y(t) - 0.05, s * (BRIDGE.half + 0.2));
        if (big) { k.cyl('#2c2726', 0.06, 0.13, 0.12, t * L, y(t) + 1.24, s * (BRIDGE.half + 0.2), 8); k.ball('#e0ad3d', 0.12, t * L, y(t) + 1.44, s * (BRIDGE.half + 0.2), 1, 1.2, 1); }
        if (i % 3 === 0 && i > 0 && i < 10) k.cyl('#a83a28', 0.13, 0.13, 3, t * L, y(t) - 3, s * 1.05, 8);
      }
    }
  });
}

export function pondEdge(k: Kit, r: () => number) {
  for (let i = 0; i < 62; i++) {
    const a = (i / 62) * Math.PI * 2 + r() * 0.05;
    const x = POND.x + Math.cos(a) * POND.rx * 1.02, z = POND.z + Math.sin(a) * POND.rz * 1.02;
    if (Math.abs(z - BRIDGE.z) < 2.1) continue;
    const s = 0.4 + r() * 0.55;
    k.put(new THREE.IcosahedronGeometry(s, 0), ['#9b9d98', '#858883', '#aeb0a8'][i % 3], x, -0.05 + r() * 0.1, z, r() * 3, r() * 3, 0, 1.2, 0.62, 1);
  }
  // Lá súng
  for (const [x, z, s] of [[27, 5, 0.6], [28.2, 6, 0.45], [26.4, 6.3, 0.4], [41, -14, 0.6], [42.2, -13, 0.42], [39.8, -15.2, 0.5], [30, -15, 0.5], [42, 4, 0.5]]) {
    k.cyl('#5d9a59', s, s, 0.03, x, POND.level + 0.02, z, 12);
    if (s > 0.55) { for (let i = 0; i < 6; i++) k.put(new THREE.ConeGeometry(0.09, 0.3, 4), '#f6b3c8', x + Math.cos(i) * 0.1, POND.level + 0.2, z + Math.sin(i) * 0.1, Math.sin(i) * 0.5, 0, -Math.cos(i) * 0.5); }
  }
}

export function gardenFence(k: Kit) {
  const { x0, x1, z0, z1 } = GARDEN, c = '#b08a5a';
  const run = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.55), horiz = az === bz;
    for (let i = 0; i <= n; i++) k.cyl(i % 4 ? c : '#8d6b43', 0.05, 0.05, i % 4 ? 0.72 : 0.92, ax + ((bx - ax) * i) / n, 0, az + ((bz - az) * i) / n, 6);
    for (const y of [0.25, 0.58]) k.box('#8d6b43', horiz ? L : 0.05, 0.06, horiz ? 0.05 : L, (ax + bx) / 2, y, (az + bz) / 2);
    k.block(horiz ? L : 0.2, horiz ? 0.2 : L, (ax + bx) / 2, (az + bz) / 2, 1);
  };
  const mid = (x0 + x1) / 2;
  run(x0, z1, x1, z1); run(x0, z0, x0, z1); run(x1, z0, x1, z1);
  run(x0, z0, mid - 1.6, z0); run(mid + 1.6, z0, x1, z0);
  // Cổng vườn
  k.at(mid, 0, z0, 0, () => {
    for (const s of [-1, 1]) k.box(WOOD, 0.18, 2.3, 0.18, s * 1.6);
    k.box(WOOD, 3.9, 0.16, 0.2, 0, 2.05, 0);
    k.roof(4.4, 1.2, 0.5, 2.3, { lift: 0.12, sag: 0.08, gable: null });
    k.sign(textSign({ text: 'わたしの庭', bg: '#e8d2a6', fg: '#2a211d', w: 512, h: 110, size: 0.66 }), 1.5, 0.33, 0, 1.86, -0.14, Math.PI);
  });
}

export function home(k: Kit) {
  machiya(k, { w: 10, d: 6.4, tall: false, wall: '#f4ecdc', tile: ['#5b6f8c', '#4d607c'], lanterns: '#fff0c9' });
  // Hiên engawa
  k.box(WOOD_L, 5, 0.42, 1.1, -2.2, 0, 3.75);
  k.block(5, 1.1, -2.2, 3.75, 0.8);
  k.at(3.9, 0, 4.3, 0.2, () => bicycle(k));
}

export function powerLines(k: Kit, scene: THREE.Group) {
  const poles: [number, number][] = [[3.55, 56], [3.55, 41], [3.55, 25.5], [3.55, 12.2], [3.55, -3], [3.55, -13.5]];
  const wires: number[] = [];
  poles.forEach(([x, z], i) => {
    k.cyl('#8e8a83', 0.11, 0.15, 7.6, x, 0, z, 8);
    k.box('#6d6a66', 1.7, 0.09, 0.09, x, 7.0, z); k.box('#6d6a66', 1.2, 0.09, 0.09, x, 6.4, z);
    for (const o of [-0.75, -0.1, 0.75]) k.cyl('#e9ebec', 0.05, 0.05, 0.14, x + o, 7.08, z, 6);
    if (i % 2 === 0) k.cyl('#7a7f83', 0.24, 0.24, 0.7, x + 0.38, 5.3, z, 10);
    k.colliders.push({ x0: x - 0.16, x1: x + 0.16, z0: z - 0.16, z1: z + 0.16, h: 7 });
    if (i === 0) return;
    const [px, pz] = poles[i - 1];
    for (const [o, y] of [[-0.75, 7.2], [-0.1, 7.2], [0.75, 7.2], [-0.5, 6.5], [0.5, 6.5]])
      for (let s = 0; s < 10; s++) for (const t of [s / 10, (s + 1) / 10])
        wires.push(px + (x - px) * t + o, y - Math.sin(t * Math.PI) * 0.5, pz + (z - pz) * t);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#33313a', transparent: true, opacity: 0.75 })));
}
