import * as THREE from 'three';
import { clamp, noise2, rng } from '../../core/math';
import * as C from '../city';
import { Kit, solidMaterial, type Color } from '../kit';
import type { TreeSpot } from '../nature';
import * as P from '../props';
import * as T from '../temple-kit';
import { Train } from '../train';
import { mural } from './skytree-asakusa';
import type { Lamps } from './skytree-ground';
import { festoon, type Paper } from './skytree-lanterns';
import { BRIDGE, FLAME, LANDING, PIER, PIER_STEPS, PIER_Y, RAIL_BRIDGE, RIVER, ROAD_X, STAIRS, STAIR_RUN, STAIR_W, TERRACE_Y, WALL, WATER_Y, deckY } from './skytree-layout';
import { shopRow } from './skytree-shops';

const RED = '#c8402f', RED_D = '#8e2c24', STONE = '#a8a49a', STONE_D = '#8f8b82', STEEL = '#5f6a70';
const BACK = Math.PI;
type P3 = [number, number, number];

/** Biển chỉ đường xanh chàm hai mặt, chân thép. Mặt chính hướng +Z trước khi xoay. */
function signpost(k: C.StreetKit, x: number, z: number, face: number, lines: string[]) {
  k.at(x, 0, z, face, () => {
    k.cyl(STEEL, 0.05, 0.06, 2.9, 0, 0, 0, 8); k.box(STEEL, 0.16, 0.05, 0.16, 0, 2.9, 0);
    lines.forEach((t, i) => { const y = 2.55 - i * 0.44; k.box('#1f3f66', 1.9, 0.38, 0.05, 0, y - 0.19, 0.07); k.label({ text: t, bg: '#1f3f66', fg: '#ffffff', font: 'body', glow: 0.7, size: 0.62 }, 1.84, 0.34, 0, y, 0.1); });
    k.block(0.2, 0.2, 0, 0, 2.8);
  });
}

// ——— Công viên Sumida, bờ tây ———
/** Những khoảng hở giữa hàng cây để nhìn trọn ngọn tháp. */
const GAPS: [number, number][] = [[-80, -72.5], [-29, -10], [12, 43], [74, 96]];
const gap = (x: number, pad = 0) => GAPS.some(([a, b]) => x > a - pad && x < b + pad);
/** Hai hàng anh đào dọc lối đi. */
export function parkTrees(): TreeSpot[] {
  const out: TreeSpot[] = [], r = rng(19);
  for (let x = -109; x < 92; x += 8.2) {
    if (!gap(x)) out.push({ x: x + r() - 0.5, z: -2.2 + r() * 0.5, s: 1.26 + r() * 0.24 });
    if (!gap(x + 4, -5) && x < 78) out.push({ x: x + 4 + r() - 0.5, z: 9.8 + r() * 0.8, s: 1.3 + r() * 0.26 });
  }
  // Cây ở mép trái điểm ngắm bờ bắc: lùi và nhỏ hơn một chút để tán không chạm vào thân tháp
  const edge = out.find((t) => t.z < 0 && Math.abs(t.x + 84.4) < 1)!; Object.assign(edge, { x: -85.3, z: -2.1, s: 1.24 });
  return out;
}

