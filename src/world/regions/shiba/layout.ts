import { clamp, smooth } from '../../../core/math';
import { along, inside, lengthOf, offset, resample, type XZ } from '../../../core/path';
import type { Area as Place } from '../../region';
import { areas, footTown, named, roads, terrain, ways, type Road } from './map';

/**
 * Bố cục khu quanh Tháp Tokyo theo bản đồ thật, tỉ lệ 1:1. Số đo và nguồn: docs/specs/khu-thap-tokyo.md.
 * Hệ trục: gốc ở tâm tháp, +Z = 34° (cửa chính, Tokyo Tower-dōri), −Z = 214°, +X = 304°, −X = 124° (chùa, ga). y = mực nước biển − 3 m.
 */
/** Phương vị thật mà trục −Z của cảnh nhìn tới. */
export const COMPASS = 214;
/** Sàn tầng 1 FootTown. */
export const TOWER_AT = { x: 0, y: 15.5, z: 0 };
/** Trục chùa: từ tam quan lên Đại Điện là đi theo +X rồi lệch góc này về phía −Z. */
export const TEMPLE_TURN = (27.3 * Math.PI) / 180;
/** Nền phẳng của thảm thành phố ở ngoài vùng có số đo. */
export const CITY_Y = 1;

export type Rect = { x0: number; x1: number; z0: number; z1: number };
/** Khu dựng chi tiết, và vành nhà thật bên ngoài. Bằng hai khung trong tools/tower/bake.mjs. */
export const INNER: Rect = { x0: -690, x1: 134, z0: -300, z1: 380 };
export const OUTER: Rect = { x0: -860, x1: 330, z0: -480, z1: 560 };

/** Ranh giới đi lại: bám mép vỉa hè, tường, hàng rào và mặt nhà thật; chỉ cắt ngang lòng đường ở chỗ phố chạy tiếp ra ngoài khu. */
export const BOUNDARY: XZ[] = [
  // Tokyo Tower-dōri: cắt ngang phố phía đông, rồi theo mặt nhà bên kia đường
  [99, 40], [99, 58], [93, 59.5], [46, 69.3], [14.5, 63], [-7, 63.6], [-14, 61], [-28, 62.4], [-33, 66], [-70.5, 69], [-60, 93],
  // Dải công viên bên Iwaida-dōri, cắt ngang đường, về theo vỉa hè khách sạn Tokyo Prince
  [-57, 108], [-56, 150], [-66, 214], [-84, 233], [-109, 225], [-104, 208], [-104, 195], [-111, 165], [-120, 126], [-132, 92], [-143, 71],
  // Mép bắc con đường cạnh chùa
  [-153.5, 54], ...offset(named.back, -4.6).slice(3, -1), [-397.5, 174.8],
  // Hibiya-dōri: vỉa hè phía Tokyo Prince, Nhị Thiên Môn, ga Onarimon
  [-396, 189], [-357, 266.5], [-343.4, 294.5], [-340.4, 300.6], [-334.6, 312.4], [-332, 318], [-321, 339], [-326, 350], [-359, 347.5], [-371, 331], [-387, 318], [-478, 152],
  // Phố Đại Môn
  [-484.5, 151.4], [-634, 229.6], [-647, 236.5], [-654.5, 222], [-648.5, 210.4], [-625, 199], [-565, 170.4], [-497, 137.3],
  // Dải công viên phía tây Hibiya-dōri, tường bể bơi, ga Shibakōen
  [-536.5, 40], [-530, 27], [-551.5, -17], [-563.5, -39], [-581, -73.5], [-588.5, -78], [-583, -91.4], [-608, -139], [-612, -147], [-619, -168], [-620, -180.5], [-597.5, -192],
  // Mép nam công viên, chân Park Tower
  [-597, -197.6], [-471, -261.6], [-420, -285.4], [-379, -294], [-371.5, -284], [-370.5, -262], [-356.5, -233], [-349, -227.5], [-349, -217], [-341, -216.5], [-341, -187], [-327.5, -177.6], [-294, -193.6], [-272, -186], [-244, -183.5], [-241, -153],
  // Sau bãi cỏ tròn ra Iwaida-dōri, sang đường rồi lên dốc một chiều
  [-227, -133], [-221.5, -119], [-215.5, -113.6], [-176, -133.5], [-177, -143.5], [-148.5, -152.6], [-139.5, -138.5], [-110, -108.9], [-67.5, -67.6],
  // Sân sau tháp và chân đồi
  [-58, -60.5], [-46, -63], [-12, -66], [5, -64], [20, -65], [30, -57.6], [50, -53.6], [72, -58], [77, -57],
];

