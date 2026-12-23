import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from '../core/math';
import { along, lengthOf, offset, pointAt, resample, rights, slice, type XZ } from '../core/path';
import type { Color, Kit } from './kit';

/** Dựng những thứ chạy dọc đường gấp khúc và bám theo dốc: đường phố, vỉa hè, tường, hàng rào, bậc thang. */
export type Height = (x: number, z: number) => number;
export type V3 = [number, number, number];

const tones = new Map<string, THREE.Color>();
const tone = (c: Color): THREE.Color => { if (c instanceof THREE.Color) return c; const k = String(c); let t = tones.get(k); if (!t) tones.set(k, t = new THREE.Color(c)); return t; };

/** Gom tam giác rời rồi đưa vào Kit một lần, nhẹ hơn nhiều so với từng khối hộp. */
export class Soup {
  private pos: number[] = []; private col: number[] = [];
  tri(c: Color, a: V3, b: V3, d: V3) { const t = tone(c); for (const p of [a, b, d]) { this.pos.push(p[0], p[1], p[2]); this.col.push(t.r, t.g, t.b); } }
  /** Bốn đỉnh ngược chiều kim đồng hồ nhìn từ phía trước. */
  quad(c: Color, a: V3, b: V3, d: V3, e: V3) { this.tri(c, a, b, d); this.tri(c, a, d, e); }
  /** Hộp đứng, đáy ở `y`, xoay `ry`. Không có mặt đáy. */
  box(c: Color, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, top: Color = c) {
    const s = Math.sin(ry), o = Math.cos(ry), P = (u: number, v: number, t: number): V3 => [x + (u * w * o) / 2 + (v * d * s) / 2, y + t * h, z - (u * w * s) / 2 + (v * d * o) / 2];
    this.quad(c, P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1)); this.quad(c, P(1, -1, 0), P(-1, -1, 0), P(-1, -1, 1), P(1, -1, 1));
    this.quad(c, P(1, 1, 0), P(1, -1, 0), P(1, -1, 1), P(1, 1, 1)); this.quad(c, P(-1, -1, 0), P(-1, 1, 0), P(-1, 1, 1), P(-1, -1, 1)); this.quad(top, P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1), P(-1, -1, 1));
  }
  /**
   * Kéo một mặt cắt dọc đường gấp khúc. `profile`: các điểm [lệch sang phải, cao] đi từ chân bên phải, vòng qua đỉnh, xuống chân bên trái. `y`: cao độ gốc tại từng đỉnh.
   */
  sweep(pts: readonly XZ[], y: readonly number[], profile: readonly [number, number][], colors: readonly Color[], caps = true) {
    const n = rights(pts), P = (i: number, j: number): V3 => [pts[i][0] + n[i][0] * profile[j][0], y[i] + profile[j][1], pts[i][1] + n[i][1] * profile[j][0]], last = pts.length - 1;
    for (let i = 0; i < last; i++) for (let j = 1; j < profile.length; j++) this.quad(colors[(j - 1) % colors.length], P(i, j - 1), P(i + 1, j - 1), P(i + 1, j), P(i, j));
    if (caps) for (let j = 1; j < profile.length - 1; j++) { const c = colors[Math.min(1, colors.length - 1)]; this.tri(c, P(0, 0), P(0, j), P(0, j + 1)); this.tri(c, P(last, 0), P(last, j + 1), P(last, j)); }
  }
  get size() { return this.pos.length / 9; }
  put(k: Kit) {
    if (!this.pos.length) return; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.computeVertexNormals(); k.put(g, null); this.pos = []; this.col = [];
  }
}

