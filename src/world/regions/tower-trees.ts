import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../core/math';
import { canvasTexture, shared, solidMaterial } from '../kit';
import { V, crown, windy, type Blob, type Flora, type TreeSpot } from '../nature';
import type { Sky } from '../sky';

/** Cây xanh của công viên Shiba: long não, bạch quả, phong, thông; và hàng rào cắt vuông. */

// ——— Ảnh lá ———
const cache = new Map<string, THREE.Texture>();
const picture = (key: string, draw: (c: CanvasRenderingContext2D, s: number) => void) => {
  let t = cache.get(key);
  if (!t) { t = canvasTexture(256, 256, (c, s) => draw(c, s)); t.userData.shared = true; cache.set(key, t); }
  return t;
};
/** Chùm lá nhỏ hình bầu dục nhọn: lớp sau sẫm, lớp trước sáng. */
const leafy = () => picture('la', (c, S) => {
  const r = rng(17);
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 62; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * (0.43 - layer * 0.03) * (0.8 + 0.2 * Math.sin(a * 4 + 1)), L = 15 + r() * 8, v = Math.round([150, 198, 246][layer] * (0.93 + r() * 0.1));
    c.save(); c.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d); c.rotate(a + (r() - 0.5) * 2.2); c.fillStyle = `rgb(${v},${Math.min(255, v + 4)},${Math.round(v * 0.93)})`;
    c.beginPath(); c.moveTo(-L * 0.6, 0); c.quadraticCurveTo(0, -L * 0.52, L * 0.72, 0); c.quadraticCurveTo(0, L * 0.52, -L * 0.6, 0); c.fill();
    c.strokeStyle = `rgba(60,70,50,${0.1 + layer * 0.06})`; c.lineWidth = 1; c.beginPath(); c.moveTo(-L * 0.5, 0); c.lineTo(L * 0.6, 0); c.stroke(); c.restore();
  }
});
/** Lá phong bảy thuỳ nhọn. */
const palmate = () => picture('phong', (c, S) => {
  const r = rng(23);
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 34; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * 0.4, L = 21 + r() * 8, v = Math.round([158, 204, 248][layer] * (0.94 + r() * 0.08));
    c.save(); c.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d); c.rotate(r() * 6.28); c.fillStyle = `rgb(${v},${v},${Math.round(v * 0.95)})`; c.beginPath();
    for (let j = 0; j < 7; j++) { const t = ((j - 3) / 3) * 2.05, k = L * (1 - Math.abs(j - 3) * 0.13), q = 0.17; c.lineTo(Math.sin(t - q) * L * 0.33, -Math.cos(t - q) * L * 0.33); c.lineTo(Math.sin(t) * k, -Math.cos(t) * k); c.lineTo(Math.sin(t + q) * L * 0.33, -Math.cos(t + q) * L * 0.33); }
    c.lineTo(0, L * 0.12); c.fill(); c.restore();
  }
});
/** Lá kim: những chùm toả tròn như pháo hoa. */
const needles = () => picture('thong', (c, S) => {
  const r = rng(31);
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 30; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * 0.39, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, v = Math.round([140, 192, 244][layer] * (0.94 + r() * 0.08)); c.strokeStyle = `rgb(${v},${v},${Math.round(v * 0.92)})`; c.lineWidth = 2.6; c.lineCap = 'round';
    for (let j = 0; j < 15; j++) { const t = (j / 15) * 6.283 + r() * 0.3, L = 17 + r() * 8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(t) * L, y + Math.sin(t) * L); c.stroke(); }
  }
});
/** Lá xanh; chạng vạng giữ màu lục mát thay vì ngả nâu. `lit`: đèn đá, đèn vườn hắt ấm lên bụng tán về đêm. */
function foliage(map: THREE.Texture, sway: number, sky: Sky, lit = 0) {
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

type Tree = { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry };
/** Long não: gốc xoè rễ, chẻ năm cành lớn, tán tròn xếp cụm có khe trời. Cao khoảng 8 m khi s = 1. */
function camphor(seed: number, far: boolean): Tree {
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
function ginkgo(seed: number, far: boolean): Tree {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [], K = '#7a6a58', n = far ? 6 : 11;
  bough(wood, far ? [V(0, -0.4, 0), V(0, 8.4, 0)] : [V(0, -0.4, 0), V(0, 0, 0), V(0.05, 0.6, 0), V(0.08, 3, 0.04), V(0, 6, 0), V(0.04, 8.6, 0)], 0.27, 0.05, far ? 4 : 8, K, K, far ? 0.04 : 0.2);
  for (let i = 0; i < n; i++) { const t = i / (n - 1), a = i * 2.4 + r() * 0.5, L = (1.75 - t * 1.25) * (0.85 + r() * 0.25), y = 2.3 + t * 4.9, q = V(Math.cos(a) * L, y + 0.75 + L * 0.35, Math.sin(a) * L); if (!far) bough(wood, [V(0, y, 0), V(q.x * 0.55, y + 0.28, q.z * 0.55), q], 0.075, 0.025, 4, K); blobs.push(dot(q, 0.92 - t * 0.35, 0.1), dot(q.clone().multiply(V(0.35, 1, 0.35)), 0.8 - t * 0.3, 0.45)); }
  blobs.push({ x: 0, y: 8.7, z: 0, r: 0.55 });
  return { wood: mergeGeometries(wood)!, leaf: far ? crown(blobs, 96, 0.72, seed + 5, 1.05) : crown(blobs, 360, 0.4, seed + 5, 1.05) };
}
/** Phong Nhật: chẻ thấp, tán xoè thành từng tầng phẳng như mây. Cao khoảng 4.6 m khi s = 1. */
function maple(seed: number): Tree {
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
function pine(seed: number): Tree {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [], K = '#6b4d3c', spine = [V(0, -0.4, 0), V(0.05, 0, 0), V(0.42, 0.8, 0.05), V(0.5, 1.6, 0.1), V(0.1, 2.5, 0.25), V(-0.15, 3.2, 0.12), V(0.22, 4.1, -0.05), V(0.35, 4.6, 0)];
  bough(wood, spine, 0.24, 0.05, 8, K, K, 0.14);
  ([[3, 0.2, 1.75], [3, 3.5, 1.25], [4, 2.6, 1.7], [4, 5.2, 1.3], [5, 0.9, 1.35], [5, 3.9, 1.1], [6, 2.0, 0.85]] as const).forEach(([i, a, L]) => { const p = spine[i], q = V(p.x + Math.cos(a) * L, p.y + 0.28 + r() * 0.2, p.z + Math.sin(a) * L); bough(wood, [p, p.clone().lerp(q, 0.5).add(V(0, -0.06, 0)), q], 0.085, 0.025, 5, K); blobs.push(dot(q, 0.72, 0.12), dot(p.clone().lerp(q, 0.62), 0.55, 0.2)); for (const e of [-0.6, 0.6]) blobs.push(dot(V(q.x + Math.cos(a + e * 1.6) * 0.42, q.y, q.z + Math.sin(a + e * 1.6) * 0.42), 0.46, 0.1)); });
  blobs.push(dot(spine[7], 0.8, 0.12), dot(spine[7].clone().add(V(-0.5, -0.12, 0.3)), 0.52));
  return { wood: mergeGeometries(wood)!, leaf: crown(blobs, 330, 0.3, seed + 9, 0.34) };
}

export interface GreenSpot extends TreeSpot { kind: 'camphor' | 'ginkgo' | 'maple' | 'pine'; far?: boolean }
const TINTS = { camphor: ['#7fb255', '#6fa350', '#93c05f', '#639650', '#a0c866'], ginkgo: ['#a4cc58', '#b5d566', '#97c252'], maple: ['#a9d468', '#94c75c', '#bcdc78', '#c8503c'], pine: ['#4f8f63', '#458259', '#5c9a68'] };
/** Trồng mọi cây xanh: mỗi loài một bản đủ cành cho cây ở gần lối đi và một bản nhẹ cho cây ở xa. */
export function greenery(f: Flora, spots: GreenSpot[], sky: Sky) {
  const mats = { camphor: foliage(leafy(), 0.7, sky, 0.12), ginkgo: foliage(leafy(), 0.8, sky, 0.14), maple: foliage(palmate(), 1.1, sky, 0.85), pine: foliage(needles(), 0.4, sky, 0.2) };
  for (const kind of ['camphor', 'ginkgo', 'maple', 'pine'] as const) for (const far of [false, true]) {
    const list = spots.filter((s) => s.kind === kind && !!s.far === far); if (!list.length) continue;
    const t = kind === 'camphor' ? camphor(far ? 61 : 60, far) : kind === 'ginkgo' ? ginkgo(far ? 71 : 70, far) : kind === 'maple' ? maple(80) : pine(90);
    f.instanced(t.wood, solidMaterial, list, null, !far); f.instanced(t.leaf, mats[kind], list, TINTS[kind], !far, false);
  }
}

// ——— Tán nhìn từ đài quan sát ———
/** Từ độ cao 150 m, mỗi thẻ lá nhỏ hơn vài điểm ảnh nên bị lọc mất, cây chỉ còn trơ cành. Dựng tán khối từ chính các thẻ lá ấy: cứ vài thẻ một búi tròn. */
function puffs(leaf: THREE.BufferGeometry): THREE.BufferGeometry {
  const P = leaf.attributes.position, N = leaf.attributes.normal, C = leaf.attributes.color, cards = P.count / 6, pos: number[] = [], nor: number[] = [], col: number[] = [], c = V(0, 0, 0), n = V(0, 0, 0), v = V(0, 0, 0), q = V(0, 0, 0);
  leaf.computeBoundingBox(); const b = leaf.boundingBox!, mid = b.getCenter(V(0, 0, 0)), R = Math.min(1.28, (b.max.x - b.min.x) * 0.17), ball = new THREE.IcosahedronGeometry(R, 0).attributes.position;
  for (let i = 0; i < 26; i++) {
    const k = Math.floor(((i + 0.5) / 26) * cards) * 6; c.set(0, 0, 0); for (let j = 0; j < 6; j++) c.add(v.fromBufferAttribute(P, k + j)); c.divideScalar(6);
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
/** Bản tán khối cho mọi cây trong `f`, mỗi loài một lệnh vẽ. Trả về các mesh mới và những tán thẻ lá mà chúng thay chỗ. */
export function aloftCrowns(f: Flora, mat: THREE.Material): { solid: THREE.InstancedMesh[]; cards: THREE.Object3D[] } {
  const solid: THREE.InstancedMesh[] = [], kinds = new Map<THREE.BufferGeometry, THREE.InstancedMesh[]>();
  for (const o of f.group.children) if (o instanceof THREE.InstancedMesh && o.geometry.attributes.uv && o.instanceColor) { o.geometry.computeBoundingBox(); if (o.geometry.boundingBox!.max.y > 2) (kinds.get(o.geometry) ?? kinds.set(o.geometry, []).get(o.geometry)!).push(o); }
  for (const [leaf, list] of kinds) {
    const m = new THREE.InstancedMesh(puffs(leaf), mat, list.reduce((n, o) => n + o.count, 0)), color = new Float32Array(m.count * 3); let i = 0;
    for (const o of list) { (m.instanceMatrix.array as Float32Array).set(o.instanceMatrix.array.subarray(0, o.count * 16), i * 16); color.set(o.instanceColor!.array.subarray(0, o.count * 3), i * 3); i += o.count; }
    m.instanceColor = new THREE.InstancedBufferAttribute(color, 3); m.computeBoundingSphere(); solid.push(m);
  }
  return { solid, cards: [...kinds.values()].flat() };
}

// ——— Hàng rào cắt vuông ———
export interface HedgeRun { from: [number, number]; to: [number, number]; h?: number; w?: number; y?: (x: number, z: number) => number }
/** Hàng rào cắt vuông: lõi tối, mặt ngoài phủ lá nhỏ, lác đác hoa đỗ quyên. Gộp mỗi đoạn khoảng 40 m thành một mesh. */
export function hedges(runs: HedgeRun[], height: (x: number, z: number) => number, sky: Sky): THREE.Group {
  const group = new THREE.Group(), mat = foliage(leafy(), 0.35, sky, 0.1), r = rng(37), GREEN = ['#5f9a4c', '#548c47', '#6da655', '#4c8042'].map((h) => new THREE.Color(h)), BLOOM = ['#f27fa8', '#ffb0c8', '#e65f90'].map((h) => new THREE.Color(h));
  for (const { from: [ax, az], to: [bx, bz], h = 0.95, w = 0.95, y = height } of runs) {
    const len = Math.hypot(bx - ax, bz - az), parts = Math.max(1, Math.round(len / 40)), dx = (bx - ax) / len, dz = (bz - az) / len;
    for (let k = 0; k < parts; k++) {
      const s0 = (k * len) / parts, s1 = ((k + 1) * len) / parts, pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], C: number[] = [], P: number[] = [];
      const at = (s: number, side: number, up: number) => { const x = ax + dx * s - dz * side, z = az + dz * s + dx * side; return V(x, y(x, z) + up, z); };
      const n = Math.max(1, Math.round((s1 - s0) / 2)), dark = new THREE.Color('#446b38');
      for (let i = 0; i < n; i++) { // lõi
        const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n, W = w / 2 - 0.09, H = h - 0.08;
        const q = [[at(a, -W, 0), at(b, -W, 0), at(b, -W, H), at(a, -W, H)], [at(b, W, 0), at(a, W, 0), at(a, W, H), at(b, W, H)], [at(a, -W, H), at(b, -W, H), at(b, W, H), at(a, W, H)], [at(a, W, 0), at(a, -W, 0), at(a, -W, H), at(a, W, H)], [at(b, -W, 0), at(b, W, 0), at(b, W, H), at(b, -W, H)]];
        q.forEach((f, j) => { if (j === 3 && (i || k) || j === 4 && (i < n - 1 || k < parts - 1)) return; for (const v of [f[0], f[1], f[2], f[0], f[2], f[3]]) { P.push(v.x, v.y, v.z); C.push(dark.r, dark.g, dark.b); } });
      }
      const core = new THREE.BufferGeometry(); core.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); core.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); core.computeVertexNormals();
      const M = new THREE.Mesh(core, solidMaterial); M.receiveShadow = true; group.add(M);
      const m = Math.round((s1 - s0) * 25), N = V(0, 0, 0), T = V(0, 0, 0), B = V(0, 0, 0);
      for (let i = 0; i < m; i++) { // tấm lá
        const s = s0 + r() * (s1 - s0), f = i % 5, q = 0.2 + r() * 0.07, face = f < 2 ? -1 : f < 4 ? 1 : 0, p = face ? at(s, (face * w) / 2, 0.1 + r() * (h - 0.16)) : at(s, (r() - 0.5) * w, h);
        if (face) N.set(-dz * face, 0.25, dx * face).normalize(); else N.set(0, 1, 0);
        T.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(N).normalize(); B.crossVectors(N, T); N.addScaledVector(T, (r() - 0.5) * 0.7).normalize(); T.crossVectors(B, N).normalize();
        const c = r() < (face ? 0.045 : 0.1) ? BLOOM[Math.floor(r() * 3)] : GREEN[Math.floor(r() * 4)], sh = face ? 0.72 + 0.3 * r() : 0.95 + r() * 0.15;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(p.x + (T.x * a + B.x * b) * q, p.y + (T.y * a + B.y * b) * q, p.z + (T.z * a + B.z * b) * q); nor.push(N.x * 0.7, N.y * 0.7 + 0.55, N.z * 0.7); uv.push(a * 0.5 + 0.5, b * 0.5 + 0.5); col.push(c.r * sh, c.g * sh, c.b * sh); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const L = new THREE.Mesh(g, mat); L.receiveShadow = true; group.add(L);
    }
  }
  group.name = 'hang-rao';
  return group;
}

/** Bụi thấp cắt tròn: lá nhỏ, có bụi nở kín hoa đỗ quyên. */
export function shrubs(f: Flora, spots: TreeSpot[], sky: Sky) {
  const blobs: Blob[] = [{ x: 0, y: 0.34, z: 0, r: 0.56 }, { x: 0.42, y: 0.26, z: 0.12, r: 0.4 }, { x: -0.4, y: 0.28, z: -0.1, r: 0.42 }];
  f.instanced(crown(blobs, 84, 0.2, 21, 0.86), foliage(leafy(), 0.5, sky, 0.12), spots, ['#5f9a4c', '#6fa853', '#548c47', '#7bb05a'], false);
}
