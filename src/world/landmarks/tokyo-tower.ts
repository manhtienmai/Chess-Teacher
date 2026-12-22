import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from '../../core/math';
import { shared, textSign, type Collider, type SignSpec } from '../kit';
import { crown, leafTexture, windy, type Blob } from '../nature';
import type { V3 } from '../region';
import type { Sky } from '../sky';

/*
 * Tháp Tokyo đúng tỉ lệ 1:1, gốc toạ độ ở tâm chân tháp, mặt trước (cửa FootTown) hướng +Z.
 *
 *   const tower = new TokyoTower(this.sky, { detail: 'near' });
 *   tower.group.position.set(x, y, z); this.scene.add(tower.group);
 *   this.colliders.push(...tower.solids(x, y, z));      // FootTown và bốn chân
 *   // trong tick: tower.update(dt, t);
 *
 * Bản 'far' (≤ 6 nghìn tam giác) dùng khi tháp chỉ là phông nền, cách hơn khoảng 500 m.
 */

// ——— Số đo thật, mét ———
export const TOWER = {
  height: 333,
  /** Khoảng cách tâm hai chân kề nhau ở mặt đất. */
  legs: 88,
  /** Mặt sàn tầng 2 đài chính; biển ghi 150 m vì tính từ mực nước biển. */
  deck: 125.3,
  /** Mặt sàn tầng 1 đài chính, biển ghi 145 m. */
  deckLow: 120.8,
  deckHalf: 15,
  /** Mặt sàn đài trên cùng, biển ghi 250 m. */
  topDeck: 223.55,
  /** Cửa kính đài chính, tính từ mặt sàn. */
  sill: 0.6, head: 3.2,
  footTown: { w: 76, d: 46, h: 23.5 },
} as const;
/**
 * Bề ngang thân tháp theo độ cao: đường cong lõm, không phải hình chóp thẳng. Uốn qua các mốc đo từ mô hình 3D
 * PLATEAU 2025 của Bộ Đất đai Nhật: bề ngang ngoài 71,8 m ở cao 23,5 m; 52,1 ở 41,8; 30,9 ở 78,2; 19 ở 119,5; 7 ở 223.
 */
const WIDTH: readonly (readonly [number, number])[] = [[0, 88], [8, 80.2], [16, 72.4], [24, 64.6], [32, 56.2], [38, 50.3], [42, 47.3], [48, 43.5], [54, 40], [60, 36.8], [66, 34], [72, 31.5], [78, 29.3], [86, 26.8], [94, 24.5], [102, 22.5], [110, 20.7], [119, 19], [131, 18.9], [223.3, 7], [239.2, 7], [251.4, 4.2]];
/** Cạnh mỗi chân giàn vuông. */
const LEG: readonly (readonly [number, number])[] = [[0, 8.5], [20, 7], [40, 5], [120, 2.5]];
const table = (t: readonly (readonly [number, number])[], h: number) => {
  let i = 1;
  while (i < t.length - 1 && t[i][0] < h) i++;
  const [a, b] = [t[i - 1], t[i]];
  return lerp(a[1], b[1], clamp((h - a[0]) / (b[0] - a[0]), 0, 1));
};
export const towerWidth = (h: number) => table(WIDTH, h);
/** Số ô kính mỗi mặt đài chính: số lẻ để giữa mặt luôn có một ô trống trải. */
const PANES = 9;
/** Nửa khoảng cách tâm chân, và nửa cạnh chân, ở độ cao h. */
const legAt = (h: number) => { const b = table(LEG, h); return { c: (towerWidth(h) - b * smooth(30, 121, h)) / 2, b: b / 2 }; };

/** Vành giàn trên đỉnh vòm, chỗ thân chui vào gầm đài, mép trên đài chính. */
const RING_LOW = 38, RING_TOP = 41.8, BODY_TOP = 119.5, ROOF = 130;
/** Vỏ đài chính: độ bo góc, độ lùi của kính, đáy và nóc. */
const DECK = { cut: 4.1, inset: 0.32, y0: BODY_TOP, y1: ROOF } as const;
/** Nửa bề ngang vỏ đài chính: tường hơi loe lên trên. */
const deckR = (y: number) => lerp(14.9, 15.55, clamp((y - DECK.y0) / (DECK.y1 - DECK.y0), 0, 1));
/** Ô kính sàn ở tầng 1 đài chính [x, z, nửa cạnh x, nửa cạnh z]: hai ô 160 × 60 cm phía trước, hai ô cũ 50 cm vuông hai bên. */
const LOOKDOWN: readonly (readonly [number, number, number, number])[] = [[-3.5, 12.25, 0.8, 0.3], [3.5, 12.25, 0.8, 0.3], [12.25, -3.5, 0.25, 0.25], [-12.25, -3.5, 0.25, 0.25]];
/** Hai lối đi thoát hiểm vòng quanh giếng thang máy, dùng khi thang dừng giữa chừng. */
const WALKWAYS = [53, 88];
const LEG_LEVELS = [1.35, 8, 16, 24, 31, RING_LOW, RING_TOP];
const BODY_LEVELS = [RING_TOP, 53, 65, 77, 88, 97.5, 106, 113.3, BODY_TOP];
const SHAFT = { x: 3.5, z: 3, y0: TOWER.footTown.h };

// ——— Màu ———
const ORANGE = '#e8542c', WHITE = '#f3eee2', DECK_WHITE = '#f3eee2', SOFFIT = '#e4ddce', DARK = '#3a3a3e', GLASS = '#6f8797', CONCRETE = '#b9b2a4';
/** Trên đài chính là bảy dải bằng nhau, bắt đầu và kết thúc bằng cam; bên dưới toàn cam. */
const BAND = (TOWER.height - ROOF) / 7;
const bandOf = (y: number) => (y < ROOF ? 0 : Math.min(6, Math.floor((y - ROOF) / BAND)));
const paint = (y: number) => (bandOf(y) % 2 ? WHITE : ORANGE);

const palette = new Map<string, V3>();
const rgb = (hex: string): V3 => { let c = palette.get(hex); if (!c) palette.set(hex, c = new THREE.Color(hex).toArray() as V3); return c; };

// ——— Vectơ nhỏ gọn ———
type P3 = readonly [number, number, number];
const UP: P3 = [0, 1, 0];
const sub = (a: P3, b: P3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: P3, b: P3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mid = (a: P3, b: P3, t = 0.5): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Bốn mặt tháp: (u dọc theo mặt, h, v từ trục ra ngoài) → toạ độ tháp. Mặt 0 hướng +Z. */
const FACES = [0, 1, 2, 3].map((k) => {
  const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k];
  return { p: (u: number, h: number, v: number): V3 => [u * c + v * s, h, v * c - u * s], n: [s, 0, c] as P3 };
});

/** Loại bề mặt, đọc trong shader. */
const SOLID = 0, WARM = 1, COOL = 2, LAMP = 3, CEILING = 4, ROOM = 5;

interface BeamOptions {
  /** Pháp tuyến của mặt chứa thanh; bề rộng nằm trong mặt đó. */
  up?: P3;
  /** Bề dày theo `up`; mặc định bằng bề rộng. */
  d?: number;
  c?: string;
  /** Cỡ chi tiết (m): thanh tự thu nhỏ rồi biến mất khi cỡ này không còn đủ một điểm ảnh. Âm: hiện ra khi chi tiết biến mất. */
  lod?: number;
  /** Bịt hai đầu. */
  cap?: boolean;
  kind?: number;
}
interface Lamp { p: P3; power: number; show?: boolean }
const OFF = 4; // hệ số nén độ lệch cạnh thanh vào Int16
const STRIDE = 16;

/**
 * Xưởng thép: gom mọi thanh thành một mesh. Mỗi đỉnh nhớ độ lệch so với tim thanh để shader
 * giữ thanh chính luôn dày khoảng một điểm ảnh khi nhìn xa, và cất các thanh giằng nhỏ đi đúng lúc.
 */
class Steel {
  /** Mỗi đỉnh 16 số: vị trí 3, pháp tuyến 3, màu 3, độ lệch cạnh 3 + cỡ chi tiết, loại + hai tham số. */
  private data = new Float32Array(STRIDE * 8192);
  private n = 0;
  private o = { x: 0, y: 0, z: 0, c: 1, s: 0 };

  get triangles() { return this.n / 2; }

  /** Vẽ trong hệ toạ độ con (dời và xoay quanh trục đứng). */
  at(x: number, y: number, z: number, ry: number, fn: () => void) {
    const k = this.o, c = Math.cos(ry), s = Math.sin(ry);
    this.o = { x: k.x + x * k.c + z * k.s, y: k.y + y, z: k.z - x * k.s + z * k.c, c: k.c * c - k.s * s, s: k.s * c + k.c * s };
    fn();
    this.o = k;
  }

  /** `coarse`: máy yếu, thanh ghép thành thanh đặc và bỏ chi tiết nhỏ. */
  constructor(private coarse = false) {}

  /** (x, y, z) là tim thanh, (ox, oy, oz) độ lệch ra cạnh: thu về 0 thì diện tích đúng bằng 0, không để lại vệt li ti. */
  private v(x: number, y: number, z: number, n: P3, c: V3, ox: number, oy: number, oz: number, lod: number, kind: number, a: number, b: number) {
    const o = this.o, k = this.n++ * STRIDE;
    if (k + STRIDE > this.data.length) { const big = new Float32Array(this.data.length * 2); big.set(this.data); this.data = big; }
    const d = this.data;
    d[k] = x * o.c + z * o.s + o.x; d[k + 1] = y + o.y; d[k + 2] = z * o.c - x * o.s + o.z;
    d[k + 3] = n[0] * o.c + n[2] * o.s; d[k + 4] = n[1]; d[k + 5] = n[2] * o.c - n[0] * o.s;
    d[k + 6] = c[0]; d[k + 7] = c[1]; d[k + 8] = c[2];
    d[k + 9] = ox * o.c + oz * o.s; d[k + 10] = oy; d[k + 11] = oz * o.c - ox * o.s; d[k + 12] = lod;
    d[k + 13] = kind; d[k + 14] = a; d[k + 15] = b;
  }

  /** Mặt bốn cạnh; `out` chỉ phía ngoài để tự chọn chiều mặt. Với kính: hai đỉnh đầu là mép dưới. */
  quad(a: P3, b: P3, c: P3, d: P3, out: P3, color: string, kind = SOLID, seed = 0) {
    let n = unit(cross(sub(b, a), sub(d, a)));
    if (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) < 0.5) n = unit(cross(sub(c, b), sub(a, b)));
    const flip = dot(n, out) < 0;
    if (flip) n = [-n[0], -n[1], -n[2]];
    const k = rgb(color), lo = 0, hi = kind === WARM || kind === COOL || kind === ROOM ? 1 : 0;
    const list: [P3, number][] = flip ? [[a, lo], [d, hi], [c, hi], [b, lo]] : [[a, lo], [b, lo], [c, hi], [d, hi]];
    for (const [p, t] of list) this.v(p[0], p[1], p[2], n, k, 0, 0, 0, 0, kind, t, seed);
  }

  /** Thanh thép từ a tới b, rộng w. Tự cắt tại ranh giới các dải sơn. */
  beam(a: P3, b: P3, w: number, o: BeamOptions = {}) {
    const { d = w, lod = 0, cap = false, kind = SOLID } = o;
    if (this.coarse && lod > 0 && lod < 0.18) return;
    if (!o.c) {
      const [p, q] = a[1] <= b[1] ? [a, b] : [b, a], i = bandOf(p[1] + 0.01), edge = ROOF + (p[1] < ROOF - 0.01 ? 0 : i + 1) * BAND;
      if (q[1] > edge + 0.05 && p[1] < edge - 0.05 && edge < TOWER.height - 1) { const m = mid(p, q, (edge - p[1]) / (q[1] - p[1])); this.beam(p, m, w, o); this.beam(m, q, w, o); return; }
    }
    const c = rgb(o.c ?? paint((a[1] + b[1]) / 2)), t = unit(sub(b, a));
    let up = o.up ?? UP;
    if (Math.abs(dot(t, up)) > 0.96) up = Math.abs(t[1]) > 0.9 ? [0, 0, 1] : UP;
    const side = unit(cross(t, up)), n = cross(side, t);
    const face = (N: P3, h: number, T: P3, g: number) => {
      const hx = N[0] * h, hy = N[1] * h, hz = N[2] * h, gx = T[0] * g, gy = T[1] * g, gz = T[2] * g;
      for (const [p, s] of [[a, 1], [a, -1], [b, -1], [b, 1]] as const) {
        const x = hx + gx * s, y = hy + gy * s, z = hz + gz * s;
        this.v(p[0], p[1], p[2], N, c, x, y, z, lod, kind, 0, 0);
      }
    };
    const neg = (q: P3): V3 => [-q[0], -q[1], -q[2]], W = w / 2, D = d / 2;
    face(side, W, n, D); face(neg(side), W, neg(n), D); face(n, D, neg(side), W); face(neg(n), D, side, W);
    if (cap) for (const [p, k] of [[a, -1], [b, 1]] as const) {
      const q = (i: number, j: number) => add(add(p, side, W * i), n, D * j);
      this.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), [t[0] * k, t[1] * k, t[2] * k], o.c ?? paint(p[1]));
    }
  }

  /** Thanh ghép kiểu thép cổ: hai thanh ray và các thanh giằng dích dắc; nhìn xa hoà thành một thanh đặc. */
  laced(a: P3, b: P3, w: number, o: { up?: P3; d?: number; rail?: number; lace?: number; pitch?: number } = {}) {
    const { up = UP, rail = 0.16, d = rail * 1.6, lace = 0.09, pitch = 1.25 } = o;
    if (this.coarse) { this.beam(a, b, w * 0.46, { up, d }); return; }
    const t = unit(sub(b, a)), side = unit(cross(t, Math.abs(dot(t, up)) > 0.96 ? [0, 0, 1] : up)), e = w / 2 - rail / 2;
    for (const s of [-1, 1]) this.beam(add(a, side, e * s), add(b, side, e * s), rail, { up, d, lod: rail });
    const n = Math.max(2, Math.round(dist(a, b) / (w * pitch)));
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      this.beam(add(mid(a, b, i / n), side, e * s), add(mid(a, b, (i + 1) / n), side, -e * s), lace, { up, d: lace * 0.8, lod: lace });
    }
    this.beam(a, b, w * 0.46, { up, d, lod: -rail });
  }

  box(c: string, w: number, h: number, d: number, x: number, y: number, z: number, kind = SOLID, seed = 0) {
    const X = w / 2, Z = d / 2, p = (i: number, j: number, k: number): V3 => [x + X * i, y + h * j, z + Z * k];
    this.quad(p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), [0, 0, 1], c, kind, seed);
    this.quad(p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), [0, 0, -1], c, kind, seed);
    this.quad(p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), [1, 0, 0], c, kind, seed);
    this.quad(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), [-1, 0, 0], c, kind, seed);
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), UP, c, kind, seed);
    this.quad(p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1), [0, -1, 0], c, kind, seed);
  }

  /** Ống nhiều cạnh từ a tới b. */
  tube(a: P3, b: P3, r0: number, r1: number, seg: number, c?: string, caps = true, kind = SOLID) {
    const t = unit(sub(b, a)), u = unit(cross(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : UP)), v = cross(t, u);
    const ring = (p: P3, r: number) => Array.from({ length: seg }, (_, i) => { const k = (i / seg) * Math.PI * 2; return add(add(p, u, Math.cos(k) * r), v, Math.sin(k) * r); });
    const A = ring(a, r0), B = ring(b, r1), col = c ?? paint((a[1] + b[1]) / 2);
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.quad(A[i], A[j], B[j], B[i], sub(mid(A[i], A[j]), a), col, kind); }
    if (caps) for (const [R, s, r] of [[A, -1, r0], [B, 1, r1]] as const) {
      if (r < 0.02) continue;
      for (let i = 1; i < seg - 1; i += 2) this.quad(R[0], R[i], R[i + 1], R[Math.min(i + 2, seg - 1)], [t[0] * s, t[1] * s, t[2] * s], col, kind);
    }
  }

  /** Bản mã tám cạnh ốp lên nút giàn. */
  plate(p: P3, n: P3, w: number, h: number, th: number, c?: string) {
    const u = unit(cross(Math.abs(n[1]) > 0.9 ? [0, 0, 1] : UP, n)), v = cross(n, u), k = 0.32, col = c ?? paint(p[1]);
    const pts = ([[-1, -1 + 2 * k], [-1 + 2 * k, -1], [1 - 2 * k, -1], [1, -1 + 2 * k], [1, 1 - 2 * k], [1 - 2 * k, 1], [-1 + 2 * k, 1], [-1, 1 - 2 * k]] as const).map(([x, y]) => add(add(add(p, u, (x * w) / 2), v, (y * h) / 2), n, th));
    this.quad(pts[0], pts[1], pts[2], pts[3], n, col); this.quad(pts[0], pts[3], pts[4], pts[7], n, col); this.quad(pts[4], pts[5], pts[6], pts[7], n, col);
    for (let i = 0; i < 8; i++) { const a = pts[i], b = pts[(i + 1) % 8]; this.quad(add(a, n, -th), add(b, n, -th), b, a, sub(mid(a, b), add(p, n, th)), col); }
  }

  /** Đinh tán: vòm nhỏ, biến mất khi nhìn xa. */
  rivet(p: P3, n: P3, r: number, c: string) {
    if (this.coarse) return;
    const u = unit(cross(Math.abs(n[1]) > 0.9 ? [0, 0, 1] : UP, n)), v = cross(n, u), k = rgb(c), tip = add(p, n, r * 0.7);
    const P = (i: number) => { const a = (i / 6) * Math.PI * 2; return add(add(p, u, Math.cos(a) * r), v, Math.sin(a) * r); };
    for (let i = 0; i < 6; i += 2) {
      const [a, b, d] = [P(i), P(i + 1), P(i + 2)], m = unit(add(sub(b, p), n, r * 1.4));
      for (const q of [tip, a, b, d]) { const o = sub(q, p); this.v(p[0], p[1], p[2], m, k, o[0], o[1], o[2], r * 2, SOLID, 0, 0); }
    }
  }

  /** Đai quanh hình vuông vát góc: nửa cạnh r0 ở dưới, r1 ở trên. `round` > 1: góc bo tròn bằng chừng ấy đoạn. `cut` là độ vát; cut = r(2 - √2) thành bát giác đều. `inward`: mặt quay vào trong (hoặc xuống dưới nếu đai nằm ngang). */
  belt(y0: number, r0: number, y1: number, r1: number, cut: number | [number, number], c: string, o: { kind?: number; panes?: number; seed?: number; inward?: boolean; round?: number } = {}) {
    const { kind = SOLID, panes = 1, seed = 1, inward = false, round = 1 } = o, [k0, k1] = typeof cut === 'number' ? [cut, cut] : cut, r = rng(seed);
    for (let i = 0; i < 8; i++) {
      const n = i % 2 ? round : panes, A = [r0, k0], B = [r1, k1];
      for (let q = 0; q < n; q++) {
        const P = (R: number[], y: number, t: number): V3 => { const [x, z] = rim(R[0], R[1], i, t, round > 1); return [x, y, z]; };
        const m = P(A, 0, 0.5), k = inward ? -1 : 1, out: V3 = y0 === y1 ? [0, k, 0] : [m[0] * k, Math.abs(r0 - r1) * 9 * (inward ? 1 : Math.sign(r0 - r1)), m[2] * k];
        this.quad(P(A, y0, q / n), P(A, y0, (q + 1) / n), P(B, y1, (q + 1) / n), P(B, y1, q / n), out, c, kind, r());
      }
    }
  }
  /** Mặt phẳng ngang vát góc. */
  slab(y: number, r: number, cut: number, c: string, up = true, round = 1) {
    const n: P3 = [0, up ? 1 : -1, 0];
    if (round > 1) { this.fan(Array.from({ length: 8 }, (_, i) => Array.from({ length: i % 2 ? round : 1 }, (_, q): V3 => { const [x, z] = rim(r, cut, i, i % 2 ? q / round : 0, true); return [x, y, z]; })).flat(), n, c); return; }
    const p = corners(r, cut).map(([x, z]): V3 => [x, y, z]);
    this.quad(p[0], p[1], p[2], p[3], n, c); this.quad(p[0], p[3], p[4], p[7], n, c); this.quad(p[4], p[5], p[6], p[7], n, c);
  }

  /** Đa giác lồi phẳng. */
  private fan(p: V3[], n: P3, c: string) { for (let i = 1; i < p.length - 1; i += 2) this.quad(p[0], p[i], p[i + 1], p[Math.min(i + 2, p.length - 1)], n, c); }
  /** Vành tròn `seg` cạnh: bán kính r0 ở dưới, r1 ở trên; hai độ cao bằng nhau thì thành vành phẳng. */
  ring(y0: number, r0: number, y1: number, r1: number, c: string, o: { kind?: number; seg?: number; seed?: number; inward?: boolean } = {}) {
    const { kind = SOLID, seg = 16, seed = 1, inward = false } = o, r = rng(seed), k = inward ? -1 : 1, P = (R: number, y: number, i: number): V3 => { const a = (i / seg) * Math.PI * 2; return [Math.sin(a) * R, y, Math.cos(a) * R]; };
    for (let i = 0; i < seg; i++) { const m = P(1, 0, i + 0.5); this.quad(P(r0, y0, i), P(r0, y0, i + 1), P(r1, y1, i + 1), P(r1, y1, i), y0 === y1 ? [0, k, 0] : [m[0] * k, ((r0 - r1) / (y1 - y0)) * k, m[2] * k], c, kind, r()); }
  }
  /** Đĩa tròn phẳng. */
  disc(y: number, r: number, c: string, up = true, seg = 16) { this.fan(Array.from({ length: seg }, (_, i): V3 => { const a = (i / seg) * Math.PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), [0, up ? 1 : -1, 0], c); }

  /** Nướng ánh đèn: mỗi đỉnh nhận sáng từ các đèn gần đó, nên nút giàn rực hơn và mặt trong sáng hơn mặt ngoài. */
  bake(lamps: Lamp[], gain = 1) {
    const L = [...lamps].sort((a, b) => a.p[1] - b.p[1]), m = L.length, reach = 28, D = this.data, N = this.n * STRIDE;
    const X = new Float64Array(m), Y = new Float64Array(m), Z = new Float64Array(m), P = new Float64Array(m);
    L.forEach((l, i) => { X[i] = l.p[0]; Y[i] = l.p[1]; Z[i] = l.p[2]; P[i] = l.power; });
    const start = new Int32Array(400); for (let y = 0, i = 0; y < 400; y++) { while (i < m && Y[i] < y - 10 - reach) i++; start[y] = i; }
    for (let i = 0; i < N; i += STRIDE) {
      if (D[i + 13] !== SOLID) continue;
      const ox = D[i + 9], oy = D[i + 10], oz = D[i + 11];
      // Hai đỉnh cùng đầu của một mặt thanh nhận sáng như nhau
      if ((i / STRIDE) % 2 && (ox || oy || oz)) { D[i + 14] = D[i + 14 - STRIDE]; continue; }
      const x = D[i] + ox, y = D[i + 1] + oy, z = D[i + 2] + oz, nx = D[i + 3], ny = D[i + 4], nz = D[i + 5], top = y + reach;
      let e = 0;
      for (let k = start[clamp(Math.floor(y) + 10, 0, 399)]; k < m && Y[k] <= top; k++) {
        const dx = X[k] - x, dy = Y[k] - y, dz = Z[k] - z, d2 = dx * dx + dy * dy + dz * dz, q = P[k] / (d2 + 7);
        if (q < 0.02) continue; // quá xa để thấy
        const inv = 1 / (Math.sqrt(d2) + 0.01), facing = (nx * dx + ny * dy + nz * dz) * inv, aim = 0.5 - dy * inv * 0.9;
        e += q * (0.1 + (facing > 0 ? 0.9 * facing : 0)) * (aim < 0.12 ? 0.12 : aim > 1 ? 1 : aim);
      }
      D[i + 14] = 1 - Math.exp(-e * gain);
    }
  }

  finish(mat: THREE.Material): THREE.Mesh {
    const n = this.n, D = this.data, idx = new Uint32Array((n / 4) * 6), g = new THREE.BufferGeometry();
    for (let i = 0, k = 0; i < n; i += 4) { idx[k++] = i; idx[k++] = i + 1; idx[k++] = i + 2; idx[k++] = i; idx[k++] = i + 2; idx[k++] = i + 3; }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint16Array(n * 4), off = new Int16Array(n * 4), misc = new Uint8Array(n * 4);
    for (let i = 0, k = 0; i < n; i++, k += STRIDE) {
      const a = i * 4, b = i * 3;
      pos[b] = D[k]; pos[b + 1] = D[k + 1]; pos[b + 2] = D[k + 2];
      for (let j = 0; j < 3; j++) { nor[a + j] = Math.round(D[k + 3 + j] * 127); col[a + j] = Math.round(Math.min(1, D[k + 6 + j]) * 65535); }
      col[a + 3] = 65535;
      for (let j = 0; j < 4; j++) off[a + j] = Math.round(clamp(D[k + 9 + j] / OFF, -1, 1) * 32767);
      misc[a] = D[k + 13]; misc[a + 1] = Math.round(clamp(D[k + 14], 0, 1) * 255); misc[a + 2] = Math.round(clamp(D[k + 15], 0, 1) * 255);
    }
    this.data = new Float32Array(0); this.n = 0; // trả lại bộ nhớ tạm
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    g.setAttribute('aOff', new THREE.BufferAttribute(off, 4, true)); g.setAttribute('aMisc', new THREE.BufferAttribute(misc, 4));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    // Bóng đổ luôn dùng bề dày thật của thanh
    const depth = new THREE.MeshDepthMaterial();
    depth.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aOff;').replace('#include <begin_vertex>', `vec3 transformed = position + aOff.xyz * step(0., aOff.w) * ${OFF.toFixed(1)};`); };
    m.customDepthMaterial = depth;
    return m;
  }
}
/** Tám đỉnh của hình vuông vát góc, bắt đầu từ cạnh +Z. */
function corners(r: number, k: number): [number, number][] {
  const e = r - k;
  return [[-e, r], [e, r], [r, e], [r, -e], [e, -r], [-e, -r], [-r, -e], [-r, e]];
}
const OCTAGON = 2 - Math.SQRT2;
/** Điểm ở phần `t` của cạnh thứ i trên hình vuông vát góc; cạnh lẻ là góc, `arc` thì bo tròn. */
function rim(r: number, k: number, i: number, t: number, arc: boolean): [number, number] {
  const C = corners(r, k), [ax, az] = C[i], [bx, bz] = C[(i + 1) % 8];
  if (!arc || i % 2 === 0) return [lerp(ax, bx, t), lerp(az, bz, t)];
  const cx = Math.sign(ax + bx) * (r - k), cz = Math.sign(az + bz) * (r - k), u = Math.cos((t * Math.PI) / 2), v = Math.sin((t * Math.PI) / 2);
  return [cx + (ax - cx) * u + (bx - cx) * v, cz + (az - cz) * u + (bz - cz) * v];
}