// ——— Tường, rào ———
/** Chia đường thành từng đoạn thẳng dài chừng `step` mét; `fn` nhận tâm đoạn, chiều dài, góc xoay (trục X chạy dọc đoạn). */
export function each(pts: readonly XZ[], step: number, fn: (x: number, z: number, len: number, ry: number) => void) {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / step)), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    if (l > 0.05) for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; fn(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, l / n, ry); }
  }
}
/** Khối chặn dọc đường gấp khúc, dày `w`, cao `h` so với đất. */
export function barrier(k: Kit, pts: readonly XZ[], w: number, h: number, y: Height, step = 6) { each(pts, step, (x, z, len, ry) => k.at(x, y(x, z), z, ry, () => k.block(len + w * 0.6, w, 0, 0, h))); }
/** Mặt đất tại từng đỉnh, lấy chỗ thấp nhất trong bề dày để chân tường không hở. */
const low = (pts: readonly XZ[], y: Height, d: number) => { const n = rights(pts); return pts.map(([x, z], i) => Math.min(y(x, z), y(x + n[i][0] * d, z + n[i][1] * d), y(x - n[i][0] * d, z - n[i][1] * d))); };
export type WallStyle = 'temple' | 'concrete' | 'stone';
/** Tường dài: tường vôi mái ngói của chùa, tường bê tông, hoặc kè đá. */
export function wall(k: Kit, s: Soup, line: readonly XZ[], h: number, y: Height, style: WallStyle, solid = true) {
  const pts = resample(line, 5), g = low(pts, y, 0.4);
  if (style === 'temple') s.sweep(pts, g, [[0.26, -0.4], [0.26, 0.42], [0.2, 0.42], [0.17, h - 0.42], [0.5, h - 0.4], [0.5, h - 0.33], [0.1, h - 0.06], [0.1, h + 0.08], [-0.1, h + 0.08], [-0.1, h - 0.06], [-0.5, h - 0.33], [-0.5, h - 0.4], [-0.17, h - 0.42], [-0.2, 0.42], [-0.26, 0.42], [-0.26, -0.4]],
    ['#8b867b', '#a29c90', '#efe7d6', '#5b4a3e', '#596169', '#4e565f', '#5d656d', '#6b737a', '#5d656d', '#4e565f', '#596169', '#5b4a3e', '#efe7d6', '#a29c90', '#8b867b']);
  else if (style === 'concrete') s.sweep(pts, g, [[0.12, -0.4], [0.12, h - 0.1], [0.17, h - 0.1], [0.17, h], [-0.17, h], [-0.17, h - 0.1], [-0.12, h - 0.1], [-0.12, -0.4]], ['#b5b1a8', '#a7a39a', '#bdb9b0', '#c6c2b9', '#bdb9b0', '#a7a39a', '#b5b1a8']);
  else s.sweep(pts, pts.map(([x, z]) => y(x, z)), [[0.3, -1.2], [0.3, h - 0.12], [0.36, h - 0.12], [0.36, h], [-0.36, h], [-0.36, h - 0.12], [-0.3, h - 0.12], [-0.3, -1.2]], ['#97928a', '#8a857c', '#a8a399', '#b4afa4', '#a8a399', '#8a857c', '#97928a']);
  if (solid) barrier(k, line, style === 'temple' ? 0.6 : 0.4, h, y);
}
/** Tường kè xếp đá từng hàng, mặt quay về bên phải khi đi từ `a` tới `b`. `foot`, `top`: cao độ chân và đỉnh theo quãng đường 0..1. */
export function masonry(s: Soup, a: XZ, b: XZ, foot: (t: number) => number, top: (t: number) => number, o: { row?: number; col?: number; tones?: readonly Color[]; cope?: Color | null; seed?: number } = {}) {
  const { row = 0.55, col = 1.05, tones = ['#9c968b', '#8f8a80', '#a6a094', '#979186', '#89847a'], cope = '#b9b3a7', seed = 3 } = o, L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, r = rng(seed * 131 + Math.round(L * 10));
  const P = (d: number, y: number, out: number): V3 => [a[0] + ux * d - uz * out, y, a[1] + uz * d + ux * out], n = Math.max(1, Math.round(L / 2.4));
  for (let q = 0; q < n; q++) { const d0 = (q * L) / n, d1 = ((q + 1) * L) / n; s.quad('#6f6a61', P(d0, foot(q / n) - 0.5, 0), P(d1, foot((q + 1) / n) - 0.5, 0), P(d1, top((q + 1) / n), 0), P(d0, top(q / n), 0)); }
  const lo = Math.min(foot(0), foot(0.5), foot(1)), hi = Math.max(top(0), top(0.5), top(1));
  for (let j = 0, y = lo; y < hi; y += row, j++) for (let d = j % 2 ? -col / 2 : 0; d < L; d += col * 1) {
    const d0 = Math.max(0, d) + 0.02, d1 = Math.min(L, d + col) - 0.02, m = (d0 + d1) / 2 / L; if (d1 - d0 < 0.1 || y + row < foot(m) - 0.1) continue; const e = 0.035 + r() * 0.05, h0 = y + 0.02, a1 = Math.min(y + row - 0.02, top(d0 / L)), b1 = Math.min(y + row - 0.02, top(d1 / L)); if (Math.min(a1, b1) - h0 < 0.05) continue;
    const c = tones[Math.floor(r() * tones.length)]; s.quad(c, P(d0 + 0.03, h0 + 0.03, e), P(d1 - 0.03, h0 + 0.03, e), P(d1 - 0.03, b1 - 0.02, e), P(d0 + 0.03, a1 - 0.02, e)); s.quad(c, P(d0 + 0.03, a1 - 0.02, e), P(d1 - 0.03, b1 - 0.02, e), P(d1, b1, 0), P(d0, a1, 0));
  }
  if (cope) for (let q = 0; q < n; q++) { const [t0, t1] = [q / n, (q + 1) / n], d0 = t0 * L, d1 = t1 * L, Y = (t: number, u: number) => top(t) + u; s.quad(cope, P(d0, Y(t0, 0), 0.14), P(d1, Y(t1, 0), 0.14), P(d1, Y(t1, 0.16), 0.14), P(d0, Y(t0, 0.16), 0.14)); s.quad(cope, P(d0, Y(t0, 0.16), 0.14), P(d1, Y(t1, 0.16), 0.14), P(d1, Y(t1, 0.16), -0.34), P(d0, Y(t0, 0.16), -0.34)); s.quad(cope, P(d1, Y(t1, -0.3), -0.34), P(d0, Y(t0, -0.3), -0.34), P(d0, Y(t0, 0.16), -0.34), P(d1, Y(t1, 0.16), -0.34)); }
}
/** Hàng rào sắt: cột và ba thanh ngang. */
export function fence(k: Kit, s: Soup, line: readonly XZ[], h: number, y: Height, color: Color = '#4a5048', solid = true) {
  each(line, 2, (x, z, len, ry) => {
    const c = Math.cos(ry), n = -Math.sin(ry), a: XZ = [x - (c * len) / 2, z - (n * len) / 2], b: XZ = [x + (c * len) / 2, z + (n * len) / 2], ya = y(...a), yb = y(...b);
    s.box(color, 0.07, h + 0.25, 0.07, a[0], ya - 0.2, a[1], ry);
    for (const t of h > 1.5 ? [0.18, 0.5, 0.82, 1] : [0.25, 0.62, 1]) for (const e of [1, -1]) { const u = t * h - 0.05, q: V3[] = [[a[0], ya + u, a[1]], [b[0], yb + u, b[1]], [b[0], yb + u + 0.06, b[1]], [a[0], ya + u + 0.06, a[1]]]; if (e > 0) s.quad(color, q[0], q[1], q[2], q[3]); else s.quad(color, q[1], q[0], q[3], q[2]); }
  });
  if (solid) barrier(k, line, 0.16, h, y);
}
/** Lan can ống trắng dọc vỉa hè, có khoảng hở đều nhau để người đi lọt. */
export function guard(k: Kit, s: Soup, line: readonly XZ[], y: Height, color: Color = '#e9e6de', solid = true) {
  const L = lengthOf(line), n = Math.max(1, Math.round(L / 9));
  for (let i = 0; i < n; i++) {
    const a = (i * L) / n + 0.6, b = ((i + 1) * L) / n - 0.6; if (b - a < 1) continue; const part = slice(line, a, b);
    each(part, 2, (x, z, _, ry) => { s.box(color, 0.06, 0.85, 0.06, x, y(x, z) - 0.05, z, ry); });
    const p = resample(part, 3), g = p.map(([x, z]) => y(x, z)); for (const t of [0.42, 0.78]) s.sweep(p, g, [[0.028, t - 0.028], [0.028, t + 0.028], [-0.028, t + 0.028], [-0.028, t - 0.028]], [color], false);
    if (solid) barrier(k, part, 0.14, 0.9, y);
  }
}

