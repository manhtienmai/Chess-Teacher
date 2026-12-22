import { clamp, lerp, noise2, smooth } from '../../core/math';
import { pathDist as distTo, type Path } from '../nature';
import type { Area } from '../region';
import { pagodaFloor } from '../landmarks/pagoda';

/**
 * Bản đồ chùa Sakura. Đi về -Z là lên núi: ga → suối → quầy hàng → cổng → sân → chính điện → thềm đá → tháp → đài ngắm.
 * Từ đài ngắm người chơi quay lại nhìn về +Z: tháp, rừng hoa, thị trấn dưới thung lũng và núi Phú Sĩ.
 */
/** Cao độ sân chùa, sân tháp, sàn đài ngắm và đáy thung lũng. */
export const COURT = 1.5, TERRACE = 37.5, DECK = 50.6, VALLEY = -15;
export const SPAWN = { x: 0.6, z: 76 };
export const PLATFORM = { x0: -12, x1: 12, z0: 81.4, z1: 86.4, y: 0.9, rail: 89.4 };
export const STREAM = { bridge: { z0: 72.6, z1: 63.4, half: 2.1, rise: 0.75 }, half: 2.6, level: -0.75 };
/** Bảng gỗ chỉ đường ở quảng trường ga. */
export const MAPBOARD = { x: 7.2, z: 74.2, ry: -0.62 };
export const STEPS = { half: 3.6, z0: 13.2, z1: 9.6 };
export const HALL = { x: 0, z: -48 };
export const BELL = { x: -17.5, z: -17 };
export const BURNER = { x: 0, z: -21 };
export const GARDEN = { x: 25.4, z: -47, w: 16, d: 8 };
export const HERO = { x: 21.6, z: -37.4 };
export const PAGODA = { x: -40, z: -163 };
/** Thềm đá chính: bốn nhịp dốc 26°, ba chiếu nghỉ. */
export const STAIR = { x: -40, z0: -66, z1: -150, half: 1.5, flight: 18, rest: 4 };
/** Tâm ba chiếu nghỉ. */
export const RESTS = [0, 1, 2].map((i) => STAIR.z0 - (i + 1) * STAIR.flight - (i + 0.5) * STAIR.rest);
export const SKYSTAIR = { x: -23, z0: -164, z1: -194, half: 1.1 };
export const YARD = { x0: -54, x1: -20.6, z0: -175, z1: -150 };
/** Tường đá giữ triền đất bên trái bậc lên đài ngắm; phía ngoài là sân tháp phẳng. */
export const BANK = { x: -26.4, z0: -181, z1: -164.6, share: 0.66 };
export const PLATE = { x0: -42, x1: -21.4, z0: -203, z1: -194, tier: [-197.6, -200.2], step: 0.4 };
export const POND = { x: -26, z: -47, r: 11, level: COURT - 0.34 };
export const MOON = { x0: -31.6, x1: -22.6, z: -61.4, half: 0.95, rise: 1.35 };

/** Tim suối. */
export const streamZ = (x: number) => 68 + 2.2 * Math.sin(x * 0.045) - 1.4 * Math.sin(x * 0.021 + 0.4) + 1.4 * Math.sin(0.4);

/** Khoảng cách tới bờ ao, mét; âm là dưới nước. Gồm cả con lạch dưới cầu. */
export function pondEdge(x: number, z: number): number {
  const dx = x - POND.x, dz = z - POND.z, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz);
  const R = POND.r * (1 + 0.1 * Math.sin(a * 2 + 0.6) + 0.075 * Math.sin(a * 3 + 2.4) + 0.03 * Math.sin(a * 5));
  const t = clamp((-54 - z) / 13, 0, 1), inlet = Math.hypot(x + 27, z + 54 + 13 * t) - (1.75 - t * 0.5);
  return Math.min(r - R, inlet);
}

/** Độ cao thềm đá so với sân, theo quãng đường `s` đi vào núi. */
const climb = (s: number) => [0, 1, 2, 3].reduce((h, i) => h + 0.5 * clamp(s - i * (STAIR.flight + STAIR.rest), 0, STAIR.flight), 0);
export const stairHeight = (z: number) => COURT + climb(STAIR.z0 - z);
export const skyStairHeight = (z: number) => {
  const s = SKYSTAIR.z0 - z, run = 13.5, k = (DECK - 0.02 - TERRACE) / (run * 2);
  return TERRACE + k * (clamp(s, 0, run) + clamp(s - run - 3, 0, run));
};

