// node tools/city/bake.mjs   Nướng dữ liệu mở của 23 quận thành các ô 1 km trong public/tokyo/ cho vùng `tokyo` của game.
// Cần chạy trước: fetch.mjs (tải), buildings.mjs (gộp nhà). Định dạng tệp: docs/specs/thanh-pho-tokyo.md, bộ đọc: src/world/regions/tokyo/format.ts.
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync, gzipSync } from 'node:zlib';
import { DIST, HERE, RAW, TILE, WARDS, area, bounds, box, clipLine, clipRing, inside, project, signed, simplify, slippy, toSegment, unproject } from './geo.mjs';
import { layer } from './mvt.mjs';
import { Writer, png } from './bin.mjs';
import { buildings, mapper, wardRings } from './buildings.mjs';
import { STATION_KANA, chome, hira, romaji } from './kana.mjs';

const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a);
const X0 = -21000, X1 = 15000, Z0 = -17000, Z1 = 20000;                         // khung lưới chung, bội của ô
/** Loại đường. Nửa bề rộng mặc định [hai chiều, một chiều], mét. */
const KIND = { motorway: 0, trunk: 1, primary: 1, secondary: 2, tertiary: 3, minor: 4, busway: 4, service: 5, raceway: 5, path: 6, pedestrian: 7, steps: 8, track: 9 };
const HALF = [[8, 4.6], [8.2, 5.4], [5.8, 3.8], [4.3, 3], [2.9, 2.5], [1.8, 1.8], [1.2, 1.2], [3, 3], [1.3, 1.3], [1.3, 1.3]];
/** Loại đất tô trên mặt đất. */
const LAND = { grass: 1, wood: 2, garden: 3, cemetery: 4, pitch: 5, school: 6, farmland: 7, sand: 8, playground: 9, golf: 10, rail: 11, wetland: 12, apron: 13, plaza: 14 };

// ——— Đọc mọi ô OSM ———
const lines = [], rails = [], water = [], land = [], stops = new Map(), places = [], runway = [];
for (const name of fs.readdirSync(path.join(RAW, 'osm')).filter((q) => q.endsWith('.pbf'))) {
  const [tx, ty] = name.split('.')[0].split('-').map(Number), buf = fs.readFileSync(path.join(RAW, 'osm', name)), get = (n) => layer(buf, n), E = 4096, at = mapper(tx, ty, 14, E);
  const poly = (q) => q.rings.map((r) => clipRing(r, 0, 0, E, E)).filter((r) => r.length > 2).map((r) => r.map(at)), line = (r) => clipLine(r, 0, 0, E, E).map((l) => l.map(at));
  for (const q of get('water').features) if (q.type === 3 && q.tags.class !== 'swimming_pool') { const g = poly(q); if (g.length) water.push({ g, still: /lake|pond/.test(q.tags.class) }); }
  for (const q of get('landcover').features) { const c = q.tags.class, s = q.tags.subclass, k = c === 'wood' ? LAND.wood : c === 'farmland' ? LAND.farmland : c === 'sand' || c === 'rock' ? LAND.sand : c === 'wetland' ? LAND.wetland : s === 'golf_course' ? LAND.golf : /garden|flowerbed|shrub|scrub/.test(s) ? LAND.garden : LAND.grass; if (s === 'grassland' && 0) continue; const g = poly(q); if (g.length) land.push({ g, k, s: g.reduce((v, r) => v + signed(r), 0) }); }
  for (const q of get('landuse').features) { const c = q.tags.class, k = { cemetery: LAND.cemetery, pitch: LAND.pitch, track: LAND.pitch, school: LAND.school, kindergarten: LAND.school, playground: LAND.playground, railway: LAND.rail, grass: LAND.grass, stadium: LAND.plaza, zoo: LAND.garden, theme_park: LAND.plaza }[c]; if (!k) continue; const g = poly(q); if (g.length) land.push({ g, k, s: g.reduce((v, r) => v + signed(r), 0) }); }
  for (const q of get('aeroway').features) if (/runway|taxiway/.test(q.tags.class)) for (const r of q.rings) for (const l of line(r)) runway.push({ p: l, half: q.tags.class === 'runway' ? 30 : 11 }); else if (q.type === 3 && q.tags.class === 'apron') land.push({ g: poly(q), k: LAND.apron, s: 1e5 });
  for (const q of get('transportation').features) {
    const t = q.tags; if (q.type === 3) { if (t.subclass === 'pedestrian' && !(t.layer > 0)) { const g = poly(q); if (g.length) land.push({ g, k: LAND.plaza, s: g.reduce((v, r) => v + signed(r), 0) }); } continue; } if (q.type !== 2 || t.brunnel === 'tunnel' || t.layer < 0 || t.indoor || t.level < 0) continue;
    if (t.class === 'rail' || t.class === 'transit') { if (/subway/.test(t.subclass) && t.brunnel !== 'bridge' && !(t.layer >= 0) && q.rings.length > 40) { /* tàu điện ngầm không gắn cờ hầm: bỏ ở bước dưới theo địa hình */ } for (const r of q.rings) for (const p of line(r)) rails.push({ p, up: t.brunnel === 'bridge' ? Math.max(1, t.layer ?? 1) : 0, mono: t.subclass === 'monorail', tram: t.subclass === 'tram', light: t.subclass === 'light_rail' }); continue; }
    const sub = t.subclass, c = t.class === 'path' ? (sub === 'pedestrian' ? 'pedestrian' : sub === 'steps' ? 'steps' : sub === 'platform' || sub === 'corridor' ? '' : 'path') : t.class, k = KIND[c]; if (k === undefined || t.service === 'parking_aisle' || t.service === 'drive-through') continue;
    for (const r of q.rings) for (const p of line(r)) lines.push({ p, k, one: t.oneway ? 1 : 0, ramp: t.ramp ? 1 : 0, up: t.brunnel === 'bridge' ? Math.max(1, t.layer ?? 1) : 0, dirt: t.surface === 'unpaved' });
  }
  for (const q of get('poi').features) if (q.tags.class === 'railway' && q.type === 1 && q.rings[0]) { const [u, v] = q.rings[0][0], T = q.tags; if (u < 0 || v < 0 || u >= E || v >= E) continue; const ja = (T['name:ja'] ?? T.name ?? '').replace(/駅$/, ''); if (!ja) continue; const [x, z] = at([u, v]); (stops.get(ja) ?? stops.set(ja, []).get(ja)).push({ x, z, kana: T['name:ja-Hira'], latin: T['name:ja-Latn'], en: T['name:en'], tram: T.subclass === 'tram_stop', sub: T.subclass === 'subway' }); }
  for (const q of get('place').features) if (/quarter|neighbourhood/.test(q.tags.class)) { const [u, v] = q.rings[0][0], T = q.tags; if (u < 0 || v < 0 || u >= E || v >= E) continue; places.push({ at: at([u, v]), ja: T['name:ja'] ?? T.name, kana: T['name:ja-Hira'], quarter: T.class === 'quarter' }); }
}
log(`OSM: ${lines.length} đường, ${rails.length} ray, ${water.length} nước, ${land.length} đất`);

