// Đặt nắp cống vào thành phố: địa chỉ trong src/covers/data.ts → toạ độ (Cục Địa lý Nhật) → chỗ vỉa hè gần nhất đứng được → src/covers/places.json.
// Chạy lại sau khi thêm nắp cống hoặc nướng lại dữ liệu thành phố:  node tools/city/covers.mjs [mã nắp…]
import fs from 'node:fs';
import path from 'node:path';
import { launch, open, server } from '../tower/lib.mjs';
import { project, RAW, ROOT } from './geo.mjs';

const { COVERS } = await import('../../src/covers/data.ts');
const OUT = path.join(ROOT, 'src/covers/places.json'), CACHE = path.join(RAW, 'manhole/geocode.json'), only = process.argv.slice(2);
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const known = read(CACHE, {}), places = only.length ? read(OUT, {}) : {};
fs.mkdirSync(path.dirname(CACHE), { recursive: true });

/** Địa chỉ → [vĩ độ, kinh độ, tên khớp]. Kết quả lưu lại để không hỏi máy chủ hai lần. */
async function locate(addr) {
  if (known[addr]) return known[addr];
  const r = await fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent('東京都' + addr), { headers: { 'user-agent': 'sakura-machi-bake/1.0' }, signal: AbortSignal.timeout(15000) }), list = await r.json();
  const hit = list.find((f) => f.properties.title.startsWith('東京都' + addr.replace(/区.*/, '区'))); if (!hit) throw new Error('không tìm thấy ' + addr);
  await new Promise((ok) => setTimeout(ok, 350)); known[addr] = [hit.geometry.coordinates[1], hit.geometry.coordinates[0], hit.properties.title]; fs.writeFileSync(CACHE, JSON.stringify(known, null, 1)); return known[addr];
}

const list = []; for (const v of COVERS) { if (only.length && !only.includes(v.id)) continue; const at = typeof v.addr === 'string' ? await locate(v.addr) : v.addr; list.push({ v, at: project(at[0], at[1]), title: at[2] ?? '' }); }
console.log(`${list.length} nắp cống đã có toạ độ`);
const srv = await server(), browser = await launch(), page = await open(browser, srv.url, 'tokyo'); let bad = 0;
for (const { v, at, title } of list) {
  const taken = Object.entries(places).filter(([id]) => id !== v.id).map(([, p]) => p);
  const r = await page.page.evaluate(async ({ x, z, w, taken }) => {
    const W = game.world(); await W.prepare({ x, z, yaw: 0 });
    // Các nắp cùng địa chỉ thì dời dọc phố để không nằm chồng lên nhau
    for (let k = 0; k < 40; k++) { const a = k * 2.4, r = k ? 6 + k * 3 : 0, p = W.settle(x + Math.sin(a) * r, z + Math.cos(a) * r, 70, w); if (p && !taken.some((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < 14)) return p; }
    return null;
  }, { x: at[0], z: at[1], w: v.w, taken });
  if (!r) { bad++; console.log('KHÔNG CÓ CHỖ', v.id, title, at.map(Math.round)); continue; }
  const d = Math.hypot(r.x - at[0], r.z - at[1]); places[v.id] = [r.x, r.z, r.yaw]; if (d > 45) console.log(`xa ${Math.round(d)} m`, v.id, title);
}
const order = Object.fromEntries(COVERS.filter((v) => places[v.id]).map((v) => [v.id, places[v.id]]));
fs.writeFileSync(OUT, '{\n' + Object.entries(order).map(([k, p]) => `  ${JSON.stringify(k)}: ${JSON.stringify(p)}`).join(',\n') + '\n}\n');
console.log(`ghi ${Object.keys(order).length} vị trí, thiếu ${bad}`, page.errors.slice(0, 3)); await page.close(); await browser.close(); srv.stop(); process.exit(bad ? 1 : 0);
