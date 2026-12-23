// npm run check:city [-- phần...]   Kiểm tra thành phố Tokyo và bộ sưu tập nắp cống. `--all`: phần `travel` thử đủ mọi ga thay vì các ga chính (khoảng 15 phút).
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { OUT, ROOT, launch, open, server } from '../tower/lib.mjs';
import { project } from './geo.mjs';

const args = process.argv.slice(2), all = args.includes('--all'), PARTS = ['data', 'walk', 'budget', 'travel', 'covers', 'collect'], want = args.filter((a) => !a.startsWith('--')).length ? args.filter((a) => !a.startsWith('--')) : PARTS;
for (const p of want) if (!PARTS.includes(p)) { console.error(`Không có phần "${p}". Có: ${PARTS.join(', ')}`); process.exit(2); }
const DIR = path.join(ROOT, 'public/tokyo'), city = JSON.parse(gunzipSync(fs.readFileSync(path.join(DIR, 'city.bin')))), places = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/covers/places.json'), 'utf8'));
const { ALL, COVERS, FAR, WARDS } = await import('../../src/covers/data.ts');
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), m = (v) => `${Math.round(v)} m`;

/** Khoảng cách trên mặt elip WGS84 (công thức Lambert), tính độc lập với phép chiếu của game. */
function geodesic([a1, o1], [a2, o2]) {
  const R = 6378137, f = 1 / 298.257223563, r = Math.PI / 180, b1 = Math.atan((1 - f) * Math.tan(a1 * r)), b2 = Math.atan((1 - f) * Math.tan(a2 * r)), h = Math.sin((b2 - b1) / 2) ** 2 + Math.cos(b1) * Math.cos(b2) * Math.sin(((o2 - o1) * r) / 2) ** 2, s = 2 * Math.asin(Math.sqrt(h)), P = (b1 + b2) / 2, Q = (b2 - b1) / 2;
  const X = (s - Math.sin(s)) * ((Math.sin(P) * Math.cos(Q)) / Math.cos(s / 2)) ** 2, Y = (s + Math.sin(s)) * ((Math.cos(P) * Math.sin(Q)) / Math.sin(s / 2)) ** 2; return R * (s - (f / 2) * (X + Y));
}

/** Toạ độ thật của các mốc quen thuộc, và chiều cao đo từ trên không của vài toà nhà (kể cả ăng ten trên mái). */
const MARKS = { 東京: [35.681236, 139.767125], 新宿: [35.690921, 139.700258], 渋谷: [35.658034, 139.701636], 上野: [35.713768, 139.777254], 池袋: [35.729503, 139.7109], 品川: [35.628471, 139.73876], 浅草: [35.7118, 139.7966], 羽田空港: null, 錦糸町: [35.696803, 139.814242], 北千住: [35.749677, 139.804872] };
const TOWERS = [['Tòa thị chính Tokyo', 35.6896, 139.6917, 235, 270], ['Tháp Docomo Yoyogi', 35.6844, 139.7032, 235, 275], ['Tokyo Midtown', 35.6664, 139.7315, 240, 256], ['Roppongi Hills', 35.6604, 139.7292, 232, 255], ['Sunshine 60', 35.7294, 139.7182, 220, 245], ['Azabudai Hills', 35.6609, 139.7407, 320, 332], ['Tokyu Kabukicho', 35.6959, 139.7006, 215, 230]];

