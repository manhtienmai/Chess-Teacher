import * as THREE from 'three';
import { clamp, lerp, noise2, smooth } from '../../core/math';
import type { Path } from '../nature';
import type { Area } from '../region';

/*
 * Bản đồ bờ bắc hồ Kawaguchi. -Z nhìn qua hồ tới núi Phú Sĩ (tức hướng nam ngoài đời), nên bên trái là phía đông.
 * Đúng thứ tự thật dọc bờ: mũi Ubuyagasaki và cây cầu lớn ở phía đông (trái), rồi hàng anh đào, công viên Oishi ở phía tây (phải).
 * Đường ray, nhà cửa, lối đi, va chạm và mặt đất đều lấy số liệu từ đây.
 */
type Pt = readonly [number, number];
export type Rect = { x0: number; x1: number; z0: number; z1: number };

/** Đường cong trơn qua các mốc (Hermite, tiếp tuyến Fritsch–Carlson nên không vọt quá mốc), tra bảng từng mét. */
function profile(p: readonly Pt[]) {
  const n = p.length, s = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => (i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (2 * s[i - 1] * s[i]) / (s[i - 1] + s[i])));
  const x0 = p[0][0], x1 = p[n - 1][0], N = Math.round(x1 - x0), table = new Float32Array(N + 1);
  for (let k = 0, i = 0; k <= N; k++) {
    const x = Math.min(x0 + k, x1);
    while (i < n - 2 && x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t;
    table[k] = p[i][1] * (1 + 2 * t) * u * u + m[i] * h * t * u * u + p[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * u;
  }
  return (x: number) => { const q = clamp(x - x0, 0, N - 0.001), i = Math.floor(q); return lerp(table[i], table[i + 1], q - i); };
}

// ——— Bờ hồ ———
/** Mép nước z = shore(x). */
export const shore = profile([
  [-900, 96], [-620, 78], [-430, 66], [-320, 56], [-252, 38], [-222, 15], [-206, -9], [-191, -27], [-175, -33], [-161, -26], [-149, -9], [-137, 6], [-118, 14], [-96, 13.4], [-70, 9.5], [-45, 4.5], [-20, 0.6],
  [0, -0.6], [20, -1], [42, -3.4], [70, -7.4], [98, -9], [122, -6.5], [142, 1], [164, 13], [215, 25], [330, 36], [520, 54], [900, 84],
]);
/** Khoảng cách tới mép nước: dương là trên bờ. */
export function shoreDist(x: number, z: number) {
  const k = (shore(x + 0.8) - shore(x - 0.8)) / 1.6;
  return (z - shore(x)) / Math.sqrt(1 + k * k);
}
/** Bãi sỏi thoải giữa bến gỗ và bến tàu. */
export const beach = (x: number) => smooth(4, 9, x) * smooth(24, 18, x);

// ——— Công trình ———
/** Trục ngắm chính: ga → cầu gỗ → đỉnh núi. */
export const PIER = { x: 0, half: 1.05, z0: -27, z1: 3.4, y: 0.72, end: { x0: -2.2, x1: 2.2, z0: -27, z1: -23 } };
export const SWAN_DOCK = { y: 0.5, walk: { x0: -35.1, x1: -33.1, z0: -15, z1: 5 }, tee: { x0: -47.5, x1: -20.5, z0: -15.8, z1: -13.8 } };
export const BOAT_DOCK = { y: 0.86, walk: { x0: 32, x1: 34.2, z0: -16, z1: 1.6 }, tee: { x0: 23.5, x1: 46, z0: -17.2, z1: -15 } };
/** Mặt nền phẳng dưới các công trình: [vùng, độ cao, bề rộng mép vuốt]. */
export const PLAZA_Y = 2.2;
export const PLATFORM = { x0: -21, x1: 25, z0: 53.4, z1: 57.6, y: PLAZA_Y + 0.75, stepX: 4.2 };
export const RAIL_Z = 59.25;
export const TUNNEL_X = 150;
export const RYOKAN = { x: -50, z: 53 };
export const CAFE = { x: 98, z: 40.5, y: 3.5 };
/** Sàn gỗ, thềm đá nằm ngoài khối va chạm: cỏ và bụi cây phải tránh. */
export const FLOORS: Rect[] = [{ x0: 92.6, x1: 103.4, z0: 32.8, z1: 38 }, { x0: 127.9, x1: 133.4, z0: -1, z1: 4.6 }, { x0: -56.2, x1: -48.8, z0: 43.2, z1: 48.6 }, { x0: -29.4, x1: -23.8, z0: 37.5, z1: 42 }, { x0: -21, x1: -5.8, z0: 42, z1: 51.2 }, { x0: -22, x1: 26, z0: 52, z1: 62.4 }];
const PADS: [Rect, number, number][] = [
  [{ x0: -22, x1: 26, z0: 34, z1: 58 }, PLAZA_Y, 14],
  [{ x0: -28, x1: TUNNEL_X + 6.4, z0: 56.5, z1: 62.4 }, PLAZA_Y, 4],
  [{ x0: -72, x1: -30, z0: 40, z1: 64 }, 2.4, 9],
  [{ x0: 86, x1: 110, z0: 33, z1: 47 }, CAFE.y, 9],
];

/** Miếu nhỏ trên mũi Ubuyagasaki, và cổng torii bắc qua lối vào miếu. */
export const HOKORA_AT = { x: -176.2, z: -22.6 };
export const CAPE_TORII = { x: -167.8, z: -17.7, ry: 1.03, w: 2.5 };
/** Người chụp ảnh ở mũi đá. */
export const SHUTTERBUG = { x: -187.5, z: -23.2 };

// ——— Sườn đồi Misaka và lối lên cổng trời ———
/** Chân đồi z = foot(x). */
export const foot = profile([
  [-900, 130], [-430, 100], [-300, 86], [-240, 66], [-205, 38], [-186, 28], [-168, 42], [-150, 50], [-120, 53], [-92, 57], [-74, 68], [-24, 71], [0, 70], [60, 68], [118, 65], [138, 50], [158, 40], [215, 52], [330, 66], [520, 88], [900, 124],
]);
/** Khoảng đất trống trên đồi. Cổng quay đúng về đỉnh núi. */
export const CLEARING = { x: -106, z: 122, rx: 8.5, rz: 6.6, /** Lưng khoảng trống lùi sâu vào đồi để camera có chỗ lùi. */ deep: 13, y: 38 };
/** Bậc đá dẫn lên gò cổng: người càng bước lên, núi càng dâng cao trong khung cổng. */
export const STAIR = { z0: 119.6, z1: 122, n: 7, rise: 1.47, half: 2.5 };
export const GATE = { x: -106.1, z: 117.4, w: 4.6, h: 5.9, y: CLEARING.y + STAIR.rise };
/** Gò cổng nhô trên nền khoảng trống bao nhiêu mét. */
const knoll = (x: number, z: number) => STAIR.rise * smooth(4.5, 3.3, Math.abs(x - GATE.x)) * clamp((STAIR.z1 - z) / (STAIR.z1 - STAIR.z0), 0, 1) * smooth(112.8, 114.6, z);
/** Rào gỗ hai bên gò: z theo khoảng cách ngang tới tim cổng. */
export const railZ = (u: number) => 117.9 + Math.max(0, u - 4) * 0.42;
/** Khúc quanh đầu tiên trên lối mòn mở ra mặt hồ: chỗ thoáng thấy núi trước khi tới cổng, có ghế ngồi và biển 富士見. */
export const BEND = { x: -129.8, z: 84.2 };
/** Lối mòn: [x, z, độ cao]. Các khúc quanh gần như bằng phẳng, độ dốc dồn vào những đoạn thẳng. */
const TRAIL: readonly (readonly [number, number, number])[] = [
  [-128, 21, 1.6], [-133, 38, 1.9], [-141, 53, 3.1], [-155, 60.5, 6], [-165, 67, 9.2], [-158, 75.5, 10.6], [-143, 79.5, 14.6], [-129, 84.5, 18.9], [-131, 93.5, 20.3], [-145, 97.5, 24.8], [-159, 103.5, 29.3], [-155.5, 112, 30.8], [-141, 117, 34.6], [-124, 121.5, 37.4], [-112, 123.5, 38], [-105, 123.5, 38],
];
export const TRAIL_PATH: Path = { w: 2.3, pts: TRAIL.map(([x, z]) => [x, z]) };
/** Tim lối mòn đã chia nhỏ, cùng một đường cong với `pathMesh`. */
export interface Step { x: number; z: number; y: number; dx: number; dz: number; s: number }
export const TRAIL_STEPS: readonly Step[] = (() => {
  const c = new THREE.CatmullRomCurve3(TRAIL.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.2), len = c.getLength(), n = Math.round(len / 0.7);
  c.arcLengthDivisions = 800; c.updateArcLengths();
  const L = c.getLengths(800), at = TRAIL.map(([, , y], i) => [L[Math.round((i / (TRAIL.length - 1)) * 800)], y] as const), y = profile(at);
  return Array.from({ length: n + 1 }, (_, i) => { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n), s = (i / n) * len; return { x: p.x, z: p.z, y: y(s), dx: t.x, dz: t.z, s }; });
})();
/** Điểm gần nhất trên lối mòn: [khoảng cách, độ cao, thứ tự]. */
export function trailAt(x: number, z: number): [number, number, number] {
  let best = 1e9, k = 0;
  if (x < -182 || x > -92 || z < 8 || z > 140) return [99, 0, 0];
  for (let i = 0; i < TRAIL_STEPS.length; i++) { const p = TRAIL_STEPS[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; k = i; } }
  // Nội suy giữa hai mốc để mặt đường không giật bậc
  const p = TRAIL_STEPS[k], along = (x - p.x) * p.dx + (z - p.z) * p.dz, q = TRAIL_STEPS[clamp(k + Math.sign(along), 0, TRAIL_STEPS.length - 1)];
  return [Math.sqrt(best), lerp(p.y, q.y, clamp(Math.abs(along) / 0.7, 0, 1)), k];
}