// ——— San nền ———
/** Đường xe nằm trong khu dựng chi tiết, chạy trên mặt đất. */
export const streets: Road[] = roads.filter((r) => r.kind !== 'viaduct' && !r.high && r.pts.some(([x, z]) => x > INNER.x0 && x < INNER.x1 && z > INNER.z0 && z < INNER.z1));
/** Bậc thang ngoài trời: nền chạy đều từ đầu này tới đầu kia, bậc vẽ đè lên. Vị trí và số bậc theo bản đồ; bản đồ không ghi số bậc thì tính 16 cm một bậc. */
export interface Flight { pts: XZ[]; w: number; steps: number }
/** Bậc leo lên thềm nhà (quanh Quang Nhiếp Điện, cạnh Đại Điện) dựng cùng với nhà. */
const INDOOR: XZ[] = [[-376, 28], [-371, 37], [-327, 30], [-316, 53]];
/** Bệ chân tháp trong game rộng hơn móng trên bản đồ, nên lối tám bậc bên cạnh dời ra 1,5 m. */
const LEG_STAIR: XZ[] = [[-51.4, 48.9], [-51.2, 41], [-50.9, 36.6]];
/** Lối chính của chùa từ lưng tam quan tới chân bậc, và bậc rộng lên sân Đại Điện: rộng đúng khoảng trống giữa hai mảng cây trên bản đồ. */
export const APPROACH: XZ[] = [[-417.6, 105.5], [-361.2, 76.6]];
const GRAND: Flight = { pts: [[-360.6, 78.7], [-343, 69.6]], w: 17.6, steps: 15 };
export const FLIGHTS: Flight[] = ways.filter((w) => w.kind === 'steps' && !w.bridge && lengthOf(w.pts) > 1.5).flatMap(({ pts, width, steps }) => {
  const [a, b] = [pts[0], pts[pts.length - 1]], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
  if (!inside(BOUNDARY, x, z) || INDOOR.some((p) => Math.hypot(p[0] - x, p[1] - z) < 3)) return [];
  if (Math.hypot(x + 48.7, z - 43) < 3) return [{ pts: LEG_STAIR, w: 2.2, steps }];
  if (Math.hypot(x + 352.8, z - 72.2) < 3) return [GRAND];
  return [{ pts, w: width || (steps > 30 ? 3 : 2.2), steps: steps || Math.max(2, Math.round(Math.abs(terrain(...a) - terrain(...b)) / 0.16)) }];
});
/** Điểm này nằm trên bậc thang (nới thêm `pad` sang hai bên, bớt một chút ở hai đầu) hay không. */
export const onStair = (x: number, z: number, pad = 0) => FLIGHTS.some((f) => { const [a, b] = [f.pts[0], f.pts[f.pts.length - 1]]; return Math.abs(x - (a[0] + b[0]) / 2) < 45 && Math.abs(z - (a[1] + b[1]) / 2) < 45 && ((q) => q.d < f.w / 2 + pad && q.s > 0.8 && q.s < lengthOf(f.pts) - 0.8)(along(f.pts, x, z)); });
/** Mặt phẳng san sẵn: thềm, sân. `feather`: bề rộng dải nối êm ra nền xung quanh. */
interface Pad { poly: XZ[]; y: number; feather: number }
const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Sân trước FootTown: phía tây dốc êm ra vỉa hè, phía đông lõm dưới mặt đường nên có tường kè quanh. */
export const FORECOURT = { flat: rect(-47, 23, 3, 35), sunk: rect(3, 23, 39.4, 41.8) };
/** Bệ bê tông của chân tháp trước bên trái: mặt trên ngang sàn FootTown, cao hơn con dốc bên cạnh. */
export const LEG_BASE = { x0: -49.8, z0: 38.1, x1: -38.2, z1: 49.7 };
/** Vũng nước mưa trên sân nhỏ cuối vườn Prince: trục dài (ux, uz) chỉ thẳng về tháp. Chọn chỗ này vì mặt đất phẳng và thấy tháp từ 13 m trở lên (tools/tower/sight.mjs). */
export const PUDDLE = { x: -360, z: -61.3, y: 8.215, a: 4.4, b: 1.8, ux: 0.9858, uz: 0.1679 };
const round = (x: number, z: number, r: number, n: number): XZ[] => Array.from({ length: n }, (_, i): XZ => [x + Math.sin((i / n) * Math.PI * 2) * r, z + Math.cos((i / n) * Math.PI * 2) * r]);
const PADS: Pad[] = [{ poly: round(PUDDLE.x, PUDDLE.z, 6, 14), y: 8.15, feather: 3 }, { poly: FORECOURT.flat, y: TOWER_AT.y, feather: 8 }, { poly: FORECOURT.sunk, y: TOWER_AT.y, feather: 0.8 }, { poly: footTown, y: TOWER_AT.y, feather: 1.2 }, { poly: Array.from({ length: 8 }, (_, i): XZ => [-71.6 + Math.sin(i * 0.785) * 3.7, -37 + Math.cos(i * 0.785) * 3.7]), y: 19.75, feather: 3 }]; // sân, nhà FootTown, nền miếu Quan Âm