export function buildPark(k: C.StreetKit, L: Lamps, papers: Paper[], lite: boolean) {
  const { reach } = RIVER, top = WALL.west;
  // Tường chắn, thềm sông, mép nước, chạy hết đoạn sông tự dựng
  // (chia đốt ngắn: đốt gần bắt được ánh đèn, và tránh sai số nội suy của những mặt dài cả cây số)
  const cuts: number[] = [];
  for (let x = -reach; x < reach;) { cuts.push(x); x += Math.abs(x + 3.5) < 126 ? 3.5 : 38.36; }
  cuts.push(reach);
  for (const [z, out] of [[top, -1], [WALL.east, 1]] as const) for (let i = 0; i < cuts.length - 1; i++) {
    const w = cuts[i + 1] - cuts[i], x = cuts[i] + w / 2, edge = out < 0 ? RIVER.z1 : RIVER.z0;
    if (out > 0 && w < 10 && i % 3) continue;
    const l = out > 0 && w < 10 ? Math.min(w * 3, reach) : w, cx = cuts[i] + l / 2;
    k.box(STONE, l, -TERRACE_Y, 0.5, out > 0 ? cx : x, TERRACE_Y, z - out * 0.25); k.box('#bcb7ab', l, 0.24, 0.6, out > 0 ? cx : x, -0.02, z - out * 0.24);
    k.box(STONE_D, l, 2.6, 0.7, out > 0 ? cx : x, WATER_Y - 1.2, edge - out * 0.3); k.box('#b7b2a6', l, 0.16, 0.8, out > 0 ? cx : x, TERRACE_Y - 0.1, edge - out * 0.36);
  }
  const holes = STAIRS.map(({ top: t, dir }) => [Math.min(t, t - dir * LANDING), Math.max(t, t - dir * LANDING)] as const).sort((a, b) => a[0] - b[0]);
  // Lan can trên bờ (xanh thép) và lan can sát nước
  const rail = (x0: number, x1: number, y: number, z: number, h: number, c: Color, block = true) => {
    const n = Math.max(1, Math.round((x1 - x0) / 2));
    for (let i = 0; i <= n; i++) k.box(c, 0.07, h, 0.07, x0 + ((x1 - x0) * i) / n, y, z);
    k.box('#7a5a44', x1 - x0, 0.07, 0.12, (x0 + x1) / 2, y + h, z); for (const f of [0.28, 0.56, 0.82]) k.box(c, x1 - x0, 0.035, 0.035, (x0 + x1) / 2, y + h * f - 0.02, z);
    if (block) k.block(x1 - x0, 0.14, (x0 + x1) / 2, z, y + h - 0.25); // lan can thưa: camera nhìn qua được phần trên
  };
  let from = -118; for (const [a, b] of holes) { rail(from, a, 0.2, top + 0.12, 0.95, STEEL); from = b; } rail(from, 95.4, 0.2, top + 0.12, 0.95, STEEL);
  const gate = PIER_STEPS.half + 0.1; // chỗ hở duy nhất là ba bậc xuống bến
  rail(-118, PIER_STEPS.x - gate, TERRACE_Y, RIVER.z1 + 0.35, 0.95, '#6d777c'); rail(PIER_STEPS.x + gate, 95, TERRACE_Y, RIVER.z1 + 0.35, 0.95, '#6d777c');
  // Bậc thang xuống thềm
  for (const { top: t, dir } of STAIRS) {
    k.box(STONE, LANDING, -TERRACE_Y, STAIR_W, t - (dir * LANDING) / 2, TERRACE_Y, top - STAIR_W / 2 - 0.05);
    for (let i = 0; i < 10; i++) k.box(i % 2 ? '#b3aea2' : '#a9a498', STAIR_RUN / 10, -TERRACE_Y * (1 - (i + 1) / 10) + 0.01, STAIR_W, t + dir * (STAIR_RUN / 10) * (i + 0.5), TERRACE_Y, top - STAIR_W / 2 - 0.05);
    const zR = top - STAIR_W - 0.05, xe = t - dir * LANDING;
    k.rod(STEEL, 0.035, [xe, 0.95, zR], [t, 0.95, zR]); k.rod(STEEL, 0.035, [t, 0.95, zR], [t + dir * STAIR_RUN, TERRACE_Y + 0.95, zR]);
    for (const u of [-LANDING, -LANDING / 2, 0, STAIR_RUN / 2, STAIR_RUN]) { const y = u <= 0 ? 0 : (TERRACE_Y * u) / STAIR_RUN; k.box(STEEL, 0.06, 0.97, 0.06, t + dir * u, y, zR); }
    k.block(LANDING, 0.2, t - (dir * LANDING) / 2, zR, 0.6); k.block(0.16, STAIR_W, xe - dir * 0.02, top - STAIR_W / 2, 0.9);
    k.rod(STEEL, 0.035, [xe, 0.95, zR], [xe, 0.95, top]);
    for (let i = 0; i < 4; i++) k.block(STAIR_RUN / 4, 0.2, t + dir * (STAIR_RUN / 4) * (i + 0.5), zR, 0.95 + (TERRACE_Y * (i + 0.5)) / 4); // thấp dần theo tay vịn
  }
  // Đèn lồng hội hoa: cột gỗ sát hàng cây, dây đèn treo cao ngang bụng tán hoa
  const wood = '#5f4336', STEP = 8.2;
  for (const [z, side, x0] of [[-1.6, -1, -105], [9.35, 1, -100.9]] as const) for (let x = x0; x < 88; x += STEP) { // cột đứng giữa hai gốc cây
    if (side < 0 && gap(x + STEP / 2, x < -60 ? 4.6 : 3)) continue; // chỗ ngắm tháp ở bờ bắc thoáng hẳn, không cột
    for (const q of [x, x + STEP]) { k.cyl(wood, 0.045, 0.065, 4.15, q, 0, z, 6); k.box(wood, 0.05, 0.05, 0.34, q, 3.98, z); k.block(0.12, 0.12, q, z, 2.6); }
    festoon(k, papers, [x, 4.02, z], [x + STEP, 4.02, z], lite ? 3 : 5, 0.34);
    L.add(x + STEP / 2, 3.2, z, 7.6, 1.5, '#ff9d6e'); L.add(x, 3.2, z, 6, 0.8, '#ff9d6e');
  }
  festoon(k, papers, [-88.6, 4.02, -1.6], [-84.3, 3.95, -2], 3, 0.3); L.add(-86.4, 3.2, -1.8, 6, 1.3, '#ff9d6e'); // dây cuối buộc vào gốc cây
  // Ghế đá gỗ nhìn ra sông, tấm bạt ngắm hoa
  for (const x of [-92, -75.6, -51, -34.6, -1.4, 8, 34.6, 59.2, 78]) k.at(x, 0, 6.2, BACK, () => { for (let i = 0; i < 4; i++) k.box(i % 2 ? '#a87450' : '#b5805a', 1.8, 0.05, 0.11, 0, 0.42, -0.2 + i * 0.13); for (const s of [-0.7, 0.7]) k.box('#4a5257', 0.08, 0.42, 0.44, s, 0, 0); k.block(1.8, 0.55, 0, 0, 0.6); });
  for (const [x, z, a] of [[-84, 11.6, 0.1], [-58.6, 12, -0.12], [-42.6, 11.4, 0.2], [50.2, 11.7, 0.06], [62.4, 12.2, -0.18]] as const) { k.at(x, 0, z, a, () => P.picnic(k)); k.block(3.6, 2.8, x, z, 0.4); }
  // Hàng rào thấp ngăn bãi cỏ với phố, chừa lối ở hai ngõ
  for (const [a, b] of [[-112, -31], [-9, 11], [29, 74]] as const) { for (let x = a; x <= b; x += 1.6) k.cyl('#7a5a44', 0.05, 0.055, 0.62, x, 0, 14.6, 6); for (const y of [0.3, 0.55]) k.rod('#8a6a50', 0.03, [a, y, 14.6], [b, y, 14.6], 5); k.block(b - a, 0.14, (a + b) / 2, 14.6, 0.6); }
  signpost(k, 100.5, 12.8, -0.35, ['吾妻橋 ↑', 'スカイツリー ↑']); signpost(k, -13.1, 15.4, 0.15, ['隅田公園 ↑', '屋形船 →']); signpost(k, 24.6, 15.2, -0.2, ['屋形船 →', '← 浅草寺']);
  // Hai đầu công viên khép lại bằng bồn hoa và rào thấp
  for (const [x, zs] of [[-113.4, [-2.6, 0.4, 3.4, 6.4, 9.4, 12.6, 16, 19.4]]] as const) for (const z of zs) k.at(x, 0, z, Math.PI / 2, () => C.planter(k, 2.5, 0.7, z % 2 ? '#f3a3ba' : '#e86a8a'));
  // Hàng quán nhỏ ở khoảng trống trước ngõ chùa, biển công viên
  k.at(-9.4, 0, 12.2, BACK, () => T.stall(k, 'dango', { seed: 4 })); k.at(31.4, 0, 12.2, BACK, () => T.stall(k, 'tea', { seed: 8 }));
  L.add(-9.4, 2.3, 9.8, 5, 1.2); L.add(31.4, 2.3, 9.8, 5, 1.2);
  k.at(-28.6, 0, 8.6, 0.5, () => { k.box(STONE_D, 1.9, 0.3, 0.7); k.put(new THREE.IcosahedronGeometry(1, 1), '#96938a', 0, 1.0, 0, 0, 0.4, 0, 0.92, 0.95, 0.34); k.label({ text: '隅田公園', bg: null, fg: '#f4ead6', vertical: true, glow: 0.35, size: 0.9 }, 0.42, 1.25, 0, 1.05, 0.36); k.block(1.8, 0.8, 0, 0, 1.8); });
  for (const x of [-20, 20]) for (const e of [-1, 1]) k.at(x + e * 5.2, 0, 14.2, 0, () => T.stoneLantern(k, 'kasuga', { seed: Math.round(x + e * 3) }));
  // Tranh gốm trên tường thềm sông, như ở Sumida River Terrace
  for (let x = -97, i = 0; x < 88; x += 14, i++) { if (STAIRS.some((q) => Math.abs(q.top + (q.dir * STAIR_RUN) / 3 - x) < 6)) continue; k.box('#6d5a4a', 3.7, 1.22, 0.05, x, TERRACE_Y + 0.3, top - 0.03); k.label({ key: `wall${i % 4}`, draw: mural(i), glow: 0.3, res: 110 }, 3.5, 1.06, x, TERRACE_Y + 0.91, top - 0.065, BACK); }
  // Đèn thềm sông
  for (let x = -104; x < 92; x += 14) { k.box('#4a5257', 0.16, 0.55, 0.16, x, TERRACE_Y, top - 0.65); k.lit('#ffd9a0', 0.12, 0.16, 0.12, x, TERRACE_Y + 0.36, top - 0.72); L.add(x, TERRACE_Y + 0.7, top - 1.3, 7.5, 1.9, '#ffb469', 0.9); }
}