async function data() {
  const bad = [], notes = [], { decode } = await import('../../src/world/regions/tokyo/format.ts'); let homes = 0, size = 0; const files = fs.readdirSync(path.join(DIR, 't')), peak = TOWERS.map(() => 0), at = TOWERS.map(([, a, o]) => project(a, o));
  if (files.length !== city.tiles.length) bad.push(`city.bin ghi ${city.tiles.length} ô nhưng thư mục có ${files.length} tệp`);
  for (const f of files) {
    const b = fs.readFileSync(path.join(DIR, 't', f)); size += b.length; const [i, j] = f.replace('.bin', '').split('_').map(Number); let t; try { t = decode(gunzipSync(b)); } catch (e) { bad.push(`${f}: ${e.message}`); continue; }
    homes += t.n + t.polys.length; for (const v of t.dem) if (!(v > -8 && v < 95)) { bad.push(`${f}: độ cao mặt đất vô lý ${v}`); break; }
    at.forEach((p, k) => { const x = p[0] - i * 1000, z = p[1] - j * 1000; if (x < -90 || z < -90 || x > 1090 || z > 1090) return; for (let q = 0; q < t.n; q++) if (Math.hypot(t.x[q] - x, t.z[q] - z) < 90) peak[k] = Math.max(peak[k], t.h[q]); for (const p2 of t.polys) if (Math.hypot(p2.rings[0][0] - x, p2.rings[0][1] - z) < 90) peak[k] = Math.max(peak[k], p2.h); });
  }
  if (files.length < 950) bad.push(`chỉ có ${files.length} ô`); if (homes < 1.9e6) bad.push(`chỉ có ${homes} nhà`); if (size > 36e6) bad.push(`dữ liệu ô nặng ${(size / 1e6).toFixed(1)} MB`);
  if (city.wards.length !== 23) bad.push(`${city.wards.length} quận`); const mute = city.stations.filter((s) => !s.kana || !s.romaji); if (mute.length) bad.push(`ga thiếu cách đọc: ${mute.map((s) => s.ja).join(' ')}`);
  notes.push(`${files.length} ô 1 km, ${homes.toLocaleString('vi')} nhà, ${city.stations.length} ga, ${(size / 1e6).toFixed(1)} MB`);
  TOWERS.forEach(([n, , , lo, hi], k) => { if (peak[k] < lo || peak[k] > hi) bad.push(`${n} cao ${peak[k].toFixed(0)} m, đáng ra ${lo} tới ${hi}`); }); notes.push(`chiều cao: ${TOWERS.map(([n], k) => `${n} ${peak[k].toFixed(0)} m`).join(', ')}`);
  // Tỉ lệ: so khoảng cách trong game với khoảng cách trên mặt Trái Đất
  const known = Object.entries(MARKS).filter(([, v]) => v); let worst = 0; for (const [n, v] of known) { const p = project(...v), s = city.stations.filter((q) => q.ja === n).sort((a, b) => dist([a.x, a.z], p) - dist([b.x, b.z], p))[0]; if (!s || dist([s.x, s.z], p) > 260) bad.push(`ga ${n} lệch ${s ? m(dist([s.x, s.z], p)) : 'vì không có'}`); }
  const far = [...known, ['tây bắc', [35.79, 139.58]], ['đông nam', [35.55, 139.9]]]; for (const [, a] of far) for (const [, b] of far) { const g = geodesic(a, b); if (g > 1) worst = Math.max(worst, Math.abs(dist(project(...a), project(...b)) / g - 1)); } if (worst > 0.001) bad.push(`tỉ lệ sai ${(worst * 100).toFixed(3)}%`); notes.push(`tỉ lệ 1:1, sai nhiều nhất ${(worst * 100).toFixed(3)}% trên khắp 23 quận`);
  return { bad, notes };
}

/** Đi theo mũi tên cho tới nơi, như người chơi: mỗi bước 15 cm, tường và nước đều chặn. */
const follow = (page, limit) => page.evaluate(async (limit) => {
  let steps = 0, stuck = 0, len = 0; const p = () => game.info().pos, start = p(); for (;;) {
    const g = game.lead(200); if (!g) return { ok: false, why: 'không có đích', at: p(), len }; const t = game.world().spots.find((s) => s.id === g.id), [x, , z] = p(), left = Math.hypot(t.x - x, t.z - z); if (left < t.r) return { ok: true, len, start, id: g.id };
    const dx = g.x - x, dz = g.z - z, l = Math.hypot(dx, dz) || 1, n = Math.max(1, Math.min(10, Math.floor(l / 0.15))); let q; for (let i = 0; i < n; i++) q = game.walk(...((a) => [a[0] + (dx / l) * 0.15, a[2] + (dz / l) * 0.15])(p())); const d = Math.hypot(q[0] - x, q[1] - z); len += d; stuck = d < 0.05 ? stuck + 1 : 0;
    if (stuck > 60) return { ok: false, why: 'kẹt', at: p(), left, len, id: g.id }; if (len > limit) return { ok: false, why: 'đi vòng quá xa', at: p(), left, len, id: g.id }; if (++steps % 40 === 0) await new Promise((r) => setTimeout(r)); if (steps > 2e4) return { ok: false, why: 'quá nhiều bước', at: p(), left, len, id: g.id };
  }
}, limit);