// ——— Khe Momiji ———
/** Thác ba bậc trên sườn đông khe, suối ngắn và hồ dưới đáy. `y`: mặt nước. Vị trí thác, suối, hồ là phỏng theo ảnh vì bản đồ không ghi. */
export const BROOK = {
  pond: { y: 4.95, pts: [[-108, -31], [-107.6, -27.6], [-108.6, -23.4], [-110.6, -19.6], [-113.6, -18.6], [-116.4, -21], [-117.4, -25], [-116.8, -29.6], [-117.6, -33.6], [-115, -36.2], [-111.4, -35.2], [-109, -33.4]] as XZ[] },
  /** Vũng dưới chân thác và hai bậc trên sườn. */
  basins: [{ x: -95.4, z: -28.4, rx: 3.9, rz: 3, y: 5.85 }, { x: -88.4, z: -28, rx: 1.9, rz: 1.9, y: 9.5 }, { x: -84, z: -27.6, rx: 1.6, rz: 1.7, y: 13 }],
  source: { x: -80.4, z: -27.2, y: 16.4 },
  stream: [[-97.6, 5.85, -28.5], [-100.4, 5.7, -27.6], [-103, 5.5, -27.2], [-106, 5.2, -27.6], [-109.4, 4.96, -28.2]] as [number, number, number][], w: 2.2,
};
/** Cầu đá phiến trên lối mòn, chạy dọc trục Z. */
export const SLAB = { x: -104.7, z: -27.3, w: 1.7, half: 2.3, y: 5.98 };
// ——— Hồ Benten ———
/** Đường bờ theo bản đồ; mực nước phỏng chừng, thấp hơn bờ khoảng nửa mét. */
export const BENTEN = { y: 0.3, pts: areas.find((a) => a.kind === 'water' && a.pts.some(([x, z]) => Math.hypot(x + 511, z + 225) < 3))!.pts };
/** Cầu nhỏ đi bộ được: mặt cầu nối hai đầu `a`, `b` trên bờ, giữa cầu vồng lên `rise`. */
export interface Span { a: XZ; b: XZ; w: number; rise: number; rail: boolean }
export const SPANS: Span[] = [{ a: [-510.7, -233.8], b: [-505.3, -226.45], w: 2.3, rise: 0.5, rail: true }, { a: [-551.2, -174.57], b: [-545.4, -176.7], w: 2, rise: 0.16, rail: false }];
const spanAt = (s: Span, x: number, z: number) => { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz); return { t: ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (L * L), d: Math.abs((x - s.a[0]) * dz - (z - s.a[1]) * dx) / L }; };
export const onSpan = (x: number, z: number, pad = 0) => SPANS.some((s) => { const { t, d } = spanAt(s, x, z); return t > 0 && t < 1 && d < s.w / 2 + pad; });
/** Hố cầu thang đi xuống tầng hầm. `x, z`: giữa mép trên cùng; `vx, vz`: hướng đi xuống; `half`: nửa bề rộng lòng hố; `run`: quãng có bậc; `land`: chiếu nghỉ dưới đáy. */
export interface Well { x: number; z: number; vx: number; vz: number; half: number; run: number; land: number; steps: number; drop: number }
const wellTo = (x: number, z: number, dx: number, dz: number, o: Omit<Well, 'x' | 'z' | 'vx' | 'vz'>): Well => { const l = Math.hypot(dx, dz); return { x, z, vx: dx / l, vz: dz / l, ...o }; };
/** 23 bậc từ bãi xe ngầm lên mặt đất, trục hướng thẳng về tháp. Bản đồ không ghi, chỉ biết nằm trong góc này. */
export const WELL = wellTo(-114.9, -84.1, -114.9, -84.1, { half: 1.25, run: 6.9, land: 3.4, steps: 23, drop: 3.75 });
/** 24 bậc từ sân trên xuống tầng dưới của Đại Điện, sát góc trước bên trái. */
export const CRYPT = wellTo(-331.3, 32.4, 8, -4.1, { half: 1.15, run: 9, land: 1.7, steps: 24, drop: 3.8 });
/** Cửa ga Shibakōen A4: miệng hố ở đúng nút cửa ga trên bản đồ, song song với đại lộ; số bậc là phỏng đoán. */
export const A4 = wellTo(-573.3, -159.7, 0.47, 0.88, { half: 1.3, run: 7.6, land: 2.6, steps: 24, drop: 3.9 });
export const WELLS = [WELL, CRYPT, A4];
/** Toạ độ trong hố thang: `s` mét đi xuống từ mép trên, `d` lệch ngang. */
export const inWell = (w: Well, x: number, z: number) => ({ s: (x - w.x) * w.vx + (z - w.z) * w.vz, d: (x - w.x) * -w.vz + (z - w.z) * w.vx });
export const wellAt = (w: Well, s: number, d: number): XZ => [w.x + w.vx * s - w.vz * d, w.z + w.vz * s + w.vx * d];

