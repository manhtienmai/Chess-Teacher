import { noise2, smooth } from '../core/math';

/**
 * Bản đồ thị trấn. Trục -Z là hướng bắc (núi Phú Sĩ), +Z là hướng nam (nhà ga).
 * Mọi vị trí dùng chung giữa địa hình, va chạm và nhiệm vụ đều khai báo ở đây.
 */
export const SPAWN = { x: 0, z: 53 };
export const PLATEAU = 6.5;
export const POND = { x: 34, z: -4, rx: 13, rz: 16, level: -0.28 };
export const BRIDGE = { x0: 19.5, x1: 48.5, z: -4, half: 1.35, rise: 2.1 };
export const GARDEN = { x0: -43, x1: -27, z0: 13.5, z1: 25.5 };
export const SHRINE = { x: 0, z: -59 };
export const PADDIES = [
  { x0: -36, x1: -21, z0: 32.5, z1: 43.5 },
  { x0: -54, x1: -38, z0: 32.5, z1: 43.5 },
  { x0: -36, x1: -21, z0: 48.5, z1: 58 },
  { x0: -54, x1: -38, z0: 48.5, z1: 58 },
];
export const BAMBOO = { x: -38, z: -27, rx: 17, rz: 15 };

export interface Path { w: number; pts: [number, number][] }
export const PATHS: Path[] = [
  { w: 5.4, pts: [[0, 61], [0, -15.5]] },
  { w: 3, pts: [[-2, 9.5], [-47, 9.5]] },
  { w: 3, pts: [[2, 9.5], [9, 9], [15, 4], [20.5, -4]] },
  { w: 2.4, pts: [[-2, -9], [-14, -11], [-26, -19], [-34, -29], [-48, -32]] },
  { w: 2.8, pts: [[-2, 46], [-57, 46]] },
  { w: 3, pts: [[2, 46], [16, 45], [30, 39], [44, 37]] },
  { w: 2.6, pts: [[48, -4], [54, -3], [57, 5]] },
];

export interface Area { id: string; ja: string; kana: string; romaji: string; vi: string }
const AREAS: (Area & { hit: (x: number, z: number) => boolean })[] = [
  { id: 'shrine', ja: '神社', kana: 'じんじゃ', romaji: 'Jinja', vi: 'Đền Inari', hit: (x, z) => z < -40 && Math.abs(x) < 26 },
  { id: 'torii', ja: '鳥居の道', kana: 'とりいのみち', romaji: 'Torii no michi', vi: 'Đường cổng torii', hit: (x, z) => z < -13 && Math.abs(x) < 9 },
  { id: 'bamboo', ja: '竹林', kana: 'ちくりん', romaji: 'Chikurin', vi: 'Rừng tre', hit: (x, z) => x < -16 && z < -8 },
  { id: 'pond', ja: '鯉の池', kana: 'こいのいけ', romaji: 'Koi no ike', vi: 'Ao cá chép', hit: (x, z) => x > 15 && z < 16 },
  { id: 'home', ja: 'わたしの庭', kana: 'わたしのにわ', romaji: 'Watashi no niwa', vi: 'Nhà và vườn của bạn', hit: (x, z) => x < -20 && z < 28 },
  { id: 'fields', ja: '田んぼ', kana: 'たんぼ', romaji: 'Tanbo', vi: 'Ruộng lúa', hit: (x) => x < -17 },
  { id: 'park', ja: '桜公園', kana: 'さくらこうえん', romaji: 'Sakura kōen', vi: 'Công viên hoa anh đào', hit: (x, z) => x > 16 && z > 26 },
  { id: 'station', ja: '桜町駅', kana: 'さくらまちえき', romaji: 'Sakuramachi-eki', vi: 'Ga Sakuramachi', hit: (_x, z) => z > 49 },
  { id: 'street', ja: '桜通り', kana: 'さくらどおり', romaji: 'Sakura-dōri', vi: 'Phố Hoa Anh Đào', hit: () => true },
];
export const areaAt = (x: number, z: number): Area => AREAS.find((a) => a.hit(x, z))!;

/** <1 là bên trong mặt ao. */
export const pondDist = (x: number, z: number) =>
  Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz);

/** Độ cao mặt đất, không tính cầu và sân ga. */
export function height(x: number, z: number): number {
  const ax = Math.abs(x);
  let h = PLATEAU * smooth(-16, -40, z) * (1 - smooth(14.5, 27, ax));
  const e = Math.max(ax - 62, -z - 74, 0);
  if (e > 0) {
    let flat = 1 - smooth(48, 62, z); // chừa hành lang đường ray phía nam
    if (z < -60) flat *= 1 - 0.92 * smooth(26, 12, Math.abs(x - 20)); // thung lũng mở ra phía núi Phú Sĩ
    h += (1 - Math.exp(-e / 17)) * (11 + 9 * noise2(x * 0.045, z * 0.045)) * flat;
  }
  const p = pondDist(x, z);
  if (p < 1.15) h -= 1.5 * smooth(1.12, 0.72, p);
  return h;
}

/** Độ cao nơi chân nhân vật đứng: có tính cầu và sân ga. */
export function groundAt(x: number, z: number): number {
  if (onBridge(x, z)) {
    const t = (x - BRIDGE.x0) / (BRIDGE.x1 - BRIDGE.x0);
    return Math.max(0, Math.sin(t * Math.PI) * BRIDGE.rise) + 0.06;
  }
  if (z > 60 && Math.abs(x) < 14) return 0.7 * smooth(60, 61.4, z);
  // Bậc thềm trước điện thờ
  if (Math.abs(x) < 2.2 && z < -53 && z > -56) return height(x, z) + 0.5 * smooth(-53.1, -54.3, z);
  return height(x, z);
}

export const onBridge = (x: number, z: number) =>
  x > BRIDGE.x0 && x < BRIDGE.x1 && Math.abs(z - BRIDGE.z) <= BRIDGE.half + 0.02;

function segDist(px: number, pz: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.min(1, Math.max(0, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}

/** Khoảng cách tới mép đường gần nhất (âm nếu đang ở trên đường). */
export function pathDist(x: number, z: number): number {
  let best = Infinity;
  for (const p of PATHS)
    for (let i = 1; i < p.pts.length; i++)
      best = Math.min(best, segDist(x, z, p.pts[i - 1], p.pts[i]) - p.w / 2);
  return best;
}

export const inRect = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number, pad = 0) =>
  x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;
