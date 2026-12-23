import * as THREE from 'three';
import { along, inside, type XZ } from '../../../core/path';
import { FACADE, S, VARYINGS, cityUniforms } from '../../city';
import type { Sky } from '../../sky';
import { seeded } from '../../street';
import { BOUNDARY } from './layout';

/**
 * Chi tiết nổi trên mặt đứng nhà: gờ tầng, khung cửa, ban công, lan can, cục nóng, ống nước, đồ trên mái.
 * Cửa sổ do shader mặt tiền (`FACADE` trong city.ts) vẽ; ở đây tính lại đúng bước cột và chiều cao tầng của shader để từng thanh nổi khớp từng ô cửa.
 * Đổi số đo cửa sổ trong shader thì phải đổi cả ở đây.
 */
export interface Wall {
  /** Hai đầu tường, mặt ngoài ở bên phải khi đi từ `a` tới `b`. */ a: XZ; b: XZ;
  /** Mặt đất trước cửa, chân phần tường này, và mép mái. */ base: number; foot: number; top: number;
  style: number; seed: number; color: string; /** Mặt hông. */ side: boolean; /** Nhìn ra đường. */ road: boolean;
  /** Chiều cao nhà đối diện, để đổ bóng. */ across: number; /** Khoảng trống trước tường, m. */ room: number;
}
export interface Roof { pts: XZ[]; y: number; base: number; seed: number; x: number; z: number; rot: number; w: number; d: number }

const f = Math.fround, fract = (v: number) => f(v - Math.floor(v));
/** `h1` và `h2` của CITY_GLSL, tính bằng số thực 32 bit như card đồ họa. */
const h1 = (n: number) => { n = fract(f(f(n) * f(0.1031))); n = f(n * f(n + f(33.33))); n = f(n * f(n + n)); return fract(n); };
const h2 = (x: number, y: number) => { let a = fract(f(f(x) * f(0.1031))), b = fract(f(f(y) * f(0.1031))), c = a; const d = f(f(a * f(b + f(33.33))) + f(f(b * f(c + f(33.33))) + f(c * f(a + f(33.33))))); a = f(a + d); b = f(b + d); c = f(c + d); return fract(f(f(a + b) * c)); };

const CELL = 48, REACH = 170, ROW = 12;
const RING: XZ[] = [...BOUNDARY, BOUNDARY[0]];
/** Tường này người đi bộ có nhìn gần được không. */
export const seen = (x: number, z: number, far = 75) => inside(BOUNDARY, x, z) || along(RING, x, z).d < far;

const STEEL = new THREE.Color('#8d959b'), DARK = new THREE.Color('#555b62'), PALE = new THREE.Color('#e4e4de'), PIPE = new THREE.Color('#b8b4aa'), GRILLE = new THREE.Color('#6d7378'), PANE = new THREE.Color('#3f5263');
const AWNING = ['#a8322a', '#2f5f4a', '#2c4a78', '#b5873a', '#6a3f4f', '#d8cfba'].map((c) => new THREE.Color(c));
const CLOTH = ['#f2efe8', '#a9c3d8', '#e2b7b0', '#d9d3a8', '#8fa6b5', '#f7f7f4'].map((c) => new THREE.Color(c));

class Pile {
  readonly cells = new Map<string, number[]>();
  count = 0;
  /** Hộp có tâm đáy tại (x, y, z). `up`: cao độ đáy so với mặt đất trước nhà. */
  put(c: THREE.Color, x: number, y: number, z: number, rot: number, w: number, h: number, d: number, up: number, across: number) {
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; let l = this.cells.get(key); if (!l) this.cells.set(key, l = []);
    l.push(x, y, z, rot, w, h, d, up, c.r, c.g, c.b, across); this.count++;
  }
}

