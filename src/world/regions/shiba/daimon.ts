import type { XZ } from '../../../core/path';
import { StreetKit, guardPipe, manhole, menuBoard, planter } from '../../city';
import type { Height } from '../../street';
import * as P from '../../props';
import * as T from '../../temple-kit';
import { frontOf, frontage, type Unit } from './fronts';
import { areaMap } from './furniture';
import { box, houses, mark, named } from './map';
import type { Parts } from './parts';
import { crossingLights, facing, lamps, signals } from './roadside';
import { network } from './streets';
import type { Court } from './temple-court';

/** Hướng phố Đại Môn: `TO` từ cổng về phía chùa. */
const TO = [0.888, -0.459] as const, OUT = facing(-TO[0], -TO[1]);
/** Mặt đứng nhìn ra phố của hai dãy nhà: dãy bắc quay về phía nam và ngược lại. */
const SOUTHWARD = facing(0.459, 0.888), NORTHWARD = facing(-0.459, -0.888);

/**
 * Cổng Đại Môn 大門: kiểu cao lệ môn 高麗門, dựng lại bằng bê tông cốt thép năm 1937, to gấp rưỡi cổng cũ; đường chạy qua giữa hai trụ.
 * Hai trụ chính đỡ xà ngang và mái ngói, hai trụ chống phía sau có mái nhỏ riêng. Màu trụ và biển chữ vẽ theo thông lệ vì nguồn tra được không ghi. Mặt trước quay về +Z.
 */
function gate(k: StreetKit, w: number, d: number) {
  const body = '#b9b2a4', dark = '#9d9688', white = '#efeade', stone = '#8f897c', X = 4.45, zf = d / 2 - 1.75, zb = -d / 2 + 0.75, low = 5.3;
  for (const e of [-1, 1]) {
    k.box(stone, 1.35, 0.5, 1.15, e * X, -0.12, zf); k.box(body, 0.95, low + 0.1, 0.72, e * X, 0.3, zf); for (const y of [0.75, 2.6, 4.5]) k.box('#5f6a5c', 1, 0.16, 0.77, e * X, y, zf); // đai đồng quấn trụ
    k.box(stone, 0.9, 0.45, 0.9, e * X, -0.12, zb); k.box(body, 0.55, 4.2, 0.55, e * X, 0.3, zb); for (const y of [1.5, 3.5]) k.box(dark, 0.26, 0.4, zf - zb, e * X, y, (zf + zb) / 2);
    k.at(e * X, 0, (zf + zb) / 2 - 0.42, Math.PI / 2, () => T.irimoya(k, { w: zf - zb + 0.6, d: 2.3, y: 4.45, h: 0.85, kind: 'kirizuma', run: 1.1, body: { w: zf - zb - 0.4, d: 0.8 }, reach: 0.4, trim: body, rafter: 0.42 }));
    k.block(1.4, 1.2, e * X, zf, 6); k.block(0.95, 0.95, e * X, zb, 5); k.box(body, 0.5, 0.62, 0.62, e * 5.55, low + 0.12, zf); k.box('#5f6a5c', 0.06, 0.66, 0.66, e * 5.82, low + 0.1, zf);
  }
  k.box(body, 11.6, 0.82, 0.7, 0, low, zf); k.box(dark, 8.2, 0.42, 0.3, 0, low - 0.72, zf); for (const x of [-3.2, -1.1, 1.1, 3.2]) k.box(body, 0.34, 0.95, 0.5, x, low + 0.78, zf); k.box(white, 9.6, 0.86, 0.3, 0, low + 0.78, zf); for (const e of [-1, 1]) k.box(body, 0.44, 0.95, 0.56, e * X, low + 0.78, zf);
  k.box(body, 11.2, 0.34, 0.5, 0, low + 1.6, zf); for (const f of [-1, 1]) for (let i = 0; i < 9; i++) k.box(i % 2 ? dark : body, 0.3, 0.3, 0.8, -4.45 + i * 1.112, low + 1.62, zf + f * 0.5);
  k.at(0, 0, zf, 0, () => T.irimoya(k, { w, d: 3.5, y: low + 1.85, h: 1.5, kind: 'kirizuma', run: 1.7, body: { w: 10.6, d: 1.2 }, reach: 0.7, trim: body, rafter: 0.46, lift: 0.22 }));
  k.box('#4a3426', 1.25, 1.95, 0.12, 0, low - 0.62, zf + 0.42); k.box('#c9a24a', 1.32, 0.07, 0.14, 0, low + 1.3, zf + 0.42); k.label({ text: '増上寺', bg: '#4a3426', fg: '#f0d28a', vertical: true, glow: 0.35, size: 0.86 }, 1.1, 1.8, 0, low + 0.35, zf + 0.49);
  for (const e of [-1, 1]) k.pool(e * X, zf + 1.4, 2.6, '#ffd9a0', 0.4);
}

