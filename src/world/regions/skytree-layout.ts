import type { Area } from '../region';

/*
 * Bản đồ vùng Asakusa – Sumida – Skytree. -Z là hướng đông (về phía tháp), -X là hướng bắc.
 *
 *   z = +100  cửa tàu điện ngầm, phố Kaminarimon-dōri (x 78..100) và đường xe (x 101..111)
 *   z = +64   cổng Kaminarimon (x 74) → phố Nakamise chạy về phía bắc → cổng Hōzōmon (x -32) → chánh điện (x -98)
 *   x = +20   trục ngắm: hồ vườn Denbōin – ngã tư Nakamise – bờ sông – chân tháp Skytree (20, -560)
 *   z = 0     dải hoa công viên Sumida, thềm sông thấp hơn 1,7 m, bến thuyền (x 34)
 *   z -12..-125 sông Sumida; cầu Azumabashi (x 106); cầu đường sắt (x -124); cầu Komagata (x 330)
 *   z < -133  bờ đông, phố nhỏ dẫn tới chân tháp
 */
type XZ = [number, number];
export interface Rect { x0: number; x1: number; z0: number; z1: number }

export const TOWER = { x: 20, z: -560 };
export const WATER_Y = -3.2, TERRACE_Y = -1.7;
/** Hai mép nước, và nửa chiều dài đoạn sông tự dựng (xa hơn nữa là sông vẽ của thành phố). */
export const RIVER = { z0: -125, z1: -12, reach: 700 };
/** Mép tường chắn giữa công viên và thềm sông, bờ tây và bờ đông. */
export const WALL = { west: -4.9, east: -132.1 };
export const BRIDGE = { x: 106, half: 10, z0: -147, z1: 10, crown: 3, walk: [96.5, 100.2] as XZ };
export const RAIL_BRIDGE = { x: -124, deck: 3.9 };
export const KAMI = { x: 74, z: 64 }, HOZO = { x: -32, z: 64 }, HALL = { x: -99, z: 64 };
export const PAGODA = { x: -41, z: 103, s: 2.1 };
/** Cây anh đào rủ giữa phố Kaminarimon-dōri. */
export const SHIDARE = { x: 82.6, z: 37 };
/** Phố Nakamise: trục z, nửa bề rộng lòng phố, hai đoạn chừa ngã tư. */
export const LANE = { z: 64, half: 4.1, runs: [[-12.4, 15.2], [24.8, 66.2]] as XZ[], bay: 4.6 };
export const CROSS = { x: 20, half: 4.4 };
export const GARDEN: Rect = { x0: -16, x1: 54, z0: 81, z1: 142 };
export const POND = { x: 15, z: 108, rx: 25, rz: 17, y: -0.42 };
/** Chỗ đứng ngắm tháp soi bóng ở mép nam của hồ, thẳng trục với tháp. */
export const SAKASA = { x: 20 };
export const PIER: Rect = { x0: 25, x1: 43, z0: -17.6, z1: -12 };
export const PIER_Y = -2.35;
/** Ba bậc xuống bến phao, chỗ duy nhất hở trên lan can thềm sông. */
export const PIER_STEPS = { x: 34, half: 1.7, z: -12.05, run: 1.2, n: 3 };
/** Nhà ngọn lửa vàng: đứng bên kia đường xe để không che tháp khi đi trên cầu. */
export const FLAME = { x: 138, z: -178, s: 1.14 };
/** Bể nước nông ở cánh bắc quảng trường tháp, soi bóng chân tháp. */
export const BASIN: Rect = { x0: -38, x1: -12, z0: -525, z1: -508 };
export const BASIN_Y = 0.24;
/** Bậc xuống thềm sông: chiếu nghỉ ở `top`, đi xuống theo `dir` dọc trục x. */
export const STAIRS = [{ top: 47, dir: 1 }, { top: -66, dir: -1 }] as const;
export const STAIR_RUN = 4.4, STAIR_W = 2.3, LANDING = 2.6;

