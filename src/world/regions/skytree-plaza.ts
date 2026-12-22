import * as C from '../city';
import { FONT } from '../kit';
import type { TreeSpot } from '../nature';
import * as P from '../props';
import * as T from '../temple-kit';
import type { Lamps } from './skytree-ground';
import { festoon, type Paper } from './skytree-lanterns';
import { BASIN, BASIN_Y, PLAZA_Y, TOWER, height, plazaEdge } from './skytree-layout';
import { bloomBanner } from './skytree-shops';

const X = TOWER.x, Z = TOWER.z, STEEL = '#5b666e', COPING = '#d2ccbf', BENCH = '#b5805a';
/** Hai hàng anh đào dẫn thẳng tới cửa tháp, hàng cây viền quảng trường, và cây ở hai cánh. */
export function plazaTrees(): TreeSpot[] {
  const out: TreeSpot[] = [];
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) out.push({ x: X + s * (10.6 + (i % 2) * 0.5), z: Z + 62 + i * 8.6, s: 1.2 + (i % 3) * 0.08 });
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) out.push({ x: X + s * (22 + i * 7.4), z: Z + 104 + (i % 2) * 2.4 - (i > 5 ? (i - 5) * 6 : 0), s: 1.25 + (i % 3) * 0.12 });
  // Hai bãi cỏ hai bên lối vào, rồi hai cánh: quanh bể nước và sau dãy chợ
  for (const s of [-1, 1]) for (const [x, z, k] of [[31, 66, 1.3], [41, 74, 1.45], [54, 66, 1.35], [33, 84, 1.4], [47, 88, 1.3], [60, 80, 1.45], [28, 95, 1.2]]) out.push({ x: X + s * x, z: Z + z, s: k });
  for (const [x, z, k] of [[-62.5, 30, 1.35], [-63, 56, 1.3], [-29.4, 56.6, 1.1], [62.4, 45, 1.35], [62, 30, 1.3], [57.6, 57.8, 1.2]]) out.push({ x: X + x, z: Z + z, s: k });
  return out;
}
/** Hàng cây hai bên lối đi thẳng từ cổng quảng trường ra bờ sông (chỉ nhìn từ xa). */
export function promenadeTrees(): TreeSpot[] {
  const out: TreeSpot[] = [];
  for (let z = -444, i = 0; z < -156; z += 11, i++) for (const s of [-1, 1]) { out.push({ x: X + s * (9.4 + (i % 2) * 0.5), z: z + (s > 0 ? 3 : 0), s: 1.25 + (i % 3) * 0.1 }); if (z < -178) out.push({ x: 50 + s * 9.6, z: z + (i % 2) * 1.6, s: 1.3 + (i % 3) * 0.1 }); }
  return out.filter((t) => Math.abs(t.x - 34.6) > 3.4);
}

/** Lối giữa hai dãy chợ hoa, và chỗ từng quầy (toạ độ so với tâm tháp). */
const LANE = { z0: 39.6, z1: 52.6, xs: [32, 38, 44, 50] };
const floorY = (x: number, z: number) => height(X + x, Z + z);

