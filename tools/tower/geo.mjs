// Hệ trục của vùng Shiba: gốc ở tâm Tháp Tokyo, +Z = phương vị 34°, +X = 304°, y = mực nước biển − 3 m.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { HERE } from './lib.mjs';

export const SOURCE = path.join(HERE, 'source'), LAT0 = 35.65858, LON0 = 139.74543, SEA = 3;
const rad = Math.PI / 180, MX = Math.cos(LAT0 * rad) * 111319.49, MY = 110940, S34 = Math.sin(34 * rad), C34 = Math.cos(34 * rad), S304 = Math.sin(304 * rad), C304 = Math.cos(304 * rad);
export const gunzip = (f) => zlib.gunzipSync(fs.readFileSync(path.join(SOURCE, f)));
/** Mét về phía đông, bắc → (x, z). */
export const scene = (e, n) => [e * S304 + n * C304, e * S34 + n * C34];
export const project = (lat, lon) => scene((lon - LON0) * MX, (lat - LAT0) * MY);
export const unproject = (x, z) => [LAT0 + (x * C304 + z * C34) / MY, LON0 + (x * S304 + z * S34) / MX];

export const inside = (g, x, z) => { let r = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) { const [ax, az] = g[i], [bx, bz] = g[j]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) r = !r; } return r; };
export const bounds = (g) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of g) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, x1, z0, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2 }; };
export const area = (g) => { let s = 0; for (let i = 0, j = g.length - 1; i < g.length; j = i++) s += g[j][0] * g[i][1] - g[i][0] * g[j][1]; return s / 2; };

/** Mọi đối tượng OSM kèm toạ độ trong game. Quan hệ nhiều phần được nối các đoạn viền ngoài lại thành vòng kín. */
export function osm() {
  const raw = JSON.parse(gunzip('osm-area.json.gz')).elements, pts = (g) => (g ?? []).filter(Boolean).map((p) => project(p.lat, p.lon));
  const rings = (parts) => { const open = parts.map((p) => [...p]), out = []; const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
    while (open.length) { let r = open.shift(); for (let hit = true; hit && !same(r[0], r[r.length - 1]);) { hit = false; for (let i = 0; i < open.length; i++) { const q = open[i], e = r[r.length - 1]; if (same(q[0], e)) r = r.concat(q.slice(1)); else if (same(q[q.length - 1], e)) r = r.concat([...q].reverse().slice(1)); else continue; open.splice(i, 1); hit = true; break; } } out.push(r); } return out; };
  return raw.map((e) => {
    const tags = e.tags ?? {}, o = { type: e.type, id: e.id, tags };
    if (e.type === 'node') return { ...o, pts: [project(e.lat, e.lon)] };
    if (e.type === 'way') return { ...o, pts: pts(e.geometry) };
    const of = (role) => rings(e.members.filter((m) => m.type === 'way' && m.role === role && m.geometry).map((m) => pts(m.geometry)));
    return { ...o, outer: of('outer'), inner: of('inner'), pts: of('outer')[0] ?? [] };
  });
}

/** Địa hình GSI DEM5A (lưới khoảng 5 m), nội suy song tuyến tính. Trả về y của game, hoặc null ngoài vùng có số đo. */
export function terrain() {
  const T = new Map(); for (const f of fs.readdirSync(SOURCE)) { const m = /^dem5a-(\d+)-(\d+)\.txt\.gz$/.exec(f); if (m) T.set(`${m[1]},${m[2]}`, gunzip(f).toString().trim().split(/\r?\n/).map((l) => l.split(',').map((v) => (v === 'e' ? null : +v)))); }
  const n = 2 ** 15, raw = (i, j) => T.get(`${Math.floor(i / 256)},${Math.floor(j / 256)}`)?.[j % 256]?.[i % 256] ?? null;
  return (x, z) => {
    const [lat, lon] = unproject(x, z), X = ((lon + 180) / 360) * n * 256 - 0.5, Y = ((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2) * n * 256 - 0.5, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j;
    let s = 0, w = 0; for (const [a, b, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) { const h = raw(i + a, j + b); if (h !== null) { s += h * k; w += k; } }
    return w > 0.01 ? s / w - SEA : null;
  };
}
