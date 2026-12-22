import * as THREE from 'three';
import { noise2 } from '../../core/math';
import type { Kit } from '../kit';

export const STONE = ['#8f8b80', '#a29c8f', '#7f7c73', '#98927f'], MOSS = new THREE.Color('#728f47');
/** Mười hai dáng đá dựng sẵn cho mỗi độ mịn: vị trí đỉnh đã đẩy lệch, dùng lại với cỡ, góc xoay và màu khác nhau. */
const shapes = new Map<number, Float32Array>();
function shape(seed: number, detail: number): Float32Array {
  const key = (seed % 12) * 3 + detail, old = shapes.get(key); if (old) return old;
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position.array as Float32Array, k = seed % 12;
  for (let i = 0; i < P.length; i += 3) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]], n = 0.74 + 0.5 * noise2(x * 1.7 + k * 3.1 + y, z * 1.7 + k * 1.7 - y * 1.3); P[i] = x * n * 1.12; P[i + 1] = y * n; P[i + 2] = z * n; }
  shapes.set(key, P); return P;
}
/** Tảng đá tự nhiên: mặt gồ ghề, phía trên phủ rêu. `moss` 0..1. */
export function boulder(k: Kit, x: number, y: number, z: number, s: number, seed: number, o: { flat?: number; moss?: number; color?: string } = {}) {
  const { flat = 0.72, moss = 0.6, color = STONE[seed % 4] } = o, P = shape(seed, s > 1.1 ? 2 : 1), pos = new Float32Array(P), col = new Float32Array(P.length), c = new THREE.Color(color), q = new THREE.Color();
  for (let i = 0; i < pos.length; i += 9) {
    for (let j = 1; j < 9; j += 3) pos[i + j] *= flat;
    const ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const up = ny / (Math.hypot(nx, ny, nz) || 1); q.copy(c).multiplyScalar(0.88 + 0.16 * (((i * 7 + seed * 13) % 17) / 17)).lerp(MOSS, Math.min(0.92, moss * Math.max(0, up - 0.35) * 1.5)); for (let j = 0; j < 9; j += 3) q.toArray(col, i + j);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  k.put(g, null, x, y, z, 0, seed * 1.9, 0, s, s, s);
}

/** Ghế gỗ công viên, mặt ngồi hướng +Z. */
export function bench(k: Kit) {
  for (const z of [-0.14, 0.02, 0.18]) k.box('#a67a52', 1.8, 0.05, 0.13, 0, 0.42, z); for (const y of [0.62, 0.8]) k.boxr('#a67a52', 1.8, 0.12, 0.04, 0, y, -0.27, -0.14);
  for (const e of [-0.72, 0.72]) { k.box('#474c50', 0.07, 0.42, 0.44, e, 0, 0); k.boxr('#474c50', 0.06, 0.5, 0.05, e, 0.66, -0.29, -0.14); } k.block(1.9, 0.6, 0, -0.02, 0.8);
}