// ——— Bậc thang ———
/** `n` bậc đều nhau dọc đường gấp khúc. Mặt đất phải đã được san thành dốc đều giữa hai đầu (người đi trên dốc đó). */
export function steps(k: Kit, s: Soup, line: readonly XZ[], w: number, n: number, y: Height, o: { tread?: Color; riser?: Color; rail?: boolean; nose?: Color; /** Bỏ thành và lan can bao nhiêu mét ở [đầu, cuối] `line`, chỗ nối sang bậc khác. */ open?: [number, number] } = {}) {
  const L = lengthOf(line), a = line[0], b = line[line.length - 1], up = y(...b) > y(...a), pts = up ? line : [...line].reverse(), y0 = Math.min(y(...a), y(...b)), H = Math.abs(y(...b) - y(...a)), { tread = '#b9b3a7', riser = '#8f897e', nose = '#cfc9bd', open = [0, 0] } = o, trim = slice(pts, up ? open[0] : open[1], L - (up ? open[1] : open[0]));
  const edge = (t: number): [V3, V3] => { const p = pointAt(pts, t), q = pointAt(pts, Math.min(L, t + 0.01)); return [[p.x + (p.dz + q.dz) / 2 * (w / 2), 0, p.z - (p.dx + q.dx) / 2 * (w / 2)], [p.x - (p.dz + q.dz) / 2 * (w / 2), 0, p.z + (p.dx + q.dx) / 2 * (w / 2)]]; }, at = (p: V3, h: number): V3 => [p[0], h, p[2]];
  for (let i = 0; i < n; i++) {
    const t0 = (i * L) / n, t1 = ((i + 1) * L) / n, [l0, r0] = edge(t0), [l1, r1] = edge(t1), top = y0 + ((i + 0.85) * H) / n + 0.02, was = i ? y0 + ((i - 0.15) * H) / n + 0.02 : y0 - 0.2, cut = Math.min(0.06 / Math.max(t1 - t0, 0.1), 0.4), lm: V3 = [lerp(l0[0], l1[0], cut), 0, lerp(l0[2], l1[2], cut)], rm: V3 = [lerp(r0[0], r1[0], cut), 0, lerp(r0[2], r1[2], cut)];
    s.quad(riser, at(l0, was), at(r0, was), at(r0, top), at(l0, top)); // mặt đứng quay xuống dốc
    s.quad(nose, at(l0, top), at(r0, top), at(rm, top), at(lm, top)); s.quad(tread, at(lm, top), at(rm, top), at(r1, top), at(l1, top));
  }
  for (const e of [-1, 1]) { const c = resample(offset(trim, e * (w / 2 + 0.12)), 2.5), run = c.map(([x, z]) => y0 + (H * along(pts, x, z).s) / L); s.sweep(c, run, [[0.14, -0.7], [0.14, 0.2], [-0.14, 0.2], [-0.14, -0.7]], ['#a19b8f', '#b3ada1', '#a19b8f']); }
  if (o.rail !== false && w > 1.4) for (const e of w > 2.6 ? [-1, 1] : [1]) {
    const c = offset(trim, e * (w / 2 + 0.12)), Y = (x: number, z: number) => y0 + (H * along(pts, x, z).s) / L;
    each(c, 1.9, (x, z, _, ry) => s.box('#7f878c', 0.05, 0.95, 0.05, x, Y(x, z), z, ry));
    const p = resample(c, 3), g = p.map(([x, z]) => Y(x, z)); for (const t of [0.55, 0.95]) s.sweep(p, g, [[0.026, t - 0.026], [0.026, t + 0.026], [-0.026, t + 0.026], [-0.026, t - 0.026]], ['#9aa2a7'], false);
    barrier(k, c, 0.12, 1, y, 4);
  }
}

