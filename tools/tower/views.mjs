// Chụp các điểm ngắm để người xem, và vẽ mặt bằng thật sự của game (khối chặn, ô đi được) chồng lên bản đồ thật.
import fs from 'node:fs';
import path from 'node:path';
import { OUT, ROOT } from './lib.mjs';

export async function run(ctx) {
  const dir = path.join(OUT, 'views'), bad = [], notes = []; fs.mkdirSync(dir, { recursive: true });
  const { page, errors } = await ctx.tower(), views = await page.evaluate(() => game.world().views.map((v) => [v.id, v.best]));
  for (const [id, best] of views) { await page.evaluate(async ([id, best]) => { game.leave(); game.time(best); game.view(id); game.hud(false); game.tick(0.5); await kit.frame(); }, [id, best]); await page.waitForTimeout(150); await page.screenshot({ path: path.join(dir, id + '.jpg'), type: 'jpeg', quality: 85 }); }
  await page.evaluate(() => { game.leave(); game.hud(true); });
  if (ctx.stage || ctx.rebuilt) {
    const map = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'docs/specs/khu-thap-tokyo-ban-do.png')).toString('base64');
    const png = await page.evaluate(async (map) => {
      const w = game.world(), img = new Image(); img.src = map; await img.decode(); const c = document.createElement('canvas'), S = 1.75; c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.globalAlpha = 0.55; x.drawImage(img, 0, 0); x.globalAlpha = 1;
      const { floods } = kit.reach(), f = floods[0]; x.fillStyle = 'rgba(20,150,60,.28)'; for (let k = 0; k < f.seen.length; k++) if (f.seen[k]) { const i = k % f.nx, j = (k - i) / f.nx; x.fillRect((f.ox + i * kit.STEP + 720) * S, (f.oz + j * kit.STEP + 330) * S, 0.7, 0.7); }
      x.strokeStyle = '#c0143c'; x.lineWidth = 1; for (const q of w.colliders) { if (q.level) continue; const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, a = (q.x1 - q.x0) / 2, b = (q.z1 - q.z0) / 2, s = Math.sin(q.a ?? 0), o = Math.cos(q.a ?? 0); x.beginPath(); for (const [u, v] of [[-a, -b], [a, -b], [a, b], [-a, b]]) x.lineTo((cx + u * o + v * s + 720) * S, (cz - u * s + v * o + 330) * S); x.closePath(); x.stroke(); }
      return c.toDataURL('image/png').split(',')[1];
    }, map);
    fs.writeFileSync(path.join(OUT, 'mat-bang.png'), Buffer.from(png, 'base64')); notes.push('mặt bằng: .check/mat-bang.png');
  }
  for (const e of errors) bad.push('lỗi JavaScript: ' + e);
  notes.push(`${views.length} ảnh trong .check/views, cần người xem`); return { bad, notes };
}
