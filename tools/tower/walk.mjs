// Từ cửa ga đi bộ tới được mọi từ, nhân vật, điểm ngắm, cổng; không lọt ra ngoài ranh giới; đủ mã đã lưu trong máy người chơi.
import { json } from './lib.mjs';

export async function run(ctx) {
  const { page, errors } = await ctx.tower(), bad = errors.map((e) => 'lỗi JavaScript: ' + e);
  const r = await page.evaluate(() => {
    const w = game.world(), { floods, cells, missing, at } = kit.reach(), edge = w.boundary ?? null, out = [];
    // Ranh giới đa giác: không ô nào tới được mà lại nằm ngoài quá 0,3 m
    if (edge) { const f = floods.find((f) => f.level === 0), inside = (x, z) => { let r = false; for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) { const [ax, az] = edge[i], [bx, bz] = edge[j]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) r = !r; } return r; }, away = (x, z) => { let m = 1e9; for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) { const [ax, az] = edge[i], [bx, bz] = edge[j], ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); m = Math.min(m, Math.hypot(x - ax - ux * t, z - az - uz * t)); } return m; };
      for (let k = 0; k < f.seen.length && out.length < 5; k++) if (f.seen[k]) { const i = k % f.nx, j = (k - i) / f.nx, x = f.ox + i * kit.STEP, z = f.oz + j * kit.STEP; if (!inside(x, z) && away(x, z) > 0.3) out.push([+x.toFixed(1), +z.toFixed(1)]); } }
    // Lối đi trên bản đồ: từ ga tới tháp và tới mọi điểm, từng nút đều phải đặt chân được
    const f0 = floods.find((f) => f.level === 0), trails = { steps: 0, hit: 0, where: [], n: 0, off: [], ga: 0, ms: 0 }, s0 = w.spawn, on = (x, z) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (f0.has(x + a * kit.STEP, z + b * kit.STEP)) return true; return false; };
    if (w.trails) {
      const goals = [['tháp', 0, 34], ...w.spots.filter((s) => !s.level && Math.hypot(s.x - s0.x, s.z - s0.z) > 45).map((s) => [s.id, s.x, s.z]), ...Object.entries(w.survey?.reach ?? {}).map(([id, [x, z]]) => [id, x, z])];
      for (const [id, [x, z]] of Object.entries(w.survey?.reach ?? {})) if (!on(x, z)) trails.off.push(id + ' không đặt chân tới được');
      for (const { pts, w: wide } of w.survey?.walkways ?? []) for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l; for (let d = 0; d < l; d += 0.5) for (const e of [-0.4, 0, 0.4]) { trails.steps++; const x = ax + ((bx - ax) * d) / l + nx * e * wide, z = az + ((bz - az) * d) / l + nz * e * wide; if (!w.clear(x, z, 0.12)) { trails.hit++; if (trails.where.length < 8 && !trails.where.some(([a, b]) => Math.hypot(a - x, b - z) < 3)) trails.where.push([Math.round(x), Math.round(z)]); } } }
      for (const [id, x, z] of goals) { const t = performance.now(), p = w.wayTo(s0, { x, z }), dt = performance.now() - t; trails.n++; if (!p) { trails.off.push(id + ' không có lối'); continue; } if (id === 'tháp') { trails.ga = p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0); } trails.ms = Math.max(trails.ms, dt); const bad = p.find((q) => !on(q[0], q[1])); if (bad) trails.off.push(`${id} vướng ở ${bad.map(Math.round)}`); }
    }
    // Tên vùng hiện trên biển ga: chữ thường, không được sót ký hiệu furigana {chữ|cách đọc}
    const names = new Set(); for (let x = -760; x <= 260; x += 8) for (let z = -420; z <= 420; z += 8) { const a = w.area(x, z); if (/[{|}]/.test(a.ja + a.kana + a.romaji + a.vi) || !a.ja || !a.vi) names.add(a.id); }
    return { cells, missing, out, trails, names: [...names], edge: !!edge, ids: w.spots.map((s) => s.kind + ':' + s.id).sort(), n: Object.keys(at).length };
  });
  if (r.missing.length) bad.push('không đi tới được: ' + r.missing.join(', '));
  if (!ctx.partial) { const want = json('reference.json').ids, lost = want.filter((i) => !r.ids.includes(i)); if (lost.length) bad.push('thiếu mã đã lưu trong máy người chơi: ' + lost.join(', ')); }
  if (!r.edge && ctx.stage) bad.push('vùng chưa khai báo ranh giới (boundary)');
  if (r.names.length) bad.push('tên vùng thiếu hoặc còn ký hiệu furigana: ' + r.names.join(', '));
  if (r.out.length) bad.push('lọt ra ngoài ranh giới tại ' + r.out.map((p) => `(${p})`).join(' '));
  const t = r.trails; if (t.hit > t.steps * 0.01) bad.push(`lối người đi bộ chạm vật cản ${t.hit}/${t.steps} chỗ: ${t.where.map((p) => `(${p})`).join(' ')}`); if (t.n && !t.ga) bad.push('bản đồ lối đi không dẫn được từ ga tới tháp'); if (t.off.length) bad.push('lối đi trên bản đồ: ' + t.off.slice(0, 6).join(', ')); if (t.ga > 850) bad.push(`đường ga → tháp dài ${t.ga.toFixed(0)} m, tối đa 850`);
  return { bad, notes: [...(t.n ? [`${t.n} lối đi trên bản đồ, ga → tháp ${t.ga.toFixed(0)} m, tìm lâu nhất ${t.ms.toFixed(1)} ms`] : []), `${r.n} điểm tới được, ${r.cells.map(([l, n]) => `tầng ${l}: ${Math.round(n * 0.09)} m²`).join(', ')}`] };
}
