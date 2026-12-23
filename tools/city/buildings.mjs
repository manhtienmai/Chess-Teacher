// node tools/city/buildings.mjs   Gộp nhà của 23 quận (PLATEAU 2020: móng và chiều cao đo từ trên không) vào `.check/tokyo-raw/buildings.bin` cho bake.mjs.
// Nhà gần vuông vức ghi thành hình chữ nhật xoay; nhà chữ L, nhà cong giữ nguyên đa giác. Bên ngoài 23 quận (Kawasaki, Ichikawa…) lấy nhà của OSM để rìa thành phố không trống trơn.
import fs from 'node:fs';
import path from 'node:path';
import { layer } from './mvt.mjs';
import { RAW, WARDS, area, bounds, box, clipRing, inside, project, simplify, unslippy } from './geo.mjs';

export const FILE = path.join(RAW, 'buildings.bin');
/** Đọc lại tệp đã gộp: duyệt từng nhà { x, z, w, d, a, h, seed } hoặc { rings, h, seed }. */
export function* buildings() {
  const b = fs.readFileSync(FILE); let p = 0; const f = () => { const v = b.readFloatLE(p); p += 4; return v; };
  while (p < b.length) { const n = b[p++], seed = b[p++], h = f(); if (!n) yield { x: f(), z: f(), w: f(), d: f(), a: f(), h, seed }; else { const rings = []; for (let i = 0; i < n; i++) { const m = b.readUInt16LE(p), g = []; p += 2; for (let k = 0; k < m; k++) g.push([f(), f()]); rings.push(g); } yield { rings, h, seed }; } }
}

/** Phép chiếu một ô bản đồ: nội suy từ lưới 5×5 điểm chiếu đúng, sai dưới 1 mm và nhanh hơn nhiều. */
export function mapper(x, y, z, extent) {
  const N = 4, P = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) P.push(project(...unslippy(x + i / N, y + j / N, z)));
  return ([u, v]) => { const a = (u / extent) * N, b = (v / extent) * N, i = Math.min(N - 1, Math.max(0, Math.floor(a))), j = Math.min(N - 1, Math.max(0, Math.floor(b))), s = a - i, t = b - j, q = (k) => (P[j * (N + 1) + i][k] * (1 - s) + P[j * (N + 1) + i + 1][k] * s) * (1 - t) + (P[(j + 1) * (N + 1) + i][k] * (1 - s) + P[(j + 1) * (N + 1) + i + 1][k] * s) * t; return [q(0), q(1)]; };
}
export const wardRings = () => WARDS.map((w) => { const g = JSON.parse(fs.readFileSync(path.join(RAW, 'ward', `${w}.json`), 'utf8')).geojson, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; return { ja: w, rings: polys.map((p) => p[0].map(([lon, lat]) => project(lat, lon))) }; });

