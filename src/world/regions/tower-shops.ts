import { rng } from '../../core/math';
import { StreetKit, akachochin, menuBoard, pot, type Label } from '../city';
import { interior, type Trade } from '../interiors';
import { FONT } from '../kit';
import { TOWER_AT } from './tower-layout';

/** Các tiệm riêng của phố Shiba và gian hàng FootTown: mỗi tiệm một tên, một nghề, một khung cửa. */
export type { Trade };
const room = (kind: Trade, seed: number, h: number, people: number, glow = 0.8): Label => ({ key: `tiem-${kind}-${seed}`, glow, res: 88, draw: interior(kind, seed, h, people) });

interface Front { frame: string; panel: string; sign: [string, string]; noren?: { text: string; bg: string }; awn?: [string, string]; tile?: boolean; stand?: string; lamp?: string }
const FRONT: Partial<Record<Trade, Front>> = {
  tofu: { frame: '#3f5f78', panel: '#dfe6e2', sign: ['#f7f4ea', '#24456b'], noren: { text: 'とうふ', bg: '#24456b' }, awn: ['#f7f1e2', '#4f7fa5'] },
  tea: { frame: '#3f4a30', panel: '#5a6b42', sign: ['#33472f', '#f3e6b8'], noren: { text: 'お茶', bg: '#4f7a45' }, tile: true, stand: '新茶' },
  sembei: { frame: '#5a3524', panel: '#8a5a36', sign: ['#c9985f', '#2e1a12'], noren: { text: 'せんべい', bg: '#8f2f24' }, tile: true },
  sento: { frame: '#5f3f2c', panel: '#efe4cd', sign: ['#efe4cd', '#3a2a22'], noren: { text: 'ゆ', bg: '#2b4f86' }, tile: true, stand: '本日営業' },
  kissa: { frame: '#4a2a1e', panel: '#7a3a2a', sign: ['#3a1f18', '#f0c56a'], awn: ['#7a2f28', '#5f221e'], stand: 'コーヒー' },
  taiyaki: { frame: '#8a3a26', panel: '#c8553a', sign: ['#f7e6c0', '#b5301f'], noren: { text: 'たい焼き', bg: '#c8402f' }, awn: ['#fff4e0', '#d8573f'] },
  paper: { frame: '#5a6f7a', panel: '#e9e2d0', sign: ['#f2c65a', '#2f3a44'], awn: ['#f7f1e2', '#5f8f9a'], stand: 'ノート' },
  wagashi: { frame: '#6a4636', panel: '#efe2cc', sign: ['#efe2cc', '#5a2f38'], noren: { text: '和菓子', bg: '#8a5a78' }, tile: true },
};
/** Mặt tiền tiệm nhỏ rộng `w`, đặt trên mặt phẳng z = 0 hướng +Z. */
export function boutique(k: StreetKit, kind: Trade, name: string, w: number, seed: number) {
  const f = FRONT[kind]!, door = 1.5, flip = seed % 2 ? 1 : -1, dx = flip * (w / 2 - door / 2 - 0.35), win = w - door - 1.1, wx = -flip * (w / 2 - win / 2 - 0.3), z = 0.19;
  k.box(f.frame, w, 3.35, 0.24, 0, 0, 0.06); k.box(f.panel, win + 0.1, 0.5, 0.12, wx, 0.06, z); k.label(room(kind, seed, 1.95, 2 + (seed % 2)), win, 1.95, wx, 1.56, z + 0.01);
  for (let i = 0, n = Math.round(win / (f.tile ? 0.5 : 1.25)); i <= n; i++) k.box(f.frame, f.tile ? 0.05 : 0.075, 2.0, 0.08, wx - win / 2 + (i * win) / n, 0.56, z + 0.04); for (const y of [0.54, 2.5]) k.box(f.frame, win + 0.14, 0.09, 0.11, wx, y, z + 0.03); if (f.tile) k.box(f.frame, win, 0.05, 0.07, wx, 1.9, z + 0.04);
  k.label(room(kind, seed + 5, 2.15, 1), door, 2.15, dx, 1.09, z + 0.01); for (const e of [-1, 0, 1]) k.box(f.frame, e ? 0.1 : 0.06, 2.35, 0.13, dx + (e * door) / 2, 0, z + 0.02);
  if (f.noren) { k.label({ text: f.noren.text, bg: f.noren.bg, fg: '#fbf5e8', split: 3, glow: 0.4, size: 0.58 }, door + 0.35, 0.8, dx, 2.0, z + 0.3); k.rod('#8f6242', 0.022, [dx - door / 2 - 0.25, 2.42, z + 0.3], [dx + door / 2 + 0.25, 2.42, z + 0.3], 5); }
  if (f.tile) { const n = Math.round(w / 0.3); for (let i = 0; i < n; i++) k.boxr(i % 2 ? '#4c5661' : '#3d4751', w / n, 0.07, 0.95, -w / 2 + ((i + 0.5) * w) / n, 2.86, 0.62, 0.34); k.box(f.frame, w, 0.08, 0.08, 0, 2.64, 0.98); }
  else if (f.awn) { const n = Math.round(w / 0.42), s = (w * 0.96) / n; for (let i = 0; i < n; i++) { const x = -w * 0.48 + s * (i + 0.5), c = f.awn[i % 2]; k.boxr(c, s, 0.035, 1.05, x, 2.76, z + 0.52, 0.42); k.box(c, s, 0.2, 0.025, x, 2.36, z + 1.0); } }
  k.box(f.sign[0], w * 0.8, 0.62, 0.1, 0, 3.02, z + 0.02); k.label({ text: name, bg: f.sign[0], fg: f.sign[1], glow: 0.7, size: 0.68 }, w * 0.79, 0.56, 0, 3.33, z + 0.075);
  if (f.stand) k.at(dx - flip * (door / 2 + 0.55), 0, 1.15, 0.2 * flip, () => menuBoard(k, f.stand!, seed % 2 === 0)); k.at(-flip * (w / 2 - 0.35), 0, 0.62, 0, () => pot(k, 1.15, seed % 3 ? '#f3a3ba' : null));
  if (kind === 'sento') { k.box('#f7f1e2', 0.9, 0.9, 0.16, wx - flip * win * 0.2, 3.02, z + 0.42); k.label({ text: 'ゆ', bg: '#f7f1e2', fg: '#c8321f', glow: 0.9, size: 0.86 }, 0.86, 0.86, wx - flip * win * 0.2, 3.47, z + 0.51); }
  if (kind === 'taiyaki' || kind === 'tea') for (let i = 0; i < 3; i++) akachochin(k, wx - win * 0.32 + i * win * 0.32, 2.2, z + (f.tile ? 0.86 : 1.05), 0.42, kind === 'tea' ? '#b9d58a' : '#f0a04a', kind === 'tea' ? '茶' : '鯛');
  k.lamp(0, 1.7, 0.6, 3); k.pool(0, 1.5, w * 0.52, '#ffb566', 0.34);
}