/** Đồi dốc khoảng 30° ở chân rồi thoải dần, có khe và sống núi. */
function hill(x: number, z: number) {
  const e = z - foot(x);
  if (e <= 0) return 0;
  const run = (e * e) / (e + 8), trail = smooth(-185, -165, x) * smooth(-60, -84, x) * smooth(260, 170, z);
  const lumpy = 0.72 + 0.55 * noise2(x * 0.011 + 3, z * 0.007) + 0.22 * noise2(x * 0.032, z * 0.02 + 8);
  return 155 * (1 - Math.exp(-run / 260)) * lerp(lumpy, 1.15, trail) + 26 * smooth(90, 330, e) * noise2(x * 0.006 + 20, 4);
}
const rectDist = (r: Rect, x: number, z: number) => Math.hypot(Math.max(r.x0 - x, x - r.x1, 0), Math.max(r.z0 - z, z - r.z1, 0));
export const clearing = (x: number, z: number) => Math.hypot((x - CLEARING.x) / CLEARING.rx, (z - CLEARING.z) / (z > CLEARING.z ? CLEARING.deep : CLEARING.rz));

/** Mặt đất trần: đáy hồ, kè cỏ, mũi đá, nền nhà, sườn đồi. Mặt nước ở y = 0. */
export function height(x: number, z: number): number {
  const d = shoreDist(x, z);
  if (d < 0) return Math.max(-3.4, d * 0.34);
  let h = 1.15 * (1 - Math.exp(-d / lerp(1.25, 3.4, beach(x)))) + 0.011 * Math.min(d, 70);
  // Mũi Ubuyagasaki: gò đá vồng lên giữa nước
  const cx = (x + 178) / 17, cz = (z + 13) / 20;
  h += 2.7 * Math.exp(-(cx * cx + cz * cz) * 1.3) * smooth(0.3, 7, d);
  // Công viên hoa thoải dần về phía nước
  h += 1.5 * smooth(9, 34, d) * smooth(42, 58, x) * smooth(150, 128, x);
  h += hill(x, z);
  for (const [r, y, m] of PADS) { const e = rectDist(r, x, z); if (e < m) h = lerp(y, h, smooth(0, m, e)); }
  if (x < -90 && z > 14) {
    const [e, y] = trailAt(x, z);
    if (e < 6.4) h = lerp(y, h, smooth(2.5, 6.4, e));
    const c = clearing(x, z);
    if (c < 1.7) h = lerp(CLEARING.y, h, smooth(1, 1.7, c)) + knoll(x, z);
  }
  return h;
}

