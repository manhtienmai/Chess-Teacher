import { TILE } from './format';
import type { Stream } from './stream';

const PAD = 420, MOST = 2900;
type P = { x: number; z: number };

type T = NonNullable<ReturnType<Stream['at']>>;

/** Bản đồ lối đi chia ô vuông cạnh `q` mét, góc trên trái ở (x0, z0): mỗi ô có giá đi qua, 0 là không qua được. */
class Net {
  private price: Float32Array; span: Uint8Array;
  constructor(private s: Stream, private x0: number, private z0: number, readonly w: number, readonly h: number, private q: number) {
    this.price = new Float32Array(w * h).fill(-1); this.span = new Uint8Array(w * h);
    // Đánh dấu cầu trước: ô có cầu thì qua được nước
    const mark = (ax: number, az: number, bx: number, bz: number) => { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3)); for (let i = 0; i <= n; i++) { const a = Math.floor((ax + ((bx - ax) * i) / n - x0) / q), b = Math.floor((az + ((bz - az) * i) / n - z0) / q); if (a >= 0 && b >= 0 && a < w && b < h) this.span[b * w + a] = 1; } };
    for (const [ax, az, bx, bz] of s.paths) mark(ax, az, bx, bz);
    for (const t of s.tiles.values()) { const ox = t.p.i * TILE, oz = t.p.j * TILE, v = t.p.spans; if (ox > x0 + w * q || oz > z0 + h * q || ox + TILE < x0 || oz + TILE < z0) continue; for (let k = 0; k < v.length; k += 5) mark(ox + v[k], oz + v[k + 1], ox + v[k + 2], oz + v[k + 3]); }
  }
  id(x: number, z: number) { return Math.floor((z - this.z0) / this.q) * this.w + Math.floor((x - this.x0) / this.q); }
  x(c: number) { return this.x0 + ((c % this.w) + 0.5) * this.q; }
  z(c: number) { return this.z0 + (Math.floor(c / this.w) + 0.5) * this.q; }
  /** Coi như đi được, dù bản đồ nói sao: chỗ đang đứng và nơi cần đến. */
  allow(c: number) { this.price[c] = Math.max(1, this.price[c]); }
  cost(c: number) {
    let v = this.price[c]; if (v >= 0) return v; const x = this.x(c), z = this.z(c), t = this.s.at(x, z); if (!t) return (this.price[c] = 1.5); // ô chưa tải xong: cứ coi là qua được, tới gần sẽ dò lại
    const a = x - t.p.i * TILE, b = z - t.p.j * TILE, paved = Math.min(t.field(a, b, 0), t.field(a, b, 1)); v = this.span[c] ? 1 : t.field(a, b, 2) < 0.4 || t.tall(a, b) > 0 ? 0 : (paved < 0 ? 1 : paved < 3.2 ? 1.25 : t.field(a, b, 3) < 0 ? 2 : 4) * (tight(t, a, b) ? 2.2 : 1); return (this.price[c] = v);
  }
  /** Giữa hai ô kề nhau có nhà chắn không. */
  wall(a: number, b: number) { const n = this.q > 3 ? 3 : 2, ax = this.x(a), az = this.z(a), dx = this.x(b) - ax, dz = this.z(b) - az; for (let k = 1; k < n; k++) { const x = ax + (dx * k) / n, z = az + (dz * k) / n, t = this.s.at(x, z); if (t && t.tall(x - t.p.i * TILE, z - t.p.j * TILE) > 0) return true; } return false; }
  /** Các ô kề một ô mà bước sang được. */
  each(c: number, f: (n: number, price: number, slant: boolean) => void) { const i = c % this.w, j = Math.floor(c / this.w); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= this.w || j + b >= this.h) continue; const n = c + b * this.w + a, p = this.cost(n); if (p && (this.span[n] || !this.wall(c, n))) f(n, p, !!(a && b)); } }
}
const tight = (t: T, u: number, v: number) => t.tall(u + 1.1, v) > 0 || t.tall(u - 1.1, v) > 0 || t.tall(u, v + 1.1) > 0 || t.tall(u, v - 1.1) > 0;

/**
 * Lối đi bộ dọc phố giữa hai điểm, dò trên bản đồ đường, sông, cầu của các ô đang có.
 * null nếu quá xa (nên đi tàu) hoặc không có lối.
 */
