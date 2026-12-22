import { clamp } from './math';

/** Hình học phẳng trên mặt đất (x, z): đường gấp khúc và đa giác. */
export type XZ = [number, number];

/** Điểm gần nhất trên đường gấp khúc: khoảng cách `d`, quãng đường `s` từ đầu đường, `side` dương là bên phải khi đi xuôi. */
export function along(pts: readonly XZ[], x: number, z: number): { d: number; s: number; side: number } {
  let d = Infinity, s = 0, side = 0, run = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], ax = a[0], az = a[1], ux = b[0] - ax, uz = b[1] - az, l = Math.sqrt(ux * ux + uz * uz) || 1e-6, t = clamp(((x - ax) * ux + (z - az) * uz) / (l * l), 0, 1), px = x - ax - ux * t, pz = z - az - uz * t, q = Math.sqrt(px * px + pz * pz);
    if (q < d) { d = q; s = run + l * t; side = Math.sign(ux * pz - uz * px); }
    run += l;
  }
  return { d, s, side };
}
export const lengthOf = (pts: readonly XZ[]) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
/** Rải điểm cách đều chừng `step` mét, giữ nguyên hai đầu và mọi góc ngoặt. */
export function resample(pts: readonly XZ[], step: number): XZ[] {
  const out: XZ[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  return out;
}
/** Vị trí và hướng đi (vectơ đơn vị) sau `s` mét. */
export function pointAt(pts: readonly XZ[], s: number): { x: number; z: number; dx: number; dz: number } {
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], ux = pts[i][0] - ax, uz = pts[i][1] - az, l = Math.hypot(ux, uz) || 1e-6;
    if (run + l >= s || i === pts.length - 1) { const t = (s - run) / l; return { x: ax + ux * t, z: az + uz * t, dx: ux / l, dz: uz / l }; }
    run += l;
  }
  return { x: pts[0][0], z: pts[0][1], dx: 1, dz: 0 };
}
/** Đoạn từ mét `a` tới mét `b`, giữ các góc ngoặt ở giữa. */
export function slice(pts: readonly XZ[], a: number, b: number): XZ[] {
  const p = pointAt(pts, a), q = pointAt(pts, b), out: XZ[] = [[p.x, p.z]]; let run = 0;
  for (let i = 1; i < pts.length - 1; i++) { run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (run > a + 1e-3 && run < b - 1e-3) out.push(pts[i]); }
  out.push([q.x, q.z]); return out;
}
/** Vectơ sang phải tại từng đỉnh, đã bù ở góc ngoặt để dải song song giữ nguyên bề rộng. */
export function rights(pts: readonly XZ[], closed = false): XZ[] {
  const n = pts.length, dir = (i: number): XZ => { const a = pts[(i + n) % n], b = pts[(i + 1 + n) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  return pts.map((_, i) => {
    const p = i || closed ? dir(i - 1) : dir(0), q = i < n - 1 || closed ? dir(i) : dir(n - 2), mx = p[0] + q[0], mz = p[1] + q[1], k = Math.max(0.5, (mx * mx + mz * mz) / 2);
    return [mx / k, mz / k];
  });
}
/** Đường song song cách `d` mét về bên phải (âm: bên trái). */
export const offset = (pts: readonly XZ[], d: number, closed = false): XZ[] => rights(pts, closed).map(([nx, nz], i) => [pts[i][0] + nx * d, pts[i][1] + nz * d]);
export function inside(g: readonly XZ[], x: number, z: number): boolean {
  let r = false;
  for (let i = 0, j = g.length - 1; i < g.length; j = i++) { const a = g[i], b = g[j], az = a[1], bz = b[1]; if (az > z !== bz > z && x < ((b[0] - a[0]) * (z - az)) / (bz - az) + a[0]) r = !r; }
  return r;
}
export const area = (g: readonly XZ[]) => { let s = 0; for (let i = 0, j = g.length - 1; i < g.length; j = i++) s += g[j][0] * g[i][1] - g[i][0] * g[j][1]; return s / 2; };
/** Giữ `to` ở trong đa giác, cách mép ít nhất `pad`: đi chéo vào mép thì trượt dọc theo mép. `from` phải đang ở trong. */
export function hold(poly: readonly XZ[], from: { x: number; z: number }, to: { x: number; z: number }, pad: number) {
  for (let pass = 0; pass < 3; pass++) {
    let d = Infinity, px = 0, pz = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, az] = poly[j], ux = poly[i][0] - ax, uz = poly[i][1] - az, t = clamp(((to.x - ax) * ux + (to.z - az) * uz) / (ux * ux + uz * uz || 1e-6), 0, 1), qx = ax + ux * t, qz = az + uz * t, q = Math.hypot(to.x - qx, to.z - qz);
      if (q < d) { d = q; px = qx; pz = qz; }
    }
    const inn = inside(poly, to.x, to.z); if (inn && d >= pad - 1e-6) return;
    const k = d < 1e-6 ? 0 : (inn ? pad : -pad) / d; if (!k) break;
    to.x = px + (to.x - px) * k; to.z = pz + (to.z - pz) * k;
  }
  if (!inside(poly, to.x, to.z)) { to.x = from.x; to.z = from.z; }
}
