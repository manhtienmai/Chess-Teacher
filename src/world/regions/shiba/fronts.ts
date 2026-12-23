import type { XZ } from '../../../core/path';
import { along, area } from '../../../core/path';
import { StreetKit, acUnit, planter, shopFront, type Label, type ShopKind } from '../../city';
import { interior, type Trade } from '../../interiors';
import type { Height } from '../../street';
import { boutique, vendingBox } from '../tower-shops';
import type { House } from './map';

/** Mặt tiền tầng trệt đắp nổi lên những khối nhà dựng từ bản đồ: mỗi gian một kiểu, bám theo dốc của vỉa hè. */
export type Unit = { w: number; seed?: number } & (
  | { kind: 'boutique'; trade: Trade; name: string }
  | { kind: 'shop'; shop: ShopKind; name?: string }
  | { kind: 'konbini'; name: string; bands?: readonly [string, string, string]; fg?: string }
  | { kind: 'lobby'; name: string; sub?: string; stone?: string; frame?: string }
  | { kind: 'hall'; name: string; sub?: string; stone?: string }
  | { kind: 'glass'; tone?: string; people?: number; inside?: Trade }
  | { kind: 'wall'; tone?: string; poster?: string }
  | { kind: 'garage'; name?: string }
  | { kind: 'vending'; n?: number }
  | { kind: 'gap' });

const room = (trade: Trade, seed: number, h: number, people: number, glow = 0.75) => ({ key: `mat-${trade}-${seed}-${h}`, glow, res: 80, draw: interior(trade, seed, h, people) });
const STEEL = '#8d979f', DARK = '#3c4148';