const G = { x0: -696, z0: -300, nx: 833, nz: 681 };
let raster: Float32Array | null = null;
/** Lưới độ cao 1 m của khu chơi: địa hình thật, cộng mặt đường phẳng theo bề ngang, thềm và bậc thang. */
function grade(): Float32Array {
  const { x0, z0, nx, nz } = G, H = new Float32Array(nx * nz), sum = new Float32Array(nx * nz), wide = new Float32Array(nx * nz), most = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = terrain(x0 + i, z0 + j);
  /** Gọi `fn` cho mọi ô trong khung [ax, bx] × [az, bz]. */
  const cells = (ax: number, bx: number, az: number, bz: number, fn: (k: number, x: number, z: number) => void) => { for (let j = Math.max(0, Math.ceil(az - z0)); j <= Math.min(nz - 1, Math.floor(bz - z0)); j++) for (let i = Math.max(0, Math.ceil(ax - x0)); i <= Math.min(nx - 1, Math.floor(bx - x0)); i++) fn(j * nx + i, x0 + i, z0 + j); };
  for (const r of streets) {
    const p = resample(r.pts, 3); let y = p.map(([x, z]) => terrain(x, z));
    for (let k = 0; k < 6; k++) y = y.map((v, i) => (i && i < y.length - 1 ? (y[i - 1] + 2 * v + y[i + 1]) / 4 : v)); // mặt đường không gợn theo từng ô số đo
    const R = r.width / 2 + (r.kind === 'service' ? 5 : 9.4);
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], ux = bx - ax, uz = bz - az, ll = ux * ux + uz * uz || 1e-6;
      cells(Math.min(ax, bx) - R, Math.max(ax, bx) + R, Math.min(az, bz) - R, Math.max(az, bz) + R, (k, x, z) => {
        const t = clamp(((x - ax) * ux + (z - az) * uz) / ll, 0, 1), px = x - ax - ux * t, pz = z - az - uz * t, d2 = px * px + pz * pz; if (d2 >= R * R) return; const d = Math.sqrt(d2);
        const w = smooth(R, R - 4, d), e = Math.min(x - x0, x0 + nx - 1 - x, z - z0, z0 + nz - 1 - z), m = w * smooth(0, 10, e), v = w * w * w + 1e-4;
        sum[k] += v * (y[i - 1] + (y[i] - y[i - 1]) * t); wide[k] += v; if (m > most[k]) most[k] = m;
      });
    }
  }
  for (let k = 0; k < H.length; k++) if (most[k]) H[k] += (sum[k] / wide[k] - H[k]) * most[k];
  for (const { poly, y, feather: f } of PADS) {
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]), ring = [...poly, poly[0]];
    cells(Math.min(...xs) - f, Math.max(...xs) + f, Math.min(...zs) - f, Math.max(...zs) + f, (k, x, z) => { const w = inside(poly, x, z) ? 1 : smooth(f, 0, along(ring, x, z).d); H[k] += (y - H[k]) * w; });
  }
  { // khoét lòng hồ, suối và các vũng thác
    const { pond, basins, stream, w: W } = BROOK, ring = [...pond.pts, pond.pts[0]], xs = pond.pts.map((p) => p[0]), zs = pond.pts.map((p) => p[1]), low = (k: number, y: number, t: number) => { H[k] += (y - H[k]) * t; };
    cells(Math.min(...xs) - 3, Math.max(...xs) + 3, Math.min(...zs) - 3, Math.max(...zs) + 3, (k, x, z) => { const d = along(ring, x, z).d * (inside(pond.pts, x, z) ? -1 : 1); if (d < 0) low(k, pond.y + 0.1 - smooth(0, 2.4, -d) * 0.75, 1); else low(k, pond.y + 0.18, smooth(2.6, 0, d)); });
    const line = stream.map(([x, , z]): XZ => [x, z]), L = lengthOf(line); cells(-112, -95, -32, -23, (k, x, z) => { const q = along(line, x, z), y = stream[0][1] + ((stream[4][1] - stream[0][1]) * q.s) / L; if (q.d < W / 2 + 2) low(k, q.d < W / 2 ? y - 0.4 : y + 0.2, q.d < W / 2 ? 1 : smooth(W / 2 + 2, W / 2, q.d)); });
    for (const b of basins) cells(b.x - b.rx - 2, b.x + b.rx + 2, b.z - b.rz - 2, b.z + b.rz + 2, (k, x, z) => { const r = Math.hypot((x - b.x) / b.rx, (z - b.z) / b.rz), d = (r - 1) * Math.min(b.rx, b.rz); if (d < 1.4) low(k, b.y - (d < 0 ? 0.45 : 0), smooth(1.4, 0.2, d)); });
  }
  { // lòng hồ Benten
    const { y, pts } = BENTEN, ring = [...pts, pts[0]], xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    cells(Math.min(...xs) - 3, Math.max(...xs) + 3, Math.min(...zs) - 3, Math.max(...zs) + 3, (k, x, z) => { const d = along(ring, x, z).d; if (inside(pts, x, z)) H[k] = y + 0.12 - smooth(0, 2, d) * 0.8; else H[k] += (y + 0.24 - H[k]) * smooth(2.4, 0, d); });
  }
  for (const f of FLIGHTS) {
    const L = lengthOf(f.pts), a = f.pts[0], b = f.pts[f.pts.length - 1], ya = sample(H, ...a), yb = sample(H, ...b), R = f.w / 2 + 1, xs = f.pts.map((p) => p[0]), zs = f.pts.map((p) => p[1]);
    cells(Math.min(...xs) - R, Math.max(...xs) + R, Math.min(...zs) - R, Math.max(...zs) + R, (k, x, z) => { const { d, s } = along(f.pts, x, z); if (d < R) H[k] += (ya + ((yb - ya) * s) / L - H[k]) * smooth(R, R - 0.9, d); });
  }
  return H;
}
function sample(H: Float32Array, x: number, z: number) {
  const u = clamp(x - G.x0, 0, G.nx - 1.001), v = clamp(z - G.z0, 0, G.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * G.nx + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + G.nx] * (1 - a) + H[k + G.nx + 1] * a) * b;
}
// ——— Sàn cao trước hội quán ———
/**
 * Hai cầu thang 29 bậc trên bản đồ đi lên một sàn cao ngang sân Đại Điện, từ đó có lối sang hội quán và Quang Nhiếp Điện.
 * Hệ toạ độ (s, t) của sàn: gốc ở đầu cầu thang phía nam, s chạy sâu vào trong chùa, t chạy về phía lối đi chính.
 */
