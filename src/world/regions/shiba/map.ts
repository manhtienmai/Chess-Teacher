import raw from './map-data.json' with { type: 'json' };
import type { XZ } from '../../../core/path';

/**
 * Bản đồ thật của khu quanh Tháp Tokyo, đọc từ `map-data.json` (sinh bởi `node tools/tower/bake.mjs`).
 * Hệ trục: gốc ở tâm tháp, 1 đơn vị = 1 m, +Z = phương vị 34°, +X = 304°, y = mực nước biển − 3 m.
 */
export type { XZ };
export type HouseKind = 'office' | 'shop' | 'hotel' | 'house' | 'flats' | 'shophouse' | 'public' | 'other' | 'roof' | 'temple';
export type RoadKind = 'trunk' | 'primary' | 'secondary' | 'tertiary' | 'street' | 'service' | 'viaduct';
export type WayKind = 'footway' | 'sidewalk' | 'crossing' | 'steps';
export type LineKind = 'wall' | 'retaining' | 'fence' | 'hedge' | 'guard' | 'trees' | 'bollard';
export type AreaKind = 'forest' | 'grass' | 'park' | 'water' | 'cemetery' | 'parking' | 'sand' | 'building-site' | 'pool' | 'precinct';
export type PointKind = 'tree' | 'lamp' | 'signal' | 'bus' | 'toro' | 'memorial' | 'pole';
/** Công trình có bản dựng riêng: không dựng khối chung. */
export type Mark = keyof typeof raw.marks;
export type RoadName = keyof typeof raw.named;

/** `roof`: độ cao phần lớn mái. `high`: mái của khối cao (cao hơn 90% diện tích). `top`: điểm cao nhất. Đều là y tuyệt đối. */
export interface House { kind: HouseKind; floors: number; roof: number; high: number; top: number; pts: XZ[]; mark?: Mark }
export interface Road { kind: RoadKind; lanes: number; oneway: boolean; width: number; high: number; pts: XZ[] }
/** `width`, `steps` là 0 khi bản đồ không ghi. */
export interface Way { kind: WayKind; width: number; steps: number; bridge: boolean; pts: XZ[] }
export interface Line { kind: LineKind; tall: number; pts: XZ[] }
export interface Area { kind: AreaKind; pts: XZ[] }
export interface Point { kind: PointKind; ginkgo: boolean; x: number; z: number }

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', CODE = new Uint8Array(128);
for (let i = 0; i < 64; i++) CODE[B64.charCodeAt(i)] = i;
/** Đọc lần lượt các số nguyên mã hoá VLQ. */
const reader = (s: string) => { let p = 0; return () => { let v = 0, k = 0, d: number; do { d = CODE[s.charCodeAt(p++)]; v |= (d & 31) << k; k += 5; } while (d & 32); return v & 1 ? -(v >>> 1) : v >>> 1; }; };

function items<T>(s: string, make: (next: () => number) => { o: T; n: number }): (T & { pts: XZ[] })[] {
  const next = reader(s), out: (T & { pts: XZ[] })[] = []; let x = 0, z = 0;
  for (let c = next(); c > 0; c--) { const { o, n } = make(next), pts: XZ[] = []; for (let i = 0; i < n; i++) { x += next(); z += next(); pts.push([x / 10, z / 10]); } out.push(Object.assign(o as object, { pts }) as T & { pts: XZ[] }); }
  return out;
}

const K = raw.kinds;
export const houses: House[] = items(raw.houses, (n) => { const kind = K.house[n()] as HouseKind, floors = n(), roof = n(), high = roof + n(), top = high + n(); return { o: { kind, floors, roof: roof / 10, high: high / 10, top: top / 10 }, n: n() }; });
for (const [k, i] of Object.entries(raw.marks)) houses[i].mark = k as Mark;
export const roads: Road[] = items(raw.roads, (n) => ({ o: { kind: K.road[n()] as RoadKind, lanes: n(), oneway: n() === 1, width: n() / 10, high: n() }, n: n() }));
export const ways: Way[] = items(raw.ways, (n) => ({ o: { kind: K.way[n()] as WayKind, width: n() / 10, steps: n(), bridge: n() === 1 }, n: n() }));
export const lines: Line[] = items(raw.lines, (n) => ({ o: { kind: K.line[n()] as LineKind, tall: n() / 10 }, n: n() }));
export const areas: Area[] = items(raw.areas, (n) => ({ o: { kind: K.area[n()] as AreaKind }, n: n() }));
export const points: Point[] = items(raw.points, (n) => ({ o: { kind: K.point[n()] as PointKind, ginkgo: n() === 1 }, n: n() })).map(({ pts, ...p }) => ({ ...p, x: pts[0][0], z: pts[0][1] }));
/** Tim các con đường có tên trong spec, liền một mạch. */
export const named = raw.named as Record<RoadName, XZ[]>;
export const footTown = raw.foot as XZ[];
export const license = raw.license;
/** Móng của một công trình dựng riêng. */
/** Lối đi bản đồ không ghi nhưng ngoài đời có: đường mòn dưới đáy khe Momiji, và lối ra cầu thang bãi xe ngầm. */
const trail = (width: number, ...pts: XZ[]): Way => ({ kind: 'footway', width, steps: 0, bridge: false, pts });
ways.push(
  trail(2, [-139.4, -50], [-131, -48.5], [-123.5, -45.5], [-117.4, -40.6], [-110, -38], [-105.4, -35.4], [-104.7, -31], [-104.7, -24], [-105.4, -17], [-109, -7], [-113, 4], [-117, 14], [-118.6, 25], [-117.4, 38], [-117.2, 49], [-118, 57.7]),
  trail(1.8, [-104.7, -23.4], [-100.6, -21.8]),
  trail(1.8, [-123.5, -45.5], [-122.6, -56], [-119, -68], [-113.6, -76.6], [-111.4, -80.6], [-110.8, -85.8]),
  // Lên tới bia trên đỉnh gò Maruyama, và lối nối miếu Inari với đường lên đỉnh
  trail(1.8, [-403.8, -209.7], [-403.2, -202], [-402.6, -197.4]), trail(1.6, [-415, -218.3], [-414.4, -220.9], [-409.6, -221.4]),
  trail(2, [-121.8, -89.4], [-114.9, -84.1], [-112.8, -82.5], [-111.4, -80.6]),
);

