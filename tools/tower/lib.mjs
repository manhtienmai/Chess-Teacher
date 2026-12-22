// Phần dùng chung của bộ kiểm chứng: máy chủ dev, trình duyệt, và các hàm chạy trong trang.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../..');
/** Ảnh và số đo của lần chạy gần nhất. Không đưa vào git. */
export const OUT = path.join(ROOT, '.check');
export const json = (f) => JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8'));

const alive = async (url) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(1500) }); return (await r.text()).includes('<title>Sakura Machi</title>'); } catch { return false; } };

/** Dùng lại `npm run dev` đang chạy của dự án này nếu có; không thì tự mở một cái và trả về hàm tắt. */
export async function server() {
  for (const port of [5173, 5174, 5188]) if (await alive(`http://localhost:${port}/`)) return { url: `http://localhost:${port}/`, stop() {} };
  const child = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', '5188', '--strictPort', '--mode', 'lab'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100; i++) {
    if (await alive('http://localhost:5188/')) return { url: 'http://localhost:5188/', stop: () => child.kill() };
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill(); throw new Error('Không mở được máy chủ dev:\n' + log);
}

export const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });

export const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  landscape: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 },
  portrait: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 },
};
export const LIMITS = { desktop: [1_800_000, 750], landscape: [900_000, 420], portrait: [900_000, 420] };

/** Mỗi trang là một thế giới 3D đầy đủ: quá bốn trang cùng lúc thì card đồ họa và bộ nhớ quá tải, trình duyệt sập. */
let free = 4; const waiting = [];
const enter = () => new Promise((r) => { if (free > 0) { free--; r(); } else waiting.push(r); }), leave = () => { const r = waiting.shift(); if (r) r(); else free++; };

/**
 * Mở một trang và vào thẳng một vùng. `stage`: đường dẫn module của vùng đang dựng dở, chưa có trên bản đồ tàu.
 * Trả về trang kèm danh sách lỗi JavaScript gặp phải.
 */
export async function open(browser, url, region, { device = 'desktop', stage = null, period = 1 } = {}) {
  await enter();
  try { return await start(browser, url, region, device, stage, period); } catch (e) { leave(); throw e; }
}
async function start(browser, url, region, device, stage, period) {
  const page = await (await browser.newContext(DEVICES[device])).newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.game, null, { timeout: 60000 });
  const took = await page.evaluate(async ({ region, stage, period, phone }) => {
    game.fixed = true; const t = performance.now();
    if (stage) { await game.visit('town', period); await game.stage((await import(stage)).default, region); game.time(period); } else await game.visit(region, period);
    if (phone) game.tier(1);
    return performance.now() - t;
  }, { region, stage, period, phone: device !== 'desktop' });
  await page.addScriptTag({ content: INPAGE });
  let open = true; return { page, errors, took, close: async () => { if (!open) return; open = false; try { await page.context().close(); } finally { leave(); } } };
}

/** Chạy trong trang: tô loang theo đúng hàm va chạm của game, và đo khối lượng vẽ. */
const INPAGE = `window.kit = (() => {
  const STEP = 0.3;
  const flood = (w, level, x0, z0) => {
    const L = level === 0 ? w.limits : { x0: x0 - 60, x1: x0 + 60, z0: z0 - 60, z1: z0 + 60 };
    const ox = L.x0 - 1, oz = L.z0 - 1, nx = Math.ceil((L.x1 - ox + 1) / STEP), nz = Math.ceil((L.z1 - oz + 1) / STEP), seen = new Uint8Array(nx * nz), q = new Int32Array(nx * nz);
    let head = 0, tail = 0; const a = { x: 0, z: 0 }, b = { x: 0, z: 0 };
    const start = Math.round((x0 - ox) / STEP) + Math.round((z0 - oz) / STEP) * nx; seen[start] = 1; q[tail++] = start; w.level = level;
    while (head < tail) {
      const c = q[head++], i = c % nx, j = (c - i) / nx;
      for (let k = 0; k < 4; k++) {
        const u = i + (k === 0 ? 1 : k === 1 ? -1 : 0), v = j + (k === 2 ? 1 : k === 3 ? -1 : 0); if (u < 0 || v < 0 || u >= nx || v >= nz || seen[u + v * nx]) continue;
        a.x = ox + i * STEP; a.z = oz + j * STEP; const x = b.x = ox + u * STEP, z = b.z = oz + v * STEP; w.resolve(a, b);
        if (Math.abs(b.x - x) + Math.abs(b.z - z) < 0.02) { seen[u + v * nx] = 1; q[tail++] = u + v * nx; }
      }
    }
    return { level, ox, oz, nx, nz, seen, count: tail, has: (x, z) => { const i = Math.round((x - ox) / STEP), j = Math.round((z - oz) / STEP); return i >= 0 && j >= 0 && i < nx && j < nz && seen[i + j * nx] === 1; } };
  };
  /** Mọi nơi đi bộ tới được từ ga, kể cả qua thang máy và thuyền. */
  let memo = null;
  const reach = () => {
    if (memo?.w === game.world()) return memo.r;
    const w = game.world(), keep = w.level, floods = [], todo = [{ x: w.spawn.x, z: w.spawn.z, level: w.spawn.level ?? 0 }], got = {}, at = {};
    while (todo.length) {
      const s = todo.shift(); if (floods.some((f) => f.level === s.level && f.has(s.x, s.z))) continue;
      const f = flood(w, s.level, s.x, s.z); floods.push(f);
      for (const p of w.spots) {
        if (got[p.id] || (p.level ?? 0) !== s.level) continue; let best = 1e9;
        for (let x = p.x - p.r; x <= p.x + p.r; x += STEP) for (let z = p.z - p.r; z <= p.z + p.r; z += STEP) { const d = Math.hypot(x - p.x, z - p.z); if (d >= best || !f.has(x, z)) continue; w.level = s.level; if (w.nearest({ x, z })?.id === p.id) { best = d; at[p.id] = [+x.toFixed(2), +z.toFixed(2), s.level]; } }
        if (best < 1e9) { got[p.id] = 1; const end = w.gates.get(p.id)?.to ?? w.rides.get(p.id)?.end; if (end) todo.push({ x: end.x, z: end.z, level: end.level ?? 0 }); }
      }
    }
    w.level = keep;
    const r = { floods, at, cells: floods.map((f) => [f.level, f.count]), missing: w.spots.filter((p) => !got[p.id]).map((p) => p.kind + ':' + p.id) };
    memo = { w, r }; return r;
  };
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  /** Số tam giác và lệnh vẽ khi đứng tại từng chỗ, quay đủ \`turns\` hướng. */
  const load = async (spots, turns) => {
    const out = [], ratio = game.info().ratio; game.ratio(0.1); // số tam giác và lệnh vẽ không phụ thuộc số điểm ảnh
    for (const [x, z, level = 0] of spots) { let T = 0, C = 0, yT = 0, yC = 0; for (let k = 0; k < turns; k++) { const yaw = (k * 2 * Math.PI) / turns; game.go(x, z, yaw, 0.12, 6.4, level); game.tick(0.07); await frame(); const i = game.info(); if (i.triangles > T) { T = i.triangles; yT = k; } if (i.calls > C) { C = i.calls; yC = k; } } out.push({ x, z, level, tris: T, calls: C, yT, yC }); }
    game.ratio(ratio); return out;
  };
  return { STEP, flood, reach, load, frame };
})();`;
