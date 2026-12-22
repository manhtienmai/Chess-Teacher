import * as THREE from 'three';
import { rng } from '../core/math';
import { canvasTexture, textSign, type Kit } from './kit';

/** Các đồ vật nhỏ. Mỗi hàm vẽ quanh gốc toạ độ, mặt trước hướng +Z. */
const RED = '#d8432c', DARK = '#2c2726', WOOD = '#7a5237', WOOD_D = '#523729', STONE = '#a9aaa4', STONE_D = '#8b8d89';

export function stoneLantern(k: Kit) {
  k.cyl(STONE_D, 0.42, 0.48, 0.22, 0, 0, 0, 6);
  k.cyl(STONE, 0.16, 0.2, 0.85, 0, 0.2, 0, 8);
  k.cyl(STONE_D, 0.4, 0.22, 0.2, 0, 1.05, 0, 6);
  k.lit('#ffd98a', 0.34, 0.32, 0.34, 0, 1.25, 0);
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) k.box(STONE, 0.1, 0.34, 0.1, x * 0.19, 1.24, z * 0.19);
  k.cyl(STONE_D, 0.12, 0.58, 0.28, 0, 1.57, 0, 6);
  k.ball(STONE, 0.12, 0, 1.92, 0, 1, 1.25, 1);
  k.lamp(0, 1.4, 0, 1.6);
}

export function lanternPost(k: Kit) {
  k.box(WOOD_D, 0.13, 2.5, 0.13);
  k.box(WOOD_D, 0.75, 0.1, 0.1, 0.25, 2.36, 0);
  k.boxr(WOOD_D, 0.45, 0.07, 0.07, 0.2, 2.2, 0, 0, 0, 0.7);
  k.lantern('#e6492f', 0.24, 0.52, 0.52, 1.98, 0);
}

export function vending(k: Kit, body: string, label: string) {
  k.box(body, 1.1, 1.95, 0.8);
  k.sign(canvasTexture(256, 244, (c, W, H) => {
    const g = c.createLinearGradient(0, 0, 0, H), r = rng(body.charCodeAt(2));
    g.addColorStop(0, '#dfeaf4'); g.addColorStop(1, '#aebfce'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let q = 0; q < 3; q++) {
      const y = H * (0.31 + q * 0.32), tall = H * (q ? 0.19 : 0.23);
      c.fillStyle = '#5f6f7e'; c.fillRect(0, y, W, H * 0.03);
      for (let i = 0; i < 7; i++) {
        const x = W * (0.09 + i * 0.137);
        c.fillStyle = ['#d8432c', '#2f77c4', '#f0b429', '#3f9a5f', '#8a5a3a', '#f3efe6', '#e58fae'][Math.floor(r() * 7)]; c.beginPath(); c.roundRect(x - W * 0.043, y - tall, W * 0.086, tall, W * 0.02); c.fill();
        c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x - W * 0.043, y - tall * 0.62, W * 0.086, tall * 0.26);
        c.fillStyle = body; c.fillRect(x - W * 0.03, y + H * 0.036, W * 0.06, H * 0.022);
      }
    }
  }), 0.94, 0.9, 0, 1.42, 0.405);
  k.box('#222a35', 0.6, 0.2, 0.04, -0.08, 0.26, 0.39);
  k.box('#d5dbe0', 0.14, 0.3, 0.04, 0.38, 0.6, 0.39);
  k.sign(textSign({ text: label, bg: body, fg: '#ffffff', w: 256, h: 48 }), 0.8, 0.15, -0.06, 0.78, 0.415);
  k.lamp(0, 1.35, 0.5, 2.4);
}

export function postbox(k: Kit) {
  k.cyl(DARK, 0.3, 0.32, 0.12, 0, 0, 0, 14);
  k.cyl(RED, 0.25, 0.25, 1.05, 0, 0.12, 0, 14);
  k.cyl('#c23a25', 0.31, 0.29, 0.1, 0, 1.17, 0, 14);
  k.ball(RED, 0.29, 0, 1.25, 0, 1, 0.55, 1, 2);
  k.box(DARK, 0.26, 0.05, 0.06, 0, 0.98, 0.23);
  k.sign(textSign({ text: '〒', bg: '#d8432c', fg: '#ffffff', w: 96, h: 96 }), 0.2, 0.2, 0, 0.68, 0.262);
}