// ——— Lối đi ———
/** Sàn ngắm cảnh cuối vườn hoa: lối dạo đổ thẳng vào đây. */
export const LOOKOUT = { x: 130.6, z: 1.8, half: 2.6 };
/** Lối dạo giữa vườn hoa, uốn như dòng suối. */
export const gardenWalk = (x: number) => lerp(shore(x) + 15.6 + 3.1 * Math.sin((x - 50) * 0.078), LOOKOUT.z + 0.9, smooth(114, 128, x));
const along = (x0: number, x1: number, step: number, f: (x: number) => number): [number, number][] => { const n = Math.max(1, Math.round(Math.abs(x1 - x0) / step)); return Array.from({ length: n + 1 }, (_, i) => { const x = lerp(x0, x1, i / n); return [x, f(x)]; }); };
/** Lối dưới hàng anh đào chạy song song mép nước. */
export const sakuraWalk = (x: number) => shore(x) + 5.6;
/**
 * Các ô cửa nhìn ra núi dọc vòm hoa, cách nhau khoảng 16 m. Giữa hai ô là một cây nghiêng mặt nước (`LAKESIDE`),
 * nên đi chừng hai mươi mét lại gặp một bức "anh đào và Phú Sĩ" mới: 0 bến thiên nga, 1 cành là vắt ngang đỉnh núi,
 * 2 ghế cho hai người, 3 thiên nga hồng bơi qua, 4 thuyền đầy cánh hoa, 5 điểm ngắm, 6 dây đèn lồng soi nước.
 */
