import { createRequire } from 'node:module'; const { chromium } = createRequire('D:/Dev/FlutterTemp/claude/s/772524887636/scratchpad/shot/x.js')('playwright-core');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'] });
for (const phone of [true, false]) {
  const p = await (await b.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:5173/'); await p.waitForFunction(() => window.game, null, { timeout: 90000 });
  await p.evaluate(() => { game.fixed = true; }); await p.evaluate(() => game.visit('tower', 1));
  const r = await p.evaluate(async (phone) => {
    if (phone) game.tier(1); const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const w = game.world(), read = async () => { await frame(); const i = game.info(); return [i.triangles, i.calls]; }, out = [];
    for (const [name, x, z, yaw] of [['công viên', 52, 60, 0], ['bên ao', 24, -20, 5.5], ['sân chùa', 0, 130, 0], ['phố ga', 52, 225, 0], ['quảng trường', 52, -80, 0]]) {
      game.go(x, z, yaw, 0.12, 6.4, 0); game.tick(0.1); const all = await read(), parts = {};
      const kids = w.scene.children.filter((o) => o.visible); 
      const groups = { thap: [w.tower.group, w.close?.group, w.koi.group].filter(Boolean), chua: [w.temple.group, w.temple.shy], nguoi: w.crowds.map((c) => c.c.group), xe: [w.traffic.group] };
      const named = new Set(Object.values(groups).flat());
      const rest = kids.filter((o) => !named.has(o));
      groups.cay = rest.filter((o) => { let inst = 0; o.traverse((m) => { if (m.isInstancedMesh) inst++; }); return inst > 0; }); const cs = new Set(groups.cay); groups.khac = rest.filter((o) => !cs.has(o) && !o.isLight && !(o.name ?? '').includes('sky'));
      for (const [k, list] of Object.entries(groups)) { const was = list.map((o) => o.layers.mask); const stash = list.map((o) => [o, o.parent]); for (const [o] of stash) w.scene.remove(o); const q = await read(); for (const [o, par] of stash) if (par) par.add(o); parts[k] = [Math.round((all[0] - q[0]) / 1000), all[1] - q[1]]; }
      out.push([name, Math.round(all[0] / 1000), all[1], parts]);
    }
    return out;
  }, phone);
  console.log(phone ? 'ĐIỆN THOẠI' : 'MÁY TÍNH'); for (const q of r) console.log(q[0], q[1] + 'k', q[2], JSON.stringify(q[3]));
}
await b.close();
