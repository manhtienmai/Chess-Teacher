// node tools/tower/bake.mjs   Sinh src/world/regions/shiba/map-data.json từ dữ liệu gốc trong source/. Chạy lại luôn ra tệp giống hệt.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT } from './lib.mjs';
import { SOURCE, bounds, osm, terrain } from './geo.mjs';

export const FILE = path.join(ROOT, 'src/world/regions/shiba/map-data.json');
/** Vùng dựng chi tiết và vòng nhà bên ngoài. */
const INNER = { x0: -690, x1: 134, z0: -300, z1: 380 }, OUTER = { x0: -860, x1: 330, z0: -480, z1: 560 };
const HOUSE = ['office', 'shop', 'hotel', 'house', 'flats', 'shophouse', 'public', 'other', 'roof', 'temple'], USE = { 業務施設: 0, 商業施設: 1, 宿泊施設: 2, 商業系複合施設: 1, 住宅: 3, 共同住宅: 4, 店舗等併用住宅: 5, 店舗等併用共同住宅: 5, 作業所併用住宅: 5, 官公庁施設: 6, 文教厚生施設: 6 };
const ROAD = ['trunk', 'primary', 'secondary', 'tertiary', 'street', 'service', 'viaduct'], WAY = ['footway', 'sidewalk', 'crossing', 'steps'], LINE = ['wall', 'retaining', 'fence', 'hedge', 'guard', 'trees', 'bollard'];
const AREA = ['forest', 'grass', 'park', 'water', 'cemetery', 'parking', 'sand', 'building-site', 'pool', 'precinct'], POINT = ['tree', 'lamp', 'signal', 'bus', 'toro', 'memorial', 'pole'];
/** Công trình dựng riêng: mã trong game → mã OSM. */
export const MARKS = { foot: 4247312, daiden: 751591140, ankoku: 30515970, sanmon: 30516556, bell: 411407338, kyozo: 36810807, kaikan: 36810736, kosho: 30516382, enko: 604914158, jiun: 36810808, kuromon: 411271985, taitoku: 87439175, inuki: 751612410, nishimuki: 751591143, shien: 609669465, niten: 1427083500, onarimon: 1486519713, daimon: 411383314, prince: 30519438, parktower: 87439168, kikai: 150858358, nyoirin: 222753174, koban: 222758640, shibusawa: 150858334, shiba32: 150858786, meitoku: 36930488, sanko: 313825516, kumano: 609675991 };
/** Đường có tên trong spec: các đoạn OSM nối liền. */
const NAMED = { tower: [1030284188, 91596807], drop: [1030284190, 1030284189], slope: [30526238, 749332463], back: [30515649], daimon: [411383316, 411388983, 1326058953] };

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Dãy số nguyên → chuỗi VLQ như trong source map: số nhỏ chiếm một ký tự. */
const vlq = (list) => { let s = ''; for (const n of list) { let v = n < 0 ? (-n << 1) | 1 : n << 1; do { let d = v & 31; v >>>= 5; if (v) d |= 32; s += B64[d]; } while (v); } return s; };
const dm = (v) => Math.round(v * 10), hits = (b, r) => b.x1 > r.x0 && b.x0 < r.x1 && b.z1 > r.z0 && b.z0 < r.z1, within = (b, r) => b.x > r.x0 && b.x < r.x1 && b.z > r.z0 && b.z < r.z1;
/** Douglas–Peucker. */
const thin = (g, tol) => { if (g.length < 3) return g; const [a, b] = [g[0], g[g.length - 1]], ux = b[0] - a[0], uz = b[1] - a[1], l = Math.hypot(ux, uz); let k = 0, m = 0; for (let i = 1; i < g.length - 1; i++) { const d = l < 1e-6 ? Math.hypot(g[i][0] - a[0], g[i][1] - a[1]) : Math.abs((g[i][0] - a[0]) * uz - (g[i][1] - a[1]) * ux) / l; if (d > m) { m = d; k = i; } } return m > tol ? [...thin(g.slice(0, k + 1), tol).slice(0, -1), ...thin(g.slice(k), tol)] : [a, b]; };
const ring = (g, tol) => { const r = g.slice(0, -1); if (r.length < 5) return r; const far = r.reduce((m, p, i) => (Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) > Math.hypot(r[m][0] - r[0][0], r[m][1] - r[0][1]) ? i : m), 0); return [...thin(r.slice(0, far + 1), tol).slice(0, -1), ...thin([...r.slice(far), r[0]], tol).slice(0, -1)]; };