/** Chợ hoa đêm ở cánh nam: tám quầy hai dãy, đèn lồng chăng chéo, bàn ghế ở giữa. */
function market(k: C.StreetKit, L: Lamps, papers: Paper[], lite: boolean) {
  const kinds: T.StallKind[] = ['dango', 'tea', 'fans', 'sweets', 'toys', 'senbei', 'masks', 'charms'];
  LANE.xs.forEach((x, i) => {
    k.at(X + x, floorY(x, LANE.z0), Z + LANE.z0 - 1.4, 0, () => T.stall(k, kinds[i], { seed: 3 + i })); k.at(X + x, floorY(x, LANE.z1), Z + LANE.z1 + 1.4, Math.PI, () => T.stall(k, kinds[i + 4], { seed: 9 + i }));
    L.add(X + x, 2.4, Z + LANE.z0 + 1.6, 6.4, 1.9, '#ffab66'); L.add(X + x, 2.4, Z + LANE.z1 - 1.6, 6.4, 1.9, '#ffab66');
  });
  // Cột gỗ và dây đèn lồng chăng chữ chi qua lối chợ
  const posts = [28.6, 35, 41, 47, 53.4], top = 4.3;
  for (const x of posts) for (const z of [LANE.z0 + 0.6, LANE.z1 - 0.6]) { const y = floorY(x, z); k.cyl('#5f4336', 0.05, 0.07, top + 0.2 - y, X + x, y, Z + z, 6); k.block(0.16, 0.16, X + x, Z + z, 3); }
  for (let i = 0; i < posts.length - 1; i++) { const [a, b] = i % 2 ? [LANE.z0, LANE.z1] : [LANE.z1, LANE.z0]; festoon(k, papers, [X + posts[i], top, Z + a], [X + posts[i + 1], top, Z + b], lite ? 4 : 7, 0.75, 1.1); L.add(X + (posts[i] + posts[i + 1]) / 2, 3.3, Z + 46, 7, 1.4, '#ff9d6e'); }
  // Cổng chợ
  const gx = 27.4; for (const z of [LANE.z0 + 1.2, LANE.z1 - 1.2]) { k.box('#c5432e', 0.26, 3.9, 0.26, X + gx, floorY(gx, z), Z + z); k.box('#8e2c24', 0.34, 0.3, 0.34, X + gx, floorY(gx, z), Z + z); k.block(0.3, 0.3, X + gx, Z + z, 3); }
  k.box('#c5432e', 0.3, 0.26, 11.6, X + gx, 3.8, Z + 46.1); k.box('#5d676c', 0.8, 0.12, 12.4, X + gx, 4.06, Z + 46.1);
  for (const s of [-1, 1]) k.label({ text: 'さくら市', bg: '#e8708c', fg: '#ffffff', glow: 0.9, size: 0.7 }, 4.2, 0.92, X + gx + s * 0.17, 3.3, Z + 46.1, (s * Math.PI) / 2);
  // Bàn thấp trải nỉ đỏ giữa lối, ô giấy
  for (const x of [35, 47]) { const y = floorY(x, 46); k.at(X + x, y, Z + 46, 0, () => { k.box('#b8322a', 2.6, 0.05, 0.9, 0, 0.42, 0); k.box('#b8322a', 2.62, 0.26, 0.92, 0, 0.18, 0); k.box('#5b3a28', 2.4, 0.2, 0.7); P.wagasa(k, 1.7, 0, x > 40 ? '#e8708c' : '#d8432c'); k.at(-0.4, 0.47, 0, 0, () => P.teaSet(k)); k.block(2.7, 1, 0, 0, 0.7); k.block(0.3, 0.3, 1.7, 0, 3); }); }
}

/** Bể nước nông ở cánh bắc: thành đá làm ghế, đèn hắt dưới gờ, ba quầy và hàng cây soi bóng. */
function basin(k: C.StreetKit, L: Lamps) {
  const { x0, x1, z0, z1 } = BASIN, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, y = PLAZA_Y - 0.1, top = 0.4;
  k.box('#5a6468', w, 0.16, d, cx, y, cz);
  for (const s of [-1, 1]) {
    k.box('#b1ab9e', w + 1.2, top - y - 0.08, 0.5, cx, y, cz + s * (d / 2 + 0.3)); k.box('#b1ab9e', 0.5, top - y - 0.08, d + 0.1, cx + s * (w / 2 + 0.3), y, cz);
    k.box(COPING, w + 1.5, 0.08, 0.8, cx, top - 0.08, cz + s * (d / 2 + 0.3)); k.box(COPING, 0.8, 0.08, d - 0.2, cx + s * (w / 2 + 0.3), top - 0.08, cz);
    k.lit('#ffd9a0', w + 1.2, 0.05, 0.03, cx, top - 0.15, cz + s * (d / 2 + 0.565)); k.lit('#ffd9a0', 0.03, 0.05, d + 1.1, cx + s * (w / 2 + 0.565), top - 0.15, cz);
    for (let i = 0; i < 6; i++) L.add(cx - w / 2 + ((i + 0.5) * w) / 6, 0.7, cz + s * (d / 2 + 1.3), 4.4, 1.5, '#ffc07a'); for (let i = 0; i < 4; i++) L.add(cx + s * (w / 2 + 1.3), 0.7, cz - d / 2 + ((i + 0.5) * d) / 4, 4.4, 1.5, '#ffc07a');
  }
  k.block(w + 1.3, d + 1.3, cx, cz, 0.6);
  // Đá bước nổi giữa mặt nước, trụ đèn đá
  for (let i = 0; i < 5; i++) k.box(i % 2 ? '#c2bcae' : '#b5afa2', 1.5, BASIN_Y + 0.05 - y, 1.5, x0 + 4.5 + i * 2.1, y, z1 - 4.4 - Math.sin(i * 1.3) * 0.7);
  (['dango', 'tea', 'toys'] as const).forEach((kind, i) => { const z = 34 + i * 7.4; k.at(X - 61.4, floorY(-61.4, z), Z + z + 3, Math.PI / 2, () => T.stall(k, kind, { seed: 21 + i })); L.add(X - 58.6, 2.4, Z + z + 3, 6.4, 1.9, '#ffab66'); });
}