// ——— Vật liệu ———
/** Màu trời theo hướng nhìn, dùng cho kính và sương xa. */
const SKY_GLSL = 'vec3 skyAt(float y){ vec3 c=mix(uLow,uMid,smoothstep(0.,.3,y)); return mix(c,uTop,smoothstep(.25,.9,y)); }';

type Uniforms = Record<string, THREE.IUniform>;
/** Thép sơn, kính và đèn của tháp, gộp trong một vật liệu. `haze`: khoảng cách (m) mà sương xa nuốt khoảng 63% màu. */
function steelMaterial(sky: Sky, u: Uniforms, haze: number) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sky.uniforms(), u, { uGlow: shared.glow, uPix: shared.pointScale, uHaze: { value: 1 / haze } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aOff; attribute vec4 aMisc; uniform float uPix; varying vec3 vMisc; varying vec3 vWorld;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position; vMisc = vec3(aMisc.x, aMisc.yz / 255.);
        vec3 off = aOff.xyz * ${OFF.toFixed(1)}; float lod = aOff.w * ${OFF.toFixed(1)}, wide = length(off) * 1.414;
        if (wide > 0.) {
          float dist = max(.4, length((modelViewMatrix * vec4(position, 1.)).xyz)), px = projectionMatrix[1][1] * uPix * .5 / dist;
          float grow = clamp(.85 / (wide * px), 1., 9.), seen = smoothstep(.35, .85, abs(lod) * px);
          float k = lod > 0. ? seen : lod < 0. ? (1. - seen) * grow : grow; transformed += off * (k < .06 ? 0. : k);
        }
        #ifdef USE_INSTANCING
          vWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
        #else
          vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMisc; varying vec3 vWorld; uniform float uGlow, uHaze, uNight, uLand, uVeil, uAloft; uniform vec3 uTop, uMid, uLow, uSun, uDir;
        ${SKY_GLSL}`)
      // Ánh trời gián tiếp trung tính: mảng trắng trong bóng ngả xám ấm chứ không ngả lục
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * dot(reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.004)), vec3(.34)) * vec3(1.02, .985, 1.), .75);')
      .replace('#include <opaque_fragment>', `
        vec3 wn = inverseTransformDirection(normal, viewMatrix), wv = vWorld - cameraPosition; float far = length(wv); wv /= far;
        float on = smoothstep(.08, .85, uGlow), lit = vMisc.y;
        if (vMisc.x > 4.5) {
          // Cửa sổ FootTown: mỗi phòng một màu đèn, có phòng tắt; rèm, quầy hàng và người in bóng phía trong
          vec3 r = reflect(wv, wn); float fr = .22 + .7 * pow(1. - max(0., dot(-wv, wn)), 3.), sd = vMisc.z;
          vec3 day = mix(vColor.rgb * .34, r.y > 0. ? skyAt(r.y + .22) : uLow * .55, fr);
          float along = dot(vWorld.xz, normalize(vec2(wn.z, -wn.x) + 1e-4)), rm = floor(sd * 37.);
          vec3 tone = sd < .34 ? vec3(1., .60, .27) : sd < .6 ? vec3(1., .74, .46) : sd < .74 ? vec3(.80, .92, 1.) : vec3(1., .46, .20);
          float lamp = sd > .84 ? .05 : .55 + .5 * fract(sd * 91.7);
          float ceil = smoothstep(.10, .0, abs(lit - .86)) * step(.4, fract(along * .7 + sd)), desk = fract(sin(floor(along * 2.6 + rm) * 12.9898) * 43758.5453), shelf = step(lit, .15 + .13 * step(.55, desk));
          float who = step(.80, fract(sin(floor(along * 1.25 + rm * 3.) * 78.233) * 43758.5453)) * smoothstep(.20, .17, length(vec2((fract(along * 1.25) - .5) * .8, max(0., lit - .46) * 1.6)));
          float blind = step(.62, fract(sd * 7.7)) * step(1. - .45 * fract(sd * 23.), lit) * (.55 + .45 * step(.5, fract(lit * 13.)));
          vec3 room = tone * lamp * (.34 + .62 * smoothstep(-.1, 1., lit) + .9 * ceil) * (1. - .72 * max(shelf, who)) * (1. - .5 * blind);
          outgoingLight = mix(day, day * .2 + room, on);
        }
        else if (vMisc.x > 2.5) outgoingLight = vColor.rgb * mix(.95, 2.1, on);
        else if (vMisc.x > .5) {
          // Kính: soi trời ban ngày, hắt nắng thấp, và sáng đèn trong nhà về đêm
          vec3 r = reflect(wv, wn), L = normalize(uDir);
          float fr = .26 + .74 * pow(1. - max(0., dot(-wv, wn)), 3.);
          vec3 day = mix(vColor.rgb * .34, r.y > 0. ? skyAt(r.y + .22) : mix(uLow * .62, vColor.rgb * .5, min(1., -r.y * 2.)), fr) * (.93 + .14 * vMisc.z);
          day += uSun * (1. - uNight) * (pow(max(dot(r, L), 0.), 180.) * 2.4 + pow(max(dot(r, L), 0.), 9.) * .3);
          vec3 lamp = vMisc.x < 1.5 ? mix(vec3(1., .5, .17), vec3(1., .69, .36), lit) : mix(vec3(.2, .3, 1.), vec3(.62, .36, 1.), vMisc.z);
          outgoingLight = mix(day, day * .22 + lamp * (.3 + .5 * lit) * mix(.22, 1.25, smoothstep(.02, .3, vMisc.z) * (.55 + .45 * vMisc.z)), on);
        } else {
          // Landmark Light: màu tự rực theo lượng đèn đã nướng, không bao giờ phẳng
          float w = 1. - smoothstep(.3, .42, vColor.r - vColor.b);
          vec3 a = mix(vec3(.1, .012, .004), vec3(.86, .145, .012), smoothstep(.02, .5, lit)); a = mix(a, vec3(1.42, .38, .045), smoothstep(.42, 1., lit));
          vec3 b = mix(vec3(.11, .06, .04), vec3(.86, .5, .23), smoothstep(.02, .55, lit)); b = mix(b, vec3(1.25, .86, .47), smoothstep(.55, 1., lit));
          vec3 night = mix(a, b * (.07 + 1.03 * vColor.rgb), w);
          vec3 veil = vColor.rgb * vec3(.2, .11, .17) * (.15 + lit);
          outgoingLight = mix(outgoingLight, outgoingLight * mix(.3, .42, uVeil) + night * uLand + veil * uVeil, on);
        }
        // Nhìn xuống từ trong đài: thanh thép càng sâu càng nhạt, để thấy rõ mình đang ở cao bao nhiêu
        outgoingLight *= mix(1., .5, uAloft * on);
        outgoingLight = mix(outgoingLight, mix(mix(uMid, vec3(.86, .84, .82), .55), vec3(.30, .12, .06), on), uAloft * smoothstep(9., 92., cameraPosition.y - vWorld.y) * smoothstep(27., 33., vWorld.y) * mix(.24, .3, on) * step(4.4, abs(vMisc.x - 3.) + step(vMisc.x, .5) * 5.));
        float mist = (1. - exp(-far * uHaze)) * .9 * (1. - .35 * uNight);
        outgoingLight = mix(outgoingLight, skyAt(max(0., wv.y) * .8), mist);
        #include <opaque_fragment>`);
  };
  return m;
}

/** Quầng sáng trong lòng tháp: dải đứng luôn quay về camera, thép phía trước vẫn hiện rõ đường nét. */
function haloMesh(u: Uniforms, sky: Sky, power: number) {
  const pos: number[] = [], idx: number[] = [], n = 28;
  for (let i = 0; i <= n; i++) {
    const h = lerp(4, 262, i / n);
    pos.push(-1, h, towerWidth(h) * 0.62 + 5, 1, h, towerWidth(h) * 0.62 + 5);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { ...sky.uniforms(), ...u, uGlow: shared.glow, uK: { value: power } },
    vertexShader: `varying vec2 vP; varying float vNear; void main(){ vP=position.xy; vec3 o=(modelMatrix*vec4(0.,position.y,0.,1.)).xyz; vec3 d=cameraPosition-o; float l=length(d.xz); vNear=smoothstep(55.,170.,length(vec3(d.x,max(0.,cameraPosition.y-o.y+position.y-150.),d.z)));
      vec3 s=l>.01?vec3(-d.z,0.,d.x)/l:vec3(1.,0.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(o+s*position.x*position.z,1.); }`,
    fragmentShader: `varying vec2 vP; varying float vNear; uniform float uGlow,uLand,uK; void main(){ float e=1.-vP.x*vP.x, h=vP.y;
      float a=e*e*(.35+.5*exp(-pow((h-40.)/16.,2.))+.55*exp(-pow((h-112.)/17.,2.))+.4*exp(-pow((h-178.)/30.,2.)))*smoothstep(4.,30.,h)*(1.-smoothstep(215.,262.,h));
      gl_FragColor=vec4(vec3(1.,.36,.09)*a*uK*smoothstep(.08,.85,uGlow)*uLand*vNear,1.);
      #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}

/** Ánh đèn đổ xuống quảng trường: vầng cam dưới chân tháp và dải ấm trước mặt tiền FootTown. Nền quanh chân tháp nên phẳng. */
function spillMesh(u: Uniforms) {
  const { w, d } = TOWER.footTown, m = new THREE.Mesh(new THREE.CircleGeometry(96, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...u, uGlow: shared.glow },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vP; uniform float uGlow,uLand; void main(){ vec2 q=max(abs(vP)-vec2(${(w / 2).toFixed(1)},${(d / 2).toFixed(1)}),0.); float e=length(q), r=length(vP), rim=1.-smoothstep(60.,96.,r);
      float door=exp(-length((vP-vec2(0.,29.))/vec2(10.,7.)));
      vec3 c=vec3(1.,.34,.06)*uLand*.2*exp(-pow(r/52.,2.))*rim+vec3(1.,.6,.28)*(.2*exp(-e*.26)+.34*door*step(${(d / 2).toFixed(1)}-4.,vP.y))*rim;
      gl_FragColor=vec4(c*smoothstep(.08,.85,uGlow),1.);
      #include <colorspace_fragment>
      }`,
  }));
  m.position.y = 0.07;
  m.renderOrder = 1;
  return m;
}

