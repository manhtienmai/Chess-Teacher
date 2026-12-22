import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../core/math';
import { canvasTexture, shared } from './kit';
import { V, crown, type Blob } from './nature';

/** Vẽ một chùm hoa anh đào năm cánh kín gần hết ô vuông cạnh S. Lớp sau sẫm, lớp trước sáng để có chiều sâu ngay trong một tấm. */
export function paintBlossoms(c: CanvasRenderingContext2D, S: number, seed = 71) {
  const r = rng(seed), mid = S / 2, k = S / 512;
  const flower = (x: number, y: number, R: number, tone: number) => {
    c.save(); c.translate(x, y); c.rotate(r() * 6.28);
    const g = Math.round(232 * tone), g2 = Math.round(255 * tone);
    for (let i = 0; i < 5; i++) {
      c.rotate(Math.PI * 0.4);
      const f = c.createLinearGradient(0, 0, 0, -R);
      f.addColorStop(0, `rgb(${Math.round(g2 * 0.97)},${Math.round(g * 0.9)},${Math.round(g * 0.93)})`); f.addColorStop(0.4, `rgb(${g2},${Math.round(g * 0.99)},${g})`); f.addColorStop(1, `rgb(${g2},${g2},${g2})`);
      c.fillStyle = f; c.beginPath(); c.moveTo(0, 0);
      c.bezierCurveTo(-R * 0.62, -R * 0.3, -R * 0.55, -R * 0.95, -R * 0.1, -R); c.lineTo(0, -R * 0.86); c.lineTo(R * 0.1, -R); c.bezierCurveTo(R * 0.55, -R * 0.95, R * 0.62, -R * 0.3, 0, 0); c.fill();
    }
    c.fillStyle = `rgba(${Math.round(g2 * 0.93)},${Math.round(g * 0.76)},${Math.round(g * 0.76)},.6)`; c.beginPath(); c.arc(0, 0, R * 0.1, 0, 7); c.fill();
    c.restore();
  };
  for (let layer = 0; layer < 3; layer++) {
    const n = [70, 84, 72][layer], tone = [0.78, 0.9, 1][layer];
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, lobes = 0.78 + 0.22 * Math.sin(a * 5 + 1.3), d = Math.sqrt(r()) * (S * 0.445) * lobes;
      flower(mid + Math.cos(a) * d, mid + Math.sin(a) * d, (15 + r() * 9) * k, tone * (0.95 + r() * 0.05));
    }
  }
}

let tex: THREE.Texture | null = null;
/** Chùm hoa trắng dùng chung; màu hồng đến từ màu đỉnh và màu từng cây. */
export function blossomTexture() {
  if (tex) return tex;
  tex = canvasTexture(512, 512, (c) => paintBlossoms(c, 512), '', true);
  tex.userData.shared = true;
  return tex;
}

/** Đèn lồng dưới gốc hắt ấm lên tán hoa về đêm: bụng tán sáng, ngọn chìm vào trời. */
export function lanternLit(m: THREE.MeshLambertMaterial, color: THREE.ColorRepresentation = '#f59a86', power = 0.62) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(), tint = new THREE.Color(color).multiplyScalar(power);
  m.customProgramCacheKey = () => `${key}:lantern`;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.uniforms.uGlow = shared.glow; s.uniforms.uLantern = { value: tint };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLow = smoothstep(6.4, 2.2, position.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLow; uniform float uGlow; uniform vec3 uLantern;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uLantern * (.14 + .86 * vLow * vLow) * uGlow * uGlow;');
  };
}