/** Mặt cầu Azumabashi cong nhẹ, cao nhất ở giữa sông. */
export const deckY = (z: number) => { const t = (z - (BRIDGE.z0 + BRIDGE.z1) / 2) / ((BRIDGE.z1 - BRIDGE.z0) / 2); return Math.abs(t) >= 1 ? 0 : BRIDGE.crown * (1 - t * t); };
export const onBridge = (x: number, z: number) => Math.abs(x - BRIDGE.x) <= BRIDGE.half && z > BRIDGE.z0 && z < BRIDGE.z1;
/** Đường xe thấp hơn vỉa hè một bậc. */
export const ROAD_X: XZ = [101, 111];
export const pondDist = (x: number, z: number) => Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) * (1 + 0.07 * Math.sin(Math.atan2(z - POND.z, x - POND.x) * 3 + 0.8) + 0.045 * Math.sin(Math.atan2(z - POND.z, x - POND.x) * 5));

/** Mép quảng trường lát đá quanh tháp (tam giác bo góc, cùng công thức với mô hình tháp). */
export function plazaEdge(x: number, z: number): number {
  const dx = x - TOWER.x, dz = z - TOWER.z, third = (Math.PI * 2) / 3, a = Math.atan2(dx, dz), phi = ((((a + Math.PI / 3) % third) + third) % third) - Math.PI / 3;
  return Math.hypot(dx, dz) - Math.min(44 / Math.cos(phi), 60);
}
export const PLAZA_Y = -0.2;

function stairY(x: number): number | null {
  for (const s of STAIRS) {
    const u = (x - s.top) * s.dir;
    if (u >= -LANDING && u <= 0) return 0;
    if (u > 0 && u <= STAIR_RUN) return TERRACE_Y * Math.min(1, Math.ceil((u / STAIR_RUN) * 10) / 10);
  }
  return null;
}
/** Độ cao mặt đất, chưa kể sàn cổng và điện. */
export function height(x: number, z: number): number {
  if (z < -400) return plazaEdge(x, z) < 0 ? 0.05 : PLAZA_Y;
  if (onBridge(x, z)) return deckY(z) + (x > ROAD_X[0] && x < ROAD_X[1] ? -0.12 : 0);
  if (z > WALL.west) {
    if (x > ROAD_X[0] && x < ROAD_X[1] && z > BRIDGE.z1) return -0.12;
    const p = pondDist(x, z);
    return p < 1.02 ? Math.max(-1.3, -(1.02 - p) * 6) : 0;
  }
  if (z > RIVER.z1) return (z > WALL.west - STAIR_W ? stairY(x) : null) ?? TERRACE_Y;
  if (x > PIER.x0 && x < PIER.x1 && z > PIER.z0) {
    const u = (PIER_STEPS.z - z) / PIER_STEPS.run;
    return Math.abs(x - PIER_STEPS.x) > PIER_STEPS.half || u >= 1 ? PIER_Y : TERRACE_Y + ((PIER_Y - TERRACE_Y) * Math.ceil(Math.max(0.01, u) * PIER_STEPS.n)) / (PIER_STEPS.n + 1);
  }
  if (z > RIVER.z0) return WATER_Y - 1.4;
  return z > WALL.east ? TERRACE_Y : 0;
}

