// So vị trí, hướng, tim đường, độ cao và bậc thang trong game với số đo thật (reference.json, đo độc lập với tệp nướng).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { json } from './lib.mjs';
import { FILE, bake } from './bake.mjs';

/** Tệp nướng: khớp dữ liệu gốc, đủ nhẹ, và phần đọc trong game cho lại đúng số đo. Chạy trong Node, không cần trình duyệt. */
async function data(ref) {
  const bad = [], s = fs.readFileSync(FILE, 'utf8'), kb = zlib.gzipSync(s, { level: 9 }).length / 1024, m = await import('../../src/world/regions/shiba/map.ts');
  if (s !== bake()) bad.push('map-data.json không khớp dữ liệu gốc: chạy lại node tools/tower/bake.mjs'); if (kb > 120) bad.push(`map-data.json nặng ${kb.toFixed(0)} KB nén, tối đa 120`);
  let n = 0; for (const [id, r] of Object.entries(ref.marks)) { const h = id === 'foot' ? { pts: m.footTown } : m.mark(id), b = m.box(h.pts), d = Math.hypot(b.x - r.x, b.z - r.z), a = Math.abs((((b.rot * 180) / Math.PI - r.rot + 45) % 90 + 90) % 90 - 45); n++; if (d > 0.6 || a > 1.5) bad.push(`dữ liệu ${r.name}: lệch ${d.toFixed(1)} m, ${a.toFixed(1)}°`); if (r.top !== undefined && Math.min(Math.abs(h.top - r.top), Math.abs(h.roof - r.top)) > ref.tolerance.tall && !(r.top > h.roof && r.top < h.top)) bad.push(`dữ liệu ${r.name}: mái ${h.roof}, đỉnh ${h.top}, thật ${r.top}`); }
  let w = 0; for (const [id, [x, z, y]] of Object.entries(ref.heights)) { const d = Math.abs(m.terrain(x, z) - y); w = Math.max(w, d); if (d > 0.5) bad.push(`dữ liệu địa hình ${id}: ${m.terrain(x, z).toFixed(1)}, thật ${y}`); }
  return { bad, notes: [`tệp nướng ${kb.toFixed(1)} KB nén, ${n} móng công trình khớp, địa hình lệch tối đa ${w.toFixed(2)} m, ${m.houses.length} nhà, ${m.roads.length} đoạn đường, ${m.ways.length} lối đi`] };
}

export async function run(ctx) {
  const ref = json('reference.json'), tol = ref.tolerance, { bad, notes } = await data(ref);
  if (ctx.data) return { bad, notes };
  const { page, errors } = await ctx.tower();
  const got = await page.evaluate((ref) => {
    const w = game.world(), s = w.survey ?? {}, keep = w.level; w.level = 0;
    const heights = Object.fromEntries(Object.entries(ref.heights).map(([k, [x, z]]) => [k, w.ground(x, z)])); w.level = keep;
    return { marks: s.marks ?? {}, roads: s.roads ?? {}, stairs: s.stairs ?? {}, heights };
  }, ref);
  for (const e of errors) bad.push('lỗi JavaScript: ' + e);
  const skip = (kind, id) => ctx.partial && !(id in got[kind]); let n = 0;
  for (const [id, m] of Object.entries(ref.marks)) {
    if (skip('marks', id)) continue; const g = got.marks[id]; n++; if (!g) { bad.push(`${m.name}: chưa dựng`); continue; }
    const d = Math.hypot(g.x - m.x, g.z - m.z), a = Math.abs(((g.rot - m.rot + 45) % 90 + 90) % 90 - 45); // hướng của nhà chữ nhật lặp lại sau 90°
    if (d > tol.centre) bad.push(`${m.name}: lệch ${d.toFixed(1)} m`); if (a > tol.angle) bad.push(`${m.name}: lệch hướng ${a.toFixed(1)}°`);
    if (m.top !== undefined && Math.abs((g.top ?? 1e3) - m.top) > tol.tall) bad.push(`${m.name}: đỉnh mái ở y ${g.top?.toFixed(1)}, thật ${m.top}`);
  }
  const off = (p, line) => Math.min(...line.slice(1).map((b, i) => { const a = line[i], ux = b[0] - a[0], uz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uz) / (ux * ux + uz * uz || 1))); return Math.hypot(p[0] - a[0] - ux * t, p[1] - a[1] - uz * t); }));
  for (const [id, r] of Object.entries(ref.roads)) {
    if (skip('roads', id)) continue; const g = got.roads[id]; n++; if (!g) { bad.push(`${r.name}: chưa dựng`); continue; }
    const worst = Math.max(...r.at.map((p) => off(p, g))); if (worst > (r.tolerance ?? tol.road)) bad.push(`${r.name}: tim đường lệch ${worst.toFixed(1)} m`);
  }
  for (const [id, s] of Object.entries(ref.stairs)) {
    if (skip('stairs', id)) continue; const g = got.stairs[id]; n++; if (!g) { bad.push(`Bậc thang ${s.name}: chưa dựng`); continue; }
    const d = Math.hypot(g.x - s.x, g.z - s.z); if (d > (s.tolerance ?? tol.stair)) bad.push(`Bậc thang ${s.name}: lệch ${d.toFixed(1)} m`); if (g.steps !== s.steps) bad.push(`Bậc thang ${s.name}: ${g.steps} bậc, thật ${s.steps}`);
  }
  let sum = 0, k = 0; for (const [id, [, , y]] of Object.entries(ref.heights)) { const d = got.heights[id] - y; sum += d * d; k++; if (Math.abs(d) > tol.heightMax) bad.push(`Độ cao ${id}: ${got.heights[id].toFixed(1)}, thật ${y}`); }
  const rms = Math.sqrt(sum / k); if (rms > tol.heightRms) bad.push(`Độ cao mặt đất lệch trung bình bình phương ${rms.toFixed(2)} m`);
  notes.push(`${n} hạng mục đã dựng được so, ${k} điểm độ cao, lệch ${rms.toFixed(2)} m`); return { bad, notes };
}