/** Dãy tiệm trong khu phố mua sắm hai bên: sáng đèn ở tầng trệt, biển vải hoa anh đào trên vách. */
function arcade(k: C.StreetKit, L: Lamps) {
  const kinds: C.ShopKind[] = ['florist', 'cafe', 'books', 'bakery', 'pharmacy', 'izakaya', 'ramen', 'cafe'], names = ['花 すみだ', 'カフェ 634', '本 そらまち', 'パン 塔', 'みやげ', '和食 川風', '麺 むさし', '喫茶 そら'];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const j = (i + (s > 0 ? 4 : 0)) % 8, z = 16.4 - i * 6.4, x = 75.6 + i * 6.4;
    k.at(X + s * 71.7, PLAZA_Y, Z + z, (-s * Math.PI) / 2, () => C.shopFront(k, kinds[j], 6.1, { name: names[j], seed: i + 3 })); L.add(X + s * 69, 2.2, Z + z, 7, 1.5, '#ffb870');
    if (i < 3) { k.at(X + s * x, PLAZA_Y, Z + 20.3, 0, () => C.shopFront(k, kinds[(j + 3) % 8], 6.1, { name: names[(j + 3) % 8], seed: i + 11 })); L.add(X + s * x, 2.2, Z + 23, 7, 1.5, '#ffb870'); }
    k.at(X + s * 70.9, 0, Z + z + 3.2, (-s * Math.PI) / 2, () => bloomBanner(k, 0, 10.6, 0, 1.7, 7.4, i)); if (i < 3) bloomBanner(k, X + s * (x + 3.2), 10.6, Z + 21.2, 1.7, 7.4, i + 1);
  }
}

