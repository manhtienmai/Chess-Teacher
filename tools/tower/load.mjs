// Thời gian dựng vùng tháp, so với vùng Skytree trên cùng máy, cùng lúc: tỉ lệ này ít phụ thuộc máy nhanh hay chậm.
import { open } from './lib.mjs';
const MOST = 1.6, med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

export async function run(ctx) {
  const bad = [], notes = [];
  for (const device of ['desktop', 'landscape']) {
    const { page, close } = await open(ctx.browser, ctx.url, 'town', { device });
    try {
      const r = await page.evaluate(async () => { game.draw = false; const got = { tower: [], skytree: [] }; for (let i = 0; i < 4; i++) for (const id of ['tower', 'skytree']) { const { build } = await game.enter(id); if (i) got[id].push(build); } return got; });
      const a = med(r.tower), b = med(r.skytree); notes.push(`${device}: tháp ${Math.round(a)} ms, Skytree ${Math.round(b)} ms, bằng ${(a / b).toFixed(2)} lần`);
      if (a / b > MOST) bad.push(`${device}: dựng vùng tháp lâu gấp ${(a / b).toFixed(2)} lần Skytree, mức cho phép ${MOST}`);
    } finally { await close(); }
  }
  return { bad, notes };
}
