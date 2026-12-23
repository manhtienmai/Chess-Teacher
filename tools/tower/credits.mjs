// Mục "Nguồn dữ liệu" trong Cài đặt: phải mở được, đọc được ở mọi cỡ màn hình, đủ ba nguồn, và tải được tệp dữ liệu ODbL.
import path from 'node:path';
import { DEVICES, OUT, open } from './lib.mjs';

const NEED = ['OpenStreetMap contributors', 'ODbL', 'PLATEAU', '国土地理院', '加工して作成'];
export async function run(ctx) {
  const bad = [];
  for (const device of Object.keys(DEVICES)) {
    const { page, close } = await open(ctx.browser, ctx.url, 'town', { device });
    try {
      await page.evaluate(() => document.getElementById('btn-settings').click()); await page.waitForSelector('.credits', { timeout: 20000 });
      const r = await page.evaluate(async () => {
        const box = document.querySelector('.credits'), head = document.getElementById('credits'); head.scrollIntoView({ block: 'start' }); await new Promise((q) => setTimeout(q, 500));
        const at = head.getBoundingClientRect(), b = box.getBoundingClientRect(), link = box.querySelector('a[download]'), file = await (await fetch(link.href)).json();
        return { text: box.innerText, seen: at.top >= -2 && at.top < innerHeight - 40, wide: b.left >= 0 && b.right <= innerWidth + 1 && box.scrollWidth <= box.clientWidth + 1, license: file.license ?? '' };
      });
      const lost = NEED.filter((n) => !r.text.includes(n)); if (lost.length) bad.push(`${device}: thiếu ${lost.join(', ')}`);
      if (!r.seen) bad.push(`${device}: không cuộn tới được mục nguồn dữ liệu`); if (!r.wide) bad.push(`${device}: chữ tràn ra ngoài bảng`);
      if (!r.license.includes('ODbL')) bad.push(`${device}: tệp tải về không ghi giấy phép ODbL`);
      await page.screenshot({ path: path.join(OUT, `nguon-${device}.png`) });
    } finally { await close(); }
  }
  return { bad, notes: ['ảnh: .check/nguon-*.png'] };
}
