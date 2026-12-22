// Tệp lưu của người đã chơi vùng tháp trước khi dựng lại: mở ra phải còn nguyên từ, dấu, điểm ngắm, bưu ảnh, và vào được vùng mới.
import { DEVICES, json } from './lib.mjs';

export async function run(ctx) {
  const ids = json('reference.json').ids, of = (k) => ids.filter((i) => i.startsWith(k + ':')).map((i) => i.slice(k.length + 1)), bad = [];
  const views = [...of('view').map((v) => 'tower:' + v), 'fuji:v-hu'], words = Object.fromEntries(of('word').map((w, i) => [w, i % 4]));
  const old = { name: 'Tabi', started: true, petals: 137, words, stamps: ['eki', 'tawa'], flags: { 'film:tower': true, 'tower:aloft': true, 'haruto:met': true }, finale: false, decor: [], region: 'tower', visited: ['town', 'tower'], views, settings: { romaji: true, furigana: true, voice: false, music: false, graphics: 'auto' } };
  const album = Object.fromEntries(views.map((v) => [v, { src: 'data:image/jpeg;base64,/9j/4AAQ', vi: 'ảnh ' + v, place: 'Tháp Tokyo' }]));
  const context = await ctx.browser.newContext(DEVICES.desktop), page = await context.newPage(); page.on('pageerror', (e) => bad.push('lỗi JavaScript: ' + e.message));
  try {
    await context.addInitScript(([d, a]) => { if (!localStorage.getItem('sakura-machi:v1')) { localStorage.setItem('sakura-machi:v1', JSON.stringify(d)); localStorage.setItem('sakura-machi:album', JSON.stringify(a)); } }, [old, album]);
    await page.goto(ctx.url, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.game && !document.getElementById('title').hidden, null, { timeout: 60000 });
    await page.waitForTimeout(1500); await page.evaluate(() => document.getElementById('creator').requestSubmit());
    await page.waitForFunction(() => game.world().survey, null, { timeout: 90000 }); await page.waitForTimeout(1500);
    const r = await page.evaluate(() => ({ d: JSON.parse(localStorage.getItem('sakura-machi:v1')), a: JSON.parse(localStorage.getItem('sakura-machi:album')), here: game.world().views.map((v) => 'tower:' + v.id), spots: game.world().spots.filter((s) => s.kind === 'word').map((s) => s.id) }));
    const same = (name, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${name} bị đổi: ${JSON.stringify(b).slice(0, 160)}`); };
    for (const k of ['name', 'petals', 'words', 'stamps', 'views', 'visited', 'region']) same(k, old[k], r.d[k]);
    for (const k of Object.keys(old.flags)) if (!r.d.flags[k]) bad.push('mất cờ ' + k);
    same('bưu ảnh', album, r.a);
    const lost = [...of('view').filter((v) => !r.here.includes('tower:' + v)), ...of('word').filter((w) => !r.spots.includes(w))]; if (lost.length) bad.push('vùng mới thiếu ' + lost.join(', '));
    return { bad, notes: [`${Object.keys(words).length} từ, ${views.length} điểm ngắm, ${Object.keys(album).length} bưu ảnh, ${old.stamps.length} dấu giữ nguyên sau khi vào vùng mới`] };
  } finally { await context.close(); }
}