// ——— Lưới chung: nước, quận, nhà ———
const P = 4, RW = (X1 - X0) / P, RH = (Z1 - Z0) / P, wet = new Uint8Array(RW * RH), ward = new Uint8Array(RW * RH);
/** Tô đa giác (chẵn–lẻ, gồm cả lỗ) lên lưới `q` mét một điểm. */
function fill(rings, q, w, h, set) {
  let a = Infinity, b = -Infinity; for (const g of rings) for (const p of g) { if (p[1] < a) a = p[1]; if (p[1] > b) b = p[1]; } const j0 = Math.max(0, Math.floor((a - Z0) / q)), j1 = Math.min(h - 1, Math.ceil((b - Z0) / q)), n = j1 - j0 + 1; if (n < 1) return; const X = Array.from({ length: n }, () => []);
  for (const g of rings) for (let i = 0, k = g.length - 1; i < g.length; k = i++) { let [ax, az] = g[k], [bx, bz] = g[i]; if (az === bz) continue; if (az > bz) [ax, az, bx, bz] = [bx, bz, ax, az]; const s = (bx - ax) / (bz - az); for (let j = Math.max(j0, Math.ceil((az - Z0) / q - 0.5)); j <= j1; j++) { const z = Z0 + (j + 0.5) * q; if (z >= bz) break; X[j - j0].push(ax + (z - az) * s); } }
  for (let j = 0; j < n; j++) { const r = X[j].sort((u, v) => u - v); for (let i = 0; i + 1 < r.length; i += 2) { const i0 = Math.max(0, Math.ceil((r[i] - X0) / q - 0.5)), i1 = Math.min(w - 1, Math.floor((r[i + 1] - X0) / q - 0.5)); for (let k = i0; k <= i1; k++) set((j + j0) * w + k); } }
}
for (const w of water) fill(w.g, P, RW, RH, (i) => { if (wet[i] !== 1) wet[i] = w.still ? 2 : 1; });
const wards = wardRings(); wards.forEach((w, i) => fill(w.rings, P, RW, RH, (k) => { ward[k] = i + 1; }));
const cell = (x, z) => { const i = Math.floor((x - X0) / P), j = Math.floor((z - Z0) / P); return i < 0 || j < 0 || i >= RW || j >= RH ? -1 : j * RW + i; }, isWet = (x, z) => { const c = cell(x, z); return c >= 0 && wet[c] > 0; }, wardAt = (x, z) => { const c = cell(x, z); return c < 0 ? 0 : ward[c]; };
const BW = X1 - X0, BH = Z1 - Z0, built = new Uint8Array((BW / 8) * BH), isBuilt = (x, z) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); return i >= 0 && j >= 0 && i < BW && j < BH && (built[j * (BW / 8) + (i >> 3)] >> (i & 7)) & 1; };
const TOWERS = [{ x: -2632.6, z: 2827.6, r: 70, top: 100 }, { x: 3275.6, z: -2884.8, r: 60, top: 100 }]; // Tháp Tokyo và Skytree dựng bằng mô hình riêng, không để khối lăng trụ đặc
/** Số đo cao vọt giữa vùng nhà thấp phía tây là lỗi quét: các tháp trên 120 m của Tokyo đều nằm trong vòng 12 km quanh trung tâm hoặc ở Ikebukuro, Kinshichō. */
const wardless = (b) => Math.hypot(b.x + 3000, b.z) > 12000;
const all = []; for (const b of buildings()) { if (!b.rings) { const c = Math.cos(b.a) / 2, s = Math.sin(b.a) / 2, q = (u, v) => [b.x + c * b.w * u - s * b.d * v, b.z + s * b.w * u + c * b.d * v]; b.g = [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)]; } else { const o = bounds(b.rings[0]); b.x = (o.x0 + o.x1) / 2; b.z = (o.z0 + o.z1) / 2; } if (b.h > 300 || (b.h > 120 && !TOWERS.some((t) => Math.hypot(b.x - t.x, b.z - t.z) < t.r) && wardless(b))) b.h = 12; if (TOWERS.some((t) => b.h > t.top && Math.hypot(b.x - t.x, b.z - t.z) < t.r)) continue; fill(b.rings ?? [b.g], 1, BW, BH, (i) => { const j = Math.floor(i / BW), k = i - j * BW; built[j * (BW / 8) + (k >> 3)] |= 1 << (k & 7); }); all.push(b); }
/** Móng các tháp mới: DEM ở đó đo đúng lúc còn là hố công trường, nên bỏ số đo và lấp theo nền xung quanh. */
const pits = [];
// ——— Tháp xây sau đợt đo 2020, hoặc bị PLATEAU gộp chung với khối đế: lấy móng và chiều cao của OSM ———
{
  const G = new Map(), key = (x, z) => `${Math.floor(x / 60)},${Math.floor(z / 60)}`; for (const b of all) if (b.h > 45) { const k = key(b.x, b.z); (G.get(k) ?? G.set(k, []).get(k)).push(b); }
  const peak = (x, z) => { let h = 0; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) for (const b of G.get(key(x + i * 60, z + j * 60)) ?? []) if (Math.hypot(b.x - x, b.z - z) < 70) h = Math.max(h, b.h); return h; }, list = [];
  for (const name of fs.readdirSync(path.join(RAW, 'osm')).filter((q) => q.endsWith('.pbf'))) {
    const [tx, ty] = name.split('.')[0].split('-').map(Number), { extent: E, features } = layer(fs.readFileSync(path.join(RAW, 'osm', name)), 'building'), at = mapper(tx, ty, 14, E);
    for (const q of features) { const h = q.tags.render_height; if (q.type !== 3 || q.tags.hide_3d || !(h >= 70 && h < 340) || q.tags.render_min_height > 12) continue; for (const r of q.rings) { const b = bounds(r), cx = (b.x0 + b.x1) / 2, cy = (b.z0 + b.z1) / 2; if (cx < 0 || cy < 0 || cx >= E || cy >= E) continue; const [x, z] = at([cx, cy]), g = r.map(at), S = area(g); if (S < 350 || !wardAt(x, z) || TOWERS.some((t) => Math.hypot(x - t.x, z - t.z) < 90) || peak(x, z) > h * 0.72) continue; list.push({ x, z, g, S, h }); } }
  }
  // Cùng một tòa có thể ghi hai lần (đường bao cả khối đế, và phần tháp): phần nhỏ là tháp, phần lớn thành khối đế
  list.sort((a, b) => a.S - b.S); const kept = [], add = (g, h, S) => { const r = simplify([...g, g[0]], 0.6); r.pop(); const o = bounds(r), b = { rings: [r], h, seed: Math.floor(S * 7 + h) & 255, x: (o.x0 + o.x1) / 2, z: (o.z0 + o.z1) / 2 }; extra.push(b); }, extra = [], base = 26;
  for (const c of list) {
    // Tòa thấp nằm sát tháp mà OSM ghi cùng chiều cao với cả dự án: chỉ là phần phụ
    if (list.some((o) => o.S > c.S * 1.6 && Math.abs(o.h - c.h) < c.h * 0.02 && Math.hypot(o.x - c.x, o.z - c.z) < 130 && !inside(o.g, c.x, c.z))) { add(c.g, base, c.S); continue; }
    const twin = kept.find((k) => Math.abs(k.h - c.h) < c.h * 0.2 && (Math.hypot(k.x - c.x, k.z - c.z) < 30 || inside(c.g, k.x, k.z))); if (twin) { if (c.S > twin.S * 1.6 && !twin.foot) { twin.foot = true; add(c.g, base, c.S); } continue; } kept.push(c);
    if (c.S < 3900) { add(c.g, c.h, c.S); continue; } const o = box(c.g), k = Math.sqrt(3000 / (o.w * o.d)), w = Math.max(o.w * k, Math.min(o.w, 38)), d = Math.min(o.d, 3000 / w), cs = Math.cos(o.a) / 2, sn = Math.sin(o.a) / 2; add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [o.x + cs * w * u - sn * d * v, o.z + sn * w * u + cs * d * v]), c.h, c.S); add(c.g, base, c.S + 3); c.foot = true;
  }
  const n = all.length, gone = (b) => extra.some((e) => Math.hypot(e.x - b.x, e.z - b.z) < 140 && inside(e.rings[0], b.x, b.z)); let k = 0; for (const b of all) if (b.h > 90 || !gone(b)) all[k++] = b; all.length = k; for (const b of extra) { pits.push(b.rings[0]); fill(b.rings, 1, BW, BH, (i) => { const j = Math.floor(i / BW), q = i - j * BW; built[j * (BW / 8) + (q >> 3)] |= 1 << (q & 7); }); all.push(b); }
  log(`thêm ${kept.length} tháp chưa có trong đợt đo 2020, bỏ ${n - k} nhà cũ ở chỗ đó: ${kept.sort((a, b) => b.h - a.h).slice(0, 14).map((c) => `${Math.round(c.h)} m @ ${Math.round(c.x)},${Math.round(c.z)}`).join(' · ')}`);
}
log(`${all.length} nhà`);