/** Loại đốm đèn. */
const P_LAND = 0, P_VEIL = 1, P_RED = 2, P_CROWN = 3;
interface Dot { p: P3; size: number; kind: number; seed: number }
/** Mọi bóng đèn của tháp trong một lệnh vẽ: đèn chiếu, rèm kim cương, đèn báo máy bay, vương miện báo giờ. */
function lampPoints(dots: Dot[], u: Uniforms, sky: Sky) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(dots.flatMap((d) => [...d.p]), 3));
  g.setAttribute('aDot', new THREE.Float32BufferAttribute(dots.flatMap((d) => [d.size, d.kind, d.seed]), 3));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...sky.uniforms(), ...u, uGlow: shared.glow, uPix: shared.pointScale },
    vertexShader: `attribute vec3 aDot; uniform float uPix,uGlow,uTime,uLand,uVeil,uChime; varying vec3 vC; varying float vStar;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.); float k=aDot.y, s=aDot.z, on=smoothstep(.08,.6,uGlow), size=aDot.x; vStar=0.;
        if(k<.5) vC=vec3(1.,.56,.2)*1.25*uLand;
        else if(k<1.5){ // Diamond Veil: từng tầng đổi màu nối nhau, mỗi bóng nhấp nháy riêng
          float w=fract(s*7.31-uTime*.045+position.y*.0042)*4.; vec3 a=vec3(1.,.24,.5),b=vec3(1.,.55,.72),c=vec3(1.,.95,.9),d=vec3(.45,.95,.22);
          vC=w<1.?mix(a,b,w):w<2.?mix(b,c,w-1.):w<3.?mix(c,d,w-2.):mix(d,a,w-3.);
          float t=.5+.5*sin(uTime*(1.6+s*2.6)+s*60.); vC*=uVeil*(.5+.95*t*t*t); vStar=1.; size*=.9+.55*t; }
        else if(k<2.5){ float f=.5+.5*sin(uTime*2.094+s*6.28); vC=vec3(1.,.05,.03)*(.12+2.2*f*f); on=smoothstep(.1,.5,uGlow); }
        else { vC=mix(vec3(1.,.78,.5)*.55,vec3(1.,1.05,1.15)*2.4,uChime); vStar=uChime; size*=1.+uChime*.8; }
        vC*=on; float px=size*projectionMatrix[1][1]*uPix*.5/length(v.xyz); vC*=min(1.,px/2.); gl_PointSize=clamp(px,2.,uPix*.16);
        gl_Position=projectionMatrix*v; gl_Position.z-=.0006*gl_Position.w; if(on*(vC.r+vC.g)<.004) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `varying vec3 vC; varying float vStar; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=length(q); float a=1.-smoothstep(.08,.3,d)+pow(max(0.,1.-d),2.6)*.42;
      a+=vStar*(max(0.,1.-abs(q.x)*14.)*pow(max(0.,1.-abs(q.y)),2.)+max(0.,1.-abs(q.y)*14.)*pow(max(0.,1.-abs(q.x)),2.))*.5;
      gl_FragColor=vec4(vC*a,1.);
      #include <colorspace_fragment>
      }`,
  }));
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  return pts;
}

// ——— Dựng thân tháp (bản gần) ———
/** Bốn chân giàn hộp: thanh đứng, giằng chéo ghép, bản mã và đinh tán ở phần tay với tới. */
function legs(s: Steel) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const P = (i: number, j: number, h: number): V3 => { const { c, b } = legAt(h); return [sx * (c + i * b), h, sz * (c + j * b)]; };
    const levels = [...LEG_LEVELS, ...BODY_LEVELS.slice(1).flatMap((h, k) => [(h + BODY_LEVELS[k]) / 2, h])];
    for (let k = 0; k < levels.length - 1; k++) {
      const h0 = levels[k], h1 = levels[k + 1], low = h1 <= RING_TOP + 0.1, w = lerp(0.78, 0.38, smooth(0, 110, h0));
      const post = (i: number, j: number) => s.beam(P(i, j, h0), P(i, j, h1), w, { up: [sx * i, 0, 0] });
      for (const i of [-1, 1]) for (const j of [-1, 1]) post(i, j);
      const sides: [P3, (e: number, h: number) => V3][] = [
        [[sx, 0, 0], (e, h) => P(1, e, h)], [[-sx, 0, 0], (e, h) => P(-1, e, h)], [[0, 0, sz], (e, h) => P(e, 1, h)], [[0, 0, -sz], (e, h) => P(e, -1, h)],
      ];
      for (const [n, at] of sides) {
        const foot = k ? h0 : 2.5, a = at(-1, foot), b = at(1, foot), c = at(-1, h1), d = at(1, h1), x = mid(mid(a, d), mid(b, c));
        if (low) {
          const o = { up: n, rail: 0.18, lace: 0.105, d: 0.34, pitch: 1.75 };
          s.laced(a, d, 0.74, o); s.laced(b, c, 0.74, o); s.laced(c, d, 0.62, o);
          // Giằng phụ từ tâm chữ X
          const l = mid(a, c), r = mid(b, d);
          s.beam(l, r, 0.16, { up: n, lod: 0.24 }); s.beam(x, mid(c, d), 0.15, { up: n, lod: 0.2 });
          s.beam(l, mid(a, x, 0.5), 0.12, { up: n, lod: 0.18 }); s.beam(r, mid(b, x, 0.5), 0.12, { up: n, lod: 0.18 });
          s.plate(add(x, n, 0.19), n, 1.3, 1.3, 0.05);
          for (const [p, q] of [[c, d], [d, c]] as const) s.plate(add(add(p, unit(sub(q, p)), 0.42), n, w / 2 + 0.01), n, 1.55, 1.5, 0.06);
        } else {
          s.beam(a, d, 0.2, { up: n }); s.beam(b, c, 0.2, { up: n }); s.beam(c, d, 0.24, { up: n });
        }
      }
      // Vách ngang trong lòng chân
      s.beam(P(-1, -1, h1), P(1, 1, h1), low ? 0.28 : 0.16, { lod: 0.3 }); s.beam(P(1, -1, h1), P(-1, 1, h1), low ? 0.28 : 0.16, { lod: 0.3 });
      // Hai hàng đinh tán trên bốn mặt mỗi thanh đứng, chỉ ở 7 m dưới cùng
      if (k === 0) for (const i of [-1, 1]) for (const j of [-1, 1]) for (const n of [[sx * i, 0, 0], [0, 0, sz * j]] as P3[]) {
        const a = P(i, j, h0), b = P(i, j, h1), t: P3 = n[0] ? [0, 0, 1] : [1, 0, 0], L = dist(a, b);
        for (let q = 0.35; q < L - 1; q += 0.36) for (const e of [-1, 1]) s.rivet(add(add(mid(a, b, q / L), n, w / 2), t, e * w * 0.33), n, 0.05, '#c93f25');
      }
    }
  }
}

/** Vòm cong giữa hai chân kề nhau và vành giàn ngang 38–43 m: khung cửa khổng lồ ôm lấy FootTown. */
function arches(s: Steel) {
  const SEG = 18, H0 = 21, CROWN = 35.4, RIB = 2.6;
  for (const f of FACES) {
    const inner = (h: number) => { const { c, b } = legAt(h); return c - b; };
    const u0 = inner(H0);
    // Hai mặt phẳng của vòm: ngoài (+1) và trong (-1)
    const nodeLow = (i: number, e: number): V3 => { const t = (i / SEG) * 2 - 1, a = Math.asin(clamp(t, -1, 1)), h = H0 + (CROWN - H0) * Math.pow(Math.cos(a), 0.86), { c, b } = legAt(h); return f.p(u0 * t, h, c + e * b); };
    const nodeHigh = (i: number, e: number): V3 => {
      const t = (i / SEG) * 2 - 1, h = Math.min(RING_LOW, H0 + RIB * 1.5 + (CROWN + RIB - H0 - RIB * 1.5) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 0.8)), { c, b } = legAt(h);
      return f.p(Math.sign(t) * Math.min(Math.abs(u0 * t * 1.02), c - b), h, c + e * b);
    };
    for (let i = 0; i < SEG; i++) {
      for (const e of [-1, 1]) {
        const n: P3 = [f.n[0] * e, 0, f.n[2] * e], a = nodeLow(i, e), b = nodeLow(i + 1, e), c = nodeHigh(i, e), d = nodeHigh(i + 1, e);
        s.beam(a, b, 0.52, { up: n }); s.beam(c, d, 0.42, { up: n });
        s.beam(i % 2 ? a : c, i % 2 ? d : b, 0.24, { up: n });
        if (i) s.beam(a, c, 0.24, { up: n });
        // Lấp khoảng giữa lưng vòm và vành giàn
        const top = (p: V3): V3 => { const { c: k, b: m } = legAt(RING_LOW), u = dot(p, f.p(1, 0, 0)); return f.p(clamp(u, m - k, k - m), RING_LOW, k + e * m); };
        if (i && RING_LOW - c[1] > 1) { s.beam(c, top(c), 0.2, { up: n }); }
        if (RING_LOW - Math.min(c[1], d[1]) > 1.2) { const o = i < SEG / 2; s.beam(o ? c : d, top(o ? d : c), 0.18, { up: n }); }
      }
      const [a, b, c, d] = [nodeLow(i, -1), nodeLow(i + 1, 1), nodeLow(i, 1), nodeLow(i + 1, -1)];
      s.beam(i % 2 ? a : c, i % 2 ? b : d, 0.2); if (i) s.beam(a, c, 0.3);
    }
    // Vành giàn
    const lo = legAt(RING_LOW), hi = legAt(RING_TOP), BAY = 12;
    for (const e of [-1, 1]) {
      const n: P3 = [f.n[0] * e, 0, f.n[2] * e], A = (t: number) => f.p((lo.c - lo.b) * t, RING_LOW, lo.c + e * lo.b), B = (t: number) => f.p((hi.c - hi.b) * t, RING_TOP, hi.c + e * hi.b);
      s.beam(A(-1), A(1), 0.62, { up: n }); s.beam(B(-1), B(1), 0.62, { up: n });
      for (let i = 0; i < BAY; i++) {
        const t0 = (i / BAY) * 2 - 1, t1 = ((i + 1) / BAY) * 2 - 1;
        s.beam(A(t0), B(t1), 0.24, { up: n }); s.beam(A(t1), B(t0), 0.24, { up: n });
        if (i) s.beam(A(t0), B(t0), 0.3, { up: n });
      }
    }
    for (let i = 0; i < BAY; i++) {
      const t0 = (i / BAY) * 2 - 1, t1 = ((i + 1) / BAY) * 2 - 1, z = i % 2 ? 1 : -1;
      s.beam(f.p((lo.c - lo.b) * t0, RING_LOW, lo.c + z * lo.b), f.p((lo.c - lo.b) * t1, RING_LOW, lo.c - z * lo.b), 0.2);
      s.beam(f.p((hi.c - hi.b) * t0, RING_TOP, hi.c + z * hi.b), f.p((hi.c - hi.b) * t1, RING_TOP, hi.c - z * hi.b), 0.2);
      if (i) s.beam(f.p((lo.c - lo.b) * t0, RING_LOW, lo.c + lo.b), f.p((lo.c - lo.b) * t0, RING_LOW, lo.c - lo.b), 0.26);
    }
  }
}

/** Bốn mặt giàn từ vành vòm lên đài chính, thêm các vách ngang để nhìn từ dưới lên thấy dày đặc. */
function body(s: Steel) {
  const n = BODY_LEVELS.length - 1;
  for (const f of FACES) for (let k = 0; k < n; k++) {
    const h0 = BODY_LEVELS[k], h1 = BODY_LEVELS[k + 1], a = legAt(h0), b = legAt(h1), up = f.n;
    const L = (t: number) => f.p((a.c - a.b) * t, h0, a.c + a.b), H = (t: number) => f.p((b.c - b.b) * t, h1, b.c + b.b);
    const o = { up, rail: 0.17, lace: 0.09, d: 0.32, pitch: 1.5 }, w = lerp(0.95, 0.7, k / n);
    const cell = (t0: number, t1: number) => {
      s.laced(L(t0), H(t1), w, o); s.laced(L(t1), H(t0), w, o);
      const x = mid(mid(L(t0), H(t1)), mid(L(t1), H(t0))), l = mid(L(t0), H(t0)), r = mid(L(t1), H(t1));
      s.beam(l, x, 0.24, { up, lod: 0.4 }); s.beam(x, r, 0.24, { up, lod: 0.4 }); s.beam(x, mid(H(t0), H(t1)), 0.2, { up, lod: 0.34 });
      for (const [p, q] of [[l, L(t0)], [l, H(t0)], [r, L(t1)], [r, H(t1)]] as const) s.beam(mid(l === p ? l : r, x, 0.5), mid(q, x, 0.5), 0.15, { up, lod: 0.24 });
      s.plate(add(x, up, 0.18), up, 1.5, 1.5, 0.05);
    };
    if (k < 3) { cell(-1, 0); cell(0, 1); s.laced(L(0), H(0), 0.8, o); } else cell(-1, 1);
    if (k === n - 1) { s.beam(H(-1), H(1), 0.3); continue; } // vành trên cùng nằm khuất dưới gầm đài: để thoáng cho ô kính sàn nhìn xuống
    s.laced(H(-1), H(1), w, { ...o, up: UP, d: 0.4 });
    // Vành trong và giằng ngang nối hai vành
    const I = (t: number) => f.p((b.c - b.b) * t, h1, b.c - b.b), bays = Math.max(4, Math.round((b.c * 2) / 5.5));
    s.beam(I(-1), I(1), 0.34);
    for (let i = 0; i < bays; i++) { const t0 = (i / bays) * 2 - 1, t1 = ((i + 1) / bays) * 2 - 1; s.beam(i % 2 ? H(t0) : I(t0), i % 2 ? I(t1) : H(t1), 0.17, { lod: 0.28 }); }
  }
  for (const h of [RING_TOP, ...WALKWAYS]) {
    const { c, b } = legAt(h), r = c - b;
    for (const [k, f] of FACES.entries()) {
      const g = FACES[(k + 1) % 4], o = { rail: 0.18, lace: 0.1, d: 0.4, pitch: 1.5 };
      s.laced(f.p(0, h, r), g.p(0, h, r), 0.9, o);
      s.laced(f.p(0, h, r), f.p(0, h, k % 2 ? SHAFT.x : SHAFT.z), 0.9, o);
      const [x, z] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][k];
      s.laced([x * r, h, z * r], [x * SHAFT.x, h, z * SHAFT.z], 0.9, o);
      s.laced(f.p(-r / 2, h, r / 2), f.p(r / 2, h, r / 2), 0.7, o);
      // Lối đi thoát hiểm: sàn lưới và tay vịn từ giếng thang ra vành ngoài
      if (!WALKWAYS.includes(h)) continue;
      const v = k % 2 ? SHAFT.x : SHAFT.z, y = h + 0.24;
      s.quad(f.p(-0.6, y, v), f.p(0.6, y, v), f.p(0.6, y, r), f.p(-0.6, y, r), UP, '#a8402c'); s.quad(f.p(-0.6, y - 0.03, v), f.p(0.6, y - 0.03, v), f.p(0.6, y - 0.03, r), f.p(-0.6, y - 0.03, r), [0, -1, 0], '#a8402c');
      const e = (k % 2 ? SHAFT.z : SHAFT.x) + 1.5; s.quad(f.p(-e, y, v), f.p(e, y, v), f.p(e, y, v + 1.1), f.p(-e, y, v + 1.1), UP, '#a8402c'); s.quad(f.p(-e, y - 0.03, v), f.p(e, y - 0.03, v), f.p(e, y - 0.03, v + 1.1), f.p(-e, y - 0.03, v + 1.1), [0, -1, 0], '#a8402c');
      for (const q of [-0.6, 0.6]) { s.beam(f.p(q, y + 1.05, v + 1.1), f.p(q, y + 1.05, r), 0.07, { lod: 0.12 }); for (let i = 0; i < 5; i++) { const d = lerp(v + 1.1, r, i / 4); s.beam(f.p(q, y, d), f.p(q, y + 1.05, d), 0.05, { lod: 0.1 }); } }
    }
  }
}

/** Giếng thang máy giữa trục và cầu thang bộ ngoài trời đúng 590 bậc, từ mái FootTown lên tầng 1 đài chính. */
function shaftAndStair(s: Steel) {
  const { x: X, z: Z, y0 } = SHAFT, y1 = BODY_TOP + 0.4, n = 22;
  for (const x of [-X, X]) for (const z of [-Z, Z]) s.beam([x, y0, z], [x, y1, z], 0.42);
  for (const x of [-1.15, 1.15]) for (const z of [-0.95, 1.15]) s.beam([x, y0, z], [x, y1, z], 0.13, { c: '#cfc8ba', lod: 0.3 });
  for (let i = 0; i < n; i++) {
    const h0 = lerp(y0, y1, i / n), h1 = lerp(y0, y1, (i + 1) / n);
    for (const z of [-Z, Z]) { s.beam([-X, h1, z], [X, h1, z], 0.26, { up: [0, 0, 1] }); if (z < 0) s.beam([i % 2 ? -X : X, h0, z - 0.1], [i % 2 ? X : -X, h1, z - 0.1], 0.18, { up: [0, 0, 1] }); }
    for (const x of [-X, X]) { s.beam([x, h1, -Z], [x, h1, Z], 0.26, { up: [1, 0, 0] }); s.beam([x, h0, i % 2 ? -Z : Z], [x, h1, i % 2 ? Z : -Z], 0.18, { up: [1, 0, 0] }); }
    // Vách sáng màu phía sau và hai bên, để giữa lòng tháp luôn có một cột sáng
    const p = (x: number, z: number, h: number): V3 => [x, h, z], g0 = h0 + 0.2, g1 = h1 - 0.2;
    for (const e of [-1, 1]) {
      s.quad(p(-X + 0.25, -Z + 0.3 + e * 0.03, g0), p(X - 0.25, -Z + 0.3 + e * 0.03, g0), p(X - 0.25, -Z + 0.3 + e * 0.03, g1), p(-X + 0.25, -Z + 0.3 + e * 0.03, g1), [0, 0, e], '#cfc8ba');
    }
  }
  // Cầu thang gấp khúc bên phía +X
  const FL = 40, y = (k: number) => lerp(y0, TOWER.deckLow, k / FL), z0 = -1.72, z1 = 1.72;
  const lid = TOWER.deckLow - 0.12, under = (a: V3, b: V3): V3 => (b[1] <= lid ? b : mid(a, b, clamp((lid - a[1]) / (b[1] - a[1]), 0, 1)));
  for (let k = 0; k < FL; k++) {
    const STEPS = k % 4 === 3 ? 14 : 15, dir = k % 2 ? -1 : 1, x = dir > 0 ? 4.62 : 5.86, a: V3 = [x, y(k), dir > 0 ? z0 : z1], b: V3 = [x, y(k + 1), dir > 0 ? z1 : z0];
    for (const e of [-0.56, 0.56]) {
      s.beam([x + e, a[1], a[2]], under([x + e, a[1], a[2]], [x + e, b[1], b[2]]), 0.07, { up: [1, 0, 0], d: 0.24, c: ORANGE, lod: 0.22 });
      s.beam([x + e, a[1] + 1.05, a[2]], under([x + e, a[1] + 1.05, a[2]], [x + e, b[1] + 1.05, b[2]]), 0.055, { c: '#f0a08a', lod: 0.09 });
      for (let q = 0; q <= 3; q++) { const p = mid(a, b, q / 3); s.beam([x + e, p[1], p[2]], [x + e, Math.min(lid, p[1] + 1.05), p[2]], 0.04, { lod: 0.08 }); }
    }
    for (let q = 0; q < STEPS; q++) { const p = mid(a, b, (q + 0.5) / STEPS); if (p[1] + 0.12 < lid) s.beam([x - 0.54, p[1] + 0.08, p[2]], [x + 0.54, p[1] + 0.08, p[2]], 0.26, { d: 0.05, c: '#b53a28', lod: 0.16 }); }
    if (k < FL - 1) s.box('#a8402c', 2.5, 0.08, 0.95, 5.24, b[1] - 0.06, b[2] + dir * 0.5);
    s.beam([5.24, a[1], a[2]], under([5.24, a[1], a[2]], [5.24, b[1] + 0.3, b[2]]), 0.5, { up: [1, 0, 0], d: 0.9, lod: -0.2 });
  }
  for (const x of [4, 6.5]) for (const z of [-2.7, 2.7]) s.beam([x, y0, z], [x, y1, z], 0.16);
  for (let k = 0; k <= FL; k++) {
    const h = y(k) + 1.35;
    if (h > y1) break;
    for (const z of [-2.7, 2.7]) s.beam([4, h, z], [6.5, h, z], 0.08, { lod: 0.14 });
    s.beam([6.5, h, -2.7], [6.5, h, 2.7], 0.08, { lod: 0.14 });
    for (const z of [-1.6, -0.55, 0.55, 1.6]) s.beam([6.5, h, z], [6.5, Math.min(y1, h + y(1) - y0), z], 0.035, { c: '#a8a296', lod: 0.07 });
  }
}

/** Đài quan sát chính: hộp trắng hai tầng bo góc, hai dải cửa sổ, tường hơi loe lên trên. Mặt chỉ hướng ra ngoài. */
function mainDeck(s: Steel) {
  const { cut: CUT, inset: IN, y0, y1 } = DECK, roof = y1 - 0.45, { sill, head } = TOWER;
  /** Đai quanh vỏ; `ia`, `ib` là độ lùi vào so với mặt tường ngoài. */
  const shell = (a: number, ia: number, b: number, ib: number, c: string, o: Parameters<Steel['belt']>[6] = {}) => s.belt(a, deckR(a) - ia, b, deckR(b) - ib, [CUT - ia, CUT - ib], c, { round: 3, ...o });
  const wall = (a: number, b: number, i = 0) => shell(a, i, b, i, DECK_WHITE);
  const up = (y: number, ia: number, ib: number) => shell(y, ia, y, ib, DECK_WHITE), down = (y: number, ia: number, ib: number) => shell(y, ia, y, ib, '#cfc9c0', { inward: true });
  // Gầm đài: tấm phẳng, mép vát lên, dầm nan quạt, và mặt dưới của các ô kính sàn
  s.slab(y0, deckR(y0) - 1.7, CUT - 1.7, SOFFIT, false, 3); shell(y0, 1.7, y0 + 0.7, 0.1, SOFFIT);
  for (const f of FACES) {
    for (let i = -4; i <= 4; i++) s.beam(f.p(i * 2.35, y0 - 0.12, 9.7), f.p(i * 2.6, y0 - 0.12, 13.1), 0.24, { d: 0.22, c: '#b8b0a2' });
    s.beam(f.p(-10.4, y0 - 0.1, 11.3), f.p(10.4, y0 - 0.1, 11.3), 0.16, { d: 0.18, c: '#b8b0a2', lod: 0.24 });
  }
  for (const [x, z, a, b] of LOOKDOWN) s.quad([x - a, y0 - 0.02, z - b], [x + a, y0 - 0.02, z - b], [x + a, y0 - 0.02, z + b], [x - a, y0 - 0.02, z + b], [0, -1, 0], '#33424d');
  down(y0 + 0.7, 0.1, -0.15); wall(y0 + 0.7, y0 + 1.1, -0.15); up(y0 + 1.1, -0.15, 0);
  // Hai tầng: tường, cửa sổ lùi vào, tường; gờ ngang chia tầng
  const low = [TOWER.deckLow + sill, TOWER.deckLow + head], high = [TOWER.deck + sill, TOWER.deck + head];
  for (const [w0, w1, seed] of [[low[0], low[1], 5], [high[0], high[1], 9]]) { up(w0, 0, IN); shell(w0, IN, w1, IN, GLASS, { kind: WARM, panes: PANES, seed }); down(w1, IN, 0); }
  const walls = [[y0 + 1.1, low[0]], [low[1], 124.7], [125.1, high[0]], [high[1], y1 - 0.65]];
  for (const [a, b] of walls) wall(a, b);
  down(124.7, 0, -0.16); wall(124.7, 125.1, -0.16); up(125.1, -0.16, 0);
  down(y1 - 0.65, 0, -0.24); wall(y1 - 0.65, y1 + 0.05, -0.24); up(y1 + 0.05, -0.24, 0.12); shell(roof, 0.12, y1 + 0.05, 0.12, '#d8d2c6', { inward: true });
  s.slab(roof, deckR(roof), CUT, '#c9c3b7', true, 3);
  // Đố cửa sổ, trùng nhịp với nội thất; ở góc bo thì đứng tại chỗ gãy của kính
  const post = (a: number, b: number, d: number, w: number, o: BeamOptions) => {
    for (const f of FACES) for (let i = 0; i <= PANES; i++) { const u = (y: number) => lerp(-1, 1, i / PANES) * (deckR(y) - CUT); s.beam(f.p(u(a), a, deckR(a) - d), f.p(u(b), b, deckR(b) - d), w, { up: f.n, ...o }); }
    for (let i = 1; i < 8; i += 2) for (const t of [1 / 3, 2 / 3]) { const p = (y: number): V3 => { const [x, z] = rim(deckR(y) - d, CUT - d, i, t, true); return [x, y, z]; }, q = p(a); s.beam(q, p(b), w, { up: unit([q[0], 0, q[2]]), ...o }); }
  };
  for (const [a, b] of [low, high]) post(a, b, IN - 0.045, 0.1, { d: 0.08, c: DARK, lod: 0.2 });
  for (const [a, b] of walls) post(a + 0.05, b - 0.05, -0.02, 0.2, { d: 0.14, c: DECK_WHITE, lod: 0.24 }); // nẹp chia tấm trên tường trắng
  // Trên mái: phòng máy quanh thân tháp, lan can, tấm anten
  for (const f of FACES) {
    const box = (c: string, w: number, h: number, d: number, u: number, y: number, v: number) => s.box(c, f.n[0] ? d : w, h, f.n[0] ? w : d, ...f.p(u, y, v));
    for (const [u, w, h] of [[-6.1, 4.4, 2.5], [5.4, 5.2, 2.1]]) { box('#e8e2d5', w, h, 2.5, u, roof, 11.7); box('#cfc9bd', w + 0.3, 0.16, 2.8, u, roof + h, 11.7); }
    s.beam(f.p(-10.6, roof + 1.55, 14.3), f.p(10.6, roof + 1.55, 14.3), 0.09, { c: '#efe9dc', lod: 0.16 });
    for (let i = -5; i <= 5; i++) s.beam(f.p(i * 2.12, roof, 14.3), f.p(i * 2.12, roof + 1.55, 14.3), 0.07, { c: '#efe9dc', lod: 0.13 });
    for (const u of [-1.6, 1.2]) box(WHITE, 0.75, 3.2, 0.3, u, roof + 0.5, 10.6);
  }
}

/** Thân trên 130–222 m: một giàn bốn cột duy nhất, thon dần, bên trong có thang kính lên đài trên cùng. */
function upperBody(s: Steel) {
  const N = 12, B = ROOF - 0.45, y = (k: number) => B + (222 - B) * (1 - Math.pow(1 - k / N, 1.12)), r = (h: number) => towerWidth(h) / 2 - 0.25;
  for (const f of FACES) for (let k = 0; k < N; k++) {
    const h0 = y(k), h1 = y(k + 1), a = r(h0), b = r(h1), w = lerp(0.66, 0.42, k / N), up = f.n;
    const p = (u: number, h: number, v: number) => f.p(u, h, v);
    s.beam(p(a, h0, a), p(b, h1, b), lerp(0.62, 0.42, k / N), { up });
    const o = { up, rail: 0.14, lace: 0.08, d: 0.26, pitch: 2.9 };
    s.laced(p(-a, h0, a), p(b, h1, b), w, o); s.laced(p(a, h0, a), p(-b, h1, b), w, o);
    s.laced(p(-b, h1, b), p(b, h1, b), w, { ...o, up: UP });
    const m = (a + b) / 2, hm = (h0 + h1) / 2, X = p(0, lerp(h0, h1, a / (a + b)), m);
    s.beam(p(-m, hm, m), X, 0.17, { up, lod: 0.32 }); s.beam(p(m, hm, m), X, 0.17, { up, lod: 0.32 }); s.beam(X, p(0, h1, b), 0.14, { up, lod: 0.26 });
    s.beam(p(-m / 2, lerp(hm, h0, 0.5), (a + m) / 2), p(-m, hm, m), 0.12, { up, lod: 0.2 }); s.beam(p(m / 2, lerp(hm, h0, 0.5), (a + m) / 2), p(m, hm, m), 0.12, { up, lod: 0.2 });
    s.plate(add(X, up, 0.15), up, 1, 1, 0.05);
    s.beam(f.p(0, h1, b), FACES[(FACES.indexOf(f) + 1) % 4].p(0, h1, b), 0.2, { lod: 0.36 });
  }
  for (const x of [-1.45, 1.45]) {
    for (const i of [-0.95, 0.95]) for (const j of [-0.95, 0.95]) s.beam([x + i, B, j], [x + i, 222, j], 0.14);
    for (let k = 0; k < 28; k++) {
      const h = lerp(ROOF + 1.5, 220, k / 27);
      for (const j of [-0.95, 0.95]) { s.beam([x - 0.95, h, j], [x + 0.95, h, j], 0.09, { lod: 0.16 }); s.beam([x + j, h, -0.95], [x + j, h, 0.95], 0.09, { lod: 0.16 }); }
    }
  }
}

/** Đài trên cùng: trống tròn, phình nhất ngang bệ cửa sổ rồi thu dần lên mái. */
function topDeck(s: Steel) {
  const white = '#f3eee2', shade = '#cfc9c0', y = TOWER.topDeck, g0 = y + 0.85, g1 = y + 3.35, top = 229.1, R = 7.75, N = 24;
  const ring = (a: number, ra: number, b: number, rb: number, c: string, o: Parameters<Steel['ring']>[5] = {}) => s.ring(a, ra, b, rb, c, { seg: N, ...o });
  s.disc(221.7, 4.95, SOFFIT, false, N); ring(221.7, 4.95, y - 0.45, 7.3, SOFFIT);
  ring(y - 0.45, 7.3, y - 0.45, R, shade, { inward: true }); ring(y - 0.45, R, g0, R, white); ring(g0, R, g0, R - 0.32, white);
  ring(g0, R - 0.32, g1, R - 0.55, '#66809a', { kind: COOL, seed: 3 });
  ring(g1, R - 0.55, g1, R - 0.24, shade, { inward: true }); ring(g1, R - 0.24, top, 6.95, white); ring(top, 6.95, top, 6.6, white); ring(top - 0.5, 6.6, top, 6.6, shade, { inward: true }); s.disc(top - 0.5, 6.65, '#c9c3b7', true, N);
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, p = (r: number, h: number): V3 => [Math.sin(a) * r, h, Math.cos(a) * r]; s.beam(p(R - 0.28, g0), p(R - 0.51, g1), i % 3 ? 0.08 : 0.15, { up: [Math.sin(a), 0, Math.cos(a)], c: '#4a5058', lod: 0.2 }); }
}

/** Trên đài: giàn chảo thu phát, lồng anten số hình trụ, cột vuông hai nấc và anten FM ở đỉnh, 229–333 m. */
function mast(s: Steel, far = false) {
  const lv = far ? [228.6, 239.2, 251.4] : [228.6, 232.2, 235.7, 239.2, 243.3, 247.4, 251.4], r = (h: number) => towerWidth(h) / 2 - 0.2;
  for (const f of FACES) for (let k = 0; k < lv.length - 1; k++) {
    const [h0, h1] = [lv[k], lv[k + 1]], a = r(h0), b = r(h1), w = far ? 0.55 : 0.24;
    s.beam(f.p(a, h0, a), f.p(b, h1, b), far ? 0.8 : 0.4, { up: f.n });
    s.beam(f.p(-a, h0, a), f.p(b, h1, b), w, { up: f.n }); s.beam(f.p(a, h0, a), f.p(-b, h1, b), w, { up: f.n }); s.beam(f.p(-b, h1, b), f.p(b, h1, b), far ? 0.6 : 0.3, { up: f.n });
  }
  // Chảo thu phát hình trống, gắn quanh thân ngay trên đài
  const drums: [number, number, number, number][] = [[0, 232, -1.7, 2.3], [0, 232.2, 1.6, 1.7], [1, 233.4, 0.6, 2.5], [2, 231.8, -1, 2], [2, 236.4, 1, 1.8], [3, 232.6, 0.4, 2.3], [3, 236.6, -0.9, 1.8], [0, 236.4, 0.3, 2], [1, 236.8, -1, 1.6]];
  for (const [f, h, u, d] of far ? drums.slice(0, 5) : drums) {
    const v = r(h) + 0.5, n = FACES[f];
    s.tube(n.p(u, h, v), n.p(u, h, v + 0.75), d / 2, d / 2, far ? 6 : 10, '#f6f3ea');
    if (!far) { s.beam(n.p(u, h, v - 0.9), n.p(u, h, v), 0.22, { c: '#8a8a86' }); s.tube(n.p(u, h, v + 0.75), n.p(u, h, v + 0.95), d / 2.3, d / 4, 10, '#dcd8cd'); }
  }
  // Lồng anten số 239–251 m: ba vành sàn tròn, trụ đứng và các tấm phát sóng xếp quanh
  const [c0, c1] = [239.2, 251.4], R = 6.45, seg = far ? 12 : 16, decks = far ? [c0, c1 - 0.3] : [c0, 245.2, c1 - 0.3];
  for (const h of decks) { s.disc(h, R, '#cfc9bd', false, seg); s.ring(h, R, h + 0.3, R, paint(h), { seg }); s.disc(h + 0.3, R, '#cfc9bd', true, seg); }
  if (far) s.ring(c0 + 0.5, R - 0.2, c1 - 0.5, R - 0.2, '#ece7db', { seg });
  else for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, p = (d: number, h: number): V3 => [Math.sin(a) * d, h, Math.cos(a) * d];
    s.beam(p(R - 0.15, c0), p(R - 0.15, c1), 0.2, { up: [Math.sin(a), 0, Math.cos(a)] }); if (i % 2 === 0) for (const h of decks) s.beam(p(2.4, h + 0.15), p(R - 0.2, h + 0.15), 0.2, { d: 0.34, lod: 0.3 });
    s.at(0, 0, 0, a + Math.PI / seg, () => { for (const h of [239.75, 242.5, 245.75, 248.4]) { s.box('#f3efe4', 1.62, 2.45, 0.2, 0, h, R - 0.32); s.box('#bdb7aa', 1.3, 0.1, 0.06, 0, h + 1.18, R - 0.2); } });
  }
  // Cột vuông hai nấc bọc các tấm anten, nhỏ dần đúng theo đường viền thật
  for (const [a, b, core, half, w, rows] of [[c1, 274.7, 2.1, 1.92, 1.7, far ? 4 : 9], [274.7, 312.9, 1.35, 1.33, 1.15, far ? 5 : 13]]) {
    s.beam([0, a, 0], [0, b, 0], core, { up: [0, 0, 1], cap: true });
    for (let i = 0; i < rows; i++) for (const f of FACES) {
      const h = lerp(a + 0.5, b - 0.3, (i + 0.5) / rows), v = half - 0.1, tall = ((b - a) / rows) * 0.62, panel = paint(h) === WHITE ? '#fbf8f0' : '#cf4227';
      s.box(panel, f.n[0] ? 0.14 : w, tall, f.n[0] ? w : 0.14, ...f.p(0, h - tall / 2, v)); if (far) continue;
      for (const e of [-0.3, 0.3]) s.beam(f.p(e * w, h, core / 2), f.p(e * w, h, v), 0.12, { lod: 0.24 });
      for (const e of [-0.3, 0.3]) s.beam(f.p(-w * 0.45, h + e * tall, v + 0.12), f.p(w * 0.45, h + e * tall, v + 0.12), 0.07, { lod: 0.14, c: '#8d8a84' });
    }
    s.box(paint(b), half * 2, 0.25, half * 2, 0, b, 0);
  }
  // Trụ vuông thay năm 2012, anten FM, kim thu lôi: đỉnh đúng 333 m
  s.beam([0, 313, 0], [0, 331.9, 0], 0.68, { up: [0, 0, 1], cap: true }); s.beam([0, 331.9, 0], [0, TOWER.height, 0], 0.14, { up: [0, 0, 1], c: '#8c8c88' });
  for (let i = 0; i < 5; i++) for (const f of FACES) { const h = 317.5 + i * 3.1; s.beam(f.p(0, h, 0.3), f.p(0, h, 1.15), far ? 0.3 : 0.12, { d: 0.12 }); if (!far) s.beam(f.p(0, h - 0.75, 1.15), f.p(0, h + 0.75, 1.15), 0.1, {}); }
}

/** Bốn móng bê tông: bệ vát, đế thép, rào lưới xanh. Mép rào là khối chặn. */
const PAD = 5.6;
function footings(s: Steel) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.at(sx * 44, 0, sz * 44, 0, () => {
    s.belt(-0.6, 5, 0.75, 5, 0.25, CONCRETE); s.belt(0.75, 5, 1.2, 4.72, 0.25, '#c8c2b5'); s.slab(1.2, 4.72, 0.25, '#beb7a9');
    s.belt(0, 5.03, 0.22, 5.03, 0.25, '#8c8f78');
    const { b } = legAt(1.35);
    for (const x of [-b, b]) for (const z of [-b, b]) {
      s.box('#a39d90', 2.1, 0.12, 2.1, x, 1.2, z); s.box('#b23a24', 1.65, 0.14, 1.65, x, 1.32, z);
      for (const i of [-1, 1]) for (const j of [-1, 1]) s.tube([x + i * 0.64, 1.46, z + j * 0.64], [x + i * 0.64, 1.62, z + j * 0.64], 0.07, 0.07, 6, '#6e6a63');
      // Đế đúc thuôn theo hướng thanh đứng nghiêng vào trong
      const e = (h: number, w: number) => ([[-w, w], [w, w], [w, -w], [-w, -w]] as const).map(([i, j]): V3 => { const g = legAt(h); return [sx * (g.c + (x * sx > 0 ? g.b : -g.b)) - sx * 44 + i, h, sz * (g.c + (z * sz > 0 ? g.b : -g.b)) - sz * 44 + j]; });
      for (const [h0, r0, h1, r1] of [[1.46, 0.72, 1.62, 0.7], [1.62, 0.62, 2.7, 0.44]]) { const p = e(h0, r0), q = e(h1, r1); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s.quad(p[i], p[j], q[j], q[i], ([[0, 0.2, 1], [1, 0.2, 0], [0, 0.2, -1], [-1, 0.2, 0]] as const)[i], '#c23f26'); } s.quad(q[0], q[1], q[2], q[3], UP, '#c23f26'); }
    }
    for (const f of FACES) {
      const g = '#4f7d5b', v = PAD;
      for (const h of [0.12, 0.62, 1.12]) s.beam(f.p(-v, h, v), f.p(v, h, v), 0.045, { c: g, lod: 0.1 });
      s.box('#40633b', f.n[0] ? 0.56 : v * 2 + 1.7, 0.44, f.n[0] ? v * 2 + 1.7 : 0.56, ...f.p(0, 0, v + 0.6)); // lõi luống đỗ quyên
      for (let i = 0; i <= 28; i++) s.beam(f.p(-v + (i * v) / 14, 0, v), f.p(-v + (i * v) / 14, i % 4 ? 1.1 : 1.22, v), i % 4 ? 0.018 : 0.07, { c: g, lod: i % 4 ? 0.04 : 0.12 });
    }
  });
}

/** Hàng rào đỗ quyên quanh bốn chân, nở điểm hoa hồng. */
function azaleas() {
  const blobs: Blob[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const f of FACES) for (let i = 0; i < 12; i++) { const p = f.p(-6.2 + i * 1.02, 0.36, PAD + 0.62); blobs.push({ x: sx * 44 + p[0], y: 0.34, z: sz * 44 + p[2], r: 0.62 }); }
  const g = crown(blobs, 2600, 0.2, 77, 0.95), c = g.attributes.color as THREE.BufferAttribute, r = rng(4), t = new THREE.Color();
  for (let i = 0; i < c.count; i += 6) { const top = g.attributes.position.getY(i) > 0.5; t.set(r() < (top ? 0.42 : 0.12) ? ['#f284ad', '#ffb3cd', '#e4568c'][Math.floor(r() * 3)] : ['#5f9350', '#6fa35a', '#517f49'][Math.floor(r() * 3)]); for (let k = i; k < i + 6; k++) c.setXYZ(k, c.getX(k) * t.r, c.getY(k) * t.g, c.getZ(k) * t.b); }
  const m = new THREE.Mesh(g, windy(new THREE.MeshLambertMaterial({ map: leafTexture(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }), { sway: 0.6 }));
  m.receiveShadow = true;
  return m;
}

// ——— Biển chữ ———
interface Board extends SignSpec { x: number; y: number; z: number; bw: number; bh: number; ry?: number; rx?: number }
/** Gộp mọi biển chữ vào một ảnh và một mesh. */
function boards(list: Board[], sky: Sky, haze: number, power = 0.62) {
  const W = 1024, cv = document.createElement('canvas'), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let cx = 0, cy = 0, row = 0;
  const rects = list.map((b) => { const w = b.w ?? 512, h = b.h ?? 128; if (cx + w > W) { cx = 0; cy += row + 2; row = 0; } const r = { x: cx, y: cy, w, h }; cx += w + 2; row = Math.max(row, h); return r; });
  cv.width = W; cv.height = 2 ** Math.ceil(Math.log2(cy + row));
  const c = cv.getContext('2d')!, m = new THREE.Matrix4(), v = new THREE.Vector3();
  list.forEach((b, i) => {
    const t = textSign(b), r = rects[i];
    c.drawImage(t.image as HTMLCanvasElement, r.x, r.y); t.dispose();
    m.makeRotationFromEuler(new THREE.Euler(b.rx ?? 0, b.ry ?? 0, 0, 'YXZ')).setPosition(b.x, b.y, b.z);
    const n = new THREE.Vector3(0, 0, 1).transformDirection(m).toArray(), k = i * 4;
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push(...v.set((x - 0.5) * b.bw, (y - 0.5) * b.bh, 0).applyMatrix4(m).toArray()); nor.push(...n);
      uv.push((r.x + 0.5 + x * (r.w - 1)) / W, 1 - (r.y + 0.5 + (1 - y) * (r.h - 1)) / cv.height);
    }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const mat = new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: map, fog: false });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sky.uniforms(), { uGlow: shared.glow, uHaze: { value: 1 / haze } });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uGlow, uHaze; uniform vec3 uTop, uMid, uLow; ${SKY_GLSL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance *= .08 + smoothstep(.08, .85, uGlow) * ${power.toFixed(2)};`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, skyAt(0.), (1. - exp(-length(vViewPosition) * uHaze)) * .85);\n#include <opaque_fragment>');
  };
  return new THREE.Mesh(g, mat);
}