export function bicycle(k: Kit) {
  const wheel = (x: number) => {
    k.put(new THREE.TorusGeometry(0.33, 0.028, 6, 20), DARK, x, 0.35, 0);
    for (let i = 0; i < 4; i++) k.boxr('#b9c0c6', 0.62, 0.012, 0.012, x, 0.35, 0, 0, 0, (i * Math.PI) / 4);
  };
  wheel(-0.52); wheel(0.52);
  const c = '#3b8f8a';
  k.rod(c, 0.025, [-0.52, 0.35, 0], [-0.12, 0.35, 0]);
  k.rod(c, 0.025, [-0.12, 0.35, 0], [-0.24, 0.85, 0]);
  k.rod(c, 0.025, [-0.52, 0.35, 0], [-0.22, 0.75, 0]);
  k.rod(c, 0.025, [-0.12, 0.35, 0], [0.34, 0.72, 0]);
  k.rod(c, 0.025, [0.52, 0.35, 0], [0.32, 0.95, 0]);
  k.box(DARK, 0.26, 0.07, 0.15, -0.25, 0.86, 0);
  k.rod('#b9c0c6', 0.018, [0.32, 0.95, -0.24], [0.32, 0.95, 0.24]);
  k.box('#c79b62', 0.28, 0.22, 0.34, 0.55, 0.78, 0);
  k.rod('#b9c0c6', 0.016, [-0.5, 0.35, 0.05], [-0.42, 0, 0.2]);
}

export function torii(k: Kit, w = 3.6, h = 3.7, t = 0.17) {
  for (const s of [-1, 1]) {
    k.cyl(DARK, t * 1.35, t * 1.4, 0.35, (s * w) / 2, 0, 0, 10);
    k.rod(RED, t * 1.05, [(s * w) / 2, 0.2, 0], [(s * w) / 2 - s * 0.1, h, 0], 10, t * 0.9);
  }
  k.box(RED, w + 0.7, t * 1.5, t * 1.1, 0, h - 0.85, 0);
  const n = 9, W = w + 1.7;
  for (let i = 0; i < n; i++) {
    const u0 = (i / n) * 2 - 1, u1 = ((i + 1) / n) * 2 - 1;
    const y = (u: number) => h + 0.28 * Math.pow(Math.abs(u), 2.6);
    const x0 = (u0 * W) / 2, x1 = (u1 * W) / 2, a = Math.atan2(y(u1) - y(u0), x1 - x0), L = Math.hypot(x1 - x0, y(u1) - y(u0)) + 0.03;
    k.boxr(RED, L, t * 1.3, t * 1.5, (x0 + x1) / 2, (y(u0) + y(u1)) / 2, 0, 0, 0, a);
    k.boxr(DARK, L, t * 0.8, t * 2.1, (x0 + x1) / 2, (y(u0) + y(u1)) / 2 + t * 1.05, 0, 0, 0, a);
  }
  k.box(DARK, t * 1.6, 0.62, t * 0.8, 0, h - 0.68, 0);
}

export function wagasa(k: Kit, x = 0, z = 0, c = '#d8432c') {
  k.cyl(WOOD, 0.045, 0.045, 2.5, x, 0, z, 6);
  const g = new THREE.ConeGeometry(1.5, 0.62, 20, 1, true);
  k.put(g, c, x, 2.42, z);
  k.put(new THREE.ConeGeometry(1.48, 0.58, 20, 1, true).scale(-1, 1, 1), '#f3d9c4', x, 2.39, z);
  k.put(new THREE.TorusGeometry(1.05, 0.03, 4, 20), '#f7f3ea', x, 2.31, z, Math.PI / 2);
  k.cyl(DARK, 0.07, 0.1, 0.16, x, 2.68, z, 8);
}

