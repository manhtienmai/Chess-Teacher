/*
 * Khuôn nắp cống. Mỗi nét vẽ đi vào hai bức cùng lúc: màu men, và độ nổi (đỏ) kèm mặt nạ gang (lục).
 * `press` đọc hai bức đó rồi dựng ra nắp gang tráng men, nắp gang trơn, hoặc bản rập mực.
 * Toạ độ: tâm (0, 0), bán kính nắp là 1, y đi xuống.
 */
export const IRON = '#41454b';
export type Path = Path2D | string;
const memo = new Map<string, Path2D>();
/** Đường nét viết bằng cú pháp SVG. */
export const path = (d: Path): Path2D => { if (typeof d !== 'string') return d; let p = memo.get(d); if (!p) memo.set(d, (p = new Path2D(d))); return p; };
export const circle = (x: number, y: number, r: number) => { const p = new Path2D(); p.arc(x, y, r, 0, Math.PI * 2); return p; };
export const poly = (pts: readonly (readonly [number, number])[], close = true) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (close) p.closePath(); return p; };

export class Plate {
  readonly paint: CanvasRenderingContext2D; readonly relief: CanvasRenderingContext2D;
  private k = 1;
  constructor(readonly size = 512) {
    const make = () => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true })!; x.translate(size / 2, size / 2); x.scale(size / 2, size / 2); x.lineJoin = x.lineCap = 'round'; return x; };
    this.paint = make(); this.relief = make(); this.fill(circle(0, 0, 1), IRON, 0.5, true);
  }
  private both(f: (c: CanvasRenderingContext2D, relief: boolean) => void) { f(this.paint, false); f(this.relief, true); }
  /** Vẽ trong một hệ toạ độ dời, phóng, xoay. Nét gang giữ nguyên bề dày dù hình to nhỏ. */
  at(x: number, y: number, s: number, rot: number, fn: () => void, flip = false) { const k = this.k; this.both((c) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(flip ? -s : s, s); }); this.k = k * s; fn(); this.k = k; this.both((c) => c.restore()); }
  /** Chỉ vẽ bên trong một hình. */
  within(p: Path, fn: () => void) { this.both((c) => { c.save(); c.clip(path(p)); }); fn(); this.both((c) => c.restore()); }
  /** Mảng men màu, lõm xuống; `iron` thì là mảng gang phẳng. */
  fill(p: Path, color: string, z = 0.3, iron = false) { const q = path(p); this.paint.fillStyle = color; this.paint.fill(q); this.relief.fillStyle = `rgb(${Math.round(z * 255)},${iron ? 255 : 0},0)`; this.relief.fill(q); }
  /** Gân gang nổi. `w`: bề dày, 1 là nét thường. */
  line(p: Path, w = 1, z = 0.86) { this.stroke(p, IRON, w, z, true); }
  /** Nét men màu mảnh, không nổi. */
  vein(p: Path, color: string, w = 0.7, z = 0.42) { this.stroke(p, color, w, z, false); }
  private stroke(p: Path, color: string, w: number, z: number, iron: boolean) { const q = path(p), lw = (w * 0.0155) / this.k; this.paint.strokeStyle = color; this.paint.lineWidth = lw; this.paint.stroke(q); this.relief.strokeStyle = `rgb(${Math.round(z * 255)},${iron ? 255 : 0},0)`; this.relief.lineWidth = lw; this.relief.stroke(q); }
  /** Mảng men có viền gang: nét chính của cả bộ. */
  shape(p: Path, color: string, w = 1, z = 0.3) { this.fill(p, color, z); this.line(p, w); }
  /** Khối gồm nhiều hình tròn hợp lại thành một viền (tán cây, đám mây). */
  cloud(list: readonly (readonly [number, number, number])[], color: string, w = 1) { for (const [x, y, r] of list) this.line(circle(x, y, r), w * 2); for (const [x, y, r] of list) this.fill(circle(x, y, r), color); }
  /** Gộp nhiều hình thành một khối có chung đường viền. */
  merge(list: readonly Path[], color: string, w = 1, z = 0.3) { for (const q of list) this.line(q, w * 2); for (const q of list) this.fill(q, color, z); }
  dot(x: number, y: number, r: number, color: string, ring = 0, z = 0.45) { const c = circle(x, y, r); this.fill(c, color, z); if (ring) this.line(c, ring); }
  /** Chấm gang nổi. */
  stud(x: number, y: number, r: number, z = 0.92) { this.fill(circle(x, y, r), IRON, z, true); }
  /** Lặp quanh tâm. */
  around(n: number, fn: (i: number) => void, start = 0) { for (let i = 0; i < n; i++) this.at(0, 0, 1, start + (i * Math.PI * 2) / n, () => fn(i)); }
  /** Chữ nổi. */
  text(s: string, x: number, y: number, h: number, font: string, color = '#e8e2d2', iron = true) { this.both((c, relief) => { c.save(); c.translate(x, y); c.scale(h / 100, h / 100); c.font = font.replace('$', '100px'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = relief ? `rgb(235,${iron ? 255 : 0},0)` : color; c.fillText(s, 0, 6); c.restore(); }); }
  /** Chữ chạy theo vành. `mid`: góc giữa dòng chữ (0 là đỉnh), `under`: đọc từ dưới lên. */
  arc(s: string, r: number, h: number, mid: number, font: string, color?: string, under = false, gap = 1.06) { const n = [...s], step = (h * gap) / r; n.forEach((ch, i) => { const a = mid + (i - (n.length - 1) / 2) * step * (under ? -1 : 1); this.at(Math.sin(a) * r, -Math.cos(a) * r, 1, under ? a + Math.PI : a, () => this.text(ch, 0, 0, h, font, color)); }); }
}

