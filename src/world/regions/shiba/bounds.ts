import { along, hold, inside, lengthOf, slice, type XZ } from '../../../core/path';
import { BOUNDARY, INNER } from './layout';

const ring: XZ[] = [...BOUNDARY, BOUNDARY[0]];
/** Trong khu đi lại hoặc cách mép không quá `pad` mét. */
export const reachable = (x: number, z: number, pad = 0) => inside(BOUNDARY, x, z) || along(ring, x, z).d < pad;
/** Ô 4 m nằm sâu trong khu: khỏi xét mép. Chỉ tính khi hỏi tới lần đầu. */
const NX = Math.ceil((INNER.x1 - INNER.x0) / 4), deep = new Uint8Array(NX * Math.ceil((INNER.z1 - INNER.z0) / 4));
/** Giữ bước chân trong ranh giới, trượt dọc theo mép. */
export function keepIn(from: { x: number; z: number }, to: { x: number; z: number }) {
  const i = Math.floor((to.x - INNER.x0) / 4), j = Math.floor((to.z - INNER.z0) / 4), k = j * NX + i;
  if (i >= 0 && i < NX && j >= 0 && k < deep.length) { if (!deep[k]) { const x = INNER.x0 + (i + 0.5) * 4, z = INNER.z0 + (j + 0.5) * 4; deep[k] = inside(BOUNDARY, x, z) && along(ring, x, z).d > 3.3 ? 2 : 1; } if (deep[k] === 2) return; }
  hold(BOUNDARY, from, to, 0.3);
}
/** Chia đoạn dài thành khúc chừng 40 m để mỗi khúc nằm trong ô của nó. */
export const chop = (pts: readonly XZ[], max = 40): XZ[][] => { const L = lengthOf(pts), n = Math.max(1, Math.round(L / max)); return Array.from({ length: n }, (_, i) => slice(pts, (i * L) / n, ((i + 1) * L) / n)); };
