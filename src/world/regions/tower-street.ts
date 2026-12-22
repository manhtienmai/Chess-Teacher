import { StreetKit, brickApartment, busStop, cables, crates, guardPipe, menuBoard, planter, pot, road, stopMark, streetLamp, towerBlock, zakkyo, type RoadPlan, type ShopKind } from '../city';
import { FONT } from '../kit';
import { bicycle } from '../props';
import type { Route } from '../traffic';
import { AVENUE, AVENUE_HALF, AXIS, EAST, NORTH, PIT, RISE, ROAD_HALF, STREET, STREET_HALF, WEST, pitY, roadY } from './tower-layout';
import { boutique, konbiniShop, vendingBox, type Trade } from './tower-shops';

type XZ = [number, number];
const KERB = 0.19, ASPHALT = '#626369', SLAB = '#bfb6a8', METRO = '#0f63ad';

/** Bốn con đường khép thành một vòng quanh chùa, công viên và tháp, thêm phố nhỏ trước ga. */
export interface Roads { avenue: RoadPlan; north: RoadPlan; street: RoadPlan; lift(x: number, z: number): number | null; routes: Route[] }

/** Đường bên hông, chỉ thấy thoáng qua hàng cây: mặt nhựa, bó vỉa, vạch sơn, đèn đường; `inner` là phía công viên. */
function sideRoad(k: StreetKit, x: number, inner: -1 | 1) {
  const step = 6.1, n = Math.round((WEST.z1 - WEST.z0) / step), strip = (c: string, x0: number, x1: number, z0: number, z1: number, y: number) => k.flat(c, [[x + x0, roadY(z1) + y, z1], [x + x1, roadY(z1) + y, z1], [x + x1, roadY(z0) + y, z0], [x + x0, roadY(z0) + y, z0]]);
  for (let i = 0; i < n; i++) {
    const z0 = WEST.z0 + ((WEST.z1 - WEST.z0) * i) / n, z1 = WEST.z0 + ((WEST.z1 - WEST.z0) * (i + 1)) / n, a = roadY(z0), b = roadY(z1);
    strip(i % 2 ? ASPHALT : '#5f6066', -3.2, 3.2, z0, z1, 0.04); strip('#efebdd', -0.07, 0.07, z0, z0 + step * 0.55, 0.064);
    for (const e of [-1, 1]) {
      strip(i % 2 ? SLAB : '#b9b0a2', e > 0 ? 3.2 : -6.38, e > 0 ? 6.38 : -3.2, z0, z1, KERB); strip('#efebdd', e * 2.8 - 0.06, e * 2.8 + 0.06, z0, z1, 0.064);
      const q: [number, number, number][] = [[x + e * 3.2, a + 0.02, z0], [x + e * 3.2, b + 0.02, z1], [x + e * 3.2, b + KERB, z1], [x + e * 3.2, a + KERB, z0]]; k.flat('#8f8b82', e > 0 ? q.reverse() : q);
    }
  }
  for (let z = WEST.z0 + 24; z < WEST.z1; z += 48) k.at(x + inner * 3.7, roadY(z) + KERB, z, (-inner * Math.PI) / 2, () => streetLamp(k));
}

/** Rào ống dọc đại lộ, tự đặt để mở lối trọn bề ngang tam môn và chỗ xe buýt đón khách. */
function avenueRails(k: StreetKit) {
  const E = AVENUE.width / 2 + 0.38, lamps = { n: [-11.6, 24.4, 64.4, 104.4], s: [-35.6, 4.4, 48.4, 84.4] };
  for (const [side, posts] of [[-1, lamps.n], [1, lamps.s]] as const) for (let x = AVENUE.x0 + 2.6; x < AVENUE.x1 - 1.6; x += 4) {
    const near = (c: number, r: number) => Math.abs(x - c) < r;
    if (near(-16, 4.3) || near(44, 4.3) || posts.some((q) => near(q, 2.3)) || (side > 0 ? near(AXIS, 4.9) : near(0, 14.6) || near(70, 3.4))) continue;
    k.at(x, KERB, AVENUE.z + side * E, 0, () => guardPipe(k, 3.2));
  }
}

