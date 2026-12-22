import * as THREE from 'three';
import { noise2, rng } from '../../../core/math';
import { offset, resample, type XZ } from '../../../core/path';
import { crown, windy } from '../../nature';
import type { Sky } from '../../sky';
import { Carpet, SIZE, Woods, type Species, type WoodSpot } from '../../woods';
import { foliage, leafy } from '../tower-trees';
import { reachable } from './bounds';
import { A4, BENTEN, BROOK, BOUNDARY, CRYPT, DECK, FLIGHTS, deckAt, OUTER, LEG_BASE, WELL, height, precinct, wellAt } from './layout';
import { areas, houses, lines, named, points, ways } from './map';
import type { Parts } from './parts';
import { Raster } from './raster';
import { network, built } from './streets';

/**
 * Cây theo bản đồ thật: cây có toạ độ riêng thì đứng đúng chỗ; rừng, công viên, bãi cỏ thì rải trong đúng đường bao.
 * Loài cây phần lớn là phỏng đoán theo từng nơi (khe Momiji nhiều phong, gò Maruyama nhiều long não), vì bản đồ không ghi.
 */
const FOREST = 1, LAWN = 2, PARK = 3;
/** Loại đất xanh tại từng mét vuông, và những chỗ không trồng cây được. */
export const green = new Raster(OUTER), full = new Raster(OUTER);
for (const [kind, v] of [['park', PARK], ['grass', LAWN], ['forest', FOREST], ['precinct', 0], ['forest', FOREST]] as const) for (const a of areas) if (a.kind === kind) green.fill(a.pts, v);
for (const a of areas) if (a.kind === 'water' || a.kind === 'pool' || a.kind === 'parking' || a.kind === 'cemetery') full.fill(a.pts, 1);
for (const w of ways) full.stroke(w.pts, (w.width || 2.2) / 2 + 1.3, 1);
/** Như `full` nhưng chưa tính lòng đường và vỉa hè: dùng cho hàng cây ven đường. */
const kerbside = new Raster(OUTER); for (const w of ways) if (w.kind !== 'sidewalk') kerbside.stroke(w.pts, 1.9, 1); for (const h of houses) { kerbside.fill(h.pts, 1); kerbside.stroke([...h.pts, h.pts[0]], 2.4, 1); } for (const l of lines) if (l.kind !== 'trees') kerbside.stroke(l.pts, 0.9, 1);
for (const r of built) full.stroke(r.pts, r.width / 2 + (r.kind === 'service' ? 0.9 : 3.4), 1);
for (const h of houses) { full.fill(h.pts, 1); full.stroke([...h.pts, h.pts[0]], h.kind === 'roof' ? 0.6 : 1.7, 1); }
for (const l of lines) if (l.kind !== 'trees') full.stroke(l.pts, 0.8, 1);
for (const f of FLIGHTS) full.stroke(f.pts, f.w / 2 + 0.8, 1);
full.fill(BROOK.pond.pts, 1); full.stroke([...BROOK.pond.pts, BROOK.pond.pts[0]], 1.2, 1); full.stroke([...BROOK.stream.map(([x, , z]): XZ => [x, z]), [BROOK.source.x, BROOK.source.z]], 2.6, 1); full.stroke([...BENTEN.pts, BENTEN.pts[0]], 1.3, 1); for (const [x, z, r] of [[-401.7, -191.5, 4.6], [-412.6, -217.3, 3], [-423.65, -223.5, 2.6], [-403.9, -224.8, 2.2], [-458, -257, 1.6], [-483.9, -209.9, 1.6]]) full.dot(x, z, r, 1); full.dot(BROOK.basins[0].x, BROOK.basins[0].z, 5, 1); full.dot(-101.5, -21.5, 3.2, 1); full.dot(-72, -37, 4.6, 1);
for (const [a, b, c, d] of DECK.rects) full.fill([deckAt(a - 0.8, b - 0.8), deckAt(c + 0.8, b - 0.8), deckAt(c + 0.8, d + 0.8), deckAt(a - 0.8, d + 0.8)], 1); for (const l of DECK.stairs) full.stroke(l, DECK.w / 2 + 0.9, 1);
for (const [w, far, wide, end] of [[CRYPT, -1, 3, 12], [WELL, -3, 5.4, 14.6], [A4, -7, 4.6, 13.4]] as const) full.fill([wellAt(w, far, -wide), wellAt(w, far, wide), wellAt(w, end, wide), wellAt(w, end, -wide)], 1);