export function teaBench(k: Kit) {
  k.box('#cf3b2c', 1.8, 0.06, 0.75, 0, 0.44, 0);
  k.box('#b93325', 1.82, 0.2, 0.04, 0, 0.26, 0.38);
  k.box(WOOD_D, 1.7, 0.06, 0.65, 0, 0.38, 0);
  for (const [x, z] of [[-0.75, -0.28], [0.75, -0.28], [-0.75, 0.28], [0.75, 0.28]]) k.box(WOOD_D, 0.08, 0.4, 0.08, x, 0, z);
}

export function teaSet(k: Kit) {
  k.box(DARK, 0.46, 0.03, 0.32, 0, 0, 0);
  k.cyl('#e9e2d0', 0.06, 0.045, 0.1, -0.11, 0.03, 0.02, 10);
  k.cyl('#7fae4f', 0.05, 0.05, 0.012, -0.11, 0.12, 0.02, 10);
  for (const [i, c] of ['#f4a9bd', '#f7f3ea', '#9bbf6a'].entries()) k.ball(c, 0.042, 0.1, 0.08, -0.06 + i * 0.075, 1, 1, 1);
  k.rod('#c9a36a', 0.006, [0.1, 0.08, -0.13], [0.1, 0.08, 0.17]);
}

export function fox(k: Kit, flip = 1) {
  k.box(STONE_D, 0.9, 0.35, 1.2);
  k.box(STONE, 0.74, 0.7, 1.0, 0, 0.35, 0);
  const w = '#f2efe8';
  k.ball(w, 0.27, 0, 1.4, -0.14, 0.9, 1.15, 1);
  k.ball(w, 0.2, 0, 1.62, 0.08, 0.9, 1.3, 0.9);
  k.ball(w, 0.19, 0, 2.02, 0.17, 1, 0.95, 1);
  k.put(new THREE.ConeGeometry(0.09, 0.26, 6), w, 0, 1.98, 0.4, Math.PI / 2);
  k.ball(DARK, 0.025, 0, 1.99, 0.54, 1);
  for (const s of [-1, 1]) {
    k.put(new THREE.ConeGeometry(0.07, 0.24, 4), w, s * 0.1, 2.26, 0.12);
    k.cyl(w, 0.05, 0.06, 0.5, s * 0.09, 1.05, 0.2, 6);
    k.boxr(DARK, 0.06, 0.018, 0.02, s * 0.085, 2.05, 0.335, 0, 0, s * 0.35);
  }
  k.ball(w, 0.14, flip * 0.12, 1.45, -0.45, 0.9, 1.5, 0.9);
  k.ball(w, 0.17, flip * 0.16, 1.85, -0.5, 0.9, 1.6, 0.9);
  k.boxr(RED, 0.34, 0.24, 0.05, 0, 1.68, 0.27, 0.2);
  k.put(new THREE.TorusGeometry(0.17, 0.035, 5, 12), RED, 0, 1.79, 0.12, Math.PI / 2 - 0.25);
}

export function jizo(k: Kit, s = 1) {
  k.at(0, 0, 0, 0, () => {
    k.cyl(STONE_D, 0.36, 0.42, 0.22, 0, 0, 0, 10);
    k.cyl(STONE, 0.18, 0.3, 0.68, 0, 0.22, 0, 12);
    k.ball(STONE, 0.24, 0, 1.08, 0, 1, 1.05, 1, 2);
    k.put(new THREE.CylinderGeometry(0.21, 0.35, 0.3, 14, 1, true), RED, 0, 0.75, 0.02);
    k.ball(RED, 0.26, 0, 1.2, -0.02, 1, 0.72, 1, 2);
    for (const e of [-1, 1]) k.boxr(DARK, 0.065, 0.013, 0.02, e * 0.085, 1.07, 0.235, 0, 0, e * -0.2);
    k.box('#6f716e', 0.05, 0.014, 0.02, 0, 0.985, 0.228);
  }, s);
}

