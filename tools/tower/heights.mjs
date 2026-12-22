// node tools/tower/heights.mjs   Chiều cao mái của từng nhà OSM, đo trên khối PLATEAU LOD2 → source/heights.json
// Chỉ cần chạy lại khi đổi vùng hoặc đổi bản PLATEAU.
import fs from 'node:fs';
import path from 'node:path';
import { SOURCE, bounds, inside, osm } from './geo.mjs';
import { info, probe } from './plateau.mjs';

const out = {}, r1 = (v) => Math.round(v * 10) / 10; let n = 0, none = 0;
for (const e of osm()) {
  if (!e.tags.building || e.type === 'node') continue; const g = e.pts; if (g.length < 4) continue; const q = bounds(g); if (q.x < -900 || q.x > 380 || q.z < -520 || q.z > 600) continue;
  const step = Math.min(1.5, Math.max(0.6, Math.min(q.x1 - q.x0, q.z1 - q.z0) / 5)), tops = [], lows = [], votes = new Map(); let all = 0;
  for (let x = q.x0 + step / 2; x < q.x1; x += step) for (let z = q.z0 + step / 2; z < q.z1; z += step) { if (!inside(g, x, z)) continue; all++; const h = probe(x, z); if (!h) continue; tops.push(h.top); lows.push(h.low); votes.set(h.id, (votes.get(h.id) ?? 0) + 1); }
  n++; if (tops.length < all * 0.25 || !tops.length) { none++; continue; } tops.sort((a, b) => a - b); lows.sort((a, b) => a - b); const at = (l, k) => r1(l[Math.min(l.length - 1, Math.floor(l.length * k))]), best = info[[...votes].sort((a, b) => b[1] - a[1])[0][0]];
  out[(e.type === 'relation' ? 'r' : 'w') + e.id] = [r1(tops.length / all), at(lows, 0.2), at(tops, 0.1), at(tops, 0.5), at(tops, 0.9), at(tops, 0.999), best.use, best.floors, best.tall];
}
fs.writeFileSync(path.join(SOURCE, 'heights.json'), JSON.stringify({ source: '国土交通省 PLATEAU 港区 2025 LOD2 を加工して作成', fields: 'phần móng được phủ, y chân, y mái ở 10%, 50%, 90%, đỉnh, mã công dụng, số tầng, chiều cao khai báo', of: out }).replace(/\],"/g, '],\n"'));
console.log(`${n} nhà OSM, ${none} nhà không có khối PLATEAU chồng lên, ${info.length} khối PLATEAU`);