const DC = Math.cos(TEMPLE_TURN), DS = Math.sin(TEMPLE_TURN), DECK_O: XZ = [-369.4, 24.3];
export const deckAt = (s: number, t: number): XZ => [DECK_O[0] + DC * s + DS * t, DECK_O[1] - DS * s + DC * t];
const onDeckFrame = (x: number, z: number) => { const a = x - DECK_O[0], b = z - DECK_O[1]; return [a * DC - b * DS, a * DS + b * DC] as const; };
export const DECK = {
  y: 4.45, edge: 4.24,
  /** [s0, t0, s1, t1]: chiếu nghỉ đầu cầu thang, cầu dài sang Quang Nhiếp Điện, dốc thoải lên sân trên, nhánh vào hội quán. */
  rects: [[-0.1, -1.6, 6.2, 11.6], [6.2, 2.2, 42.3, 7.4], [11.6, 7.4, 20.8, 30.5], [16.6, -3.9, 20.8, 2.2]] as const,
  stairs: [[[-382.5, 30.8], [-369.4, 24.3]], [[-377.6, 39.9], [-364.9, 33.3]]] as [XZ, XZ][], steps: 29, w: 2.5,
};
export const deckTop = (t: number) => DECK.y + (DECK.edge - DECK.y) * clamp((t - 7.4) / 23, 0, 1);
/** Cao độ sàn hoặc bậc lên sàn tại điểm này; ngoài sàn thì -Infinity. */
export function deckFloor(x: number, z: number): number {
  const [s, t] = onDeckFrame(x, z); if (s < -16 || s > 43 || t < -5 || t > 31) return -Infinity;
  if (DECK.rects.some(([a, b, c, d]) => s >= a && s <= c && t >= b && t <= d)) return deckTop(t);
  for (const l of DECK.stairs) { const q = along(l, x, z), L = lengthOf(l); if (q.d < DECK.w / 2 && q.s > 0 && q.s <= L) { const y = bare(...l[0]); return y + ((DECK.y - y) * q.s) / L; } }
  return -Infinity;
}

