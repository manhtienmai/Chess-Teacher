import type { StreetKit } from '../../city';
import { steps, type V3 } from '../../street';
import { WELLS, bare, height, inWell, wellAt, type Well } from './layout';
import type { Parts } from './parts';
import type { Yard } from './yards';

/** Chỗ khoét lưới đất cho hố thang; phần bị khoét dư ra được dải sân `apron` quanh hố phủ lại. */
export const wellHole = (x: number, z: number) => WELLS.some((w) => { if (Math.abs(x - w.x) > 18 || Math.abs(z - w.z) > 18) return false; const { s, d } = inWell(w, x, z), S = w.run + w.land; return Math.hypot(Math.max(0, -s, s - S), Math.max(0, Math.abs(d) - w.half)) < 2.2; });
/** Sân lát quanh miệng hố, chừa đúng lòng hố; `wide`: rộng bao nhiêu mét, ít nhất 3 để che hết phần khoét. */
export function apron(w: Well, wide: number, tone: string): Yard[] {
  const rim = w.half + 0.24, out = rim + wide, end = w.run + w.land + 0.24;
  return ([[[0, rim], [end, rim], [end, out], [0, out]], [[0, -rim], [0, -out], [end, -out], [end, -rim]], [[end, -out], [end, out], [end + wide, out], [end + wide, -out]], [[-wide, -out], [-wide, out], [0.02, out], [0.02, -out]]] as [number, number][][]).map((q): Yard => ({ pts: q.map(([s, d]) => wellAt(w, s, d)), tone, up: 0.03 }));
}

