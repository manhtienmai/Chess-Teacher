import type * as THREE from 'three';
import { along, area as signed, inside, type XZ } from '../../../core/path';
import { FarKit, S, bearing, cityCarpet, facades, towerCity } from '../../city';
import type { Collider } from '../../kit';
import type { Sky } from '../../sky';
import { seeded } from '../../street';
import { BOUNDARY, CITY_Y, COMPASS, INNER, OUTER, height, precinct } from './layout';
import { box, houses, roads, terrain, type House, type Mark } from './map';
import { network } from './streets';
import type { Survey } from './index';
import { seen, type Roof, type Wall } from './relief';

/** Công trình đã có bản dựng riêng ở nơi khác trong vùng: không dựng khối chung nữa. */
export type Skip = ReadonlySet<Mark>;
const WALL: Record<string, readonly string[]> = {
  office: ['#cdd0cf', '#ddd8cc', '#bfc4c6', '#e6e2d8', '#a8adae', '#c9bda9', '#8f9698'], hotel: ['#e4ddcf', '#d6cbb8', '#efe9dd'],
  flats: ['#ddd0bd', '#c9a58a', '#e7e0d3', '#b98f78', '#d8d5cd', '#a99a8b', '#efe8db'], shophouse: ['#d9cdbb', '#c4b9aa', '#e8dfcf', '#b3a596', '#cfd2d0'],
  house: ['#ece4d5', '#d9cfbf', '#c7b9a4', '#f2eee4', '#b8a894'], shop: ['#d8d0c4', '#b9a48f', '#e6ddd0', '#9f9a94', '#c98f74'], public: ['#ded7c8', '#cfc6b4', '#e9e3d6'], other: ['#cfcac0', '#bdb7ac', '#dcd7cd'], temple: ['#efe9dc'], roof: ['#c9cdcf'],
};
const TILES = ['#5b626b', '#6f6a66', '#7b5a4c', '#4f5a68', '#84786c', '#5f5550'];
const style = (h: House, tall: number, r: number) => {
  if (h.kind === 'public' && precinct.some((a) => inside(a.pts, h.pts[0][0], h.pts[0][1]))) return S.mansion; // nhà phụ của chùa: không có dải cửa hàng ở tầng trệt
  if (h.kind === 'house') return S.house; if (h.kind === 'temple' || h.kind === 'roof') return S.prop; if (h.kind === 'flats') return tall > 55 ? S.tower : S.mansion;
  if (h.kind === 'shophouse') return r < 0.6 ? S.zakkyo : S.mansion; if (h.kind === 'shop') return S.zakkyo; if (h.kind === 'hotel') return tall > 45 ? S.tower : S.mansion;
  if (h.kind === 'office') return tall > 60 ? S.glass : r < 0.16 ? S.glass : tall < 24 && r < 0.45 ? S.zakkyo : S.office; return S.office;
};
/** Cao độ mái đã trừ phần nền bị là phẳng ở rìa ngoài cùng, để nhà không cao vống lên. */
const lift = (x: number, z: number) => (x > INNER.x0 && x < INNER.x1 && z > INNER.z0 && z < INNER.z1 ? 0 : height(x, z) - terrain(x, z));

const area = (g: readonly XZ[]) => Math.abs(signed(g));

/** Bản đồ chiều cao nhà, ô 4 m: hỏi xem phía trước một bức tường có nhà cao bao nhiêu chắn nắng. */
const STEP = 4, NX = Math.ceil((OUTER.x1 - OUTER.x0) / STEP), NZ = Math.ceil((OUTER.z1 - OUTER.z0) / STEP);
function skyline() {
  const map = new Float32Array(NX * NZ);
  for (const h of houses) {
    if (h.kind === 'roof') continue; const b = box(h.pts), r = Math.hypot(b.w, b.d) / 2;
    for (let i = Math.max(0, Math.floor((b.x - r - OUTER.x0) / STEP)); i <= Math.min(NX - 1, (b.x + r - OUTER.x0) / STEP); i++) for (let j = Math.max(0, Math.floor((b.z - r - OUTER.z0) / STEP)); j <= Math.min(NZ - 1, (b.z + r - OUTER.z0) / STEP); j++)
      if (inside(h.pts, OUTER.x0 + (i + 0.5) * STEP, OUTER.z0 + (j + 0.5) * STEP)) map[j * NX + i] = Math.max(map[j * NX + i], h.roof);
  }
  return (x: number, z: number) => { const i = Math.floor((x - OUTER.x0) / STEP), j = Math.floor((z - OUTER.z0) / STEP); return i < 0 || j < 0 || i >= NX || j >= NZ ? 0 : map[j * NX + i]; };
}

