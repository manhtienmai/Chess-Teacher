import { noise2, smooth } from '../../core/math';
import { inRect, pathDist as distTo, type Path } from '../nature';
import type { Area } from '../region';

/**
 * Bản đồ vùng Tháp Tokyo. -Z là hướng bắc, đúng với các tấm biển trên đài quan sát.
 * Ga và phố nhỏ ở phía nam, chùa Zōjō-ji và công viên Shiba ở giữa, tháp trên nền đất cao phía bắc.
 */
/** Nền đất dưới chân tháp cao hơn sân chùa bao nhiêu mét. */
export const RISE = 2.4;
/** Tim phố, bãi cỏ và chân tháp thẳng hàng nhau: đi tới đâu cũng thấy tháp ở cuối trục. */
export const AXIS = 52;
export const TOWER_AT = { x: AXIS, y: RISE + 0.15, z: -150 };

export const AVENUE = { z: 160, x0: -45.6, x1: 111.6, width: 9, walk: 3.4 };
export const NORTH = { z: -68, x0: -45.6, x1: 111.6 };
export const WEST = { x: -52, z0: -61.6, z1: 151.9 };
export const EAST = { x: 118, z0: -61.6, z1: 151.9 };
/** Nửa bề ngang đường 6,4 m kể cả vỉa hè 3 m. */
export const ROAD_HALF = 6.38;
export const AVENUE_HALF = AVENUE.width / 2 + 0.18 + AVENUE.walk;
export const STREET = { x: AXIS, z0: 168.08, z1: 236, width: 5.6, walk: 2.7 };
export const STREET_HALF = STREET.width / 2 + 0.18 + STREET.walk;

export const GATE = { x: 0, z: 140 };
export const HALL = { x: 0, z: 46, h: 25 };
/** Tường bao sân chùa. */
export const PRECINCT = { x0: -44.6, x1: 33.6, z0: -40, z1: 147 };
/** Phần sân rải sỏi của chùa; hai bên hông và sau chính điện là vườn cỏ. */
export const inCourt = (x: number, z: number) => x < PRECINCT.x1 && z < 152 && z > (Math.abs(x) < 25.5 ? 26 : 63);
/** Lối thoát ngầm A4: hầm thang hẹp, từ đáy nhìn lên thấy tháp lọt đúng khe tường. */
export const PIT = { x0: 50.85, x1: 53.15, top: 131.8, foot: 139.3, end: 143.4, depth: 3.3 };
/** Khe phong Momiji-dani phía tây quảng trường: suối nhỏ chảy từ thác đá xuống cống dưới đường. */
export const GLEN = { x0: -46.2, x1: -6.9, z0: -131.4, z1: -74.6, water: RISE - 0.7 };
export const STREAM: Path = { w: 3.5, pts: [[-31, -132], [-29, -125], [-24.6, -118], [-22.2, -110.5], [-24, -104], [-25, -98], [-25.8, -92], [-29.4, -86], [-31, -80], [-30.4, -73]] };
export const BRIDGE = { x: -25, z: -98, half: 3.9, w: 2.2, rise: 0.5 };
/** Khoảng cách tới tim suối. */
export const streamDist = (x: number, z: number) => (x > GLEN.x0 && x < GLEN.x1 && z < GLEN.z1 + 1 && z > GLEN.z0 - 1 ? distTo([STREAM], x, z) + STREAM.w / 2 : 99);
export const onBridge = (x: number, z: number, pad = 0) => Math.abs(z - BRIDGE.z) < BRIDGE.w / 2 + pad && Math.abs(x - BRIDGE.x) < BRIDGE.half + pad;
/** Mặt cầu vồng nhẹ, hai đầu bằng mặt đất. */
export const bridgeY = (x: number) => RISE + 0.17 + BRIDGE.rise * Math.max(0, 1 - ((x - BRIDGE.x) / BRIDGE.half) ** 2);
export const POND = { x: 47, z: -13, rx: 23, rz: 12, level: -0.32 };
export const STEPS = { x: AXIS, z0: -45.4, z1: -54.4, w: 6 };

export const PATHS: Path[] = [
  { w: 3.4, pts: [[44, 152.4], [41.4, 145], [39.6, 136], [39.6, 40], [34, 20], [20, 2], [16.5, -14], [24, -32], [40, -40.5], [52, -43.6]] },
  { w: 3.2, pts: [[-3, 97], [-22, 96], [-33, 88], [-35.4, 74], [-35.4, 8], [-30, -16], [-12, -33], [14, -40], [40, -41.5]] },
  { w: 2.6, pts: [[44, 147], [62, 146.5], [80, 134], [87, 112], [87, 58], [82, 24], [77, 2], [77, -18], [68, -34], [54, -43]] },
  { w: 2.4, pts: [[31, 98], [40, 98], [60, 101], [86, 94]] },
  { w: 2.4, pts: [[-34, 20], [-18, 11], [6, 9], [24, 7]] },
];
/** Thềm đá dưới chân cầu thang lên quảng trường, nơi ba lối công viên gặp nhau. */
export const APRON = { x0: 47.2, x1: 56.8, z0: -45.7, z1: -39.8 };
/** Lối đi trong khe phong, qua cầu đá rồi lên bệ ngắm. */
export const GLEN_PATHS: Path[] = [
  { w: 2.2, pts: [[-5.6, -98], [-13, -97.6], [-20.6, -98]] },
  { w: 2.2, pts: [[-29.4, -98], [-34.4, -96.2], [-37.2, -90], [-37.6, -82], [-37.4, -74.2]] },
  { w: 1.8, pts: [[-34.4, -96.8], [-36, -104], [-33.6, -110.6], [-30.8, -113.6]] },
];
const ALL = [...PATHS, ...GLEN_PATHS];
export const pathDist = (x: number, z: number) => distTo(ALL, x, z);