export type Finish = 'enamel' | 'iron' | 'rubbing';
const grain = (() => { let g: Float32Array | null = null; return () => { if (g) return g; g = new Float32Array(128 * 128); let s = 7; for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; } return g; }; })();

/** Dựng nắp cống từ khuôn. Ngoài vành tròn là trong suốt. */
export function press(p: Plate, finish: Finish = 'enamel', ink?: string): HTMLCanvasElement { const g = pressing(p, finish, ink); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** Như `press`, nhưng nghỉ giữa chừng: trả lại lượt sau mỗi dải ảnh để game không khựng. */
export function* pressing(p: Plate, finish: Finish = 'enamel', ink = '#22304f'): Generator<void, HTMLCanvasElement> {
  const n = p.size, A = p.paint.getImageData(0, 0, n, n).data, B = p.relief.getImageData(0, 0, n, n).data, out = document.createElement('canvas'); out.width = out.height = n; const ctx = out.getContext('2d')!, img = ctx.createImageData(n, n), D = img.data, G = grain();
  // Vuốt nhẹ độ nổi để gờ có vát
  const H = new Float32Array(n * n), T = new Float32Array(n * n), M = new Float32Array(n * n), q = Math.max(1, Math.round(n / 420)); for (let i = 0; i < n * n; i++) { H[i] = B[i * 4] / 255; M[i] = B[i * 4 + 1] / 255; }
  for (let pass = 0; pass < q; pass++) { for (let y = 0; y < n; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; T[i] = (H[i - 1] + 2 * H[i] + H[i + 1]) / 4; } for (let y = 1; y < n - 1; y++) for (let x = 0; x < n; x++) { const i = y * n + x; H[i] = (T[i - n] + 2 * T[i] + T[i + n]) / 4; } yield; }
  const hex = (s: string) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16)), I = hex(ink), R = n / 2, off = Math.max(2, Math.round(n / 170)), kn = n / 95;
  for (let y = 0; y < n; y++) { if (y % 24 === 23) yield; for (let x = 0; x < n; x++) {
    const i = y * n + x, o = i * 4, r = Math.hypot(x + 0.5 - R, y + 0.5 - R); if (r > R) continue; const edge = Math.min(1, R - r), g = G[(y & 127) * 128 + (x & 127)], g2 = G[((y >> 2) & 127) * 128 + ((x >> 2) & 127)], h = H[i];
    if (finish === 'rubbing') { const lift = Math.max(0, Math.min(1, (h - 0.44) * 3.4)), t = Math.min(1, lift * (0.8 + 0.28 * g2) + (g > 0.93 ? 0.12 : 0) + (r > R * 0.985 ? -0.3 : 0)) * (0.86 + 0.14 * g); for (let k = 0; k < 3; k++) D[o + k] = [246, 239, 222][k] * (1 - t) + I[k] * t - 5 * g; D[o + 3] = 255 * edge; continue; }
    const xa = x > 0 ? i - 1 : i, xb = x < n - 1 ? i + 1 : i, ya = y > 0 ? i - n : i, yb = y < n - 1 ? i + n : i; let nx = (H[xa] - H[xb]) * kn, ny = (H[ya] - H[yb]) * kn, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const lit = -nx * 0.48 - ny * 0.6 + nz * 0.64, spec = Math.max(0, -nx * 0.27 - ny * 0.33 + nz * 0.905), m = M[i], sx = Math.max(0, x - off), sy = Math.max(0, y - off), shade = Math.max(0, H[sy * n + sx] - h - 0.12), bare = finish === 'iron' ? 1 : m;
    let cr = A[o], cg = A[o + 1], cb = A[o + 2]; if (finish === 'iron') { const lum = (cr * 0.3 + cg * 0.59 + cb * 0.11) / 255; const v = 58 + 16 * h + (m < 0.5 ? (lum - 0.5) * 12 : 0); cr = v; cg = v * 1.03; cb = v * 1.09; }
    const enamel = (0.62 + 0.56 * lit) * (0.965 + 0.05 * g2) * (1 - Math.min(0.42, shade * 1.1)) + 0, metal = (0.42 + 0.92 * lit) * (0.86 + 0.24 * g) * (0.92 + 0.14 * g2) * (0.8 + 0.42 * h), w = enamel * (1 - bare) + metal * bare, gl = Math.pow(spec, 40) * (70 * bare + 26 * (1 - bare)) * (bare ? 0.45 + h * 0.6 : 1);
    D[o] = cr * w + gl; D[o + 1] = cg * w + gl; D[o + 2] = cb * w + gl; D[o + 3] = 255 * edge;
  } }
  ctx.putImageData(img, 0, 0); return out;
}
