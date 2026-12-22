import { along, lengthOf, pointAt, type XZ } from '../../../core/path';
import { streetLamp, trafficLight, walkLight, type StreetKit } from '../../city';
import { FONT } from '../../kit';
import type { Height } from '../../street';
import type { Parts } from './parts';

/** Đồ đạc dọc đường dùng chung: đèn đường, đèn tín hiệu, biển chỉ hướng. `y` là cao độ chỗ đặt chân. */

/** Góc xoay để +Z của vật quay về hướng (dx, dz). */
export const facing = (dx: number, dz: number) => Math.atan2(dx, dz);

/** Đèn đường dọc tim đường `pts`, lệch `off` mét (dương là bên phải khi đi xuôi), cách nhau `step`; tay đèn vươn ra lòng đường. */
export function lamps(parts: Parts, pts: readonly XZ[], off: number, step: number, y: Height, o: { from?: number; to?: number; kind?: 'city' | 'post'; color?: string; skip?: (x: number, z: number) => boolean } = {}) {
  const L = lengthOf(pts), { from = step / 2, to = L, kind = 'city', color, skip } = o;
  for (let s = from; s < to; s += step) {
    // Vướng gốc cây hay lòng đường thì nhích dọc theo phố, vẫn vướng thì bỏ
    const spot = [0, 2.5, -2.5, 5].map((e) => { const p = pointAt(pts, s + e); return { p, x: p.x - p.dz * off, z: p.z + p.dx * off }; }).find((q) => !skip?.(q.x, q.z)); if (!spot) continue; const { p, x, z } = spot;
    const { k } = parts.at(x, z, 170, false); k.at(x, y(x, z), z, facing(p.dz * Math.sign(off), -p.dx * Math.sign(off)), () => streetLamp(k, kind, color));
  }
}
/** Đèn cho xe: cột ở lề trái phía xa ngã tư, mặt đèn quay về người lái đang chạy theo hướng (dx, dz). */
export type Signal = readonly [x: number, z: number, dx: number, dz: number, group: 0 | 1, arm: number, name?: string];
export function signals(k: StreetKit, list: readonly Signal[], y: Height) { for (const [x, z, dx, dz, group, arm, name] of list) k.at(x, y(x, z), z, facing(-dx, -dz), () => trafficLight(k, group, arm, name)); }
/** Cặp đèn đi bộ ở hai đầu vạch sang đường, quay mặt vào nhau. `side`: lệch sang bên phải người đi bao nhiêu để khỏi chắn vạch. */
export function crossingLights(k: StreetKit, a: XZ, b: XZ, group: 0 | 1, y: Height, side = 2.5) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
  for (const [p, e] of [[a, 1], [b, -1]] as const) { const x = p[0] - uz * side * e - ux * e * 0.6, z = p[1] + ux * side * e - uz * e * 0.6; k.at(x, y(x, z), z, facing(ux * e, uz * e), () => walkLight(k, group)); }
}
/** Biển xanh chỉ hướng treo trên tay vươn: thẳng, trái, phải. Mặt hướng +Z. */
export function guideSign(k: StreetKit, key: string, [ahead, left, right]: readonly [string, string, string], arm = 3.2) {
  k.cyl('#c9ccc8', 0.11, 0.15, 6.6, 0, 0, 0, 8); for (const y of [5.3, 6.3]) k.rod('#c9ccc8', 0.06, [0, y, 0], [arm + 1.4, y, 0], 6); k.box('#1f4f9b', 3, 2, 0.08, arm, 4.85, 0.1);
  k.label({ key: `huong-${key}`, glow: 0.35, res: 110, draw: (c, W, H) => {
    c.fillStyle = '#1f4f9b'; c.fillRect(0, 0, W, H); c.strokeStyle = '#ffffff'; c.lineWidth = H * 0.02; c.strokeRect(H * 0.03, H * 0.03, W - H * 0.06, H * 0.94); c.lineWidth = H * 0.085; c.lineCap = 'butt'; c.lineJoin = 'miter';
    c.beginPath(); c.moveTo(W * 0.5, H * 0.9); c.lineTo(W * 0.5, H * 0.42); c.moveTo(W * 0.3, H * 0.68); c.lineTo(W * 0.7, H * 0.68); c.stroke(); c.fillStyle = '#ffffff';
    for (const [x, y, a] of [[0.5, 0.36, 0], [0.27, 0.68, -Math.PI / 2], [0.73, 0.68, Math.PI / 2]] as const) { c.save(); c.translate(x * W, y * H); c.rotate(a); c.beginPath(); c.moveTo(0, -H * 0.05); c.lineTo(H * 0.09, H * 0.08); c.lineTo(-H * 0.09, H * 0.08); c.fill(); c.restore(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; const word = (t: string, x: number, y: number) => { let s = H * 0.17; c.font = `700 ${s}px ${FONT.body}`; const w = c.measureText(t).width, max = W * 0.27; if (w > max && x !== 0.5) { s *= max / w; c.font = `700 ${s}px ${FONT.body}`; } c.fillText(t, x * W, y * H); };
    word(ahead, 0.5, 0.17); word(left, 0.155, 0.5); word(right, 0.845, 0.5);
  } }, 2.9, 1.9, arm, 5.85, 0.15);
  k.block(0.36, 0.36, 0, 0, 3);
}
/** Quãng đường (tính từ đầu `pts`) của điểm gần (x, z) nhất. */
export const at = (pts: readonly XZ[], x: number, z: number) => along(pts, x, z).s;
