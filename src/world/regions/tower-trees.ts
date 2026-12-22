import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../core/math';
import { canvasTexture, shared } from '../kit';
import { V, crown, windy, type Blob } from '../nature';
import type { Sky } from '../sky';

/** Cây xanh của công viên Shiba: long não, bạch quả, phong, thông. */

// ——— Ảnh lá ———
const cache = new Map<string, THREE.Texture>();
const picture = (key: string, draw: (c: CanvasRenderingContext2D, s: number) => void) => {
  let t = cache.get(key);
  if (!t) { t = canvasTexture(256, 256, (c, s) => draw(c, s), '', true); t.userData.shared = true; cache.set(key, t); }
  return t;
};
/** Chùm lá nhỏ hình bầu dục nhọn: lớp sau sẫm, lớp trước sáng. */
export const leafy = () => picture('la', (c, S) => {
  const r = rng(17);
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 62; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * (0.43 - layer * 0.03) * (0.8 + 0.2 * Math.sin(a * 4 + 1)), L = 15 + r() * 8, v = Math.round([150, 198, 246][layer] * (0.93 + r() * 0.1));
    c.save(); c.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d); c.rotate(a + (r() - 0.5) * 2.2); c.fillStyle = `rgb(${v},${Math.min(255, v + 4)},${Math.round(v * 0.93)})`;
    c.beginPath(); c.moveTo(-L * 0.6, 0); c.quadraticCurveTo(0, -L * 0.52, L * 0.72, 0); c.quadraticCurveTo(0, L * 0.52, -L * 0.6, 0); c.fill();
    c.strokeStyle = `rgba(60,70,50,${0.1 + layer * 0.06})`; c.lineWidth = 1; c.beginPath(); c.moveTo(-L * 0.5, 0); c.lineTo(L * 0.6, 0); c.stroke(); c.restore();
  }
});
/** Lá phong bảy thuỳ nhọn. */
export const palmate = () => picture('phong', (c, S) => {
  const r = rng(23);
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 34; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * 0.4, L = 21 + r() * 8, v = Math.round([158, 204, 248][layer] * (0.94 + r() * 0.08));
    c.save(); c.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d); c.rotate(r() * 6.28); c.fillStyle = `rgb(${v},${v},${Math.round(v * 0.95)})`; c.beginPath();
    for (let j = 0; j < 7; j++) { const t = ((j - 3) / 3) * 2.05, k = L * (1 - Math.abs(j - 3) * 0.13), q = 0.17; c.lineTo(Math.sin(t - q) * L * 0.33, -Math.cos(t - q) * L * 0.33); c.lineTo(Math.sin(t) * k, -Math.cos(t) * k); c.lineTo(Math.sin(t + q) * L * 0.33, -Math.cos(t + q) * L * 0.33); }
    c.lineTo(0, L * 0.12); c.fill(); c.restore();
  }
});
/** Lá kim: những chùm toả tròn như pháo hoa. */
export const needles = () => picture('thong', (c, S) => {
  const r = rng(31);
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 30; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * 0.39, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, v = Math.round([140, 192, 244][layer] * (0.94 + r() * 0.08)); c.strokeStyle = `rgb(${v},${v},${Math.round(v * 0.92)})`; c.lineWidth = 2.6; c.lineCap = 'round';
    for (let j = 0; j < 15; j++) { const t = (j / 15) * 6.283 + r() * 0.3, L = 17 + r() * 8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(t) * L, y + Math.sin(t) * L); c.stroke(); }
  }
});
/** Lá xanh; chạng vạng giữ màu lục mát thay vì ngả nâu. `lit`: đèn đá, đèn vườn hắt ấm lên bụng tán về đêm. */
export function foliage(map: THREE.Texture, sway: number, sky: Sky, lit = 0) {
  const m = windy(new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide }), { sway, fade: true }), base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => `${key}:la:${lit}`;
  m.onBeforeCompile = (s, r) => {
    base(s, r); s.uniforms.uGlow = shared.glow; s.uniforms.uNightK = sky.colors.night;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLow=1.-smoothstep(1.6,5.2,position.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLow; uniform float uGlow,uNightK;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float leafy=smoothstep(.0,.10,diffuseColor.g-diffuseColor.r), dk=uGlow*(1.-uNightK)*leafy; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(diffuseColor.r*.62,diffuseColor.g*1.08,diffuseColor.b*1.35+diffuseColor.g*.13),dk); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.30)*uGlow*uGlow*(${lit.toFixed(2)}*(.12+.88*vLow));`);
  };
  return m;
}

// ——— Thân cành ———
/** Ống cong liền khối dọc các điểm; `flare` xoè ở gốc. */
function bough(parts: THREE.BufferGeometry[], pts: THREE.Vector3[], r0: number, r1: number, seg: number, color: string, tip = color, flare = 0) {
  const last = pts.length - 1, pos: number[] = [], col: number[] = [], a = new THREE.Color(color), b = new THREE.Color(tip), c = new THREE.Color(), t = V(0, 0, 0), u = V(0, 0, 0), w = V(0, 0, 0);
  const rings = pts.map((p, i) => {
    t.subVectors(pts[Math.min(last, i + 1)], pts[Math.max(0, i - 1)]).normalize(); if (i) u.addScaledVector(t, -u.dot(t)).normalize(); else u.set(1, 0.02, 0.03).cross(t).normalize(); w.crossVectors(t, u);
    const k = i / last, R = r0 + (r1 - r0) * k + flare * (1 - k) ** 5;
    return Array.from({ length: seg }, (_, j) => { const q = (j / seg) * 6.2832, bump = 1 + (flare ? 0.28 * (1 - k) ** 4 * Math.cos(q * 5) : 0); return p.clone().addScaledVector(u, Math.cos(q) * R * bump).addScaledVector(w, Math.sin(q) * R * bump); });
  });
  for (let i = 0; i < last; i++) for (let j = 0; j < seg; j++) { const n = (j + 1) % seg; for (const v of [rings[i][j], rings[i][n], rings[i + 1][n], rings[i][j], rings[i + 1][n], rings[i + 1][j]]) { pos.push(v.x, v.y, v.z); c.copy(a).lerp(b, i / last).toArray(col, col.length); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); parts.push(g);
}
const arc = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: number) => new THREE.QuadraticBezierCurve3(a, b, c).getPoints(n);
const dot = (p: THREE.Vector3, r: number, dy = 0): Blob => ({ x: p.x, y: p.y + dy, z: p.z, r });

export type Tree = { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry };
/** Long não: gốc xoè rễ, chẻ năm cành lớn, tán tròn xếp cụm có khe trời. Cao khoảng 8 m khi s = 1. */
export function camphor(seed: number, far: boolean): Tree {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [], K = '#5d4c3f', T = '#77604c', fork = V((r() - 0.5) * 0.5, 2.1, (r() - 0.5) * 0.5), n = far ? 4 : 5, turn = r() * 6;
  bough(wood, [V(0, -0.5, 0), ...arc(V(0, 0, 0), V((r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5), fork, far ? 2 : 5)], 0.36, 0.3, far ? 6 : 10, K, K, far ? 0.16 : 0.34);
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * 6.283 + (r() - 0.5) * 0.5, L = 2 + r() * 0.9, end = V(fork.x + Math.cos(a) * L, 4.7 + r() * 1.5, fork.z + Math.sin(a) * L), main = arc(fork.clone().add(V(0, -0.35, 0)), V(fork.x + Math.cos(a) * L * 0.42, 4 + r() * 0.6, fork.z + Math.sin(a) * L * 0.42), end, far ? 2 : 5);
    bough(wood, main, 0.2, 0.055, far ? 3 : 6, K, T); blobs.push(dot(end, 1.18 + r() * 0.35, 0.35), dot(main[Math.floor(main.length * 0.6)], 0.85, 1));
    if (far) continue;
    for (const e of [-1, 1]) { const b = a + e * (0.6 + r() * 0.3), q = V(main[3].x + Math.cos(b) * 1.25, main[3].y + 0.5 + r() * 0.9, main[3].z + Math.sin(b) * 1.25); bough(wood, [main[2], main[3].clone().lerp(q, 0.5).add(V(0, 0.15, 0)), q], 0.075, 0.03, 4, K, T); blobs.push(dot(q, 0.82 + r() * 0.2, 0.1)); }
  }
  const top = V((r() - 0.5) * 0.8, 6.6, (r() - 0.5) * 0.8); bough(wood, arc(fork.clone().add(V(0, -0.3, 0)), V(0.3, 4.4, -0.2), top, far ? 2 : 4), 0.19, 0.05, far ? 3 : 6, K, T);
  blobs.push(dot(top, 1.35, 0.3), dot(top, 0.95, -0.9)); if (!far) blobs.push(dot(top.clone().add(V(0.95, -0.25, 0.5)), 0.9), dot(top.clone().add(V(-0.85, -0.35, -0.6)), 0.95));
  return { wood: mergeGeometries(wood)!, leaf: far ? crown(blobs, 118, 0.82, seed + 3, 0.86) : crown(blobs, 430, 0.47, seed + 3, 0.84) };
}
/** Bạch quả non: thân thẳng, cành chếch lên, tán hình tháp xanh vàng. Cao khoảng 9 m khi s = 1. */
export function ginkgo(seed: number, far: boolean): Tree {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [], K = '#7a6a58', n = far ? 6 : 11;
  bough(wood, far ? [V(0, -0.4, 0), V(0, 8.4, 0)] : [V(0, -0.4, 0), V(0, 0, 0), V(0.05, 0.6, 0), V(0.08, 3, 0.04), V(0, 6, 0), V(0.04, 8.6, 0)], 0.27, 0.05, far ? 4 : 8, K, K, far ? 0.04 : 0.2);
  for (let i = 0; i < n; i++) { const t = i / (n - 1), a = i * 2.4 + r() * 0.5, L = (1.75 - t * 1.25) * (0.85 + r() * 0.25), y = 2.3 + t * 4.9, q = V(Math.cos(a) * L, y + 0.75 + L * 0.35, Math.sin(a) * L); if (!far) bough(wood, [V(0, y, 0), V(q.x * 0.55, y + 0.28, q.z * 0.55), q], 0.075, 0.025, 4, K); blobs.push(dot(q, 0.92 - t * 0.35, 0.1), dot(q.clone().multiply(V(0.35, 1, 0.35)), 0.8 - t * 0.3, 0.45)); }
  blobs.push({ x: 0, y: 8.7, z: 0, r: 0.55 });
  return { wood: mergeGeometries(wood)!, leaf: far ? crown(blobs, 96, 0.72, seed + 5, 1.05) : crown(blobs, 360, 0.4, seed + 5, 1.05) };
}
/** Phong Nhật: chẻ thấp, tán xoè thành từng tầng phẳng như mây. Cao khoảng 4.6 m khi s = 1. */
export function maple(seed: number): Tree {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [], K = '#5a4a45', fork = V(0.15, 0.95, 0), n = 6, turn = r() * 6;
  bough(wood, [V(0, -0.5, 0), ...arc(V(0, 0, 0), V(-0.15, 0.5, 0.1), fork, 4)], 0.17, 0.14, 8, K, K, 0.16);
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * 6.283 + (r() - 0.5) * 0.5, L = 1.5 + r() * 1.15, end = V(fork.x + Math.cos(a) * L, 2.35 + (i % 3) * 0.72 + r() * 0.25, fork.z + Math.sin(a) * L), main = arc(fork.clone().add(V(0, -0.12, 0)), V(fork.x + Math.cos(a) * L * 0.35, end.y - 0.15, fork.z + Math.sin(a) * L * 0.35), end, 5);
    bough(wood, main, 0.085, 0.022, 5, K); blobs.push(dot(end, 0.92), dot(main[3], 0.72, 0.12));
    for (const e of [-1, 1]) { const b = a + e * 0.75, q = V(end.x + Math.cos(b) * 0.72, end.y + 0.05, end.z + Math.sin(b) * 0.72); bough(wood, [main[4], q], 0.03, 0.014, 3, K); blobs.push(dot(q, 0.62)); }
  }
  blobs.push({ x: 0.1, y: 4.15, z: 0.1, r: 0.95 }, { x: -0.5, y: 3.9, z: -0.4, r: 0.7 });
  return { wood: mergeGeometries(wood)!, leaf: crown(blobs, 380, 0.34, seed + 7, 0.3) };
}

/** Thông vườn: thân uốn khúc, cành xoè ngang, lá tỉa thành từng tầng mây. Cao khoảng 5 m khi s = 1. */
export function pine(seed: number): Tree {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [], K = '#6b4d3c', spine = [V(0, -0.4, 0), V(0.05, 0, 0), V(0.42, 0.8, 0.05), V(0.5, 1.6, 0.1), V(0.1, 2.5, 0.25), V(-0.15, 3.2, 0.12), V(0.22, 4.1, -0.05), V(0.35, 4.6, 0)];
  bough(wood, spine, 0.24, 0.05, 8, K, K, 0.14);
  ([[3, 0.2, 1.75], [3, 3.5, 1.25], [4, 2.6, 1.7], [4, 5.2, 1.3], [5, 0.9, 1.35], [5, 3.9, 1.1], [6, 2.0, 0.85]] as const).forEach(([i, a, L]) => { const p = spine[i], q = V(p.x + Math.cos(a) * L, p.y + 0.28 + r() * 0.2, p.z + Math.sin(a) * L); bough(wood, [p, p.clone().lerp(q, 0.5).add(V(0, -0.06, 0)), q], 0.085, 0.025, 5, K); blobs.push(dot(q, 0.72, 0.12), dot(p.clone().lerp(q, 0.62), 0.55, 0.2)); for (const e of [-0.6, 0.6]) blobs.push(dot(V(q.x + Math.cos(a + e * 1.6) * 0.42, q.y, q.z + Math.sin(a + e * 1.6) * 0.42), 0.46, 0.1)); });
  blobs.push(dot(spine[7], 0.8, 0.12), dot(spine[7].clone().add(V(-0.5, -0.12, 0.3)), 0.52));
  return { wood: mergeGeometries(wood)!, leaf: crown(blobs, 330, 0.3, seed + 9, 0.34) };
}

export const TINTS = { camphor: ['#7fb255', '#6fa350', '#93c05f', '#639650', '#a0c866'], ginkgo: ['#a4cc58', '#b5d566', '#97c252'], maple: ['#a9d468', '#94c75c', '#bcdc78', '#c8503c'], pine: ['#4f8f63', '#458259', '#5c9a68'] };

// ——— Tán nhìn từ đài quan sát ———
/** Từ độ cao 150 m, mỗi thẻ lá nhỏ hơn vài điểm ảnh nên bị lọc mất, cây chỉ còn trơ cành. Dựng tán khối từ chính các thẻ lá ấy: cứ vài thẻ một búi tròn. */
export function puffs(leaf: THREE.BufferGeometry, balls = 26, grow = 1): THREE.BufferGeometry {
  const P = leaf.attributes.position, N = leaf.attributes.normal, C = leaf.attributes.color, cards = P.count / 6, pos: number[] = [], nor: number[] = [], col: number[] = [], c = V(0, 0, 0), n = V(0, 0, 0), v = V(0, 0, 0), q = V(0, 0, 0);
  leaf.computeBoundingBox(); const b = leaf.boundingBox!, mid = b.getCenter(V(0, 0, 0)), R = Math.min(1.28, (b.max.x - b.min.x) * 0.17) * grow, ball = new THREE.IcosahedronGeometry(R, 0).attributes.position;
  for (let i = 0; i < balls; i++) {
    const k = Math.floor(((i + 0.5) / balls) * cards) * 6; c.set(0, 0, 0); for (let j = 0; j < 6; j++) c.add(v.fromBufferAttribute(P, k + j)); c.divideScalar(6);
    n.set(N.getX(k) / 0.75, (N.getY(k) - 0.75) / 0.7, N.getZ(k) / 0.75); c.addScaledVector(n, -R * 0.5);
    for (let j = 0; j < ball.count; j++) {
      v.fromBufferAttribute(ball, j); q.copy(v).multiplyScalar(0.8 / R); v.add(c); pos.push(v.x, v.y, v.z);
      q.add(n.copy(v).sub(mid).multiplyScalar(0.42)); q.y += 0.55; q.normalize(); nor.push(q.x, q.y, q.z);
      const s = 0.72 + 0.26 * ((v.y - b.min.y) / (b.max.y - b.min.y)); col.push(C.getX(k) * s, C.getY(k) * s, C.getZ(k) * s);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