// ——— FootTown ———
const FOOT_BOARDS: Board[] = [
  { text: 'TOKYO TOWER', bg: '#f8f2e6', fg: '#dd3f26', w: 1022, h: 128, size: 0.86, x: 0, y: 25.95, z: 22.83, bw: 27, bh: 3.3 },
  { text: '東京タワー', bg: '#dd4427', fg: '#fffaf0', w: 500, h: 100, size: 0.8, x: 0, y: 5.34, z: 27.83, bw: 6.4, bh: 1.28 },
  { text: 'FOOT TOWN', bg: null, fg: '#b8452c', w: 500, h: 100, size: 0.8, font: 'body', x: -32.2, y: 22.82, z: 23.08, bw: 5, bh: 1 },
  { text: '正面玄関  ENTRANCE', bg: '#d4432a', fg: '#ffffff', w: 512, h: 64, font: 'body', x: 0, y: 3.62, z: 22.58, bw: 6.4, bh: 0.55 },
  { text: '展望台 150m', bg: '#2f4a6b', fg: '#ffffff', w: 100, h: 440, vertical: true, font: 'body', x: -8.75, y: 10.6, z: 23.45, bw: 1.35, bh: 6 },
  { text: 'おみやげ', bg: '#d4432a', fg: '#fff6e6', w: 100, h: 440, vertical: true, font: 'body', x: 8.75, y: 10.6, z: 23.45, bw: 1.35, bh: 6 },
  { text: '333', bg: null, fg: '#f7f1e2', w: 420, h: 200, size: 0.95, x: -4.6, y: 23.62, z: 13.4, bw: 13.6, bh: 6.4, rx: -Math.PI / 2, ry: Math.PI },
];

