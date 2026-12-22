import type { XZ } from '../../../core/path';
import { rng } from '../../../core/math';
import { StreetKit } from '../../city';
import type { Kit } from '../../kit';
import * as P from '../../props';
import type { Height } from '../../street';
import { bench } from '../tower-props';
import { frontOf, frontage } from './fronts';
import { PUDDLE } from './layout';
import { box, houses, lines, mark } from './map';
import type { Parts } from './parts';
import { facing, lamps } from './roadside';
import { network } from './streets';
import type { Court } from './temple-court';
import { strip, type Yard } from './yards';

/** Trục vườn trên đỉnh dốc: từ đầu 50 bậc qua bồn tròn tới sân nhỏ cuối vườn. */
const AXIS: XZ[] = [[-422.4, -31.1], [-376.8, -53.4], [-352.4, -65.2]], RINGS = [[-376.8, -53.4], [-348.8, -67]] as const;
const disc = (x: number, z: number, r: number, n = 20): XZ[] => Array.from({ length: n }, (_, i): XZ => [x + Math.cos((i / n) * Math.PI * 2) * r, z + Math.sin((i / n) * Math.PI * 2) * r]);
const LAWN: XZ[] = [[-332.7, -152.4], [-324.6, -150.8], [-318.8, -148.2], [-311.9, -143.1], [-312.4, -129.6], [-310.6, -119.6], [-306.4, -110.4], [-298.4, -101.8], [-291.4, -97.4], [-283.4, -93.8], [-270, -93.8]];
export const PRINCE_YARDS: Yard[] = [
  // Lối chính ngắt ở sân nhỏ có vũng nước, để viền đá không cắt ngang mặt nước
  ...([[AXIS[0], AXIS[1], [-364.9, -59.15]], [[-355.2, -63.85], AXIS[2]]] as XZ[][]).map((l): Yard => ({ pts: strip(l, 3.8), tone: '#cdbfa8', step: 1, trim: '#a99a84' })), ...RINGS.map(([x, z]): Yard => ({ pts: disc(x, z, 5.4), tone: '#d4c7b1', step: 1, up: 0.045, trim: '#a99a84' })),
  { pts: disc(PUDDLE.x, PUDDLE.z, 5.6, 24), tone: '#c6b9a3', step: 1, up: 0.04, trim: '#a99a84' }, { pts: strip(LAWN, 2.6), tone: '#c9bca6', step: 1, up: 0.035, trim: '#a99a84' },
];
// Giậu cắt thấp hai bên trục vườn
for (const e of [-1, 1]) for (const [a, b] of [[[-419, -32.8], [-383.6, -50.1]], [[-370.4, -56.5], [-366.2, -58.6]]] as [XZ, XZ][]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * e * 2.9, nz = ((b[0] - a[0]) / l) * e * 2.9; lines.push({ kind: 'hedge', tall: 0.55, pts: [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz]] }); }

/** Dải hoa thấp trồng theo màu, dài `l` dọc trục X. */
function flowerStrip(k: Kit, l: number, w: number, tones: readonly string[], seed: number) {
  const r = rng(seed); k.box('#a99a84', l, 0.16, w, 0, -0.04, 0); k.box('#5f4f3e', l - 0.16, 0.06, w - 0.16, 0, 0.1, 0); const n = Math.round(l * w * 5);
  for (let i = 0; i < n; i++) { const x = (r() - 0.5) * (l - 0.4), z = (r() - 0.5) * (w - 0.3); k.ball(i % 3 ? tones[Math.floor(((x / l + 0.5) * tones.length * 2) % tones.length)] : '#5d8a4c', i % 3 ? 0.11 : 0.15, x, i % 3 ? 0.36 + r() * 0.08 : 0.22, z, 1, 0.75, 1, 0); }
}
/** Bồn tròn quanh gốc cây có gờ ngồi. */
function treeRing(k: Kit, tones: readonly string[]) {
  for (let i = 0; i < 16; i++) k.at(0, 0, 0, (i / 16) * Math.PI * 2, () => { k.box(i % 2 ? '#bdb09b' : '#b3a68f', 0.92, 0.46, 0.4, 0, 0, 2.2); k.box('#d3c7b2', 0.95, 0.07, 0.5, 0, 0.46, 2.2); }); k.cyl('#5f4f3e', 2.05, 2.05, 0.38, 0, 0, 0, 16);
  for (let i = 0; i < 70; i++) { const a = i * 2.4, d = 0.75 + ((i * 0.37) % 1) * 1.15; k.ball(i % 4 ? tones[i % tones.length] : '#5d8a4c', i % 4 ? 0.1 : 0.16, Math.cos(a) * d, i % 4 ? 0.58 : 0.46, Math.sin(a) * d, 1, 0.8, 1, 0); }
  k.block(4.3, 4.3, 0, 0, 1);
}