// ——— Địa hình: DEM5A, lưới 20 m ———
const D = 20, DW = (X1 - X0) / D + 1, DH = (Z1 - Z0) / D + 1, dem = new Float32Array(DW * DH).fill(NaN);
{
  const pit = new Uint8Array(DW * DH); for (const g of pits) { const b = bounds(g), M = 32; for (let j = Math.floor((b.z0 - M - Z0) / D); j <= (b.z1 + M - Z0) / D; j++) for (let i = Math.floor((b.x0 - M - X0) / D); i <= (b.x1 + M - X0) / D; i++) { const x = X0 + i * D, z = Z0 + j * D; if (inside(g, x, z) || g.some((p, k) => toSegment(x, z, p, g[(k + 1) % g.length]) < M)) pit[j * DW + i] = 1; } }
  const cache = new Map(), tile = (x, y) => { const k = `${x}-${y}`; let t = cache.get(k); if (t === undefined) { const f = path.join(RAW, 'dem', `${k}.png`); t = null; if (fs.existsSync(f) && fs.statSync(f).size) { const { rgb } = png(fs.readFileSync(f)); t = new Float32Array(65536); for (let i = 0; i < 65536; i++) { const v = rgb[i * 3] * 65536 + rgb[i * 3 + 1] * 256 + rgb[i * 3 + 2]; t[i] = v === 8388608 ? NaN : (v < 8388608 ? v : v - 16777216) * 0.01; } } cache.set(k, t); if (cache.size > 500) cache.delete(cache.keys().next().value); } return t; };
  for (let j = 0; j < DH; j++) for (let i = 0; i < DW; i++) {
    const x = X0 + i * D, z = Z0 + j * D; if (pit[j * DW + i] || isWet(x, z)) continue; const [lat, lon] = unproject(x, z), [u, v] = slippy(lat, lon, 15), t = tile(Math.floor(u), Math.floor(v)); if (!t) continue; const a = Math.floor((u % 1) * 256), b = Math.floor((v % 1) * 256); let s = 0, n = 0;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const c = t[Math.min(255, Math.max(0, b + q)) * 256 + Math.min(255, Math.max(0, a + p))]; if (c === c) { s += c; n++; } } if (n) dem[j * DW + i] = s / n;
  }
  // Chỗ trống (mặt nước, nhà lớn): lấp từ thưa tới dày bằng trung bình các điểm có số đo
  const fillIn = (g, w, h) => { let gap = 0; for (let i = 0; i < g.length; i++) if (g[i] !== g[i]) gap++; if (!gap || w < 3 || h < 3) { for (let i = 0; i < g.length; i++) if (g[i] !== g[i]) g[i] = 0; return; } const W = (w + 1) >> 1, H = (h + 1) >> 1, c = new Float32Array(W * H).fill(NaN); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0, n = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const a = i * 2 + p, b = j * 2 + q; if (a < 0 || b < 0 || a >= w || b >= h) continue; const v = g[b * w + a]; if (v === v) { s += v; n++; } } if (n) c[j * W + i] = s / n; } fillIn(c, W, H); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (g[j * w + i] !== g[j * w + i]) { const a = i / 2, b = j / 2, i0 = Math.floor(a), j0 = Math.floor(b), i1 = Math.min(W - 1, i0 + 1), j1 = Math.min(H - 1, j0 + 1), s = a - i0, t = b - j0; g[j * w + i] = (c[j0 * W + i0] * (1 - s) + c[j0 * W + i1] * s) * (1 - t) + (c[j1 * W + i0] * (1 - s) + c[j1 * W + i1] * s) * t; } };
  fillIn(dem, DW, DH);
  for (let i = 0; i < dem.length; i++) if (dem[i] < -7) dem[i] = -7; // chỗ thấp nhất của Tokyo chừng −4 m; sâu hơn là hố công trường phía Chiba
}
const ground = (x, z) => { const a = Math.min(DW - 1.001, Math.max(0, (x - X0) / D)), b = Math.min(DH - 1.001, Math.max(0, (z - Z0) / D)), i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j, k = j * DW + i; return s + t <= 1 ? dem[k] + (dem[k + 1] - dem[k]) * s + (dem[k + DW] - dem[k]) * t : dem[k + DW + 1] + (dem[k + DW] - dem[k + DW + 1]) * (1 - s) + (dem[k + 1] - dem[k + DW + 1]) * (1 - t); }; // cùng cách chia tam giác với lưới trong game
log('địa hình: Tháp Tokyo', ground(-2632.6, 2827.6).toFixed(1), 'Ueno', ground(...project(35.7148, 139.7734)).toFixed(1), 'Shibuya', ground(...project(35.6595, 139.7005)).toFixed(1), 'Koto', ground(...project(35.69, 139.83)).toFixed(1));