// ——— Vùng được đi: hợp của các hình chữ nhật (tính cho tâm người chơi) ———
const WALK: Rect[] = [
  { x0: 77.6, x1: 99.9, z0: 5, z1: 103 }, { x0: 69, x1: 79, z0: 57.4, z1: 70.6 }, { x0: -28, x1: 80, z0: 60.3, z1: 67.7 },
  { x0: CROSS.x - 3.9, x1: CROSS.x + 3.9, z0: 13, z1: 62 }, { x0: CROSS.x - 3.9, x1: CROSS.x + 3.9, z0: 66, z1: 84 },
  { x0: -27.5, x1: -13.2, z0: 50, z1: 78 }, { x0: -27, x1: -14.4, z0: 13, z1: 52 }, { x0: -78, x1: -26, z0: 44, z1: 88 },
  // Bậc thềm rộng và hiên chánh điện
  { x0: -83, x1: -74, z0: 55.9, z1: 72.1 }, { x0: -89.4, x1: -81.5, z0: 46.8, z1: 81.2 },
  // Sân lát đá quanh chân tháp năm tầng
  { x0: PAGODA.x - 15, x1: PAGODA.x + 13.4, z0: 86, z1: PAGODA.z + 14.4 },
  { x0: GARDEN.x0 + 1.2, x1: GARDEN.x1 - 1.2, z0: GARDEN.z0 + 1, z1: GARDEN.z1 - 1.6 },
  { x0: -112, x1: 100.2, z0: -4.5, z1: 21.4 },
  { x0: -112, x1: 91.5, z0: -11.45, z1: -5.35 }, { x0: PIER.x0 + 0.5, x1: PIER.x1 - 0.5, z0: PIER.z0 + 0.5, z1: -10.5 },
  ...STAIRS.map(({ top, dir }) => ({ x0: Math.min(top - dir * 0.4, top - dir * (LANDING - 0.4)), x1: Math.max(top - dir * 0.4, top - dir * (LANDING - 0.4)), z0: -7, z1: -4 })),
  { x0: BRIDGE.walk[0], x1: BRIDGE.walk[1], z0: -140, z1: 14 },
  { x0: 36, x1: 100.2, z0: -146.6, z1: -132.8 }, { x0: 84, x1: 100.2, z0: -151.6, z1: -145 }, { x0: 43.2, x1: 56.8, z0: -172, z1: -145 },
  { x0: TOWER.x - 58, x1: TOWER.x + 58, z0: TOWER.z + 14, z1: TOWER.z + 60.5 }, { x0: TOWER.x - 23.4, x1: TOWER.x + 23.4, z0: TOWER.z + 58, z1: TOWER.z + 102 },
];
const inside = (x: number, z: number) => {
  for (const r of WALK) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return pondDist(x, z) > 1.075;
  return false;
};
/** Giữ người chơi trong vùng đi được, trượt dọc mép thay vì đứng khựng. */
export function keepIn(from: { x: number; z: number }, to: { x: number; z: number }) {
  if (inside(to.x, to.z)) return;
  if (inside(to.x, from.z)) { to.z = from.z; return; }
  if (inside(from.x, to.z)) { to.x = from.x; return; }
  // Bờ hồ cong: đẩy ra theo hướng tâm
  const p = pondDist(to.x, to.z);
  if (p < 1.08 && p > 0.6) { const k = 1.085 / p, x = POND.x + (to.x - POND.x) * k, z = POND.z + (to.z - POND.z) * k; if (inside(x, z)) { to.x = x; to.z = z; return; } }
  to.x = from.x; to.z = from.z;
}

// ——— Tên khu vực ———
const A = (id: string, ja: string, kana: string, romaji: string, vi: string): Area => ({ id, ja, kana, romaji, vi });
export const AREAS = {
  nakamise: A('nakamise', '仲見世', 'なかみせ', 'Nakamise', 'Cổng Sấm và phố Nakamise'),
  sensoji: A('sensoji', '浅草寺', 'せんそうじ', 'Sensō-ji', 'Chùa Sensō-ji và vườn Denbōin'),
  park: A('park', '隅田公園', 'すみだこうえん', 'Sumida Kōen', 'Công viên bờ sông Sumida'),
  azuma: A('azuma', '吾妻橋', 'あづまばし', 'Azumabashi', 'Cầu Azuma và bờ đông'),
  tree: A('tree', 'スカイツリー', 'スカイツリー', 'Sukaitsurī', 'Dưới chân tháp Skytree'),
  deck: A('deck', '天望デッキ', 'てんぼうデッキ', 'Tenbō Dekki', 'Đài ngắm cảnh trên cao'),
};
export function areaAt(x: number, z: number, level: number): Area {
  if (level) return AREAS.deck;
  if (z < -400) return AREAS.tree;
  if (z < -13 && x > PIER.x1 || z < -20 || (x > BRIDGE.walk[0] && z < 8)) return AREAS.azuma;
  if (z < 40) return AREAS.park;
  return x < -13.5 || z > 80 && x < 60 ? AREAS.sensoji : AREAS.nakamise;
}