export const WINDOWS = [-34.4, -50, -66, -83, -99.5, -113.6, -128] as const;
export const LAKESIDE = [-26.6, -42.2, -58, -74.6, -91.2, -106.6, -120.8, -135.4] as const;
/** Trong khoảng nhìn của một ô cửa. */
export const inWindow = (x: number, pad: number) => WINDOWS.some((w) => Math.abs(w - x) < pad);
/** Đèn bonbori đứng cạnh gốc cây phía hồ và sau hàng cây trong, để giữa ô cửa và trước ống kính luôn trống. */
export const BONBORI: Pt[] = LAKESIDE.flatMap((x, i): Pt[] => (i === 0 ? [[-36.8, sakuraWalk(-36.8) - 2]] : i === 1 ? [[x + 2.1, sakuraWalk(x + 2.1) - 2], [x, sakuraWalk(x) + 9.6]] : [[x + 3, sakuraWalk(x + 3) - 2], [x - 3, sakuraWalk(x - 3) - 2], [x, sakuraWalk(x) + 9.6]]));
/** Trục chính từ ga ra cầu gỗ. */
export const AVENUE: Path = { w: 8.4, pts: [[0, 53.6], [0, 30], [0, 6.2]] };
export const PATHS: { stone: Path[]; gravel: Path[]; cape: Path[]; earth: Path[] } = {
  // Lối chính chạy suốt từ vòm hoa qua bến gỗ tới cuối vườn; các nhánh luồn mép dưới nó nên chỗ nối liền lạc
  stone: [
    { w: 3.4, pts: [[-26, 6.7], [-12, 6.2], [0, 5.9], [14, 6.2], [30, 4.7], [41, 4.6], [48, 7.4], ...along(55, LOOKOUT.x - LOOKOUT.half + 0.2, 6, gardenWalk)] },
    AVENUE,
    { w: 2.8, pts: [[-2.5, 36], [-20, 35.4], [-40, 36.4], [-56, 35.6], [-69, 30], [-78, 23.4], [-84.6, 20.2]] },
    { w: 2.6, pts: [[0, 5.6], [0, 0.3]] }, // tới tận tấm ván đầu tiên còn nổi trên cỏ
    { w: 2.2, pts: [[33.1, 4.6], [33.1, -0.95]] },
    { w: 2.8, pts: [[-52.5, 35], [-52.5, 44]] },
    { w: 2.4, pts: [[2.6, 27], [20, 24.4], [36, 19], [47, 14.4], [56, 12.2]] },
    { w: 2.2, pts: [[68, gardenWalk(68)], [73, 21], [84, 29], [97, 31.4], [110, 28.6], [119, 20], [123, gardenWalk(123)]] },
  ],
  gravel: [
    { w: 3.1, pts: along(-23, -133, 9, sakuraWalk) },
    { w: 2.2, pts: [[-34.1, 7.8], [-34.1, 4.4]] },
  ],
  // Qua hàng anh đào, lối đi hẹp dần rồi thành vệt đất mòn trên mũi đá
  cape: [{ w: 2, pts: [[-131, sakuraWalk(-131)], [-137, 11.2], [-141.6, 7.8], [-147, 2.6], [-154, -7], [-162, -14], [-169.5, -18.4], [-175.6, -19.2]] }],
  earth: [TRAIL_PATH, { w: 2.2, pts: [[-127.4, sakuraWalk(-127.4) + 1.2], [-128, 21.4]] }, { w: 3, pts: [[CLEARING.x, CLEARING.z + 4.6], [GATE.x, STAIR.z1 + 0.1]] }],
};
export const ALL_PATHS: Path[] = [...PATHS.stone, ...PATHS.gravel, ...PATHS.cape, ...PATHS.earth];
/** Khoảng cách tới mép lối đi gần nhất, âm khi đang trên lối. */
export function wayDist(x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < SEGMENTS.length; i += 6) {
    const px = x - SEGMENTS[i], pz = z - SEGMENTS[i + 1], dx = SEGMENTS[i + 2], dz = SEGMENTS[i + 3], t = Math.min(1, Math.max(0, (px * dx + pz * dz) * SEGMENTS[i + 4])), ex = px - dx * t, ez = pz - dz * t, d = Math.sqrt(ex * ex + ez * ez) - SEGMENTS[i + 5];
    if (d < best) best = d;
  }
  return best;
}
/** Mọi đoạn thẳng của lối đi, trải phẳng để tra hàng chục nghìn lần lúc dựng cảnh: gốc, hướng, nghịch đảo bình phương độ dài, nửa bề rộng. */
const SEGMENTS = new Float64Array(ALL_PATHS.flatMap((p) => p.pts.slice(1).flatMap(([bx, bz], i) => { const [ax, az] = p.pts[i], dx = bx - ax, dz = bz - az; return [ax, az, dx, dz, 1 / (dx * dx + dz * dz), p.w / 2]; })));