// ——— Mực nước: lưới 100 m, suy từ bờ ———
const L = 100, LW = (X1 - X0) / L + 1, LH = (Z1 - Z0) / L + 1, level = new Float32Array(LW * LH).fill(NaN);
for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) {
  const x = X0 + i * L, z = Z0 + j * L, bank = []; let run = 0, still = 0;
  for (let q = -6; q <= 6; q++) for (let p = -6; p <= 6; p++) { const a = x + p * D, b = z + q * D, c = cell(a, b); if (c < 0) continue; if (wet[c] === 1) run++; else if (wet[c] === 2) still++; else if (wet[c] === 0 && (isWet(a + 40, b) || isWet(a - 40, b) || isWet(a, b + 40) || isWet(a, b - 40))) bank.push(ground(a, b)); }
  if (!run && !still) continue; bank.sort((a, b) => a - b); const lo = bank.length ? bank[Math.floor(bank.length * 0.12)] : 9, B = bank.length ? bank[Math.floor(bank.length * 0.35)] : 9;
  level[j * LW + i] = !bank.length ? 0.2 : run >= still ? (lo < 5.5 ? Math.min(0.2, lo - 0.9) : B - 2.4) : B - 0.55;
}
for (let k = 0; k < 3; k++) { const c = level.slice(); for (let j = 1; j < LH - 1; j++) for (let i = 1; i < LW - 1; i++) { const o = j * LW + i; if (c[o] !== c[o] && k) continue; let s = 0, n = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const v = c[o + q * LW + p]; if (v === v) { s += v; n++; } } if (n) level[o] = s / n; } }
for (let i = 0; i < level.length; i++) if (level[i] !== level[i]) level[i] = ground(X0 + (i % LW) * L, Z0 + Math.floor(i / LW) * L) - 1.5;

// ——— Đường mặt đất: bề rộng thật suy từ khoảng trống giữa hai dãy nhà ———
const SPLIT = 130, roads = [];
for (const l of lines) {
  if (l.up) continue; const p = simplify(l.p, 0.4); let part = [p[0]], len = 0; const cut = () => { if (part.length > 1) roads.push({ ...l, p: part }); };
  for (let i = 1; i < p.length; i++) { part.push(p[i]); len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (len > SPLIT && i < p.length - 1) { cut(); part = [p[i]]; len = 0; } } cut();
}
for (const r of roads) {
  const def = r.ramp ? 2.8 : HALF[r.k][r.one], A = [], B = [], reach = def + 6;
  for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.5) continue; const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len; for (let s = Math.min(3, len / 2); s < len; s += 6) { const x = a[0] + ux * s, z = a[1] + uz * s; for (const [side, out] of [[1, A], [-1, B]]) { let d = 0.5; while (d < reach && !isBuilt(x - uz * d * side, z + ux * d * side)) d += 0.5; out.push(d); } } }
  const q = (v) => { v.sort((a, b) => a - b); return v.length ? v[Math.floor(v.length * 0.25)] : reach; }, a = q(A), b = q(B), c = Math.min(a, b);
  if (r.k <= 3) { r.half = Math.max(r.k < 3 ? 2.6 : 2.1, Math.min(def, c - (r.k === 0 ? 0 : 0.8))); r.walk = r.k === 0 ? 0 : Math.max(0, Math.min(r.k === 1 ? 4.2 : r.k === 2 ? 3.2 : 2.2, (r.one ? Math.max(a, b) : c) - r.half)); }
  else if (r.k === 4) { r.half = Math.max(1.5, Math.min(3, c * 0.78)); r.walk = 0; } else { r.half = Math.max(0.8, Math.min(def, c - 0.2)); r.walk = 0; }
}
log(`${roads.length} đoạn đường; nửa bề rộng trung bình ngõ ${(roads.filter((r) => r.k === 4).reduce((s, r) => s + r.half, 0) / roads.filter((r) => r.k === 4).length).toFixed(2)} m`);

// ——— Cầu và cầu cạn: tìm độ cao mặt cầu ———
// Mỗi tầng OSM (`layer`) cao thêm 6,2 m; chỗ nối với đường mặt đất thì chạm đất; độ dốc không vượt mức thật của từng loại.
const UP = [0, 6.4, 12.8, 19, 25.5, 31], decks = [];
/**
 * Cầu vượt biển cao hơn hẳn quy tắc trên. `a`, `b`: hai đầu nhịp cao; `top`, `low`: mặt cầu tầng trên (cao tốc) và tầng dưới; ngoài nhịp thì hạ dần theo `slope`.
 * `loop`: vành đai lên cầu, [x0, z0, x1, z1, cộng thêm mét], để đủ quãng đường leo dốc.
 */
