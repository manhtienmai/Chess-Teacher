// Bốn vùng khác không được đổi: vẫn tới được đúng những chỗ cũ, và không nặng thêm.
import fs from 'node:fs';
import path from 'node:path';
import { HERE, json, open } from './lib.mjs';

export const OTHERS = ['town', 'fuji', 'temple', 'skytree'];
/** Số đo của một vùng: ô đi tới được, điểm tới được, khối lượng vẽ tại các điểm tương tác. */
export async function measure(ctx, region) {
  const { page, errors, close } = await open(ctx.browser, ctx.url, region);
  const r = await page.evaluate(async () => { const { at, cells, missing } = kit.reach(), ids = Object.keys(at).sort(), load = await kit.load(ids.filter((_, i) => i % 3 === 0).map((id) => at[id]), 4); return { cells, missing, ids, load: load.map((l) => [l.x, l.z, l.level, l.tris, l.calls]) }; });
  await close(); return { ...r, errors };
}
export async function run(ctx) {
  const base = json('baseline.json').regions, bad = [], notes = [];
  await Promise.all(OTHERS.map(async (id) => {
    const { page, errors, close } = await open(ctx.browser, ctx.url, id), b = base[id];
    const r = await page.evaluate(async (spots) => { const { at, cells, missing } = kit.reach(), lids = new Set(game.world().spots.filter((s) => s.kind === 'cover').map((s) => s.id)); return { cells, missing, ids: Object.keys(at).filter((i) => !lids.has(i)).sort(), // nắp cống sưu tập thêm sau số nền này: ẩn đi khi đo để phần còn lại vẫn so chặt như cũ; `check:city` lo phần nắp cống
       load: (game.world().lids.group.visible = false, await kit.load(spots, 4)) }; }, b.load.map((l) => l.slice(0, 3)));
    await close();
    if (JSON.stringify(r.cells) !== JSON.stringify(b.cells)) bad.push(`${id}: vùng đi được đổi từ ${JSON.stringify(b.cells)} thành ${JSON.stringify(r.cells)}`);
    if (r.ids.join() !== b.ids.join()) bad.push(`${id}: điểm tới được đã đổi; mất ${b.ids.filter((i) => !r.ids.includes(i)).join(', ') || 'không'}`);
    r.load.forEach((l, i) => { const [x, z, , T, C] = b.load[i]; if (l.tris > T * 1.03 + 3000 || l.calls > C + 4) bad.push(`${id} (${x}, ${z}): ${l.tris} tam giác / ${l.calls} lệnh, trước là ${T} / ${C}`); });
    for (const e of errors) bad.push(`${id}: lỗi JavaScript: ${e}`);
    notes.push(`${id}: ${r.ids.length} điểm, ${r.cells.reduce((s, c) => s + c[1], 0)} ô`);
  }));
  return { bad, notes };
}
/** `node tools/tower/check.mjs baseline`: ghi lại số nền. Chỉ chạy khi cố ý chấp nhận trạng thái hiện tại. */
export async function baseline(ctx) {
  const regions = Object.fromEntries(await Promise.all([...OTHERS, 'tower'].map(async (id) => [id, await measure(ctx, id)])));
  fs.writeFileSync(path.join(HERE, 'baseline.json'), JSON.stringify({ note: 'Số nền trước khi dựng lại khu quanh Tháp Tokyo. load: [x, z, tầng, tam giác, lệnh vẽ].', regions }, null, 0).replace(/\],\[(?=[-\d.]+,[-\d.]+,\d+,\d+,\d+)/g, '],\n['));
  return { bad: Object.entries(regions).flatMap(([id, r]) => r.errors.map((e) => `${id}: ${e}`)), notes: Object.entries(regions).map(([id, r]) => `${id}: ${r.ids.length} điểm tới được, không tới được: ${r.missing.join(', ') || 'không có'}`) };
}