/** Khăn trải ngồi ngắm hoa: tâm và góc xoay. Tấm đầu (chỗ Haruto) nhìn thấy cả tháp lẫn mái Đại Điện; năm tấm trên bãi cỏ lớn, hai tấm trên bãi cỏ tròn. */
export const SHEETS: readonly [number, number, number][] = [[-338, -105, 0.5], [-444, -76, 0.4], [-452.6, -66.4, 1.3], [-436.4, -91.6, 2.2], [-462, -84, 0.1], [-446.6, -97.6, 0.9], [-291.4, -121, 0.7], [-284, -134.6, 1.9]];
/** Công viên Prince Shiba: vườn trên dốc, bãi cỏ lớn, bãi cỏ tròn, chân tháp khách sạn. */
export function prince(parts: Parts, ground: Height, trees: readonly { x: number; z: number }[], lite: boolean): Pick<Court, 'kits'> {
  const k = new StreetKit(); k.oriented = true; const put = (x: number, z: number, ry: number, fn: () => void) => k.at(x, ground(x, z), z, ry, fn), far = lite ? 110 : 190;
  const busy = (x: number, z: number) => { const l = network.lift(x, z); return (l !== null && l < 0.12) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6); };
  const lay = (x: number, z: number, ry: number, reach: number, fn: (q: Kit) => void) => { const { k: q } = parts.at(x, z, reach); q.at(x, ground(x, z), z, ry, () => fn(q)); }, along = facing(0.449, 0.893);
  // ——— Vườn trên dốc ———
  const tulip = ['#e2574c', '#f2c233', '#f4f0e6', '#e58ab0'], pansy = ['#7d63b8', '#f2c233', '#ffffff'];
  for (const [x, z] of [[-411.4, -30.6], [-399.4, -36.4], [-387.6, -42.2], [-406.2, -44.8], [-394.2, -50.6]] as const) lay(x, z, along, far, (q) => flowerStrip(q, 8.4, 1.5, tulip, x)); lay(RINGS[0][0], RINGS[0][1], 0, far, (q) => treeRing(q, pansy)); lay(RINGS[1][0], RINGS[1][1], 0, far, (q) => treeRing(q, tulip));
  for (const a of [0.5, 2.1, 3.7, 5.2]) put(RINGS[0][0] + Math.cos(a) * 4.7, RINGS[0][1] + Math.sin(a) * 4.7, facing(-Math.cos(a), -Math.sin(a)), () => bench(k)); for (const [x, z] of [[-361.6, -56.4], [-356.2, -56.9]] as const) put(x, z, facing(0.2, -1), () => bench(k));
  lamps(parts, AXIS, 2.4, 15, ground, { from: 7, kind: 'post', color: '#4b5450', skip: (x, z) => busy(x, z) || Math.hypot(x - PUDDLE.x, z - PUDDLE.z) < 6.5 || RINGS.some(([a, b]) => Math.hypot(x - a, z - b) < 4) }); lamps(parts, LAWN, 2, 20, ground, { from: 10, kind: 'post', color: '#4b5450', skip: busy });
  lamps(parts, [[-461.8, -25.7], [-424.3, -44.6], [-396.1, -63.9]], 1.9, 21, ground, { from: 12, kind: 'post', color: '#4b5450', skip: busy }); lamps(parts, [[-479, -110], [-462.3, -113.6], [-449.9, -124.3], [-431.4, -126.8], [-417.4, -115.8]], 1.9, 21, ground, { from: 8, kind: 'post', color: '#4b5450', skip: busy });
  put(-424.6, -27.2, along + Math.PI, () => { for (const e of [-0.9, 0.9]) k.box('#5a4a3c', 0.12, 1.7, 0.12, e); k.box('#efe6d2', 1.9, 1, 0.07, 0, 0.66, 0); k.label({ text: 'プリンス芝公園', sub: 'Prince Shiba Park', bg: '#efe6d2', fg: '#3b4a34', glow: 0.2, size: 0.52 }, 1.8, 0.9, 0, 1.16, 0.045); k.block(2, 0.3, 0, 0, 1.8); });
  // ——— Khăn trải ngồi ngắm hoa trên bãi cỏ lớn ———
  for (const [x, z, a] of SHEETS) if (!busy(x, z)) lay(x, z, a, far, (q) => P.picnic(q));
  for (const [x, z, a] of [[-428.6, -87.4, facing(1, 0.2)], [-412.6, -92.6, facing(1, 0.2)], [-468.6, -108.4, facing(0.7, 1)], [-303.4, -114.8, facing(1, -0.4)], [-309.2, -131.8, facing(1, 0)]] as const) if (!busy(x, z)) put(x, z, a, () => bench(k));
  // ——— Chân Park Tower và dãy nhà thấp cạnh bãi cỏ tròn ———
  const tower = mark('parktower'), stone = '#b9a98f'; frontage(k, frontOf(tower, -311, -183), [{ kind: 'glass', w: 5.6, people: 1, inside: 'kissa' }, { kind: 'glass', w: 5.6, people: 2, inside: 'kissa' }, { kind: 'hall', w: 9, name: 'ザ・プリンス パークタワー東京', sub: 'The Prince Park Tower Tokyo', stone }, { kind: 'glass', w: 5.6, people: 2, inside: 'kissa' }, { kind: 'glass', w: 5.6, people: 0, inside: 'kissa' }], ground, 21);
  const low = (x: number, z: number) => houses.reduce((a, h) => { const d = (q: typeof h) => { const b = box(q.pts); return Math.hypot(b.x - x, b.z - z); }; return d(h) < d(a) ? h : a; }); frontage(k, frontOf(low(-342, -145), -333, -147), Array.from({ length: 2 }, () => ({ kind: 'glass' as const, w: 5.4, people: 1, inside: 'kissa' as const })), ground, 22); frontage(k, frontOf(low(-342, -145), -336, -128), Array.from({ length: 3 }, (_, i) => ({ kind: 'glass' as const, w: 5.6, people: i, inside: 'kissa' as const })), ground, 24); frontage(k, frontOf(low(-364, -150), -361, -140), [{ kind: 'glass', w: 4.6, people: 0 }, { kind: 'glass', w: 4.6, people: 1 }], ground, 23);
  return { kits: [{ k, x: -370, z: -90, reach: lite ? 170 : 260 }] };
}