const HIGH = [
  { name: 'レインボーブリッジ', a: [-1384, 5137], b: [-596, 5430], top: 52, low: 44.6, slope: 0.045, wide: 70, reach: 900, loop: [-2010, 4950, -1384, 5760, 9] },
  { name: '東京ゲートブリッジ', a: [4480, 8318], b: [5070, 7836], top: 55, low: 55, slope: 0.034, wide: 60, reach: 1300, loop: null },
];
const aim = (x, z, s, g) => {
  let y = g + UP[Math.min(5, s.up)] + (s.kind === 2 ? 0.8 : 0); if (s.up < 2) return y;
  for (const h of HIGH) { const dx = h.b[0] - h.a[0], dz = h.b[1] - h.a[1], L = Math.hypot(dx, dz), t = ((x - h.a[0]) * dx + (z - h.a[1]) * dz) / L, side = Math.abs((x - h.a[0]) * dz - (z - h.a[1]) * dx) / L, out = Math.max(0, -t, t - L); if (side < h.wide && out < h.reach) y = Math.max(y, (s.kind === 0 ? h.top : h.low) - out * h.slope); else if (h.loop && x > h.loop[0] && z > h.loop[1] && x < h.loop[2] && z < h.loop[3]) y += h.loop[4]; }
  return y;
};
{
  const surf = new Map(), key = (x, z, f) => `${Math.round(x / 3)},${Math.round(z / 3)},${f}`, mark = (p, f) => { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5)); for (let k = 0; k <= n; k++) surf.set(key(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, f), 1); } }, onGround = ([x, z], f) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (surf.has(key(x + i * 1.5, z + j * 1.5, f))) return true; return false; };
  for (const l of lines) if (!l.up) mark(l.p, l.k === 0 ? 'm' : 'r'); for (const l of rails) if (!l.up) mark(l.p, 't');
  const src = [];
  for (const l of lines) if (l.up && l.k <= 5) src.push({ p: l.p, up: l.up, kind: l.k === 0 ? 0 : 1, fam: l.k === 0 ? 'm' : 'r', half: l.ramp ? 3.1 : HALF[l.k][l.one] + (l.k === 0 ? 0.4 : l.k <= 3 ? 2 : 0.4), slope: l.k === 0 ? 0.06 : 0.055, k: l.k, ramp: l.ramp });
  for (const l of rails) if (l.up) src.push({ p: l.p, up: l.up, kind: l.mono ? 4 : 2, fam: 't', half: l.mono ? 0.5 : 2, slope: l.up > 1 && l.p.some(([x, z]) => aim(x, z, { up: l.up, kind: 2 }, 0) > 35) ? 0.05 : 0.032 }); // tàu Yurikamome leo dốc 5% lên cầu Rainbow
  const near = new Set(); for (const s of src) if (s.kind < 2) for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6) || 1; for (let k = 0; k <= n; k++) near.add(`${Math.round((a[0] + ((b[0] - a[0]) * k) / n) / 12)},${Math.round((a[1] + ((b[1] - a[1]) * k) / n) / 12)}`); }
  for (const l of lines) if (l.up && l.k >= 6 && l.k !== 8) { let len = 0, over = 0, by = 0, n = 0; for (let i = 1; i < l.p.length; i++) { const a = l.p[i - 1], b = l.p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(d / 5) || 1; len += d; for (let k = 0; k < m; k++) { const x = a[0] + ((b[0] - a[0]) * k) / m, z = a[1] + ((b[1] - a[1]) * k) / m; n++; if (isWet(x, z)) over++; let hit = 0; for (let u = -1; u < 2 && !hit; u++) for (let v = -1; v < 2; v++) if (near.has(`${Math.round(x / 12) + u},${Math.round(z / 12) + v}`)) hit = 1; by += hit; } } if (len > 8 && over / n > 0.25 && by / n < 0.35) src.push({ p: l.p, up: 1, kind: 3, fam: 'r', half: l.k === 7 ? 2.6 : 1.7, slope: 0.08 }); } // cầu đi bộ: chỉ giữ cầu qua nước, không lấy vỉa hè của cầu đường
  const nodes = [], find = new Map(), nid = (x, z, f) => { const i = Math.round(x), j = Math.round(z); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = find.get(`${i + a},${j + b},${f}`); if (k !== undefined && Math.hypot(nodes[k].x - x, nodes[k].z - z) < 1.3) return k; } nodes.push({ x, z, y: Infinity, fix: false, to: [], slope: 1 }); find.set(`${i},${j},${f}`, nodes.length - 1); return nodes.length - 1; };
  for (const s of src) {
    const p = simplify(s.p, 0.3), q = [p[0]]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12)); for (let k = 1; k <= n; k++) q.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
    s.n = q.map((v, i) => { const k = i === 0 || i === q.length - 1 ? nid(v[0], v[1], s.fam) : (nodes.push({ x: v[0], z: v[1], y: Infinity, fix: false, to: [], slope: 1 }), nodes.length - 1), o = nodes[k], g = ground(v[0], v[1]); o.y = Math.min(o.y, aim(v[0], v[1], s, g)); o.g = g; if ((i === 0 || i === q.length - 1) && onGround(v, s.fam)) { o.fix = true; o.y = g + 0.05; } return k; });
    for (let i = 1; i < s.n.length; i++) { const a = nodes[s.n[i - 1]], b = nodes[s.n[i]], d = Math.hypot(a.x - b.x, a.z - b.z); a.to.push([s.n[i], d * s.slope]); b.to.push([s.n[i - 1], d * s.slope]); }
  }
  // Mặt nước là chỗ trống trong địa hình; cầu qua sông không được thấp hơn bờ, còn dốc thì lan từ chỗ chạm đất
  let work = nodes.map((_, i) => i); for (let it = 0; it < 4000 && work.length; it++) { const next = new Set(); for (const i of work) for (const [j, d] of nodes[i].to) { const y = nodes[i].y + d; if (nodes[j].y > y + 1e-4 && !nodes[j].fix) { nodes[j].y = y; next.add(j); } } work = [...next]; }
  for (let it = 0; it < 10; it++) { const y = nodes.map((o) => o.fix || !o.to.length ? o.y : o.y * 0.4 + (0.6 * o.to.reduce((s, [j]) => s + nodes[j].y, 0)) / o.to.length); nodes.forEach((o, i) => { o.y = Math.max(y[i], o.g - 0.4); }); }
  for (const s of src) decks.push({ ...s, p: s.n.map((k) => [nodes[k].x, nodes[k].z, nodes[k].y]) });
  log(`${decks.length} đoạn cầu, ${nodes.filter((o) => o.fix).length} chỗ chạm đất`);
}