/** Đỉnh bức tường đá giữ đất, dốc dần theo bậc lên đài ngắm. */
export const wallTop = (z: number) => TERRACE + (skyStairHeight(z) - TERRACE) * BANK.share;

const box = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => Math.max(r.x0 - x, x - r.x1, r.z0 - z, z - r.z1);

/** Sườn núi: thoải lên tháp, thêm một bậc tới đài ngắm, rồi hạ dần phía sau để ngọn tháp nổi trên nền trời. */
function hill(x: number, z: number) {
  const s = STAIR.z0 - z - 50 * smooth(-19, 16, x) - 34 * smooth(-62, -118, x);
  if (s <= 0) return 0;
  const t = clamp(s / 84, 0, 1), up = 36 * lerp(t, smooth(0, 1, t), 0.45);
  return up + 8.6 * smooth(108, 122, s) + 4 * smooth(122, 137, s) - 26 * smooth(142, 270, s) + (noise2(x * 0.06 + 9, z * 0.06) - 0.5) * 4 * smooth(4, 30, s);
}

/** Độ cao mặt đất, không tính bậc thềm, cầu, sàn gỗ. */
export function height(x: number, z: number): number {
  const ax = Math.abs(x), soft = lerp(0.3, 5, smooth(33, 46, ax));
  let h = COURT * smooth(9.7 + soft, 9.7 - soft, z) + hill(x, z);
  // Hai triền đồi ôm lấy sân chùa, mở ra ở phía nhà ga
  const e = Math.max(x - 43, -57 - x, 0);
  if (e > 0) h = Math.max(h, h * 0.5 + (1 - Math.exp(-e / 20)) * (15 + 9 * noise2(x * 0.03 + 4, z * 0.03)) * (1 - smooth(8, 52, z)));
  if (z > 96) h = lerp(0, VALLEY, smooth(96, 176, z)) + (noise2(x * 0.02, z * 0.02) - 0.5) * 2 * smooth(100, 150, z);
  // Suối
  const w = Math.abs(z - streamZ(x));
  if (w < 5) h -= 1.75 * smooth(4.1, 1.9, w) * (1 - smooth(120, 170, ax));
  h = lerp(TERRACE, h, smooth(0.6, 5.5, box(YARD, x, z)));
  // Thềm đá và ba chiếu nghỉ: cắt sau sân tháp, nếu không mặt sân sẽ vùi mất mấy bậc cuối
  if (z < STAIR.z0 + 2 && z > STAIR.z1) {
    const d = Math.abs(x - STAIR.x), y = stairHeight(z);
    h = lerp(y, h, smooth(2.3, lerp(7.5, 4.6, smooth(STAIR.z1 + 9, STAIR.z1 + 3, z)), d));
    for (const r of RESTS) h = lerp(stairHeight(r), h, smooth(0.2, 3, box({ x0: STAIR.x - 5.4, x1: STAIR.x + 5.4, z0: r - 1.9, z1: r + 1.9 }, x, z)));
  }
  if (z < SKYSTAIR.z0 + 1 && z > SKYSTAIR.z1 - 2) {
    const y = skyStairHeight(z), d = x - SKYSTAIR.x;
    if (d < 0 && z > BANK.z0) h = x < BANK.x + 0.42 ? h : lerp(y - 0.12, Math.max(h, wallTop(z)), smooth(-1.4, BANK.x - SKYSTAIR.x, d));
    else h = lerp(y - 0.12, h, smooth(1.4, 5, Math.abs(d)));
  }
  h = Math.min(h, lerp(DECK - 0.75, 99, smooth(0, 6, box({ x0: PLATE.x0, x1: PLATE.x1, z0: PLATE.z0 - 2, z1: PLATE.z1 + 5 }, x, z))));
  const p = pondEdge(x, z);
  if (p < 1.2) h = Math.min(h, lerp(COURT, h, smooth(0.2, 1.2, p)) - 1.35 * smooth(0.45, -1.8, p));
  return h;
}

export const onBridge = (x: number, z: number) => Math.abs(x) < STREAM.bridge.half + 0.05 && z < STREAM.bridge.z0 && z > STREAM.bridge.z1;
export const onMoon = (x: number, z: number) => x > MOON.x0 && x < MOON.x1 && Math.abs(z - MOON.z) < MOON.half + 0.05;
export const bridgeY = (z: number) => { const b = STREAM.bridge; return 0.1 + Math.sin(clamp((b.z0 - z) / (b.z0 - b.z1), 0, 1) * Math.PI) * b.rise; };
export const moonY = (x: number) => COURT + 0.1 + Math.sin(clamp((x - MOON.x0) / (MOON.x1 - MOON.x0), 0, 1) * Math.PI) * MOON.rise;