/** Bề rộng mỗi gian tiệm hai bên cửa chính, khớp với footTownShops trong tower-shops.ts. */
const SHOP_BAY = (29 - 4.6) / 4;
/** FootTown: toà nhà năm tầng 76 × 46 m lọt giữa bốn chân, mặt tiền kính hướng +Z. */
function footTown(s: Steel) {
  const { w: W, d: D, h: H } = TOWER.footTown, F = H / 5, REC = 0.42, wall = '#e6dac4', trim = '#f6f0e3', base = '#ab9c85', glass = '#4f6a80', door = 4.6, deep = 3.4;
  const r = rng(12);
  const facade = (L: number, front: boolean) => {
    const E = L / 2, pier = 1.7, x0 = -E + pier, x1 = E - pier, n = Math.round((x1 - x0) / 2.9);
    const rect = (a: number, b: number, y0: number, y1: number, z: number, c: string, kind = SOLID, seed = 0) => s.quad([a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], [0, 0, 1], c, kind, seed);
    const flat = (a: number, b: number, y: number, z0: number, z1: number, up: boolean, c: string) => s.quad([a, y, z0], [b, y, z0], [b, y, z1], [a, y, z1], [0, up ? 1 : -1, 0], c);
    for (const e of [-1, 1]) { rect(Math.min(e * E, e * (E - pier)), Math.max(e * E, e * (E - pier)), F, H, 0, wall); s.box(trim, 0.5, H - F, 0.24, e * (E - 0.25), F, 0.02); }
    let last = 0.5;
    for (let f = 1; f <= 4; f++) {
      const y = F * f, a = y + 1.05, b = y + 3.3;
      rect(x0, x1, f === 1 ? F : y - F + 3.3, a, 0, wall);
      flat(x0, x1, a, -REC, 0, true, trim); flat(x0, x1, b, -REC, 0, false, '#b3a68f');
      for (let i = 0; i < n; i++) rect(lerp(x0, x1, i / n), lerp(x0, x1, (i + 1) / n), a, b, -REC, glass, ROOM, i % 3 && r() < 0.6 ? last : (last = r()));
      for (let i = 0; i <= n; i++) s.box(trim, 0.2, b - a, 0.5, lerp(x0, x1, i / n), a, -REC / 2 + 0.06);
      s.box(trim, L + 0.3, 0.16, 0.34, 0, y - 0.08, 0.1);
      s.beam([x0, a + 1.5, -REC + 0.06], [x1, a + 1.5, -REC + 0.06], 0.08, { c: '#e9e2d2', lod: 0.14 });
    }
    rect(x0, x1, F * 4 + 3.3, H, 0, wall);
    s.box(trim, L + 0.5, 0.3, 0.5, 0, H - 0.15, 0.05);
    // Tầng trệt
    const cols = Math.round(L / 5.8);
    if (!front) {
      rect(-E, E, 0, F, 0, base); s.box('#8d7f69', L + 0.1, 0.5, 0.16, 0, 0, 0.04);
      for (let i = 0; i < cols; i++) {
        const x = lerp(-E, E, (i + 0.5) / cols);
        if (i % 3 === 1) { s.box('#4f6a72', 2.2, 2.7, 0.14, x, 0, 0.05); s.box(trim, 2.6, 0.16, 0.3, x, 2.7, 0.1); s.box('#cfd8d8', 0.06, 2.5, 0.18, x, 0.1, 0.05); }
        else { rect(x - 1.9, x + 1.9, 1.3, 3.5, 0.05, glass, ROOM, r() * 0.84); s.box(trim, 4.1, 0.16, 0.3, x, 1.14, 0.08); s.box(trim, 0.14, 2.2, 0.16, x, 1.3, 0.06); s.box(trim, 4.1, 0.14, 0.2, x, 3.5, 0.08); }
      }
      return;
    }
    for (const e of [-1, 1]) {
      const a = e * door, b = e * E, m = 5, bay = (i: number) => (i < m ? a + e * SHOP_BAY * i : b);
      for (let i = 0; i < m; i++) {
        const u = bay(i), v = bay(i + 1), l = Math.min(u, v), h = Math.max(u, v);
        rect(l, h, 0.4, 3.9, -0.5, '#6d8794', WARM, 0.55 + r() * 0.45); s.box('#c9bda6', 0.75, F, 0.85, v + (i === m - 1 ? -e * 0.36 : 0), 0, -0.36);
        for (const t of [1 / 3, 2 / 3]) s.box(DARK, 0.09, 3.5, 0.1, lerp(l, h, t), 0.4, -0.46);
      }
      const l = Math.min(a, b), h = Math.max(a, b);
      s.box('#8d7f69', h - l, 0.4, 0.62, (l + h) / 2, 0, -0.36); rect(l, h, 3.9, F, 0, trim); flat(l, h, 3.9, -0.5, 0, false, '#cfc4ae'); s.box(DARK, h - l, 0.1, 0.1, (l + h) / 2, 2.85, -0.46);
      // Khung cửa chính
      s.box(ORANGE, 0.6, 4, 0.95, e * door, 0, -0.18);
      s.quad([a, 0, -deep], [a, 0, -0.5], [a, 3.9, -0.5], [a, 3.9, -deep], [-e, 0, 0], '#7d95a0', WARM, 0.8);
    }
    rect(-door, door, 3.9, F, 0, trim); s.box(ORANGE, door * 2 + 0.6, 0.62, 0.95, 0, 3.3, -0.18);
    flat(-door, door, 3.9, -deep, 0, false, '#efe6d4'); flat(-door, door, 0.03, -deep, 0.6, true, '#8a7d70');
    for (const z of [-1.1, -2.3]) s.box('#ffe9c2', door * 2 - 1.6, 0.05, 0.16, 0, 3.83, z, LAMP);
    for (let i = 0; i < 4; i++) { const a = lerp(-door, door, i / 4), b = lerp(-door, door, (i + 1) / 4); rect(a, b, 0.03, 3.9, -deep, '#7d95a0', WARM, 0.9 + 0.03 * i); s.box('#d8d2c4', 0.12, 3.86, 0.14, b - (i === 3 ? 0.06 : 0), 0.03, -deep + 0.06); s.box('#d8d2c4', b - a, 0.12, 0.14, (a + b) / 2, 2.5, -deep + 0.06); }
    for (const x of [-0.32, 0.32]) s.box('#b9c0c0', 0.05, 1, 0.08, x, 0.8, -deep + 0.17);
    // Khối kính giữa mặt tiền với khung cam
    const A = 7, Z = 0.95, y0 = 4.9, y1 = 22, gx = 6, gy = 6;
    for (let i = 0; i < gx; i++) for (let j = 0; j < gy; j++) rect(lerp(-A, A, i / gx), lerp(-A, A, (i + 1) / gx), lerp(y0, y1, j / gy), lerp(y0, y1, (j + 1) / gy), Z, '#7d9aa8', ROOM, j < 1 ? 0.3 : r() * 0.82);
    for (let i = 0; i <= gx; i++) s.box(i % 6 ? '#c9472f' : ORANGE, i % 6 ? 0.16 : 0.6, y1 - y0, i % 6 ? 0.24 : 1.3, lerp(-A, A, i / gx), y0, i % 6 ? Z + 0.06 : Z - 0.45);
    for (let j = 0; j <= gy; j++) s.box(j % 6 ? '#c9472f' : ORANGE, A * 2 + 0.6, j % 6 ? 0.14 : 0.5, j % 6 ? 0.2 : 1.3, 0, lerp(y0, y1, j / gy) - (j % 6 ? 0.07 : 0.25), j % 6 ? Z + 0.05 : Z - 0.45);
    // Mái hiên
    s.box('#f3eddf', 24, 0.42, 5.2, 0, 4.32, 2.5); s.box(ORANGE, 24.1, 0.2, 5.3, 0, 4.24, 2.5); s.box('#f3eddf', 23.6, 0.06, 4.8, 0, 4.2, 2.5);
    for (const x of [-9.6, -4.8, 0, 4.8, 9.6]) s.box('#ffe9c2', 2.6, 0.04, 0.3, x, 4.17, 2.7, LAMP);
    for (const x of [-11.2, -6, 6, 11.2]) { s.tube([x, 0, 4.6], [x, 4.24, 4.6], 0.13, 0.13, 8, '#efe9dc'); s.tube([x, 0, 4.6], [x, 0.3, 4.6], 0.22, 0.2, 8, '#8d7f69'); }
  };
  s.box('#c9462c', 27.5, 3.8, 0.24, 0, H + 0.55, D / 2 - 0.32); s.box('#c9462c', 6.8, 1.6, 0.16, 0, 4.52, D / 2 + 4.72);
  for (const x of [-11, -4, 4, 11]) s.beam([x, H + 3.4, D / 2 - 0.45], [x, H, D / 2 - 3], 0.16, { c: '#8a8a86' });
  s.at(0, 0, D / 2, 0, () => facade(W, true)); s.at(0, 0, -D / 2, Math.PI, () => facade(W, false));
  s.at(W / 2, 0, 0, Math.PI / 2, () => facade(D, false)); s.at(-W / 2, 0, 0, -Math.PI / 2, () => facade(D, false));
  // Sân thượng: sàn gỗ, thảm cỏ, lan can, băng ghế, giàn nóng điều hoà
  const roof = (x0: number, x1: number, z0: number, z1: number, y: number, c: string) => s.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], UP, c);
  roof(-W / 2, W / 2, -D / 2, D / 2, H, '#b9ad97');
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) roof(-22.5 + i * 5, -17.7 + i * 5, 7.2 + j * 6.4, 13.4 + j * 6.4, H + 0.05, (i + j) % 2 ? '#a9866a' : '#b08d70');
  const parasol = (x: number, z: number, c: string) => { const T = (i: number, r: number, y: number): V3 => [x + Math.sin(i * 0.785) * r, H + y, z + Math.cos(i * 0.785) * r]; for (let i = 0; i < 8; i++) s.quad(T(i, 0.02, 2.55), T(i, 1.45, 2.1), T(i + 1, 1.45, 2.1), T(i + 1, 0.02, 2.55), [Math.sin(i * 0.785 + 0.39) * 0.3, 1, Math.cos(i * 0.785 + 0.39) * 0.3], i % 2 ? c : c === '#e0492a' ? '#f7f1e2' : '#f0a93c'); s.tube([x, H, z], [x, H + 2.5, z], 0.04, 0.04, 5, '#d5d6d1', false); };
  // Hai bông anh đào sơn trên sàn và dãy ô che nắng: điểm màu cho người nhìn xuống từ ô kính đài chính
  for (const [cx, cz, R] of [[9.4, 13.4, 5.2], [-18, 13.4, 5.2]]) for (let i = 0; i < 5; i++) { const a = i * 1.2566 + Math.PI, P = (d: number, w: number): V3 => [cx + Math.sin(a) * d * R + Math.cos(a) * w * R, H + 0.09, cz + Math.cos(a) * d * R - Math.sin(a) * w * R]; s.quad(P(0.06, 0), P(0.42, 0.3), P(0.8, 0.31), P(0.62, 0), UP, '#f6b3c6'); s.quad(P(0.06, 0), P(0.42, -0.3), P(0.8, -0.31), P(0.62, 0), UP, '#f8c3d1'); s.quad(P(0.8, 0.31), P(1, 0.14), P(0.9, 0), P(0.62, 0), UP, '#fbd3dd'); s.quad(P(0.8, -0.31), P(1, -0.14), P(0.9, 0), P(0.62, 0), UP, '#fbd3dd'); }
  for (const [x, z, c] of [[3.6, 18.9, '#e0492a'], [8.4, 19.2, '#f7f1e2'], [-6.4, 19.1, '#e0492a'], [-9.8, 7.6, '#f7f1e2'], [18.6, 18.6, '#e0492a'], [6.2, 7.8, '#e0492a']] as const) parasol(x, z, c);
  // Cánh -X là bãi giàn nóng điều hoà, cánh +X là vườn mái có bàn dù vàng: đúng như ảnh chụp từ trên không
  roof(-36.6, -9, -20.5, -6.4, H + 0.04, '#a9a49a'); roof(-36.6, -25.4, -6.4, 20.5, H + 0.04, '#a9a49a');
  const unit = (x: number, z: number, w: number, d: number) => { s.box('#d5d6d1', w, 1.6, d, x, H + 0.3, z); s.box('#8f9391', w * 0.92, 0.3, d * 0.92, x, H, z); for (const e of [-1, 1]) { const y = H + 1.92, q = w * 0.21, c = x + e * w * 0.24; s.quad([c - q, y, z - q], [c + q, y, z - q], [c + q, y, z + q], [c - q, y, z + q], UP, '#6f7476'); } };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) unit(-34.8 + i * 2.75, -18.6 + j * 5.7, 2.2, 3.2);
  for (let i = 0; i < 5; i++) for (const z of [-18.4, -13.9, -9.4]) unit(-22.2 + i * 2.9, z, 2.3, 3);
  s.box('#e2dccd', 5.4, 3, 6, -12.2, H, 2.6); s.box('#c9c3b7', 5.7, 0.16, 6.3, -12.2, H + 3, 2.6);
  for (const z of [-4.9, -4.3]) s.beam([-36, H + 0.55, z], [-9.5, H + 0.55, z], 0.26, { c: '#b9bdb9' });
  roof(9, 36.6, -20.5, 20.5, H + 0.04, '#7fa65a'); for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) roof(25.4 + i * 2.8, 28 + i * 2.8, -20.2 + j * 5.8, -14.6 + j * 5.8, H + 0.07, (i + j) % 2 ? '#a9866a' : '#b08d70');
  roof(10, 24.8, -13.6, -12.4, H + 0.08, '#eadfc8'); roof(16.8, 18, -20, -6.6, H + 0.08, '#eadfc8');
  for (const [x, z] of [[28, -15], [33.6, -10.4], [28.2, -4.2], [33.4, 1.6], [28, 7.6], [33.6, 13.2]]) { parasol(x, z, '#f2c12e'); s.tube([x, H + 0.7, z], [x, H + 0.75, z], 0.55, 0.55, 8, '#f7f1e2'); for (const [i, j] of [[1.1, 0.3], [-1, 0.5], [0.2, -1.1]]) s.box('#f2c12e', 0.44, 0.44, 0.44, x + i, H + 0.07, z + j); }
  for (const z of [-18, -7.4, 4.6, 16.6]) { s.box('#cdbfa6', 1, 0.55, 3.4, 36, H, z); s.box('#5f9350', 0.86, 0.36, 3.2, 36, H + 0.52, z); }
  for (const [x, z, w, d] of [[0, D / 2 - 0.3, W, 0.6], [0, -D / 2 + 0.3, W, 0.6], [W / 2 - 0.3, 0, 0.6, D], [-W / 2 + 0.3, 0, 0.6, D]]) s.box(trim, w, 0.35, d, x, H, z);
  for (const f of FACES) { const e = f.n[0] ? D / 2 : W / 2, v = (f.n[0] ? W : D) / 2 - 0.3, n = Math.round(e / 1.3) * 2; for (const h of [0.75, 1.25]) s.beam(f.p(-e + 0.3, H + h, v), f.p(e - 0.3, H + h, v), 0.07, { c: '#f3eee2', lod: 0.12 }); for (let i = 0; i <= n; i++) s.beam(f.p(lerp(-e + 0.3, e - 0.3, i / n), H + 0.3, v), f.p(lerp(-e + 0.3, e - 0.3, i / n), H + 1.25, v), 0.06, { c: '#f3eee2', lod: 0.1 }); }
  // Nhà thang ở chân giếng thang máy
  s.box('#e8e0d0', 13.4, 3.5, 7.4, 1.6, H, 0); s.box(ORANGE, 13.9, 0.3, 7.9, 1.6, H + 3.5, 0); s.box('#4f6a72', 1.6, 2.3, 0.12, 5.4, H, 3.74); s.box('#ffe9c2', 1.5, 0.12, 0.16, 5.4, H + 2.45, 3.78, LAMP);
  for (const x of [-3.6, -0.6, 2.4]) s.quad([x - 1.2, H + 1, 3.76], [x + 1.2, H + 1, 3.76], [x + 1.2, H + 2.6, 3.76], [x - 1.2, H + 2.6, 3.76], [0, 0, 1], glass, WARM, 0.7);
  for (const x of [-20, -12, 12, 20]) { s.box('#8a5f42', 2.6, 0.1, 0.55, x, H + 0.42, 17.2); for (const e of [-1, 1]) s.box('#6d6f70', 0.1, 0.42, 0.45, x + e, H, 17.2); s.box('#cdbfa6', 2.8, 0.6, 0.9, x, H, 19.8); s.box('#e98fb0', 2.6, 0.3, 0.7, x, H + 0.6, 19.8); s.box('#5f9350', 2.7, 0.14, 0.8, x, H + 0.56, 19.8); }
}

// ——— Đèn ———
/** 180 đèn Landmark Light đặt trong lòng giàn, cùng vài nguồn phụ chỉ để tô tường đài và mặt tiền. */
function landmarkLamps(): Lamp[] {
  const L: Lamp[] = [], put = (p: P3, power: number) => L.push({ p, power, show: true }), fill = (p: P3, power: number) => L.push({ p, power });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const h of [6, 14.5, 23, 33]) { const { c, b } = legAt(h); put([sx * (c - b * 0.4), h, sz * (c + b * 0.4)], 52 + h * 0.8); put([sx * (c + b * 0.4), h, sz * (c - b * 0.4)], 52 + h * 0.8); }
  for (const f of FACES) { const { c } = legAt(40); for (let i = 0; i < 8; i++) put(f.p(c * ((i + 0.5) / 4 - 1) * 0.86, 38.8, c), 105); }
  BODY_LEVELS.slice(1, 8).forEach((h, k) => { const { c, b } = legAt(h), P = 100 + k * 10; for (const f of FACES) { put(f.p(0, h - 0.7, c), P * 1.15); put(f.p(c - b * 0.7, h - 0.7, c - b * 0.7), P); } });
  for (const f of FACES) { put(f.p(5, 115.6, 8.8), 150); put(f.p(-5, 115.6, 8.8), 150); }
  for (let k = 0; k < 11; k++) { const h = 133.5 + k * 8, r = towerWidth(h) / 2 - 1; for (const f of FACES) put(f.p(r * 0.5, h, r * 0.86), 62 * (0.65 + 0.7 * Math.exp(-(((h - 178) / 26) ** 2)))); }
  for (const h of [230.5, 249]) for (const f of FACES) put(f.p(1.4, h, 2.2), 26);
  for (const f of FACES) for (const u of [-10, 0, 10]) fill(f.p(u, 116.8, 22), 95);
  for (const f of FACES) { fill(f.p(0, 217, 12.5), 60); fill(f.p(0, 255.5, 5), 22); fill(f.p(0, 268, 6), 30); fill(f.p(0, 282, 6), 26); fill(f.p(0, 298, 6), 26); fill(f.p(0, 315, 6), 18); }
  for (let i = -5; i <= 5; i++) { fill([i * 6.8, 0.5, 27.5], 3.4); fill([i * 6.4, 5, 26.5], 2.6); }
  for (const f of FACES.slice(1)) for (let i = -3; i <= 3; i++) fill(f.p(i * (f.n[0] ? 6.6 : 10.5), 0.4, f.n[0] ? 42 : 27), 4.6);
  return L;
}

/** Mọi đốm đèn: 180 đèn chiếu, 268 đèn Diamond Veil trên 17 tầng, 13 đèn báo máy bay, 36 đèn báo giờ. */
function dots(lamps: Lamp[]): Dot[] {
  const D: Dot[] = lamps.filter((l) => l.show).map((l) => ({ p: l.p, size: l.p[1] > 130 ? 1.7 : 2.2, kind: P_LAND, seed: 0 })), r = rng(9);
  const tiers = [...Array.from({ length: 9 }, (_, i) => 43 + i * 9.375), ...Array.from({ length: 8 }, (_, i) => 140 + i * 15.43)];
  for (const [i, h] of tiers.entries()) {
    const e = h < 125 ? legAt(h).c + legAt(h).b : h > 239 ? 6.2 : towerWidth(h) / 2, n = i === tiers.length - 1 ? 3 : 4;
    for (const f of FACES) for (let k = 0; k < n; k++) D.push({ p: f.p(e * ((2 * k + 1) / n - 1), h, e + 0.35), size: h < 125 ? 4.4 : 3.6, kind: P_VEIL, seed: (i * 0.37 + r() * 0.5) % 1 });
  }
  for (const [h, e] of [[ROOF + 1.7, 11.6], [229.4, 4.6], [252, 4.4]]) for (const x of [-e, e]) for (const z of [-e, e]) D.push({ p: [x, h, z], size: 3.2, kind: P_RED, seed: 0 });
  D.push({ p: [0, TOWER.height, 0], size: 3.4, kind: P_RED, seed: 0.5 });
  for (const f of FACES) for (let i = 0; i < 7; i++) D.push({ p: f.p((i - 3) * 3.6, ROOF + 0.35, deckR(ROOF) + 0.45), size: 1.8, kind: P_CROWN, seed: 0 });
  for (const [x, z] of corners(6.5, 6.5 * OCTAGON)) D.push({ p: [x, 229.4, z], size: 1.8, kind: P_CROWN, seed: 0 });
  return D;
}

// ——— Bản xa ———
/** Dưới 6 nghìn tam giác: thanh to và thưa hơn, cùng đường viền, cùng dải màu, cùng ánh đèn. */
function farTower(s: Steel) {
  const low = [0, 19, RING_LOW, RING_TOP], high = [RING_TOP, 58, 74, 89, 104, BODY_TOP];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const P = (i: number, j: number, h: number): V3 => { const { c, b } = legAt(h); return [sx * (c + i * b), h, sz * (c + j * b)]; };
    for (let k = 0; k < low.length - 1; k++) {
      const [h0, h1] = [low[k], low[k + 1]];
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) s.beam(P(i, j, h0), P(i, j, h1), 1, { up: [sx, 0, 0] });
      for (const [a, b] of [[[1, -1], [1, 1]], [[-1, 1], [1, 1]], [[-1, -1], [-1, 1]], [[-1, -1], [1, -1]]]) { s.beam(P(a[0], a[1], h0), P(b[0], b[1], h1), 0.5); s.beam(P(b[0], b[1], h0), P(a[0], a[1], h1), 0.5); }
    }
    for (let k = 0; k < high.length - 1; k++) for (const [i, j] of [[1, 1], [1, -1], [-1, 1]]) s.beam(P(i, j, high[k]), P(i, j, high[k + 1]), 0.8, { up: [sx, 0, 0] });
  }
  for (const f of FACES) {
    const inner = (h: number) => { const { c, b } = legAt(h); return c - b; }, u0 = inner(21);
    const N = (t: number, lift: number): V3 => { const h = Math.min(RING_LOW, 21 + lift + 14.4 * Math.pow(Math.max(0, 1 - t * t), 0.43)), { c, b } = legAt(h); return f.p(u0 * t, h, c + b); };
    for (let i = 0; i < 8; i++) { const a = i / 4 - 1, b = (i + 1) / 4 - 1; s.beam(N(a, 0), N(b, 0), 0.8, { up: f.n }); s.beam(N(a, 3), N(b, 3), 0.5, { up: f.n }); s.beam(N(i % 2 ? a : b, 0), N(i % 2 ? b : a, 3), 0.4, { up: f.n }); }
    for (const h of [RING_LOW, RING_TOP]) { const { c, b } = legAt(h); s.beam(f.p(b - c, h, c + b), f.p(c - b, h, c + b), 0.9, { up: f.n }); }
    for (let i = 0; i < 9; i++) { const { c, b } = legAt(40), t = (k: number) => ((k / 9) * 2 - 1) * (c - b); s.beam(f.p(t(i), i % 2 ? RING_TOP : RING_LOW, c + b), f.p(t(i + 1), i % 2 ? RING_LOW : RING_TOP, c + b), 0.4, { up: f.n }); }
    for (let k = 0; k < high.length - 1; k++) {
      const [h0, h1] = [high[k], high[k + 1]], a = legAt(h0), b = legAt(h1), L = (t: number) => f.p((a.c - a.b) * t, h0, a.c + a.b), H = (t: number) => f.p((b.c - b.b) * t, h1, b.c + b.b);
      for (const [p, q] of k < 2 ? [[-1, 0], [0, 1]] : [[-1, 1]]) { s.beam(L(p), H(q), 0.6, { up: f.n }); s.beam(L(q), H(p), 0.6, { up: f.n }); }
      s.beam(H(-1), H(1), 0.7, { up: f.n });
    }
    for (let k = 0; k < 8; k++) {
      const y = (i: number) => lerp(ROOF, 222, 1 - Math.pow(1 - i / 8, 1.12)), r = (h: number) => towerWidth(h) / 2 - 0.25, a = r(y(k)), b = r(y(k + 1));
      s.beam(f.p(a, y(k), a), f.p(b, y(k + 1), b), 0.75, { up: f.n }); s.beam(f.p(-a, y(k), a), f.p(b, y(k + 1), b), 0.42, { up: f.n }); s.beam(f.p(a, y(k), a), f.p(-b, y(k + 1), b), 0.42, { up: f.n }); s.beam(f.p(-b, y(k + 1), b), f.p(b, y(k + 1), b), 0.45, { up: f.n });
    }
  }
  s.beam([0, SHAFT.y0, 0], [0, BODY_TOP, 0], 4.2, { c: '#cf9a84' }); s.beam([0, ROOF, 0], [0, 221, 0], 1.6, { c: '#c98a78' });
  const w = '#f3eee2', belt = (a: number, b: number, c: string, o: Parameters<Steel['belt']>[6] = {}, ia = 0) => s.belt(a, deckR(a) - ia, b, deckR(b), DECK.cut, c, { round: 2, ...o });
  s.slab(DECK.y0, 13.2, DECK.cut, SOFFIT, false, 2); belt(DECK.y0, 120.4, SOFFIT, {}, 1.7); belt(120.4, 121.4, w); belt(121.4, 124, GLASS, { kind: WARM, panes: 3 }); belt(124, 125.9, w); belt(125.9, 128.5, GLASS, { kind: WARM, panes: 3 }); belt(128.5, ROOF, w); s.slab(ROOF, deckR(ROOF), DECK.cut, '#c9c3b7', true, 2);
  s.ring(221.7, 4.95, 223.1, 7.7, SOFFIT, { seg: 12 }); s.ring(223.1, 7.7, 224.4, 7.7, w, { seg: 12 }); s.ring(224.4, 7.7, 226.9, 7.5, '#66809a', { seg: 12, kind: COOL }); s.ring(226.9, 7.5, 229.1, 6.95, w, { seg: 12 }); s.disc(229.1, 6.95, '#c9c3b7', true, 12);
  mast(s, true);
  const { w: fw, d: fd, h: fh } = TOWER.footTown;
  s.box('#e6dac4', fw, fh, fd, 0, 0, 0);
  for (const f of FACES) { const e = (f.n[0] ? fd : fw) / 2 - 1.7, v = (f.n[0] ? fw : fd) / 2 + 0.4; for (const [y0, y1] of [[1, 4], [5.75, 8], [10.45, 12.7], [15.15, 17.4], [19.85, 22.1]]) s.quad(f.p(-e, y0, v), f.p(e, y0, v), f.p(e, y1, v), f.p(-e, y1, v), f.n, '#4f6a80', WARM, 0.5 + 0.02 * y0); }
}