// ——— Ngã tư lớn: vạch qua đường và đèn tín hiệu ———
const junctions = [];
{
  const G = 60, hash = new Map(), major = roads.filter((r) => r.k >= 1 && r.k <= 3); major.forEach((r, i) => { r.id = i; for (let k = 1; k < r.p.length; k++) { const a = r.p[k - 1], b = r.p[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (G / 2)) || 1, seen = new Set(); for (let q = 0; q <= n; q++) { const h = `${Math.floor((a[0] + ((b[0] - a[0]) * q) / n) / G)},${Math.floor((a[1] + ((b[1] - a[1]) * q) / n) / G)}`; if (!seen.has(h)) { seen.add(h); (hash.get(h) ?? hash.set(h, []).get(h)).push([r, a, b]); } } } });
  const hits = [];
  for (const list of hash.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [r, a, b] = list[i], [s, c, d] = list[j]; if (r === s || Math.min(r.k, s.k) > 2) continue; const ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - c[0], vz = d[1] - c[1], q = ux * vz - uz * vx, m = Math.hypot(ux, uz) * Math.hypot(vx, vz); if (Math.abs(q) < 0.45 * m) continue;
    const t = ((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / q, w = ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / q, e = 1.5 / Math.hypot(ux, uz), f = 1.5 / Math.hypot(vx, vz); if (t < -e || t > 1 + e || w < -f || w > 1 + f) continue; hits.push([a[0] + ux * t, a[1] + uz * t, Math.max(r.half, s.half)]);
  }
  const used = new Uint8Array(hits.length), by = new Map(); hits.forEach((h, i) => { const k = `${Math.floor(h[0] / 32)},${Math.floor(h[1] / 32)}`; (by.get(k) ?? by.set(k, []).get(k)).push(i); });
  for (let i = 0; i < hits.length; i++) {
    if (used[i]) continue; const group = [i]; used[i] = 1; for (let g = 0; g < group.length && group.length < 40; g++) { const [x, z] = hits[group[g]], a = Math.floor(x / 32), b = Math.floor(z / 32); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const k of by.get(`${a + u},${b + v}`) ?? []) if (!used[k] && Math.hypot(hits[k][0] - x, hits[k][1] - z) < 26) { used[k] = 1; group.push(k); } }
    const x = group.reduce((s, k) => s + hits[k][0], 0) / group.length, z = group.reduce((s, k) => s + hits[k][1], 0) / group.length, R = Math.max(...group.map((k) => Math.hypot(hits[k][0] - x, hits[k][1] - z) + hits[k][2])) + 3.5, arms = [], seen = new Set();
    for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const [r, a, b] of hash.get(`${Math.floor(x / G) + u},${Math.floor(z / G) + v}`) ?? []) { const dx = b[0] - a[0], dz = b[1] - a[1], A = dx * dx + dz * dz, B = 2 * ((a[0] - x) * dx + (a[1] - z) * dz), C = (a[0] - x) ** 2 + (a[1] - z) ** 2 - R * R, q = B * B - 4 * A * C; if (q < 0) continue; for (const s of [-1, 1]) { const t = (-B + s * Math.sqrt(q)) / (2 * A); if (t < 0 || t > 1) continue; const px = a[0] + dx * t, pz = a[1] + dz * t, id = `${Math.round(px)},${Math.round(pz)}`; if (seen.has(id)) continue; seen.add(id); const out = Math.sign((px - x) * dx + (pz - z) * dz) || 1; arms.push({ x: px, z: pz, a: Math.atan2(dz * out, dx * out), half: r.half, big: r.k < 3 }); } }
    if (arms.length >= 3 && arms.length <= 12) junctions.push({ x, z, arms });
  }
  log(`${junctions.length} ngã tư lớn`);
}

// ——— Chia ô ———
const cx0 = X0 / TILE, cx1 = X1 / TILE, cz0 = Z0 / TILE, cz1 = Z1 / TILE, bin = new Map(), at = (i, j) => { const k = `${i}_${j}`; let t = bin.get(k); if (!t) { t = { i, j, water: [], land: [], roads: [], decks: [], rails: [], runway: [], rect: [], poly: [], arms: [], ward: 0 }; bin.set(k, t); } return t; };
for (let j = cz0; j < cz1; j++) for (let i = cx0; i < cx1; i++) { let n = 0; for (let z = j * TILE - 1200; z <= j * TILE + 2200; z += 100) for (let x = i * TILE - 1200; x <= i * TILE + 2200; x += 100) if (wardAt(x, z)) n++; if (n) { const t = at(i, j); for (let z = j * TILE + 25; z < (j + 1) * TILE; z += 50) for (let x = i * TILE + 25; x < (i + 1) * TILE; x += 50) if (wardAt(x, z) && !isWet(x, z)) t.ward++; } }
const M = 14, spread = (b, f) => { for (let i = Math.floor((b.x0 - M) / TILE); i <= Math.floor((b.x1 + M) / TILE); i++) for (let j = Math.floor((b.z0 - M) / TILE); j <= Math.floor((b.z1 + M) / TILE); j++) { const t = bin.get(`${i}_${j}`); if (t) f(t, i * TILE, j * TILE); } }, cut = (g, x, z) => clipRing(g, x - M, z - M, x + TILE + M, z + TILE + M), many = (g) => bounds(g.flat());
const ring = (g, tol) => { const s = simplify([...g, g[0]], tol, [Math.floor(g.length / 2)]); s.pop(); return s; };
for (const w of water) spread(many(w.g), (t, x, z) => { const g = w.g.map((r) => ring(cut(r, x, z), 0.4)).filter((r) => r.length > 2); if (g.length) t.water.push({ g, k: w.still ? 1 : 0 }); });
land.sort((a, b) => Math.abs(b.s) - Math.abs(a.s)); for (const l of land) { if (Math.abs(l.s) < 30) continue; spread(many(l.g), (t, x, z) => { const g = l.g.map((r) => ring(cut(r, x, z), 0.6)).filter((r) => r.length > 2 && area(r) > 12); if (g.length) t.land.push({ g, k: l.k }); }); }
for (const r of roads) spread(bounds(r.p), (t, x, z) => { for (const p of clipLine(r.p, x - M, z - M, x + TILE + M, z + TILE + M)) t.roads.push({ ...r, p }); });
for (const r of runway) spread(bounds(r.p), (t, x, z) => { for (const p of clipLine(r.p, x - 40, z - 40, x + TILE + 40, z + TILE + 40)) t.runway.push({ p, half: r.half }); });
for (const [src, k] of [[decks, 'decks'], [rails.filter((r) => !r.up), 'rails']]) for (const r of src) spread(bounds(r.p), (t, x, z) => { for (const p of clipLine(k === 'rails' ? simplify(r.p, 0.25) : r.p, x, z, x + TILE, z + TILE)) t[k].push({ ...r, p }); });
for (const j of junctions) { const t = bin.get(`${Math.floor(j.x / TILE)}_${Math.floor(j.z / TILE)}`); if (t) t.arms.push(j); }
const sky = [], tall = []; for (const b of all) { const t = bin.get(`${Math.floor(b.x / TILE)}_${Math.floor(b.z / TILE)}`); if (!t) continue; (b.rings ? t.poly : t.rect).push(b); if (b.h >= 31) { const o = b.rings ? box(b.rings[0]) : b; sky.push({ x: o.x, z: o.z, w: o.w, d: o.d, a: o.a, h: b.h, seed: b.seed, y: ground(b.x, b.z) }); } if (b.h > 150) tall.push(b); }