// ——— Luống hoa ———
export type Bloom = 'phlox' | 'tulip' | 'rape' | 'lavender';
/** Mỗi luống là một dải uốn theo lối dạo: từ `a(x)` tới `b(x)` theo z. */
export interface Bed { kind: Bloom; x0: number; x1: number; a: (x: number) => number; b: (x: number) => number }
const wave = (x: number, k: number, p: number, amp: number) => amp * Math.sin(x * k + p);
export const BEDS: Bed[] = [
  { kind: 'phlox', x0: 55, x1: 121.5, a: (x) => shore(x) + 4.6 + wave(x, 0.13, 1, 0.5), b: (x) => gardenWalk(x) - 1.75 - 1.6 * smooth(113, 121, x) },
  { kind: 'tulip', x0: 72, x1: 118, a: (x) => gardenWalk(x) + 1.75, b: (x) => gardenWalk(x) + 1.75 + 5.2 * smooth(72, 80, x) * smooth(118, 108, x) },
  { kind: 'rape', x0: 80, x1: 114, a: (x) => gardenWalk(x) + 8.2, b: (x) => gardenWalk(x) + 8.2 + 3.8 * smooth(80, 88, x) * smooth(114, 106, x) },
  { kind: 'lavender', x0: 54, x1: 70, a: (x) => gardenWalk(x) + 3.4, b: (x) => gardenWalk(x) + 3.4 + 9.5 * smooth(54, 57, x) * smooth(70, 66, x) },
  { kind: 'lavender', x0: 125, x1: 134, a: () => 7.6, b: (x) => 7.6 + 8.6 * smooth(125, 127, x) * smooth(134, 131, x) },
];
/** Âm khi nằm trong luống. */
export const bedDist = (b: Bed, x: number, z: number) => { const c = clamp(x, b.x0, b.x1), a = b.a(c), e = b.b(c); return Math.max(b.x0 - x, x - b.x1, (a - z) * 0.92, (z - e) * 0.92, a > e ? 0.1 : -9); };
export const inBed = (x: number, z: number) => BEDS.find((b) => bedDist(b, x, z) < 0);