function dress(p: Pile, w: Wall, dressed: boolean) {
  const W = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), H = w.top - w.base, low = w.foot - w.base, ux = (w.b[0] - w.a[0]) / W, uz = (w.b[1] - w.a[1]) / W, rot = Math.atan2(-uz, ux), sd = f(w.seed), st = w.style;
  if (W < 1.2 || H < 2.4) return;
  const wall = new THREE.Color(w.color), shade = (k: number) => wall.clone().multiplyScalar(k), trim = shade(h1(sd * 91) < 0.4 ? 1.12 : 0.82), r = seeded(w.a[0], w.b[1]), rnd = (k: number) => h1(sd * 57 + k * 1.37 + r * 13);
  /** Mặt tiền dựng tay cao tới 4,9 m kể cả bảng tên: phần nổi bắt đầu từ trên đó. */
  const start = Math.max(low, dressed ? 4.95 : -9);
  /** Hộp theo toạ độ của bức tường: x dọc tường, y từ mặt đất, o là khoảng nhô ra. */
  const box = (c: THREE.Color, x0: number, x1: number, y0: number, y1: number, o0: number, o1: number) => {
    y0 = Math.max(y0, start); y1 = Math.min(y1, H + 0.5); if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return; const m = (x0 + x1) / 2, o = (o0 + o1) / 2;
    p.put(c, w.a[0] + ux * m - uz * o, w.base + y0, w.a[1] + uz * m + ux * o, rot, x1 - x0, y1 - y0, o1 - o0, y0, w.across);
  };
  const ac = (x: number, y: number, o: number) => { box(PALE, x - 0.4, x + 0.4, y, y + 0.58, o, o + 0.3); box(GRILLE, x - 0.3, x + 0.12, y + 0.08, y + 0.5, o + 0.3, o + 0.315); };
  const frame = (c: THREE.Color, x0: number, x1: number, y0: number, y1: number, o = 0.09, t = 0.07) => { box(c, x0 - t, x1 + t, y1, y1 + t, 0, o); box(c, x0 - t, x0, y0, y1, 0, o); box(c, x1, x1 + t, y0, y1, 0, o); box(c, x0 - t - 0.05, x1 + t + 0.05, y0 - 0.08, y0, 0, o + 0.09); };
  const pipe = (x: number) => { box(PIPE, x - 0.05, x + 0.05, 0.1, H - 0.3, 0.03, 0.13); for (let y = 2.2; y < H - 1; y += 3) box(STEEL, x - 0.08, x + 0.08, y, y + 0.05, 0, 0.14); };
  const open = w.room > 2.2;
  // Gờ mái
  if (st !== S.house && st !== S.prop) { box(trim, -0.04, W + 0.04, H - 0.14, H + 0.12, -0.18, 0.12); if (H < 60) box(shade(0.7), 0, W, H - 0.42, H - 0.36, 0, 0.05); }
  if (st === S.office) {
    const m = 1.6 + Math.floor(h1(sd * 13) * 3) * 0.8, slit = w.side && h1(sd * 19) < 0.55, fh = 3.7, x0 = slit ? W * 0.38 : 0, x1 = slit ? W * 0.62 : W, mode = h1(sd * 37), deep = mode < 0.35 ? 0.3 : 0.16;
    for (let k = 1; k * fh < H; k++) {
      const y = k * fh; if (y + 0.95 < start) continue; const top = Math.min(H - 1.1, y + 2.95); if (top - y < 1.2) break;
      box(trim, x0, x1, y + 0.8, y + 0.95, 0, deep + 0.05); if (!slit) box(wall, x0, x1, y - 0.75, y + 0.8, 0, deep); else frame(trim, x0, x1, y + 0.95, top);
      if (w.side && rnd(k) < 0.3 && !slit) ac(W * 0.12, y + 0.98, deep);
    }
    if (!slit) for (let i = 0; i * m < W + 0.01; i++) { const x = Math.min(W - 0.06, Math.max(0.06, i * m)), pier = mode > 0.65 && i % 2 === 0; box(pier ? wall : STEEL, x - (pier ? 0.2 : 0.045), x + (pier ? 0.2 : 0.045), Math.max(start, 4), H - 0.5, 0, pier ? deep + 0.14 : deep * 0.6); }
    if (!slit) for (const [a, b] of [[0, 0.5], [W - 0.5, W]]) box(wall, a, b, Math.max(start, 4), H - 0.4, 0, deep + 0.02);
    if (w.side) pipe(W * 0.06 + 0.2);
  } else if (st === S.mansion || st === S.tower) {
    const fh = st === S.tower ? 3.2 : 2.95, m = st === S.tower ? 6.4 : 5.4, front = !w.side || st === S.tower;
    if (front) {
      const D = open ? (st === S.tower ? 0.9 : 1.15) : 0.16, kind = h1(sd * 71), rail = kind < 0.45 ? shade(1.06) : kind < 0.75 ? new THREE.Color('#a9bcc2') : STEEL;
      for (let k = 1; k * fh < H - 1; k++) {
        const y = k * fh; if (y < start - 0.3) continue;
        box(trim, 0, W, y - 0.14, y + 0.04, 0, D);
        if (kind < 0.75 || !open) { box(rail, 0, W, y + (kind < 0.45 ? 0.04 : 0.16), y + 1.02, D - 0.09, D - 0.02); box(kind < 0.45 ? trim : STEEL, 0, W, y + 1.02, y + 1.1, D - 0.12, D + 0.02); }
        else { box(STEEL, 0, W, y + 1.04, y + 1.1, D - 0.09, D - 0.02); for (let x = 0.1; x < W; x += 0.24) box(STEEL, x - 0.014, x + 0.014, y + 0.04, y + 1.04, D - 0.07, D - 0.04); }
        if (open) for (let i = 0; i * m < W + 0.2; i++) {
          const x = Math.min(W - 0.04, Math.max(0.04, i * m)); box(shade(0.94), x - 0.04, x + 0.04, y + 0.04, Math.min(H - 0.2, y + fh - 0.14), 0, D - 0.04); if (i * m + 1.4 > W) continue;
          const q = rnd(k * 7 + i); if (q < 0.7) ac(i * m + 0.65, y + 0.05, 0.3);
          if (q > 0.45 && i * m + 4.4 < W) { box(PALE, i * m + 1.5, i * m + 4.2, y + 1.86, y + 1.89, D * 0.6, D * 0.6 + 0.03); if (q > 0.62) for (let j = 0; j < 5; j++) if (rnd(k * 31 + i * 5 + j) > 0.35) box(CLOTH[Math.floor(rnd(k + i * 3 + j * 11) * 6) % 6], i * m + 1.62 + j * 0.5, i * m + 1.98 + j * 0.5, y + 1.12 + rnd(j + k) * 0.3, y + 1.84, D * 0.6 + 0.005, D * 0.6 + 0.025); }
        }
      }
      if (open) for (let i = 1; i * m * 2 < W; i++) pipe(i * m * 2 - 0.16);
    } else {
      for (let k = 1; k * fh < H - 2; k++) if (k * fh > start) frame(trim, W * 0.44, W * 0.44 + 1.3, k * fh + 1, k * fh + 2.2);
      if (H > 9) { pipe(Math.min(W - 0.3, 0.5)); for (let k = 1; k * fh < H; k++) box(shade(0.9), 0, W, k * fh - 0.02, k * fh + 0.1, 0, 0.035); }
    }
  } else if (st === S.zakkyo) {
    const fh = 3.25, m = 2.1 + h1(sd * 23) * 1.3, flip = h1(sd * 41) >= 0.5, sign = Math.min(H - 1.5, 6 + h1(sd * 59) * 16);
    for (let k = 1; k * fh + 2.5 < H - 0.4; k++) {
      const y = k * fh; if (y + 0.9 < start) continue;
      if (w.side) { if (W * 0.55 + 2.2 < W) { for (let i = Math.floor((W * 0.55) / m); i * m < W * 0.55 + 2.2; i++) { const a = Math.max(W * 0.55, i * m + 0.3), b = Math.min(W * 0.55 + 2.2, (i + 1) * m - 0.3); if (b - a > 0.3) frame(STEEL, a, b, y + 0.95, y + 2.5); } } if (W > 5) ac(W * 0.3, y + 0.5, 0.06); }
      else {
        box(trim, 0, W, y - 0.06, y + 0.12, 0, 0.12);
        for (let i = 0; (i + 1) * m < W + 0.3; i++) { const a = i * m + 0.3, b = Math.min(W - 0.3, (i + 1) * m - 0.3), c = (a + b) / 2, s = flip ? W - c : c; if (b - a < 0.4 || (s < 2 && y < sign)) continue; frame(DARK, a, b, y + 0.95, y + 2.5, 0.1, 0.06); box(DARK, c - 0.025, c + 0.025, y + 0.95, y + 2.5, 0, 0.05); if (rnd(k * 5 + i) < 0.3) ac(c, y + 0.24, 0.06); }
      }
    }
    if (!w.side && sign > 4.6 && W > 3) { const a = flip ? W - 1.65 : 0.35, b = a + 1.3, y0 = Math.max(4.6, start); if (sign - y0 > 1) { box(DARK, a - 0.07, a, y0, sign, 0, 0.22); box(DARK, b, b + 0.07, y0, sign, 0, 0.22); box(DARK, a - 0.07, b + 0.07, sign, sign + 0.07, 0, 0.24); box(DARK, a - 0.07, b + 0.07, y0 - 0.07, y0, 0, 0.24); for (let y = y0 + 1.25; y < sign; y += 1.25) box(DARK, a, b, y, y + 0.03, 0, 0.05); } }
    pipe(w.side ? 0.4 : flip ? 0.16 : W - 0.16);
  } else if (st === S.house) {
    const fh = 2.7;
    for (let k = 0; k * fh + 0.95 < H * 0.62; k++) for (let i = 0; i * 3 + 2.3 < W; i++) {
      if (h2(f(i + f(sd * 70)), f(k + f(sd * 70))) > 0.62) continue; const y = k * fh, a = i * 3 + 0.7, b = a + 1.6, y1 = Math.min(H * 0.62, y + 2.1); if (y1 - y < 1.4) continue;
      frame(STEEL, a, b, y + 0.95, y1, 0.08, 0.05); box(STEEL, (a + b) / 2 - 0.02, (a + b) / 2 + 0.02, y + 0.95, y1, 0, 0.05); if (y1 > y + 2) box(shade(0.7), a - 0.2, b + 0.2, y1 + 0.12, y1 + 0.17, 0, 0.42);
      if (k && rnd(i * 3 + k) < 0.4) for (let x = a; x <= b; x += 0.2) box(DARK, x - 0.01, x + 0.01, y + 0.9, y + 1.5, 0.16, 0.18);
    }
    if (W > 4) { pipe(W - 0.2); if (rnd(3) < 0.6 && !w.road) ac(1.2, 0.08, 0.12); } box(shade(0.72), 0, W, low, 0.35, 0, 0.05);
  } else if (st === S.glass) {
    const fh = 4.1, m = 1.5;
    for (let i = 0; i * 9 < W; i++) box(shade(1.02), i * 9, Math.min(W, i * 9 + 0.6), Math.max(start, 0), H - 0.2, 0, 0.42);
    for (let k = 1; k * fh < H; k++) if (k * fh > start) { box(STEEL, 0, W, k * fh, k * fh + 0.5, 0, 0.12); if (k % 2) box(PALE, 0, W, k * fh + 0.5, k * fh + 0.56, 0, 0.34); }
    for (let i = 1; i * m < W; i++) if (i % 6) box(STEEL, i * m - 0.03, i * m + 0.03, Math.max(start, 0.55), H - 0.2, 0, 0.09);
  }
  // Nhà thấp: shader không vẽ cửa sổ nào ở tầng trệt nên dựng luôn cả ô kính, cửa thép, đồng hồ điện
  if (!dressed && low <= 1 && H <= 7 && (st === S.office || st === S.zakkyo || st === S.mansion || st === S.prop) && W > 2.6 && w.room > 1) {
    const n = Math.max(1, Math.floor((W - 0.8) / 2.4)), g = (W - 0.8) / n, door = Math.floor(rnd(5) * n);
    for (let i = 0; i < n; i++) {
      const c = 0.4 + (i + 0.5) * g, wide = Math.min(0.85, g / 2 - 0.25);
      if (i === door) { box(DARK, c - 0.55, c + 0.55, 0, 2.2, 0, 0.05); box(shade(0.62), c - 0.47, c + 0.47, 0.02, 2.12, 0.05, 0.08); box(STEEL, c + 0.3, c + 0.36, 0.95, 1.15, 0.08, 0.14); box(trim, c - 0.85, c + 0.85, 2.38, 2.48, 0, 0.8); box(PALE, c + 0.75, c + 1.05, 1.3, 1.8, 0, 0.14); }
      else if (rnd(i * 7 + 2) < 0.8) { box(PANE, c - wide, c + wide, 1, 2.2, 0, 0.02); frame(STEEL, c - wide, c + wide, 1, 2.2, 0.08, 0.06); box(STEEL, c - 0.025, c + 0.025, 1, 2.2, 0, 0.06); if (rnd(i * 3 + 9) < 0.35) for (let x = c - wide; x <= c + wide + 0.01; x += 0.17) box(DARK, x - 0.01, x + 0.01, 0.95, 2.25, 0.12, 0.14); }
      else ac(c, 0.12, 0.1);
    }
    if (H > 5.6) box(trim, 0, W, 3.1, 3.24, 0, 0.09);
  }
  // Tầng trệt chưa có mặt tiền dựng tay: trụ giữa các gian, hộp biển, mái hiên, chân tường
  const shops = H > 7 && (st === S.office || st === S.zakkyo || (st === S.mansion && h1(sd * 5) > 0.35 && !w.side));
  if (dressed || low > 1) return;
  if (shops && w.room > 1.2) {
    const m = 4.2 + h1(sd * 33) * 2.6; box(shade(0.6), 0, W, 0, 0.32, 0, 0.12);
    for (let i = 0; i * m < W; i++) {
      const a = i * m, b = Math.min(W, a + m), id = h2(i, f(sd * 99)); box(shade(0.74), a, Math.min(b, a + 0.25), 0, 4.1, 0, 0.2); if (b - a > m - 0.3) box(shade(0.74), b - 0.25, b, 0, 4.1, 0, 0.2); if (b - a < 1.5) continue;
      box(DARK, a + 0.25, b - 0.25, 2.93, 3.05, 0, 0.24); box(DARK, a + 0.25, b - 0.25, 4.08, 4.18, 0, 0.26);
      if (id > 0.82) { for (let y = 0.45; y < 2.9; y += 0.16) box(PIPE, a + 0.25, b - 0.25, y, y + 0.1, 0, 0.045); continue; } // cửa cuốn đang đóng
      const n = Math.max(2, Math.round((b - a - 0.5) / 1.3)); for (let j = 1; j < n; j++) { const x = a + 0.25 + (j * (b - a - 0.5)) / n; box(STEEL, x - 0.035, x + 0.035, 0.3, 2.95, 0, 0.09); } box(STEEL, a + 0.25, b - 0.25, 2.28, 2.35, 0, 0.09);
      if (id < 0.45 && w.room > 3 && !w.side) { const c = AWNING[Math.floor(id * 97) % 6]; box(c, a + 0.3, b - 0.3, 2.86, 2.94, 0, 1.05); box(c, a + 0.3, b - 0.3, 2.66, 2.88, 1.02, 1.06); box(PALE, a + 0.3, b - 0.3, 2.62, 2.66, 1.02, 1.065); }
    }
  } else if (st !== S.house && st !== S.glass) box(shade(0.68), 0, W, low, 0.4, 0, 0.06);
}

