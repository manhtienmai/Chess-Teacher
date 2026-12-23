import type { Ring } from './format';

/** Lưới điểm: `n` điểm mỗi cạnh, mỗi điểm `q` mét, bắt đầu từ toạ độ `o` của ô. */
export interface Grid { n: number; q: number; o: number }
/** Phần thừa quanh ô (mét) để nét ở mép ô liền với ô bên cạnh. */
export const PAD = 12;

/** Tô một hình (chẵn–lẻ, gồm cả lỗ), gọi `set` cho từng điểm nằm trong. `dx`, `dz`: dời hình trước khi tô. */
export function fill(rings: readonly Ring[], g: Grid, set: (i: number) => void, dx = 0, dz = 0) {
  const { n, q, o } = g; let a = Infinity, b = -Infinity;
  for (const r of rings) for (let i = 1; i < r.length; i += 2) { if (r[i] < a) a = r[i]; if (r[i] > b) b = r[i]; }
  const j0 = Math.max(0, Math.floor((a + dz - o) / q)), j1 = Math.min(n - 1, Math.ceil((b + dz - o) / q)); if (j1 < j0) return;
  const X: number[][] = []; for (let j = j0; j <= j1; j++) X.push([]);
  for (const r of rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) {
    let ax = r[k] + dx, az = r[k + 1] + dz, bx = r[i] + dx, bz = r[i + 1] + dz; if (az === bz) continue; if (az > bz) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; }
    const s = (bx - ax) / (bz - az); for (let j = Math.max(j0, Math.ceil((az - o) / q - 0.5)); j <= j1; j++) { const z = o + (j + 0.5) * q; if (z >= bz) break; X[j - j0].push(ax + (z - az) * s); }
  }
  for (let j = j0; j <= j1; j++) { const x = X[j - j0].sort((u, v) => u - v); for (let i = 0; i + 1 < x.length; i += 2) { const i1 = Math.min(n - 1, Math.floor((x[i + 1] - o) / q - 0.5)); for (let k = Math.max(0, Math.ceil((x[i] - o) / q - 0.5)); k <= i1; k++) set(j * n + k); } }
}

/** Khoảng cách tới đoạn thẳng trừ `half`, giữ giá trị nhỏ nhất vào `F`. Chỉ xét trong tầm `R`. */
export function stroke(F: Float32Array, g: Grid, ax: number, az: number, bx: number, bz: number, half: number, R: number) {
  const { n, q, o } = g, m = half + R, dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9;
  const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - m - o) / q)), i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + m - o) / q)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - m - o) / q)), j1 = Math.min(n - 1, Math.ceil((Math.max(az, bz) + m - o) / q));
  for (let j = j0; j <= j1; j++) { const z = o + (j + 0.5) * q - az; for (let i = i0; i <= i1; i++) { const x = o + (i + 0.5) * q - ax; let t = (x * dx + z * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = x - dx * t, v = z - dz * t, d = Math.sqrt(u * u + v * v) - half, k = j * n + i; if (d < F[k]) F[k] = d; } }
}

/** Đoạn nào của các đường viền là ranh giới thật giữa trong và ngoài. Đường nối giữa hai mảnh cùng loại (mép ô dữ liệu, hai đa giác chồng nhau) thì bỏ. */
export function borders(shapes: readonly { rings: Ring[] }[], inside: Uint8Array, g: Grid, max: number, out: (ax: number, az: number, bx: number, bz: number, /** 1: phần trong nằm bên trái hướng đi. */ side: number, shape: number) => void) {
  const { n, q, o } = g, at = (x: number, z: number) => { const i = Math.floor((x - o) / q), j = Math.floor((z - o) / q); return i < 0 || j < 0 || i >= n || j >= n ? -1 : inside[j * n + i]; };
  shapes.forEach((s, id) => { for (const r of s.rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) {
    const dx = r[i] - r[k], dz = r[i + 1] - r[k + 1], l = Math.hypot(dx, dz); if (l < 1e-3) continue; const m = Math.ceil(l / max), nx = (-dz / l) * q * 1.3, nz = (dx / l) * q * 1.3;
    for (let c = 0; c < m; c++) { const t = (c + 0.5) / m, x = r[k] + dx * t, z = r[k + 1] + dz * t, a = at(x + nx, z + nz), b = at(x - nx, z - nz); if (a < 0 || b < 0 || !a === !b) continue; out(r[k] + (dx * c) / m, r[k + 1] + (dz * c) / m, r[k] + (dx * (c + 1)) / m, r[k + 1] + (dz * (c + 1)) / m, a ? 1 : 0, id); }
  } });
}

/** Bóng nắng: với mỗi điểm, độ cao mà dưới đó bị nhà phía mặt trời che. Quét một lượt theo hướng nắng nên chi phí không phụ thuộc chiều dài bóng. */
export function sweep(top: Float32Array, n: number, q: number, dir: readonly [number, number, number], out: Float32Array) {
  const h = Math.hypot(dir[0], dir[2]) || 1e-3, lx = dir[0] / h, lz = dir[2] / h, tan = dir[1] / h, wide = Math.abs(lx) >= Math.abs(lz), s = Math.sign(wide ? lx : lz) || 1, off = wide ? lz / Math.abs(lx) : lx / Math.abs(lz), drop = tan * q * Math.hypot(1, off), f0 = Math.floor(off), f = off - f0, at = (a: number, b: number) => (wide ? b * n + a : a * n + b);
  out.fill(-1e4); const first = s > 0 ? n - 2 : 1;
  for (let a = first; a >= 0 && a < n; a -= s) for (let b = 0; b < n; b++) {
    const u = Math.min(n - 1, Math.max(0, b + f0)), v = Math.min(n - 1, Math.max(0, b + f0 + 1)), p = at(a + s, u), r = at(a + s, v), P = Math.max(top[p], out[p]), Q = Math.max(top[r], out[r]);
    out[at(a, b)] = (P < -999 || Q < -999 ? Math.max(P, Q) - (f > 0.5 === (P < Q) ? 0 : 1.5) : P * (1 - f) + Q * f) - drop;
  }
}