/** `k` gom phần phía nam, `kn` phần phía bắc, để khuất bên nào khỏi vẽ bên đó. */
export function roads(k: StreetKit, kn: StreetKit, lite: boolean): Roads {
  const cx = (AVENUE.x0 + AVENUE.x1) / 2, len = AVENUE.x1 - AVENUE.x0;
  let avenue!: RoadPlan, north!: RoadPlan, street!: RoadPlan;
  k.at(cx, 0, AVENUE.z, Math.PI / 2, () => { avenue = road(k, { len, width: AVENUE.width, walk: [AVENUE.walk, AVENUE.walk], zebra: [-16 - cx, 44 - cx], gaps: [{ z: AXIS - cx, w: STREET.width, side: -1 }], lamps: 40, name: '芝公園', centre: 'yellow', planters: false, guard: false, seed: 3 }); });
  avenueRails(k);
  kn.at(cx, 0, NORTH.z, Math.PI / 2, () => { north = road(kn, { len, walk: [3, 3], grade: () => RISE, zebra: [AXIS - cx], lamps: 24, name: '東京タワー前', seed: 5 }); });
  sideRoad(kn, WEST.x, 1); sideRoad(kn, EAST.x, -1);
  k.at(STREET.x, 0, (STREET.z0 + STREET.z1) / 2, 0, () => { street = road(k, { len: STREET.z1 - STREET.z0, width: STREET.width, walk: [STREET.walk, STREET.walk], guard: false, lamps: 0, centre: 'none', seed: 9 }); });

  // Bốn góc: mặt nhựa vuông, vỉa hè chữ L phía ngoài, góc vỉa hè phía trong
  const corners = ([[WEST.x, -1], [EAST.x, 1]] as const).flatMap(([x, sx]) => ([[AVENUE.z, 1, AVENUE_HALF], [NORTH.z, -1, ROAD_HALF]] as const).map(([z, sz, half]) => ({ x, z, sx, sz, half, y: sz > 0 ? 0 : RISE })));
  for (const c of corners) { const k2 = c.sz > 0 ? k : kn;
    k2.box(ASPHALT, ROAD_HALF * 2 + 0.04, 0.3, c.half * 2 + 0.04, c.x, c.y - 0.262, c.z);
    k2.box(SLAB, 3.18, 0.5, c.half * 2, c.x + c.sx * (ROAD_HALF - 1.59), c.y - 0.31, c.z);
    k2.box(SLAB, ROAD_HALF * 2 - 3.18, 0.5, 3.18, c.x - c.sx * 1.59, c.y - 0.31, c.z + c.sz * (c.half - 1.59));
    k2.box(SLAB, 3.18, 0.5, 3.18, c.x - c.sx * (ROAD_HALF - 1.59), c.y - 0.31, c.z - c.sz * (c.half - 1.59));
  }
  const all = [avenue, north, street];
  const lift = (x: number, z: number) => {
    for (const p of all) { const h = p.lift(x, z); if (h !== null) return h; }
    for (const c of corners) if (Math.abs(x - c.x) <= ROAD_HALF && Math.abs(z - c.z) <= c.half) return c.y + ((x - c.x) * c.sx > ROAD_HALF - 3.18 || (z - c.z) * c.sz > c.half - 3.18 ? KERB : 0.04);
    for (const q of [WEST.x, EAST.x]) if (Math.abs(x - q) <= ROAD_HALF && z > WEST.z0 && z < WEST.z1) return roadY(z) + (Math.abs(x - q) > 3.2 ? KERB : 0.04);
    return null;
  };

  // Vòng xe hai chiều, đi bên trái: vòng ngoài theo kim đồng hồ, vòng trong ngược lại
  const ring = (dx: number, dn: number, da: number, R: number): XZ[] => {
    const x0 = WEST.x - dx, x1 = EAST.x + dx, z0 = NORTH.z - dn, z1 = AVENUE.z + da, out: XZ[] = [];
    const run = (a: XZ, b: XZ) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24)); for (let i = 0; i <= n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); };
    const arc = (x: number, z: number, a0: number) => { for (let i = 1; i < 4; i++) { const a = a0 + (i / 4) * (Math.PI / 2); out.push([x + Math.cos(a) * R, z + Math.sin(a) * R]); } };
    run([x0 + R, z0], [x1 - R, z0]); arc(x1 - R, z0 + R, -Math.PI / 2);
    run([x1, z0 + R], [x1, z1 - R]); arc(x1 - R, z1 - R, 0);
    run([x1 - R, z1], [x0 + R, z1]); arc(x0 + R, z1 - R, Math.PI / 2);
    run([x0, z1 - R], [x0, z0 + R]); arc(x0 + R, z0 + R, Math.PI);
    return out;
  };
  const [c0, c1] = avenue.crossings, n0 = north.crossings[0], kinds = { taxi: 0.46, sedan: 0.3, van: 0.13, bus: 0.05, bicycle: 0.06 }, g = 0 as const;
  return {
    avenue, north, street, lift,
    routes: [
      { pts: ring(1.6, 1.6, 2.25, 9), count: lite ? 14 : 24, speed: 9, kinds, stops: [{ at: c0.stopUp, group: g }, { at: c1.stopUp, group: g }, { at: n0.stopDown, group: g }] },
      { pts: ring(-1.6, -1.6, -2.25, 5).reverse(), count: lite ? 13 : 22, speed: 9, kinds, stops: [{ at: c0.stopDown, group: g }, { at: c1.stopDown, group: g }, { at: n0.stopUp, group: g }] },
    ],
  };
}