/** Cành cong liền khối: quét vòng tròn dọc các điểm, bán kính nhỏ dần, ngọn ngả màu `tip` cho lẫn vào hoa. */
export function bough(parts: THREE.BufferGeometry[], pts: THREE.Vector3[], r0: number, r1: number, seg: number, color: string, tip = color, flare = 0) {
  const pos: number[] = [], col: number[] = [], a = new THREE.Color(color), b = new THREE.Color(tip), c = new THREE.Color(), t = V(0, 0, 0), u = V(0, 0, 0), w = V(0, 0, 0), last = pts.length - 1;
  const rings = pts.map((p, i) => {
    t.subVectors(pts[Math.min(last, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    if (i === 0) u.set(1, 0.01, 0.02).cross(t).normalize(); else u.addScaledVector(t, -u.dot(t)).normalize();
    w.crossVectors(t, u);
    const k = i / last, R = r0 + (r1 - r0) * Math.pow(k, 0.8) + flare * Math.pow(1 - k, 5);
    return Array.from({ length: seg }, (_, j) => { const q = (j / seg) * 6.2832; return p.clone().addScaledVector(u, Math.cos(q) * R).addScaledVector(w, Math.sin(q) * R); });
  });
  for (let i = 0; i < last; i++) for (let j = 0; j < seg; j++) {
    const n = (j + 1) % seg, A = rings[i][j], B = rings[i][n], D = rings[i + 1][n], E = rings[i + 1][j];
    for (const v of [A, B, D, A, D, E]) { pos.push(v.x, v.y, v.z); c.copy(a).lerp(b, Math.pow(i / last, 1.3)).multiplyScalar(0.9 + 0.2 * Math.abs(Math.sin(i * 7.3 + j * 2.1 + last))).toArray(col, col.length); } // vỏ cây loang lổ nhẹ
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  parts.push(g);
}
export const arc = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: number) => new THREE.QuadraticBezierCurve3(a, b, c).getPoints(n);

const BARK = '#66514f', TWIG = '#86696a';
/**
 * Một cây Somei-yoshino cao khoảng 6 m, rộng 7,5 m: thân ngắn hơi vặn, chẻ sớm thành năm cành lớn vươn cong,
 * hoa bám dọc cành thành nhiều tầng mây có khe hở nhìn thấy trời. `far` là bản nhẹ cho cây ở xa.
 */
export function sakuraTree(seed: number, far = false) {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [];
  const fork = V((r() - 0.5) * 0.7, 1.8, (r() - 0.5) * 0.5), puff = (p: THREE.Vector3, size: number, dy = 0) => blobs.push({ x: p.x, y: p.y + dy, z: p.z, r: size });
  bough(wood, [V(0, -0.6, 0), ...arc(V(0, 0, 0), V((r() - 0.5) * 0.5, 0.95, (r() - 0.5) * 0.5), fork, far ? 1 : 5)], 0.27, 0.23, far ? 4 : 8, BARK, BARK, 0.2);
  const n = 5, turn = r() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * 6.283 + (r() - 0.5) * 0.5, c = Math.cos(a), s = Math.sin(a), L = 2.35 + r() * 0.75;
    const end = V(fork.x + c * L, fork.y + 1.75 + r() * 0.75, fork.z + s * L), mid = V(fork.x + c * L * 0.4, fork.y + 1.7 + r() * 0.5, fork.z + s * L * 0.4);
    const main = arc(V(fork.x - c * 0.06, fork.y - 0.25, fork.z - s * 0.06), mid, end, 6);
    bough(wood, far ? [main[0], main[2], main[5]] : main, 0.15, 0.012, far ? 3 : 6, BARK, TWIG, far ? 0 : 0.05);
    puff(main[3], 0.78, 0.62); puff(main[5], 0.98, 0.3); puff(main[6], 0.86, 0.02);
    puff(V(end.x + c * 0.55, end.y - 0.42, end.z + s * 0.55), 0.6);
    for (const e of [-1, 1]) {
      const b = a + e * (0.5 + r() * 0.4), from = main[e > 0 ? 3 : 2], q = V(from.x + Math.cos(b) * L * 0.52, from.y + 0.65 + r() * 0.75, from.z + Math.sin(b) * L * 0.52);
      if (!far) bough(wood, arc(from, from.clone().lerp(q, 0.4).add(V(0, 0.24, 0)), q, 3), 0.062, 0.008, 3, BARK, TWIG);
      puff(q, 0.88 + r() * 0.2);
    }
  }
  const top = V(fork.x + (r() - 0.5) * 0.4, 4.6, fork.z + (r() - 0.5) * 0.4);
  bough(wood, arc(V(fork.x, fork.y - 0.25, fork.z), V(fork.x + 0.3, fork.y + 1.2, fork.z - 0.25), top, far ? 1 : 4), 0.15, 0.014, far ? 3 : 6, BARK, TWIG);
  puff(top, 1.15, 0.35); puff(top.clone().add(V(0.9, -0.05, 0.5)), 0.92); puff(top.clone().add(V(-0.9, -0.1, -0.4)), 0.92); puff(top.clone().add(V(0.1, -0.2, -1)), 0.82);
  return { wood: mergeGeometries(wood)!, bloom: far ? crown(blobs, 104, 0.98, seed + 1, 0.86, 0.6) : crown(blobs, 430, 0.5, seed + 1, 0.86, 0.6) };
}