/** Biển đứng gắn vuông góc với tường, chữ dọc hai mặt. `t`: vị trí trên cạnh 0..1. */
function sleeve(k: StreetKit, [a, b]: readonly [XZ, XZ], t: number, y: number, h: number, text: string, bg: string, fg: string, ground: Height) {
  const dx = b[0] - a[0], dz = b[1] - a[1], x = a[0] + dx * t, z = a[1] + dz * t, l = Math.hypot(dx, dz); k.at(x, ground(x, z), z, Math.atan2(-dz / l, dx / l), () => {
    k.box('#5c6168', 0.2, h, 0.86, 0, y, 0.72); for (const q of [0.12, 0.88]) k.box('#5c6168', 0.08, 0.08, 0.4, 0, y + h * q, 0.2); for (const e of [-1, 1]) k.label({ text, bg, fg, vertical: true, glow: 0.85, size: 0.8, font: 'body' }, 0.8, h - 0.08, e * 0.106, y + h / 2, 0.72, (e * Math.PI) / 2);
  });
}

/** Phố Đại Môn: cổng, nhà hai bên, cột đèn, bồn hoa, ngã tư trước cổng. */
export function daimon(parts: Parts, ground: Height, trees: readonly { x: number; z: number }[], lite: boolean): Pick<Court, 'kits' | 'marks'> {
  const out: Pick<Court, 'kits' | 'marks'> = { kits: [], marks: {} }, west = new StreetKit(), east = new StreetKit(); west.oriented = east.oriented = true;
  const put = (k: StreetKit, x: number, z: number, ry: number, fn: () => void) => k.at(x, ground(x, z), z, ry, fn), busy = (x: number, z: number) => { const l = network.lift(x, z); return (l !== null && l < 0.12) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.4) || Math.hypot(x + 633, z - 217) < 7.5; };
  { const b = box(mark('daimon').pts), k = new StreetKit(), y = ground(b.x + 0.5, b.z); k.oriented = true; k.at(b.x, y, b.z, OUT, () => gate(k, 13, 5.5)); out.marks.daimon = { x: b.x, z: b.z, rot: 26.8, top: y + 8.7 }; out.kits.push({ k, x: b.x, z: b.z, reach: lite ? 330 : 420 }); }
  // ——— Hai dãy nhà. Tên cửa hàng, tên nhà là tự đặt ———
  const face = (hx: number, hz: number, rx: number, rz: number) => frontOf(houses.reduce((a, h) => { const d = (q: typeof h) => { const c = box(q.pts); return Math.hypot(c.x - hx, c.z - hz); }; return d(h) < d(a) ? h : a; }), rx, rz), row = (k: StreetKit, f: [XZ, XZ], units: Unit[], seed: number) => { frontage(k, f, units, ground, seed); return f; };
  row(west, face(-652, 194, -644, 209), [{ kind: 'lobby', w: 7, name: '大門一丁目ビル' }, { kind: 'vending', w: 3.2, n: 2 }], 31);
  row(west, face(-621, 184, -618, 197), [{ kind: 'glass', w: 4.6, people: 2, inside: 'kissa' }, { kind: 'hall', w: 7.2, name: 'ホテル 芝大門', sub: 'Hotel Shiba-Daimon', stone: '#b7a383' }, { kind: 'glass', w: 4.4, people: 1, inside: 'kissa' }], 32);
  const a1 = row(west, face(-612.6, 171.6, -605, 191), [{ kind: 'shop', w: 7, shop: 'cafe', name: '珈琲 みなと' }], 33); sleeve(west, a1, 0.04, 4.4, 3.2, '珈琲', '#5a3a2a', '#f6e7c8', ground);
  row(west, face(-584, 171, -580, 180), [{ kind: 'konbini', w: 7.4, name: 'コンビニ さくら' }], 34); row(west, face(-573, 168.6, -571, 177), [{ kind: 'lobby', w: 6, name: '芝公園前ビル', stone: '#a9b0b2' }], 35);
  row(west, face(-615.6, 238, -624, 224), [{ kind: 'glass', w: 5, people: 3, inside: 'court' }, { kind: 'hall', w: 9, name: '大門フロントタワー', sub: 'Daimon Front Tower', stone: '#7f938c' }, { kind: 'glass', w: 5, people: 2, inside: 'court' }], 36);
  const b1 = row(west, face(-612.7, 219.3, -614, 214), [{ kind: 'shop', w: 4.8, shop: 'izakaya', name: '居酒屋 大門' }], 37); sleeve(west, b1, 0.95, 3.5, 2, '居酒屋', '#b8322a', '#fff4dc', ground);
  const b2 = row(west, face(-605.6, 216, -607, 211), [{ kind: 'boutique', w: 3.9, trade: 'sembei', name: 'せんべい 芝' }, { kind: 'boutique', w: 3.9, trade: 'kissa', name: '喫茶 門前' }], 38); sleeve(west, b2, 0.5, 4.2, 3, '手焼き', '#f4efe2', '#7a2f22', ground);
  row(west, face(-590, 212, -596, 204), [{ kind: 'lobby', w: 6.2, name: '芝中門ビル', stone: '#8f8f8a' }], 39); const b3 = row(west, face(-580, 203, -581, 197), [{ kind: 'boutique', w: 5.4, trade: 'tofu', name: '豆腐 増田屋' }], 40); sleeve(west, b3, 0.95, 3.8, 1.8, '豆腐', '#2f5c94', '#ffffff', ground);
  const c1 = row(east, face(-558, 136, -552, 165), [{ kind: 'shop', w: 5.4, shop: 'ramen', name: 'らーめん 通り' }, { kind: 'shop', w: 5.4, shop: 'pharmacy', name: '薬局 しば' }, { kind: 'hall', w: 8, name: '芝公園セントラルビル', sub: 'Shiba-Kōen Central' }, { kind: 'shop', w: 5.2, shop: 'bakery', name: 'パン工房 すずめ' }], 41); sleeve(east, c1, 0.02, 4.4, 3.4, 'らーめん', '#c8321f', '#ffe9a8', ground); sleeve(east, c1, 0.45, 4.4, 2.6, '薬局', '#1f7f56', '#ffffff', ground);
  row(east, face(-511, 133, -510, 143), [{ kind: 'boutique', w: 4.6, trade: 'wagashi', name: '和菓子 芝松' }, { kind: 'boutique', w: 4.6, trade: 'tea', name: 'お茶 みどり' }], 42); const c2 = row(east, face(-504.5, 129, -499, 140), [{ kind: 'shop', w: 6.2, shop: 'florist', name: '花屋 つばき' }], 43); sleeve(east, c2, 0.96, 4.2, 2, '花', '#f7e3ea', '#b8436a', ground);
  const d1 = row(east, face(-556, 204, -561, 191), [{ kind: 'glass', w: 5, people: 1 }, { kind: 'hall', w: 8.6, name: '大門通りビル', sub: 'Daimon-dōri Bldg.', stone: '#a8987f' }, { kind: 'shop', w: 5.4, shop: 'books', name: '書店 灯台' }, { kind: 'vending', w: 3.4, n: 2 }], 44); sleeve(east, d1, 0.7, 4.4, 2.4, '書店', '#24406a', '#ffffff', ground);
  row(east, face(-538, 183, -541, 177), [{ kind: 'boutique', w: 6, trade: 'paper', name: '和紙 坂道' }], 45);
  // ——— Đèn đường, lan can, bồn hoa, xe đạp, bảng thực đơn ———
  const road = named.daimon; lamps(parts, road, 4.25, 30, ground, { from: 34, skip: busy }); lamps(parts, road, -4.25, 30, ground, { from: 48, skip: busy });
  const spot = (s: number, off: number): XZ => [-656.1 + TO[0] * s - TO[1] * off, 228.4 + TO[1] * s + TO[0] * off]; // lệch dương là phía nam phố
  for (let s = 42; s < 176; s += 17) for (const e of [-1, 1]) { const [x, z] = spot(s + (e > 0 ? 6 : 0), e * 4.05); if (!busy(x, z)) put(s < 95 ? west : east, x, z, OUT + Math.PI / 2, () => guardPipe(s < 95 ? west : east, 4)); }
  for (const [s, e, c] of [[60, -1, '#f3a3ba'], [70, 1, '#f2c233'], [104, -1, '#f7f1e2'], [118, 1, '#e58ab0'], [150, -1, '#f2c233'], [162, 1, '#f3a3ba']] as const) { const [x, z] = spot(s, e * 4.7); if (!busy(x, z)) put(s < 95 ? west : east, x, z, e > 0 ? SOUTHWARD : NORTHWARD, () => { const k = s < 95 ? west : east; planter(k, 1.7, 0.55, c); k.block(1.7, 0.6, 0, 0, 0.8); }); }
  for (const [x, z, n] of [[-600.4, 210.6, 3], [-545.6, 161.4, 2], [-504.6, 142.4, 2]] as const) for (let i = 0; i < n; i++) { const k = x < -560 ? west : east; put(k, x + TO[0] * i * 0.7, z + TO[1] * i * 0.7, NORTHWARD + Math.PI / 2 + 0.2, () => P.bicycle(k)); }
  for (const [x, z, t] of [[-612.4, 212.2, '焼き鳥'], [-560.6, 170.8, '味噌らーめん'], [-603.2, 190.6, '珈琲とケーキ']] as const) put(x < -580 ? west : east, x, z, z > 200 ? NORTHWARD : SOUTHWARD, () => menuBoard(x < -580 ? west : east, t));
  for (const s of [38, 84, 132]) { const [x, z] = spot(s, 1.2); put(s < 95 ? west : east, x, z, 0, () => manhole(s < 95 ? west : east, 0.02)); }
  // ——— Trước cổng: ngã tư, bia đá trong bồn cây, bản đồ khu phố ———
  signals(west, [[-670.7, 235.7, -TO[0], -TO[1], 0, 3, '大門'], [-643.4, 214.6, TO[0], TO[1], 0, 2.4, '大門'], [-666.7, 212.4, -0.6, -0.8, 1, 3], [-644.6, 243.2, 0.6, 0.8, 1, 3]], ground); crossingLights(west, [-647.5, 218.8], [-642.8, 226.2], 0, ground, 2);
  put(west, -638.2, 229.7, OUT, () => { west.cyl('#a8a295', 1.5, 1.6, 0.42, 0, -0.05, 0, 14); west.cyl('#6b5a45', 1.3, 1.3, 0.06, 0, 0.36, 0, 14); for (let i = 0; i < 12; i++) west.ball(i % 3 ? '#5d8a4c' : '#e58ab0', 0.24, Math.cos(i * 0.52) * 0.95, 0.52, Math.sin(i * 0.52) * 0.95, 1, 0.8, 1, 0); west.box('#77736a', 0.62, 1.9, 0.34, 0, 0.4, 0); west.label({ text: '芝大門', bg: '#77736a', fg: '#f3ecd8', vertical: true, glow: 0.1, size: 0.8 }, 0.5, 1.6, 0, 1.4, 0.175); west.block(3, 3, 0, 0, 2.2); });
  put(west, -626.4, 224.9, NORTHWARD, () => areaMap(west, '大門周辺案内図', [['増上寺', 0.62, 0.5], ['東京タワー', 0.84, 0.36], ['芝公園', 0.6, 0.76], ['大門駅', 0.14, 0.62], ['御成門駅', 0.44, 0.22]], [0.28, 0.5]));
  out.kits.push({ k: west, x: -612, z: 206, reach: lite ? 150 : 260 }, { k: east, x: -540, z: 168, reach: lite ? 150 : 260 }); return out;
}
