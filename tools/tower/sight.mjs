// node tools/tower/sight.mjs [x,z ...]   Từ một chỗ đứng thấy được tháp từ độ cao nào trở lên, tính bằng mái nhà và địa hình thật, chưa kể cây.
import { json } from './lib.mjs';
import { terrain } from './geo.mjs';
import { probe } from './plateau.mjs';

const ground = terrain(), BASE = 15.5, TIP = BASE + 333;
export function sight(x, z, eye = 1.6) {
  const y = ground(x, z) + eye, L = Math.hypot(x, z); let worst = -9, at = 0, by = '';
  for (let d = 1.5; d < L - 46; d += 0.5) { const t = d / L, px = x * (1 - t), pz = z * (1 - t), roof = probe(px, pz)?.top ?? -99, land = ground(px, pz) ?? -99, h = Math.max(roof, land), s = (h - y) / d; if (s > worst) { worst = s; at = d; by = roof > land + 1 ? 'nhà' : 'đất'; } }
  const deg = (v) => Math.round((v * 180) / Math.PI); return { from: Math.max(0, Math.round(y + worst * L - BASE)), by, at: Math.round(at), dist: Math.round(L), tip: deg(Math.atan2(TIP - y, L)) };
}
if (process.argv[1]?.endsWith('sight.mjs')) {
  const list = process.argv.slice(2).map((a) => a.split(',').map(Number));
  for (const [x, z] of list.length ? list : json('reference.json').route) { const s = sight(x, z); console.log(`(${x}, ${z}) cách ${s.dist} m, thấy từ ${s.from} m, ngọn ngước ${s.tip}°, che bởi ${s.by} cách ${s.at} m`); }
}