/** Bể nước, dàn nóng, lan can và cột thu lôi trên mái bằng. */
function crown(p: Pile, q: Roof) {
  const W = q.w, D = q.d, small = Math.min(W, D); if (small < 6) return; const c = Math.cos(q.rot), s = Math.sin(q.rot), up = q.y - q.base;
  const box = (k: THREE.Color, u: number, v: number, w: number, h: number, d: number, y = 0) => { const x = q.x + u * c + v * s, z = q.z - u * s + v * c; if (inside(q.pts, x, z)) p.put(k, x, q.y + y, z, q.rot, w, h, d, up + y, 0); };
  const n = Math.min(14, Math.floor((W * D) / 70)); for (let i = 0; i < n; i++) { const u = (h1(q.seed * 31 + i) - 0.5) * (W - 3), v = (h1(q.seed * 47 + i * 3) - 0.5) * (D - 3), big = i % 3 === 0; box(PALE, u, v, big ? 1.8 : 0.95, big ? 1.5 : 0.8, big ? 0.9 : 0.4, 0.12); box(GRILLE, u, v, big ? 1.4 : 0.7, 0.05, big ? 0.7 : 0.3, big ? 1.62 : 0.92); }
  if (h1(q.seed * 83) < 0.55) { const u = W * 0.26, v = -D * 0.24; for (const a of [-0.8, 0.8]) for (const b of [-0.8, 0.8]) box(STEEL, u + a, v + b, 0.1, 1, 0.1); box(PALE, u, v, 2, 1.7, 2, 1); for (let y = 1.4; y < 2.6; y += 0.5) box(PIPE, u, v, 2.05, 0.05, 2.05, y); }
  if (up < 45) for (const v of [-D / 2 + 0.4, D / 2 - 0.4]) { box(STEEL, 0, v, W - 1, 0.05, 0.05, 1.1); box(STEEL, 0, v, W - 1, 0.04, 0.04, 0.6); for (let u = -W / 2 + 0.6; u < W / 2; u += 1.6) box(STEEL, u, v, 0.05, 1.1, 0.05); }
  box(STEEL, -W * 0.3, D * 0.2, 0.07, 4.5, 0.07);
}