/** Gần chỗ đi lại tới đâu: 1 trong 60 m, 2 trong 40 m. Và nền chùa. Ô 4 m là đủ. */
const edge4 = new Raster(OUTER, 4), sacred = new Raster(OUTER, 2); { const ring = [...BOUNDARY, BOUNDARY[0]]; edge4.stroke(ring, 60, 1); edge4.stroke(ring, 40, 2); edge4.fill(BOUNDARY, 2); for (const a of precinct) sacred.fill(a.pts, 1); }

/** Nơi cần thấy tháp: mắt ở đâu, và phần tháp từ độ cao nào trở lên phải thoáng. Cây nào che thì không trồng. */
const SIGHTS: [number, number, number][] = [[-575, -163, 92], [-535, 165, 70], [-395, 95, 62], [-280, 108, 58], [-235, 100, 62], [-425, -85, 60], [-364.5, -62, 60], [-121.6, -89.2, 60], [0, 40, 40], [-119.6, -34, 64], [-447, 112, 62], [-520, -20, 70]];
const hides = (k: Species, x: number, z: number, s: number, y: number) => SIGHTS.some(([ex, ez, top]) => {
  const D = Math.hypot(ex, ez), ux = -ex / D, uz = -ez / D, d = (x - ex) * ux + (z - ez) * uz; if (d < -2 || d > D - 20) return false;
  const side = Math.abs((x - ex) * uz - (z - ez) * ux), e = height(ex, ez) + 1.7; return side < SIZE[k][1] * s * 0.8 + 1 + d * 0.035 && y + SIZE[k][0] * s > e + ((top - e) * Math.max(d, 0)) / D;
});

/** Mỗi nơi một tỉ lệ loài: [loài, phần, cỡ nhỏ nhất, cỡ lớn nhất]. */
type Mix = [Species, number, number, number][];
const MOMIJI: Mix = [['maple', 5, 1.3, 2.1], ['camphor', 3, 1.3, 1.9], ['cedar', 0.6, 0.8, 1.1], ['sakura', 0.8, 1, 1.4]], WOOD: Mix = [['camphor', 6, 1.3, 2.1], ['ginkgo', 1.2, 1.1, 1.7], ['sakura', 1.6, 1.1, 1.6], ['cedar', 0.7, 0.7, 1.1], ['pine', 0.6, 1.1, 1.6]];
const TEMPLE: Mix = [['pine', 3, 1, 1.5], ['sakura', 3, 0.9, 1.4], ['maple', 2, 0.9, 1.3], ['camphor', 1.4, 1, 1.4]], OPEN: Mix = [['sakura', 6, 1.1, 1.6], ['camphor', 2.4, 1.2, 1.8], ['ginkgo', 1.2, 1.1, 1.6]], AWAY: Mix = [['camphor', 6, 1.2, 2.1], ['ginkgo', 1.4, 1.1, 1.8], ['sakura', 1.4, 1.1, 1.6], ['cedar', 0.6, 0.8, 1]];