/** 駅名標 kiểu ga tàu điện ngầm: tên ga, dải màu tuyến, hai ga kế bên. */
function stationBoard(k: StreetKit, w: number, h: number, y: number, z: number, ry = 0) {
  k.label({ key: 'ekimei', res: 260, glow: 0.95, draw: (c, W, H) => {
    c.fillStyle = '#fdfdfb'; c.fillRect(0, 0, W, H); c.fillStyle = METRO; c.fillRect(0, H * 0.7, W, H * 0.11);
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(W * 0.5, H * 0.755, H * 0.1, 0, 7); c.fill(); c.strokeStyle = METRO; c.lineWidth = H * 0.025; c.beginPath(); c.arc(W * 0.5, H * 0.755, H * 0.085, 0, 7); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = METRO; c.font = `800 ${H * 0.066}px ${FONT.body}`; c.fillText('I 05', W * 0.5, H * 0.76);
    c.fillStyle = '#1b2230'; c.font = `800 ${H * 0.27}px ${FONT.body}`; c.fillText('芝公園', W / 2, H * 0.24);
    c.font = `700 ${H * 0.115}px ${FONT.body}`; c.fillText('しばこうえん', W / 2, H * 0.47); c.font = `600 ${H * 0.085}px ${FONT.body}`; c.fillText('Shibakōen', W / 2, H * 0.6);
    c.font = `700 ${H * 0.092}px ${FONT.body}`; c.textAlign = 'left'; c.fillText('◀ 三田', W * 0.03, H * 0.9); c.textAlign = 'right'; c.fillText('御成門 ▶', W * 0.97, H * 0.9);
  } }, w, h, 0, y, z, ry);
}
/** Bảng xanh cửa ga: chữ lớn và số cửa ra màu vàng. */
function exitSign(k: StreetKit, exit: string, w: number, h: number, y: number, z: number, ry = 0) {
  k.label({ key: `exit${exit}`, res: 180, glow: 1.05, draw: (c, W, H) => {
    c.fillStyle = METRO; c.fillRect(0, 0, W, H); c.fillStyle = '#ffd400'; c.fillRect(W - H * 1.25, H * 0.12, H * 1.1, H * 0.76); c.textBaseline = 'middle';
    c.fillStyle = '#1b2230'; c.textAlign = 'center'; c.font = `800 ${H * 0.52}px ${FONT.body}`; c.fillText(exit, W - H * 0.7, H * 0.53);
    c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.font = `800 ${H * 0.5}px ${FONT.body}`; c.fillText('芝公園駅', H * 0.25, H * 0.42); c.font = `600 ${H * 0.2}px ${FONT.body}`; c.fillText('Shibakōen Station', H * 0.27, H * 0.82);
  } }, w, h, 0, y, z, ry);
}
/** Cầu thang ga nhìn từ cửa: gạch sáng, bậc tối dần xuống dưới. */
const stairPicture = (k: StreetKit, w: number, h: number, y: number, z: number) => k.label({ key: 'cauthangga', res: 150, glow: 0.8, draw: (c, W, H) => {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6a6f78'); g.addColorStop(0.45, '#cfc9bb'); g.addColorStop(1, '#8f8a80'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const vx = W * 0.5, vy = H * 0.62, x0 = W * 0.36, x1 = W * 0.64;
  c.fillStyle = '#e9e3d3'; c.beginPath(); c.moveTo(0, 0); c.lineTo(x0, H * 0.34); c.lineTo(x0, vy); c.lineTo(0, H); c.fill(); c.fillStyle = '#d6cfbe'; c.beginPath(); c.moveTo(W, 0); c.lineTo(x1, H * 0.34); c.lineTo(x1, vy); c.lineTo(W, H); c.fill();
  c.strokeStyle = 'rgba(120,112,100,.35)'; c.lineWidth = 2; for (let i = 1; i < 9; i++) { const t = i / 9; for (const [a, b] of [[0, x0], [W, x1]]) { c.beginPath(); c.moveTo(a, H * t); c.lineTo(b, H * (0.34 + t * 0.28)); c.stroke(); } }
  c.fillStyle = '#4a4742'; c.beginPath(); c.moveTo(0, H); c.lineTo(x0, vy); c.lineTo(x1, vy); c.lineTo(W, H); c.fill();
  for (let i = 0; i < 9; i++) { const t = (i / 9) ** 1.5, yy = H - (H - vy) * t, a = x0 * t, b = W - (W - x1) * t; c.fillStyle = i % 2 ? '#a39c8f' : '#8b857a'; c.fillRect(a, yy - H * 0.05 * (1 - t * 0.8), b - a, H * 0.03 * (1 - t * 0.7)); }
  c.fillStyle = '#2c2f35'; c.fillRect(x0, H * 0.34, x1 - x0, vy - H * 0.34); c.fillStyle = '#fff6dd'; c.fillRect(vx - W * 0.05, H * 0.36, W * 0.1, H * 0.02); c.fillStyle = '#ffd400'; c.fillRect(x0 + 6, H * 0.4, x1 - x0 - 12, H * 0.07);
  c.fillStyle = '#fff3d0'; c.beginPath(); c.moveTo(W * 0.42, 0); c.lineTo(W * 0.58, 0); c.lineTo(W * 0.52, H * 0.33); c.lineTo(W * 0.48, H * 0.33); c.fill();
  c.strokeStyle = '#d8dde0'; c.lineWidth = 7; for (const [a, b] of [[W * 0.03, x0 + 4], [W * 0.97, x1 - 4]]) { c.beginPath(); c.moveTo(a, H * 0.72); c.lineTo(b, vy - H * 0.09); c.stroke(); }
} }, w, h, 0, y, z);