async function walk({ browser, srv }) {
  const bad = [], notes = [], { page, errors, close } = await open(browser, srv.url, 'tokyo'); try {
    // Ga lớn nhất của mỗi quận: đứng được, không rơi xuống nước, không xuyên được vào nhà
    const hubs = city.wards.map((w, i) => ({ w, s: city.stations.filter((s) => s.w === i).sort((a, b) => b.n - a.n)[0] })); let tried = 0;
    for (const { w, s } of hubs) {
      const r = await page.evaluate(async ({ x, z }) => {
        const p = await game.footing(x, z); if (!p) return { bad: 'không có chỗ đứng' }; game.go(p.x, p.z, p.yaw); game.tick(0.1); const W = game.world(), y = game.info().pos[1], out = []; if (W.wet(p.x, p.z)) out.push('đứng trên nước'); if (Math.abs(y - W.height(p.x, p.z)) > 0.6) out.push(`độ cao lệch ${(y - W.height(p.x, p.z)).toFixed(2)}`);
        let n = 0; for (let k = 0; k < 32; k++) { const a = (k / 32) * 6.2832; game.go(p.x, p.z, 0); game.walk(p.x, p.z); let q = [p.x, p.z]; for (let i = 0; i < 260; i++) q = game.walk(q[0] + Math.sin(a) * 0.15, q[1] + Math.cos(a) * 0.15); n++; const h = game.info().pos[1]; if (W.solid(q[0], q[1], h + 0.6, 0)) out.push(`lọt vào nhà ở ${q.map((v) => v.toFixed(1))}`); if (h < W.height(q[0], q[1]) - 0.05) out.push('chìm dưới đất'); if (W.wet(q[0], q[1]) && h < W.height(q[0], q[1]) + 0.02) out.push(`xuống nước ở ${q.map((v) => v.toFixed(1))}`); } return { bad: [...new Set(out)].slice(0, 3).join('; '), n };
      }, s); tried += r.n ?? 0; if (r.bad) bad.push(`${w.ja}, ga ${s.ja}: ${r.bad}`);
    }
    notes.push(`${hubs.length} quận, ${tried} lượt đi thử 39 m mỗi hướng quanh ga lớn nhất`);
    // Đi theo mũi tên từ ga tới nắp cống gần nhất
    let far = 0, ways = 0; for (const { w, s } of hubs) { const c = COVERS.filter((v) => city.wards[v.w].ja === w.ja).sort((a, b) => dist(places[a.id], [s.x, s.z]) - dist(places[b.id], [s.x, s.z]))[0], d = dist(places[c.id], [s.x, s.z]); if (d > 1500) continue; await page.evaluate(async ({ s, id }) => { const p = await game.footing(s.x, s.z); game.go(p.x, p.z, p.yaw); game.pin(id); game.tick(0.1); }, { s, id: c.id }); const r = await follow(page, d * 3 + 400); if (r.ok && r.id === c.id) { ways++; far += r.len; } else bad.push(`từ ga ${s.ja} tới nắp ${c.id} (${m(d)}): ${r.why ?? 'tới nhầm ' + r.id}, còn ${m(r.left ?? 0)}, đứng ở ${r.at}`); }
    notes.push(`đi theo mũi tên ${ways} chặng, cộng ${(far / 1000).toFixed(1)} km`);
    // Cầu Nihonbashi dựng tay: đi dọc hai vỉa hè và lòng đường
    for (const a of [-11.4, 0.5, 11.4]) { const r = await page.evaluate(async (a) => { const c = Math.cos(-0.197), s = Math.sin(-0.197), at = (v) => [a * c + v * s, -a * s + v * c], W = game.world(), p = at(30); await W.prepare({ x: p[0], z: p[1], yaw: 0 }); game.go(p[0], p[1]); game.walk(...p); let low = 99, q = p; for (let v = 30; v > -30; v -= 0.15) { q = game.walk(...at(v)); low = Math.min(low, game.info().pos[1]); } const e = at(-30); return { off: Math.hypot(q[0] - e[0], q[1] - e[1]), low }; }, a); if (r.off > 1.5 || r.low < 3.2) bad.push(`cầu Nihonbashi, lối ${a}: lệch ${r.off.toFixed(1)} m, thấp nhất ${r.low.toFixed(2)}`); }
    notes.push('qua cầu Nihonbashi bằng cả ba lối');
    for (const e of new Set(errors)) bad.push('Lỗi JavaScript: ' + e);
  } finally { await close(); } return { bad, notes };
}

