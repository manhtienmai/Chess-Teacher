// Khối chặn xoay: đi bộ ngẫu nhiên quanh khối xoay phải giống hệt đi quanh khối song song trục rồi xoay cả cảnh; không lọt, không kẹt.
import { open } from './lib.mjs';

export async function run(ctx) {
  const { page, errors, close } = await open(ctx.browser, ctx.url, 'town');
  const r = await page.evaluate(async () => {
    const { Region, covers } = await import('/src/world/region.ts'), { Field } = await import('/src/world/field.ts'), { Kit } = await import('/src/world/kit.ts'), bad = [];
    const world = (colliders, posts = []) => { const w = Object.create(Region.prototype); Object.assign(w, { level: 0, limits: { x0: -1e3, x1: 1e3, z0: -1e3, z1: 1e3 }, colliders, posts, wallGrid: new Field(), postGrid: new Field(), confine() {}, ground: () => 0 }); return w; };
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const turn = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
    const shapes = [[0, 0, 20, 0.5], [6, 5, 3, 3], [-7, 4, 1, 8], [0, -9, 30, 12]], posts = [[3, -2, 0.4], [-4, -2, 0.2]]; let worst = 0, steps = 0;
    for (const deg of [27.5, -13, 44, 89]) {
      const a = (deg * Math.PI) / 180, flat = world(shapes.map(([x, z, w, d]) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: 4 })), posts.map(([x, z, r]) => ({ x, z, r })));
      const spun = world(shapes.map(([x, z, w, d]) => { const [X, Z] = turn(x, z, a); return { x0: X - w / 2, x1: X + w / 2, z0: Z - d / 2, z1: Z + d / 2, h: 4, a }; }), posts.map(([x, z, r]) => { const [X, Z] = turn(x, z, a); return { x: X, z: Z, r }; }));
      for (let k = 0; k < 40; k++) {
        const p = { x: (rnd() - 0.5) * 30, z: 6 + rnd() * 8 }; flat.resolve(p, p); let dir = rnd() * 6.28, gone = 0;
        for (let i = 0; i < 400; i++) { if (i % 60 === 0) dir = rnd() * 6.28; const t = { x: p.x + Math.sin(dir) * 0.12, z: p.z + Math.cos(dir) * 0.12 }, [fx, fz] = turn(p.x, p.z, a), [tx, tz] = turn(t.x, t.z, a), q = { x: tx, z: tz }; flat.resolve(p, t); spun.resolve({ x: fx, z: fz }, q); const [ex, ez] = turn(t.x, t.z, a); worst = Math.max(worst, Math.hypot(ex - q.x, ez - q.z)); steps++; gone += Math.hypot(t.x - p.x, t.z - p.z); p.x = t.x; p.z = t.z; }
        if (gone < 5) bad.push(`góc ${deg}°: kẹt sau 400 bước, chỉ đi được ${gone.toFixed(1)} m`);
      }
    }
    if (worst > 1e-6) bad.push(`khối xoay cho kết quả lệch ${worst.toExponential(1)} m so với khối song song trục`);
    // Kit.block trong hệ toạ độ xoay phải phủ đúng bốn góc
    const k = new Kit(); k.oriented = true; for (const ry of [0.48, 2.05, -1.1]) k.at(3, 0, 5, ry, () => k.block(8, 3, 2, 1, 4)); k.colliders.forEach((c, i) => { const ry = [0.48, 2.05, -1.1][i]; for (const [u, v, want] of [[5.9, 2.4, true], [-1.9, -0.4, true], [6.1, 1, false], [2, 2.6, false]]) { const [x, z] = turn(u, v, ry); if (covers(c, x + 3, z + 5) !== want) bad.push(`Kit.block xoay ${ry}: góc (${u}, ${v}) sai`); } });
    return { bad, steps };
  });
  await close(); return { bad: [...r.bad, ...errors], notes: [`${r.steps} bước đi thử quanh khối xoay`] };
}
