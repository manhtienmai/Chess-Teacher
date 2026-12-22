import type { XZ } from '../../../core/path';
import { type Rect } from './layout';

/** Lưới ô vuông trên mặt đất: tô đa giác, vạch đường, rồi hỏi một điểm có gì. Nhanh hơn nhiều so với xét từng đa giác mỗi lần hỏi. */
export class Raster {
  readonly nx: number; readonly nz: number; readonly cells: Uint8Array;
  constructor(readonly box: Rect, readonly step = 1) { this.nx = Math.ceil((box.x1 - box.x0) / step); this.nz = Math.ceil((box.z1 - box.z0) / step); this.cells = new Uint8Array(this.nx * this.nz); }
  at(x: number, z: number) { const i = Math.floor((x - this.box.x0) / this.step), j = Math.floor((z - this.box.z0) / this.step); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? 0 : this.cells[j * this.nx + i]; }
  private put(k: number, v: number, or: boolean) { this.cells[k] = or ? this.cells[k] | v : v; }
  fill(g: readonly XZ[], v: number, or = false) {
    let lo = 1e9, hi = -1e9; for (const p of g) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    const { x0, z0 } = this.box, s = this.step, cut: number[] = [];
    for (let j = Math.max(0, Math.floor((lo - z0) / s)); j <= Math.min(this.nz - 1, Math.floor((hi - z0) / s)); j++) {
      const z = z0 + (j + 0.5) * s; cut.length = 0;
      for (let a = 0, b = g.length - 1; a < g.length; b = a++) if (g[a][1] > z !== g[b][1] > z) cut.push(g[a][0] + ((z - g[a][1]) / (g[b][1] - g[a][1])) * (g[b][0] - g[a][0]));
      cut.sort((p, q) => p - q);
      for (let c = 0; c + 1 < cut.length; c += 2) for (let i = Math.max(0, Math.ceil((cut[c] - x0) / s - 0.5)); i <= Math.min(this.nx - 1, Math.floor((cut[c + 1] - x0) / s - 0.5)); i++) this.put(j * this.nx + i, v, or);
    }
    return this;
  }
  stroke(pts: readonly XZ[], half: number, v: number, or = false) {
    for (let i = 0; i < pts.length - 1 || i === 0; i++) { const a = pts[i], b = pts[i + 1] ?? a, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / Math.max(this.step, half * 0.6))); for (let k = 0; k <= n; k++) this.dot(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, half, v, or); }
    return this;
  }
  dot(x: number, z: number, r: number, v: number, or = false) {
    const { x0, z0 } = this.box, s = this.step, R = r + s * 0.3, i0 = Math.max(0, Math.floor((x - r - x0) / s)), i1 = Math.min(this.nx - 1, Math.floor((x + r - x0) / s)), C = this.cells;
    for (let j = Math.max(0, Math.floor((z - r - z0) / s)); j <= Math.min(this.nz - 1, Math.floor((z + r - z0) / s)); j++) {
      const dz = z0 + (j + 0.5) * s - z, w = R * R - dz * dz; if (w < 0) continue; const h = Math.sqrt(w); // nửa dây cung của hàng này
      const a = Math.max(i0, Math.ceil((x - h - x0) / s - 0.5)), b = Math.min(i1, Math.floor((x + h - x0) / s - 0.5)), k = j * this.nx;
      if (or) for (let i = a; i <= b; i++) C[k + i] |= v; else if (b >= a) C.fill(v, k + a, k + b + 1);
    }
    return this;
  }
}