export interface Planting { woods: Woods; posts: { x: number; z: number; r: number }[] }
/** Trồng hết cây trong khu và vành ngoài. */
export function plant(sky: Sky, lite: boolean): Planting {
  const woods = new Woods(sky, lite), posts: Planting['posts'] = [], r = rng(97), taken = new Map<string, WoodSpot[]>();
  const near = (x: number, z: number, d: number) => { const i = Math.floor(x / 12), j = Math.floor(z / 12); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of taken.get(`${i + a},${j + b}`) ?? []) if (Math.hypot(q.x - x, q.z - z) < d) return true; return false; };
  const put = (kind: Species, x: number, z: number, s: number, tint?: string, sure = false) => {
    const y = height(x, z) - 0.05; if (!sure && hides(kind, x, z, s, y)) { s = Math.min(s, 0.75); kind = kind === 'camphor' || kind === 'cedar' || kind === 'ginkgo' ? 'maple' : kind; if (hides(kind, x, z, s, y)) return; }
    const spot: WoodSpot = { kind, x, z, s, y, tint }, k = `${Math.floor(x / 12)},${Math.floor(z / 12)}`; (taken.get(k) ?? taken.set(k, []).get(k)!).push(spot); woods.add(spot); if (reachable(x, z, 1.5)) posts.push({ x, z, r: (kind === 'camphor' ? 0.36 : kind === 'maple' ? 0.17 : 0.27) * s });
  };
  const pick = (mix: Mix): [Species, number] => { let q = r() * mix.reduce((s, m) => s + m[1], 0); for (const [k, w, lo, hi] of mix) if ((q -= w) <= 0) return [k, lo + r() * (hi - lo)]; return [mix[0][0], mix[0][2]]; };
  const holy = (x: number, z: number) => sacred.at(x, z) > 0, mixAt = (x: number, z: number): Mix => (x > -160 && x < -40 && z > -150 && z < 70 ? MOMIJI : x > -400 && x < -170 && z > -100 && z < 150 && holy(x, z) ? TEMPLE : edge4.at(x, z) === 2 ? WOOD : AWAY);

  // Những cây có tên: anh đào Yūten, anh đào rủ, cây Tướng Grant trồng (tuyết tùng Himalaya)
  put('sakura', -352, 46, 1.55, '#ffe3ea', true); put('weeping', -377, 106, 1.15, undefined, true); put('cedar', -402, 104.9, 1.15, undefined, true);
  for (const p of points) if (p.kind === 'tree' && !near(p.x, p.z, 2.5) && !network.asphalt(p.x, p.z, 0.3)) { if (p.ginkgo) put('ginkgo', p.x, p.z, 1.2 + r() * 0.4); else { const strip = p.x < -420 && p.z > 75, [k, s] = pick(strip ? OPEN : holy(p.x, p.z) ? TEMPLE : WOOD); put(k, p.x, p.z, Math.min(s, 1.6)); } }
  for (const l of lines) if (l.kind === 'trees') for (const [x, z] of resample(l.pts, 8)) if (!network.asphalt(x, z, 0.5) && !near(x, z, 4)) put('ginkgo', x, z, 1.1 + r() * 0.3);
  // Con đường cạnh chùa đi dưới tán anh đào
  for (const d of [-7.4, 6.9]) for (const [x, z] of resample(offset(named.back, d), 8.4)) if (x < -165 && x > -392 && !kerbside.at(x, z) && !network.asphalt(x, z, 1) && !near(x, z, 5)) put('sakura', x, z, 1.15 + r() * 0.35);
  // Rừng dày, công viên và bãi cỏ thưa. Bãi cỏ chỉ trồng quanh rìa để giữa bãi thoáng.
  const step = 5.4;
  for (let i = 0; i < (OUTER.x1 - OUTER.x0) / step; i++) for (let j = 0; j < (OUTER.z1 - OUTER.z0) / step; j++) {
    const x = OUTER.x0 + (i + 0.1 + r() * 0.8) * step, z = OUTER.z0 + (j + 0.1 + r() * 0.8) * step, g = green.at(x, z); if (!g || full.at(x, z)) { r(); continue; }
    const far = !edge4.at(x, z), dice = r(), edge = g === LAWN && [[5, 0], [-5, 0], [0, 5], [0, -5]].some(([a, b]) => green.at(x + a, z + b) !== LAWN);
    if (dice > (g === FOREST ? (far ? 0.42 : 0.62) : g === PARK ? 0.17 : edge ? 0.2 : 0.012)) continue;
    const [k, s] = pick(g === FOREST ? mixAt(x, z) : OPEN); if (near(x, z, SIZE[k][1] * s * (g === FOREST ? 0.92 : 1.5))) continue; put(k, x, z, s);
  }
  return { woods, posts };
}