if (process.argv[1]?.endsWith('buildings.mjs')) {
  const parts = [], stat = { rect: 0, poly: 0, small: 0, cut: 0, osm: 0, holes: 0 }; let buf = Buffer.alloc(1 << 22), n = 0;
  const room = (k) => { if (n + k > buf.length) { parts.push(buf.subarray(0, n)); buf = Buffer.alloc(1 << 22); n = 0; } }, f = (v) => { buf.writeFloatLE(v, n); n += 4; };
  const close = (g, tol) => { let k = 0, d = -1; for (let i = 1; i < g.length; i++) { const q = Math.hypot(g[i][0] - g[0][0], g[i][1] - g[0][1]); if (q > d) { d = q; k = i; } } const s = simplify([...g, g[0]], tol, [k]); s.pop(); return s; };
  const put = (rings, h, id) => {
    let g = close(rings[0], 0.35); const S = area(g); if (S < 9 || g.length < 3) { stat.small++; return; }
    let s = 7; for (const c of String(id)) s = (s * 31 + c.charCodeAt(0)) & 0xffff; const o = box(g); if (!o) return; const r = S / o.s, holes = rings.slice(1).filter((q) => q.length > 2 && area(q) > 60).map((q) => close(q, 0.6));
    if (!holes.length && (r > 0.87 || (S < 45 && r > 0.72))) { const k = Math.sqrt(Math.min(1, r * 1.03)); room(32); buf[n++] = 0; buf[n++] = s & 255; f(h); f(o.x); f(o.z); f(o.w * k); f(o.d * k); f(o.a); stat.rect++; return; }
    for (let t = 0.5; g.length > 44 && t < 6; t *= 1.4) g = close(rings[0], t); const all = [g, ...holes]; room(6 + all.reduce((q, v) => q + 2 + v.length * 8, 0)); if (holes.length) stat.holes++;
    buf[n++] = all.length; buf[n++] = s & 255; f(h); for (const v of all) { buf.writeUInt16LE(v.length, n); n += 2; for (const [x, z] of v) { f(x); f(z); } } stat.poly++;
  };
  const dir = path.join(RAW, 'plateau'), whole = new Set(), broken = new Map(); let k = 0;
  for (const name of fs.readdirSync(dir)) {
    const [tx, ty] = name.split('.')[0].split('-').map(Number), { extent: E, features } = layer(fs.readFileSync(path.join(dir, name)), 'bldg'); if (!features.length) continue; const at = mapper(tx, ty, 16, E);
    let lo = 0, hi = E; for (const q of features) for (const [x, y] of q.rings[0]) { lo = Math.min(lo, x, y); hi = Math.max(hi, x, y); } // mép vùng đệm: nhà chạm mép này là nhà bị cắt
    for (const q of features) {
      const id = q.tags['建物ID'], h = q.tags.measuredHeight; if (!(h > 1.8) || q.type !== 3) continue; const b = bounds(q.rings[0]), cut = b.x0 <= lo || b.z0 <= lo || b.x1 >= hi || b.z1 >= hi, edge = b.x0 < 0 || b.z0 < 0 || b.x1 > E || b.z1 > E;
      if (cut) { const g = clipRing(q.rings[0], 0, 0, E, E); if (g.length > 2) (broken.get(id) ?? broken.set(id, []).get(id)).push([g.map(at), h]); continue; }
      if (edge) whole.add(id); const cx = (b.x0 + b.x1) / 2, cy = (b.z0 + b.z1) / 2; if (cx < 0 || cy < 0 || cx >= E || cy >= E) continue; put(q.rings.map((g) => g.map(at)), h, id);
    }
    if (++k % 400 === 0) console.log(k, JSON.stringify(stat));
  }
  for (const [id, list] of broken) if (!whole.has(id)) for (const [g, h] of list) { put([g], h, id); stat.cut++; }
  // Ngoài 23 quận
  const wards = wardRings(), wb = wards.map((w) => w.rings.map(bounds)), near = (x, z, m) => wards.some((w, i) => w.rings.some((g, j) => { const b = wb[i][j]; return x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m && (inside(g, x, z) || (m > 0 && g.some((p) => Math.abs(p[0] - x) < m && Math.abs(p[1] - z) < m))); }));
  for (const name of fs.readdirSync(path.join(RAW, 'osm')).filter((q) => q.endsWith('.pbf'))) {
    const [tx, ty] = name.split('.')[0].split('-').map(Number), { extent: E, features } = layer(fs.readFileSync(path.join(RAW, 'osm', name)), 'building'), at = mapper(tx, ty, 14, E);
    for (const q of features) if (q.type === 3 && !q.tags.hide_3d) for (const r of q.rings) { const b = bounds(r), cx = (b.x0 + b.x1) / 2, cy = (b.z0 + b.z1) / 2; if (cx < 0 || cy < 0 || cx >= E || cy >= E) continue; const c = at([cx, cy]); if (near(c[0], c[1], 0) || !near(c[0], c[1], 1100)) continue; const g = r.map(at), S = area(g); if (S < 25 || S > 60000) continue; const h0 = q.tags.render_height, h = h0 > 5 ? h0 : S > 900 ? 11 : S > 300 ? 13 : 7 + ((cx * 7) % 10) / 6; put([g], h, `${tx}${r[0]}${r[1]}`); stat.osm++; }
  }
  parts.push(buf.subarray(0, n)); fs.writeFileSync(FILE, Buffer.concat(parts)); console.log('xong', JSON.stringify(stat), (fs.statSync(FILE).size / 1e6).toFixed(1), 'MB');
}