/** Những chỗ nặng nhất và những góc nhìn tiêu biểu. */
const SPOTS = [['Nihonbashi', 2, 30, -0.2], ['Marunouchi', -822, 321, 0.8], ['Hoàng cung', -1154, 157, 1.2], ['Ginza', -1010, 1370, 0.3], ['Shibuya', -6690, 2730, 2], ['Shinjuku tây', -7300, -560, 1.5], ['Shinjuku đông', -6600, -640, -1], ['Asakusa', 2000, -3050, 0], ['Ueno', 250, -3280, 2.4], ['Akihabara', -130, -1560, 0], ['Odaiba', 100, 5990, 1.5], ['Ikebukuro', -5750, -5040, 0], ['Kōtō', 2900, 1400, 0], ['Setagaya', -10900, 4500, 1], ['Nerima', -11000, -5800, 0], ['Adachi', 2700, -7300, 1]];
async function budget({ browser, srv }) {
  const bad = [], notes = []; await Promise.all([['desktop', 1.8e6, 750, 'máy tính'], ['landscape', 9e5, 420, 'điện thoại cầm ngang']].map(async ([device, tris, calls, vi]) => {
    const { page, errors, close } = await open(browser, srv.url, 'tokyo', { device }); let T = [0], C = [0]; try {
      for (const [n, x, z, yaw] of SPOTS) for (const k of [0, 1, 2]) {
        const r = await page.evaluate(async ([x, z, yaw, k]) => { const W = game.world(); if (!k) { window.spot = await game.footing(x, z); } const p = window.spot; game.go(p.x, p.z, yaw + k * 2.1, k === 2 ? 0.75 : 0.12, k === 2 ? 14 : 6.4); for (let i = 0; i < 250 && W.stream.jobs.size; i++) { game.tick(0.05); await new Promise((r) => setTimeout(r, 40)); } game.tick(0.4); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const i = game.info(); return [i.triangles, i.calls]; }, [x, z, yaw, k]);
        if (r[0] > T[0]) T = [r[0], n]; if (r[1] > C[0]) C = [r[1], n]; if (r[0] > tris || r[1] > calls) bad.push(`${vi}, ${n}: ${(r[0] / 1e6).toFixed(2)} triệu tam giác, ${r[1]} lệnh vẽ`);
      }
      notes.push(`${vi}: nặng nhất ${(T[0] / 1e6).toFixed(2)} triệu tam giác (${T[1]}), ${C[0]} lệnh vẽ (${C[1]}); mức trần ${tris / 1e6} triệu và ${calls}`); for (const e of new Set(errors)) bad.push(`Lỗi JavaScript (${vi}): ${e}`);
    } finally { await close(); }
  })); return { bad, notes };
}