export function route(s: Stream, from: P, to: P): [number, number][] | null {
  const all = Math.hypot(to.x - from.x, to.z - from.z); if (all > MOST) return null;
  /** Cạnh một ô dò, mét: đủ nhỏ để không bỏ sót ngõ hẹp, xa thì to dần cho nhanh. */
  const Q = all < 900 ? 3 : all < 1800 ? 4 : 6, w = Math.ceil((Math.abs(to.x - from.x) + PAD * 2) / Q), h = Math.ceil((Math.abs(to.z - from.z) + PAD * 2) / Q), net = new Net(s, Math.min(from.x, to.x) - PAD, Math.min(from.z, to.z) - PAD, w, h, Q);
  const A = net.id(from.x, from.z), B = net.id(to.x, to.z), bx = B % w, bz = Math.floor(B / w), g = new Float32Array(w * h).fill(Infinity), back = new Int32Array(w * h).fill(-1), done = new Uint8Array(w * h);
  // Hàng đợi theo nấc chi phí: thêm và lấy đều rẻ, sai lệch dưới một nấc
  const bins: number[][] = [], put = (c: number, f: number) => { (bins[Math.floor(f)] ??= []).push(c); }, far = (c: number) => { const dx = Math.abs((c % w) - bx), dz = Math.abs(Math.floor(c / w) - bz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  net.allow(A); net.allow(B); g[A] = 0; put(A, far(A));
  for (let f = 0; f < bins.length; f++) { const bin = bins[f]; if (!bin) continue; for (let k = 0; k < bin.length; k++) {
    const c = bin[k]; if (done[c]) continue; done[c] = 1;
    if (c === B) { const out: [number, number][] = [[to.x, to.z]]; for (let q = back[c]; q >= 0 && q !== A; q = back[q]) out.push(centre(s, net.x(q), net.z(q))); out.push([from.x, from.z]); return out.reverse(); }
    net.each(c, (n, p, slant) => { if (done[n]) return; const e = g[c] + p * (slant ? 1.414 : 1); if (e < g[n]) { g[n] = e; back[n] = c; put(n, Math.max(f, e + far(n))); } });
  } }
  return null;
}
/** Trả về hàm hỏi: từ một điểm quanh (x, z) có đi bộ ra xa `far` mét được không, hay đang ở trong một khoảng kín giữa các toà nhà. */
export function roamer(s: Stream, x: number, z: number, far: number) {
  const Q = 3, n = Math.ceil((far * 2 + 260) / Q), net = new Net(s, x - (n * Q) / 2, z - (n * Q) / 2, n, n, Q), known = new Int8Array(n * n);
  return (u: number, w: number) => {
    const a = net.id(u, w), seen = [a], q = [a], here = new Set(q); let ok = false; if (a < 0 || a >= n * n) return true;
    while (q.length && !ok) { const c = q.pop()!; if (known[c]) { ok = known[c] > 0; break; } if (Math.hypot(net.x(c) - u, net.z(c) - w) > far) { ok = true; break; } net.each(c, (k) => { if (here.has(k)) return; here.add(k); seen.push(k); q.push(k); }); }
    for (const c of seen) known[c] = ok ? 1 : -1; return ok;
  };
}
/** Kéo một điểm về phía giữa đường gần đó, để lối đi không cọ vào nhà. */
function centre(s: Stream, x: number, z: number): [number, number] {
  for (let k = 0; k < 2; k++) {
    const t = s.at(x, z); if (!t) break; const u = x - t.p.i * TILE, v = z - t.p.j * TILE, f = (a: number, b: number) => Math.min(t.field(u + a, v + b, 0), t.field(u + a, v + b, 1) + 0.8); if (f(0, 0) < -1.4) break;
    const dx = f(-1.6, 0) - f(1.6, 0), dz = f(0, -1.6) - f(0, 1.6), l = Math.hypot(dx, dz); if (l < 0.05) break; const a = dx / l, b = dz / l; if (t.tall(u + a * 0.7, v + b * 0.7) > 0 || t.tall(u + a * 1.9, v + b * 1.9) > 0) break; x += a * 1.2; z += b * 1.2;
  } return [x, z];
}