/** Cabin thang máy: thân sơn cam, cửa kính sáng đèn hai mặt. */
function liftCar(s: Steel) {
  s.box('#d9d2c4', 1.9, 0.5, 1.8, 0, 0, 0); s.box('#d9d2c4', 1.9, 0.35, 1.8, 0, 2.3, 0);
  for (const x of [-0.86, 0.86]) for (const z of [-0.82, 0.82]) s.box(ORANGE, 0.16, 1.8, 0.16, x, 0.5, z);
  for (const [x, z, w, d] of [[0, 0.84, 1.6, 0.04], [0, -0.84, 1.6, 0.04], [0.88, 0, 0.04, 1.5], [-0.88, 0, 0.04, 1.5]]) s.box('#ffe2a8', w, 1.8, d, x, 0.5, z, WARM, 1);
}

export interface TowerOptions {
  /** 'near': đứng dưới chân tháp tới khoảng 600 m. 'far': chỉ làm phông nền. */
  detail?: 'near' | 'far';
  /** Khoảng cách (m) mà sương xa nuốt khoảng 60% màu tháp. Mặc định 2600. */
  haze?: number;
  /** Máy yếu (Region.lite): bỏ giằng nhỏ và đinh tán, còn khoảng một nửa số tam giác. */
  lite?: boolean;
  /** Bật Diamond Veil ngay từ đầu. */
  veil?: boolean;
  /** Độ mạnh của quầng sáng trong lòng tháp ban đêm, mặc định 0.42. */
  halo?: number;
}

/** Tháp Tokyo 333 m. Đêm: Landmark Light cam vàng, hoặc rèm đèn Diamond Veil. */
export class TokyoTower {
  readonly group = new THREE.Group();
  /** Chỗ đứng trước cửa chính FootTown (toạ độ tháp). */
  readonly entrance: V3 = [0, 0, 26.5];
  /** Số tam giác của phần thép và nhà. */
  readonly triangles: number;
  private u = { uLand: { value: 1 }, uVeil: { value: 0 }, uChime: { value: 0 }, uAloft: { value: 0 } };
  /** Khối thép và nhà, từ chân lên ngọn. */
  readonly steel: THREE.Mesh[] = [];
  private cars: THREE.InstancedMesh | null = null;
  /** Hai đài, thân trên và anten. Ẩn đi khi camera ở trong đài chính để ô kính sàn nhìn thẳng xuống lòng tháp. */
  private readonly crown: THREE.Object3D[] = [];
  private ring = 0;
  private m = new THREE.Matrix4();

  constructor(sky: Sky, readonly options: TowerOptions = {}) {
    const { detail = 'near', haze = 2600, lite = false, veil = false, halo = 0.42 } = options, mat = steelMaterial(sky, this.u, haze), lamps = landmarkLamps();
    this.veil = veil; this.u.uVeil.value = veil ? 1 : 0; this.u.uLand.value = veil ? 0 : 1;
    const parts: Steel[] = [];
    if (detail === 'far') { const s = new Steel(); farTower(s); parts.push(s); }
    else {
      // Ba khối theo độ cao để phần ngoài khung hình không tốn sức vẽ
      const base = new Steel(lite), trunk = new Steel(lite), top = new Steel(lite);
      footings(base); footTown(base); legs(trunk); arches(trunk); body(trunk); shaftAndStair(trunk); mainDeck(top); upperBody(top); topDeck(top); mast(top);
      parts.push(base, trunk, top);
      const car = new Steel(); liftCar(car); car.bake([], 1);
      this.cars = new THREE.InstancedMesh(car.finish(mat).geometry, mat, 4);
      this.cars.frustumCulled = false;
      this.group.add(this.cars, azaleas(), boards(FOOT_BOARDS, sky, haze), spillMesh(this.u));
    }
    this.triangles = parts.reduce((n, p) => n + p.triangles, 0);
    for (const p of parts) { p.bake(lamps, detail === 'far' ? 0.42 : 0.37); this.steel.push(p.finish(mat)); }
    this.group.add(...this.steel);
    const glow = haloMesh(this.u, sky, halo); this.group.add(glow, lampPoints(dots(lamps), this.u, sky));
    if (detail === 'near') this.crown.push(this.group.children[this.group.children.length - 3], glow);
    this.group.name = 'tokyo-tower';
    this.update(0, 0);
  }

  /** true: Diamond Veil lấp lánh thay cho Landmark Light. Đổi êm trong khoảng hai giây. */
  veil: boolean;
  /** Camera đang ở trong đài chính: cất phần trên của tháp, cho lòng giàn mờ dần theo chiều sâu. */
  aloft(on: boolean) { this.u.uAloft.value = on ? 1 : 0; for (const o of this.crown) o.visible = !on; }
  /** Vương miện trên mái hai đài sáng trắng tinh khi điểm giờ. */
  chime(seconds = 14) { this.ring = seconds; }

  /** Khối chặn của FootTown (chừa hốc cửa chính), cột mái hiên và bốn chân, khi tháp đặt tại (x, y, z). */
  solids(x = 0, y = 0, z = 0): Collider[] {
    const { w, d, h } = TOWER.footTown, W = w / 2, D = d / 2, door = 4.6;
    const box = (x0: number, x1: number, z0: number, z1: number, t: number): Collider => ({ x0: x + x0, x1: x + x1, z0: z + z0, z1: z + z1, h: y + t });
    return [
      box(-W, -door, -D, D, h), box(door, W, -D, D, h), box(-door, door, -D, D - 3.4, h),
      ...[-11.2, -6, 6, 11.2].map((c) => box(c - 0.15, c + 0.15, D + 4.45, D + 4.75, 2)),
      ...[-44, 44].flatMap((a) => [-44, 44].map((b) => box(a - PAD - 0.9, a + PAD + 0.9, b - PAD - 0.9, b + PAD + 0.9, 8))),
    ];
  }

  update(dt: number, t: number) {
    const ease = (u: { value: number }, to: number, rate: number) => { u.value += clamp(to - u.value, -rate * dt, rate * dt); };
    ease(this.u.uVeil, this.veil ? 1 : 0, 0.5); ease(this.u.uLand, this.veil ? 0 : 1, 0.5);
    this.ring = Math.max(0, this.ring - dt); ease(this.u.uChime, this.ring > 0 ? 1 : 0, 0.8);
    if (!this.cars) return;
    // Ba thang trong giếng chính (mỗi chuyến 45 giây như thật) và một thang kính lên đài trên cùng
    const ride = (phase: number, y0: number, y1: number, run: number) => { const p = ((t + phase) % (run * 2 + 24)) / (run * 2 + 24), a = run / (run * 2 + 24), k = p < a ? smooth(0, a, p) : p < 0.5 ? 1 : p < 0.5 + a ? 1 - smooth(0.5, 0.5 + a, p) : 0; return lerp(y0, y1, k); };
    const spots: V3[] = [[-2.25, ride(18, 25.5, 116.8, 45), 0.6], [0, ride(66, 25.5, 116.8, 45), 0.6], [2.25, ride(97, 25.5, 116.8, 45), 0.6], [1.45, ride(9, 131.5, 218.5, 46), 0]];
    spots.forEach((p, i) => this.cars!.setMatrixAt(i, this.m.makeTranslation(...p)));
    this.cars.instanceMatrix.needsUpdate = true;
  }
}

// ——— Cờ cá chép ———
/** Ảnh dữ liệu vẽ cá: R độ đậm của vải, G phần trắng, B phần mực đen. u dọc thân, v từ sống lưng xuống bụng. */
function carpTexture() {
  const cv = document.createElement('canvas'), W = cv.width = 512, H = cv.height = 256, c = cv.getContext('2d')!;
  c.fillStyle = '#ff0000'; c.fillRect(0, 0, W, H);
  // Vảy xếp lớp như ngói
  for (let i = 15; i >= 0; i--) for (let j = -1; j < 7; j++) {
    const x = 132 + i * 19.5, y = (j + (i % 2 ? 0.5 : 0)) * 34 + 10, q = 0.72 + 0.28 * (i / 15);
    c.beginPath(); c.ellipse(x, y, 25, 18.5, 0, -Math.PI / 2, Math.PI / 2); c.fillStyle = `rgb(${Math.round(255 * q)},0,0)`; c.fill();
    c.lineWidth = 5; c.strokeStyle = 'rgb(255,190,0)'; c.stroke(); c.lineWidth = 2; c.strokeStyle = 'rgb(150,0,60)'; c.beginPath(); c.ellipse(x, y, 21, 15, 0, -Math.PI / 2, Math.PI / 2); c.stroke();
  }
  // Bụng trắng
  const g = c.createLinearGradient(0, 214, 0, 246); g.addColorStop(0, 'rgba(255,255,0,0)'); g.addColorStop(1, 'rgba(255,245,0,1)'); c.fillStyle = g; c.fillRect(110, 208, 320, 48);
  // Đầu: mảng màu, mang cong, má trắng
  c.fillStyle = '#ff0000'; c.beginPath(); c.moveTo(0, 0); c.lineTo(118, 0); c.quadraticCurveTo(158, 120, 112, 256); c.lineTo(0, 256); c.fill();
  c.fillStyle = '#fff500'; c.beginPath(); c.moveTo(0, 206); c.quadraticCurveTo(60, 210, 118, 232); c.lineTo(112, 256); c.lineTo(0, 256); c.fill();
  c.lineWidth = 11; c.strokeStyle = '#fff500'; c.beginPath(); c.moveTo(118, 0); c.quadraticCurveTo(158, 120, 112, 256); c.stroke();
  c.lineWidth = 4; c.strokeStyle = '#0000ff'; c.beginPath(); c.moveTo(126, 0); c.quadraticCurveTo(167, 120, 120, 256); c.stroke();
  c.fillStyle = '#fff500'; c.fillRect(0, 0, 9, H); c.fillStyle = '#0000ff'; c.fillRect(9, 0, 4, H);
  // Mắt to tròn viền đen
  const disc = (r: number, col: string, dx = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(66 + dx, 128, r, r * 1.42, 0, 0, 6.3); c.fill(); };
  disc(37, '#0000ff'); disc(32, '#fff500'); disc(19, '#0000ff', -2); c.fillStyle = '#fff500'; c.beginPath(); c.ellipse(58, 116, 5, 7, 0, 0, 6.3); c.fill();
  // Đuôi: nan vây
  c.fillStyle = '#ff0000'; c.fillRect(430, 0, 82, H); c.lineWidth = 4; c.strokeStyle = '#fff500';
  for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(436, 128 + (i - 4) * 12); c.lineTo(512, 128 + (i - 4) * 31); c.stroke(); }
  c.fillStyle = '#fff500'; c.fillRect(424, 0, 7, H);
  const t = new THREE.CanvasTexture(cv);
  t.anisotropy = 4;
  return t;
}