/** Quảng trường chân tháp: đèn, ghế, bảng chiều cao, chợ hoa, bể soi bóng. */
export function buildPlaza(k: C.StreetKit, L: Lamps, papers: Paper[], lite: boolean) {
  const y = PLAZA_Y;
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const x = X + s * 7.4, z = Z + 66 + i * 8.6;
    k.at(x, y, z, 0, () => { k.cyl(STEEL, 0.05, 0.07, 3, 0, 0, 0, 8); k.lit('#ffeccb', 0.16, 0.5, 0.16, 0, 3, 0); k.box(STEEL, 0.24, 0.06, 0.24, 0, 3.5, 0); k.block(0.3, 0.3, 0, 0, 3); });
    L.add(x, y + 3.1, z, 8, 1.7, '#ffc98a', 1.7);
    k.at(X + s * 10.6, y, Z + 62 + i * 8.6, 0, () => { k.box('#b9b1a4', 2.2, 0.4, 2.2); k.box('#6b5a48', 1.9, 0.02, 1.9, 0, 0.4, 0); for (const oz of [1.32, -1.32]) k.box(BENCH, 2.2, 0.06, 0.42, 0, 0.4, oz); k.block(2.3, 3, 0, 0, 0.7); });
  }
  // Viền bãi cỏ: bó vỉa làm ghế, đèn thấp, bạt ngắm hoa
  for (const s of [-1, 1]) {
    k.box('#c9c3b6', 0.7, 0.42, 42, X + s * 25, y, Z + 83); k.box(BENCH, 0.6, 0.05, 40, X + s * 25, y + 0.42, Z + 83); k.block(0.7, 42, X + s * 25, Z + 83, 0.6);
    k.box('#c9c3b6', 44, 0.42, 0.7, X + s * 47, y, Z + 62); k.box(BENCH, 42, 0.05, 0.6, X + s * 47, y + 0.42, Z + 62); k.block(44, 0.7, X + s * 47, Z + 62, 0.6);
    for (const [x, z] of [[30, 71], [38, 66], [48, 72], [37, 91], [57, 70]] as const) { k.box(STEEL, 0.14, 0.6, 0.14, X + s * x, y, Z + z); k.lit('#ffd9a0', 0.16, 0.14, 0.16, X + s * x, y + 0.6, Z + z); L.add(X + s * x, y + 0.8, Z + z, 7, 1.5, '#ffb48a', 0.9); }
    k.at(X + s * 36, y, Z + 78, s * 0.3, () => P.picnic(k)); k.at(X + s * 44, y, Z + 82, -s * 0.2, () => P.picnic(k));
  }
  // Dải đèn âm nền toả ra từ chân tháp như nan quạt
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const a = i * 0.235, sx = Math.sin(a), sz = Math.cos(a), free = (r: number) => { const x = X + sx * r, z = Z + sz * r; return !(x > BASIN.x0 - 1.4 && x < BASIN.x1 + 1.4 && z > BASIN.z0 - 1.4 && z < BASIN.z1 + 1.4) && !(Math.abs(sx * r) > 26 && sz * r > 35); };
    for (let r = 25; r < 60; r += 1.5) { const x = X + sx * (r + 0.7), z = Z + sz * (r + 0.7); if (!free(r) || !free(r + 1.4) || sz * r > 60 || Math.abs(plazaEdge(x, z)) < 1.2) continue; k.at(x, height(x, z), z, a, () => k.lit('#ffe6c4', 0.09, 0.018, 1.36)); if (Math.round(r / 1.5) % 3 === 0) L.add(x, 0.75, z, 3.2, 0.8, '#ffd2a0'); }
  }
  // Ánh đèn sảnh loang trên nền đá quanh chân tháp
  const warm = (x: number, z: number, r: number, p: number) => k.pool(X + x, Z + z, r, '#ffb066', p, 0.075);
  warm(0, 24, 11, 0.5); warm(0, 33, 9, 0.26); for (const s of [-1, 1]) { warm(s * 13, 20, 8, 0.22); warm(s * 24, 40, 9, 0.24); warm(s * 9, 46, 8, 0.24); }
  // Bảng 634 m: nơi mọi người chụp ảnh
  k.at(X - 17, y, Z + 74, 0.5, () => {
    k.box('#1f4468', 3.4, 2.1, 0.3, 0, 0.2, 0); k.box('#b9b1a4', 3.9, 0.22, 1);
    k.label({ key: 'musashi', glow: 0.9, res: 200, draw: (c, w, h) => { c.fillStyle = '#1f4468'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${h * 0.4}px ${FONT.display}`; c.fillText('634m', w / 2, h * 0.38); c.font = `800 ${h * 0.13}px ${FONT.body}`; c.fillStyle = '#ffd98a'; c.fillText('む  さ  し', w / 2, h * 0.76); } }, 3.2, 1.9, 0, 1.25, 0.16);
  });
  k.block(3.4, 1.8, X - 17, Z + 74, 2.3);
  k.at(X + 17.5, y, Z + 76, -0.5, () => { P.vending(k, '#f4f7f8', 'つめたい'); }); k.block(1.5, 1.3, X + 17.5, Z + 76, 2);
  // Cổng chào bằng thép trắng ở đầu lối vào
  for (const s of [-1, 1]) { k.box('#e9eef0', 0.4, 5.2, 0.4, X + s * 5.6, y, Z + 103); k.lit('#ffd9e4', 0.06, 4.6, 0.06, X + s * 5.37, y + 0.3, Z + 103.22); k.block(0.5, 0.5, X + s * 5.6, Z + 103, 5); }
  k.box('#e9eef0', 11.6, 1.1, 0.3, X, y + 5.2, Z + 103);
  for (const ry of [0, Math.PI]) k.label({ text: '東京スカイツリー', bg: '#1f4468', fg: '#ffffff', glow: 0.9, size: 0.7 }, 7.4, 0.86, X, y + 5.76, Z + 103 + (ry ? -0.17 : 0.17), ry);
  L.add(X, y + 4.6, Z + 104, 9, 1.4, '#ffd0d8');
  market(k, L, papers, lite); basin(k, L); arcade(k, L);
}
