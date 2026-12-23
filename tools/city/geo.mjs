// Phép chiếu và ô lưới của thành phố Tokyo. Mọi script trong tools/city và game dùng chung một hệ trục:
// gốc (0, 0) là cột mốc 0 km 日本国道路元標 trên cầu Nihonbashi, +X = đông, +Z = nam (−Z = bắc), 1 đơn vị = 1 m, y = cao độ T.P.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../..');
/** Dữ liệu tải về, vài trăm MB. Không đưa vào git; xoá đi thì `fetch.mjs` tải lại. */
export const RAW = path.join(ROOT, '.check/tokyo-raw');
/** Dữ liệu đã nướng cho game, phát hành cùng trang web. */
export const DIST = path.join(ROOT, 'public/tokyo');

/** 日本国道路元標: tim cầu Nihonbashi. */
export const ORIGIN = { lat: 35.684068, lon: 139.774503 };
/** Khung bao 23 quận, nới ra vài trăm mét. */
export const BOUNDS = { lat0: 35.515, lat1: 35.822, lon0: 139.555, lon1: 139.925 };
/** 23 quận đặc biệt, theo mã hành chính 13101…13123. */
export const WARDS = '千代田区 中央区 港区 新宿区 文京区 台東区 墨田区 江東区 品川区 目黒区 大田区 世田谷区 渋谷区 中野区 杉並区 豊島区 北区 荒川区 板橋区 練馬区 足立区 葛飾区 江戸川区'.split(' ');
/** Cạnh một ô dữ liệu, mét. */
export const TILE = 1000;

// Gauss–Krüger (Mercator ngang) trên elipxoit GRS80, kinh tuyến giữa đi qua gốc: sai số tỉ lệ dưới 0,0005% trong cả 23 quận
const a = 6378137, f = 1 / 298.257222101, n = f / (2 - f), A = (a / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64);
const al = [n / 2 - (2 / 3) * n ** 2 + (5 / 16) * n ** 3, (13 / 48) * n ** 2 - (3 / 5) * n ** 3, (61 / 240) * n ** 3];
const be = [n / 2 - (2 / 3) * n ** 2 + (37 / 96) * n ** 3, (1 / 48) * n ** 2 + (1 / 15) * n ** 3, (17 / 480) * n ** 3];
const de = [2 * n - (2 / 3) * n ** 2 - 2 * n ** 3, (7 / 3) * n ** 2 - (8 / 5) * n ** 3, (56 / 15) * n ** 3];
const k2 = (2 * Math.sqrt(n)) / (1 + n), rad = Math.PI / 180;
const raw = (lat, lon) => {
  const p = lat * rad, l = (lon - ORIGIN.lon) * rad, t = Math.sinh(Math.atanh(Math.sin(p)) - k2 * Math.atanh(k2 * Math.sin(p)));
  const x = Math.atan2(t, Math.cos(l)), y = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let N = x, E = y; al.forEach((c, i) => { const j = 2 * (i + 1); N += c * Math.sin(j * x) * Math.cosh(j * y); E += c * Math.cos(j * x) * Math.sinh(j * y); });
  return [A * E, A * N];
};
const N0 = raw(ORIGIN.lat, ORIGIN.lon)[1];
/** Kinh vĩ độ → toạ độ cảnh [x, z]. */
export const project = (lat, lon) => { const [e, m] = raw(lat, lon); return [e, N0 - m]; };
/** Toạ độ cảnh → [vĩ độ, kinh độ]. */
export const unproject = (x, z) => {
  const xi = (N0 - z) / A, eta = x / A; let p = xi, q = eta;
  be.forEach((c, i) => { const j = 2 * (i + 1); p -= c * Math.sin(j * xi) * Math.cosh(j * eta); q -= c * Math.cos(j * xi) * Math.sinh(j * eta); });
  const s = Math.asin(Math.sin(p) / Math.cosh(q)); let lat = s; de.forEach((c, i) => { lat += c * Math.sin(2 * (i + 1) * s); });
  return [lat / rad, ORIGIN.lon + Math.atan2(Math.sinh(q), Math.cos(p)) / rad];
};

