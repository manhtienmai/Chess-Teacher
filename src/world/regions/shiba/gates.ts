import * as THREE from 'three';
import type { StreetKit } from '../../city';
import { Kit } from '../../kit';
import * as T from '../../temple-kit';

/** Cổng tám chân ba gian một tầng 八脚門, hai gian bên có tượng canh. Hai cổng còn lại của lăng Tokugawa dùng chung khung này. */
export interface GuardGate { /** Mép mái. */ w: number; d: number; /** Cao độ mép mái và từ đó lên nóc. */ y: number; h: number; kind: 'irimoya' | 'kirizuma'; lacquer: string; tile: string; tileDark: string; /** Đầu hồi cong 唐破風 giữa mái trước và sau. */ kara?: boolean; guard: 'nio' | 'ten' }
const GOLD = '#d1a13c', BANDS = ['#2f6f64', '#d7b24c', '#2f5c94', '#efe6cf', '#b4382a', '#3f8a5c'];

/** Thần canh cổng: `nio` là lực sĩ mình trần đỏ, `ten` là thiên vương mặc giáp, chân đạp quỷ. Cao chừng 2,3 m, mặt +Z. */
function guardian(k: Kit, kind: GuardGate['guard'], side: number) {
  const ten = kind === 'ten', skin = ten ? (side < 0 ? '#c9705a' : '#6f93b0') : '#a8452f', cloth = ten ? (side < 0 ? '#2f6f64' : '#8f3b30') : '#4f6b46'; k.ball('#6d675c', 0.62, 0, 0.1, 0, 1, 0.42, 0.7, 1); if (ten) k.ball('#5d6b4a', 0.3, side * 0.2, 0.34, 0.14, 1.5, 0.7, 1, 1);
  for (const e of [-1, 1]) k.rod(ten ? '#b08a3a' : skin, 0.14, [e * 0.2, 0.36, 0.02], [e * 0.15, 1.02, 0], 7, 0.17); k.put(new THREE.LatheGeometry([[0.4, 0], [0.44, 0.1], [0.3, 0.42], [0.25, 0.52]].map(([x, y]) => new THREE.Vector2(x, y)), 10), cloth, 0, 0.74, 0);
  k.ball(ten ? '#b08a3a' : skin, 0.36, 0, 1.46, 0, 1, 1.05, 0.7, 1); if (ten) for (const e of [-1, 1]) k.ball('#8a6a2c', 0.17, e * 0.36, 1.68, 0, 1, 0.8, 1, 1); k.ball(skin, 0.18, 0, 1.98, 0.02, 1, 1.12, 1, 1); k.ball('#2c2420', 0.19, 0, 2.08, -0.03, 1, 0.85, 1, 1); k.ball(ten ? GOLD : '#2c2420', 0.09, 0, 2.27, -0.02, 1, 1.3, 1, 0);
  const s = side, up: [number, number, number] = [s * 0.62, 1.96, 0.16], low: [number, number, number] = [-s * 0.5, 1.12, 0.26]; k.rod(skin, 0.1, [s * 0.36, 1.66, 0], [s * 0.66, 1.52, 0.1], 6); k.rod(skin, 0.085, [s * 0.66, 1.52, 0.1], up, 6); k.rod(skin, 0.1, [-s * 0.36, 1.66, 0], [-s * 0.6, 1.36, 0.06], 6); k.rod(skin, 0.085, [-s * 0.6, 1.36, 0.06], low, 6);
  if (ten) { k.rod('#6b4a2e', 0.03, [s * 0.62, 0.3, 0.2], [s * 0.62, 2.6, 0.16], 6); k.cyl('#d9dde0', 0.005, 0.07, 0.34, s * 0.62, 2.6, 0.16, 6); if (s < 0) k.rod('#e8dcbc', 0.05, [low[0] - 0.12, low[1], 0.3], [low[0] + 0.14, low[1] + 0.05, 0.3], 7); else k.cyl(GOLD, 0.07, 0.12, 0.26, low[0], low[1], 0.3, 7); }
  k.put(new THREE.TorusGeometry(0.33, 0.028, 5, 20), GOLD, 0, 2.02, -0.16); for (const e of [-1, 1]) k.rod(ten ? '#9fb6c9' : '#c9b48a', 0.035, [e * 0.3, 1.9, -0.18], [e * 0.72, 0.8, -0.1], 5, 0.015);
}
/** Mái cong 唐破風: dải ngói uốn, diềm sơn vàng, mặt hồi chạm hoa. Đỉnh cao `h`, mặt trước ở z = 0, kéo về −Z `deep` mét. */
function karahafu(k: Kit, w: number, h: number, deep: number, o: GuardGate) {
  const n = 24, f = (t: number) => h * (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.abs(t) * 1.12))) + 0.24 * Math.max(0, Math.abs(t) - 0.75) * 4 * h * 0.3, band = (lo: number, hi: number, len: number, z: number, c: string, grow = 0) => { const s = new THREE.Shape(); for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1; s.lineTo(t * (w / 2 + grow), f(t) + hi); } for (let i = n; i >= 0; i--) { const t = (i / n) * 2 - 1; s.lineTo(t * (w / 2 + grow), f(t) + lo); } k.put(new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }), c, 0, 0, z); };
  band(0, 0.26, deep, -deep, o.tile, 0.12); band(-0.3, 0, 0.16, -0.24, o.lacquer); band(-0.36, -0.29, 0.18, -0.24, GOLD); const s = new THREE.Shape(); s.moveTo(-w * 0.44, -0.2); for (let i = 1; i < n; i++) { const t = (i / n) * 2 - 1; s.lineTo(t * w * 0.44, Math.max(-0.2, f(t) - 0.34)); } s.lineTo(w * 0.44, -0.2); k.put(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }), '#efe6cf', 0, 0, -0.5);
  k.box(o.lacquer, w * 0.9, 0.24, 0.2, 0, -0.32, -0.42); for (const [x, y, r, c] of [[0, h * 0.42, 0.24, GOLD], [-0.42, h * 0.28, 0.16, '#2f6f64'], [0.42, h * 0.28, 0.16, '#2f6f64'], [-0.8, h * 0.1, 0.12, '#b4382a'], [0.8, h * 0.1, 0.12, '#b4382a']] as const) k.ball(c, r, x, y, -0.4, 1, 0.8, 0.4, 1); k.ball(GOLD, 0.2, 0, h - 0.42, -0.04, 0.8, 1.2, 0.4, 1); for (const e of [-0.5, 0, 0.5]) k.rod(o.tileDark, 0.09, [e * w * 0.5, f(e) + 0.28, -deep], [e * w * 0.5, f(e) + 0.28, 0.02], 6);
}
export function guardGate(k: StreetKit, o: GuardGate) {
  const { lacquer: R, w, d } = o, over = o.kind === 'irimoya' ? 2.5 : 1.9, bw = w - over * 2, bd = d - over * 2, top = o.y - 0.75, X = [-bw / 2, -bw * 0.17, bw * 0.17, bw / 2], Z = [-bd / 2, 0, bd / 2], dark = '#7d2418', stone = '#a29c90';
  k.box(stone, bw + 1.8, 1, bd + 1.6, 0, -0.55, 0); k.box('#8f897c', bw + 2.6, 0.72, bd + 2.4, 0, -0.55, 0);
  for (const x of X) for (const z of Z) { k.cyl('#8f897c', 0.42, 0.46, 0.14, x, 0.45, z, 12); k.cyl(R, 0.27, 0.28, top - 0.5, x, 0.55, z, 12); k.cyl(GOLD, 0.285, 0.285, 0.2, x, 0.6, z, 12); k.cyl('#2f5c94', 0.285, 0.285, 0.3, x, top - 0.7, z, 12); k.cyl(GOLD, 0.29, 0.29, 0.06, x, top - 0.78, z, 12); }
  // Xà, dải hoa văn nhiều màu, đấu củng
  for (const z of Z) { k.box(R, bw + 0.9, 0.34, 0.26, 0, top - 0.28, z); k.box(R, bw + 0.3, 0.22, 0.2, 0, top - 1.35, z); for (const e of [-1, 1]) k.box(GOLD, 0.05, 0.36, 0.28, e * (bw / 2 + 0.46), top - 0.29, z); } for (const x of X) for (const [y, h2] of [[top - 0.28, 0.34], [top - 1.35, 0.22]] as const) k.box(R, 0.24, h2, bd + (y > top - 1 ? 0.9 : 0), x, y, 0);
  for (const f of [-1, 1]) { const n = Math.round(bw / 0.42); for (let i = 0; i < n; i++) { k.box(BANDS[i % 6], bw / n - 0.02, 0.5, 0.07, -bw / 2 + ((i + 0.5) * bw) / n, top - 0.98, f * (bd / 2 + 0.06)); if (i % 2) k.ball(GOLD, 0.09, -bw / 2 + ((i + 0.5) * bw) / n, top - 0.73, f * (bd / 2 + 0.1), 1, 1, 0.5, 0); } const m = Math.round(bd / 0.42); for (let i = 0; i < m; i++) k.box(BANDS[i % 6], 0.07, 0.5, bd / m - 0.02, f * (bw / 2 + 0.06), top - 0.98, -bd / 2 + ((i + 0.5) * bd) / m); }
  const arms = (len: number, put: (t: number, i: number) => void) => { const n = Math.max(2, Math.round(len / 0.95)); for (let i = 0; i <= n; i++) put((i / n - 0.5) * len, i); };
  for (const f of [-1, 1]) { arms(bw, (x, i) => { for (let j = 0; j < 3; j++) k.box(j % 2 ? '#2f6f64' : R, 0.24, 0.18, 0.4 + j * 0.42, x, top + 0.08 + j * 0.2, f * (bd / 2 + 0.1 + j * 0.16)); k.box(GOLD, 0.25, 0.1, 0.05, x, top + 0.52, f * (bd / 2 + 1.03)); if (i) k.box('#2f5c94', 0.5, 0.13, 0.16, x - 0.45, top + 0.3, f * (bd / 2 + 0.2)); }); arms(bd, (z) => { for (let j = 0; j < 3; j++) k.box(j % 2 ? '#2f6f64' : R, 0.4 + j * 0.42, 0.18, 0.24, f * (bw / 2 + 0.1 + j * 0.16), top + 0.08 + j * 0.2, z); }); }
  k.box('#efe6cf', bw - 0.2, 0.7, bd - 0.2, 0, top + 0.05, 0); k.box(dark, bw + 1.6, 0.16, bd + 1.6, 0, top + 0.62, 0);
  // Gian bên: vách, chấn song, tượng; gian giữa: hai cánh cửa mở
  for (const e of [-1, 1]) {
    const cx = (e * (X[3] + X[2])) / 2, cw = X[3] - X[2]; k.box(dark, cw - 0.4, top - 1.9, 0.1, cx, 0.55, 0); k.box(dark, 0.1, top - 1.9, bd - 0.4, e * (bw / 2), 0.55, 0); k.box(dark, 0.1, top - 1.9, bd / 2 - 0.3, e * X[2], 0.55, bd / 4);
    k.box(R, cw - 0.4, 0.62, 0.12, cx, 0.45, bd / 2); k.box(GOLD, cw - 0.4, 0.05, 0.14, cx, 1.07, bd / 2); const n = Math.round(cw / 0.3); for (let i = 1; i < n; i++) k.box(R, 0.05, 1.7, 0.05, cx - cw / 2 + (i * cw) / n, 1.1, bd / 2); k.box(R, cw - 0.4, 0.12, 0.12, cx, 2.75, bd / 2);
    k.box(stone, cw - 0.7, 0.35, bd / 2 - 0.5, cx, 0.45, bd / 4); k.at(cx, 0.78, bd / 4 + 0.08, 0, () => guardian(k, o.guard, e)); k.box(R, 1.16, top - 1.9, 0.09, e * (X[2] - 0.1), 0.5, -0.65, Math.PI / 2); for (const y of [1.2, 2.2]) k.ball(GOLD, 0.07, e * (X[2] - 0.17), y, -0.65, 1, 1, 1, 0); k.block(cw + 0.3, bd + 0.5, cx, 0, 4);
  }
  const roof = (g: T.RoofSpec) => T.irimoya(k, g); roof({ kind: o.kind, w, d, y: o.y, h: o.h, body: { w: bw + 0.4, d: bd + 0.4 }, reach: 1, trim: R, tile: o.tile, tileDark: o.tileDark, rafter: 0.5, pitch: 0.55, lift: 0.5 });
  if (o.kara) for (const ry of [0, Math.PI]) k.at(0, 0, 0, ry, () => k.at(0, o.y + 0.32, d / 2 + 0.3, 0, () => karahafu(k, bw * 0.52, 1.35, 3, o)));
  for (let i = 0; i < 3; i++) k.box('#b3ac9e', bw * 0.36, 0.15, 0.36, 0, 0.3 - i * 0.15, bd / 2 + 1 + i * 0.32); k.pool(0, bd / 2 + 1.2, 3.4, '#ffb566', 0.34); k.lit('#ffe2ae', 0.26, 0.4, 0.26, 0, top - 1.95, bd / 2 - 0.3); k.lamp(0, top - 1.7, bd / 2, 3);
}