/** Bến thuyền: cầu phao gỗ, quầy vé, biển 屋形船. */
export function buildPier(k: C.StreetKit, L: Lamps) {
  const { x0, x1, z0, z1 } = PIER, y = PIER_Y, w = x1 - x0, cx = (x0 + x1) / 2;
  k.box('#8a6a4c', w, 0.26, z1 - z0, cx, y - 0.26, (z0 + z1) / 2); k.box('#4a4f55', w - 0.6, 0.7, z1 - z0 - 0.5, cx, y - 0.95, (z0 + z1) / 2);
  for (let i = 0; i <= 9; i++) k.box(i % 2 ? '#9a7756' : '#7f6046', 0.05, 0.02, z1 - z0, x0 + 0.4 + (i * (w - 0.8)) / 9, y, (z0 + z1) / 2);
  // Ba bậc gỗ có tay vịn từ thềm sông xuống bến
  const S = PIER_STEPS, drop = TERRACE_Y - y;
  for (let i = 0; i < S.n; i++) k.box(i % 2 ? '#a58560' : '#b08f68', S.half * 2, drop * (1 - (i + 1) / (S.n + 1)), S.run / S.n + 0.01, S.x, y, S.z - (S.run * (i + 0.5)) / S.n);
  for (const s of [-1, 1]) { const px = S.x + s * (S.half + 0.08); for (const [z, h] of [[S.z + 0.35, TERRACE_Y], [S.z - S.run, y]] as const) { k.cyl('#5b4636', 0.055, 0.065, 1.05, px, h, z, 8); k.ball('#c9a24a', 0.08, px, h + 1.08, z, 1, 0.8, 1); } k.rod('#7a5a44', 0.045, [px, TERRACE_Y + 0.98, S.z + 0.35], [px, y + 0.98, S.z - S.run]); k.block(0.16, S.run + 0.4, px, S.z - S.run / 2 + 0.1, 0.6); }
  for (const x of [x0 + 0.2, x1 - 0.2]) for (const z of [z0 + 0.2, z1 - 0.3]) { k.cyl('#5b4636', 0.13, 0.13, 3.6, x, y - 1.6, z, 8); k.block(0.3, 0.3, x, z, 1); }
  for (const x of [x0 + 0.2, x1 - 0.2]) { k.rod('#d9c7a0', 0.03, [x, y + 1.5, z0 + 0.2], [x, y + 1.5, z1 - 0.3], 5); }
  for (const x of [x0 + 0.2, cx, x1 - 0.2]) { if (x !== cx) k.at(x, y + 2.05, z0 + 0.2, 0, () => k.lantern('#e6492f', 0.24, 0.56, 0, 0, 0)); L.add(x, y + 1.9, z0 + 0.4, 6, 1.3, '#ff9a55'); }
  // Quầy vé trên bờ
  k.at(35.6, 0, -2.9, 0, () => {
    k.box('#6f4a34', 2.6, 1.0, 1.4); k.box('#b58a62', 2.8, 0.07, 1.6, 0, 1.0, 0); for (const [x, z] of [[-1.2, -0.6], [1.2, -0.6], [-1.2, 0.6], [1.2, 0.6]]) k.box('#4b3328', 0.12, 2.5, 0.12, x, 0, z);
    k.box('#6f4a34', 2.4, 1.4, 0.08, 0, 1.05, -0.62); k.roof(3.6, 2.5, 0.8, 2.5, { lift: 0.16, sag: 0.1, a: '#5a646b', b: '#4b545b', gable: '#6f4a34' });
    k.label({ text: '屋形船のりば', bg: '#26304c', fg: '#ffffff', glow: 0.9, size: 0.7 }, 2.5, 0.46, 0, 2.28, 0.72); k.label({ text: '川遊び', bg: '#b8322a', fg: '#fff4de', split: 3, glow: 0.7 }, 2.2, 0.5, 0, 1.86, 0.66);
    for (const s of [-1, 1]) k.lantern('#e6492f', 0.2, 0.48, s * 1.5, 1.85, 0.8);
    k.box('#e9dfc6', 0.5, 0.05, 0.36, -0.6, 1.07, 0.3); k.box('#c8402f', 0.3, 0.2, 0.2, 0.7, 1.07, 0.2); k.block(2.8, 1.6, 0, 0, 3);
  });
  L.add(35.6, 2.2, -1.4, 5.5, 1.6, '#ffa860');
}