async function travel({ browser, srv }) {
  const bad = [], notes = [], src = fs.readFileSync(path.join(ROOT, 'src/ui/city-map.ts'), 'utf8'), main = new Set([...src.match(/MAIN = new Set\(\[?([\s\S]*?)\)\;?/)[1].matchAll(/[぀-ヿ一-鿿々ケヶ]+/g)].map((q) => q[0])), names = [...main].flatMap((q) => (city.stations.some((s) => s.ja === q) ? [q] : [])), list = all ? city.stations : city.stations.filter((s) => names.includes(s.ja) || src.includes(`'${s.ja} `) || src.includes(` ${s.ja} `) || src.includes(` ${s.ja}'`)); if (list.length < 25) bad.push(`chỉ nhận ra ${list.length} ga chính`);
  // Vài trang chia nhau danh sách ga cho nhanh
  let far = [0, '']; await Promise.all([0, 1, 2].map(async (k) => { const { page, errors, close } = await open(browser, srv.url, 'tokyo'); try {
    for (const s of list.filter((_, i) => i % 3 === k)) { const r = await page.evaluate(async (s) => { try { const p = await game.footing(s.x, s.z); if (!p) return { d: -1 }; game.go(p.x, p.z, p.yaw); game.tick(0.1); const q = game.info().pos; return { d: Math.hypot(q[0] - s.x, q[2] - s.z), near: game.world().station(q[0], q[2]).ja, wet: game.world().wet(q[0], q[2]) }; } catch (e) { return { d: -1, why: e.message }; } }, s); if (r.d < 0) bad.push(`ga ${s.ja}: ${r.why ?? 'không có chỗ xuống tàu'}`); else if (r.d > 200) bad.push(`ga ${s.ja}: xuống tàu cách ga ${m(r.d)}`); else if (r.wet) bad.push(`ga ${s.ja}: xuống tàu trên mặt nước`); if (r.d > far[0]) far = [r.d, s.ja]; }
    // Từ rất xa đi thẳng tới từng khu dựng tay: phải có chỗ đứng, và khu đã dựng xong lúc tới
    if (k === 1) { const r = await page.evaluate(async () => { const { DISTRICTS } = await import('/src/world/regions/tokyo/districts/index.ts'), out = []; for (const d of DISTRICTS) { const [x, z] = d.at, side = x < -6000 ? 3276 : -11400; let p = await game.footing(side, -2885); if (p) { game.go(p.x, p.z); game.tick(0.1); await new Promise((q) => setTimeout(q, 800)); } p = await game.footing(x, z); const W = game.world(); if (!p) out.push(`khu ${d.ja}: không có chỗ xuống`); else if (![...W.sites].some(([q, v]) => q.id === d.id && v)) out.push(`khu ${d.ja}: tới nơi mà chưa dựng xong`); } return { out, n: DISTRICTS.length }; }); bad.push(...r.out); notes.push(`đi từ xa tới thẳng ${r.n} khu dựng tay`); }
    // Một chuyến tàu thật, có màn hình tàu chạy
    if (!k) { const s = city.stations.find((q) => q.ja === '浅草'); await page.evaluate((s) => { void game.hop(s); }, s); await page.waitForFunction(() => game.info().mode === 'trip', null, { timeout: 5000 }); await page.waitForFunction(() => game.info().mode === 'play', null, { timeout: 40000 }); const q = await page.evaluate(() => [...game.info().pos, JSON.parse(localStorage['sakura-machi:v1']).cityAt]); if (dist([q[0], q[2]], [s.x, s.z]) > 200) bad.push('chuyến tàu tới Asakusa xuống nhầm chỗ'); if (!q[3]) bad.push('không lưu chỗ đứng sau chuyến tàu'); }
    for (const e of new Set(errors)) bad.push('Lỗi JavaScript: ' + e);
  } finally { await close(); } })); notes.push(`xuống tàu được ở ${list.length} ga, xa ga nhất ${m(far[0])} (${far[1]})`); return { bad, notes };
}

async function covers({ browser, srv }) {
  const bad = [], notes = [], ids = ALL.map((v) => v.id); if (new Set(ids).size !== ids.length) bad.push('trùng mã nắp cống');
  for (const v of COVERS) if (!places[v.id]) bad.push(`${v.id}: chưa có vị trí, chạy tools/city/covers.mjs`); for (const id of Object.keys(places)) if (!ids.includes(id)) bad.push(`${id}: có vị trí nhưng không có trong data.ts`);
  const per = city.wards.map((w) => COVERS.filter((v) => city.wards[v.w].ja === w.ja).length); per.forEach((n, i) => { if (n < 4) bad.push(`${city.wards[i].ja} chỉ có ${n} nắp`); }); if (WARDS.length !== 23) bad.push('WARDS phải đủ 23 quận');
  const known = new Set([...fs.readFileSync(path.join(ROOT, 'src/covers/patterns.ts'), 'utf8').matchAll(/id: '([a-z]+)'/g)].map((q) => q[1])), mons = new Set(ALL.flatMap((v) => (v.d.pat ? [v.d.pat[0]] : []))); for (const q of mons) if (!known.has(q)) bad.push(`hoa văn ${q} chưa vẽ`); for (const q of known) if (!mons.has(q)) bad.push(`hoa văn ${q} chưa có trên nắp nào`); notes.push(`${COVERS.length} nắp trong thành phố, mỗi quận ${Math.min(...per)} tới ${Math.max(...per)} nắp, thêm ${FAR.length} nắp ở 5 vùng khác; ${mons.size} hoa văn truyền thống đều có mặt`);
  const cache = path.join(OUT, 'tokyo-raw/manhole/geocode.json'); if (fs.existsSync(cache)) { const geo = JSON.parse(fs.readFileSync(cache, 'utf8')); let far = [0, ''], sum = 0, n = 0; for (const v of COVERS) { const g = typeof v.addr === 'string' ? geo[v.addr] : v.addr; if (!g || !places[v.id]) continue; const d = dist(project(g[0], g[1]), places[v.id]); sum += d; n++; if (d > far[0]) far = [d, v.id]; if (d > 200) bad.push(`${v.id} cách địa chỉ ${m(d)}`); } notes.push(`so với địa chỉ thật: trung bình ${m(sum / n)}, xa nhất ${m(far[0])} (${far[1]})`); }
  const list = COVERS.filter((v) => places[v.id]); await Promise.all([0, 1, 2].map(async (k) => { const { page, errors, close } = await open(browser, srv.url, 'tokyo'); try {
    for (const v of list.filter((_, i) => i % 3 === k)) { const why = await page.evaluate(async ({ x, z, ja, id }) => { const W = game.world(); await W.prepare({ x, z, yaw: 0 }); const out = []; if (W.city.wards[W.city.quarters.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)).w] === undefined) out.push('ngoài thành phố'); if (W.wet(x, z)) out.push('nằm trên nước'); if (W.solid(x, z, W.height(x, z) + 0.4, 0.5)) out.push('nằm trong nhà hoặc sát tường'); if (!W.free(x, z)) out.push('không đi bộ tới được'); game.go(x + 0.6, z + 0.6); game.tick(0.1); if (game.info().near !== id) out.push(`đứng cạnh mà không nhận ra (${game.info().near})`); return out.join(', '); }, { x: places[v.id][0], z: places[v.id][1], ja: city.wards[v.w].ja, id: v.id }); if (why) bad.push(`${v.id}: ${why}`); }
    for (const e of new Set(errors)) bad.push('Lỗi JavaScript: ' + e);
  } finally { await close(); } }));
  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) if (dist(places[list[i].id], places[list[j].id]) < 8) bad.push(`${list[i].id} và ${list[j].id} quá sát nhau`);
  // Nắp cống ở năm vùng khác: người chơi đi tới được
  for (const region of [...new Set(FAR.map((v) => v.at.region))]) { const { page, close } = await open(browser, srv.url, region); try { const lost = await page.evaluate((ids) => { const { missing } = kit.reach(), W = game.world(); return ids.filter((id) => missing.includes('cover:' + id) || !W.spots.some((q) => q.id === id)); }, FAR.filter((v) => v.at.region === region).map((v) => v.id)); if (lost.length) bad.push(`vùng ${region}: không tới được ${lost.join(', ')}`); } finally { await close(); } }
  return { bad, notes };
}

