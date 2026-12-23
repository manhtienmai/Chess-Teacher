// node tools/city/fetch.mjs [osm|ward|plateau|dem|post]   Tải dữ liệu mở của 23 quận Tokyo về .check/tokyo-raw. Chạy lại thì chỉ tải phần còn thiếu.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { BOUNDS, RAW, WARDS, slippy } from './geo.mjs';

const want = process.argv.slice(2), has = (k) => !want.length || want.includes(k), UA = 'sakura-machi-bake/1.0', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const put = (f, b) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f); };
/** Chạy `n` việc cùng lúc, thử lại tối đa sáu lần. */
async function pool(jobs, n, name) {
  let i = 0, done = 0, t = Date.now();
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < jobs.length) { const job = jobs[i++]; for (let k = 0; ; k++) { try { await job(); break; } catch (e) { if (k > 5) throw e; await sleep(1500 * 2 ** k); } } if (++done % 100 === 0 || Date.now() - t > 20000) { t = Date.now(); console.log(`${name}: ${done}/${jobs.length}`); } }
  }));
  console.log(`${name}: xong ${jobs.length}`);
}
const tile = (url, file) => async () => {
  if (fs.existsSync(file)) return; const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
  if (r.status === 404) return put(file, Buffer.alloc(0)); if (!r.ok) throw new Error(`${r.status} ${url}`); put(file, Buffer.from(await r.arrayBuffer()));
};
const tiles = (z) => { const [x0, y0] = slippy(BOUNDS.lat1, BOUNDS.lon0, z).map(Math.floor), [x1, y1] = slippy(BOUNDS.lat0, BOUNDS.lon1, z).map(Math.floor), out = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([x, y]); return out; };

// OpenStreetMap lấy qua ô vector của OpenFreeMap (lược đồ OpenMapTiles, ô cấp 14 rộng 2 km, độ mịn 0,5 m): máy chủ Overpass hay quá tải và 23 quận quá lớn để hỏi từng phần.
if (has('osm')) {
  const meta = path.join(RAW, 'osm', 'planet.json'); if (!fs.existsSync(meta)) { const r = await fetch('https://tiles.openfreemap.org/planet', { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(`${r.status} planet`); put(meta, await r.text()); }
  const url = JSON.parse(fs.readFileSync(meta, 'utf8')).tiles[0]; // địa chỉ có ngày của bản OSM: giữ lại để mọi ô cùng một bản
  await pool(tiles(14).map(([x, y]) => tile(url.replace('{z}', 14).replace('{x}', x).replace('{y}', y), path.join(RAW, 'osm', `${x}-${y}.pbf`))), 4, 'osm');
}
// Ranh giới 23 quận: Nominatim cho cả đa giác. Mỗi giây một câu hỏi theo quy định của máy chủ.
if (has('ward')) for (const w of WARDS) {
  const file = path.join(RAW, 'ward', `${w}.json`); if (fs.existsSync(file)) continue;
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&polygon_geojson=1&countrycodes=jp&limit=1&q=${encodeURIComponent(`東京都${w}`)}`, { headers: { 'User-Agent': UA } }), j = await r.json();
  if (!r.ok || !/Polygon/.test(j[0]?.geojson?.type)) throw new Error(`${w}: ${r.status} ${JSON.stringify(j).slice(0, 200)}`); put(file, JSON.stringify(j[0])); console.log(w, j[0].display_name, j[0].geojson.type); await sleep(1300);
}
if (has('plateau')) await pool(tiles(16).map(([x, y]) => tile(`https://indigo-lab.github.io/plateau-tokyo23ku-building-mvt-2020/16/${x}/${y}.pbf`, path.join(RAW, 'plateau', `${x}-${y}.pbf`))), 8, 'plateau');
if (has('dem')) await pool(tiles(15).map(([x, y]) => tile(`https://cyberjapandata.gsi.go.jp/xyz/dem5a_png/15/${x}/${y}.png`, path.join(RAW, 'dem', `${x}-${y}.png`))), 6, 'dem');
// Cách đọc chính thức của mọi tên phố: bảng mã bưu chính của Japan Post (không giữ bản quyền). Chỉ giữ các dòng của 23 quận.
if (has('post')) {
  const file = path.join(RAW, 'post', 'tokyo.csv'); if (!fs.existsSync(file)) {
    const r = await fetch('https://www.post.japanpost.jp/service/search/zipcode/download/utf/zip/utf_ken_all.zip', { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(`${r.status} mã bưu chính`); const b = Buffer.from(await r.arrayBuffer());
    const end = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), dir = b.readUInt32LE(end + 16), size = b.readUInt32LE(dir + 20), at = b.readUInt32LE(dir + 42), from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28); // tệp nén chỉ chứa một bảng
    const rows = zlib.inflateRawSync(b.subarray(from, from + size)).toString('utf8').split(/\r?\n/).filter((l) => /^131[012]\d,/.test(l)); put(file, rows.join('\n')); console.log('mã bưu chính:', rows.length, 'tên phố');
  }
}