const STOCK: readonly string[] = ['izakaya', 'ramen', 'cafe', 'florist', 'books', 'bakery', 'pharmacy', 'shutter', 'garage'];
/** Nhà phố với tiệm riêng ở tầng trệt: nghề có sẵn trong bộ phố, hoặc một trong các tiệm của tower-shops. */
function house(k: StreetKit, o: Parameters<typeof zakkyo>[1] & { w: number; d: number; seed: number }, shop: ShopKind | Trade, name: string) {
  if (STOCK.includes(shop)) { zakkyo(k, { ...o, shop: shop as ShopKind, name }); return; }
  zakkyo(k, { ...o, shop: 'garage' }); k.at(0, 0, o.d / 2, 0, () => boutique(k, shop as Trade, name, o.w - 0.25, o.seed));
}
/** Phố nhỏ trước ga: tháp đứng ngay cuối phố, giữa hai dãy biển hiệu. */
export function sideStreet(k: StreetKit) {
  const W = STREET.x - STREET_HALF - 0.04, E = STREET.x + STREET_HALF + 0.04;
  type Shop = [z: number, w: number, floors: number, shop: ShopKind | Trade, name: string, seed: number, front: 'window' | 'balcony' | 'glass', signs: string[]];
  const west: Shop[] = [
    [214.4, 7.8, 5, 'izakaya', '居酒屋 とうきょう', 11, 'window', ['居酒屋', '焼き鳥', 'カラオケ', '写真館']],
    [206.2, 7.8, 6, 'ramen', 'ラーメン しば', 12, 'window', ['ラーメン', '英会話', '美容室', '歯医者']],
    [198.2, 7.6, 5, 'kissa', '喫茶 ポプラ', 13, 'glass', ['喫茶店', 'カレー', '本']],
    [190.2, 7.8, 5, 'florist', '花屋 はなみ', 14, 'balcony', ['花', '茶']],
    [182.3, 7.4, 4, 'tofu', 'とうふ しばや', 15, 'glass', ['とうふ', '薬']],
    [173.2, 9.8, 3, 'sento', 'しばの湯', 16, 'glass', ['ゆ', 'すし']],
  ];
  const east: Shop[] = [
    [231.6, 7.4, 4, 'izakaya', 'おでん 赤とんぼ', 21, 'window', ['おでん', '酒', 'そば']],
    [223.6, 7.8, 6, 'books', '本屋 つばめ', 22, 'glass', ['本', '不動産', '英会話', 'ホテル']],
    [215.4, 7.8, 5, 'tea', 'お茶 みどり園', 23, 'glass', ['お茶', 'うどん', '美容室']],
    [207.4, 7.4, 6, 'izakaya', 'やきとり 一番', 24, 'glass', ['やきとり', '居酒屋', '中華料理', 'カラオケ']],
    [199.4, 7.8, 5, 'taiyaki', 'たい焼き ふく', 25, 'balcony', ['たい焼き', '写真館']],
    [191.4, 7.4, 4, 'paper', '文房具 えんぴつ堂', 26, 'glass', ['文房具', 'すし']],
    [183.4, 7.8, 4, 'bakery', 'パン屋 むぎ', 27, 'balcony', ['パン', '茶', '本']],
    [173.8, 10.2, 3, 'izakaya', 'お好み焼き しば', 28, 'glass', ['お好み焼き', '酒']],
  ];
  const put = (list: Shop[], x: number, ry: number, side: -1 | 1) => { for (const [z, w, floors, shop, name, seed, front, signs] of list) k.at(x, KERB, z, ry, () => house(k, { w, d: 10, floors, seed, front, signs, side }, shop, name)); };
  put(west, W - 5, Math.PI / 2, 1); put(east, E + 5, -Math.PI / 2, -1);
  k.block(1.35, 7.4, W + 0.62, 190.2, 1); // xô hoa bày lấn ra vỉa hè: đi vòng chứ không xuyên qua
  k.at(W - 4.2, KERB - 0.12, 224, Math.PI / 2, () => konbiniShop(k)); k.box('#a9a59b', 1.2, 0.3, 11.4, W + 0.1, -0.12, 224);
  k.at(W - 14.5, 0, 226, Math.PI / 2, () => zakkyo(k, { w: 13, d: 10, floors: 8, seed: 31, front: 'balcony', signs: [], shop: 'shutter' }));
  k.at(W - 5, KERB, 234.6, Math.PI / 2, () => zakkyo(k, { w: 8.4, d: 10, floors: 5, seed: 33, shop: 'shutter', front: 'window', signs: ['歯医者', '薬'], side: -1 }));

  // Cuối phố: toà nhà văn phòng ôm cửa ga
  k.at(AXIS, KERB, STREET.z1 + 8.6, Math.PI, () => towerBlock(k, { w: 23, d: 13, floors: 9, seed: 6, wall: '#cbbfae', name: '芝公園ビル' }));
  k.box('#b5ada0', STREET_HALF * 2 + 2, 0.4, 4, AXIS, KERB - 0.4, STREET.z1 + 1.6);
  k.at(AXIS, KERB, STREET.z1 + 0.4, Math.PI, () => {
    for (const s of [-1, 1]) { k.box('#ded7c8', 0.32, 3.1, 2.9, s * 2.3, 0, -0.1); k.box('#8e98a0', 0.05, 0.9, 2.5, s * 2.1, 0.1, 0); k.block(0.36, 2.9, s * 2.3, -0.1, 3); }
    k.box('#cfc8b9', 5.4, 0.34, 3.5, 0, 3.1, -0.1); k.box('#1d242e', 5.3, 0.86, 0.16, 0, 3.12, 1.62); exitSign(k, 'A3', 5.1, 0.74, 3.55, 1.715);
    k.lit('#fff3d8', 3.6, 0.05, 0.3, 0, 3.03, 0.6); stairPicture(k, 4.28, 3.06, 1.56, -1.2); k.box('#e6b422', 3.9, 0.02, 0.6, 0, 0.005, 1.0);
    k.block(4.6, 1, 0, -1.1, 3); k.lamp(0, 2.8, 0.8, 4); k.pool(0, 1.6, 3.4, '#ffe2b0', 0.5);
  });
  // 駅名標 treo trên một cột, mặt quay về người vừa ra khỏi ga
  k.at(48.95, KERB, 224.6, 0, () => {
    k.cyl('#7d868d', 0.055, 0.07, 3.05, 0, 0, 0, 10); k.block(0.2, 0.2, 0, 0, 1.2); k.at(-1.06, 0, 0, 0.16, () => { k.box('#5f676e', 2.06, 0.98, 0.09, 0, 2.12, 0); stationBoard(k, 1.98, 0.9, 2.61, 0.055); stationBoard(k, 1.98, 0.9, 2.61, -0.055, Math.PI); k.lamp(0, 2.6, 0.4, 1.6); });
  });

  cables(k, [[48.72, 233.4], [48.72, 213.6], [48.72, 193.8], [48.72, 178.6]], { y: () => KERB, h: 8.6 });
  for (const z of [229, 217.6, 202.4, 187]) k.at(55.35, KERB, z, 0, () => streetLamp(k, 'post', '#4c5358'));
  k.at(W + 0.5, KERB, 230.6, Math.PI / 2, () => { vendingBox(k, '#d8432c', 'つめた〜い', 1); k.block(1.2, 0.9, 0, 0, 2); });
  k.at(W + 0.5, KERB, 229.3, Math.PI / 2, () => { vendingBox(k, '#2f6fb5', 'あたたか〜い', 2); k.block(1.2, 0.9, 0, 0, 2); });
  k.at(E - 0.5, KERB, 211.5, -Math.PI / 2, () => { vendingBox(k, '#5f8a4c', 'おちゃ', 3); k.block(1.2, 0.9, 0, 0, 2); });
  k.at(55.5, KERB, 206, -Math.PI / 2, () => menuBoard(k, '本日のおすすめ', false));
  k.at(E - 0.5, KERB, 227.4, 0, () => crates(k, 3, 1)); for (const [x, z] of [[E - 0.45, 195.2], [W + 0.45, 186.2], [W + 0.45, 178.3], [E - 0.45, 179.2]]) k.at(x, KERB, z, 0, () => pot(k, 1.15, '#f3a3ba'));
  for (const [x, z, a] of [[47.2, 208.9, 1.1], [47.2, 208.2, 1.2], [56.8, 186.6, -1.25]] as const) k.at(x, KERB, z, a, () => bicycle(k));
  k.at(AXIS - STREET.width / 4, 0, 170.2, 0, () => stopMark(k, 2.3));
  // Bảng chỉ đường xanh: tháp ở thẳng phía trước
  k.at(55.3, KERB, 221.4, 0, () => {
    k.cyl('#8a9299', 0.045, 0.05, 2.9, 0, 0, 0, 8); k.block(0.16, 0.16, 0, 0, 1.2);
    ([['東京タワー', 'Tokyo Tower', '↑'], ['増上寺', 'Zōjō-ji', '↰']] as const).forEach(([a, b, c], i) => {
      const y = 2.62 - i * 0.42; k.box('#2a5c4a', 1.36, 0.38, 0.05, 0.02, y - 0.19, 0.03);
      k.label({ key: `chi${a}`, res: 260, glow: 0.45, draw: (q, W2, H2) => { q.fillStyle = '#2a5c4a'; q.fillRect(0, 0, W2, H2); q.fillStyle = '#ffffff'; q.textBaseline = 'middle'; q.textAlign = 'left'; q.font = `800 ${H2 * 0.44}px ${FONT.body}`; q.fillText(a, W2 * 0.05, H2 * 0.37); q.font = `600 ${H2 * 0.22}px ${FONT.body}`; q.fillText(b, W2 * 0.05, H2 * 0.79); q.textAlign = 'right'; q.font = `800 ${H2 * 0.66}px ${FONT.body}`; q.fillText(c, W2 * 0.96, H2 * 0.52); } }, 1.32, 0.34, 0.02, y, 0.06);
    });
  });
}