/** Hỏi chính xác theo móng: tại (x, z) có nhà nào khác `self` cao quá `y` không. Lưới của `skyline` thô 4 m nên không dùng được cho khoảng cách sát tường. */
function neighbours() {
  const G = 24, map = new Map<string, House[]>();
  for (const h of houses) { if (h.kind === 'roof') continue; const xs = h.pts.map((p) => p[0]), zs = h.pts.map((p) => p[1]); for (let i = Math.floor(Math.min(...xs) / G); i <= Math.max(...xs) / G; i++) for (let j = Math.floor(Math.min(...zs) / G); j <= Math.max(...zs) / G; j++) { const k = `${i},${j}`; (map.get(k) ?? map.set(k, []).get(k)!).push(h); } }
  return (self: House, x: number, z: number, y: number) => map.get(`${Math.floor(x / G)},${Math.floor(z / G)}`)?.some((h) => h !== self && h.roof > y && inside(h.pts, x, z)) ?? false;
}

/** Nhà không có tên riêng trên bản đồ nhưng đã dựng tay: nhà nước tẩy tịnh của chùa. */
const REDRAWN: XZ[] = [[-391.5, 78], [-606.2, -145.5], [-583.8, -100.7], [-560.7, -125.4], [-449, 187.3], [-412.8, -217.3], [-423.65, -223.5], [-638.4, 229.7]];
/** Nhà thật quanh khu: khối dựng từ móng và chiều cao đo được, chia mảnh 300 m. Kèm khối chặn cho nhà nằm trong ranh giới đi lại. */
export function cityBlocks(sky: Sky, skip: Skip, survey: Survey['marks'], lite = false): { group: THREE.Group; walls: Collider[]; triangles: number; fronts: Wall[]; tops: Roof[] } {
  const fronts: Wall[] = [], tops: Roof[] = [];
  const roofs = skyline(), built = neighbours(), kits = new Map<string, FarKit>(), walls: Collider[] = [];
  for (const h of houses) {
    if ((h.mark && skip.has(h.mark)) || area(h.pts) < 6) continue;
    const b = box(h.pts); if (Math.abs(b.x) < 48 && Math.abs(b.z) < 48) continue; // tháp, FootTown và giàn thép dựng riêng
    if (REDRAWN.some(([x, z]) => Math.hypot(b.x - x, b.z - z) < 3)) continue;
    if (b.x < OUTER.x0 || b.x > OUTER.x1 || b.z < OUTER.z0 || b.z > OUTER.z1) continue;
    const key = `${Math.floor(b.x / 300)},${Math.floor(b.z / 300)}`, f = kits.get(key) ?? kits.set(key, new FarKit()).get(key)!, n = h.pts.length, r = seeded(b.x, b.z), r2 = seeded(b.z, b.x), pick = <T,>(l: readonly T[], k: number) => l[Math.floor(k * l.length) % l.length];
    const ground = h.pts.map(([x, z]) => height(x, z)), foot = Math.min(...ground) - 0.6, turn = h.pts.reduce((s, p, i) => { const q = h.pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    // Cạnh nào nhìn ra đường thì là mặt tiền; không cạnh nào thì lấy cạnh dài nhất
    const edge = h.pts.map((p, i) => { const q = h.pts[(i + 1) % n], w = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = ((q[1] - p[1]) / w) * turn, nz = (-(q[0] - p[0]) / w) * turn, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; return { w, mx, mz, nx, nz, road: w > 3 && [2, 5, 9].some((d) => network.lift(mx + nx * d, mz + nz * d) !== null) }; });
    const longest = Math.max(...edge.map((e) => e.w)), open = edge.some((e) => e.road), front = edge.reduce((a, e) => ((e.road ? e.w + 1000 : e.w) > (a.road ? a.w + 1000 : a.w) ? e : a));
    const base = h.kind === 'roof' ? foot : height(front.mx, front.mz), up = lift(b.x, b.z), roof = Math.max(base + 2.6, h.roof + up), tall = roof - base, st = style(h, tall, r), wall = pick(st === S.glass ? ['#8fa3ae', '#9db0b8', '#7d929f', '#a9b5b6'] : WALL[h.kind], r2), full = area(h.pts) / (b.w * b.d);
    const side = (i: number): [number, number] => { const e = edge[i], d = Math.max(roofs(e.mx + e.nx * 9, e.mz + e.nz * 9), roofs(e.mx + e.nx * 15, e.mz + e.nz * 15)); const wide = e.w > 9 && roofs(e.mx + e.nx * 6, e.mz + e.nz * 6) < base + 3; return [(open ? e.road || wide : wide || e.w > longest * 0.6) ? 0 : 1, d > base + 3 ? Math.min(240, d - base) : 0]; };
    /** Ghi lại các bức tường nhìn gần được, để đắp chi tiết nổi lên. */
    const note = (pts: readonly XZ[], y: { foot: number; top: number }) => {
      if (lite || !seen(b.x, b.z, 95)) return;
      edge.forEach((e, i) => {
        const p = pts[i], q = pts[(i + 1) % n], room = [0.6, 1.4, 2.6, 4, 6].find((d) => built(h, e.mx + e.nx * d, e.mz + e.nz * d, base + 3)) ?? 9; if (room < 1) return;
        fronts.push({ a: turn > 0 ? q : p, b: turn > 0 ? p : q, base, foot: y.foot, top: y.top, style: st, seed: r, color: wall, side: side(i)[0] === 1, road: e.road, across: side(i)[1], room });
      });
    };
    if (h.kind === 'roof') { // mái che trạm xăng, nhà chờ: tấm mỏng trên cột
      f.extrude(wall, h.pts, { foot: roof - 0.5, base: roof - 0.5, top: roof }, S.prop, r, () => [1, 0], b);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = Math.cos(b.rot), s = Math.sin(b.rot), x = b.x + u * b.w * 0.38 * c + v * b.d * 0.38 * s, z = b.z - u * b.w * 0.38 * s + v * b.d * 0.38 * c; f.box('#b9bcbc', 0.35, roof - 0.5 - height(x, z), 0.35, x, height(x, z), z, b.rot, S.prop, r); if (inside(BOUNDARY, x, z)) walls.push({ x0: x - 0.2, x1: x + 0.2, z0: z - 0.2, z1: z + 0.2, h: roof }); }
      continue;
    }
    const pitched = (h.kind === 'house' || h.kind === 'temple') && full > 0.72 && tall < 16;
    if (pitched) { const ridge = Math.max(h.top + up, roof + Math.min(b.w, b.d) * 0.2), eave = Math.max(base + 2.5, roof - Math.min(1.6, Math.min(b.w, b.d) * 0.16)); f.extrude(wall, h.pts, { foot, base, top: eave }, st, r, side, null); note(h.pts, { foot, top: eave }); f.hipped(pick(TILES, r2 * 7.3), b.x, b.z, b.w, b.d, b.rot, eave, Math.min(ridge, eave + Math.min(b.w, b.d) * 0.42), r < 0.5 ? 0.9 : 0.15, 0.4, r); }
    else {
      f.extrude(wall, h.pts, { foot, base, top: roof }, st, r, side, b); note(h.pts, { foot, top: roof }); if (!lite && seen(b.x, b.z, 95)) tops.push({ ...b, pts: h.pts, y: roof, base, seed: r });
      // Khối cao hơn phần mái chung (tháp trên đế, tầng lùi), rồi buồng thang máy, bể nước tới đúng điểm cao nhất đo được
      const low = Math.min(b.w, b.d), high = h.high + up - roof; let [cx, cz] = [b.x, b.z]; if (!inside(h.pts, cx, cz)) { cx = front.mx - front.nx * low * 0.3; cz = front.mz - front.nz * low * 0.3; }
      let at = roof; const core = inside(h.pts, cx, cz);
      if (core && high > 2 && low > 8) { const e = h.pts.map(([x, z]): XZ => [cx + (x - cx) * 0.56, cz + (z - cz) * 0.56]); f.extrude(wall, e, { foot: roof, base, top: roof + high }, st, r, (i) => [side(i)[0], 0], b); note(e, { foot: roof, top: roof + high }); at = roof + high; }
      const cap = Math.min(h.top + up - at, 9); if (core && cap > 1.6 && low > 5) f.box(wall, Math.min(b.w * 0.28, 12), cap, Math.min(b.d * 0.34, 9), cx, at, cz, b.rot, S.prop, r);
      if (h.mark) survey[h.mark] = { x: b.x, z: b.z, rot: (b.rot * 180) / Math.PI, top: at === roof && cap > 1.6 && high < 2 ? Math.max(h.high + up, roof) : at };
      if (tall > 58) f.light('#ff2418', 3, b.x, h.top + up + 1.5, b.z, true, r * 6);
    }
    if (h.pts.some(([x, z]) => inside(BOUNDARY, x, z)) || inside(BOUNDARY, b.x, b.z)) walls.push(...solid(h.pts, roof));
  }
  const group = facades(sky, [...kits.values()], undefined, !lite); return { group, walls, fronts, tops, triangles: [...kits.values()].reduce((s, f) => s + f.triangles, 0) };
}
/** Khối chặn theo móng: nhà gần vuông vắn thì một khối, nhà nhiều góc thì từng bức tường dày. */
export function solid(pts: readonly XZ[], h: number): Collider[] {
  const b = box(pts), rect = (x: number, z: number, w: number, d: number, a: number): Collider => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, a });
  if (area(pts) > b.w * b.d * 0.93) return [rect(b.x, b.z, b.w, b.d, b.rot)];
  return pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length], w = Math.hypot(q[0] - p[0], q[1] - p[1]); return w < 0.15 ? [] : [rect((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, w + 0.3, 0.5, Math.atan2(-(q[1] - p[1]), q[0] - p[0]))]; });
}