/** Cửa hàng tiện lợi: kính trong nhìn thấy tủ lạnh, kệ hàng và quầy; đèn trắng dịu chứ không loá. */
export function konbiniShop(k: StreetKit) {
  const w = 10.5, d = 7.5, f = d / 2;
  k.box('#c9ccd0', w + 0.4, 0.15, d + 0.8, 0, 0, 0.2); k.box('#eceeec', w, 3.7, d, 0, 0.12, 0); k.box('#dfe2e3', w + 0.2, 0.18, d + 0.2, 0, 3.75, 0);
  for (const e of [-1, 1]) k.label({ ...room('konbini', e + 2, 2.25, 2, 0.62) }, 3.62, 2.25, e * 3.1, 1.44, f + 0.03);
  k.label({ ...room('konbini', 7, 2.25, 1, 0.66) }, 2.3, 2.25, 0, 1.44, f + 0.03); // cửa tự động
  for (const x of [-4.95, -3.7, -2.45, -1.2, 0, 1.2, 2.45, 3.7, 4.95]) k.box('#8d979f', x ? 0.07 : 0.05, 2.32, 0.1, x, 0.3, f + 0.05); for (const y of [0.27, 2.56]) k.box('#8d979f', w - 0.5, 0.08, 0.1, 0, y, f + 0.05);
  k.label({ text: '自動', bg: '#f2c233', fg: '#24262c', font: 'body', glow: 0.2 }, 0.26, 0.13, -0.3, 1.5, f + 0.06); k.label({ text: '営業中', sub: '24時間', bg: '#1f7f56', fg: '#ffffff', font: 'body', glow: 0.5 }, 0.62, 0.42, 1.7, 0.82, f + 0.06);
  let y = 2.72; for (const [c, h] of [['#2f9e6e', 0.26], ['#ffffff', 0.12], ['#ef7f3a', 0.16]] as const) { k.box(c, w + 0.24, h, d + 0.24, 0, y, 0); y += h; }
  k.box('#ffffff', 5.6, 0.86, 0.14, -1.2, 2.86, f + 0.16); k.label({ text: 'コンビニ さくら', bg: '#fbfbf7', fg: '#1f7f56', glow: 0.62, size: 0.66 }, 5.4, 0.76, -1.2, 3.29, f + 0.24);
  k.box('#5d676d', 0.5, 0.9, 0.44, 4.3, 0.15, f + 0.5); k.box('#2f77c4', 0.5, 0.9, 0.44, 4.85, 0.15, f + 0.5); // thùng phân loại rác
  k.pool(0, f + 1.8, 5.2, '#e8f0ff', 0.26); k.lamp(0, 1.7, f + 0.7, 3); k.block(w + 0.1, d + 0.1, 0, 0, 4); k.block(1.2, 0.5, 4.6, f + 0.5, 1.1);
}
/** Máy bán nước: mặt trưng bày sáng vừa đủ thấy màu lon. */
export function vendingBox(k: StreetKit, body: string, text: string, seed: number) {
  k.box(body, 1.1, 1.95, 0.8);
  k.label({ key: `mayban-${body}`, glow: 0.62, res: 220, draw: (c, W, H) => {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#dfeaf4'); g.addColorStop(1, '#aebfce'); c.fillStyle = g; c.fillRect(0, 0, W, H); const r = rng(seed * 9);
    for (let q = 0; q < 3; q++) { const y = H * (0.31 + q * 0.32); c.fillStyle = '#5f6f7e'; c.fillRect(0, y, W, H * 0.03); for (let i = 0; i < 7; i++) { const x = W * (0.09 + i * 0.137), col = ['#d8432c', '#2f77c4', '#f0b429', '#3f9a5f', '#8a5a3a', '#f3efe6', '#e58fae'][Math.floor(r() * 7)], k2 = H * (q ? 0.19 : 0.23); c.fillStyle = col; c.beginPath(); c.roundRect(x - W * 0.043, y - k2, W * 0.086, k2, W * 0.02); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x - W * 0.043, y - k2 * 0.62, W * 0.086, k2 * 0.26); c.fillStyle = seed % 2 ? '#d8432c' : '#2f77c4'; c.fillRect(x - W * 0.03, y + H * 0.036, W * 0.06, H * 0.022); } }
  } }, 0.94, 0.9, 0, 1.42, 0.405);
  k.box('#222a35', 0.6, 0.2, 0.04, -0.08, 0.26, 0.39); k.box('#d5dbe0', 0.14, 0.3, 0.04, 0.38, 0.6, 0.39); k.label({ text, bg: body, fg: '#ffffff', glow: 0.5, size: 0.62 }, 0.8, 0.15, -0.06, 0.82, 0.415); k.pool(0, 1.0, 1.7, '#dfeaff', 0.24);
}