/** Dãy nhà phía nam đại lộ, mặt tiền quay về cổng chùa và công viên. */
export function avenueRow(k: StreetKit, part: 'west' | 'east') {
  const z = AVENUE.z + AVENUE_HALF + 0.06, at = (x: number, fn: () => void) => k.at(x, KERB, z, Math.PI, fn);
  type Lot = [w: number, floors: number, shop: ShopKind | Trade, name: string, front: 'window' | 'balcony' | 'glass', signs: string[]];
  /** Dãy nhà liền nhau, từ x nhỏ tới x lớn. */
  const row = (x0: number, seed: number, lots: Lot[]) => { let x = x0; lots.forEach(([w, floors, shop, name, front, signs], i) => { at(x + w / 2, () => k.at(0, 0, -5, 0, () => house(k, { w: w - 0.12, d: 10, floors, seed: seed + i, front, signs, side: i % 2 ? 1 : -1 }, shop, name))); x += w; }); };
  if (part === 'west') {
    row(5.6, 141, [[7.4, 5, 'wagashi', '和菓子 まつば', 'glass', ['和菓子', '茶道']], [7.2, 6, 'cafe', 'カフェ しろ', 'balcony', ['カフェ', '英会話']], [7.8, 4, 'pharmacy', 'くすり みなと', 'glass', ['薬', '本']], [7.6, 7, 'sembei', 'せんべい やまだ', 'window', ['せんべい', 'ホテル']]]);
    at(-3.4, () => k.at(0, 0, -6.6, 0, () => towerBlock(k, { w: 17, d: 13, floors: 10, seed: 8, wall: '#c9c4ba', name: '大門ビル' })));
    at(-21.8, () => k.at(0, 0, -7.4, 0, () => brickApartment(k, { w: 17, d: 10, floors: 6, seed: 4, name: '芝ハイツ' })));
    row(-58, 151, [[7.4, 6, 'shutter', '本日休業', 'balcony', []], [7.4, 5, 'bakery', 'ベーカリー ほし', 'glass', ['パン', '花']], [8, 4, 'izakaya', 'そば処 やぶ', 'window', ['そば', '酒']], [4.2, 5, 'garage', '', 'window', []]]);
  } else {
    at(77.6, () => k.at(0, 0, -6.6, 0, () => towerBlock(k, { w: 18, d: 13, floors: 12, seed: 9, wall: '#b9bfc4', name: '芝パークビル' })));
    row(87.1, 161, [[7, 5, 'cafe', 'カフェ すみれ', 'glass', ['カフェ', '美容室']], [6.6, 7, 'ramen', '中華そば まる', 'window', ['中華そば', 'カラオケ']], [7, 4, 'florist', 'フラワー しば', 'balcony', ['花', '写真館']], [6.8, 6, 'books', '古本 ふみや', 'window', ['古本', '英会話']]]);
    k.block(26, 1.2, 100, z - 0.75, 1); // xô hoa, chồng sách, bàn ghế bày trước tiệm
    at(120.4, () => k.at(0, 0, -7, 0, () => zakkyo(k, { w: 9, d: 12, floors: 9, seed: 47, shop: 'garage', front: 'glass', signs: ['ホテル', 'カフェ', '茶'] })));
  }
}
/** Dãy nhà bên kia đường phía đông, mặt tiền nhìn ra bãi cỏ: chung cư có ban công, văn phòng, vài quán nhỏ sáng đèn. */
export function parkSide(k: StreetKit, half: 'south' | 'north') {
  const X = 130.6, at = (z: number, fn: () => void) => k.at(X, roadY(z) + 0.05, z, -Math.PI / 2, fn);
  const office = (z: number, w: number, floors: number, seed: number, wall: string, name: string) => at(z, () => k.at(0, 0, -6.6, 0, () => towerBlock(k, { w, d: 13, floors, seed, wall, name })));
  const flats = (z: number, floors: number, seed: number, brick: string, name: string) => at(z, () => k.at(0, 0, -6.3, 0, () => brickApartment(k, { w: 17, d: 10, floors, seed, brick, name })));
  const shop = (z: number, w: number, floors: number, kind: ShopKind | Trade, name: string, seed: number, front: 'window' | 'balcony' | 'glass', signs: string[]) => at(z, () => k.at(0, 0, -5, 0, () => house(k, { w, d: 10, floors, seed, front, signs, side: seed % 2 ? 1 : -1, collide: false }, kind, name)));
  if (half === 'south') {
    office(146.5, 17, 9, 12, '#c4bbad', '東ビル'); flats(128, 6, 13, '#a4654d', 'みどり荘'); shop(114.8, 8, 5, 'cafe', 'カフェ こもれび', 171, 'balcony', ['カフェ']); shop(106.4, 8, 4, 'wagashi', '甘味 さくら', 172, 'glass', ['甘味']); office(91.6, 19, 7, 14, '#cfc6b6', 'パークサイド'); flats(72.4, 7, 15, '#8f6a58', '芝テラス'); shop(59.4, 7.8, 6, 'bakery', 'パン こむぎ', 173, 'window', ['パン']);
  } else {
    office(43, 18, 10, 16, '#b7bdc2', '公園前ビル'); flats(22.4, 5, 17, '#b07a5a', 'サニーハイツ'); shop(9.4, 8, 5, 'izakaya', '酒処 つきみ', 174, 'glass', ['酒']); shop(1, 7.8, 6, 'paper', '画材 にじ', 175, 'balcony', ['画材']); office(-14.4, 18, 8, 18, '#c9bda9', '高台ビル'); flats(-34.6, 6, 19, '#9c5f4a', 'タワーハイム'); office(-55, 17, 9, 20, '#bfc4c2', '坂上ビル');
  }
}