/** Vườn trước khách sạn và góc công viên cạnh bốt cảnh sát: bản đồ để trống, ngoài đời là bãi cỏ có cây. */
areas.push(
  { kind: 'grass', pts: [[-157, 54.5], [-150.5, 60], [-141.5, 77], [-131.5, 96], [-121.5, 121], [-126.2, 123.9], [-140.3, 95.7], [-143.8, 97.5], [-149.2, 86.7], [-163, 93], [-167, 82], [-166, 64]] },
  { kind: 'park', pts: [[-120, 73], [-112, 94], [-105, 113], [-97, 96], [-92, 86], [-71, 72], [-68, 67.5], [-112, 69]] },
);
/** Ba mặt tường lăng Tokugawa mà bản đồ không vẽ, theo đường bao khu mộ. */
lines.push({ kind: 'wall', tall: 2, pts: [[-229.4, 60.6], [-231.4, 56], [-191.2, 36.6], [-183.7, 53]] });
lines.push({ kind: 'hedge', tall: 0.9, pts: [[-150, 61], [-142, 76.5], [-132, 96.5], [-121.8, 121]] });

export const mark = (k: Mark): House => houses[raw.marks[k]];

// ——— Địa hình ———
interface Grid { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array }
const grids: Grid[] = raw.land.map(({ d, ...g }) => {
  const next = reader(d), q = new Int32Array(g.nx * g.nz), h = new Float32Array(q.length);
  for (let k = 0; k < q.length; k++) { const i = k % g.nx, a = i ? q[k - 1] : 0, b = k >= g.nx ? q[k - g.nx] : 0; q[k] = next() + (i && k >= g.nx ? a + b - q[k - g.nx - 1] : a || b); h[k] = q[k] / 10; }
  return { ...g, h };
});
const sample = (g: Grid, x: number, z: number) => {
  const u = Math.min(g.nx - 1.001, Math.max(0, (x - g.x0) / g.step)), v = Math.min(g.nz - 1.001, Math.max(0, (z - g.z0) / g.step)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = i + j * g.nx;
  return (g.h[k] * (1 - a) + g.h[k + 1] * a) * (1 - b) + (g.h[k + g.nx] * (1 - a) + g.h[k + g.nx + 1] * a) * b;
};
const [fine, wide] = grids, FX = fine.x0 + (fine.nx - 1) * fine.step, FZ = fine.z0 + (fine.nz - 1) * fine.step;
/** Mặt đất thật theo số đo độ cao, chưa san nền: lưới 4 m trong khu chơi, nối êm sang lưới 12 m bên ngoài. */
export function terrain(x: number, z: number): number {
  const d = Math.min(x - fine.x0, FX - x, z - fine.z0, FZ - z); // vào sâu bao nhiêu so với mép lưới mịn
  return d <= 0 ? sample(wide, x, z) : d >= 12 ? sample(fine, x, z) : sample(wide, x, z) * (1 - d / 12) + (sample(fine, x, z) * d) / 12;
}

// ——— Hình học phẳng ———
const hull = (g: readonly XZ[]): XZ[] => {
  const p = [...g].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: XZ[]) => { const r: XZ[] = []; for (const q of l) { while (r.length > 1) { const [a, b] = r.slice(-2); if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break; r.pop(); } r.push(q); } return r.slice(0, -1); };
  return [...half(p), ...half(p.reverse())];
};
const boxes = new WeakMap<readonly XZ[], Readonly<{ x: number; z: number; w: number; d: number; rot: number }>>();
/** Hình chữ nhật nhỏ nhất bao quanh móng nhà, tính một lần cho mỗi móng. `rot`: góc quay (radian) quanh trục đứng, cạnh `w` theo hướng (cos, −sin). */
export function box(g: readonly XZ[]): Readonly<{ x: number; z: number; w: number; d: number; rot: number }> {
  const had = boxes.get(g); if (had) return had;
  const edge = hull(g); let best = { x: 0, z: 0, w: 1e9, d: 1e9, rot: 0 };
  for (let i = 0; i < edge.length; i++) {
    const p = edge[i], q = edge[(i + 1) % edge.length]; let a = Math.atan2(-(q[1] - p[1]), q[0] - p[0]); a -= Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
    const c = Math.cos(a), s = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const [x, z] of g) { const u = x * c - z * s, v = x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    if ((u1 - u0) * (v1 - v0) < best.w * best.d - 1e-6) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { x: u * c + v * s, z: -u * s + v * c, w: u1 - u0, d: v1 - v0, rot: a }; }
  }
  boxes.set(g, best); return best;
}
