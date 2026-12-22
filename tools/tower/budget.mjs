// Lệnh vẽ và tam giác ở mọi điểm tương tác và dọc tuyến chính, 8 hướng, ba cỡ màn hình.
import { LIMITS, json, open } from './lib.mjs';

export async function run(ctx) {
  const bad = [], notes = [], route = ctx.stage || ctx.rebuilt ? json('reference.json').route : [];
  await Promise.all(Object.entries(LIMITS).map(async ([device, [T, C]]) => {
    const { page, errors, close } = await open(ctx.browser, ctx.url, 'tower', { device, stage: ctx.stage });
    const spots = await page.evaluate((route) => { const { at, floods } = kit.reach(), f = floods[0], near = []; for (const [x, z] of route) if (f.has(x, z)) near.push([x, z, 0]); const seen = []; for (const p of [...near, ...Object.values(at)]) if (!seen.some((q) => q[2] === p[2] && Math.hypot(q[0] - p[0], q[1] - p[1]) < 8)) seen.push(p); return seen; }, route);
    const all = await page.evaluate((s) => kit.load(s, 8), spots); await close(); for (const e of errors) bad.push(`${device}: lỗi JavaScript: ${e}`);
    const t = [...all].sort((a, b) => b.tris - a.tris), c = [...all].sort((a, b) => b.calls - a.calls), over = all.filter((l) => l.tris > T || l.calls > C), at = (l, k) => `(${l.x}, ${l.z}) tầng ${l.level} hướng ${k * 45}°`;
    notes.push(`${device}: ${all.length} chỗ; nặng nhất ${Math.round(t[0].tris / 1000)}k tam giác tại ${at(t[0], t[0].yT)}, ${c[0].calls} lệnh tại ${at(c[0], c[0].yC)}`);
    if (over.length) bad.push(`${device}: ${over.length}/${all.length} chỗ vượt ngân sách ${T / 1000}k / ${C}: ` + over.sort((a, b) => b.tris / T + b.calls / C - a.tris / T - a.calls / C).slice(0, 4).map((l) => `(${l.x}, ${l.z}) ${Math.round(l.tris / 1000)}k/${l.calls}`).join('; '));
  }));
  return { bad, notes: notes.sort() };
}