/** Hàng giậu theo bản đồ: lõi tối, mặt ngoài phủ lá nhỏ, lác đác hoa đỗ quyên. Mỗi ô đất một mesh. */
export function hedgerows(sky: Sky, parts: Parts, add: (o: THREE.Object3D, x: number, z: number, reach: number) => void) {
  const mat = foliage(leafy(), 0.35, sky, 0.1), r = rng(37), GREEN = ['#5f9a4c', '#548c47', '#6da655', '#4c8042'].map((h) => new THREE.Color(h)), BLOOM = ['#f27fa8', '#ffb0c8', '#e65f90'].map((h) => new THREE.Color(h)), dark = new THREE.Color('#446b38');
  const gate = new Raster(OUTER); for (const w of ways) gate.stroke(w.pts, (w.width || 2.2) / 2 + 0.9, 1);
  type Buf = { pos: number[]; nor: number[]; uv: number[]; col: number[]; x: number; z: number }; const cells = new Map<string, Buf>(), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const l of lines) {
    if (l.kind !== 'hedge') continue; const h = l.tall || 0.95, w = 0.8;
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, az] = l.pts[i - 1], [bx, bz] = l.pts[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.3 || !reachable((ax + bx) / 2, (az + bz) / 2, 20)) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, n = Math.max(1, Math.round(L / 3));
      for (let k = 0; k < n; k++) {
        const s0 = (k * L) / n, s1 = ((k + 1) * L) / n, cx = ax + dx * (s0 + s1) / 2, cz = az + (dz * (s0 + s1)) / 2; if (network.lift(cx, cz) !== null || gate.at(cx, cz) || (cx > LEG_BASE.x0 && cx < LEG_BASE.x1 + 6 && cz > LEG_BASE.z0 && cz < LEG_BASE.z1 + 1)) continue; // chừa vỉa hè, lối đi cắt qua hàng giậu và bệ chân tháp (có luống đỗ quyên riêng)
        const key = `${Math.floor(cx / 90)},${Math.floor(cz / 90)}`, b = cells.get(key) ?? cells.set(key, { pos: [], nor: [], uv: [], col: [], x: cx, z: cz }).get(key)!;
        const at = (s: number, side: number, up: number) => { const x = ax + dx * s - dz * side, z = az + dz * s + dx * side; return v(x, height(x, z) + up, z); }, W = w / 2 - 0.09, H = h - 0.08;
        for (const f of [[at(s0, -W, -0.1), at(s1, -W, -0.1), at(s1, -W, H), at(s0, -W, H)], [at(s1, W, -0.1), at(s0, W, -0.1), at(s0, W, H), at(s1, W, H)], [at(s0, -W, H), at(s1, -W, H), at(s1, W, H), at(s0, W, H)], [at(s0, W, -0.1), at(s0, -W, -0.1), at(s0, -W, H), at(s0, W, H)], [at(s1, -W, -0.1), at(s1, W, -0.1), at(s1, W, H), at(s1, -W, H)]]) {
          const N = v(0, 0, 0).crossVectors(f[1].clone().sub(f[0]), f[3].clone().sub(f[0])).normalize(); for (const q of [f[0], f[1], f[2], f[0], f[2], f[3]]) { b.pos.push(q.x, q.y, q.z); b.nor.push(N.x, N.y, N.z); b.uv.push(0.5, 0.5); b.col.push(dark.r, dark.g, dark.b); }
        }
        for (let m = 0; m < (s1 - s0) * 20; m++) {
          const s = s0 + r() * (s1 - s0), f = m % 5, q = 0.2 + r() * 0.08, face = f < 2 ? -1 : f < 4 ? 1 : 0, p = face ? at(s, (face * w) / 2, 0.1 + r() * (h - 0.16)) : at(s, (r() - 0.5) * w, h), N = face ? v(-dz * face, 0.25, dx * face).normalize() : v(0, 1, 0), T = v(r() - 0.5, r() - 0.5, r() - 0.5).cross(N).normalize(), B = v(0, 0, 0).crossVectors(N, T);
          N.addScaledVector(T, (r() - 0.5) * 0.7).normalize(); T.crossVectors(B, N).normalize(); const c = r() < (face ? 0.045 : 0.1) ? BLOOM[Math.floor(r() * 3)] : GREEN[Math.floor(r() * 4)], sh = face ? 0.72 + 0.3 * r() : 0.95 + r() * 0.15;
          for (const [g, e] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { b.pos.push(p.x + (T.x * g + B.x * e) * q, p.y + (T.y * g + B.y * e) * q, p.z + (T.z * g + B.z * e) * q); b.nor.push(N.x * 0.7, N.y * 0.7 + 0.55, N.z * 0.7); b.uv.push(g * 0.5 + 0.5, e * 0.5 + 0.5); b.col.push(c.r * sh, c.g * sh, c.b * sh); }
        }
        const { k: kit } = parts.at(cx, cz, 90, false); kit.colliders.push({ x0: cx - (s1 - s0) / 2, x1: cx + (s1 - s0) / 2, z0: cz - 0.3, z1: cz + 0.3, h: height(cx, cz) + h, a: Math.atan2(-dz, dx) });
      }
    }
  }
  for (const b of cells.values()) {
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', b.pos, 3], ['normal', b.nor, 3], ['uv', b.uv, 2], ['color', b.col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; add(m, b.x, b.z, 100);
  }
}