// ——— Tầng trệt FootTown ———
/** Sảnh thang máy: ba cửa thang, bảng tầng, cô hướng dẫn và cây cảnh, vẽ theo phối cảnh sâu. */
const lobby: Label = { key: 'sanh-thap', glow: 0.92, res: 96, draw: (c, W, H) => {
  const poly = (col: string, p: number[][]) => { c.fillStyle = col; c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x * W, y * H) : c.moveTo(x * W, y * H))); c.fill(); };
  const B = { l: 0.17, r: 0.83, t: 0.2, b: 0.78 };
  poly('#f0dfc0', [[0, 0], [1, 0], [B.r, B.t], [B.l, B.t]]); poly('#c9b08c', [[0, 1], [B.l, B.b], [B.r, B.b], [1, 1]]); poly('#d9b98c', [[0, 0], [B.l, B.t], [B.l, B.b], [0, 1]]); poly('#d9b98c', [[1, 0], [B.r, B.t], [B.r, B.b], [1, 1]]); poly('#e8d2ac', [[B.l, B.t], [B.r, B.t], [B.r, B.b], [B.l, B.b]]);
  for (let i = 1; i < 6; i++) { const t = i / 6, a = 0.5 + (t - 0.5) * 2 * 0.33, b = t; poly('rgba(120,86,56,.22)', [[b - 0.004, 1], [b + 0.004, 1], [a + 0.002, B.b], [a - 0.002, B.b]]); } for (const t of [0.28, 0.62]) poly('rgba(120,86,56,.2)', [[B.l * (1 - t), B.b + 0.22 * t], [1 - B.l * (1 - t), B.b + 0.22 * t], [1 - B.l * (1 - t), B.b + 0.22 * t + 0.006], [B.l * (1 - t), B.b + 0.22 * t + 0.006]]);
  for (const t of [0.2, 0.62]) poly('#fff6de', [[0.18 + t * 0.12, 0.03 + t * 0.15], [0.82 - t * 0.12, 0.03 + t * 0.15], [0.81 - t * 0.12, 0.05 + t * 0.15], [0.19 + t * 0.12, 0.05 + t * 0.15]]);
  for (let i = 0; i < 3; i++) { // cửa thang
    const x = 0.25 + i * 0.185; poly('#d4432a', [[x - 0.012, 0.33], [x + 0.142, 0.33], [x + 0.142, B.b], [x - 0.012, B.b]]); const g = c.createLinearGradient(x * W, 0, (x + 0.13) * W, 0); g.addColorStop(0, '#aeb9bf'); g.addColorStop(0.5, '#e3eaec'); g.addColorStop(1, '#9ba8af'); c.fillStyle = g; c.fillRect(x * W, 0.36 * H, 0.13 * W, (B.b - 0.36) * H); c.fillStyle = '#5f6b72'; c.fillRect((x + 0.063) * W, 0.36 * H, 0.004 * W, (B.b - 0.36) * H); c.fillStyle = '#23202a'; c.fillRect((x + 0.03) * W, 0.265 * H, 0.07 * W, 0.05 * H); c.fillStyle = '#ffb45a'; c.font = `800 ${H * 0.042}px ${FONT.body}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(['▲ 1F', '▼ 150m', '▲ 1F'][i], (x + 0.065) * W, 0.292 * H);
  }
  c.fillStyle = '#24406a'; c.fillRect(0.30 * W, 0.205 * H, 0.4 * W, 0.052 * H); c.fillStyle = '#ffffff'; c.font = `800 ${H * 0.04}px ${FONT.body}`; c.fillText('展望台エレベーター  Main Deck', 0.5 * W, 0.232 * H);
  poly('#8a3a28', [[0.03, 0.62], [0.13, 0.6], [0.13, 0.86], [0.03, 0.97]]); poly('#f3e4c4', [[0.02, 0.6], [0.14, 0.58], [0.14, 0.605], [0.02, 0.63]]); poly('#d4432a', [[0.02, 0.3], [0.13, 0.33], [0.13, 0.4], [0.02, 0.39]]);
  const who = (x: number, y: number, s: number, coat: string, hair: string, hat?: string) => { c.fillStyle = coat; c.beginPath(); c.roundRect((x - s * 0.55) * W, (y - s * 2.6) * H, s * 1.1 * W, s * 2.6 * H, s * 0.5 * W); c.fill(); c.fillStyle = '#edc3a0'; c.beginPath(); c.arc(x * W, (y - s * 3.2) * H, s * 0.62 * W, 0, 7); c.fill(); c.fillStyle = hair; c.beginPath(); c.arc(x * W, (y - s * 3.3) * H, s * 0.65 * W, Math.PI * 0.95, Math.PI * 2.05); c.fill(); if (hat) { c.fillStyle = hat; c.beginPath(); c.arc(x * W, (y - s * 3.5) * H, s * 0.6 * W, Math.PI, 0); c.fill(); c.fillRect((x - s * 0.8) * W, (y - s * 3.55) * H, s * 1.6 * W, s * 0.25 * H); } };
  who(0.085, 0.72, 0.036, '#e0492a', '#2a2024', '#24315c'); who(0.44, 0.85, 0.042, '#4f7fa5', '#3a2620'); who(0.545, 0.84, 0.032, '#f2c233', '#241c1e', '#d8432c'); who(0.74, 0.88, 0.044, '#6b4a78', '#6a4a34');
  for (const x of [0.2, 0.86]) { c.fillStyle = '#a9583c'; c.fillRect((x - 0.018) * W, 0.76 * H, 0.036 * W, 0.08 * H); c.fillStyle = '#4f8048'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse((x + (i - 4) * 0.007) * W, (0.68 - Math.abs(i - 4) * -0.008) * H, 0.007 * W, 0.075 * H, (i - 4) * 0.22, 0, 7); c.fill(); } }
} };
/** Kính tầng trệt mặt nam của FootTown: tám gian hàng sáng đèn và sảnh thang máy ở giữa. */
export function footTownShops(k: StreetKit) {
  const front = TOWER_AT.z + 23, bays: [Trade, string, string, string][] = [['court', 'フードコート', '#2f6a4a', '#fff6e0'], ['crepe', 'クレープ', '#f7d3d8', '#b3355c'], ['gacha', 'ガチャガチャ', '#46407a', '#ffe08a'], ['omiyage', 'おみやげ', '#d4432a', '#fff6e6'], ['ticket', 'チケット', '#24406a', '#ffffff'], ['postcard', '絵はがき', '#efe2c4', '#7a3a2a'], ['sembei', 'お菓子', '#8f2f24', '#fff0cf'], ['kissa', '喫茶 タワー', '#3a1f18', '#f0c56a']];
  k.at(TOWER_AT.x, TOWER_AT.y, front, 0, () => {
    const L = (29 - 4.6) / 4;
    bays.forEach(([kind, name, bg, fg], i) => {
      const c = i < 4 ? -29 + L * (i + 0.5) : 4.6 + L * (i - 3.5), edge = i === 0 ? 0.36 : i === 7 ? -0.36 : 0, w = L - 0.74 - Math.abs(edge) * 0.5;
      k.label({ ...room(kind, i + 20, 3.4, 3, 0.95) }, w, 3.42, c + edge * 0.5, 2.13, -0.485);
      k.label({ text: name, bg, fg, glow: 0.75, size: 0.62, font: 'body' }, Math.min(w * 0.62, 3.4), 0.42, c + edge * 0.5, 4.12, 0.03); k.pool(c, 2.2, 3.4, '#ffc58a', 0.22, 0.09);
    });
    k.label(lobby, 9.1, 3.86, 0, 1.97, -3.385);
    for (const x of [-3.9, 3.9]) { k.box('#6d5a4a', 0.62, 0.55, 0.62, x, 0.03, -2.6); k.ball('#4f8048', 0.42, x, 0.92, -2.6, 1, 1.1, 1, 1); k.ball('#6ba055', 0.3, x + 0.08, 1.24, -2.55, 1, 1, 1, 0); }
    k.box('#8f2f24', 3.2, 0.02, 3.6, 0, 0.032, -1.4); k.pool(0, 1.2, 6, '#ffd29a', 0.4, 0.1);
  });
}