export function kakashi(k: Kit) {
  k.cyl(WOOD, 0.045, 0.05, 1.9, 0, 0, 0, 6);
  k.rod(WOOD, 0.04, [-0.85, 1.35, 0], [0.85, 1.35, 0]);
  k.cyl('#35568f', 0.24, 0.36, 0.75, 0, 0.72, 0, 8);
  k.box('#35568f', 1.35, 0.24, 0.2, 0, 1.22, 0);
  k.box('#e3b34a', 0.5, 0.1, 0.42, 0, 0.98, 0);
  k.ball('#efe0c2', 0.22, 0, 1.68, 0, 1, 1.05, 1, 2);
  k.put(new THREE.ConeGeometry(0.48, 0.3, 14), '#c9a357', 0, 1.95, 0);
  k.sign(textSign({ text: 'へのへの', bg: null, fg: '#3a2c24', w: 256, h: 96, font: 'body' }), 0.34, 0.13, 0, 1.68, 0.225);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.boxr('#d9b45f', 0.24, 0.025, 0.025, s * 0.88, 1.35 + (i - 1) * 0.05, 0, 0, 0, (i - 1) * 0.35 * s);
}

export function emaRack(k: Kit) {
  for (const s of [-1, 1]) k.box(WOOD_D, 0.12, 1.75, 0.12, s * 1.1);
  k.box(WOOD_D, 2.3, 0.08, 0.08, 0, 0.8, 0); k.box(WOOD_D, 2.3, 0.08, 0.08, 0, 1.35, 0);
  k.roof(2.9, 0.95, 0.38, 1.72, { lift: 0.06, sag: 0.05, gable: null, a: '#6e4b38', b: '#5e3f30' });
  const marks = [RED, '#35568f', '#3f7d56', '#d79a2b'];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
    const x = -0.86 + i * 0.345, y = 0.52 + r * 0.55, tilt = Math.sin(i * 9 + r * 5) * 0.09;
    k.boxr('#e0b77c', 0.28, 0.19, 0.025, x, y + 0.09, 0.06, 0, 0, tilt);
    k.boxr('#c99d62', 0.3, 0.04, 0.03, x, y + 0.2, 0.06, 0, 0, tilt);
    k.ball(marks[(i + r) % 4], 0.045, x, y + 0.09, 0.075, 1, 1, 0.3);
  }
}

export function temizuya(k: Kit) {
  for (const [x, z] of [[-1.3, -0.9], [1.3, -0.9], [-1.3, 0.9], [1.3, 0.9]]) k.box(WOOD_D, 0.16, 2.2, 0.16, x, 0, z);
  k.roof(3.7, 2.9, 0.95, 2.2, { lift: 0.2, sag: 0.15, a: '#5c6b62', b: '#4e5c54' });
  k.box(STONE_D, 1.9, 0.7, 0.95); k.box('#7cc0cf', 1.6, 0.04, 0.66, 0, 0.69, 0);
  k.rod('#8fae57', 0.05, [-0.9, 1.15, -0.1], [-0.2, 0.98, 0]);
  k.rod('#bfe5ee', 0.025, [-0.2, 0.96, 0], [-0.17, 0.72, 0.02]);
  for (const x of [0.1, 0.45]) { k.rod('#c79b62', 0.02, [x, 0.8, 0.45], [x, 0.8, -0.35]); k.cyl('#c79b62', 0.075, 0.07, 0.1, x, 0.76, -0.35, 8); }
}

export function picnic(k: Kit) {
  k.box('#3f7fb8', 3.4, 0.04, 2.6, 0, 0.02, 0);
  k.box('#5d99cd', 3.4, 0.045, 0.3, 0, 0.02, 0); k.box('#5d99cd', 0.3, 0.046, 2.6, 0, 0.02, 0);
  k.at(-0.6, 0.06, 0.2, 0.3, () => {
    k.box('#1f1c22', 0.62, 0.16, 0.62); k.box(RED, 0.54, 0.02, 0.54, 0, 0.15, 0);
    for (let i = 0; i < 9; i++) k.ball(['#f6f2e6', '#f19a7b', '#8fb655'][i % 3], 0.075, -0.17 + (i % 3) * 0.17, 0.2, -0.17 + Math.floor(i / 3) * 0.17, 1, 0.7, 1);
  });
  k.at(0.75, 0.06, -0.4, 0, () => teaSet(k), 1.5);
}