// ——— Phạm vi đi lại ———
/** Ranh giới phía sau đồng bằng ven hồ. */
const back = profile([
  [-197, -8], [-186, -1], [-176, 3], [-165, 10], [-154, 22], [-142, 32], [-124, 32], [-104, 30], [-86, 30], [-75, 37], [-66, 41], [-30, 41], [-25, 57], [23, 57], [27, 43], [50, 40], [78, 42], [114, 42], [128, 36], [141, 24],
]);
const slab = (r: Rect, x: number, z: number, inset = 0.3) => Math.max(r.x0 + inset - x, x - r.x1 + inset, r.z0 + inset - z, z - r.z1 + inset);
/** Âm ở nơi đi được; dương là số mét đã vượt ra ngoài. */
export function outside(x: number, z: number): number {
  const d = shoreDist(x, z), plain = Math.max(0.85 - 0.5 * beach(x) - d, (z - back(x)) * 0.7, -194 - x, x - 137);
  const pier = Math.min(slab({ x0: PIER.x - PIER.half, x1: PIER.x + PIER.half, z0: PIER.z0, z1: PIER.z1 + 3 }, x, z, 0.24), slab(PIER.end, x, z));
  const swan = Math.min(slab(SWAN_DOCK.walk, x, z), slab(SWAN_DOCK.tee, x, z)), boat = Math.min(slab({ ...BOAT_DOCK.walk, z1: 4 }, x, z), slab(BOAT_DOCK.tee, x, z));
  const [e] = trailAt(x, z), u = Math.abs(x - GATE.x), shut = Math.min(lerp(STAIR.z1 + 0.15, railZ(u) + 0.5, smooth(3.4, 4.8, u)) - z, u - (STAIR.half - 0.35)); // rào gỗ và sườn gò: chỉ lên cổng bằng bậc đá
  const hillside = Math.min(e - 1.45, Math.max((clearing(x, z) - 0.86) * CLEARING.rz, z - CLEARING.z - 6.4, shut));
  let free = Math.min(plain, pier, swan, boat, hillside);
  for (const b of BEDS) free = Math.max(free, -bedDist(b, x, z) + 0.15);
  return free;
}