/** Độ cao của các mặt sàn phụ do vùng này tự dựng. */
export function deckAt(x: number, z: number): number {
  if (onBridge(x, z)) return bridgeY(z);
  if (onMoon(x, z)) return moonY(x);
  if (z > PLATFORM.z0 && z < PLATFORM.z1 && x > PLATFORM.x0 && x < PLATFORM.x1) return PLATFORM.y;
  if (z > PLATFORM.z0 - 1.6 && z <= PLATFORM.z0 && Math.abs(x) < 3.25) return PLATFORM.y * clamp((z - PLATFORM.z0 + 1.6) / 1.6, 0, 1); // chỉ có bậc ở giữa, hai bên là lan can
  if (Math.abs(x) < STEPS.half && z < STEPS.z0 && z > STEPS.z1) return COURT * (Math.floor(((STEPS.z0 - z) / (STEPS.z0 - STEPS.z1)) * 10) + 1) / 10;
  if (x > PLATE.x0 && x < PLATE.x1 && z > PLATE.z0 && z < PLATE.z1) return DECK + PLATE.step * PLATE.tier.filter((t) => z < t).length;
  const h = pagodaFloor(x - PAGODA.x, z - PAGODA.z);
  return h > 0 ? TERRACE + h : -Infinity;
}

/** Khoảng cách tới bệ tháp (kể cả bậc lên), âm khi ở trong. */
export const pagodaPad = (x: number, z: number) => { const a = Math.abs(x - PAGODA.x), b = Math.abs(z - PAGODA.z), m = Math.max(a, b); return Math.min(m - 4.3, Math.max(Math.min(a, b) - 1.1, m - 5.8)); };

// ——— Lối đi ———
export const PATHS: Path[] = [
  { w: 4, pts: [[0, -4.6], [0, -34.6]] },
  { w: 2.6, pts: [[-1.6, -30], [-9, -30.4], [-18, -32], [-30, -32.6], [-37.6, -36], [-40.4, -46], [-40, -60.4]] },
  { w: 2.2, pts: [[-13, -31], [-13.4, -44], [-14, -56], [-18.5, -60.6], [-23.4, -61.4]] },
  { w: 2.2, pts: [[-30.8, -61.4], [-35, -62], [-38, -63]] },
  { w: 2.4, pts: [[1.6, -30], [9, -30.6], [13.4, -36], [14.4, -44], [14.6, -50], [15.4, -52.2]] },
  { w: 2, pts: [[1.8, -9.6], [9.4, -9.8]] },
  { w: 2, pts: [[-1.8, -17], [-13.8, -17]] },
  { w: 2.2, pts: [[1.8, -17], [12, -18], [21, -17.6]] },
  { w: 3, pts: [[-40, -150.4], [-40, -156.8]] },
  { w: 1.7, pts: [[-40, -156.3], [-46.6, -156.4], [-46.6, -169.6], [-33.4, -169.6], [-33.4, -156.4], [-40, -156.3]] },
  { w: 2, pts: [[-38.6, -152.6], [-31, -153.6], [-25, -157.6], [-23, -163.6]] },
];
/** Sân lát trước thềm đá: khởi điểm của cuộc leo. */
export const FORECOURT: Path = { w: 6.4, pts: [[STAIR.x, -60.2], [STAIR.x, STAIR.z0 - 0.1]] };
PATHS.push(FORECOURT);
export const pathDist = (x: number, z: number) => distTo(PATHS, x, z);