/** Hộp đơn vị đủ sáu mặt, đáy ở y = 0. `aFace`: 0 mặt đứng, 2 mặt trên và mặt dưới. */
function cube() {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), n = g.getAttribute('normal'); g.setAttribute('aFace', new THREE.Float32BufferAttribute(Array.from({ length: n.count }, (_, i) => (Math.abs(n.getY(i)) > 0.5 ? 2 : 0)), 1)); return g;
}
const VERT = /* glsl */ `
  attribute vec4 iA,iB,iC; attribute float aFace; ${VARYINGS}
  void main(){
    vec3 s=iB.xyz,p=position*s; float c=cos(iA.w),k=sin(iA.w),flat_=step(1.5,aFace);
    vCol=iC.rgb; vDim=vec4(s.xy,.5,flat_>.5?5.:11.); vNb=vec2(iC.w,flat_>.5?2.:0.); vTall=iB.w; vUv=flat_>.5?p.xz:vec2(p.x+p.z,p.y+iB.w);
    p=vec3(p.x*c+p.z*k,p.y,-p.x*k+p.z*c)+iA.xyz; vN=vec3(normal.x*c+normal.z*k,normal.y,-normal.x*k+normal.z*c); vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`;
/** Áp sát ống kính thì gỡ bỏ; ra xa thì tan dần thành hạt rồi để lại mặt tường vẽ sẵn. */
const FRAG = FACADE.replace('void main(){', `void main(){
  { float e=distance(cameraPosition,vW),g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(1.-smoothstep(.7,1.6,e)>g||smoothstep(${REACH - 45}.,${REACH}.,e)>g) discard; }`);