/** Bên trong sảnh văn phòng: vách đá, cửa thang máy, quầy lễ tân, chậu cây. */
const foyer = (seed: number, w: number, h: number): Label => ({ key: `sanh-${seed % 3}-${(w / h).toFixed(1)}`, glow: 0.66, res: 80, draw: (c, W, H) => {
  const u = H / h, [stone, dark, desk] = ([['#d9cfbd', '#a8987f', '#6a4a38'], ['#cfd3d2', '#8f9a9e', '#4a5560'], ['#e0cfb0', '#a5825a', '#7a4a34']] as const)[seed % 3], back = H * 0.76;
  c.fillStyle = stone; c.fillRect(0, 0, W, H); c.fillStyle = dark; for (let y = 0.6; y < 0.76 * h; y += 0.6) c.fillRect(0, y * u, W, 0.012 * u); for (let x = 1.2; x < w; x += 1.2) c.fillRect(x * u, 0, 0.012 * u, back);
  const g = c.createLinearGradient(0, back, 0, H); g.addColorStop(0, '#9c9284'); g.addColorStop(1, '#6f675d'); c.fillStyle = g; c.fillRect(0, back, W, H - back); c.fillStyle = 'rgba(255,240,205,.35)'; for (let x = 0.8; x < w; x += 1.9) { c.beginPath(); c.moveTo(x * u, back); c.lineTo((x + 0.7) * u, back); c.lineTo((x + 1.1) * u, H); c.lineTo((x - 0.4) * u, H); c.fill(); }
  c.fillStyle = '#fff4d8'; for (let x = 0.7; x < w - 0.4; x += 1.4) { c.beginPath(); c.ellipse(x * u, 0.18 * u, 0.24 * u, 0.06 * u, 0, 0, 7); c.fill(); }
  const n = Math.max(1, Math.min(3, Math.floor(w / 3))); for (let i = 0; i < n; i++) { const x = (w * 0.56 + i * 1.35) * u; if (x + 1.1 * u > W) break; c.fillStyle = dark; c.fillRect(x - 0.08 * u, back - 2.28 * u, 1.16 * u, 2.28 * u); const m = c.createLinearGradient(x, 0, x + u, 0); m.addColorStop(0, '#9aa5ab'); m.addColorStop(0.5, '#dfe6e8'); m.addColorStop(1, '#8b969c'); c.fillStyle = m; c.fillRect(x, back - 2.2 * u, u, 2.2 * u); c.fillStyle = '#5a636a'; c.fillRect(x + 0.49 * u, back - 2.2 * u, 0.02 * u, 2.2 * u); c.fillStyle = '#ffb347'; c.fillRect(x + 0.38 * u, back - 2.5 * u, 0.24 * u, 0.12 * u); }
  const dx = w * 0.3 * u; c.fillStyle = '#2f3440'; c.beginPath(); c.roundRect(dx - 0.2 * u, back - 1.1 * u, 0.4 * u, 0.9 * u, 0.14 * u); c.fill(); c.fillStyle = '#efc8a4'; c.beginPath(); c.arc(dx, back - 1.26 * u, 0.14 * u, 0, 7); c.fill(); c.fillStyle = '#2a201f'; c.beginPath(); c.arc(dx, back - 1.31 * u, 0.145 * u, Math.PI, 0); c.fill();
  c.fillStyle = desk; c.fillRect(dx - 0.95 * u, back - 0.72 * u, 1.9 * u, 0.86 * u); c.fillStyle = '#efe6d4'; c.fillRect(dx - 1.02 * u, back - 0.78 * u, 2.04 * u, 0.08 * u); c.fillStyle = '#3f7a4c'; for (const x of [0.35, w - 0.4]) { for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse((x + (i - 4) * 0.05) * u, back - 0.72 * u, 0.05 * u, 0.42 * u, (i - 4) * 0.22, 0, 7); c.fill(); } }
  c.fillStyle = '#e9e2d4'; for (const x of [0.35, w - 0.4]) c.fillRect((x - 0.16) * u, back - 0.34 * u, 0.32 * u, 0.4 * u);
} });
/** Sảnh nhà văn phòng: vách kính lùi vào, mái đón, bảng tên bằng đá, cây hai bên cửa. */
function lobby(k: StreetKit, w: number, u: { name: string; sub?: string; stone?: string; frame?: string }, seed: number, grand: boolean) {
  const stone = u.stone ?? '#8e8a84', frame = ('frame' in u && u.frame) || '#4a5058', H = grand ? 4.2 : 3.6, open = w * (grand ? 0.62 : 0.5), side = (w - open) / 2;
  for (const e of [-1, 1]) { k.box(stone, side, H, 0.34, e * (open + side) / 2, 0, 0.1); for (let i = 1; i < 4; i++) k.box('#6d6963', side, 0.025, 0.36, e * (open + side) / 2, (i * H) / 4, 0.1); }
  k.box(stone, w, 0.75, 0.4, 0, H - 0.05, 0.12); k.box(DARK, open, 0.12, 0.3, 0, H - 0.17, 0.1);
  k.label(foyer(seed, open, H - 0.2), open, H - 0.2, 0, (H - 0.2) / 2, 0.06);
  const n = Math.max(3, Math.round(open / 1.5)); for (let i = 0; i <= n; i++) k.box(frame, 0.08, H - 0.15, 0.14, -open / 2 + (i * open) / n, 0, 0.12); k.box(frame, open, 0.09, 0.14, 0, 2.45, 0.12);
  for (const e of [-0.12, 0.12]) k.box('#d7dcdc', 0.04, 0.9, 0.08, e, 0.75, 0.24);
  k.box('#6d6963', open + 0.6, 0.03, 1.8, 0, 0.0, 1.0);
  k.box(frame, open * 0.8, 0.2, 1.9, 0, H - 0.75, 1.05); k.lit('#fff0d2', open * 0.7, 0.03, 1.4, 0, H - 0.78, 1.05); for (const e of [-1, 1]) k.box(frame, 0.09, H - 0.75, 0.09, e * open * 0.37, 0, 1.88);
  k.label({ text: u.name, sub: u.sub, bg: null, fg: '#f6f1e6', glow: 0.65, size: 0.62, font: 'body' }, Math.min(w * 0.72, 7), 0.6, 0, H + 0.33, 0.335);
  k.box('#5a5f66', 0.95, 1.3, 0.1, -(open + side) / 2, 0.75, 0.3); k.label({ key: `bang-${seed}`, glow: 0.35, res: 150, draw: (c, W, Hh) => { c.fillStyle = '#2f343b'; c.fillRect(0, 0, W, Hh); for (let i = 0; i < 9; i++) { c.fillStyle = '#e8e4d8'; c.fillRect(W * 0.1, Hh * (0.08 + i * 0.1), W * 0.1, Hh * 0.045); c.fillRect(W * 0.26, Hh * (0.08 + i * 0.1), W * (0.3 + ((i * 37 + seed * 11) % 30) / 90), Hh * 0.045); } } }, 0.86, 1.2, -(open + side) / 2, 1.4, 0.36);
  if (w > 7) for (const e of [-1, 1]) k.at(e * (open / 2 + side * 0.45), 0, 0.72, 0, () => planter(k, Math.min(2.4, side * 0.8), 0.55, seed % 2 ? '#f3a3ba' : '#f7f1e2'));
  k.lamp(0, 2.4, 1.2, 4); k.pool(0, 1.9, open * 0.55, '#ffd9a4', 0.36);
}
/** Cửa hàng tiện lợi trong tầng trệt nhà cao: ba dải màu, kính sáng trắng, thùng rác, máy ATM. */
function konbini(k: StreetKit, w: number, name: string, bands: readonly [string, string, string], fg: string, seed: number) {
  k.box('#eceeec', w, 3.75, 0.2, 0, 0, 0.02); const door = 2.2, dx = w * 0.12, panes: [number, number][] = [[-w / 2 + 0.25, dx - door / 2 - 0.1], [dx + door / 2 + 0.1, w / 2 - 0.25]];
  panes.forEach(([a, b], i) => { k.label(room('konbini', seed + i, 2.3, 2, 0.62), b - a, 2.3, (a + b) / 2, 1.45, 0.14); const n = Math.max(1, Math.round((b - a) / 1.5)); for (let q = 0; q <= n; q++) k.box(STEEL, 0.07, 2.4, 0.1, a + ((b - a) * q) / n, 0.28, 0.16); });
  k.label(room('konbini', seed + 4, 2.4, 1, 0.66), door, 2.45, dx, 1.24, 0.14); for (const e of [-1, 0, 1]) k.box(STEEL, 0.06, 2.5, 0.1, dx + (e * door) / 2, 0, 0.16);
  let y = 2.7; bands.forEach((c, i) => { const h = [0.24, 0.62, 0.18][i]; k.box(c, w, h, 0.34, 0, y, 0.12); y += h; }); k.label({ text: name, bg: bands[1], fg, glow: 0.75, size: 0.74, font: 'body' }, Math.min(w * 0.72, 6), 0.56, -w * 0.05, 3.25, 0.3);
  k.label({ text: '24', bg: null, fg, glow: 0.6, size: 0.8, font: 'body' }, 0.7, 0.5, w / 2 - 0.55, 3.25, 0.3); k.label({ text: '営業中', sub: '24時間', bg: '#1f7f56', fg: '#ffffff', font: 'body', glow: 0.4 }, 0.6, 0.4, panes[1][0] + 0.45, 0.85, 0.2);
  for (const [i, c] of ['#5d676d', '#2f77c4', '#3f9a5f'].entries()) k.box(c, 0.46, 0.9, 0.42, w / 2 - 0.4 - i * 0.52, 0, 0.48); k.block(1.6, 0.5, w / 2 - 0.9, 0.48, 1);
  k.lamp(0, 1.7, 0.8, 4); k.pool(0, 1.7, w * 0.5, '#e8f0ff', 0.3);
}
function unit(k: StreetKit, u: Unit, seed: number) {
  const { w } = u;
  switch (u.kind) {
    case 'boutique': boutique(k, u.trade, u.name, w, seed); break;
    case 'shop': shopFront(k, u.shop, w, { name: u.name, seed }); break;
    case 'konbini': konbini(k, w, u.name, u.bands ?? ['#2f9e6e', '#ffffff', '#ef7f3a'], u.fg ?? '#1f7f56', seed); break;
    case 'lobby': lobby(k, w, u, seed, false); break;
    case 'hall': lobby(k, w, u, seed, true); break;
    case 'glass': {
      k.box(u.tone ?? '#5a6068', w, 3.7, 0.16, 0, 0, 0.0); const n = Math.max(1, Math.round(w / 3.2)), s = (w - 0.4) / n;
      for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + s * (i + 0.5); k.label(room(u.inside ?? (seed % 2 ? 'kissa' : 'court'), seed + (i % 3), 2.7, u.people ?? 2, 0.5), s - 0.14, 2.7, x, 1.75, 0.1); k.box(STEEL, 0.07, 2.8, 0.1, x, 0.38, 0.1); k.box(STEEL, 0.1, 2.9, 0.16, x - s / 2, 0.3, 0.1); }
      k.box(STEEL, 0.1, 2.9, 0.16, w / 2 - 0.2, 0.3, 0.1); k.box('#7d8288', w, 0.32, 0.22, 0, 0, 0.06); k.box('#7d8288', w, 0.45, 0.26, 0, 3.25, 0.06); k.pool(0, 1.4, w * 0.45, '#ffdba8', 0.2); break;
    }
    case 'wall': {
      const c = u.tone ?? '#8d877e'; k.box(c, w, 3.7, 0.18, 0, 0, 0); for (let i = 1; i < 5; i++) k.box('#6f6a62', w, 0.025, 0.2, 0, i * 0.74, 0); k.box('#6b665e', w, 0.35, 0.26, 0, 0, 0);
      if (w > 3) { k.box('#7b7f82', 1.0, 0.7, 0.06, w * 0.28, 2.3, 0.1); for (let i = 0; i < 5; i++) k.box('#5a5e62', 0.9, 0.05, 0.08, w * 0.28, 2.4 + i * 0.12, 0.1); k.cyl('#9a968d', 0.05, 0.05, 3.6, w / 2 - 0.25, 0, 0.16, 6); }
      if (u.poster) { k.box('#c9c2b4', 1.5, 1.05, 0.06, -w * 0.12, 1.05, 0.11); k.label({ text: u.poster, bg: '#f7f1e2', fg: '#8a2f24', glow: 0.15, size: 0.6 }, 1.36, 0.92, -w * 0.12, 1.575, 0.15); }
      if (seed % 3 === 0) acUnit(k, -w * 0.32, 0, 0.42); break;
    }
    case 'garage': {
      k.box('#8d877e', w, 3.7, 0.14, 0, 0, -0.02); k.box('#2a2b2f', w - 0.8, 2.75, 0.06, 0, 0, 0.05); for (let i = 0; i < 3; i++) k.lit('#e8f0ff', 0.9, 0.05, 0.05, (i - 1) * (w * 0.24), 2.35, 0.1);
      const n = Math.round((w - 0.8) / 0.4); for (let i = 0; i < n; i++) k.box(i % 2 ? '#2b2b2e' : '#f2c233', (w - 0.8) / n, 0.24, 0.12, -(w - 0.8) / 2 + ((i + 0.5) * (w - 0.8)) / n, 2.75, 0.08);
      k.box('#2c6fb0', 0.7, 0.7, 0.12, w / 2 - 0.55, 2.95, 0.16); k.label({ text: 'P', bg: '#2c6fb0', fg: '#ffffff', glow: 0.8, size: 0.8, font: 'body' }, 0.64, 0.64, w / 2 - 0.55, 3.3, 0.235); k.label({ text: u.name ?? '駐車場', bg: '#f4f3ee', fg: '#2a3a55', glow: 0.35, size: 0.62, font: 'body' }, Math.min(2.4, w * 0.5), 0.42, -w * 0.1, 3.3, 0.06);
      for (const e of [-1, 1]) { k.cyl('#f2c233', 0.07, 0.07, 0.8, e * (w / 2 - 0.3), 0, 0.7, 8); k.block(0.2, 0.2, e * (w / 2 - 0.3), 0.7, 0.9); } break;
    }
    case 'vending': {
      const list = [['#d8432c', 'つめたい'], ['#2f77c4', 'あたたかい'], ['#f4f3ee', 'おちゃ'], ['#2f9e6e', 'コーヒー']] as const, n = u.n ?? 2; k.box('#7d776e', w, 3.4, 0.1, 0, 0, 0);
      for (let i = 0; i < n; i++) k.at((i - (n - 1) / 2) * 1.2, 0, 0.5, 0, () => { const [c, t] = list[(i + seed) % 4]; vendingBox(k, c, t, i + seed); }); k.block(n * 1.2, 0.85, 0, 0.5, 2); break;
    }
  }
}
/** Những đoạn chân tường đã có mặt tiền dựng tay, để phần chi tiết nổi tự sinh chừa ra. */
export const dressed: [XZ, XZ][] = [];
/**
 * Xếp các gian dọc chân tường từ `a` tới `b`, mặt quay về bên phải (xem `frontOf`). Thừa chỗ thì chia đều thành khe; gian nào không lọt thì bỏ.
 * `y`: cao độ vỉa hè.
 */