const deck = (r: Rect, x: number, z: number) => x > r.x0 - 0.1 && x < r.x1 + 0.1 && z > r.z0 - 0.1 && z < r.z1 + 0.1;
export const onWood = (x: number, z: number) => (Math.abs(x - PIER.x) < PIER.half && z < 2.6 && z > PIER.z0) || deck(PIER.end, x, z) || deck(SWAN_DOCK.walk, x, z) || deck(SWAN_DOCK.tee, x, z) || deck(BOAT_DOCK.walk, x, z) || deck(BOAT_DOCK.tee, x, z);

/** Chỗ đặt chân: tính cả cầu gỗ, bến và sân ga. Trên mặt nước trả về mặt hồ để camera không chìm. */
export function groundAt(x: number, z: number): number {
  const h = height(x, z);
  if (z < 7) {
    const ramp = (y: number, z1: number) => lerp(y, Math.max(h, y), smooth(z1 - 1.7, z1, z));
    if (Math.abs(x - PIER.x) < PIER.half + 0.1 && z > PIER.z0 - 0.1 && z < PIER.z1) return Math.max(h, PIER.y); // ván chìm dần dưới lối đá
    if (deck(PIER.end, x, z)) return PIER.y;
    if (deck(SWAN_DOCK.walk, x, z)) return ramp(SWAN_DOCK.y, SWAN_DOCK.walk.z1);
    if (deck(SWAN_DOCK.tee, x, z)) return SWAN_DOCK.y;
    if (deck(BOAT_DOCK.walk, x, z)) return Math.max(h, BOAT_DOCK.y);
    if (deck(BOAT_DOCK.tee, x, z)) return BOAT_DOCK.y;
  }
  if (z > PLATFORM.z0 - 1.2 && z < PLATFORM.z1 + 0.3 && x > PLATFORM.x0 && x < PLATFORM.x1) {
    if (z >= PLATFORM.z0) return PLATFORM.y;
    if (Math.abs(x) < PLATFORM.stepX) return lerp(h, PLATFORM.y, smooth(PLATFORM.z0 - 1.2, PLATFORM.z0, z));
  }
  return Math.max(h, 0.12);
}

// ——— Khu vực ———
const AREAS: (Area & { hit: (x: number, z: number) => boolean })[] = [
  { id: 'torii', ja: '天空の鳥居', kana: 'てんくうのとりい', romaji: 'Tenkū no torii', vi: 'Cổng torii giữa trời', hit: (x, z) => x < -90 && z > 32 },
  { id: 'misaki', ja: '産屋ヶ崎', kana: 'うぶやがさき', romaji: 'Ubuyagasaki', vi: 'Mũi đá Ubuyagasaki', hit: (x) => x < -143 },
  { id: 'sakura', ja: '桜並木', kana: 'さくらなみき', romaji: 'Sakura namiki', vi: 'Hàng anh đào ven hồ', hit: (x) => x < -21 },
  { id: 'eki', ja: '河口湖駅', kana: 'かわぐちこえき', romaji: 'Kawaguchiko-eki', vi: 'Ga Kawaguchiko', hit: (x, z) => x < 28 && z > 22 },
  { id: 'kohan', ja: '湖畔', kana: 'こはん', romaji: 'Kohan', vi: 'Ven hồ', hit: (x) => x < 48 },
  { id: 'koen', ja: '大石公園', kana: 'おおいしこうえん', romaji: 'Ōishi Kōen', vi: 'Công viên hoa Ōishi', hit: () => true },
];
export const areaAt = (x: number, z: number): Area => AREAS.find((a) => a.hit(x, z))!;