export interface Relief { group: THREE.Group; count: number; see(eye: THREE.Vector3, up: boolean): void }
/** `dressed`: các đoạn chân tường đã có mặt tiền dựng tay. */
export function relief(sky: Sky, walls: readonly Wall[], roofs: readonly Roof[], dressed: readonly (readonly [XZ, XZ])[]): Relief {
  const p = new Pile(), group = new THREE.Group(), u = cityUniforms(sky), mat = new THREE.ShaderMaterial({ uniforms: u.uniforms, vertexShader: VERT, fragmentShader: FRAG }), box = cube(), cells: { m: THREE.Mesh; x: number; z: number }[] = []; group.name = 'relief';
  const covered = (w: Wall) => { const x = (w.a[0] + w.b[0]) / 2, z = (w.a[1] + w.b[1]) / 2; return dressed.some(([a, b]) => along([w.a, w.b], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2).d < 1 || along([a, b], x, z).d < 1); };
  for (const w of walls) dress(p, w, covered(w)); for (const r of roofs) crown(p, r);
  for (const [key, rows] of p.cells) {
    const [i, j] = key.split(',').map(Number), g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(rows), ROW); let y0 = 1e9, y1 = -1e9; for (let k = 1; k < rows.length; k += ROW) { y0 = Math.min(y0, rows[k]); y1 = Math.max(y1, rows[k] + rows[k + 4]); }
    g.index = box.index; for (const a of ['position', 'normal', 'aFace']) g.setAttribute(a, box.getAttribute(a)); ['iA', 'iB', 'iC'].forEach((k, n) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, n * 4))); g.instanceCount = rows.length / ROW;
    const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (y0 + y1) / 2, z), Math.hypot(CELL, (y1 - y0) / 2 + 2));
    const m = new THREE.Mesh(g, mat); m.onBeforeRender = u.sync; group.add(m); cells.push({ m, x, z });
  }
  return { group, count: p.count, see(eye, up) { group.visible = !up; if (!up) for (const c of cells) c.m.visible = Math.hypot(eye.x - c.x, eye.z - c.z) < REACH + CELL * 0.71; } };
}