// ——— Đường phố ———
export interface StreetSpec {
  pts: XZ[]; width: number; lanes: number; oneway: boolean;
  /** Bề rộng vỉa hè [bên trái, bên phải] khi đi xuôi; 0 là không có. */ walk: [number, number];
  /** Vạch tim đường hai chiều. */ centre?: 'yellow' | 'dash' | 'none';
  /** Vạch mép đường. */ edges?: boolean;
}
export interface Crossing { pts: XZ[]; w: number }
const ROAD = 0.04, WALK = 0.19, LOW = 0.07, PAINT_UP = 0.028;
const ASPHALT = '#64656b', KERB_TOP = '#aaa69c', KERB_SIDE = '#8f8b82', PAVER = '#c3bbad', PAINT = '#efebdd', YELLOW = '#e2b326';
interface Near { pts: XZ[]; hw: number; x0: number; x1: number; z0: number; z1: number; ang: number[] }
type P4 = { x: number; z: number; f: number; s: number; d: number };

/**
 * Mạng đường: mặt nhựa, bó vỉa, vỉa hè tự cắt gọn ở chỗ giao nhau, vạch sơn, vạch sang đường. Mỗi ô `cell` mét là một mesh, một vật liệu.
 * `lift(x, z)` cho biết mặt đường hoặc vỉa hè cao hơn nền đất bao nhiêu (null nếu ở ngoài đường), dùng cho bước chân và để hạ lưới đất bên dưới.
 */
export class Streets {
  private readonly near: Near[];
  private readonly raster: Uint8Array;
  private readonly bank: Uint8Array;
  private readonly nx: number;
  private readonly nz: number;
  private readonly cells = new Map<string, { pos: number[]; nor: number[]; col: number[]; kind: number[] }>();

