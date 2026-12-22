// npm run check:tower [-- phần...]   Các phần chạy song song. `--partial`: chỉ xét những gì đã dựng, dùng giữa chừng. `map --data`: chỉ xét tệp nướng, không mở trình duyệt.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { OUT, ROOT, launch, open, server } from './lib.mjs';

const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), PARTS = ['types', 'engine', 'map', 'walk', 'budget', 'views', 'others', 'save', 'credits', 'load'];
const parts = args.filter((a) => !a.startsWith('--')), want = parts.length ? parts : PARTS;
for (const p of want) if (![...PARTS, 'baseline'].includes(p)) { console.error(`Không có phần "${p}". Có: ${PARTS.join(', ')}`); process.exit(2); }
// Vùng mới còn nằm ngoài bản đồ tàu cho tới khi index.ts trỏ sang nó
const index = fs.readFileSync(path.join(ROOT, 'src/world/regions/index.ts'), 'utf8'), rebuilt = index.includes("import('./shiba')"), ready = fs.existsSync(path.join(ROOT, 'src/world/regions/shiba/index.ts'));
const stage = !rebuilt && ready && !flags.includes('--old') ? '/src/world/regions/shiba/index.ts' : null;

const types = () => new Promise((r) => execFile(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '--noEmit'], { cwd: ROOT }, (e, out, err) => r({ bad: e ? (out + err).trim().split('\n').slice(0, 20) : [], notes: [] })));
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now(), dataOnly = flags.includes('--data'), web = want.some((p) => p !== 'types' && !(p === 'map' && dataOnly)), srv = web ? await server() : null, browser = web ? await launch() : null, ctx = { browser, url: srv?.url, stage, rebuilt, partial: flags.includes('--partial'), data: dataOnly };
// map, walk, views cùng cần vùng tháp ở cỡ máy tính: dùng chung một trang, lần lượt từng phần
let shared = null, users = ['map', 'walk', 'views'].filter((p) => want.includes(p)), turn = Promise.resolve();
ctx.tower = () => (shared ??= open(browser, srv.url, 'tower', { stage }));
const once = (p, f) => { if (!users.includes(p)) return f(); const r = turn.then(f, f); turn = r.catch(() => {}).then(async () => { users = users.filter((q) => q !== p); if (!users.length && shared) await (await shared.catch(() => null))?.close(); }); return r; };
let failed = 0;
try {
  // Đo thời gian thì phải để máy rảnh: chạy sau cùng, một mình
  for (const batch of [want.filter((p) => p !== 'load'), want.filter((p) => p === 'load')]) await Promise.all(batch.map(async (p) => {
    const t = Date.now(); let r;
    try { r = p === 'types' ? await types() : p === 'baseline' ? await (await import('./others.mjs')).baseline(ctx) : await once(p, async () => (await import(`./${p}.mjs`)).run(ctx)); } catch (e) { r = { bad: [String(e.stack ?? e).slice(0, 900)], notes: [] }; }
    if (r.bad.length) failed++;
    console.log(`${r.bad.length ? 'FAIL' : 'PASS'} ${p} (${((Date.now() - t) / 1000).toFixed(0)} giây)${r.notes.map((n) => '\n  · ' + n).join('')}${r.bad.map((n) => '\n  ✗ ' + n).join('')}`);
  }));
} finally { await browser?.close(); srv?.stop(); }
console.log(`${failed ? `${failed} phần FAIL` : 'TẤT CẢ PASS'} trong ${((Date.now() - t0) / 1000).toFixed(0)} giây${stage ? ', đang thử vùng mới chưa lên bản đồ tàu' : ''}`);
process.exit(failed ? 1 : 0);