/** < 1 là trong mặt ao; bờ uốn lượn chứ không phải hình bầu dục đều. */
export function pondDist(x: number, z: number) {
  const dx = (x - POND.x) / POND.rx, dz = (z - POND.z) / POND.rz, a = Math.atan2(dz, dx);
  return Math.hypot(dx, dz) / (1 + 0.09 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2));
}

/** Độ dốc êm của hai con đường bên hông, từ sân chùa lên nền tháp. */
export const roadY = (z: number) => RISE * smooth(-4, -58, z);

/** Độ cao mặt đất, chưa kể đường, thềm, bậc thang. */
export function height(x: number, z: number): number {
  const side = Math.max(smooth(-38, -45, x), smooth(105, 111.4, x));
  let h = RISE * smooth(-44.6, -55, z) * (1 - side) + roadY(z) * side;
  h += 0.15 * smooth(-72, -74.6, z);
  h *= 1 - smooth(-206, -226, z);
  // Khe phong: lòng suối khoét sâu, hai bờ gò thấp phủ rêu
  const d = streamDist(x, z);
  if (d < 90) {
    const rim = smooth(GLEN.x1, GLEN.x1 - 4, x) * smooth(GLEN.z1, GLEN.z1 - 4, z), walk = smooth(0.2, 3.4, distTo(GLEN_PATHS, x, z));
    h += rim * walk * smooth(3, 7.5, d) * (0.25 + 1.1 * noise2(x * 0.12 + 7, z * 0.12)) - 1.5 * smooth(3.3, 1.1, d);
  }
  // Bãi cỏ hơi gợn, phẳng hẳn quanh lối đi: rộng hơn một ô lưới đất, để cỏ không trồi lên mặt đá
  if (x > 41 && x < 108 && z < 140 && z > -44) h += 0.42 * noise2(x * 0.055 + 3, z * 0.05) * smooth(4, 10, pathDist(x, z)) * smooth(-44, -38, z) * smooth(108, 100, x) * smooth(140, 128, z) * smooth(41, 47, x);
  const p = pondDist(x, z);
  if (p < 1.2) h = h * smooth(1, 1.2, p) - 1.25 * smooth(1.1, 0.72, p);
  return h;
}

/** Khoảng đất nằm dưới mặt đường và các góc ngã rẽ. */
export const onRoad = (x: number, z: number, pad = 0) =>
  inRect({ x0: WEST.x - ROAD_HALF, x1: EAST.x + ROAD_HALF, z0: AVENUE.z - AVENUE_HALF, z1: AVENUE.z + AVENUE_HALF }, x, z, pad)
  || inRect({ x0: WEST.x - ROAD_HALF, x1: EAST.x + ROAD_HALF, z0: NORTH.z - ROAD_HALF, z1: NORTH.z + ROAD_HALF }, x, z, pad)
  || inRect({ x0: WEST.x - ROAD_HALF, x1: WEST.x + ROAD_HALF, z0: WEST.z0, z1: WEST.z1 }, x, z, pad)
  || inRect({ x0: EAST.x - ROAD_HALF, x1: EAST.x + ROAD_HALF, z0: EAST.z0, z1: EAST.z1 }, x, z, pad)
  || inRect({ x0: AXIS - STREET_HALF, x1: AXIS + STREET_HALF, z0: STREET.z0, z1: STREET.z1 }, x, z, pad);

export const inPit = (x: number, z: number, pad = 0) => x > PIT.x0 - pad && x < PIT.x1 + pad && z > PIT.top - pad && z < PIT.end + pad;
/** Độ cao bậc thang trong hầm. */
export const pitY = (z: number) => -Math.min(PIT.depth, Math.max(0, Math.ceil((z - PIT.top) / ((PIT.foot - PIT.top) / 22) - 0.02) * (PIT.depth / 22)));

const DECK: Area = { id: 'deck', ja: 'メインデッキ', kana: 'メインデッキ', romaji: 'Mein Dekki', vi: 'Đài quan sát chính' };
const GLEN_AREA: Area = { id: 'momiji', ja: 'もみじ谷', kana: 'もみじだに', romaji: 'Momiji-dani', vi: 'Khe phong Momiji' };
const AREAS: (Area & { hit: (x: number, z: number) => boolean })[] = [
  { ...GLEN_AREA, hit: (x, z) => z < -75 && x < -7 },
  { id: 'tower', ja: '東京タワー', kana: 'とうきょうタワー', romaji: 'Tōkyō Tawā', vi: 'Chân Tháp Tokyo', hit: (_x, z) => z < -56 },
  { id: 'station', ja: '芝公園駅前', kana: 'しばこうえんえきまえ', romaji: 'Shibakōen-ekimae', vi: 'Phố trước ga Shibakōen', hit: (_x, z) => z > 151.5 },
  { id: 'jizo', ja: '地蔵の小道', kana: 'じぞうのこみち', romaji: 'Jizō no komichi', vi: 'Lối nhỏ Địa Tạng', hit: (x, z) => x < -25 && z < 80 && z > -20 },
  { id: 'temple', ja: '増上寺', kana: 'ぞうじょうじ', romaji: 'Zōjō-ji', vi: 'Chùa Zōjō-ji', hit: (x, z) => x < 34 && z > 14 },
  { id: 'park', ja: '芝公園', kana: 'しばこうえん', romaji: 'Shiba Kōen', vi: 'Công viên Shiba', hit: () => true },
];
export const areaAt = (x: number, z: number, level: number): Area => (level === 1 ? DECK : AREAS.find((a) => a.hit(x, z))!);