export function cat(k: Kit, a = '#f1ece3', b = '#d98a4b') {
  k.ball(a, 0.19, 0, 0.2, -0.05, 0.95, 1.1, 1.15, 2);
  k.ball(b, 0.15, 0.03, 0.31, -0.13, 1, 0.8, 1, 2);
  k.ball(a, 0.145, 0, 0.47, 0.1, 1.08, 0.95, 0.98, 2);
  k.ball(b, 0.09, 0.06, 0.55, 0.08, 1, 0.8, 1, 2);
  for (const s of [-1, 1]) {
    k.put(new THREE.ConeGeometry(0.05, 0.11, 4), s > 0 ? b : a, s * 0.08, 0.62, 0.09);
    k.ball(a, 0.05, s * 0.075, 0.05, 0.14, 0.9, 1, 1.4);
    k.ball(DARK, 0.018, s * 0.055, 0.49, 0.235, 0.9, 1.3, 0.6);
  }
  k.ball('#e88f8f', 0.013, 0, 0.455, 0.247);
  k.rod(b, 0.035, [0, 0.08, -0.24], [0.2, 0.09, -0.28], 6); k.rod(b, 0.035, [0.2, 0.09, -0.28], [0.27, 0.12, -0.08], 6, 0.025);
}

// ——— Đồ trang trí vườn ———
export function bonsai(k: Kit) {
  k.box(WOOD_D, 0.95, 0.06, 0.6, 0, 0.42, 0);
  for (const s of [-1, 1]) k.box(WOOD_D, 0.08, 0.42, 0.5, s * 0.36);
  k.box('#3a6f86', 0.66, 0.16, 0.42, 0, 0.48, 0); k.box('#5b4634', 0.58, 0.02, 0.34, 0, 0.63, 0);
  k.rod('#6a4a3a', 0.06, [-0.05, 0.62, 0], [0.12, 0.86, 0]); k.rod('#6a4a3a', 0.05, [0.12, 0.85, 0], [-0.08, 1.12, 0], 6, 0.03);
  k.rod('#6a4a3a', 0.03, [0.1, 0.86, 0], [0.36, 0.95, 0.03]);
  for (const [x, y, z, r] of [[-0.1, 1.22, 0, 0.25], [0.38, 1.02, 0.03, 0.18], [-0.28, 1.04, 0.02, 0.17]]) { k.ball('#4a7d50', r, x, y, z, 1.25, 0.55, 1); k.ball('#5f9560', r * 0.75, x, y + r * 0.25, z, 1.15, 0.5, 0.9); }
}

export function daruma(k: Kit) {
  k.ball(RED, 0.42, 0, 0.4, 0, 1, 0.95, 0.95, 2);
  k.ball('#f4e6cf', 0.27, 0, 0.5, 0.2, 1, 0.8, 0.85, 2);
  for (const s of [-1, 1]) {
    k.ball('#ffffff', 0.085, s * 0.11, 0.54, 0.4, 1, 1, 0.5, 2);
    k.boxr(DARK, 0.16, 0.04, 0.04, s * 0.12, 0.655, 0.385, 0, 0, s * 0.35);
    k.boxr('#e9b43c', 0.03, 0.22, 0.03, s * 0.2, 0.17, 0.33, 0.25, 0, s * 0.3);
  }
  k.ball(DARK, 0.04, -0.11, 0.54, 0.442);
  k.boxr(DARK, 0.18, 0.035, 0.03, 0, 0.39, 0.425);
  k.box('#e9b43c', 0.05, 0.22, 0.03, 0, 0.07, 0.35);
}