/** Khóm cỏ và bụi thấp quanh chân người chơi. */
export function undergrowth(sky: Sky, lite: boolean): Carpet[] {
  const r = rng(11), pos: number[] = [], nor: number[] = [], col: number[] = [];
  for (let i = 0; i < 7; i++) { const a = r() * 6.28, w = 0.022, h = 0.13 + r() * 0.15, lx = Math.cos(a) * 0.07, lz = Math.sin(a) * 0.07, ox = (r() - 0.5) * 0.4, oz = (r() - 0.5) * 0.4; pos.push(ox - Math.sin(a) * w, 0, oz + Math.cos(a) * w, ox + Math.sin(a) * w, 0, oz - Math.cos(a) * w, ox + lx, h, oz + lz); col.push(0.62, 0.68, 0.6, 0.62, 0.68, 0.6, 1.08, 1.1, 1); for (let k = 0; k < 3; k++) nor.push(0, 1, 0); }
  const tuft = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]] as const) tuft.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
  const tints = ['#8fb35c', '#9dbd63', '#7fa653', '#a9c46c'].map((c) => new THREE.Color(c)), leaves = ['#5f9a4c', '#6fa853', '#548c47', '#7bb05a', '#e98fb0'].map((c) => new THREE.Color(c));
  const grass = new Carpet(tuft, windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 7 }), lite ? 15 : 26, lite ? 0.62 : 0.5, (x, z, q) => { const g = green.at(x, z); if (!g || full.at(x, z) || q[2] > (g === FOREST ? 0.4 : 0.85) || noise2(x * 0.13, z * 0.13) < 0.3) return null; return { s: (g === LAWN ? 0.42 : 0.7) + q[0] * (g === LAWN ? 0.4 : 0.8), y: height(x, z), tint: tints[Math.floor(q[1] * 4)] }; });
  const bush = new Carpet(crown([{ x: 0, y: 0.34, z: 0, r: 0.56 }, { x: 0.42, y: 0.26, z: 0.12, r: 0.4 }, { x: -0.4, y: 0.28, z: -0.1, r: 0.42 }], 64, 0.24, 21, 0.86), foliage(leafy(), 0.5, sky, 0.12), lite ? 34 : 60, 3.1, (x, z, q) => { if (green.at(x, z) !== FOREST || full.at(x, z) || noise2(x * 0.09 + 4, z * 0.09) < 0.52 || q[2] > 0.55) return null; return { s: 0.7 + q[0] * 0.75, y: height(x, z) - 0.05, tint: leaves[q[1] > 0.93 ? 4 : Math.floor(q[1] * 4.2) % 4] }; }, false);
  return [grass, bush];
}