fs.rmSync(DIST, { recursive: true, force: true }); fs.mkdirSync(path.join(DIST, 't'), { recursive: true }); fs.copyFileSync(path.join(HERE, 'LICENSE.txt'), path.join(DIST, 'LICENSE.txt')); // ODbL đòi ghi nguồn ngay cạnh dữ liệu
const morton = (x, z) => { let r = 0; const a = Math.floor(x / 31.25), b = Math.floor(z / 31.25); for (let i = 0; i < 5; i++) r |= ((a >> i) & 1) << (2 * i) | ((b >> i) & 1) << (2 * i + 1); return r; };
const ang = (a, n = 256) => ((Math.round((a / Math.PI) * n) % n) + n) % n, index = []; let bytes = 0, count = 0; const size = {};
for (const t of bin.values()) {
  const w = new Writer(), ox = t.i * TILE, oz = t.j * TILE; let mark = 0; const part = (k) => { size[k] = (size[k] ?? 0) + w.n - mark; mark = w.n; };
  w.u8(1); let last = 0; for (let j = 0; j <= 50; j++) for (let i = 0; i <= 50; i++) { const v = Math.round(dem[((oz - Z0) / D + j) * DW + (ox - X0) / D + i] * 20), up = j ? Math.round(dem[((oz - Z0) / D + j - 1) * DW + (ox - X0) / D + i] * 20) : last; w.i(v - up); last = v; } part('dem');
  w.u(t.water.length); for (const q of t.water) { w.u8(q.k); w.u(q.g.length); for (const g of q.g) { w.u(g.length); w.line(g, 0.25, ox, oz); } }
  if (t.water.length) { let l = 0; for (let j = 0; j <= 10; j++) for (let i = 0; i <= 10; i++) { const v = Math.round(level[((oz - Z0) / L + j) * LW + (ox - X0) / L + i] * 50); w.i(v - l); l = v; } } part('water');
  w.u(t.land.length); for (const q of t.land) { w.u8(q.k); w.u(q.g.length); for (const g of q.g) { w.u(g.length); w.line(g, 0.25, ox, oz); } } part('land');
  t.roads.sort((a, b) => b.k - a.k); w.u(t.roads.length); for (const r of t.roads) { w.u8(r.k | (r.one << 4) | (r.ramp << 5) | (r.dirt ? 64 : 0)); w.u8(Math.round(r.half * 10)); w.u8(Math.round(r.walk * 10)); w.u(r.p.length); w.line(r.p, 0.25, ox, oz); } w.u(t.runway.length); for (const r of t.runway) { w.u8(r.half); w.u(r.p.length); w.line(r.p, 0.5, ox, oz); } part('roads');
  w.u(t.decks.length); for (const r of t.decks) { w.u8(r.kind | (r.up << 3) | (r.ramp ? 64 : 0)); w.u8(Math.round(r.half * 10)); w.u(r.p.length); w.line(r.p, 0.25, ox, oz); let y = 0; for (const v of r.p) { const q = Math.round(v[2] * 20); w.i(q - y); y = q; } } part('decks');
  w.u(t.rails.length); for (const r of t.rails) { w.u8(r.tram ? 1 : r.mono ? 2 : 0); w.u(r.p.length); w.line(r.p, 0.25, ox, oz); } part('rails');
  w.u(t.arms.length); for (const j of t.arms) { w.line([[j.x, j.z]], 0.25, ox, oz); w.u(j.arms.length); for (const a of j.arms) { w.line([[a.x, a.z]], 0.25, j.x, j.z); w.u8(ang(a.a / 2)); w.u8(Math.round(a.half * 10)); w.u8(a.big ? 1 : 0); } } part('arms');
  t.rect.sort((a, b) => morton(a.x - ox, a.z - oz) - morton(b.x - ox, b.z - oz) || a.z - b.z); const R = t.rect; w.u(R.length); let x = 0, z = 0; for (const b of R) { const v = Math.round((b.x - ox) * 10); w.i(v - x); x = v; } for (const b of R) { const v = Math.round((b.z - oz) * 10); w.i(v - z); z = v; } for (const b of R) w.u(b.w * 10); for (const b of R) w.u(b.d * 10); for (const b of R) w.u8(ang(b.a)); for (const b of R) w.u(b.h * 5); for (const b of R) w.u8(b.seed); part('rect');
  w.u(t.poly.length); for (const b of t.poly) { w.u(b.h * 5); w.u8(b.seed); w.u(b.rings.length); for (const g of b.rings) { w.u(g.length); w.line(g, 0.1, ox, oz); } } part('poly');
  const out = gzipSync(w.done(), { level: 9 }); bytes += out.length; fs.writeFileSync(path.join(DIST, 't', `${t.i}_${t.j}.bin`), out); index.push([t.i, t.j, t.rect.length + t.poly.length, t.ward]); count += t.rect.length + t.poly.length;
}
log(`${index.length} ô, ${count} nhà, ${(bytes / 1e6).toFixed(1)} MB`, Object.entries(size).map(([k, v]) => `${k} ${(v / 1e6).toFixed(1)}`).join(', '));