export function manekineko(k: Kit) {
  k.box('#b93325', 0.8, 0.14, 0.62);
  k.at(0, 0.14, 0, 0, () => {
    const w = '#fbf8f1';
    k.ball(w, 0.32, 0, 0.32, 0, 1, 1.08, 0.88, 2); k.ball(w, 0.27, 0, 0.8, 0.02, 1.1, 0.92, 0.95, 2);
    for (const s of [-1, 1]) {
      k.put(new THREE.ConeGeometry(0.1, 0.2, 4), w, s * 0.17, 1.07, 0.02); k.put(new THREE.ConeGeometry(0.055, 0.11, 4), RED, s * 0.17, 1.06, 0.065);
      k.boxr(DARK, 0.1, 0.022, 0.02, s * 0.1, 0.84, 0.265, 0, 0, s * -0.25); k.ball(w, 0.1, s * 0.18, 0.08, 0.22, 1, 0.8, 1.3);
    }
    k.ball('#e88f8f', 0.022, 0, 0.78, 0.28);
    k.rod(w, 0.085, [0.27, 0.45, 0.06], [0.36, 0.86, 0.1]); k.ball(w, 0.1, 0.36, 0.92, 0.1);
    k.put(new THREE.TorusGeometry(0.2, 0.03, 5, 14), RED, 0, 0.6, 0.03, Math.PI / 2); k.ball('#e9b43c', 0.055, 0, 0.57, 0.24);
    k.ball('#e9b43c', 0.14, -0.08, 0.3, 0.27, 1, 1.35, 0.35, 2);
  });
}

export function koinobori(k: Kit) {
  k.cyl('#dcd6c8', 0.05, 0.07, 5.2, 0, 0, 0, 8);
  k.ball('#e9b43c', 0.13, 0, 5.3, 0);
  [['#2b2f3d', 1.9, 4.6], ['#d8432c', 1.6, 3.75], ['#3c86c4', 1.3, 3.0]].forEach(([c, L, y]) => {
    const len = L as number, yy = y as number, r = len * 0.15;
    k.put(new THREE.CylinderGeometry(r * 0.75, r, len, 9), c as string, len / 2 + 0.12, yy - 0.07, 0, 0, 0, Math.PI / 2 - 0.09);
    k.put(new THREE.TorusGeometry(r, 0.02, 4, 12), '#f7f3ea', 0.13, yy, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) { k.ball('#ffffff', r * 0.42, 0.42, yy + r * 0.3, s * r * 0.75, 1, 1, 0.5); k.ball(DARK, r * 0.2, 0.42, yy + r * 0.3, s * r * 0.95, 1, 1, 0.5); }
    for (let i = 0; i < 3; i++) k.put(new THREE.TorusGeometry(r * (0.95 - i * 0.05), 0.014, 4, 12), '#f7f3ea', 0.75 + i * len * 0.19, yy - 0.04 - i * 0.03, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) k.boxr(c as string, len * 0.22, r * 0.9, 0.02, len + 0.26, yy - 0.14 + s * r * 0.4, 0, 0, 0, s * 0.45);
  });
}

export function pottedSakura(k: Kit) {
  k.cyl('#5b4140', 0.09, 0.17, 1.5, 0, 0, 0, 7);
  k.rod('#5b4140', 0.07, [0, 1.35, 0], [0.7, 2.1, 0.1], 6, 0.04); k.rod('#5b4140', 0.07, [0, 1.35, 0], [-0.65, 2.15, -0.1], 6, 0.04);
  const pinks = ['#ffd0dc', '#fbb9cc', '#ffdfe7'];
  [[0, 2.5, 0, 0.75], [0.75, 2.2, 0.15, 0.55], [-0.72, 2.25, -0.1, 0.58], [0.1, 2.2, 0.6, 0.5], [-0.05, 2.25, -0.62, 0.5], [0.3, 2.85, 0.1, 0.42]].forEach(([x, y, z, r], i) => k.ball(pinks[i % 3], r, x, y, z, 1, 0.8, 1, 1));
}