/** Thân cá dạng ống: miệng tròn mở, thân phình, đuôi xoè hai thuỳ. Dài 1 m theo +X, miệng ở gốc. */
function carpGeometry() {
  const rings = [[0, 0.088], [0.07, 0.102], [0.2, 0.116], [0.38, 0.113], [0.58, 0.093], [0.74, 0.066], [0.85, 0.044]], SEG = 8;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  rings.forEach(([x, r], i) => {
    for (let k = 0; k < SEG; k++) {
      const a = (k / SEG) * Math.PI * 2, y = Math.cos(a), z = Math.sin(a);
      pos.push(x, y * r, z * r * lerp(1, 0.5, i / 6)); nor.push(0, y, z); uv.push(x, 1 - Math.abs(a > Math.PI ? a - Math.PI * 2 : a) / Math.PI);
      if (i < rings.length - 1) { const p = i * SEG + k, q = i * SEG + ((k + 1) % SEG); idx.push(p, q, p + SEG, q, q + SEG, p + SEG); }
    }
  });
  const tri = (list: [number, number, number][], uvs: [number, number][], n: V3) => { const b = pos.length / 3; list.forEach((p, i) => { pos.push(...p); nor.push(...n); uv.push(...uvs[i]); }); idx.push(b, b + 1, b + 2); };
  for (const s of [1, -1]) {
    const T = (v: number) => 0.5 + s * v * 0.5;
    tri([[0.85, 0, 0], [0.85, 0.046 * s, 0], [0.91, 0, 0]], [[0.86, 0.5], [0.86, T(0.3)], [0.91, 0.5]], [0, 0, 1]);
    tri([[0.85, 0.046 * s, 0], [1, 0.17 * s, 0], [0.91, 0, 0]], [[0.86, T(0.3)], [0.99, T(1)], [0.91, 0.5]], [0, 0, 1]);
    // Vây ngực
    tri([[0.27, -0.075, 0.07 * s], [0.42, -0.17, 0.15 * s], [0.35, -0.08, 0.075 * s]], [[0.88, 0.5], [0.99, 0.2], [0.9, 0.7]], [0, 0.5, s * 0.85]);
  }
  tri([[0.3, 0.105, 0], [0.55, 0.17, 0], [0.56, 0.09, 0]], [[0.88, 0.5], [0.98, 0.9], [0.9, 0.3]], [0, 0, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
/** Bơi trong gió: gió nhẹ thì rủ xuống, gió mạnh thì căng ngang, sóng chạy dần về đuôi. */
const SWIM = `attribute vec3 aFish; uniform float uTime, uWind;
  vec3 swimPath(float s, vec3 o){ float t=uTime, g=clamp(.78+.17*sin(t*1.1-o.z*.17-o.x*.06)+.06*sin(t*2.3+aFish.y*3.),0.,1.)*uWind, a=mix(1.25,.05,g), L=aFish.x;
    return vec3(cos(a)*s, -sin(a)*s-.1*s*s*(1.-g)+.05*s*sin(4.4*s-t*(3.4+g*2.6)+aFish.y*2.), .11*s*(.4+s)*sin(5.6*s-t*(3.+g*3.2)+aFish.y))*L; }
  void swim(inout vec3 p, inout vec3 n){ vec3 o=instanceMatrix[3].xyz; float s=p.x; vec3 c=swimPath(s,o), T=normalize(swimPath(s+.04,o)-swimPath(s-.04,o)), S=normalize(cross(T,vec3(0.,1.,.001))), U=cross(S,T);
    float puff=aFish.x*aFish.z; p=c+(U*p.y+S*p.z)*puff; n=normalize(U*n.y+S*n.z+T*n.x); }`;

export interface KoinoboriOptions {
  /** Các dây căng [đầu, cuối]; mặc định 9 dây từ mặt tiền FootTown ra giàn cột trước quảng trường. */
  cables?: [V3, V3][];
  /** Số cá trên mỗi dây, mặc định 37 (9 × 37 = 333 con); đưa mảng nếu các dây khác nhau. */
  each?: number | number[];
  /** Hướng đuôi bay, radian quanh trục đứng: 0 là +X. */
  wind?: number;
  /** Độ võng của dây, mét. */
  sag?: number;
  /** Dựng giàn cột ở đầu dây phía quảng trường. */
  gantry?: boolean;
  /** Chiều dài cá [ngắn nhất, dài nhất], mét. */
  length?: [number, number];
}
const CARP_COLORS = ['#2b2b33', '#dd2f22', '#1f66b8', '#2f9a58', '#f58a1c', '#e2508f', '#dd2f22', '#1f66b8', '#7a4fb0'];

/** Vòm cờ cá chép: 333 con cùng một con cá thu đao sáu mét, bơi trong gió. Hai lệnh vẽ. */
export class Koinobori {
  readonly group = new THREE.Group();
  readonly count: number;
  /** Chân cột, để đăng ký va chạm bằng addPost. */
  readonly posts: { x: number; z: number; r: number }[] = [];
  private wind = { value: 1 };

  constructor(sky: Sky, o: KoinoboriOptions = {}) {
    const { each: many = 37, wind = 0.22, sag = 2.4, gantry = true, length = [1.35, 2.15] } = o, SPAN = 15.2, Z0 = 23.6, Z1 = 62, HY = 9.2;
    const cables = o.cables ?? Array.from({ length: 9 }, (_, i): [V3, V3] => { const x = lerp(-SPAN, SPAN, i / 8); return [[x * 0.94, Math.abs(x) < 7.8 ? 15.2 : 13.4, Math.abs(x) < 7.8 ? Z0 + 0.8 : Z0], [x, HY, Z1]]; });
    const at = (c: [V3, V3], t: number): V3 => { const p = mid(c[0], c[1], t); p[1] -= sag * 4 * t * (1 - t); return p; };
    const s = new Steel(), r = rng(33), fish: { p: V3; len: number; c: string; puff: number }[] = [];
    for (const [i, c] of cables.entries()) {
      const each = typeof many === 'number' ? many : many[i % many.length];
      for (let k = 0; k < 14; k++) s.beam(at(c, k / 14), at(c, (k + 1) / 14), 0.022, { c: '#77736f' });
      for (let k = 0; k < each; k++) {
        const t = lerp(0.07, 0.985, (k + 0.5) / each) + (r() - 0.5) * 0.004, p = at(c, t), last = i === 1 && k === Math.round(each * 0.86);
        fish.push({ p: [p[0], p[1] - 0.05, p[2]], len: lerp(length[0], length[1], Math.pow(r(), 1.4)), c: CARP_COLORS[(k * 2 + i * 5 + Math.floor(r() * 2)) % CARP_COLORS.length], puff: 1 });
        // Cá thu đao từ Ofunato: dài sáu mét, thân thon
        if (last) fish.push({ p: [p[0], p[1] - 0.05, p[2] + 0.5], len: 6, c: '#35566e', puff: 0.55 });
      }
    }
    if (gantry && !o.cables) {
      const X = SPAN + 1.4;
      for (const e of [-1, 1]) {
        s.tube([e * X, 0, Z1], [e * X, HY + 1, Z1], 0.17, 0.12, 10, '#efe9dc'); s.tube([e * X, 0, Z1], [e * X, 0.5, Z1], 0.34, 0.3, 10, '#8d7f69'); s.tube([e * X, HY + 1, Z1], [e * X, HY + 1.35, Z1], 0.26, 0.02, 10, '#e4b33e');
        s.beam([e * X, HY - 0.2, Z1], [e * X, 0.1, Z1 + 3.2], 0.05, { c: '#4a4a4c' }); this.posts.push({ x: e * X, z: Z1, r: 0.35 }, { x: e * X, z: Z1 + 3.2, r: 0.15 });
      }
      s.beam([-X, HY + 0.06, Z1], [X, HY + 0.06, Z1], 0.16, { c: '#efe9dc' }); s.beam([-X, HY + 0.75, Z1], [X, HY + 0.75, Z1], 0.1, { c: '#efe9dc' });
      for (let i = 0; i < 16; i++) { const a = lerp(-X, X, i / 16), b = lerp(-X, X, (i + 1) / 16); s.beam([a, HY + (i % 2 ? 0.75 : 0.06), Z1], [b, HY + (i % 2 ? 0.06 : 0.75), Z1], 0.06, { c: '#efe9dc', lod: 0.1 }); }
    }
    this.count = fish.length;
    const lamps: Lamp[] = [];
    for (let x = -12; x <= 12; x += 8) for (let z = 30; z < 62; z += 10) lamps.push({ p: [x, 1, z], power: 26 });
    s.bake(lamps, 0.6);
    this.group.add(s.finish(steelMaterial(sky, { uLand: { value: 1 }, uVeil: { value: 0 }, uAloft: { value: 0 } }, 4000)));

    const g = carpGeometry(), map = carpTexture(), u: Uniforms = { uTime: shared.time, uWind: this.wind, uGlow: shared.glow, uDir: sky.colors.dir, uSun: { value: sky.colors.sun } };
    const mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
    mat.onBeforeCompile = (k) => {
      Object.assign(k.uniforms, u);
      k.vertexShader = k.vertexShader.replace('#include <common>', `#include <common>\n${SWIM}\nvarying vec3 vN;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, sp = position; swim(sp, objectNormal); vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = sp;');
      k.fragmentShader = k.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; uniform vec3 uDir, uSun; varying vec3 vN;')
        .replace('#include <map_fragment>', 'vec3 k = texture2D(map, vMapUv).rgb;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(mix(vColor.rgb * (.45 + .55 * k.r), vec3(.93, .9, .84), k.g), vec3(.02, .018, .03), k.b); if (!gl_FrontFacing) diffuseColor.rgb = mix(vColor.rgb, vec3(.86, .78, .7), .3) * .72;')
        // Vải mỏng: nắng xuyên từ phía sau, đêm được đèn dưới đất hắt lên
        .replace('#include <emissivemap_fragment>', 'float back = max(0., -dot(normalize(vN) * (gl_FrontFacing ? 1. : -1.), normalize(uDir))); totalEmissiveRadiance += diffuseColor.rgb * (uSun * (back * .75 + .16) * (1. - uGlow * .75) + vec3(1., .74, .46) * uGlow * .85);');
    };
    const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    depth.onBeforeCompile = (k) => { Object.assign(k.uniforms, u); k.vertexShader = k.vertexShader.replace('#include <common>', `#include <common>\n${SWIM}`).replace('#include <begin_vertex>', 'vec3 transformed = position, sn = vec3(0., 1., 0.); swim(transformed, sn);'); };
    const mesh = new THREE.InstancedMesh(g, mat, fish.length), m = new THREE.Matrix4(), aFish = new Float32Array(fish.length * 3);
    fish.forEach((f, i) => { m.makeRotationY(wind + (r() - 0.5) * 0.14).setPosition(...f.p); mesh.setMatrixAt(i, m); mesh.setColorAt(i, new THREE.Color(f.c)); aFish.set([f.len, r() * 6.28, f.puff], i * 3); });
    g.setAttribute('aFish', new THREE.InstancedBufferAttribute(aFish, 3));
    mesh.customDepthMaterial = depth;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere(); mesh.boundingSphere!.radius += 6;
    this.group.add(mesh);
    this.group.name = 'koinobori';
  }
  /** Sức gió 0..1: 0 cá rủ xuống, 1 bay căng. */
  breeze(k: number) { this.wind.value = clamp(k, 0, 1); }
}

// ——— Nội thất đài chính ———
export interface DeckOptions {
  /** Vị trí tháp trong vùng. */
  x?: number; y?: number; z?: number;
  /** Tầng của đài: 2F là nơi thang máy đưa khách lên, 1F có ô kính sàn, quán cà phê và thang đi xuống. */
  storey?: 1 | 2;
  /** Tầng của người chơi (Region.level) dành cho sàn này. */
  level?: number;
  /** Chữ hướng cho các mặt +Z, +X, -Z, -X. */
  labels?: [string, string, string, string];
  /** Tên cảnh trên bệ cửa sổ, cùng thứ tự: [chữ Nhật, chữ Latinh]. */
  names?: [string, string][];
}
export interface DeckInterior {
  /** Đặt sẵn đúng vị trí và độ cao thật. Nên ẩn (visible = false) khi người chơi ở tầng khác. */
  group: THREE.Group;
  colliders: Collider[];
  /** Độ cao mặt sàn trong thế giới, dùng cho Region.ground(). */
  floor: number;
  /** Nửa cạnh vùng đi được. */
  reach: number;
  /** Các chỗ đáng dừng lại (toạ độ thế giới): trước thang máy, đầu cầu thang giữa hai tầng, điện thờ (2F), ô kính sàn (1F). */
  spots: { lift: [number, number]; stair: [number, number]; shrine: [number, number]; floorWindows: [number, number][] };
}
/** Ô sàn 0.7 m. `WELL` là lòng cầu thang nối hai tầng, trùng mép các ô. */
const TILE = 0.7, CORE = { x: 5, z: 4.4 }, CEIL = 3.55, WELL = { x0: 5.6, x1: 7, z0: -3.5, z1: 3.5 }, RISERS = 26;

/** Một tầng của đài chính, rộng khoảng 30 m quanh lõi thang máy: cửa kính lớn bo góc, bệ nghiêng, tay vịn, cột thép cam. Ba lệnh vẽ. */
export function mainDeckInterior(sky: Sky, o: DeckOptions = {}): DeckInterior {
  const { x: ox = 0, y: oy = 0, z: oz = 0, storey = 2, level = 1, labels = ['南', '東', '北', '西'], names = [] } = o, s = new Steel(), glass = new Steel(), group = new THREE.Group(), r = rng(21);
  const { sill, head, deckHalf } = TOWER, low = storey === 1, W = deckHalf - 0.34, IN = deckHalf - 1.05, E = deckHalf - DECK.cut, high = low ? TOWER.deckLow : TOWER.deck, rise = (TOWER.deck - TOWER.deckLow) / RISERS, going = (WELL.z1 - WELL.z0) / RISERS;
  /** Độ bo góc đồng tâm với vỏ ngoài. */
  const cut = (q: number) => DECK.cut - (deckHalf - q), wall = (y0: number, r0: number, y1: number, r1: number, c: string) => s.belt(y0, r0, y1, r1, [cut(r0), cut(r1)], c, { inward: true, round: 3 });
  /** Điểm trên vòng bo góc bán kính `q`: đi hết một mặt rồi tới góc. */
  const loop = (q: number, y: number) => Array.from({ length: 4 }, (_, i): [V3, V3][] => { const P = (t: number, k: number): V3 => { const [x, z] = rim(q, cut(q), i * 2 + k, t, true); return [x, y, z]; }; return [[P(0, 0), P(1, 0)], [P(0, 1), P(1 / 3, 1)], [P(1 / 3, 1), P(2 / 3, 1)], [P(2 / 3, 1), P(1, 1)]]; }).flat();
  // Ô sàn bị khoét: mỗi ô kính nằm trong một vùng ô gạch trống, phần thừa lát thép quanh khung
  const pits = low ? LOOKDOWN.map(([x, z, a, b]) => ({ x, z, a, b, A: a > 0.5 ? 1.4 : 0.35, B: a > 0.5 ? 0.35 : 0.7 })) : [];
  const open = (x: number, z: number) => pits.some((p) => Math.abs(x - p.x) < p.A && Math.abs(z - p.z) < p.B) || !low && x > WELL.x0 && x < WELL.x1 && z > WELL.z0 && z < WELL.z1;
  const inside = (x: number, z: number, q: number) => { const e = q - cut(q), a = Math.max(0, Math.abs(x) - e), b = Math.max(0, Math.abs(z) - e); return Math.hypot(a, b) < cut(q); };
  // Sàn: gỗ sẫm sát kính, thảm ở giữa (2F chàm, 1F xám ấm), viền cam
  const N = 21, carpet = low ? ['#6a6259', '#736a60'] : ['#4d5674', '#525c7c'];
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    const x = (i + 0.5) * TILE, z = (j + 0.5) * TILE, q = Math.max(Math.abs(x), Math.abs(z));
    if (open(x, z) || !inside(x, z, W + 0.2) || (Math.abs(x) < CORE.x - 0.7 && Math.abs(z) < CORE.z - 0.7)) continue;
    const alongX = Math.abs(z) > Math.abs(x), k = alongX ? Math.floor(i / 3) + j : Math.floor(j / 3) + i;
    const c = q > 11.2 ? ['#7d5c44', '#745440', '#86644a'][((k % 3) + 3) % 3] : q > 6.3 ? carpet[(i + j) & 1] : ['#a88762', '#9f7f5c'][(i + j) & 1];
    const [x0, x1, z0, z1] = [i * TILE, (i + 1) * TILE, j * TILE, (j + 1) * TILE]; // toạ độ chung giữa hai ô để không hở khe
    s.quad([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], UP, c);
  }
  const line = (f: (typeof FACES)[number], u0: number, u1: number, q: number, w: number) => s.quad(f.p(u0, 0.012, q - w), f.p(u1, 0.012, q - w), f.p(u1, 0.012, q + w), f.p(u0, 0.012, q + w), UP, '#e0692f');
  for (const f of FACES) { line(f, -11.2, 11.2, 11.2, 0.09); if (f === FACES[1]) { line(f, -6.3, -3.62, 6.3, 0.06); line(f, 3.62, 6.3, 6.3, 0.06); } else line(f, -6.3, 6.3, 6.3, 0.06); }
  // Ô kính sàn: khung đen, viền đèn, kính nhìn thẳng xuống chân tháp
  for (const { x, z, a, b, A, B } of pits) {
    const plate = (x0: number, x1: number, z0: number, z1: number) => { if (x1 - x0 > 0.001 && z1 - z0 > 0.001) s.quad([x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], UP, '#8c8a86'); };
    plate(x - A, x - a, z - B, z + B); plate(x + a, x + A, z - B, z + B); plate(x - a, x + a, z - B, z - b); plate(x - a, x + a, z + b, z + B);
    for (const e of [-1, 1]) {
      s.box(DARK, a * 2 + 0.16, 0.03, 0.07, x, 0, z + e * (b + 0.035)); s.box(DARK, 0.07, 0.03, b * 2, x + e * (a + 0.035), 0, z);
      s.box('#6d665d', a * 2, 0.2, 0.05, x, -0.21, z + e * (b + 0.025)); s.box('#6d665d', 0.05, 0.2, b * 2, x + e * (a + 0.025), -0.21, z);
      s.box('#a87f52', a * 2, 0.018, 0.016, x, -0.05, z + e * (b - 0.016), LAMP); s.box('#a87f52', 0.016, 0.018, b * 2, x + e * (a - 0.016), -0.05, z, LAMP);
    }
    glass.quad([x - a, -0.02, z - b], [x + a, -0.02, z - b], [x + a, -0.02, z + b], [x - a, -0.02, z + b], UP, '#bfd6dc');
  }
  // Tường kính: bệ chân, mặt bệ nghiêng, đố, trần hắt
  wall(0, IN + 0.12, 0.08, IN + 0.12, '#2f2b2d'); wall(0.08, IN + 0.12, 0.08, IN, '#cfc7b6'); wall(0.08, IN, 0.44, IN, '#e9e2d3'); wall(0.44, IN, sill, W, '#f4eee0');
  wall(head, W, head, W - 0.3, '#d8d0c0'); wall(head, W - 0.3, CEIL, W - 0.3, '#efe8da');
  glass.belt(sill, W - 0.04, head, W - 0.04, cut(W - 0.04), '#ffffff', { inward: true, round: 3 });
  for (const f of FACES) for (let i = 0; i <= PANES; i++) {
    const u = lerp(-E, E, i / PANES);
    s.beam(f.p(u, sill - 0.02, W - 0.06), f.p(u, head + 0.02, W - 0.06), 0.11, { up: f.n, d: 0.2, c: '#453d3a' });
    s.beam(f.p(u, 0, IN - 0.26), f.p(u, 0.92, IN - 0.26), 0.045, { c: '#b9b2a6' });
  }
  for (let i = 1; i < 8; i += 2) for (const t of [1 / 3, 2 / 3]) { const [x, z] = rim(W - 0.06, cut(W - 0.06), i, t, true), [a, b] = rim(IN - 0.26, cut(IN - 0.26), i, t, true); s.beam([x, sill - 0.02, z], [x, head + 0.02, z], 0.13, { up: unit([x, 0, z]), d: 0.2, c: '#453d3a' }); s.beam([a, 0, b], [a, 0.92, b], 0.045, { c: '#b9b2a6' }); }
  for (const [y, q] of [[sill + 0.03, W - 0.06], [head - 0.03, W - 0.06]]) for (const [a, b] of loop(q, y)) s.beam(a, b, 0.16, { d: 0.09, c: '#453d3a' });
  for (const [a, b] of loop(IN - 0.26, 0.94)) s.tube(a, b, 0.035, 0.035, 8, '#c98d4e'); // tay vịn trước bệ
  // Trần tối để mắt hướng ra ngoài; các dải đèn dịu
  s.slab(CEIL, W - 0.3, cut(W - 0.3), '#4a4854', false, 3);
  for (const f of FACES) for (let i = -4; i <= 4; i++) { const u = i * 2.4; s.beam(f.p(u, CEIL - 0.09, Math.max((f.n[0] ? CORE.x : CORE.z) + 0.3, Math.abs(u))), f.p(u, CEIL - 0.09, W - 0.35), 0.12, { d: 0.18, c: '#5b5865', kind: CEILING }); }
  for (const q of [7.4, 12.2]) for (const f of FACES) { const e = q > 10 ? E : q; s.quad(f.p(-e, CEIL - 0.2, q - 0.045), f.p(e, CEIL - 0.2, q - 0.045), f.p(e, CEIL - 0.2, q + 0.045), f.p(-e, CEIL - 0.2, q + 0.045), [0, -1, 0], '#ffd9a0', LAMP); }
  // Bốn cột thép cam của tháp xuyên qua phòng
  const COL = 9.1;
  for (const x of [-COL, COL]) for (const z of [-COL, COL]) {
    s.box('#c93f26', 0.72, CEIL, 0.72, x, 0, z); s.box('#3a3638', 1.24, 0.14, 1.24, x, 0, z); s.box('#3a3638', 1.3, 0.16, 1.3, x, CEIL - 0.16, z);
    for (const i of [-0.46, 0.46]) for (const j of [-0.46, 0.46]) s.beam([x + i, 0.1, z + j], [x + i, CEIL, z + j], 0.17, { c: ORANGE });
    for (const f of FACES) for (let k = 0; k < 4; k++) { const h = 0.14 + k * 0.86, a = add(f.p(-0.42, h, 0.5), [x, 0, z]), b = add(f.p(0.42, h + 0.86, 0.5), [x, 0, z]), c = add(f.p(0.42, h, 0.5), [x, 0, z]), d = add(f.p(-0.42, h + 0.86, 0.5), [x, 0, z]); s.beam(a, b, 0.09, { up: f.n, d: 0.05, c: ORANGE }); s.beam(c, d, 0.09, { up: f.n, d: 0.04, c: ORANGE }); s.beam(d, b, 0.12, { up: f.n, d: 0.06, c: ORANGE }); s.rivet(add(mid(a, b), f.n, 0.03), f.n, 0.045, '#b83821'); }
  }
  // Lõi thang máy ốp nan gỗ
  for (const f of FACES) {
    const v = f.n[0] ? CORE.x : CORE.z, e = f.n[0] ? CORE.z : CORE.x, n = Math.round(e / 0.16);
    s.quad(f.p(-e, 0, v), f.p(e, 0, v), f.p(e, CEIL, v), f.p(-e, CEIL, v), f.n, '#5c4030'); s.box('#352c2a', f.n[0] ? 0.1 : e * 2 + 0.1, 0.14, f.n[0] ? e * 2 + 0.1 : 0.1, ...f.p(0, 0, v + 0.03));
    for (let i = 0; i < n; i++) { const u = lerp(-e, e, (i + 0.5) / n); if (f === FACES[0] && Math.abs(Math.abs(u) - 2) < 1.25) continue; if (f === FACES[2] && !low && Math.abs(u) < 1.5) continue; if (f === FACES[3] && low && Math.abs(u) < 2.6) continue; s.beam(f.p(u, 0.14, v + 0.045), f.p(u, CEIL, v + 0.045), 0.17, { up: f.n, d: 0.09, c: ['#b98a5e', '#ad7f55', '#c39569'][Math.floor(r() * 3)] }); }
    s.quad(f.p(-e, CEIL - 0.06, v + 0.12), f.p(e, CEIL - 0.06, v + 0.12), f.p(e, CEIL - 0.06, v + 0.24), f.p(-e, CEIL - 0.06, v + 0.24), [0, -1, 0], '#ffcf92', LAMP);
  }
  for (const x of [-2, 2]) {
    s.box('#e0492a', 2.4, 2.75, 0.18, x, 0, CORE.z + 0.03); for (const e of [-0.5, 0.5]) s.box('#b4bcc0', 0.97, 2.36, 0.08, x + e, 0.03, CORE.z + 0.12);
    s.box('#e0492a', 1.96, 0.02, 0.05, x, 2.39, CORE.z + 0.15); s.box('#2b2b33', 0.24, 0.46, 0.06, x + (x < 0 ? 1.45 : -1.45), 1.05, CORE.z + 0.1); s.box('#ffb45a', 0.07, 0.07, 0.03, x + (x < 0 ? 1.45 : -1.45), 1.28, CORE.z + 0.14, LAMP);
  }
  const signs: Board[] = [], solid: [number, number, number, number, number][] = [];
  const sign = (text: string, x: number, y: number, z: number, bw: number, bh: number, bg: string, fg: string, ry = 0) => { signs.push({ text, bg, fg, w: Math.min(1000, Math.round((bw / bh) * 72)), h: 72, font: 'body', size: 0.7, x, y, z, bw, bh, ry }); };
  // Cầu thang nối hai tầng, sát lõi phía +X: từ 2F đi xuống về phía -Z
  const wx = (WELL.x0 + WELL.x1) / 2, ww = WELL.x1 - WELL.x0;
  const rail = (a: V3, b: V3) => { s.tube(add(a, UP, 1), add(b, UP, 1), 0.03, 0.03, 6, '#c98d4e', false); for (let i = 0; i <= 5; i++) { const p = mid(a, b, i / 5); s.beam(p, add(p, UP, 1), 0.04, { c: '#b9b2a6' }); } };
  if (low) {
    for (let i = 0; i < 20; i++) { const z = WELL.z0 + (i + 0.5) * going, y = (i + 1) * rise; s.box('#d9cfbd', ww, y - 0.04, going, wx, 0, z); s.box(i % 2 ? '#8d6340' : '#96694a', ww, 0.04, going + 0.02, wx, y - 0.04, z); }
    s.quad([WELL.x0, CEIL - 0.012, -1.2], [WELL.x1, CEIL - 0.012, -1.2], [WELL.x1, CEIL - 0.012, WELL.z1], [WELL.x0, CEIL - 0.012, WELL.z1], [0, -1, 0], '#191820'); for (const x of [WELL.x0, WELL.x1]) s.box('#ffd9a0', 0.04, 0.03, 4.7, x, CEIL - 0.05, 1.15, LAMP);
    for (const x of [WELL.x0 + 0.05, WELL.x1 - 0.05]) rail([x, rise, WELL.z0 + 0.1], [x, rise * 15, WELL.z0 + going * 15]);
    solid.push([wx, 0, ww + 0.1, 7.1, 3]);
    sign('2F ▲ 展望・大神宮', wx, 2.55, WELL.z0 - 0.12, 1.9, 0.3, '#2c3a55', '#fff6e6', Math.PI);
  } else {
    for (let i = 0; i < RISERS; i++) { const z = WELL.z1 - (i + 0.5) * going, y = -(i + 1) * rise; s.box(i % 2 ? '#8d6340' : '#96694a', ww, 0.05, going + 0.02, wx, y - 0.05, z); s.quad([WELL.x0, y, z + going / 2], [WELL.x1, y, z + going / 2], [WELL.x1, y + rise, z + going / 2], [WELL.x0, y + rise, z + going / 2], [0, 0, -1], '#d9cfbd'); s.quad([WELL.x0, y + 0.004, z - going / 2 + 0.045], [WELL.x1, y + 0.004, z - going / 2 + 0.045], [WELL.x1, y + 0.004, z - going / 2], [WELL.x0, y + 0.004, z - going / 2], UP, '#f3dfb0'); }
    for (const [x, n] of [[WELL.x0, 1], [WELL.x1, -1]]) s.quad([x, -4.6, WELL.z0], [x, -4.6, WELL.z1], [x, 0, WELL.z1], [x, 0, WELL.z0], [n, 0, 0], '#cfc5b2');
    s.quad([WELL.x0, -2.2, WELL.z0], [WELL.x1, -2.2, WELL.z0], [WELL.x1, 0, WELL.z0], [WELL.x0, 0, WELL.z0], [0, 0, 1], '#b9ae9a'); s.box('#ffd9a0', ww - 0.2, 0.05, 0.05, wx, -2.27, WELL.z0 - 0.05, LAMP);
    s.quad([WELL.x0, -4.5, WELL.z0 - 2.4], [WELL.x1, -4.5, WELL.z0 - 2.4], [WELL.x1, -4.5, WELL.z0], [WELL.x0, -4.5, WELL.z0], UP, '#7d7468'); s.quad([WELL.x0, -4.5, WELL.z0 - 2.4], [WELL.x1, -4.5, WELL.z0 - 2.4], [WELL.x1, -2.2, WELL.z0 - 2.4], [WELL.x0, -2.2, WELL.z0 - 2.4], [0, 0, 1], '#a5937a');
    for (const [x, n] of [[WELL.x0, 1], [WELL.x1, -1]]) { s.quad([x, -4.5, WELL.z0 - 2.4], [x, -4.5, WELL.z0], [x, -2.2, WELL.z0], [x, -2.2, WELL.z0 - 2.4], [n, 0, 0], '#8f8372'); s.tube([x + n * 0.07, 0.88, WELL.z1], [x + n * 0.07, 0.88 - (TOWER.deck - TOWER.deckLow), WELL.z0], 0.028, 0.028, 6, '#c98d4e', false); }
    for (const x of [WELL.x0 - 0.04, WELL.x1 + 0.04]) rail([x, 0, WELL.z0], [x, 0, WELL.z1]); rail([WELL.x0, 0, WELL.z0 - 0.04], [WELL.x1, 0, WELL.z0 - 0.04]);
    solid.push([wx, 0, ww + 0.16, 7.16, 1.05]);
    for (const x of [WELL.x0 - 0.04, WELL.x1 + 0.04]) s.beam([x, 0, WELL.z1 + 0.04], [x, 2.7, WELL.z1 + 0.04], 0.07, { c: '#3a3638' }); sign('1F ▼ 床の窓・カフェ', wx, 2.55, WELL.z1 + 0.09, 1.9, 0.3, '#2c3a55', '#fff6e6'); s.box('#23202a', 1.95, 0.34, 0.05, wx, 2.38, WELL.z1 + 0.05);
  }
  if (low) {
    // Sân khấu nhỏ Club333 bên hông lõi
    s.box('#8a6142', 2.1, 0.26, 5, -CORE.x - 1.2, 0, 0); s.box('#e0492a', 0.04, 0.05, 5, -CORE.x - 2.26, 0.2, 0); s.box('#2a2338', 0.08, 2.9, 5.2, -CORE.x - 0.08, 0.26, 0);
    for (let i = 0; i < 7; i++) s.box(i % 2 ? '#ff8f6a' : '#ffd08a', 0.04, 1.9 - Math.abs(i - 3) * 0.3, 0.05, -CORE.x - 0.14, 0.7, (i - 3) * 0.66, LAMP);
    s.tube([-CORE.x - 1.4, 0.26, 0], [-CORE.x - 1.4, 1.62, 0], 0.018, 0.018, 6, '#8f9a9f'); s.tube([-CORE.x - 1.4, 0.26, 0], [-CORE.x - 1.4, 0.29, 0], 0.17, 0.16, 10, '#2d3338'); s.tube([-CORE.x - 1.4, 1.6, 0], [-CORE.x - 1.52, 1.72, 0], 0.03, 0.045, 8, '#2d3338');
    for (const z of [-2.1, 2.1]) { s.box('#23232a', 0.4, 0.95, 0.42, -CORE.x - 1.7, 0.26, z); s.box('#4a4a55', 0.03, 0.7, 0.3, -CORE.x - 1.91, 0.4, z); }
    sign('Club333 ステージ', -CORE.x - 0.16, 2.78, 0, 2.7, 0.36, '#e0492a', '#ffffff', -Math.PI / 2); solid.push([-CORE.x - 1.2, 0, 2.2, 5.1, 0.6]);
    // Quán cà phê ngắm cảnh: sàn cao hơn 60 cm so với lối đi
    const cx = -2.6, cz = -11.75, cw = 10.6, cd = 3.5;
    s.box('#7a5438', cw, 0.6, cd, cx, 0, cz); s.box('#9a6f4c', cw + 0.06, 0.05, cd + 0.06, cx, 0.58, cz);
    for (const [x, w] of [[-5.4, 5], [1.05, 3.3]]) { s.tube([x - w / 2, 1.42, cz + cd / 2 - 0.08], [x + w / 2, 1.42, cz + cd / 2 - 0.08], 0.03, 0.03, 6, '#c98d4e'); for (let i = 0; i <= 5; i++) s.beam([x - w / 2 + (i * w) / 5, 0.62, cz + cd / 2 - 0.08], [x - w / 2 + (i * w) / 5, 1.42, cz + cd / 2 - 0.08], 0.04, { c: '#3a3638' }); }
    for (let i = 0; i < 3; i++) s.box('#9a6f4c', 2, 0.2 * (3 - i), 0.3, -1.75, 0, cz + cd / 2 + 0.15 + i * 0.3);
    for (const [i, x] of [-7, -4.6, -2.2, 0.2, 2].entries()) { const z = cz - 0.55 + (i % 2) * 0.35; s.tube([x, 0.63, z], [x, 1.36, z], 0.04, 0.04, 6, '#3a3638'); s.tube([x, 1.36, z], [x, 1.4, z], 0.4, 0.4, 14, '#f1e7d4'); s.tube([x + 0.12, 1.4, z + 0.1], [x + 0.12, 1.48, z + 0.1], 0.045, 0.055, 8, '#ffffff'); for (const e of [-1, 1]) { s.tube([x + e * 0.68, 0.63, z], [x + e * 0.68, 1.06, z], 0.035, 0.035, 6, '#3a3638'); s.tube([x + e * 0.68, 1.06, z], [x + e * 0.68, 1.12, z], 0.2, 0.2, 12, i % 2 ? '#c8553a' : '#3f6f78'); } }
    s.box('#6a4632', 3.6, 1.02, 0.7, 5, 0, -10.6); s.box('#efe4cf', 3.7, 0.05, 0.8, 5, 1.02, -10.6); s.box('#dfe8ea', 1.3, 0.34, 0.5, 4.1, 1.07, -10.6); for (let i = 0; i < 5; i++) s.tube([3.65 + i * 0.22, 1.12, -10.42], [3.65 + i * 0.22, 1.2, -10.42], 0.08, 0.07, 8, ['#a9683c', '#f0d9a8', '#c98a52'][i % 3]);
    s.box('#b9c0c4', 0.6, 0.5, 0.45, 5.7, 1.07, -10.7); s.box('#2d3338', 0.5, 0.1, 0.12, 5.7, 1.3, -10.42); s.box('#3a2a22', 3.7, 0.7, 0.08, 5, 2.35, -10.9); for (const x of [3.3, 6.7]) s.beam([x, 1.07, -10.9], [x, 3, -10.9], 0.07, { c: '#3a2a22' });
    signs.push({ text: '展望カフェ', bg: '#3a2a22', fg: '#f6dfae', w: 420, h: 96, size: 0.74, x: 5, y: 2.86, z: -10.84, bw: 1.9, bh: 0.43 }); sign('コーヒー・ケーキ・どら焼き', 5, 2.5, -10.84, 3.3, 0.24, '#3a2a22', '#fff6e6');
    solid.push([cx, cz, cw + 0.1, cd + 0.1, 1.5], [-1.75, cz + cd / 2 + 0.5, 2.1, 1, 0.6], [5, -10.6, 3.8, 0.9, 1.4]);
    // Cửa ra cầu thang bộ ngoài trời, ở mặt sau lõi
    s.box('#e0492a', 1.5, 2.3, 0.14, -2.3, 0, -CORE.z - 0.08); s.box('#7f8a90', 1.24, 2.12, 0.08, -2.3, 0.02, -CORE.z - 0.14); s.box('#2b3a44', 0.4, 0.7, 0.03, -2.3, 1.2, -CORE.z - 0.19); s.box('#d9dcda', 0.5, 0.05, 0.06, -2.05, 1, -CORE.z - 0.2);
    sign('外階段  約600段', -2.3, 2.52, -CORE.z - 0.2, 1.7, 0.29, '#2c3a55', '#fff6e6', Math.PI);
    // Máy khử rung tim đặt ở mặt sau lõi
    s.box('#f4f1ea', 0.62, 0.8, 0.24, 2.6, 0.9, -CORE.z - 0.2); s.box('#d8432c', 0.66, 0.14, 0.26, 2.6, 1.7, -CORE.z - 0.2); sign('AED', 2.6, 1.32, -CORE.z - 0.33, 0.44, 0.24, '#f4f1ea', '#d8432c', Math.PI);
  } else {
    // Điện thờ nhỏ Tower Daijingū ở mặt sau lõi: có thật, là điện thờ cao nhất nội thành
    s.at(0, 0, -CORE.z - 0.1, Math.PI, () => {
      s.box('#efe6d2', 2.9, 2.7, 0.08, 0, 0, 0); s.box('#8a5f42', 2.3, 0.82, 0.62, 0, 0, 0.34); s.box('#a87850', 2.42, 0.07, 0.74, 0, 0.82, 0.36);
      s.box('#c79a68', 1.25, 0.85, 0.42, 0, 0.95, 0.3); s.box('#f3ead8', 0.5, 0.55, 0.03, 0, 1.05, 0.52); s.box('#c43f2b', 0.05, 0.85, 0.05, -0.34, 0.95, 0.53); s.box('#c43f2b', 0.05, 0.85, 0.05, 0.34, 0.95, 0.53);
      const y = 1.82, q = (x: number, h: number, z: number): V3 => [x, h, z];
      s.quad(q(-0.95, y - 0.06, 0.78), q(0.95, y - 0.06, 0.78), q(0.8, y + 0.42, 0.3), q(-0.8, y + 0.42, 0.3), [0, 1, 1], '#3f7566'); s.quad(q(-0.95, y - 0.12, 0.76), q(0.95, y - 0.12, 0.76), q(0.95, y - 0.12, 0.1), q(-0.95, y - 0.12, 0.1), [0, -1, 0], '#8a5f42'); s.quad(q(-0.95, y - 0.13, 0.78), q(0.95, y - 0.13, 0.78), q(0.95, y - 0.05, 0.785), q(-0.95, y - 0.05, 0.785), [0, 0, 1], '#d9b25a');
      for (const e of [-1, 1]) s.quad(q(e * 0.95, y - 0.06, 0.78), q(e * 0.8, y + 0.42, 0.3), q(e * 0.8, y + 0.42, 0.1), q(e * 0.95, y - 0.1, 0.1), [e, 0.4, 0], '#34645a');
      for (let i = 0; i < 9; i++) { const u = (i - 4) * 0.27, d = 0.09 * Math.cos((i / 8 - 0.5) * Math.PI); s.tube([u, 2.52 - d, 0.16], [u + 0.27 * (i < 8 ? 1 : 0.2), 2.52 - 0.09 * Math.cos(((i + 1) / 8 - 0.5) * Math.PI), 0.16], 0.055, 0.055, 6, '#d8bf85', false); if (i % 2) s.quad([u - 0.06, 2.2, 0.2], [u + 0.08, 2.17, 0.2], [u + 0.05, 2.46, 0.2], [u - 0.05, 2.46, 0.2], [0, 0, 1], '#fbf8f0'); }
      for (const e of [-1, 1]) { s.box('#ffdca0', 0.2, 0.34, 0.2, e * 0.92, 0.89, 0.42, LAMP); s.box('#5a4132', 0.24, 0.04, 0.24, e * 0.92, 1.23, 0.42); }
    });
    solid.push([0, -CORE.z - 0.45, 2.5, 0.9, 1.4]);
    signs.push({ text: 'タワー大神宮', bg: '#ecd6a8', fg: '#4a2a1e', w: 360, h: 64, font: 'body', size: 0.78, x: 0, y: 2.92, z: -CORE.z - 0.2, bw: 2, bh: 0.35, ry: Math.PI });
    // Quầy lưu niệm bên hông lõi: kệ hai mặt bày tháp thu nhỏ và hộp bánh
    const sx = -CORE.x - 1.5, wares = ['#d4432a', '#f2c233', '#2f77c4', '#f39ab8', '#3f9a5f', '#f7f1e2'];
    s.box('#6a4632', 0.9, 0.5, 4.6, sx, 0, 0); s.box('#8a5f42', 0.62, 0.06, 4.6, sx, 0.98, 0); s.box('#6a4632', 0.06, 1, 4.6, sx, 0.5, 0);
    for (const e of [-1, 1]) for (let i = 0; i < 11; i++) { const z = -2 + i * 0.4, x = sx + e * 0.26; s.box(wares[(i * 5 + (e > 0 ? 2 : 0)) % 6], 0.26, 0.16 + (i % 3) * 0.05, 0.3, x, 0.5, z); if (i % 2) s.box(wares[(i + 3) % 6], 0.2, 0.18, 0.26, x - e * 0.08, 1.04, z); else { s.tube([x - e * 0.08, 1.04, z], [x - e * 0.08, 1.36, z], 0.07, 0.012, 4, '#e0492a'); s.box('#f7f1e2', 0.07, 0.03, 0.07, x - e * 0.08, 1.17, z); } }
    solid.push([sx, 0, 1, 4.7, 1.3]); s.box('#d4432a', 0.05, 0.42, 2.3, -CORE.x - 0.14, 2.52, 0); sign('おみやげ', -CORE.x - 0.18, 2.73, 0, 2.1, 0.36, '#d4432a', '#fff6e6', -Math.PI / 2);
    // Quầy cho mượn ống nhòm: ống nhòm trả tiền bên cửa sổ đã gỡ từ lâu
    s.box('#3f5a78', 2, 0.92, 0.62, 5.2, 0, 7.6); s.box('#efe4cf', 2.1, 0.05, 0.72, 5.2, 0.92, 7.6); sign('双眼鏡レンタル', 5.2, 0.6, 7.92, 1.7, 0.27, '#3f5a78', '#ffffff');
    for (let i = 0; i < 3; i++) for (const e of [-0.07, 0.07]) s.tube([4.6 + i * 0.6 + e, 1.04, 7.5], [4.6 + i * 0.6 + e, 1.05, 7.76], 0.05, 0.062, 8, '#2d3338');
    solid.push([5.2, 7.6, 2.1, 0.75, 1.1]);
  }
  // Ghế dài
  const bench = (x: number, z: number, w: number, d: number) => { s.box('#a9794e', w, 0.08, d, x, 0.38, z); s.box('#8d6340', w - 0.1, 0.05, d - 0.1, x, 0.33, z); const lx = w > d ? w / 2 - 0.3 : 0, lz = w > d ? 0 : d / 2 - 0.3; for (const e of [-1, 1]) s.box('#3a3638', w > d ? 0.08 : w - 0.12, 0.34, w > d ? d - 0.12 : 0.08, x + e * lx, 0, z + e * lz); solid.push([x, z, w, d, 0.5]); };
  bench(0, COL - 0.2, 4.4, 0.55); bench(COL, 0, 0.55, 4.4); if (!low) bench(0, -COL + 0.2, 4.4, 0.55); // phía -X để trống: khách vừa ra khỏi thang máy đứng ở đó ngắm Phú Sĩ
  // Biển hướng treo dưới trần, bảng tên cảnh trên bệ
  FACES.forEach((f, k) => {
    const yaw = Math.atan2(-f.n[0], -f.n[2]), at = (u: number, h: number, v: number) => { const p = f.p(u, h, v); return { x: p[0], y: p[1], z: p[2] }; }, wide = labels[k].length > 1;
    signs.push({ text: labels[k], bg: '#f6efe0', fg: '#d4432a', w: wide ? 220 : 128, h: 128, font: 'body', size: 0.8, ...at(0, 2.98, 10.6), bw: wide ? 0.9 : 0.52, bh: 0.52, ry: yaw });
    if (names[k]) for (const u of [-3.9, 3.9]) { signs.push({ text: names[k][0], bg: '#2c3a55', fg: '#fff6e6', w: 420, h: 72, font: 'body', size: 0.7, ...at(u, 0.56, IN + 0.36), bw: 1.7, bh: 0.29, ry: yaw, rx: -1.29 }); signs.push({ text: names[k][1], bg: '#2c3a55', fg: '#f0c98e', w: 420, h: 48, font: 'body', size: 0.66, ...at(u, 0.505, IN + 0.18), bw: 1.7, bh: 0.19, ry: yaw, rx: -1.29 }); }
    s.box('#3a3638', f.n[0] ? 0.04 : wide ? 0.96 : 0.58, 0.58, f.n[0] ? (wide ? 0.96 : 0.58) : 0.04, ...f.p(0, 2.69, 10.64)); for (const e of [-0.2, 0.2]) s.beam(f.p(e, 3.26, 10.64), f.p(e, CEIL, 10.64), 0.03, { c: '#3a3638' });
  });
  for (const x of [-2, 2]) sign(low ? '下り ▼ 地上' : x < 0 ? '上り ▲ 250m' : '下りは 1F から', x, 2.58, CORE.z + 0.14, 1.7, 0.28, '#23202a', '#ffb45a');
  sign(low ? 'メインデッキ 1F  145m' : 'メインデッキ 2F  150m', 0, 3.1, CORE.z + 0.2, 3.7, 0.45, '#e0492a', '#ffffff');
  group.add(s.finish(roomMaterial(sky)), glass.finish(paneMaterial(sky)), boards(signs, sky, 1e5, 0.42));
  group.children.forEach((c, i) => { c.castShadow = c.receiveShadow = false; c.renderOrder = i === 1 ? 6 : 0; });
  group.position.set(ox, oy + high, oz);
  group.name = `main-deck-${storey}f`;

  const floor = oy + high, reach = IN - 0.3 - 0.38, big = 30;
  const box = (x: number, z: number, w: number, d: number, h: number): Collider => ({ x0: ox + x - w / 2, x1: ox + x + w / 2, z0: oz + z - d / 2, z1: oz + z + d / 2, h: floor + h, level });
  // Góc phòng bo tròn: xấp xỉ bằng các bậc nhỏ, vì khối chặn luôn song song với trục
  const steps = 5, Q = IN - 0.3, K = cut(Q), corner = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => Array.from({ length: steps }, (_, n) => { const a = K * (1 - Math.cos((n + 0.5) / steps * Math.PI / 2)), b = K * (1 - Math.sin((n + 0.5) / steps * Math.PI / 2)); return box(i * (Q - a + 1), j * (Q - b + 1), 2, 2, 6); })));
  const colliders = [
    ...FACES.map((f) => { const [x, , z] = f.p(0, 0, Q + big / 2); return box(x, z, f.n[0] ? big : 60, f.n[0] ? 60 : big, 6); }), ...corner,
    box(0, 0, CORE.x * 2 + 0.3, CORE.z * 2 + 0.3, 6), ...[-COL, COL].flatMap((x) => [-COL, COL].map((z) => box(x, z, 1.1, 1.1, 6))), ...solid.map((q) => box(...q)),
  ];
  const place = (x: number, z: number): [number, number] => [ox + x, oz + z];
  return { group, colliders, floor, reach, spots: { lift: place(0, CORE.z + 1.2), stair: place(wx, low ? WELL.z0 - 1 : WELL.z1 + 1), shrine: place(0, -CORE.z - 1.7), floorWindows: pits.map((p) => place(p.x, p.z)) } };
}

/** Ánh sáng trong phòng tính thẳng trong shader: trời hắt qua kính, vệt nắng theo ô cửa trên sàn, đèn trần dịu ban đêm. */
function roomMaterial(sky: Sky) {
  return new THREE.ShaderMaterial({
    uniforms: { ...sky.uniforms(), uGlow: shared.glow },
    vertexShader: `attribute vec3 color; attribute vec4 aMisc,aOff; varying vec3 vP,vN,vC; varying float vK; void main(){ vP=position+aOff.xyz*step(0.,aOff.w)*${OFF.toFixed(1)}; vN=normal; vC=color; vK=aMisc.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.);
      if(vK>3.5 && cameraPosition.y>modelMatrix[3].y+3.2) gl_Position=vec4(2.,2.,2.,1.); }`, // dầm trần biến mất khi camera nhìn từ trên cao xuống
    fragmentShader: `varying vec3 vP,vN,vC; varying float vK; uniform vec3 uTop,uMid,uLow,uSun,uDir; uniform float uGlow,uNight;
      const float H=${(TOWER.deckHalf - 0.34).toFixed(2)};
      float sunlit(vec3 p){ vec3 L=normalize(uDir); if(L.y<.03) return 0.; vec2 d=abs(L.xz)+1e-4, t=(H-sign(L.xz)*p.xz)/d; float k=min(t.x,t.y); vec3 q=p+L*k; float e=.015+.012*k, u=t.x<t.y?q.z:q.x;
        float w=${(((TOWER.deckHalf - DECK.cut) * 2) / PANES).toFixed(3)}, m=abs(fract(u/w)-.5)*w;
        return smoothstep(${TOWER.sill.toFixed(2)}-e,${TOWER.sill.toFixed(2)}+e,q.y)*(1.-smoothstep(${TOWER.head.toFixed(2)}-e,${TOWER.head.toFixed(2)}+e,q.y))*smoothstep(.055-e*.4,.055+e,m); }
      void main(){
        if(vK>2.5&&vK<3.5){ gl_FragColor=vec4(vC*mix(.62,1.45,uGlow),1.); }
        else {
          vec3 N=normalize(vN); vec2 a=abs(vP.xz); float r=max(a.x,a.y), win=exp(-(H-r)*.2);
          vec3 out1=normalize(vec3(vP.x*pow(a.x/H,3.)+1e-3,.12,vP.z*pow(a.y/H,3.)));
          float face=.5+.5*dot(N,out1), up=.5+.5*N.y;
          vec3 air=mix(mix(uLow,uMid,.4),vec3(dot(uLow,vec3(.33))),.35);
          vec3 c=vC*air*(.2+win*(.34+.62*face))*(.72+.34*up);
          c+=vC*uSun*max(0.,dot(N,normalize(uDir)))*sunlit(vP)*mix(1.25,.35,uNight);
          c+=vC*uSun*win*.1*(1.-uNight)*(1.-N.y*.5);                                                   // nắng dội từ sàn
          float along=min(a.x,a.y), pool=exp(-pow((r-8.6)/2.5,2.))*(.62+.38*cos(along*1.366));
          vec3 lamp=vec3(1.,.63,.32)*(pool*(N.y>.5?.3:.16)+.24*exp(-max(0.,r-4.5)*.75)*smoothstep(-.4,3.4,vP.y)+.035);
          c+=vC*lamp*(.12+uGlow*.95);
          c*=mix(.72,1.,smoothstep(0.,.35,vP.y+step(.9,N.y)));                                         // tối nhẹ sát chân tường
          gl_FragColor=vec4(c,1.);
        }
        #include <colorspace_fragment>
      }`,
  });
}
/** Kính gần như vô hình: chỉ ánh lên ở góc xiên; kính sàn có sắc xanh rất nhẹ. */
function paneMaterial(sky: Sky) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...sky.uniforms(), uGlow: shared.glow },
    vertexShader: 'varying vec3 vP,vN,vW; void main(){ vP=position; vN=normal; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: `varying vec3 vP,vN,vW; uniform vec3 uLow,uMid; uniform float uGlow; void main(){ vec3 v=normalize(vW-cameraPosition); float f=pow(1.-abs(dot(v,vN)),4.), flr=step(.5,abs(vN.y));
      float streak=smoothstep(.985,1.,sin((vP.x+vP.z)*.9+vP.y*.55))*.03;
      vec3 c=mix(mix(uMid,vec3(1.),.35),vec3(1.,.72,.42),uGlow*.6); gl_FragColor=vec4(mix(c,vec3(.6,.78,.84),flr*.6),f*.22+streak*(1.-flr)*(1.-uGlow)+flr*.07);
      #include <colorspace_fragment>
      }`,
  });
}
