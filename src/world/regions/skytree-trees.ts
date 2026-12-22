import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../core/math';
import { solidMaterial } from '../kit';
import { V, crown, limb, type Blob } from '../nature';

type P3 = [number, number, number];
const LOW = 3.4;
/**
 * Cành hoa đặt tay cho khung ngắm cảnh: một cành chính uốn theo `path`, nhánh con mọc so le, hoa bám thành chùm.
 * Lá nhỏ hơn cây thường vì cành luôn ở sát ống kính.
 */
export function heroBough(path: P3[], leaves: THREE.Material, o: { seed?: number; r0?: number; cards?: number; twigs?: number; from?: number; droop?: number; size?: number } = {}): THREE.Group {
  const { seed = 3, r0 = 0.09, cards = 420, twigs = 11, from = 0.18, droop = 0.15, size = 0.23 } = o, r = rng(seed), curve = new THREE.CatmullRomCurve3(path.map((p) => V(...p)), false, 'centripetal'), n = 14, wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [], g = new THREE.Group();
  const P = curve.getSpacedPoints(n), R = (t: number) => r0 * (1 - t * 0.82);
  for (let i = 0; i < n; i++) limb(wood, P[i], P[i + 1], R(i / n), R((i + 1) / n), i > n * 0.7 ? '#7a5f60' : '#5f4a48', 6, true);
  for (let i = 0; i < twigs; i++) {
    const t = from + ((i + 0.5) / twigs) * (1 - from), a = curve.getPointAt(t), T = curve.getTangentAt(t), side = V(-T.z, 0, T.x).normalize().multiplyScalar(i % 2 ? 1 : -1), l = (0.5 + r() * 0.6) * (1.15 - t * 0.5);
    const b = a.clone().addScaledVector(T, l * 0.55).addScaledVector(side, l * (0.3 + r() * 0.5)).add(V(0, l * (0.25 - r() * 0.75) - droop * t, 0)), m = a.clone().lerp(b, 0.5).add(V(0, 0.06, 0));
    limb(wood, a, m, R(t) * 0.5, 0.018, '#7a5f60', 4, true); limb(wood, m, b, 0.018, 0.009, '#86696a', 4, true);
    // Chùm lớn nhỏ xen nhau và chừa khoảng trống thấy cành, không dính thành một dải
    const big = r(); blobs.push({ x: b.x, y: b.y, z: b.z, r: 0.17 + big * big * 0.26 }); if (big < 0.6) blobs.push({ x: b.x + (r() - 0.5) * 0.5, y: b.y - 0.2 - r() * 0.2, z: b.z + (r() - 0.5) * 0.5, r: 0.13 + r() * 0.1 });
    if (i % 3 === 0) blobs.push({ x: m.x, y: m.y + 0.04, z: m.z, r: 0.14 + r() * 0.08 });
    if (i % 4 === 1) blobs.push({ x: a.x, y: a.y + 0.05, z: a.z, r: 0.18 + r() * 0.1 });
  }
  const tip = P[n]; blobs.push({ x: tip.x, y: tip.y, z: tip.z, r: 0.24 });
  const bark = new THREE.Mesh(mergeGeometries(wood)!, solidMaterial), bloom = new THREE.Mesh(crown(blobs, cards, size, seed + 5, 0.9, 0.5), leaves);
  bark.name = bloom.name = 'hero-bough';
  // Hạ gốc toạ độ để công thức hắt sáng theo độ cao coi cành như bụng tán, bắt được ánh đèn lồng về đêm
  for (const m of [bark, bloom]) { m.geometry.translate(0, -LOW, 0); m.position.y = LOW; }
  g.add(bark, bloom);
  return g;
}