export function frontage(k: StreetKit, [a, b]: readonly [XZ, XZ], units: readonly Unit[], y: Height, seed = 1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, ry = Math.atan2(-uz, ux), fit: Unit[] = []; let used = 0;
  if (!dressed.some(([p, q]) => p[0] === a[0] && p[1] === a[1] && q[0] === b[0] && q[1] === b[1])) dressed.push([[...a], [...b]]);
  for (const u of units) if (used + u.w <= L) { fit.push(u); used += u.w; }
  const gap = (L - used) / (fit.length + 1); let d = gap;
  fit.forEach((u, i) => {
    const m = d + u.w / 2; d += u.w + gap; if (u.kind === 'gap') return;
    const at = (e: number, out: number): XZ => [a[0] + ux * (m + e) - uz * out, a[1] + uz * (m + e) + ux * out], hs = [-1, 0, 1].map((e) => y(...at((e * u.w) / 2.2, 0.9))), top = Math.max(...hs), low = Math.min(...hs), base = Math.min(top, low + 0.45) - 0.02, [x, z] = at(0, 0.02);
    k.at(x, base, z, ry, () => { k.box('#7a756c', u.w, 0.9, 0.24, 0, -0.88, 0.02); unit(k, u, u.seed ?? seed * 7 + i * 3); });
  });
}
/** Cạnh của ngôi nhà nằm gần điểm (x, z) nhất, xếp chiều sao cho mặt ngoài ở bên phải. */
export function frontOf(h: House, x: number, z: number): [XZ, XZ] {
  const turn = area(h.pts) > 0 ? 1 : -1; let best = 1e9, out: [XZ, XZ] = [h.pts[0], h.pts[1]];
  h.pts.forEach((p, i) => { const q = h.pts[(i + 1) % h.pts.length], w = Math.hypot(q[0] - p[0], q[1] - p[1]); if (w < 4) return; const d = along([p, q], x, z).d - Math.min(w, 30) * 0.05; if (d < best) { best = d; out = turn > 0 ? [q, p] : [p, q]; } });
  return out;
}