  constructor(private readonly o: { streets: StreetSpec[]; crossings: Crossing[]; height: Height; box: { x0: number; x1: number; z0: number; z1: number }; res?: number; cell?: number }) {
    const { streets, box, res = 0.5 } = o;
    this.near = streets.map(({ pts, width }) => { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), m = width / 2 + 9; return { pts, hw: width / 2, x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m, ang: pts.slice(1).map((p, i) => Math.atan2(p[1] - pts[i][1], p[0] - pts[i][0])) }; });
    this.nx = Math.ceil((box.x1 - box.x0) / res); this.nz = Math.ceil((box.z1 - box.z0) / res); this.raster = new Uint8Array(this.nx * this.nz); this.bank = new Uint8Array(this.nx * this.nz);
    this.stamp(true); this.stamp(false); this.slope();
  }
  /** Đất bên ngoài vỉa hè đắp cao bằng mặt vỉa hè rồi thoải dần trong 4 m, để không hở thành bậc. */
  private slope() {
    const R = this.raster, B = this.bank, { nx, nz } = this, edge = Math.round(LOW * 200), fall = Math.ceil((WALK * 200 * (this.o.res ?? 0.5)) / 4); let front: number[] = [];
    const spread = (k: number, v: number, out: number[]) => { const i = k % nx, j = (k - i) / nx; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, z = j + b, q = z * nx + x; if (x < 0 || z < 0 || x >= nx || z >= nz || R[q] || B[q] >= v) continue; B[q] = v; out.push(q); } };
    for (let k = 0; k < R.length; k++) if (R[k] >= edge) spread(k, R[k] - 2, front);
    while (front.length) { const next: number[] = []; for (const k of front) if (B[k] > fall) spread(k, B[k] - fall, next); front = next; }
  }
  /** Tô lưới độ cao: vỉa hè trước, mặt nhựa sau nên chỗ giao nhau luôn là mặt nhựa. */
  private stamp(walks: boolean) {
    const { box, res = 0.5, streets } = this.o, R = this.raster;
    for (const s of streets) {
      const hw = s.width / 2, most = walks ? Math.max(...s.walk) : 0; if (walks && !most) continue;
      const reach = hw + most;
      for (let i = 1; i < s.pts.length; i++) {
        const [ax, az] = s.pts[i - 1], [bx, bz] = s.pts[i], ux = bx - ax, uz = bz - az, ll = ux * ux + uz * uz || 1e-6, first = i === 1, last = i === s.pts.length - 1;
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - box.x0) / res)), i1 = Math.min(this.nx - 1, Math.ceil((Math.max(ax, bx) + reach - box.x0) / res)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach - box.z0) / res)), j1 = Math.min(this.nz - 1, Math.ceil((Math.max(az, bz) + reach - box.z0) / res));
        for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
          const x = box.x0 + (q + 0.5) * res, z = box.z0 + (j + 0.5) * res, t = ((x - ax) * ux + (z - az) * uz) / ll; if (walks && (first && t < 0 || last && t > 1)) continue;
          const c = clamp(t, 0, 1), px = x - ax - ux * c, pz = z - az - uz * c, d2 = px * px + pz * pz; if (d2 > reach * reach) continue; const d = Math.sqrt(d2), k = j * this.nx + q;
          if (!walks) { if (d <= hw) R[k] = Math.round(ROAD * 200); continue; }
          if (d <= hw || d > hw + s.walk[ux * pz - uz * px > 0 ? 1 : 0]) continue;
          R[k] = Math.max(R[k], Math.round(this.top(x, z) * 200));
        }
      }
    }
  }
  /** Mặt vỉa hè cao bao nhiêu: hạ xuống ở hai đầu vạch sang đường. */
  private top(x: number, z: number) { let t = 1; for (const c of this.o.crossings) { if (Math.abs(c.pts[0][0] - x) > 40 || Math.abs(c.pts[0][1] - z) > 40) continue; t = Math.min(t, smooth(c.w / 2, c.w / 2 + 1.1, along(c.pts, x, z).d)); } return LOW + (WALK - LOW) * t; }
  lift(x: number, z: number): number | null {
    const { box, res = 0.5 } = this.o, i = Math.floor((x - box.x0) / res), j = Math.floor((z - box.z0) / res); if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return null;
    const v = this.raster[j * this.nx + i]; return v ? v / 200 : null;
  }
  /** Phần đất đắp thêm ở ngoài vỉa hè. */
  rise(x: number, z: number): number { const { box, res = 0.5 } = this.o, u = clamp((x - box.x0) / res - 0.5, 0, this.nx - 1.001), v = clamp((z - box.z0) / res - 0.5, 0, this.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.nx + i, B = this.bank; return ((B[k] * (1 - a) + B[k + 1] * a) * (1 - b) + (B[k + this.nx] * (1 - a) + B[k + this.nx + 1] * a) * b) / 200; }
  /** Lòng đường (không tính vỉa hè), nới thêm `pad`. */
  asphalt(x: number, z: number, pad = 0) { return this.clear(-1, x, z) < pad; }
  /** Khoảng cách tới mép nhựa gần nhất của các đường khác (âm: đang ở trong lòng đường). `turn`: chỉ tính những đường cắt chéo so với hướng này. */
  private clear(me: number, x: number, z: number, turn?: number) {
    let best = 9;
    for (let i = 0; i < this.near.length; i++) {
      const n = this.near[i]; if (i === me || x < n.x0 || x > n.x1 || z < n.z0 || z > n.z1) continue;
      if (turn !== undefined) { const a = n.ang[Math.min(n.ang.length - 1, n.ang.length >> 1)]; if (Math.abs(Math.sin(a - turn)) < 0.42) continue; }
      best = Math.min(best, along(n.pts, x, z).d - n.hw);
    }
    return best;
  }
  private tri(kind: number, c: Color, a: V3, b: V3, d: V3) {
    const cell = this.o.cell ?? 120, key = `${Math.floor((a[0] + b[0] + d[0]) / 3 / cell)},${Math.floor((a[2] + b[2] + d[2]) / 3 / cell)}`; let g = this.cells.get(key); if (!g) this.cells.set(key, g = { pos: [], nor: [], col: [], kind: [] });
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-7) return; nx /= l; ny /= l; nz /= l;
    const t = tone(c); for (const p of [a, b, d]) { g.pos.push(p[0], p[1], p[2]); g.nor.push(nx, ny, nz); g.col.push(t.r, t.g, t.b); g.kind.push(kind); }
  }
  private quad(kind: number, c: Color, a: V3, b: V3, d: V3, e: V3) { this.tri(kind, c, a, b, d); this.tri(kind, c, a, d, e); }

  /** Vạch sơn dọc đường cách tim `d` mét. `dash`: [dài, hở]. */
  private stripe(id: number, line: XZ[], d: number, w: number, c: Color, dash?: [number, number], up = ROAD) {
    const H = this.o.height, path = d ? offset(line, d) : line, L = lengthOf(path), step = dash ? dash[0] + dash[1] : 4;
    for (let s = dash ? step * 0.3 : 0; s < L - 0.3; s += step) {
      const e = Math.min(L, s + (dash ? dash[0] : step)), p = slice(path, s, e), m = pointAt(path, (s + e) / 2), a = Math.atan2(m.dz, m.dx);
      const free = (t: number) => { const q = pointAt(path, t); return this.clear(id, q.x, q.z, a) > 0.6 && !this.o.crossings.some((k) => Math.abs(k.pts[0][0] - q.x) < 40 && Math.abs(k.pts[0][1] - q.z) < 40 && along(k.pts, q.x, q.z).d < k.w / 2 + (dash ? 1.2 : 1)); };
      if (!free(s + 0.1) || !free((s + e) / 2) || !free(e - 0.1)) continue;
      const n = rights(p); for (let i = 1; i < p.length; i++) { const V = (j: number, k: number): V3 => { const x = p[j][0] + n[j][0] * k, z = p[j][1] + n[j][1] * k; return [x, H(p[j][0], p[j][1]) + up + PAINT_UP, z]; }; this.quad(2, c, V(i - 1, -w / 2), V(i - 1, w / 2), V(i, w / 2), V(i, -w / 2)); }
    }
  }

  /** Dải đất nối mép ngoài của đường với lưới đất xung quanh, vẽ bằng chính vật liệu của nền: toạ độ đỉnh và pháp tuyến các tam giác. */
  aprons(extra: { pts: XZ[]; half: number }[] = [], w = 2.6): { pos: number[]; nor: number[] } {
    const H = this.o.height, pos: number[] = [], nor: number[] = [];
    for (const st of [...this.o.streets, ...extra.map(({ pts, half }): StreetSpec => ({ pts, width: half * 2, walk: [0, 0], lanes: 0, oneway: true }))]) { const pts = resample(st.pts, 2), n = rights(pts); ([-1, 1] as const).forEach((e, q) => {
      const a = st.width / 2 + st.walk[q], up = st.walk[q] ? 0 : ROAD - 0.012;
      const V = (i: number, d: number): V3 => { const x = pts[i][0] + n[i][0] * d * e, z = pts[i][1] + n[i][1] * d * e, l = this.lift(x, z); return [x, H(x, z) + (d === a ? (st.walk[q] ? this.top(x, z) - 0.012 : up) : l !== null ? -0.12 : this.rise(x, z) - 0.02), z]; };
      for (let i = 1; i < pts.length; i++) {
        const m = V(i, a + 0.7), k = V(i - 1, a + 0.7); if (this.lift(m[0], m[2]) !== null && this.lift(k[0], k[2]) !== null) continue;
        const [A, B, C, D] = e > 0 ? [V(i - 1, a), V(i - 1, a + w), V(i, a + w), V(i, a)] : [V(i - 1, a + w), V(i - 1, a), V(i, a), V(i, a + w)];
        for (const p of [A, B, C, A, C, D]) { const gx = (H(p[0] + 1, p[2]) - H(p[0] - 1, p[2])) / 2, gz = (H(p[0], p[2] + 1) - H(p[0], p[2] - 1)) / 2, l = Math.hypot(gx, 1, gz); pos.push(...p); nor.push(-gx / l, 1 / l, -gz / l); }
      }
    }); }
    return { pos, nor };
  }
  build(mat: THREE.Material): THREE.Group {
    const H = this.o.height, { streets, crossings } = this.o;
    streets.forEach((st, id) => {
      const hw = st.width / 2, pts = resample(st.pts, 2.5), n = rights(pts);
      const V = (i: number, d: number, up: number): V3 => { const x = pts[i][0] + n[i][0] * d, z = pts[i][1] + n[i][1] * d; return [x, H(x, z) + up, z]; };
      for (let i = 1; i < pts.length; i++) for (const [a, b] of [[-hw, 0], [0, hw]]) this.quad(0, ASPHALT, V(i - 1, a, ROAD), V(i - 1, b, ROAD), V(i, b, ROAD), V(i, a, ROAD));
      for (const [px, pz] of [st.pts[0], st.pts[st.pts.length - 1]]) for (let q = 0; q < 10; q++) { const E = (k: number): V3 => { const x = px + Math.cos((k * Math.PI) / 5) * hw, z = pz + Math.sin((k * Math.PI) / 5) * hw; return [x, H(x, z) + ROAD - 0.003, z]; }; this.tri(0, ASPHALT, [px, H(px, pz) + ROAD - 0.003, pz], E(q + 1), E(q)); }
      // Vỉa hè: từng ô 1 m được cắt theo mép nhựa của những đường khác
      ([-1, 1] as const).forEach((e, q) => {
        const wk = st.walk[q]; if (!wk) return;
        const fine = resample(st.pts, 1), m = rights(fine), cols = [hw, hw + 0.18, hw + wk], P = (i: number, d: number): P4 => { const x = fine[i][0] + m[i][0] * d * e, z = fine[i][1] + m[i][1] * d * e; return { x, z, f: this.clear(id, x, z), s: i, d }; };
        const Y = (p: P4): V3 => [p.x, H(p.x, p.z) + this.top(p.x, p.z), p.z], D = (p: P4, up: number): V3 => [p.x, H(p.x, p.z) + up, p.z];
        let row = cols.map((d) => P(0, d));
        for (let i = 1; i < fine.length; i++) {
          const next = cols.map((d) => P(i, d));
          for (let c = 1; c < cols.length; c++) {
            const ring = e > 0 ? [row[c - 1], row[c], next[c], next[c - 1]] : [row[c], row[c - 1], next[c - 1], next[c]]; if (ring.every((p) => p.f <= 0)) continue;
            const cut: P4[] = [], edge: P4[] = [];
            ring.forEach((p, j) => { const r = ring[(j + 1) % 4]; if (p.f > 0) cut.push(p); if (p.f > 0 !== r.f > 0) { const t = p.f / (p.f - r.f), v = { x: lerp(p.x, r.x, t), z: lerp(p.z, r.z, t), f: 0, s: 0, d: lerp(p.d, r.d, t) }; cut.push(v); if (p.f > 0) edge.unshift(v); else edge.push(v); } });
            for (let j = 2; j < cut.length; j++) this.tri(c === 1 ? 2 : 1, c === 1 ? KERB_TOP : PAVER, Y(cut[0]), Y(cut[j - 1]), Y(cut[j]));
            if (edge.length === 2) { const [a, b] = edge, ta = Y(a), tb = Y(b); this.quad(2, KERB_SIDE, D(b, -0.15), D(a, -0.15), ta, tb); this.quad(2, KERB_SIDE, D(a, -0.15), D(b, -0.15), tb, ta); }
          }
          const a = row[0], b = next[0], g = row[2], h = next[2];
          if (a.f > 0 && b.f > 0) this.quad(2, KERB_SIDE, ...(e > 0 ? [D(b, 0), D(a, 0), Y(a), Y(b)] : [D(a, 0), D(b, 0), Y(b), Y(a)]) as [V3, V3, V3, V3]);
          if (g.f > 0 && h.f > 0) this.quad(2, KERB_SIDE, ...(e > 0 ? [D(g, -0.7), D(h, -0.7), Y(h), Y(g)] : [D(h, -0.7), D(g, -0.7), Y(g), Y(h)]) as [V3, V3, V3, V3]);
          row = next;
        }
        if (wk > 2.2) this.stripe(id, st.pts, e * (hw + 0.18 + Math.min(wk * 0.62, 2.3)), 0.32, YELLOW, undefined, WALK - 0.012);
      });
      // Vạch sơn
      if (st.edges !== false && st.width > 5) for (const e of [-1, 1]) this.stripe(id, st.pts, e * (hw - 0.4), 0.13, PAINT);
      const lane = st.lanes > 1 ? (st.width - 0.8) / st.lanes : 0;
      if (st.oneway) for (let i = 1; i < st.lanes; i++) this.stripe(id, st.pts, -hw + 0.4 + i * lane, 0.13, PAINT, [5, 5]);
      else if (st.lanes > 1 && st.centre !== 'none') this.stripe(id, st.pts, 0, 0.14, st.centre === 'dash' ? PAINT : YELLOW, st.centre === 'dash' ? [5, 5] : undefined);
    });
    // Vạch sang đường: các sọc song song với đường xe
    for (const c of crossings) {
      const L = lengthOf(c.pts); for (let s = 0.25; s < L; s += 0.9) {
        const p = pointAt(c.pts, s), q = pointAt(c.pts, Math.min(L, s + 0.45)); if (this.clear(-1, p.x, p.z) > -0.25 || this.clear(-1, q.x, q.z) > -0.25) continue;
        const road = this.heading(p.x, p.z), h = c.w / 2, rx = Math.cos(road), rz = Math.sin(road), side = Math.sign(p.dx * rz - p.dz * rx) || 1, V = (o: { x: number; z: number }, d: number): V3 => { const x = o.x + rx * d * side, z = o.z + rz * d * side; return [x, H(x, z) + ROAD + PAINT_UP + 0.004, z]; };
        this.quad(2, PAINT, V(p, -h), V(p, h), V(q, h), V(q, -h));
      }
    }
    const group = new THREE.Group(); group.name = 'duong';
    for (const g of this.cells.values()) {
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(g.col, 3)); b.setAttribute('aKind', new THREE.Float32BufferAttribute(g.kind, 1)); b.computeBoundingSphere();
      const m = new THREE.Mesh(b, mat); m.receiveShadow = true; m.name = 'duong'; group.add(m);
    }
    this.cells.clear(); return group;
  }
  /** Hướng của con đường mà điểm này nằm trên. */
  private heading(x: number, z: number) { let best = 9, a = 0; this.near.forEach((n) => { if (x < n.x0 || x > n.x1 || z < n.z0 || z > n.z1) return; for (let i = 1; i < n.pts.length; i++) { const d = along([n.pts[i - 1], n.pts[i]], x, z).d - n.hw; if (d < best) { best = d; a = n.ang[i - 1]; } } }); return a; }
}