/** Độ cao mặt đất đã san, kể cả đáy hố thang và mặt cầu phiến. Ra ngoài vành nhà thì hạ êm về nền phẳng của thảm thành phố. */
export function height(x: number, z: number): number {
  if (Math.abs(x - SLAB.x) < SLAB.w / 2 && Math.abs(z - SLAB.z) < SLAB.half) return SLAB.y;
  for (const s of SPANS) if (Math.abs(x - s.a[0]) < 12 && Math.abs(z - s.a[1]) < 12) { const { t, d } = spanAt(s, x, z); if (t > 0 && t < 1 && d < s.w / 2) return bare(...s.a) * (1 - t) + bare(...s.b) * t + 0.06 + s.rise * 4 * t * (1 - t); }
  for (const w of WELLS) if (Math.abs(x - w.x) < 12 && Math.abs(z - w.z) < 12) { const { s, d } = inWell(w, x, z); if (s > 0 && s < w.run + w.land + 0.3 && Math.abs(d) < w.half + 0.1) return bare(w.x, w.z) - w.drop * Math.min(1, s / w.run); }
  return bare(x, z);
}
/** Như `height` nhưng dưới gầm cầu hồ Benten thì lấy đáy hồ: dùng cho lưới mặt đất. */
export const soil = (x: number, z: number) => (onSpan(x, z, 0.05) ? bare(x, z) : height(x, z));
/** Độ cao đã san, chưa kể hố thang và cầu. */
export function bare(x: number, z: number): number {
  if (x > G.x0 && x < G.x0 + G.nx - 1 && z > G.z0 && z < G.z0 + G.nz - 1) return sample((raster ??= grade()), x, z);
  const e = Math.min(x - OUTER.x0, OUTER.x1 - x, z - OUTER.z0, OUTER.z1 - z);
  return CITY_Y + (terrain(x, z) - CITY_Y) * smooth(4, 70, e);
}