// ——— Cầu Azumabashi ———
/** Cầu vòm thép ba nhịp son đỏ, trụ đá, lan can hoa văn, đèn đồng. */
export function buildBridge(k: C.StreetKit, L: Lamps) {
  const { x: cx, half, z0, z1 } = BRIDGE, piers = [RIVER.z1, RIVER.z1 - 113 / 3, RIVER.z1 - 226 / 3, RIVER.z0], foot = WATER_Y + 0.9;
  // Mặt cầu theo từng đốt dọc
  const n = 52, Z = (i: number) => z1 + ((z0 - z1) * i) / n;
  for (let i = 0; i < n; i++) {
    const a = Z(i), b = Z(i + 1), y = (deckY(a) + deckY(b)) / 2, tilt = Math.atan2(deckY(a) - deckY(b), a - b), len = Math.hypot(a - b, deckY(a) - deckY(b)) + 0.02, m = (a + b) / 2, seg = (c: Color, w: number, h: number, x: number, dy: number) => k.boxr(c, w, h, len, cx + x, y + dy, m, -tilt);
    for (const s of [-1, 1]) {
      seg('#a9a497', 4.6, 0.3, s * 7.4, -0.16); seg('#8f8b82', 0.24, 0.3, s * 5.02, -0.1);
      seg(RED, 0.34, 0.9, s * (half + 0.12), -0.5); seg(RED_D, 0.5, 0.16, s * (half + 0.12), -0.98); seg('#d65a44', 0.56, 0.14, s * (half + 0.1), 0.02);
      // Lan can: hai tay vịn, chấn song hình thoi
      seg(RED, 0.16, 0.13, s * (half - 0.05), 1.14); seg(RED, 0.09, 0.08, s * (half - 0.05), 0.22); seg('#d65a44', 0.06, 0.05, s * (half - 0.05), 0.92);
      for (let q = 0; q < 4; q++) { const z = m + ((q + 0.5) / 4 - 0.5) * (a - b), yy = deckY(z); k.boxr(q % 2 ? RED : '#b53a2a', 0.05, 0.86, 0.05, cx + s * (half - 0.05), yy + 0.62, z, q % 2 ? 0.5 : -0.5); k.box(RED, 0.045, 0.9, 0.045, cx + s * (half - 0.05), yy + 0.2, z + (a - b) / 8); }
    }
    seg('#5d5f65', ROAD_X[1] - ROAD_X[0], 0.26, 0, -0.25);
    if (i % 3 === 1) seg('#efebdd', 0.14, 0.012, 0, -0.11);
  }
  // Vòm: sáu sườn mỗi nhịp, cột chống giữa vòm và mặt cầu
  for (let q = 0; q < 3; q++) {
    const a = piers[q] - (q ? 1.4 : 0.2), b = piers[q + 1] + (q < 2 ? 1.4 : 0.2), mid = (a + b) / 2, rise = deckY(mid) - 1.25 - foot, Y = (t: number) => foot + rise * (1 - (2 * t - 1) ** 2);
    for (const x of [-9.7, -5.8, -1.95, 1.95, 5.8, 9.7]) {
      const edge = Math.abs(x) > 9, m = 14;
      for (let i = 0; i < m; i++) { const t0 = i / m, t1 = (i + 1) / m, zz0 = a + (b - a) * t0, zz1 = a + (b - a) * t1, l = Math.hypot(zz1 - zz0, Y(t1) - Y(t0)) + 0.05; k.boxr(i % 2 ? RED : '#c23b2b', edge ? 0.5 : 0.36, edge ? 0.86 : 0.7, l, cx + x, (Y(t0) + Y(t1)) / 2, (zz0 + zz1) / 2, Math.atan2(Y(t1) - Y(t0), zz0 - zz1)); }
      for (let i = 1; i < 15; i++) { const t = i / 15, z = a + (b - a) * t, h = deckY(z) - 0.95 - Y(t); if (h > 0.25) k.box(edge ? RED : RED_D, edge ? 0.24 : 0.18, h, 0.24, cx + x, Y(t), z); }
    }
    for (let i = 1; i < 7; i++) { const t = i / 7, z = a + (b - a) * t; k.box(RED_D, 19.4, 0.2, 0.2, cx, Y(t) + 0.1, z); }
    for (const t of [0.05, 0.95]) for (const s of [-1, 1]) L.add(cx + s * 11.6, foot + 0.2, a + (b - a) * t, 13, 2.6, '#ff8a58');
    for (const s of [-1, 1]) L.add(cx + s * 12.5, foot + 0.6, mid, 13, 1.9, '#ff9a64');
  }
  // Trụ đá mũi tròn
  for (const z of piers.slice(1, 3)) {
    k.box('#b7afa2', 21, 3.4, 2.7, cx, WATER_Y - 1.2, z); for (const s of [-1, 1]) k.cyl('#b7afa2', 1.35, 1.35, 3.4, cx + s * 10.5, WATER_Y - 1.2, z, 14); k.box('#c8c1b4', 22.6, 0.3, 3.1, cx, foot - 0.28, z);
    for (const s of [-1, 1]) {
      // Thân trụ dừng dưới mặt cầu; ngoài lan can dựng một cột đá đội đèn cổ
      const px = cx + s * (half + 0.86), y = deckY(z);
      k.box('#b7afa2', 1.6, y - foot - 0.55, 1.9, cx + s * (half + 0.2), foot, z); k.box('#c3bcae', 1.06, y + 1.5 - foot, 1.3, px, foot, z); k.box('#d3ccbf', 1.24, 0.2, 1.5, px, y + 1.5, z); k.box('#d3ccbf', 1.2, 0.16, 1.44, px, y - 0.1, z);
      k.lit('#ffe6bd', 0.5, 0.62, 0.5, px, y + 1.7, z); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box('#4a3a30', 0.07, 0.62, 0.07, px + a * 0.26, y + 1.7, z + b * 0.26); k.put(new THREE.ConeGeometry(0.52, 0.34, 4), '#4a3a30', px, y + 2.48, z, 0, Math.PI / 4); L.add(px, y + 2, z, 7, 1.6, '#ffbe78', 2.2);
    }
  }
  for (const z of [RIVER.z1 + 1.2, RIVER.z0 - 1.2]) k.box('#b7afa2', 21.6, deckY(z) - 0.6 - WATER_Y + 1.4, 3.4, cx, WATER_Y - 1.4, z);
  // Đèn lồng viền miệng vòm, thuyền chui qua bên dưới
  for (let q = 0; q < 3; q++) { const a = piers[q], b = piers[q + 1], mid = (a + b) / 2, rise = deckY(mid) - 1.25 - foot; for (const s of [-1, 1]) for (let i = 1; i < 10; i++) { const t = i / 10; C.akachochin(k, cx + s * 10.15, foot + rise * (1 - (2 * t - 1) ** 2) - 0.72, a + (b - a) * t, 0.46, i % 3 === 2 ? '#e6cfae' : '#c8281c'); } for (const x of [-6, 0, 6]) L.add(cx + x, foot + rise * 0.55, mid, 11, 2.2, '#ff8a4e'); }
  // Lan can chặn hai bên vỉa hè suốt chiều dài cầu
  k.block(0.36, z1 - z0 + 0.6, cx - half - 0.05, (z0 + z1) / 2, 1.2);
  // Bốn trụ đầu cầu và đèn đồng dọc lan can
  for (const s of [-1, 1]) {
    for (const z of [z1 - 0.6, z0 + 0.6]) { k.box('#c3bcae', 1.3, 2.5, 1.3, cx + s * (half + 0.2), -0.2, z); k.box('#d3ccbf', 1.55, 0.24, 1.55, cx + s * (half + 0.2), 2.3, z); k.lit('#ffe6bd', 0.62, 0.72, 0.62, cx + s * (half + 0.2), 2.56, z); k.box('#4a3a30', 0.82, 0.12, 0.82, cx + s * (half + 0.2), 3.28, z); L.add(cx + s * (half + 0.2), 3.2, z, 8, 1.8, '#ffbe78', 2.6); }
    for (let i = 0; i < 10; i++) {
      const z = -4 - i * 14.2, y = deckY(z);
      k.cyl('#5a3a34', 0.06, 0.1, 3.5, cx + s * (half - 0.35), y, z, 8); k.box('#5a3a34', 0.72, 0.06, 0.06, cx + s * (half - 0.35), y + 3.2, z);
      for (const e of [-1, 1]) { k.put(new THREE.IcosahedronGeometry(0.17, 1), '#fff0cf', cx + s * (half - 0.35) + e * 0.36, y + 3.42, z, 0, 0, 0, 1, 1.1, 1, true); }
      L.add(cx + s * (half - 0.35), y + 3.4, z, 7.5, 1.7, '#ffc07a', 1.7); k.block(0.3, 0.3, cx + s * (half - 0.35), z, 5);
    }
  }
  k.at(cx - half + 0.05, deckY(-3) + 0.55, z1 - 0.6, Math.PI / -2, () => k.label({ text: '吾妻橋', bg: '#2a2322', fg: '#e7c98a', glow: 0.8, vertical: true }, 0.5, 1.4, 0, 0.35, 0.62));
}