/** Tim đường cao tốc vòng trong (C1) phía nam tháp: trung bình hai làn ngược chiều trên bản đồ. */
function loop(): XZ[] {
  const decks = roads.filter((r) => r.kind === 'viaduct' && r.lanes === 2).map((r) => r.pts); if (decks.length < 2) return [];
  const main = [...decks].sort((a, b) => b.length - a.length), one = main[0], rest = main.slice(1), out: XZ[] = [];
  for (const [x, z] of one[0][0] < one[one.length - 1][0] ? one : [...one].reverse()) { let best: XZ | null = null, d = 40; for (const l of rest) { const q = along(l, x, z); if (q.d < d) { d = q.d; let g = 1e9; for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], ux = b[0] - a[0], uz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1))), px = a[0] + ux * t, pz = a[1] + uz * t, e = Math.hypot(px - x, pz - z); if (e < g) { g = e; best = [px, pz]; } } } } out.push(best ? [(x + best[0]) / 2, (z + best[1]) / 2] : [x, z]); }
  return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 18);
}
/** Các tuyến cao tốc trên cao, theo toạ độ cảnh. Tuyến đầu là vòng trong C1: đoạn uốn sát phía nam tháp theo đúng bản đồ, nối tiếp theo phương vị thật. */
export const EXPRESS: XZ[][] = (() => {
  const P = (deg: number, dist: number) => bearing(deg, dist, COMPASS), tail = loop().filter((p) => p[0] < 200), bay = tail[0] ?? P(121, 1240);
  return [
    [P(50, 4200), P(56, 2300), P(88, 1500), P(108, 1330), ...tail, [380, -638], [431, -634], [595, -545], [703, -381], [728, -240], [732, -138], [825, 91], P(318, 820), P(350, 1500), P(8, 2300), P(26, 3700), P(30, 5200)],
    [bay, P(148, 1650), P(166, 2600), P(178, 5200)], [[595, -545], P(246, 1500), P(236, 3000), P(228, 5200)], [P(318, 820), P(290, 1300), P(277, 1900), P(268, 3200), P(262, 5200)],
  ];
})();
/** Thành phố từ vành nhà thật tới chân trời, đúng phương vị thật. Chỗ có số đo thật để trống cho nhà thật. */
export function farCity(sky: Sky, lite: boolean): THREE.Group {
  return cityCarpet(sky, towerCity({
    rot: COMPASS, center: [(OUTER.x0 + OUTER.x1) / 2, (OUTER.z0 + OUTER.z1) / 2], y: CITY_Y, lite, lod: [760, 1250, 2600, 5300], express: EXPRESS,
    zones: [{ kind: 'empty', shape: { x0: OUTER.x0 + 6, x1: OUTER.x1 - 6, z0: OUTER.z0 + 6, z1: OUTER.z1 - 6 } }],
  })).group;
}