export function bake() {
  const E = osm(), ground = terrain(), tall = JSON.parse(fs.readFileSync(path.join(SOURCE, 'heights.json'), 'utf8')).of, num = (v, d) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
  // ——— Địa hình: lưới 4 m trong khu chơi, 12 m ngoài vòng nhà. Ô thiếu số đo lấy theo ô có số đo gần nhất.
  const grid = (r, step) => {
    const nx = Math.floor((r.x1 - r.x0) / step) + 1, nz = Math.floor((r.z1 - r.z0) / step) + 1; let h = Array.from({ length: nx * nz }, (_, k) => ground(r.x0 + (k % nx) * step, r.z0 + Math.floor(k / nx) * step));
    while (h.includes(null)) h = h.map((v, k) => { if (v !== null) return v; const i = k % nx, near = [i > 0 ? h[k - 1] : null, i < nx - 1 ? h[k + 1] : null, h[k - nx] ?? null, h[k + nx] ?? null].filter((q) => q !== null); return near.length ? near.reduce((a, b) => a + b, 0) / near.length : null; });
    // Dự đoán mỗi ô từ ba ô đã biết (mặt phẳng) rồi chỉ ghi phần sai: địa hình trơn nên hầu hết là 0, ±1
    const q = h.map(dm), out = q.map((v, k) => { const i = k % nx, a = i ? q[k - 1] : 0, b = k >= nx ? q[k - nx] : 0, c = i && k >= nx ? q[k - nx - 1] : 0; return v - (i && k >= nx ? a + b - c : a || b); });
    return { x0: r.x0, z0: r.z0, step, nx, nz, d: vlq(out) };
  };
  const cur = { x: 0, z: 0 }, put = (out, g) => { for (const [x, z] of g) { const X = dm(x), Z = dm(z); out.push(X - cur.x, Z - cur.z); cur.x = X; cur.z = Z; } }, start = () => { cur.x = cur.z = 0; };
  /** Gom theo ô 60 m để hiệu toạ độ giữa hai vật liền nhau nhỏ. */
  const near = (l) => l.map((o) => ({ o, b: bounds(o.g) })).sort((a, b) => Math.floor(a.b.x / 60) - Math.floor(b.b.x / 60) || Math.floor(a.b.z / 60) - Math.floor(b.b.z / 60) || a.b.x - b.b.x || a.b.z - b.b.z || a.o.id - b.o.id).map((q) => q.o);

  // ——— Nhà ———
  const custom = new Map(Object.entries(MARKS).map(([k, id]) => [id, k])), houses = [];
  for (const e of E) {
    if (!e.tags.building || e.type === 'node' || e.tags.type === 'building' || e.pts.length < 4 || e.tags.name === '東京タワー' || +e.tags.layer < 0) continue; const b = bounds(e.pts); if (!within(b, OUTER)) continue;
    const near = within(b, INNER), g = ring(e.pts, near ? 0.25 : 0.6); if (g.length < 3) continue; const t = tall[(e.type === 'relation' ? 'r' : 'w') + e.id], y = ground(b.x, b.z) ?? 5, type = e.tags.building;
    const kind = ['roof'].includes(type) ? 8 : ['temple', 'shrine'].includes(type) ? 9 : ['house', 'detached'].includes(type) ? 3 : ['apartments', 'residential'].includes(type) ? 4 : ['office'].includes(type) ? 0 : ['hotel'].includes(type) ? 2 : ['retail', 'commercial', 'supermarket'].includes(type) ? 1 : ['school', 'hospital', 'kindergarten', 'church', 'public'].includes(type) ? 6 : t ? USE[t[6]] ?? 7 : 7;
    const small = b.x1 - b.x0 < 5 && b.z1 - b.z0 < 5, roof = t ? t[3] : y + (kind === 8 ? 3.5 : kind === 9 || small ? 3.5 : 8), top = t ? t[5] : roof, high = t ? t[4] : roof; houses.push({ id: e.id, g, kind, floors: t && t[7] < 90 ? t[7] : 0, roof, high, top });
  }
  const H = near(houses), hs = [H.length], marks = {}; start(); H.forEach((h, i) => { const k = custom.get(h.id); if (k) marks[k] = i; hs.push(h.kind, h.floors, dm(h.roof), dm(h.high) - dm(h.roof), dm(h.top) - dm(h.high), h.g.length); put(hs, h.g); });

  // ——— Đường xe, lối đi bộ ———
  const under = (t) => t.tunnel === 'yes' || +t.layer < 0 || +t.level < 0 || t.indoor === 'yes', roads = [], ways = [], lines = [], areas = [], points = [];
  const RC = { motorway: 6, motorway_link: 6, trunk: 0, trunk_link: 0, primary: 1, primary_link: 1, secondary: 2, secondary_link: 2, tertiary: 3, tertiary_link: 3, residential: 4, unclassified: 4, living_street: 4, service: 5 };
  for (const e of E) {
    const t = e.tags, h = t.highway; if (e.type === 'node') continue; const b = e.pts.length ? bounds(e.pts) : null; if (!b) continue;
    if (h && !under(t) && t.area !== 'yes') {
      if (h in RC && hits(b, OUTER)) { const lanes = num(t.lanes, 0), one = t.oneway === 'yes' ? 1 : 0, c = RC[h] === 6 && !(t.bridge || +t.layer > 0) ? 1 : RC[h]; if (c === 5 && !hits(b, INNER)) continue; const width = num(t.width, 0) || (lanes ? lanes * 3.1 + 0.8 : [9.6, one ? 9.6 : 12, 9.6, 6.6, one ? 4.4 : 5.4, 3.6, 8][c]); roads.push({ id: e.id, g: thin(e.pts, hits(b, INNER) ? 0.25 : 0.8), c, lanes, one, width: lanes > 1 && num(t.width, 9) < lanes * 2.8 ? lanes * 3.1 + 0.8 : width, high: t.bridge ? num(t.layer, 1) : 0 }); }
      else if (['footway', 'path', 'pedestrian', 'steps', 'cycleway'].includes(h) && hits(b, INNER)) { const c = h === 'steps' ? 3 : t.footway === 'crossing' ? 2 : t.footway === 'sidewalk' ? 1 : 0; ways.push({ id: e.id, g: thin(e.pts, 0.3), c, width: num(t.width, h === 'pedestrian' ? 5 : 0), steps: c === 3 ? num(t.step_count, 0) : 0, high: t.bridge === 'yes' ? 1 : 0 }); }
    }
    const lc = t.barrier === 'wall' || t.barrier === 'city_wall' ? 0 : t.barrier === 'retaining_wall' ? 1 : t.barrier === 'fence' ? 2 : t.barrier === 'hedge' ? 3 : t.barrier === 'guard_rail' ? 4 : t.natural === 'tree_row' ? 5 : t.barrier === 'bollard' ? 6 : -1;
    if (lc >= 0 && hits(b, INNER) && num(t.height, 1) < 20) lines.push({ id: e.id, g: thin(e.pts, 0.25), c: lc, tall: num(t.height, [2, 1.2, 1.2, 0.9, 0.8, 6, 0.8][lc]) });
    const ac = t.landuse === 'forest' || t.natural === 'wood' ? 0 : t.landuse === 'grass' || t.landuse === 'greenfield' || t.leisure === 'garden' ? 1 : t.leisure === 'park' ? 2 : t.natural === 'water' ? 3 : t.landuse === 'cemetery' || t.amenity === 'grave_yard' ? 4 : t.amenity === 'parking' && t.parking !== 'underground' ? 5 : t.landuse === 'recreation_ground' ? 6 : t.landuse === 'construction' ? 7 : t.leisure === 'swimming_pool' ? 8 : t.landuse === 'religious' || (t.amenity === 'place_of_worship' && !t.building) ? 9 : -1;
    if (ac >= 0 && hits(b, OUTER)) for (const o of e.outer ?? [e.pts]) if (o.length > 3 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 0.5) areas.push({ id: e.id, g: ring(o, hits(b, INNER) ? 0.5 : 1.5), c: ac });
  }
  for (const e of E) { if (e.type !== 'node') continue; const t = e.tags, [x, z] = e.pts[0]; if (x < INNER.x0 || x > INNER.x1 || z < INNER.z0 || z > INNER.z1 || under(t)) continue; const c = t.natural === 'tree' ? 0 : t.highway === 'street_lamp' || t.man_made === 'lamp' ? 1 : t.highway === 'traffic_signals' ? 2 : t.highway === 'bus_stop' ? 3 : t.historic === 'toro' ? 4 : ['memorial', 'monument', 'wayside_shrine'].includes(t.historic) ? 5 : t.man_made === 'flagpole' ? 6 : -1; if (c >= 0) points.push({ id: e.id, g: e.pts, c, extra: c === 0 && /Ginkgo/i.test(t.species ?? t.taxon ?? '') ? 1 : 0 }); }
  const list = (l, head) => { const L = near(l), s = [L.length]; start(); for (const o of L) { s.push(...head(o), o.g.length); put(s, o.g); } return vlq(s); };

  const byId = new Map(E.filter((e) => e.type === 'way').map((e) => [e.id, e.pts])), named = {};
  for (const [k, ids] of Object.entries(NAMED)) { let g = []; for (const id of ids) { const p = byId.get(id), flip = g.length && Math.hypot(g[g.length - 1][0] - p[0][0], g[g.length - 1][1] - p[0][1]) > Math.hypot(g[g.length - 1][0] - p[p.length - 1][0], g[g.length - 1][1] - p[p.length - 1][1]); const q = flip ? [...p].reverse() : p; if (g.length && Math.hypot(g[g.length - 1][0] - q[0][0], g[g.length - 1][1] - q[0][1]) > 1) throw new Error(`Đường ${k}: đoạn ${id} không nối liền`); g = g.length ? g.concat(q.slice(1)) : [...q]; } named[k] = thin(g, 0.15).map((p) => p.map((v) => Math.round(v * 10) / 10)); }
  for (const k of Object.keys(MARKS)) if (!(k in marks) && k !== 'foot') throw new Error('Không thấy móng của ' + k);

  const foot = ring(byId.get(MARKS.foot) ?? E.find((e) => e.id === MARKS.foot).pts, 0.2).map((p) => p.map((v) => Math.round(v * 10) / 10));
  return JSON.stringify({
    license: 'Tệp này rút từ OpenStreetMap, © OpenStreetMap contributors, theo giấy phép ODbL 1.0 (https://opendatacommons.org/licenses/odbl/). Chiều cao nhà: 国土交通省 PLATEAU を加工して作成. Địa hình: 国土地理院 標高タイル を加工して作成.',
    frame: '+Z = 34°, +X = 304°, gốc ở tâm Tháp Tokyo, y = mực nước biển − 3 m. Số nguyên theo đề-xi-mét, mã hoá VLQ.',
    kinds: { house: HOUSE, road: ROAD, way: WAY, line: LINE, area: AREA, point: POINT },
    land: [grid({ x0: INNER.x0 - 6, x1: INNER.x1 + 2, z0: INNER.z0, z1: INNER.z1 }, 4), grid(OUTER, 12)],
    marks, foot, named, houses: vlq(hs),
    roads: list(roads, (o) => [o.c, o.lanes, o.one, dm(o.width), o.high]), ways: list(ways, (o) => [o.c, dm(o.width), o.steps, o.high]), lines: list(lines, (o) => [o.c, dm(o.tall)]), areas: list(areas, (o) => [o.c]), points: list(points, (o) => [o.c, o.extra]),
  }, null, 0).replace(/,"(land|marks|foot|named|houses|roads|ways|lines|areas|points|kinds|frame)":/g, ',\n"$1":') + '\n';
}
if (process.argv[1]?.endsWith('bake.mjs')) {
  const s = bake(); fs.writeFileSync(FILE, s); const d = JSON.parse(s), z = (v) => (zlib.gzipSync(v, { level: 9 }).length / 1024).toFixed(1) + ' KB';
  console.log(`${path.relative(ROOT, FILE)}: ${(s.length / 1024).toFixed(0)} KB, nén ${z(s)}`, Object.fromEntries(['houses', 'roads', 'ways', 'lines', 'areas', 'points'].map((k) => [k, z(d[k])])), 'địa hình', d.land.map((l) => `${l.nx}×${l.nz} ${z(l.d)}`).join(', '));
}