/** Ô bản đồ web chứa một điểm. */
export const slippy = (lat, lon, z) => { const m = 2 ** z, s = Math.sin(lat * rad); return [((lon + 180) / 360) * m, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * m]; };
export const unslippy = (x, y, z) => { const m = 2 ** z; return [Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / m))) / rad, (x / m) * 360 - 180]; };

export const inside = (g, x, z) => { let r = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) { const [ax, az] = g[i], [bx, bz] = g[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) r = !r; } return r; };
export const signed = (g) => { let s = 0; for (let i = 0, j = g.length - 1; i < g.length; j = i++) s += g[j][0] * g[i][1] - g[i][0] * g[j][1]; return s / 2; };
export const area = (g) => Math.abs(signed(g));
export const bounds = (g) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of g) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return { x0, x1, z0, z1 }; };
/** Khoảng cách từ điểm tới đoạn thẳng. */
export const toSegment = (x, z, a, b) => { const ux = b[0] - a[0], uz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1e-9))); return Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t); };
/** Bớt đỉnh thừa của đường gấp khúc (Douglas–Peucker), sai lệch không quá `tol` mét. */
export function simplify(p, tol, keep = null) {
  if (p.length < 3) return p;
  const on = new Uint8Array(p.length); on[0] = on[p.length - 1] = 1; if (keep) for (const i of keep) on[i] = 1;
  const go = (a, b) => { if (b - a < 2) return; let d = 0, k = -1; for (let i = a + 1; i < b; i++) { const q = toSegment(p[i][0], p[i][1], p[a], p[b]); if (q > d) { d = q; k = i; } } if (d > tol) { on[k] = 1; go(a, k); go(k, b); } };
  let last = 0; for (let i = 1; i < p.length; i++) if (on[i]) { go(last, i); last = i; }
  return p.filter((_, i) => on[i]);
}
/** Cắt đa giác theo khung chữ nhật (Sutherland–Hodgman). */
export function clipRing(g, x0, z0, x1, z1) {
  for (const [ax, v, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) {
    const out = []; for (let i = 0, j = g.length - 1; i < g.length; j = i++) { const a = g[j], b = g[i], da = (a[ax] - v) * s, db = (b[ax] - v) * s; if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (db >= 0) out.push(b); }
    g = out; if (g.length < 3) return [];
  }
  return g;
}
/** Cắt đường gấp khúc theo khung chữ nhật, trả về các đoạn còn lại. */
export function clipLine(p, x0, z0, x1, z1) {
  const out = []; let cur = null;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], dx = b[0] - a[0], dz = b[1] - a[1]; let t0 = 0, t1 = 1, ok = true;
    for (const [q, r] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dz, a[1] - z0], [dz, z1 - a[1]]]) { if (q === 0) { if (r < 0) ok = false; } else { const t = r / q; if (q < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); } }
    if (!ok || t0 > t1) { cur = null; continue; }
    const at = (t) => t === 0 ? a : t === 1 ? b : [a[0] + dx * t, a[1] + dz * t, ...(a.length > 2 ? [a[2] + (b[2] - a[2]) * t] : [])];
    if (!cur || t0 > 0) out.push(cur = [at(t0)]); cur.push(at(t1)); if (t1 < 1) cur = null;
  }
  return out.filter((l) => l.length > 1);
}
/** Hình chữ nhật nhỏ nhất bao một đa giác: { x, z, w, d, a }, `a` là hướng của cạnh w, radian. */
export function box(g) {
  const p = [...g].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q) => { const h = []; for (const c of q) { while (h.length > 1) { const [a, b] = [h[h.length - 2], h[h.length - 1]]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 0) h.pop(); else break; } h.push(c); } h.pop(); return h; };
  const h = [...half(p), ...half(p.reverse())]; let best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue; const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of h) { const u = x * ux + z * uz, v = -x * uz + z * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const s = (u1 - u0) * (v1 - v0); if (!best || s < best.s) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { s, x: u * ux - v * uz, z: u * uz + v * ux, w: u1 - u0, d: v1 - v0, a: Math.atan2(uz, ux) }; }
  }
  return best;
}