// ——— Cầu đường sắt ———
export interface Railway { group: THREE.Group; /** Màu đèn hắt lên giàn thép, đổi theo ánh tháp. */ tint: THREE.Color; update(dt: number): void }
/** Cầu giàn thấp của tuyến Tōbu; đoàn tàu chạy chậm vào ga trên tầng hai của toà bách hoá. */
export function buildRailway(L: Lamps, k: C.StreetKit): Railway {
  const { x, deck } = RAIL_BRIDGE, steel = new Kit(), group = new THREE.Group(), W = '#e3e9eb', S = '#c3cdd2';
  const z1 = 46, z0 = -531;
  steel.box(S, 9.4, 0.7, z1 - z0, x, deck - 0.8, (z0 + z1) / 2); steel.box('#8a8f94', 8.4, 0.16, z1 - z0, x, deck - 0.1, (z0 + z1) / 2);
  for (const s of [-1, 1]) {
    const px = x + s * 4.7;
    for (let q = 0; q < 3; q++) {
      const a = RIVER.z1 - (113 / 3) * q, b = a - 113 / 3, m = 8, H = (i: number) => 1.5 + 2.3 * Math.sin((i / m) * Math.PI);
      for (let i = 0; i < m; i++) { const za = a + ((b - a) * i) / m, zb = a + ((b - a) * (i + 1)) / m; steel.rod(W, 0.19, [px, deck + H(i), za], [px, deck + H(i + 1), zb], 4); steel.rod(W, 0.12, [px, deck + (i % 2 ? H(i) : 0), za], [px, deck + (i % 2 ? 0 : H(i + 1)), zb], 4); steel.box(W, 0.2, H(i), 0.2, px, deck, za); }
      steel.box(W, 0.36, 0.7, 113 / 3, px, deck - 0.3, (a + b) / 2);
    }
    for (const z of [30, 12]) steel.box(W, 0.12, 1, 0.12, px, deck, z);
    steel.box(W, 0.14, 0.1, z1 + 12, px, deck + 0.95, (z1 - 12) / 2); steel.box(W, 0.14, 0.1, -z0 - 125, px, deck + 0.95, (z0 - 125) / 2);
  }
  // Lối đi bộ treo bên hông (Sumida River Walk)
  steel.box('#d6cfc0', 2.5, 0.14, 113, x + 6.3, deck - 1.1, -68.5); for (let z = -12; z > -125; z -= 2.8) steel.box(W, 0.06, 1.1, 0.06, x + 7.5, deck - 1, z); steel.box(W, 0.08, 0.08, 113, x + 7.5, deck + 0.1, -68.5);
  for (const z of [RIVER.z1 - 113 / 3, RIVER.z1 - 226 / 3]) { k.box('#b1ab9e', 9, 7.2, 2.4, x, WATER_Y - 1.2, z); for (const s of [-1, 1]) k.cyl('#b1ab9e', 1.2, 1.2, 6.6, x + s * 4.5, WATER_Y - 1.2, z, 12); }
  for (let z = 44; z > -12; z -= 11) k.box('#b1ab9e', 7.6, deck - 0.8, 1.5, x, 0, z); for (let z = -132; z > -528; z -= 13) k.box('#b1ab9e', 7.6, deck - 0.8, 1.5, x, 0, z);
  const tint = new THREE.Color(), g = steel.finish(), mesh = g.children[0] as THREE.Mesh, mat = solidMaterial.clone();
  mat.userData = {}; mat.onBeforeCompile = (s) => { s.uniforms.uTint = { value: tint }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uTint;'); };
  mat.customProgramCacheKey = () => 'rail-tint'; mesh.material = mat; group.add(g);
  // Toà bách hoá kiểu cũ, ray chui vào tầng hai
  k.at(x + 1, 0, 60, 0, () => {
    k.box('#d9ccb4', 27, 22, 27); k.box('#e6dcc8', 27.8, 0.7, 27.8, 0, 21.6, 0); k.box('#c9bba0', 27.6, 0.5, 27.6, 0, 8.8, 0); k.box('#d9ccb4', 9, 5, 9, 6, 22, 4);
    k.box('#2a2a30', 9.6, 5, 0.3, -1, 3.6, -13.5); k.lit('#ffdf9e', 9.2, 0.2, 0.2, -1, 8.2, -13.6);
    for (let f = 0; f < 4; f++) for (let i = 0; i < 9; i++) { const lx = -12 + i * 3; if (f > 0) k.lit(['#ffd591', '#f0dcb8', '#5a5348'][(i * 3 + f * 5) % 3], 1.7, 2, 0.1, lx, 6.8 + f * 3.7, -13.52); k.lit(['#ffd591', '#f0dcb8', '#5a5348'][(i * 5 + f * 2) % 3], 0.1, 2, 1.7, 13.52, 3 + f * 4.6, lx); }
    for (let i = 0; i < 10; i++) { k.box('#e9e0cd', 0.5, 12, 0.35, -13.4 + i * 2.98, 9.3, -13.6); k.box('#e9e0cd', 0.35, 21, 0.5, 13.6, 0.5, -13.4 + i * 2.98); }
    k.label({ text: '浅草駅', bg: '#1f3f7a', fg: '#ffffff', glow: 1 }, 7, 1.7, 0, 19.9, -13.75, BACK); k.block(28, 28, 0, 0, 24);
  });
  for (const z of [-20, -44, -68, -92, -116]) L.add(x + 6, deck + 0.5, z, 7, 0.9, '#ffd9b0');
  // Tàu
  const holder = new THREE.Group(), train = new Train(0, { y: 0, cars: 4, body: '#f3f5f5', band: '#2f6fb7', run: 0 });
  holder.rotation.y = Math.PI / 2; train.group.position.set(0, 0, 0); holder.add(train.group); holder.position.set(x, deck - 0.3, 0); group.add(holder);
  let t = 20;
  return {
    group, tint,
    update(dt) {
      t = (t + dt) % 134;
      // 0..52 s: từ ga dưới chân tháp vào Asakusa; 72..124 s: quay lại
      const u = t < 52 ? t / 52 : t < 72 ? 1 : Math.max(0, 1 - (t - 72) / 52), e = clamp(1 - (1 - u) ** 1.7, 0, 1);
      train.group.visible = u < 0.999 && u > 0.001;
      holder.position.z = -560 + e * 644;
    },
  };
}

// ——— Bờ đông: nhà ngọn lửa vàng, tháp kính, phố nhỏ dẫn tới tháp ———
export function buildEastBank(k: C.StreetKit, L: Lamps) {
  // Lan can bờ đông, bến nhỏ
  for (const [a, b] of [[20, 95.6], [116.5, 200]] as const) { const n = Math.round((b - a) / 2); for (let i = 0; i <= n; i++) k.box(STEEL, 0.07, 0.95, 0.07, a + ((b - a) * i) / n, 0.2, WALL.east - 0.1); k.box('#7a5a44', b - a, 0.07, 0.12, (a + b) / 2, 1.15, WALL.east - 0.1); for (const f of [0.35, 0.62, 0.88]) k.box(STEEL, b - a, 0.035, 0.035, (a + b) / 2, 0.2 + f, WALL.east - 0.1); }
  k.box('#8a6a4c', 12, 0.26, 4.6, 52, -2.6, -122.6); for (const x of [46.4, 57.6]) k.cyl('#5b4636', 0.13, 0.13, 3.4, x, -3.6, -120.6, 8);
  for (const x of [44, 58, 72, 86]) k.at(x, 0, -145.6, 0, () => { for (let i = 0; i < 4; i++) k.box(i % 2 ? '#a87450' : '#b5805a', 1.8, 0.05, 0.11, 0, 0.42, -0.2 + i * 0.13); for (const s of [-0.7, 0.7]) k.box('#4a5257', 0.08, 0.42, 0.44, s, 0, 0); k.block(1.8, 0.55, 0, 0, 0.6); });
  for (const x of [38, 51, 65, 79, 93]) { k.at(x, 0, -134, 0, () => { k.cyl('#5a4a40', 0.045, 0.06, 2.9, 0, 0, 0, 8); k.cyl('#5a4a40', 0.05, 0.25, 0.14, 0, 3.16, 0, 8); k.put(new THREE.CylinderGeometry(0.18, 0.12, 0.38, 8), '#fff0cf', 0, 2.98, 0, 0, 0, 0, 1, 1, 1, true); k.block(0.25, 0.25, 0, 0, 3); }); L.add(x, 3, -134, 7, 1.7, '#ffbe78', 1.7); }
  // Nhà ngọn lửa vàng
  const { x: fx, z: fz } = FLAME;
  k.at(fx, 0, fz, 0, () => {
    for (let i = 0; i < 9; i++) { const a = i / 9, b = (i + 1) / 9; k.box(i % 2 ? '#26262b' : '#1e1e22', 25 + 9 * b, 17 / 9 + 0.01, 17 + 5 * b, 0, 1.2 + a * 17, 0); k.box('#3a3a42', 25.2 + 9 * b, 0.07, 17.2 + 5 * b, 0, 1.2 + b * 17 - 0.07, 0); }
    k.box('#d8d2c6', 31, 1.2, 21); k.lit('#ffd9a0', 9, 3.4, 0.2, 0, 1.3, 8.9); k.box('#121215', 9.4, 0.3, 1.6, 0, 4.8, 9.4); for (let i = 0; i < 6; i++) k.box('#121215', 0.12, 3.4, 0.25, -4.4 + i * 1.76, 1.3, 9);
    for (let i = 0; i < 5; i++) k.box('#c9c2b4', 13 - i * 0.8, 0.24, 0.5, 0, i * 0.24, 12.6 - i * 0.5);
    // Ngọn lửa: giọt vàng nằm ngang, đầu to bên trái, đuôi vút bên phải
    const path = new THREE.CatmullRomCurve3([[-19, 0.6, 0], [-14.6, 1, 0], [-8, 1.5, 0], [0, 0.9, 0], [8, 0.7, 0], [15, 2, 0], [21, 5, 0], [25.6, 9.4, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), R = (t: number) => 5 * Math.sin(Math.min(1, t * 2.6 + 0.02) * Math.PI * 0.5) * (1 - t) ** 0.62 + 0.05, N = 30, M = 18, pos: number[] = [], col: number[] = [], lo = new THREE.Color('#c58a22'), hi = new THREE.Color('#ffeaa6'), c = new THREE.Color();
    const V = (i: number, j: number) => { const t = i / N, p = path.getPoint(t), d = path.getTangent(t), u = new THREE.Vector3(-d.y, d.x, 0), a = (j / M) * Math.PI * 2; return { p: p.addScaledVector(u, Math.cos(a) * R(t)).add(new THREE.Vector3(0, 0, Math.sin(a) * R(t) * 0.95)), k: Math.cos(a) * 0.5 + 0.5 }; };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const v = V(i + a, j + b); pos.push(v.p.x, v.p.y, v.p.z); c.copy(lo).lerp(hi, v.k * v.k * 0.9 + 0.1 * noise2(i * 0.3, j)); col.push(c.r, c.g, c.b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); k.put(g, null, 0, 23.4, 0);
    k.box('#1a1a1e', 6, 2.4, 5, -4, 18, 0);
  }, FLAME.s);
  for (const [x, y, p] of [[-15, 19.4, 3.2], [-8, 19.2, 3.4], [0, 19.4, 3], [8, 19.6, 2.8], [15, 21, 2.4]] as const) for (const s of [-1, 1]) L.add(fx + x * FLAME.s, y * FLAME.s, fz + s * 6.4 * FLAME.s, 18, p, '#ffc860');
  // Khe sáng mảnh chạy quanh thân nhà và hàng rào cây thấp trước sảnh
  k.at(fx, 0, fz, 0, () => { for (const [y, w] of [[6.9, 28.2], [12.6, 31.2]] as const) { k.lit('#e0a040', w * 0.94, 0.06, 0.05, 0, y, 8.6 + 5 * ((y - 1.2) / 17) * 0.5 + 0.1); for (const s of [-1, 1]) k.lit('#e0a040', 0.05, 0.06, 17, s * (w / 2 + 0.05), y, 0); } for (let i = 0; i < 14; i++) k.ball(i % 2 ? '#5b8a4a' : '#6f9d55', 0.6, -14 + i * 2.15, 0.45, 14.6, 1.2, 0.9, 0.9); }, FLAME.s);
  // Phố nhỏ dẫn về phía tháp
  signpost(k, 57.8, -148.6, -0.25, ['スカイツリー ↑']); signpost(k, 44.6, -167.4, 0.3, ['スカイツリー ↑']);
  for (const [x, z, w, s] of [[37.2, -156, 9, 1], [37.2, -166, 9, 2], [60.6, -155.4, 6, 3], [60.4, -164.8, 7, 4]] as const) k.at(x, 0, z, x < 50 ? Math.PI / 2 : -Math.PI / 2, () => C.zakkyo(k, { w: 8.6, d: w, floors: 2 + (s % 2), seed: 60 + s, front: s % 2 ? 'glass' : 'balcony', shop: (['cafe', 'florist', 'bakery', 'ramen'] as const)[s - 1], name: ['喫茶 川風', '花屋 すみだ', 'パン屋 むぎ', 'ラーメン 隅田'][s - 1] }));
  for (const [x, z, n] of [[37.2, -151.62, 1], [60.6, -151.02, 3]] as const) { k.box('#4b3a30', 6.9, 4.7, 0.08, x, 3.1, z); k.label({ key: `east${n}`, draw: mural(n), glow: 0.5, res: 90 }, 6.6, 4.4, x, 5.45, z + 0.06); for (const e of [-2, 0, 2]) { k.rod('#4a4440', 0.03, [x + e, 8.0, z], [x + e, 8.0, z + 0.6], 5); k.lit('#ffe0ae', 0.5, 0.08, 0.16, x + e, 7.92, z + 0.62); } L.add(x, 6.6, z + 1.6, 7, 1.8, '#ffd09a'); } // tranh tường ở đầu phố nhìn ra sông
  for (const z of [-151, -163]) for (const x of [44, 56]) k.at(x, 0, z, 0, () => C.streetLamp(k, 'post', '#4a4440'));
  // Dãy quán thấp nhìn ra sông ở chỗ cầu gặp bờ: để trống khoảng trời phía tháp
  k.at(83, 0, -156, 0, () => shopRow(k, 27, { seed: 5, floors: [2, 2], depth: 9 }));
  for (const x of [73, 81, 89]) k.at(x, 0, -153.4, 0, () => { C.planter(k, 2.4, 0.7, x % 2 ? '#f3a3ba' : '#e86a8a'); });
  k.at(181, 0, -152, 0, () => shopRow(k, 46, { seed: 8, floors: [3, 5], depth: 10 }));
}

/** Tháp kính hổ phách với chóp bọt trắng, toà thị chính xám, cầu Komagata xanh và các cầu xa: dùng vật liệu của thành phố nên cùng sương, cùng đèn cửa sổ. */
export function farShore(f: C.FarKit) {
  const O = 0, PL = 11;
  f.at(196, 0, -195, 0, () => { f.box('#d9a441', 27, 92, 23, 0, 0, 0, 0, O, 0.21); f.box('#9a6d28', 27.6, 1.2, 23.6, 0, 60, 0, 0, PL); const foam = (w: number, d: number, h: number, x: number, z: number, y: number) => f.at(x, y, z, 0, () => f.prism('#fff1d6', C.roundRect(w, d, 5, 16), [[0, 0.96], [h * 0.6, 1], [h, 0.8]], 10, 0.3, undefined, 0.55)); foam(29, 25, 4.6, 0, 0, 92); foam(13, 11, 4.6, -7, 2, 96.4); foam(15, 12, 6.8, 5, -3, 96.4); for (let i = 0; i < 9; i++) f.box('#e8b04a', 28, 0.5, 24, 0, 8 + i * 9.4, 0, 0, PL); f.light('#ff2418', 3, 0, 105, 0, true, 1); });
  f.box('#c6c1b6', 40, 40, 22, -98, 0, -190, 0, O, 0.33); f.box('#b5b1a8', 18, 7, 14, -92, 40, -190, 0, PL); f.box('#d3c9b6', 22, 27, 20, -84, 0, -168, 0, 1, 0.71);
  f.box('#cfc8bc', 30, 30, 20, 226, 0, -170, 0, 1, 0.5);
  // Komagatabashi: nhịp giữa vòm cao hơn mặt cầu
  f.at(330, 0, -68.5, Math.PI / 2, () => {
    const blue = '#4c86b8', dark = '#38688f', L2 = 57;
    f.deck([[-L2 - 14, 1.2, 0], [-20, 2.6, 0], [20, 2.6, 0], [L2 + 14, 1.2, 0]], 21, 1.5, '#8a96a0', 0.4);
    for (const z of [-9.4, 9.4]) { const Y = (u: number) => 1.2 + 10.5 * (1 - u * u); for (let i = 0; i < 12; i++) { const u = -1 + i / 6, v = u + 1 / 6; f.rod(blue, 0.75, [u * 25, Y(u) - 1.4, z], [v * 25, Y(v) - 1.4, z]); if (i) f.rod(dark, 0.22, [u * 25, 2, z], [u * 25, Y(u) - 1.4, z]); f.light('#8fc4ff', 1.6, u * 25, Y(u) - 0.4, z); } for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const u = -1 + i / 4, v = u + 0.25, q = (t: number): P3 => [s * 42 + t * 14.5, -2.4 + 3.2 * (1 - t * t), z]; f.rod(blue, 0.6, q(u), q(v)); } }
    for (const s of [-1, 1]) { f.box('#b9b2a4', 4, 7, 24, s * 26.5, -4.4, 0, 0, PL); for (const z of [-11, 11]) { f.box('#c9c2b4', 3.2, 6, 3.2, s * 26.5, 2, z, 0, PL); f.light('#ffd9a0', 2.6, s * 26.5, 9, z); } }
  });
  // Cầu phẳng ở thượng nguồn và hạ nguồn, che chỗ nối với sông vẽ
  for (const [x, y] of [[-330, 2.6], [-560, 3], [600, 3]] as const) f.at(x, 0, -68.5, Math.PI / 2, () => { f.deck([[-74, 1, 0], [-20, y, 0], [20, y, 0], [74, 1, 0]], 20, 2, '#8fb3be', 0.6); for (const p of [-19, 19]) f.box('#b1ab9e', 3, 8, 20, p, -5, 0, 0, PL); for (let i = -4; i <= 4; i++) for (const z of [-10, 10]) f.light('#ffcf9a', 2.2, i * 14, y + 5, z); });
}

/** Đổi vài công thức của mặt nước chung cho hợp với con sông: cánh hoa dạt vào bờ, và mặt sông ánh nắng, ánh đèn khi nhìn từ đài cao. */
export function riverShader(fragment: string) {
  const bank = `min(abs(vW.z-(${RIVER.z1.toFixed(1)})),abs(vW.z-(${RIVER.z0.toFixed(1)})))`, swap = (from: string, to: string) => { fragment = fragment.replace(from, to); };
  swap('q*.55+9.)*.35+.12);', `q*.55+9.)*.35+.12); raft*=smoothstep(26.,3.,${bank});`);
  swap('raft*.62*smoothstep(25.,80.,dist)', 'raft*.42*smoothstep(25.,80.,dist)*smoothstep(420.,160.,dist)');
  swap('mix(.32,1.,fr)', 'mix(mix(.4,.82,smoothstep(60.,200.,cameraPosition.y)),1.,fr)');
  swap('float a=clamp(uAlpha', `if(cameraPosition.y>60.){
      float st=pow(n(vec2(vW.x*.42,vW.z*.09+uTime*.05)),4.)*smoothstep(24.,0.,${bank})*(.6+.8*n(vec2(vW.x*.1,vW.z*1.3-uTime))); c+=vec3(1.,.62,.3)*st*(uNight*1.3+.08);
      float dusk=smoothstep(.55,.85,uSun.r-uSun.b), to=dot(normalize(-v.xz),normalize(uDir.xz)); c=mix(c,mix(uLow,uSun,.5),.5*dusk);   // chiều tà: dòng sông vàng về phía mặt trời
      c=mix(c,vec3(1.,.5,.16)*(.75+.5*n(vec2(vW.x*.16,vW.z*.05-uTime*.2))),dusk*smoothstep(.45,.97,to)*.7); c+=vec3(1.,.62,.26)*dusk*smoothstep(.8,1.,to)*pow(n(vec2(vW.x*.12,vW.z*.45-uTime*.5)),3.)*.7; }
    float a=clamp(uAlpha`);
  return fragment;
}
/** Hồ vườn lặng gió: nhìn xuống gần chân vẫn thấy bóng rõ, nhờ vậy ngọn tháp soi trọn tới mũi. */
export const pondShader = (fragment: string) => fragment.replace('mix(.32,1.,fr)', 'mix(.8,1.,fr)');