// ——— Tên khu vực ———
const PLACE = {
  deck: { id: 'deck', ja: '展望台', kana: 'てんぼうだい', romaji: 'Tenbōdai', vi: 'Đài quan sát 150 m' },
  tower: { id: 'tower', ja: '東京タワー', kana: 'とうきょうタワー', romaji: 'Tōkyō Tawā', vi: 'Chân tháp Tokyo' },
  momiji: { id: 'momiji', ja: 'もみじ谷', kana: 'もみじだに', romaji: 'Momiji-dani', vi: 'Khe phong Momiji' },
  temple: { id: 'temple', ja: '増上寺', kana: 'ぞうじょうじ', romaji: 'Zōjō-ji', vi: 'Chùa Zōjō-ji' },
  prince: { id: 'prince', ja: 'プリンス芝公園', kana: 'プリンスしばこうえん', romaji: 'Purinsu Shiba Kōen', vi: 'Công viên Prince Shiba' },
  mound: { id: 'mound', ja: '芝丸山古墳', kana: 'しばまるやまこふん', romaji: 'Shiba Maruyama Kofun', vi: 'Gò mộ cổ Maruyama' },
  daimon: { id: 'daimon', ja: '大門通り', kana: 'だいもんどおり', romaji: 'Daimon-dōri', vi: 'Phố Đại Môn' },
  hibiya: { id: 'hibiya', ja: '日比谷通り', kana: 'ひびやどおり', romaji: 'Hibiya-dōri', vi: 'Đại lộ Hibiya' },
  iwaida: { id: 'iwaida', ja: '祝田通り', kana: 'いわいだどおり', romaji: 'Iwaida-dōri', vi: 'Đại lộ Iwaida' },
  park: { id: 'park', ja: '芝公園', kana: 'しばこうえん', romaji: 'Shiba Kōen', vi: 'Công viên Shiba' },
} satisfies Record<string, Place>;
export const precinct = areas.filter((a) => a.kind === 'precinct').sort((a, b) => b.pts.length - a.pts.length);
const hibiya: XZ[] = [[-651, -279], [-565, -95], [-450, 122], [-414, 177], [-352, 304], [-334, 359]];
export function areaAt(x: number, z: number, level = 0): Place {
  if (level) return PLACE.deck;
  if (x > -64 || (z > 40 && x > -118 && along(named.tower, x, z).d < 16)) return PLACE.tower;
  if (x > -136 && z < 62) return PLACE.momiji;
  if (x > -168) return PLACE.iwaida;
  if (along(named.daimon, x, z).d < 24 && x < -462) return PLACE.daimon;
  if (along(hibiya, x, z).d < 19) return PLACE.hibiya;
  if (x < -350 && z < -150) return PLACE.mound;
  if (z < -26 && x < -232 && x > -540) return PLACE.prince;
  if (precinct.some((a) => inside(a.pts, x, z)) || (x > -460 && x < -180 && z > -30 && z < 135)) return PLACE.temple;
  return PLACE.park;
}