async function collect({ browser, srv }) {
  const bad = [], notes = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); const save = () => page.evaluate(() => JSON.parse(localStorage['sakura-machi:v1'])), ok = (c, t) => { if (!c) bad.push(t); };
  try {
    // Tệp lưu của bản trước, chưa có mục nắp cống
    await page.goto(srv.url); await page.evaluate(() => { localStorage['sakura-machi:v1'] = JSON.stringify({ name: 'Thử', started: true, petals: 77, words: { eki: 2 }, stamps: ['eki'], region: 'town', visited: ['town'], settings: { romaji: false } }); }); await page.reload(); await page.waitForFunction(() => window.game, null, { timeout: 60000 }); const d = await page.evaluate(() => game.data); ok(d.petals === 77 && d.words.eki === 2 && Array.isArray(d.covers) && !d.covers.length, 'tệp lưu cũ không mở được đúng');
    await page.evaluate(() => game.visit('tokyo', 1)); const stand = (id) => page.evaluate(async (id) => { const s = game.world().spots.find((q) => q.id === id); await game.world().prepare({ x: s.x, z: s.z, yaw: 0 }); game.go(s.x + 0.9, s.z + 1.2, 0.4, 0.25, 5.5); game.tick(0.2); }, id);
    // Lấy bản rập bằng chuột, như người chơi
    await stand('chuo-hashi'); await page.waitForTimeout(900); await page.keyboard.press('e'); await page.waitForSelector('#card.lid', { timeout: 8000 }); await page.waitForTimeout(900); await page.keyboard.press('e'); await page.waitForSelector('[data-paper]', { timeout: 5000 }); await page.waitForTimeout(500);
    const b = await page.locator('[data-paper]').boundingBox(); await page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.1); await page.mouse.down(); for (let i = 0; i <= 44; i++) await page.mouse.move(b.x + b.width * (i % 2 ? 0.92 : 0.08), b.y + b.height * (0.06 + i * 0.02), { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(2200);
    let s = await save(); ok(s.covers?.join() === 'chuo-hashi', `rập xong mà sổ ghi ${JSON.stringify(s.covers)}`); ok(s.petals === 87, `cánh hoa ${s.petals}, đáng ra 87`); notes.push('rập một nắp bằng chuột, được 10 cánh hoa'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    // Rập lại nắp đã có thì không được thưởng thêm
    await page.evaluate(() => game.leave()).catch(() => {}); await stand('chuo-hashi'); await page.waitForTimeout(500); await page.keyboard.press('e'); await page.waitForTimeout(1500); await page.keyboard.press('Escape'); await page.waitForTimeout(400); s = await save(); ok(s.petals === 87 && s.covers.length === 1, 'xem lại nắp cũ mà vẫn được thưởng');
    // Sổ sưu tập và tải lại trang
    await page.keyboard.press('c'); await page.waitForSelector('#sheet .shelf', { timeout: 8000 }); const shelves = await page.locator('#sheet .shelf').count(); ok(shelves >= 24, `sổ chỉ có ${shelves} ngăn`); notes.push(`sổ có ${shelves} ngăn: 23 quận và các vùng khác`); await page.keyboard.press('Escape');
    await page.reload(); await page.waitForFunction(() => window.game, null, { timeout: 60000 }); ok(await page.evaluate(() => game.data.covers.join() === 'chuo-hashi'), 'tải lại trang thì mất nắp cống'); notes.push('tải lại trang vẫn còn; tệp lưu của bản trước mở bình thường');
    // Đủ một quận thì có thưởng
    await page.evaluate(() => game.visit('tokyo', 1)); const w = COVERS.filter((v) => v.w === COVERS.find((q) => q.id === 'chuo-hashi').w).map((v) => v.id), last = w.filter((id) => id !== 'chuo-hashi').at(-1); await page.evaluate((l) => { game.data.covers.push(...l); }, w.filter((id) => id !== 'chuo-hashi' && id !== last)); const before = await page.evaluate(() => game.data.petals); await stand(last); await page.waitForTimeout(900); await page.keyboard.press('e'); await page.waitForSelector('#card.lid', { timeout: 8000 }); await page.waitForTimeout(900); await page.keyboard.press('e'); await page.waitForTimeout(900); await page.keyboard.press('e'); await page.waitForTimeout(3000); s = await save(); ok(s.covers.length === w.length, `đủ quận phải có ${w.length} nắp, sổ ghi ${s.covers.length}`); ok(s.petals === before + 40, `đủ quận phải được 40 cánh hoa, được ${s.petals - before}`); notes.push(`đủ ${w.length} nắp của quận Chūō thì được thưởng thêm 30 cánh hoa`);
    for (const e of new Set(errors)) bad.push('Lỗi JavaScript: ' + e);
  } finally { await ctx.close(); } return { bad, notes };
}

fs.mkdirSync(OUT, { recursive: true }); const t0 = Date.now(), web = want.some((p) => p !== 'data'), srv = web ? await server() : null, browser = web ? await launch() : null, run = { data, walk, budget, travel, covers, collect }; let failed = 0;
try { for (const p of want) { const t = Date.now(); let r; try { r = await run[p]({ browser, srv }); } catch (e) { r = { bad: [String(e.stack ?? e).slice(0, 700)], notes: [] }; } if (r.bad.length) failed++; console.log(`${r.bad.length ? 'FAIL' : 'PASS'} ${p} (${((Date.now() - t) / 1000).toFixed(0)} giây)${r.notes.map((n) => '\n  · ' + n).join('')}${r.bad.slice(0, 30).map((n) => '\n  ✗ ' + n).join('')}`); } } finally { await browser?.close(); srv?.stop(); }
console.log(`${failed ? `${failed} phần FAIL` : 'TẤT CẢ PASS'} trong ${((Date.now() - t0) / 1000).toFixed(0)} giây`); process.exit(failed ? 1 : 0);