/** Hai mẫu áp phích: tháp đêm và lễ hội hoa. */
const poster = (k: StreetKit, kind: 'thap' | 'hoa') => k.label({ key: `apphich-${kind}`, res: 260, glow: 0.55, draw: (c, W, H) => {
  const night = kind === 'thap', g = c.createLinearGradient(0, 0, 0, H); (night ? ['#152450', '#5a4a8c', '#f08a6a'] : ['#fbe3ea', '#f6c4d2', '#e98ba8']).forEach((q, i) => g.addColorStop(i / 2, q)); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = night ? '#ff8a3c' : '#ffffff'; const x = W * (night ? 0.62 : 0.5), b = H * 0.93, u = (H * (night ? 0.76 : 0.52)) / 333;
  c.beginPath(); c.moveTo(x - 46 * u, b); for (const [w, h] of [[27, 40], [14, 90], [11, 125]]) c.lineTo(x - w * u, b - h * u); c.lineTo(x - 3 * u, b - 250 * u); c.lineTo(x, b - 333 * u); c.lineTo(x + 3 * u, b - 250 * u); for (const [w, h] of [[11, 125], [14, 90], [27, 40]]) c.lineTo(x + w * u, b - h * u); c.lineTo(x + 46 * u, b); c.fill(); c.fillStyle = night ? '#c9706a' : '#ec9db5'; c.beginPath(); c.ellipse(x, b, 28 * u, 34 * u, 0, Math.PI, 0); c.fill();
  if (!night) for (let i = 0; i < 26; i++) { const a = i * 2.4, R = W * (0.24 + ((i * 0.31) % 1) * 0.34); c.fillStyle = ['#ffffff', '#f7a9be', '#fbd3de'][i % 3]; c.beginPath(); c.ellipse(W * 0.5 + Math.cos(a) * R, H * 0.5 + Math.sin(a) * R * 1.25, 9, 5.5, a, 0, 7); c.fill(); }
  c.fillStyle = night ? '#fff4df' : '#b3355c'; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (night) { c.font = `800 ${W * 0.15}px ${FONT.body}`; [...'東京の夜'].forEach((t, i) => c.fillText(t, W * 0.17, H * (0.13 + i * 0.125))); c.font = `700 ${W * 0.06}px ${FONT.body}`; c.fillText('展望台 23:00 まで', W * 0.5, H * 0.965); }
  else { c.font = `800 ${W * 0.155}px ${FONT.body}`; c.fillText('さくら祭り', W / 2, H * 0.13); c.font = `700 ${W * 0.08}px ${FONT.body}`; c.fillText('芝公園', W / 2, H * 0.24); }
} }, 0.78, 1.12, 0, 0.6, 0.032);
/** Hầm thang lối ra A4 trong công viên: tường bê tông hẹp, cuối hầm là cửa cuốn, quay lại là tháp lọt trong khe. */
export function subwayExit(k: StreetKit) {
  const { x0, x1, top, foot, end, depth } = PIT, w = x1 - x0, L = end - top, wall = '#b7b1a6', dark = '#a19a8e', cx = AXIS;
  for (const s of [-1, 1]) {
    const x = s < 0 ? x0 - 0.16 : x1 + 0.16;
    for (let i = 0; i < 5; i++) k.box(i % 2 ? wall : '#aea89c', 0.32, depth + 1.05, L / 5 - 0.015, x, -depth, top + (L * (i + 0.5)) / 5);
    k.box('#8f887c', 0.42, 0.1, L + 0.5, x, 1.04, top + L / 2 + 0.08); k.block(0.36, L + 0.1, x, top + L / 2, 1.1);
    // Tay vịn inox chạy theo bậc, dải đèn hắt dưới tay vịn
    const hx = s < 0 ? x0 + 0.1 : x1 - 0.1, a: [number, number, number] = [hx, 0.92, top + 0.1], b: [number, number, number] = [hx, -depth + 0.92, foot]; k.rod('#d5dadd', 0.028, a, b, 8); k.rod('#d5dadd', 0.028, b, [hx, -depth + 0.92, end - 0.3], 8);
    for (let i = 0; i <= 4; i++) { const z = top + 0.2 + i * 1.75; k.rod('#aab0b4', 0.014, [hx, -((z - top) / (foot - top)) * depth + 0.9, z], [s < 0 ? x0 : x1, -((z - top) / (foot - top)) * depth + 0.84, z], 5); }
    // Lỗ chốt ván khuôn của tường bê tông trần
    for (let i = 0; i < 11; i++) for (const y of [-2.7, -1.8, -0.9, 0, 0.72]) k.box('#9b958a', 0.012, 0.045, 0.045, s < 0 ? x0 + 0.004 : x1 - 0.004, y - 0.022, top + 0.62 + i * 1.04);
    for (const y of [-2.25, -0.45]) k.box('#a29b8f', 0.012, 0.018, L - 0.1, s < 0 ? x0 + 0.003 : x1 - 0.003, y, top + L / 2);
    for (const z of [foot - 3.4]) { const y = Math.min(0, -((z - top) / (foot - top)) * depth) + 2.05; k.box('#e9e4d6', 0.05, 0.2, 0.7, s < 0 ? x0 + 0.03 : x1 - 0.03, y, z); k.lit('#ffe7bd', 0.05, 0.14, 0.64, s < 0 ? x0 + 0.045 : x1 - 0.045, y + 0.03, z); k.lamp(s < 0 ? x0 + 0.1 : x1 - 0.1, y + 0.1, z, 1.7); }
  }
  // Áp phích trong khung sáng ở chiếu nghỉ
  ([[-1, 141.1, 'thap'], [-1, 140, 'hoa'], [1, 141.1, 'hoa'], [1, 140, 'thap']] as const).forEach(([s, z, kind]) => k.at(s < 0 ? x0 + 0.02 : x1 - 0.02, -depth + 0.95, z, (-s * Math.PI) / 2, () => { k.box('#3a3f46', 0.86, 1.2, 0.05); poster(k, kind); k.lamp(0, 0.6, 0.3, 1.5); }));
  k.box(wall, w + 0.64, depth + 1.05, 0.32, cx, -depth, end + 0.16); k.box('#8f887c', w + 0.9, 0.1, 0.42, cx, 1.04, end + 0.16); k.block(w + 0.6, 0.36, cx, end + 0.16, 1.1);
  for (let i = 0; i < 22; i++) { const t = (foot - top) / 22, z = top + t * i, y = pitY(z + t * 0.5); k.box(i % 2 ? '#c3bcae' : '#b9b2a4', w, 0.35, t + 0.02, cx, y - 0.35, z + t / 2); k.box('#e6b422', w - 0.3, 0.012, 0.05, cx, y + 0.002, z + 0.05); }
  k.box(dark, w, 0.3, end - foot + 0.1, cx, -depth - 0.3, (foot + end) / 2); k.box('#e6b422', w - 0.3, 0.02, 0.5, cx, -depth, foot + 0.4);
  // Cửa cuốn sáng đèn ở đáy
  k.at(cx, -depth, end - 0.01, Math.PI, () => {
    k.box('#3a3f46', 1.9, 2.5, 0.06, 0, 0, 0.02); for (let i = 0; i < 9; i++) k.box(i % 2 ? '#b4babd' : '#c3c8ca', 1.7, 0.255, 0.05, 0, 0.03 + i * 0.262, 0.05);
    exitSign(k, 'A4', 1.96, 0.36, 2.76, 0.07); k.label({ text: '夜間は A3 出口へ', bg: '#fbf7ec', fg: '#1b2230', font: 'body', glow: 0.5 }, 0.9, 0.2, 0, 1.6, 0.085); k.lamp(0, 2.7, 0.4, 2);
  });
  // Trụ báo cửa ga trên mặt đất
  k.at(x1 + 1.7, 0, top - 0.3, Math.PI, () => { k.box('#c9ccc8', 0.12, 2.9, 0.12, 0, 0, 0); k.box('#1d242e', 1.5, 0.42, 0.12, 0, 2.5, 0); exitSign(k, 'A4', 1.44, 0.36, 2.71, 0.066); exitSign(k, 'A4', 1.44, 0.36, 2.71, -0.066, Math.PI); k.block(0.24, 0.24, 0, 0, 1.4); k.lamp(0, 2.7, 0.3, 1.8); });
  k.pool(cx, top - 1.4, 2.6, '#ffe2b0', 0.4, 0.06);
}

/** Đồ lặt vặt dọc đại lộ và lề công viên. */
export function avenueProps(k: StreetKit) {
  k.at(70, KERB, 154.7, Math.PI, () => busStop(k, '芝公園'));
  for (const x of [-34, -22, 22, 62, 92]) k.at(x, KERB, 152.6, 0, () => planter(k, 2.2, 0.6, x % 4 ? '#f3a3ba' : '#e86a8a'));
}