/** Hố cầu thang xuống tầng hầm: vách bê tông hai bên, bậc, cửa dưới đáy có biển `sign`. `blue`: kiểu bãi xe công cộng, có thêm cột biển P. */
export function stairwell(k: StreetKit, parts: Parts, W: Well, { sign: [ja, en] = ['', ''], blue = false, door }: { sign?: readonly [string, string]; blue?: boolean; /** Vẽ cửa dưới đáy thay cho cửa kính mặc định, mặt +Z. */ door?: () => void }) {
  const { half: h, run, land, drop } = W, L = run + land, RIM = h + 0.24, tone = blue ? '#2c6fb0' : '#4a3a30', ink = blue ? '#ffffff' : '#f1e2bd', top = bare(W.x, W.z), deep = top - drop, { k: q, s: soup } = parts.at(W.x - 5, W.z - 4, 180), GREY = '#aaa69d', INSIDE = '#b9b5ac', CAP = '#c9c5bb';
  const rail = (s: number) => bare(...wellAt(W, s, 0)) + 1.02, P = (s: number, d: number, y: number): V3 => { const [x, z] = wellAt(W, s, d); return [x, y, z]; }, n = 9;
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
    const a = (i * L) / n, b = ((i + 1) * L) / n, fa = top - drop * Math.min(1, a / run) - 0.4, fb = top - drop * Math.min(1, b / run) - 0.4, [ya, yb] = [rail(a), rail(b)], quad = (c: string, w: V3, x: V3, y: V3, z: V3) => (e > 0 ? soup.quad(c, w, x, y, z) : soup.quad(c, x, w, z, y));
    quad(i % 2 ? INSIDE : '#b3afa6', P(b, e * h, fb), P(a, e * h, fa), P(a, e * h, ya), P(b, e * h, yb)); quad(GREY, P(a, e * RIM, bare(...wellAt(W, a, e * RIM)) - 0.4), P(b, e * RIM, bare(...wellAt(W, b, e * RIM)) - 0.4), P(b, e * RIM, yb), P(a, e * RIM, ya)); quad(CAP, P(a, e * (h - 0.04), ya), P(a, e * (RIM + 0.04), ya), P(b, e * (RIM + 0.04), yb), P(b, e * (h - 0.04), yb));
  }
  const back = rail(L); soup.quad(INSIDE, P(L, -h, deep - 0.2), P(L, h, deep - 0.2), P(L, h, back), P(L, -h, back)); soup.quad(GREY, P(L + 0.24, RIM, deep), P(L + 0.24, -RIM, deep), P(L + 0.24, -RIM, back), P(L + 0.24, RIM, back)); soup.quad(CAP, P(L, -RIM, back), P(L, RIM, back), P(L + 0.28, RIM, back), P(L + 0.28, -RIM, back));
  for (const e of [-1, 1]) soup.quad(GREY, P(0, e * (e > 0 ? h : RIM), top - 0.3), P(0, e * (e > 0 ? RIM : h), top - 0.3), P(0, e * (e > 0 ? RIM : h), rail(0)), P(0, e * (e > 0 ? h : RIM), rail(0)));
  soup.quad('#8f8b83', P(run - 0.05, h, deep + 0.03), P(L, h, deep + 0.03), P(L, -h, deep + 0.03), P(run - 0.05, -h, deep + 0.03));
  steps(q, soup, [wellAt(W, run, 0), wellAt(W, 0, 0)], h * 2 - 0.3, W.steps, height, { rail: false, tread: '#a5a198', riser: '#827e76', nose: blue || door ? '#e2b326' : '#cfc9bd' });
  // Má bậc sát vách, bịt khe giữa bậc và vách
  for (const e of [-1, 1]) { const o = e * h, i = e * (h - 0.18), quad = (c: string, a: V3, b: V3, c2: V3, d: V3) => (e > 0 ? soup.quad(c, a, b, c2, d) : soup.quad(c, b, a, d, c2)); quad('#97938b', P(0, o, top + 0.14), P(0, i, top + 0.14), P(run, i, deep + 0.14), P(run, o, deep + 0.14)); quad('#86827a', P(0, i, top + 0.14), P(0, i, top - 0.5), P(run, i, deep - 0.5), P(run, i, deep + 0.14)); }
  // Ngưỡng trên cùng: mặt sân dốc ngang còn bậc thì phẳng, chỗ chênh phải có thành che
  { const lip = (d: number) => Math.max(top, bare(...wellAt(W, 0, d))) + 0.05; soup.quad('#a5a198', P(0.01, h, top - 0.2), P(0.01, -h, top - 0.2), P(0.01, -h, lip(-h)), P(0.01, h, lip(h))); soup.quad('#a5a198', P(-0.3, -h, lip(-h) - 0.01), P(-0.3, h, lip(h) - 0.01), P(0.01, h, lip(h)), P(0.01, -h, lip(-h))); }
  const ry = Math.atan2(W.vx, W.vz), [mx, mz] = wellAt(W, L / 2, 0);
  q.at(mx, deep, mz, ry, () => { for (const e of [-1, 1]) q.block(0.34, L, e * (h + 0.17), 0, back + 0.5 - deep); q.block(h * 2, 0.4, 0, L / 2 + 0.16, back - deep); });
  // Tay vịn hai bên
  for (const e of [-1, 1]) { const at = (s: number) => { const [x, z] = wellAt(W, s, e * (h - 0.09)); return [x, top - drop * Math.min(1, s / run) + 0.92, z] as [number, number, number]; }; q.rod('#d3d7d8', 0.026, at(0.2), at(run), 7); q.rod('#d3d7d8', 0.026, at(run), at(L - 0.4), 7); for (let i = 0; i < 6; i++) { const a = at(0.3 + (i * (L - 0.8)) / 5); q.rod('#d3d7d8', 0.018, [a[0], a[1] - 0.9, a[2]], a, 5); } }
  const [dx, dz] = wellAt(W, L - 0.03, 0);
  k.at(dx, deep, dz, ry + Math.PI, door ?? (() => {
    k.box('#6d767c', 2.1, 2.35, 0.08, 0, 0, 0); for (const e of [-1, 1]) { k.box('#8b979d', 0.94, 2.16, 0.07, e * 0.49, 0.05, 0.05); k.lit('#f2f6ff', 0.3, 0.9, 0.03, e * 0.3, 1.05, 0.09); k.box('#d7dcdc', 0.05, 0.5, 0.08, e * 0.12, 0.85, 0.11); }
    k.box(tone, 2.1, 0.42, 0.1, 0, 2.42, 0.05); k.label({ text: ja, sub: en, bg: tone, fg: ink, glow: 0.6, size: 0.58, font: 'body' }, 2.04, 0.38, 0, 2.63, 0.11); k.box('#4f565b', 0.5, 0.12, 0.2, 0, 2.95, 0.1); k.lit('#fff0d2', 0.42, 0.05, 0.14, 0, 2.93, 0.14); k.lamp(0, 2.4, 0.8, 3.4); k.pool(0, 1.4, 1.2, '#ffe2b0', 0.55);
  }));
  if (blue) { const [px, pz] = wellAt(W, -0.6, -2.4); k.at(px, bare(px, pz), pz, ry + Math.PI, () => { k.cyl('#8a9299', 0.05, 0.06, 2.9, 0, 0, 0, 8); k.box('#2c6fb0', 0.8, 1.05, 0.08, 0, 1.9, 0); for (const e of [1, -1]) k.label({ text: 'P', sub: '出口', bg: '#2c6fb0', fg: '#ffffff', glow: 0.8, size: 0.66, font: 'body' }, 0.76, 1, 0, 2.42, 0.045 * e, e > 0 ? 0 : Math.PI); k.block(0.3, 0.3, 0, 0, 2.8); }); }
  const [ax, az] = wellAt(W, run / 2, 0); return { x: ax, z: az, steps: W.steps };
}