type Shape = { x0: number; x1: number; z0: number; z1: number } | { a: [number, number]; b: [number, number]; r: number };
/** Nơi người chơi được đặt chân. Bước ra ngoài thì trượt dọc theo mép gần nhất. */
const WALK: Shape[] = [
  { x0: -11.4, x1: 11.4, z0: 79.6, z1: 85.9 }, { x0: -20, x1: 20, z0: 73, z1: 80 },
  { x0: -1.8, x1: 1.8, z0: 62, z1: 74 }, { x0: -11.5, x1: 11.5, z0: 14, z1: 62.8 }, { x0: -3.3, x1: 3.3, z0: 7, z1: 15 },
  { x0: -13, x1: 13, z0: 1.4, z1: 8.4 }, { x0: -4, x1: 4, z0: -5, z1: 5 }, { x0: -30.4, x1: 30.4, z0: -31.4, z1: -1.6 },
  { x0: -14.4, x1: 15.6, z0: -61, z1: -30 }, { x0: 14, x1: 33.4, z0: -53, z1: -51.3 }, { x0: 15.4, x1: 30.4, z0: -40.8, z1: -31 }, { x0: -39.4, x1: -13, z0: -34.6, z1: -29 },
  { a: [-37.6, -34.6], b: [-40.6, -46], r: 1.6 }, { a: [-40.6, -46], b: [-40, -65], r: 1.6 }, { a: [-14, -58], b: [-22, -61.4], r: 1.3 }, { x0: -32.6, x1: -21.6, z0: -62.1, z1: -60.7 }, { a: [-32, -61.4], b: [-40, -63], r: 1.3 },
  { x0: STAIR.x - 1.45, x1: STAIR.x + 1.45, z0: -151, z1: -62 }, { x0: STAIR.x - 2.9, x1: STAIR.x + 2.9, z0: -65.4, z1: -60.4 }, ...RESTS.map((r) => ({ x0: STAIR.x - 4.6, x1: STAIR.x + 4.6, z0: r - 1.75, z1: r + 1.75 })),
  { x0: YARD.x0 + 1, x1: YARD.x1 - 1.2, z0: -164.2, z1: YARD.z1 - 1 }, { x0: YARD.x0 + 1, x1: BANK.x - 0.7, z0: YARD.z0 + 1.2, z1: -160 },
  { x0: SKYSTAIR.x - 1, x1: SKYSTAIR.x + 1, z0: -195, z1: -163 }, { x0: PLATE.x0 + 0.5, x1: PLATE.x1 - 0.5, z0: PLATE.z0 + 0.6, z1: PLATE.z1 - 0.45 },
];
/** Đẩy một điểm về vùng đi được; trả về khoảng đã đẩy. */
export function keepIn(p: { x: number; z: number }): number {
  let bx = p.x, bz = p.z, bd = Infinity;
  for (const s of WALK) {
    let x: number, z: number;
    if ('r' in s) {
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], t = clamp(((p.x - s.a[0]) * dx + (p.z - s.a[1]) * dz) / (dx * dx + dz * dz), 0, 1), cx = s.a[0] + dx * t, cz = s.a[1] + dz * t, d = Math.hypot(p.x - cx, p.z - cz), k = d > s.r ? s.r / d : 1;
      x = cx + (p.x - cx) * k; z = cz + (p.z - cz) * k;
    } else { x = clamp(p.x, s.x0, s.x1); z = clamp(p.z, s.z0, s.z1); }
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) { bd = d; bx = x; bz = z; }
    if (d === 0) return 0;
  }
  p.x = bx; p.z = bz;
  return bd;
}
/** Khoảng cách tới vùng đi được (0 khi ở trong). */
export const walkDist = (x: number, z: number) => keepIn({ x, z });

const AREAS: (Area & { hit: (x: number, z: number) => boolean })[] = [
  { id: 'tou', ja: '五重塔', kana: 'ごじゅうのとう', romaji: 'Gojū-no-tō', vi: 'Tháp năm tầng', hit: (_x, z) => z < -150 },
  { id: 'ishidan', ja: '桜の石段', kana: 'さくらのいしだん', romaji: 'Sakura no ishidan', vi: 'Thềm đá hoa anh đào', hit: (x, z) => z < -63.5 && x < -30 },
  { id: 'hanaikada', ja: '花筏の池', kana: 'はないかだのいけ', romaji: 'Hanaikada no ike', vi: 'Ao bè hoa', hit: (x, z) => x < -11.5 && z < -28.5 },
  { id: 'sekitei', ja: '石庭', kana: 'せきてい', romaji: 'Sekitei', vi: 'Vườn đá', hit: (x, z) => x > 12.5 && z < -38 },
  { id: 'keidai', ja: '境内', kana: 'けいだい', romaji: 'Keidai', vi: 'Sân chùa', hit: (_x, z) => z < 3 },
  { id: 'sando', ja: '参道', kana: 'さんどう', romaji: 'Sandō', vi: 'Đường vào chùa', hit: () => true },
];
export const areaAt = (x: number, z: number): Area => AREAS.find((a) => a.hit(x, z))!;