/** GLSL cho mặt đường: `aKind` 0 nhựa, 1 gạch vỉa hè, 2 trơn (vạch sơn, bó vỉa). Dán sau `<color_fragment>`; cần `vPz` là toạ độ (x, z) thế giới. */
export const STREET_GLSL = /* glsl */ `
  { float sd=length(vViewPosition);
    if(vKind<.5){ float g=vn(vPz*.23)*.5+vn(vPz*1.1)*.3+vn(vPz*9.)*.2*smoothstep(40.,8.,sd); diffuseColor.rgb*=.86+.26*g;
      diffuseColor.rgb*=1.+(ph(floor(vPz*42.))-.5)*.2*smoothstep(12.,3.,sd);                       // hạt đá trong nhựa
      vec2 pt=vPz/vec2(7.3,4.1),pi=floor(pt),pf=abs(fract(pt)-.5); float pw=step(ph(pi+9.),.2)*smoothstep(.36,.355,max(pf.x,pf.y*1.1)); diffuseColor.rgb*=1.-pw*(.1+.1*ph(pi+4.));    /* miếng vá */ }
    else if(vKind<1.5){ vec2 q=uGrid*vPz, b=vec2(q.x/.6,q.y/.3); b.x+=.5*mod(floor(b.y),2.); vec2 id=floor(b),f=abs(fract(b)-.5); vec2 w=fwidth(b)*.75; float line=max(smoothstep(.5-.03-w.x,.5-.01,f.x),smoothstep(.5-.05-w.y,.5-.015,f.y)); float far=smoothstep(38.,12.,sd);
      float v=ph(id); diffuseColor.rgb*=mix(1.,(.90+.2*v)*(1.-.26*line),far)*(.95+.1*vn(vPz*.35)); }
    else diffuseColor.rgb*=.93+.14*vn(vPz*5.); }`;
/** Bó hoa văn gạch: hướng lưới gạch theo góc phố. */
export const streetGrid = (a: number) => new THREE.Matrix2(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a));
/** Số ngẫu nhiên ổn định theo vị trí. */
export const seeded = (x: number, z: number) => rng(Math.round(x * 13.7) * 7919 + Math.round(z * 11.3))();