// ——— Tệp chung ———
const near2 = (p, q, r) => Math.hypot(p.x - q.x, p.z - q.z) < r, stations = [];
for (const [ja, list] of stops) { const left = [...list]; while (left.length) { const g = [left.shift()]; for (let i = 0; i < left.length;) if (g.some((q) => near2(q, left[i], 550))) { g.push(left.splice(i, 1)[0]); i = 0; } else i++; const x = g.reduce((s, q) => s + q.x, 0) / g.length, z = g.reduce((s, q) => s + q.z, 0) / g.length, wd = wardAt(x, z); if (!wd || g.every((q) => q.tram && !/^(三ノ輪橋|早稲田|王子駅前|大塚駅前|鬼子母神前|荒川遊園地前|町屋駅前|熊野前|飛鳥山)$/.test(ja)) || /神社|本堂|寺務所|駐車場/.test(ja)) continue; const raw = g.map((q) => q.kana).find(Boolean) ?? STATION_KANA[ja] ?? ''; const kana = hira(raw).replace(/えき$/, '').replace(/[\s（(].*$/, '') || (STATION_KANA[ja] ?? ''); if (!kana) console.log('thiếu kana ga', ja); const latin = g.map((q) => q.latin).find((s) => s && /[āīūēōĀĪŪĒŌ]/.test(s)); stations.push({ ja, kana, romaji: (latin ?? romaji(kana)).replace(/ ?(eki|Station)$/i, ''), x: Math.round(x), z: Math.round(z), w: wd - 1, n: g.length }); } }
stations.sort((a, b) => b.n - a.n);
const post = new Map(); for (const l of fs.readFileSync(path.join(RAW, 'post', 'tokyo.csv'), 'utf8').split('\n')) { const c = l.split(',').map((v) => v.replace(/^"|"$/g, '')); const ja = c[8].replace(/（.*/, ''), k = `${ja}|${Number(c[0]) - 13100}`; if (!post.has(k)) post.set(k, hira(c[5].replace(/（.*/, ''))); }
const kanaOf = new Map(places.filter((p) => p.kana).map((p) => [chome(p.ja)[0] + '|' + wardAt(...p.at), chome(p.ja)[1] ? hira(p.kana).replace(/(いっ|に|さん|よん|し|ご|ろく|なな|しち|はっ|きゅう|く|じゅっ|じっ|じゅう.*?)?ちょうめ$/, '') : hira(p.kana)])), areas = []; let bare = 0;
for (const p of places) { const w = wardAt(...p.at); if (!w || !p.ja) continue; const [base, no, noKana] = chome(p.ja), k = post.get(`${base}|${w}`) ?? kanaOf.get(`${base}|${w}`); if (!k) bare++; if (p.quarter && places.some((q) => q !== p && !q.quarter && chome(q.ja)[0] === base && chome(q.ja)[1] && Math.hypot(q.at[0] - p.at[0], q.at[1] - p.at[1]) < 1500)) continue; areas.push([Math.round(p.at[0]), Math.round(p.at[1]), base, k ? k.trim() : '', no, noKana, w - 1]); }
log(`${stations.length} ga, ${areas.length} tên khu (${bare} thiếu kana)`);
const Q = 10, flat = (g) => { const o = []; let x = 0, z = 0; for (const p of g) { const a = Math.round(p[0] / Q), b = Math.round(p[1] / Q); o.push(a - x, b - z); x = a; z = b; } return o; }, thin = (list, tol, min) => list.map((g) => simplify(g, tol)).filter((g) => g.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - g[i - 1][0], p[1] - g[i - 1][1]) : 0), 0) > min).map(flat);
const inCity = (g) => g.some((p) => p[0] > X0 && p[0] < X1 && p[1] > Z0 && p[1] < Z1), shapes = (list, min, tol) => list.filter((l) => l.g.some((r) => area(r) > min) && inCity(l.g[0])).map((l) => l.g.filter((r) => area(r) > min / 6).map((r) => ring(r, tol)).filter((r) => r.length > 2).map(flat)).filter((l) => l.length);
/** Nối các đoạn rời của cùng một tuyến cho bản đồ gọn hơn. */
const join = (list) => { const ends = new Map(), k = (p) => `${Math.round(p[0] / 2)},${Math.round(p[1] / 2)}`, used = new Set(); list.forEach((l, i) => { for (const e of [l[0], l[l.length - 1]]) (ends.get(k(e)) ?? ends.set(k(e), []).get(k(e))).push(i); }); const out = []; list.forEach((l, i) => { if (used.has(i)) return; used.add(i); let p = [...l]; for (const rev of [0, 1]) { if (rev) p.reverse(); for (;;) { const e = p[p.length - 1], n = (ends.get(k(e)) ?? []).find((j) => !used.has(j)); if (n === undefined) break; used.add(n); const q = list[n]; p.push(...(k(q[0]) === k(e) ? q.slice(1) : [...q].reverse().slice(1))); } } out.push(p); }); return out; };
const map = { water: shapes(water, 2500, 6), park: shapes(land.filter((l) => l.k <= 4 || l.k === 10), 9000, 10), rail: thin(join(rails.filter((r) => !r.tram).map((r) => r.p)), 14, 260), motor: thin(join(lines.filter((l) => l.k === 0 && !l.ramp).map((l) => l.p)), 12, 300), road: thin(join(lines.filter((l) => l.k === 1 && !l.ramp).map((l) => l.p)), 12, 300), minor: thin(join(lines.filter((l) => l.k === 2 && !l.ramp).map((l) => l.p)), 14, 350) };
const wardInfo = wards.map((w) => { const g = w.rings.sort((a, b) => area(b) - area(a)); let sx = 0, sz = 0, n = 0; const b = bounds(g[0]); for (let x = b.x0; x < b.x1; x += 60) for (let z = b.z0; z < b.z1; z += 60) if (inside(g[0], x, z) && !isWet(x, z)) { sx += x; sz += z; n++; } return { ja: w.ja, x: Math.round(sx / n), z: Math.round(sz / n), rings: g.map((r) => flat(ring(r, 12))) }; });
const FD = 200, far = []; for (let z = Z0; z <= Z1; z += FD) for (let x = X0; x <= X1; x += FD) far.push(Math.round(ground(x, z) * 10));
fs.writeFileSync(path.join(DIST, 'city.bin'), gzipSync(JSON.stringify({ v: 1, tiles: index, wards: wardInfo, stations, areas, map, far: { x0: X0, z0: Z0, step: FD, w: (X1 - X0) / FD + 1, h: (Z1 - Z0) / FD + 1, y: far.map((v, i) => v - (i ? far[i - 1] : 0)) } }), { level: 9 }));
{ // nhà cao thấy từ xa, gom theo ô 4 km
  const w = new Writer(), c = new Map(); for (const b of sky) { const k = `${Math.floor(b.x / 4000)},${Math.floor(b.z / 4000)}`; (c.get(k) ?? c.set(k, []).get(k)).push(b); } w.u(c.size); for (const [k, l] of c) { const [i, j] = k.split(',').map(Number); w.i(i); w.i(j); w.u(l.length); l.sort((a, b) => a.x - b.x); let x = 0, z = 0; for (const b of l) { const u = Math.round(b.x - i * 4000), v = Math.round(b.z - j * 4000); w.i(u - x); w.i(v - z); x = u; z = v; w.u(b.w); w.u(b.d); w.u8(ang(b.a)); w.u(b.h); w.i(b.y); w.u8(b.seed); } } fs.writeFileSync(path.join(DIST, 'sky.bin'), gzipSync(w.done(), { level: 9 })); log(`${sky.length} nhà từ 31 m trở lên`);
}
{ // ảnh nền xa 40 m một điểm: đỏ = mật độ nhà, lục = cây xanh, lam = nước
  const F = 40, W = (X1 - X0) / F, H = (Z1 - Z0) / F, rgb = new Uint8Array(W * H * 3), g = new Uint8Array(RW * RH); for (const l of land) if ([1, 2, 3, 4, 7, 10, 12].includes(l.k)) fill(l.g, P, RW, RH, (i) => { g[i] = 1; });
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let b = 0, v = 0, w = 0; for (let q = 0; q < 10; q++) for (let p = 0; p < 10; p++) { const k = (j * 10 + q) * RW + i * 10 + p; v += g[k]; w += wet[k] ? 1 : 0; if (isBuilt(X0 + i * F + p * 4 + 2, Z0 + j * F + q * 4 + 2)) b++; } const o = (j * W + i) * 3; rgb[o] = b * 2.55; rgb[o + 1] = v * 2.55; rgb[o + 2] = w * 2.55; }
  const raw = Buffer.alloc((W * 3 + 1) * H); for (let j = 0; j < H; j++) { let q = j * (W * 3 + 1); raw[q++] = 1; for (let i = 0; i < W * 3; i++) raw[q++] = rgb[j * W * 3 + i] - (i > 2 ? rgb[j * W * 3 + i - 3] : 0); }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t, 'latin1'), d]); let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE((c ^ 0xffffffff) >>> 0, b.length + 4); return o; }, ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(path.join(DIST, 'far.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
for (const f of ['city.bin', 'sky.bin', 'far.png']) log(f, (fs.statSync(path.join(DIST, f)).size / 1e3).toFixed(0), 'KB');
log('cao nhất:', tall.sort((a, b) => b.h - a.h).slice(0, 8).map((b) => `${b.h.toFixed(0)} m @ ${b.x.toFixed(0)},${b.z.toFixed(0)}`).join(' · '));
