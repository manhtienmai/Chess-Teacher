import * as THREE from 'three';
import { clamp, lerp, noise2, rng, smooth } from '../../core/math';
import { shared } from '../kit';
import type { Sky, SkyOptions } from '../sky';

/*
 * 富士山 nhìn từ bờ bắc hồ Kawaguchi.
 *
 * Núi được dựng bằng số đo thật (mét) quanh đỉnh, người ngắm đứng cách 17,9 km, rồi "chụp" lại qua một ống kính
 * phóng đại 1,6 lần và đặt vào thế giới trò chơi ở khoảng cách gần hơn. Nhờ vậy đường viền, độ dốc và vị trí
 * từng khe tuyết đều đúng như ảnh thật, còn núi vẫn là khối 3D có mặt sáng, mặt tối theo hướng nắng.
 */

const DEG = Math.PI / 180;
/** Khoảng cách thật từ bờ bắc hồ tới đỉnh. */
const EYE = 17900;
/** Mặt hồ cao hơn mực nước biển. */
const LAKE = 830;
/** Bán kính vùng núi được dựng và nửa góc quạt quay về phía người ngắm. */
const R_MAX = 14500;
const FAN = 104 * DEG;
/** Khoảng cách trong trò chơi khi `distance` không được chỉ định. */
const DISTANCE = 2800;
/** Phóng đại khung cảnh so với mắt thường. */
const ZOOM = 1.6;

type Pair = readonly [number, number];
/** Đường chân trời thật: [góc ngang so với đỉnh (âm = đông, bên trái), góc ngẩng], độ. */
const SKYLINE: readonly Pair[] = [
  [-46, 1.0], [-36, 1.4], [-28, 2.0], [-24, 2.5], [-20, 3.0], [-16, 3.9], [-14, 4.2], [-12, 4.8], [-10, 5.5], [-8, 6.3], [-6, 7.2], [-4, 8.2], [-3, 8.75],
  [-2.1, 9.25], [-1.6, 9.36], [-0.8, 9.44], [-0.4, 9.55], [0, 9.47], [0.4, 9.36], [0.6, 9.23], [1, 9.0], [2, 8.4], [3, 7.8], [4, 7.3],
  [6, 6.3], [8, 5.6], [10, 5.1], [12, 4.8], [14, 4.4], [16, 4.1], [20, 3.55], [24, 3.1], [28, 2.6], [32, 2.2], [36, 2.05], [46, 1.6],
];
/** Sườn bắc: [bán kính, độ cao so với mặt hồ], mét. */
const NORTH: readonly Pair[] = [
  [0, 3105], [570, 2770], [930, 2570], [1260, 2370], [1620, 2170], [2000, 1970], [2400, 1770], [2900, 1570], [3400, 1370], [4100, 1170],
  [4800, 970], [5800, 770], [7200, 570], [9200, 370], [10300, 270], [12000, 170], [15000, 60],
];
/** Nón phụ trên sườn tây: [góc ngang, cao thêm, bề rộng], làm sườn phải lổn nhổn hơn sườn trái. */
const CONES: readonly (readonly [number, number, number])[] = [[11, 45, 260], [16, 55, 330], [20.5, 50, 300], [26, 70, 420], [-22, 35, 380]];
/** Khe chính: [hướng quanh đỉnh (0 = phía người ngắm), độ lớn]. −26 là Yoshida-ōsawa, khe rộng nhất. */
const SAWA: readonly Pair[] = [
  [-99, 0.8], [-86, 0.75], [-75, 1], [-61, 0.6], [-48.6, 1.05], [-37.5, 0.55], [-26, 1.55], [-12.5, 0.7], [-3.5, 0.9], [5.5, 0.55], [13.7, 1.1], [20.5, 0.75],
  [27.6, 1.15], [35, 0.55], [43, 1.1], [53.5, 0.65], [64, 1], [78, 0.7], [90, 0.95], [101, 0.7],
];

/** Đường cong trơn đi qua các mốc, không vọt quá mốc (Fritsch–Carlson). */
function curve(p: readonly Pair[]) {
  const s = (i: number) => (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]), last = p.length - 1;
  const m = p.map((_, i) => {
    if (i === 0 || i === last) return s(i ? last - 1 : 0);
    const a = s(i - 1), b = s(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x: number) => {
    if (x <= p[0][0]) return p[0][1] + (x - p[0][0]) * m[0];
    if (x >= p[last][0]) return p[last][1] + (x - p[last][0]) * m[last];
    let i = 0;
    while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, u = 1 - t;
    return p[i][1] * (1 + 2 * t) * u * u + m[i] * h * t * u * u + p[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * u;
  };
}

/** Chân trời trên mặt phẳng ảnh: tan(góc ngang) → độ cao / khoảng cách. */
const skyline = curve(SKYLINE.map(([a, e]) => [Math.tan(a * DEG), Math.tan(e * DEG) / Math.cos(a * DEG)] as const));
/** Mép miệng núi lửa có vài khấc nhỏ, hai triền gồ ghề rất nhẹ. */
const roughSkyline = (x: number) => skyline(x) + (noise2(x * 210 + 40, 3.3) - 0.5) * 0.0021 * smooth(0.06, 0.035, Math.abs(x)) + (noise2(x * 90 + 9, 8.1) - 0.5) * 0.0007;
const north = curve(NORTH);
/** Mặt cắt sườn đông và tây, suy từ đường chân trời tại điểm tia nhìn tiếp xúc với nón núi. */
const flank = [-1, 1].map((side) => curve([
  [0, side < 0 ? 3290 : 3015] as const,
  ...SKYLINE.filter(([a]) => a * side >= (side < 0 ? 2 : 1)).map(([a, e]) => [EYE * Math.sin(a * side * DEG), EYE * Math.cos(a * DEG) * Math.tan(e * DEG) * 1.006] as const).sort((a, b) => a[0] - b[0]),
]));

/** Hàng thứ j (0..1) → bán kính: dày ở đỉnh, thưa dần xuống chân. */
const radius = (t: number) => R_MAX * Math.pow(t, 1.7);

function smoothSlope(r: number, a: number) {
  const s = Math.abs(a), tangent = Math.PI / 2 - Math.asin(Math.min(0.94, r / EYE));
  const h = lerp(north(r), flank[a < 0 ? 0 : 1](r), smooth(8 * DEG, tangent, s));
  return h + CONES.reduce((sum, [c, up, w]) => {
    const k = c * DEG, R = EYE * Math.sin(Math.abs(k)), d = Math.hypot(r * Math.sin(a) - R * Math.cos(k) * Math.sign(k), r * Math.cos(a) - R * Math.sin(Math.abs(k)));
    return sum + up * Math.exp(-(d * d) / (w * w));
  }, 0);
}

interface Relief { cols: number; rows: number; height: Float32Array; map: THREE.DataTexture }
/**
 * Bản đồ địa hình trong toạ độ cực (cột = hướng, hàng = bán kính).
 * Ảnh kèm theo chứa: rg = độ dốc, b = độ phủ tuyết (mét trên/dưới mép tuyết), a = lòng khe (1) hay sống đá (0).
 */
function sculpt(cols: number, rows: number): Relief {
  const n = cols * rows, cut = new Float32Array(n), floor = new Float32Array(n), height = new Float32Array(n), r = rng(3776);
  const R = Array.from({ length: rows }, (_, j) => radius(j / (rows - 1))), step = (2 * FAN) / (cols - 1);

  /** Khoét một khe chạy xuống từ `from`; `at` là hướng của khe theo bán kính. */
  const carve = (at: (r: number) => number, from: number, half: (r: number) => number, deep: number, round: number, seed: number, ramp = 1100) => {
    for (let j = 1; j < rows; j++) {
      const q = R[j];
      if (q < from) continue;
      const c = at(q) + (noise2(q / 820, seed) - 0.5) * 3.4 * DEG * smooth(from, from + 2600, q), w = half(q) / q;
      const d = deep * smooth(from * 0.9, from + ramp, q) * (1 - 0.8 * smooth(3600, 9000, q)), strong = smooth(from, from + 500, q);
      for (let i = Math.max(0, Math.ceil((c - w + FAN) / step)); i <= Math.min(cols - 1, Math.floor((c + w + FAN) / step)); i++) {
        const s = Math.abs(i * step - FAN - c) / w, k = j * cols + i, p = 1 - Math.pow(s, round);
        cut[k] = Math.max(cut[k], d * p);
        floor[k] = Math.max(floor[k], strong * p * clamp(0.5 + deep / 190, 0, 1));
      }
    }
  };
  SAWA.forEach(([deg, size], i) => {
    const a = deg * DEG, gap = ((SAWA[i + 1]?.[0] ?? deg + 12) - (SAWA[i - 1]?.[0] ?? deg - 12)) * 0.25 * DEG;
    const half = (q: number) => Math.min(q * gap * 1.12, 150 + size * 130);
    carve(() => a, size > 1.4 ? 300 : 380 + r() * 620, half, 88 * size, size > 1.4 ? 2.3 : 1.2, i * 7.7, 1700);
    // Khe toè nhánh khi xuống thấp, mỗi khe một kiểu
    const sides = size > 0.9 ? [-1, 1] : [r() < 0.5 ? -1 : 1];
    for (const side of sides) {
      const from = 1500 + r() * 1500, turn = side * (3.4 + r() * 3) * DEG;
      carve((q) => a + turn * smooth(from - 200, from + 1500, q), from, () => 105 + r() * 8, 46 + r() * 26, 1.15, i * 7.7 + side + 3);
    }
  });
  for (let a = -FAN; a < FAN; a += (4 + r() * 4.6) * DEG) {
    const from = 2300 + r() * 2900;
    carve(() => a, from, (q) => 85 + q * 0.014, 34 + r() * 24, 1.1, 50 + a * 31);
  }

  // Rãnh nhỏ do nước và đá lở: số rãnh tăng gấp đôi mỗi khi bán kính tăng gấp đôi
  const rill = (a: number, q: number) => {
    const o = Math.log2(Math.max(q, 300) / 300), k = Math.floor(o), f = smooth(0.25, 0.75, o - k);
    const at = (e: number) => 1 - Math.abs(noise2(a * 17 * 2 ** e + 90, q / 620 + e * 5) * 2 - 1);
    return at(k) * (1 - f) + at(k + 1) * f;
  };
  const fold = new Float32Array(n);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, a = i * step - FAN, q = R[j], v = rill(a, q);
    fold[k] = v;
    // Vài mặt phẳng lớn trên chóp tuyết để nắng bắt thành mảng, không đều như nan ô
    const plane = (noise2(a * 4.6 + 8, q / 1300) - 0.5) * 120 * smooth(120, 900, q) * smooth(4200, 1800, q);
    height[k] = smoothSlope(q, a) + plane - cut[k] - (1 - v) * lerp(9, 24, smooth(1500, 3000, q)) * smooth(200, 1200, q) * (1 - 0.7 * smooth(5000, 9000, q));
  }

  const data = new Uint8Array(n * 4), byte = (v: number) => Math.round(clamp(v * 0.5 + 0.5, 0, 1) * 255);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, a = i * step - FAN, q = Math.max(R[j], 1), sn = Math.sin(a), cs = Math.cos(a);
    const j0 = Math.max(0, j - 1), j1 = Math.min(rows - 1, j + 1), i0 = Math.max(0, i - 1), i1 = Math.min(cols - 1, i + 1);
    const dr = (height[j1 * cols + i] - height[j0 * cols + i]) / Math.max(1, R[j1] - R[j0]);
    const da = q < 90 ? 0 : (height[j * cols + i1] - height[j * cols + i0]) / ((i1 - i0) * step * q);
    const alt = height[k] + LAKE, g = floor[k];
    // Tuyết nằm trong lòng khe, sống đá trơ ra
    const patch = (noise2(a * 9 + 30, q / 640) - 0.5) * 340 + (noise2(a * 31 + 11, q / 260) - 0.5) * 190;
    const snow = alt - 2970 + 800 * Math.pow(g, 1.15) + patch * (1 - 0.35 * g) + (fold[k] - 0.6) * -230;
    data[k * 4] = byte(-(dr * sn + da * cs) / 1.6);
    data[k * 4 + 1] = byte(-(dr * cs - da * sn) / 1.6);
    data[k * 4 + 2] = byte(snow / 500);
    data[k * 4 + 3] = Math.round(clamp(g, 0, 1) * 255);
  }
  const map = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat);
  map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = true; map.anisotropy = 8;
  map.needsUpdate = true;
  return { cols, rows, height, map };
}

// ——— Màu theo buổi: [sáng, trưa, chiều, đêm] ———
type Four<T> = readonly [T, T, T, T];
const PALETTE = {
  /** Sáng: tuyết hồng 紅富士. Chiều: ráng cam trên tuyết, thân tím. Đêm: tuyết sáng trăng. */
  uSnowLit: ['#ffcdbd', '#fdfbf4', '#ffb58c', '#c2d2f6'],
  uSnowDim: ['#a3a6cf', '#b3c6e0', '#8f7fae', '#6076b4'],
  uRockLit: ['#a9797a', '#85797f', '#a8646a', '#3d4a7c'],
  uRockDim: ['#5f5a80', '#59607a', '#574a78', '#263161'],
  uWoodLit: ['#567883', '#45707f', '#6b567c', '#283768'],
  uWoodDim: ['#3a5272', '#2f5168', '#433c68', '#1a254e'],
  uLeafLit: ['#86a08a', '#7f9f7c', '#93706f', '#31416f'],
  uLeafDim: ['#5a7a7a', '#527a72', '#5d4a6c', '#222f5b'],
  uShoreLit: ['#6b8b6c', '#5d8a58', '#7a6258', '#26365f'],
  uShoreDim: ['#3c5d5a', '#2f564e', '#3f3557', '#141e42'],
} satisfies Record<string, Four<string>>;
const COLORS = Object.entries(PALETTE).map(([k, four]) => [k, four.map((h) => new THREE.Color(h))] as const);
/** Mức sương phủ thân núi, và độ cao (m) mà ánh nắng thấp rọi xuống tới (bình minh, hoàng hôn chỉ sáng nửa trên). */
const VEIL: Four<number> = [0.1, 0.15, 0.13, 0.08];
const GLOW_LINE: Four<number> = [1500, 0, 2250, 0];

/** Gợi ý bầu trời cho hồ Kawaguchi: nhìn về nam nên bình minh ở bên trái, hoàng hôn bên phải. */
export const FUJI_SKY: SkyOptions = {
  fuji: null, ridges: [], fog: [140, 900],
  moods: [
    { top: '#6fa0cd', mid: '#c3d8e6', low: '#ffdccb', sun: '#ffd2b4', dir: [-0.8, 0.5, 0.42], cloud: 0.35 },
    { dir: [-0.38, 1, 0.45], cloud: 0.45 },
    { top: '#434f92', mid: '#cf8496', low: '#ffc08a', dir: [0.85, 0.4, 0.3], cloud: 0.5 },
    { dir: [0.42, 0.8, 0.5], cloud: 0.3 },
  ],
};

function buffer(attributes: Record<string, [number[], number]>, index: number[]) {
  const g = new THREE.BufferGeometry();
  for (const [name, [list, size]] of Object.entries(attributes)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(index);
  return g;
}
/** Lớp phông luôn nằm trong khung hình; `order` âm để vẽ từ xa tới gần, trước mọi vật trong suốt khác. */
function backdrop(g: THREE.BufferGeometry, m: THREE.Material, order: number) {
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
}

const NOISE = /* glsl */ `
  float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }`;
/** Không khí ở chân trời: màu mà mọi thứ ở xa tan vào. */
const AIR = 'vec3 air(){ return mix(uLow,uMid,.24); }';
/** Hướng nắng trong hệ toạ độ của cảnh; `k` nén độ cao mặt trời để sườn núi tách rõ mặt sáng, mặt tối. */
const SUN = 'uniform vec3 uDir; uniform vec2 uTurn; vec3 sunward(float k){ return normalize(vec3(uTurn.x*uDir.x-uTurn.y*uDir.z,uDir.y*k,uTurn.y*uDir.x+uTurn.x*uDir.z)); }';

export interface MountFujiOptions {
  /** Khoảng cách từ điểm ngắm tới đỉnh, mét. Cả cảnh co giãn theo nên núi luôn cao ~15° so với mắt. */
  distance?: number;
  /** Khoảng cách tới bờ hồ bên kia; mặt nước của vùng phải kéo dài qua đây thêm ~20 m. */
  shore?: number;
  /** Phóng đại so với mắt thường (1.6 = như tranh; 1 = thật). */
  scale?: number;
  /** Điểm ngắm mà bức tranh được tính theo. */
  x?: number; y?: number; z?: number;
  /** Xoay cả cảnh quanh điểm ngắm, radian; dương thì đỉnh lệch sang trái. */
  turn?: number;
  /** 'lake': có bờ hồ, rừng, làng ven hồ. 'plain': chỉ đồi rừng mờ dưới chân, để đứng sau một thị trấn. */
  foot?: 'lake' | 'plain';
  /** Hạ (âm) hay nâng (dương) mép tuyết, mét. */
  snowline?: number;
  /** Mây nón 笠雲 0..1. */
  cap?: number;
  /** Dải sương ngang lưng núi 0..1. */
  mist?: number;
  /** Bản nhẹ cho máy yếu hoặc khi núi chỉ là phông nền. */
  lite?: boolean;
}

/**
 * Núi Phú Sĩ làm phông nền lớn, cùng rừng chân núi, làng ven hồ, dải sương và mây nón.
 * Đỉnh nằm về phía −Z so với điểm ngắm (x, z); mặt hồ ở độ cao `y`. Đồi mờ khép kín cả vòng chân trời.
 *
 *   super(lite, FUJI_SKY);                                    // vùng hồ
 *   this.fuji = new MountFuji(this.sky, { lite });
 *   this.scene.add(this.fuji.group);
 *   // tick(dt, t): this.fuji.update(dt, t);
 *
 *   new MountFuji(this.sky, { distance: 1500, foot: 'plain', turn: 0.24, lite: true }); // sau lưng một thị trấn
 *
 * Nước soi bóng: đặt `Water` ở y = 0, kéo dài tới z ≤ −(shore + 40) và rộng ≥ 4 lần `shore`.
 * Vùng không được có vòng đồi (`ridges`) hay vật chắn cao giữa người chơi và bờ bên kia.
 */
export class MountFuji {
  readonly group = new THREE.Group();
  /** Đỉnh núi trong thế giới, tiện cho việc ngắm máy ảnh. */
  readonly summit = new THREE.Vector3();
  private readonly o: Required<MountFujiOptions>;
  private readonly tint: Record<string, { value: THREE.Color }> = {};
  private readonly uni = { uVeil: { value: 0.1 }, uLine: { value: 0 }, uShift: { value: 0 }, uTurn: { value: new THREE.Vector2(1, 0) }, uCap: { value: 0 }, uMist: { value: 1 }, uGlow: shared.glow };
  private readonly mood = [1, 0, 0, 0];
  private readonly stops: THREE.Color[][];
  private readonly cloud: THREE.Mesh;

  constructor(private readonly sky: Sky, o: MountFujiOptions = {}) {
    const distance = o.distance ?? DISTANCE;
    this.o = { distance, shore: distance * 0.32, scale: ZOOM, x: 0, y: 0, z: 0, turn: 0, foot: 'lake', snowline: 0, cap: 0, mist: 1, lite: false, ...o };
    this.stops = sky.moods.map((m) => [m.top, m.mid, m.low, m.sun].map((h) => new THREE.Color(h)));
    for (const k of Object.keys(PALETTE)) this.tint[k] = { value: new THREE.Color() };
    this.uni.uShift.value = this.o.snowline;
    this.uni.uTurn.value.set(Math.cos(this.o.turn), Math.sin(this.o.turn));
    this.group.name = 'fuji';
    this.group.position.set(this.o.x, this.o.y, this.o.z);
    this.group.rotation.y = this.o.turn;
    this.group.add(this.mountain(), this.foothills(), this.kasumi(), this.cloud = this.kasagumo());
    if (this.o.foot === 'lake') this.group.add(this.village());
    this.group.updateMatrixWorld();
    this.group.localToWorld(this.summit.set(...this.place(-125, 2944, 0)));
    this.update();
  }

  /** Độ rõ của mây nón 0..1; đổi lúc nào cũng được, ví dụ khi trời sắp mưa. */
  get cap() { return this.o.cap; }
  set cap(v: number) { this.o.cap = v; }
  /** Độ dày của dải sương 0..1. */
  get mist() { return this.o.mist; }
  set mist(v: number) { this.o.mist = v; }

  /** Gọi trong `tick(dt, t)` của vùng: đổi màu theo buổi. Sương và mây tự trôi theo `shared.time`. */
  update(_dt?: number, _t?: number) {
    this.readMood();
    const w = this.mood, mix4 = (f: Four<number>) => f.reduce((s, v, i) => s + v * w[i], 0);
    for (const [k, four] of COLORS) {
      const c = this.tint[k].value.setRGB(0, 0, 0);
      four.forEach((q, i) => { c.r += q.r * w[i]; c.g += q.g * w[i]; c.b += q.b * w[i]; });
    }
    this.uni.uVeil.value = mix4(VEIL);
    this.uni.uLine.value = mix4(GLOW_LINE);
    this.uni.uCap.value = this.o.cap;
    this.cloud.visible = this.o.cap > 0.01;
    this.uni.uMist.value = this.o.mist;
  }

  /** Đọc ngược từ màu trời xem đang ở giữa hai buổi nào, để bảng màu của núi chuyển cùng nhịp với trời. */
  private readMood() {
    const c = this.sky.colors, now = [c.top, c.mid, c.low, c.sun], S = this.stops;
    let best = Infinity, at = 0, f = 0;
    for (let i = 0; i < 4; i++) {
      const A = S[i], B = S[(i + 1) % 4];
      let dot = 0, len = 1e-9, err = 0;
      now.forEach((n, q) => { dot += (B[q].r - A[q].r) * (n.r - A[q].r) + (B[q].g - A[q].g) * (n.g - A[q].g) + (B[q].b - A[q].b) * (n.b - A[q].b); len += (B[q].r - A[q].r) ** 2 + (B[q].g - A[q].g) ** 2 + (B[q].b - A[q].b) ** 2; });
      const t = clamp(dot / len, 0, 1);
      now.forEach((n, q) => { err += (lerp(A[q].r, B[q].r, t) - n.r) ** 2 + (lerp(A[q].g, B[q].g, t) - n.g) ** 2 + (lerp(A[q].b, B[q].b, t) - n.b) ** 2; });
      if (err < best - 1e-9) { best = err; at = i; f = t; }
    }
    this.mood.fill(0);
    this.mood[at] = 1 - f;
    this.mood[(at + 1) % 4] += f;
  }

  /** Toạ độ thật quanh đỉnh (x phải, y trên mặt hồ, w về phía người ngắm) → toạ độ trong cảnh. */
  private place(x: number, y: number, w: number): [number, number, number] {
    const D = this.o.distance, k = (D * this.o.scale) / EYE, Z = EYE - w;
    // Gần đỉnh giữ đúng tỉ lệ khối; chân núi nén lại để không tràn lên bờ hồ
    const fold = D * 0.375, z = D - (w > 0 ? fold * (1 - Math.exp((-w * k) / fold)) : w * k);
    return [(x / Z) * this.o.scale * z, (y / Z) * this.o.scale * z, -z];
  }

  private mountain() {
    const { lite } = this.o, relief = sculpt(lite ? 640 : 1024, lite ? 224 : 320);
    const nx = lite ? 160 : 256, ny = lite ? 56 : 90, pos: number[] = [], uv: number[] = [], alt: number[] = [], idx: number[] = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny, a = (u * 2 - 1) * FAN, r = radius(v);
      const fi = u * (relief.cols - 1), fj = v * (relief.rows - 1), i0 = Math.min(relief.cols - 2, Math.floor(fi)), j0 = Math.min(relief.rows - 2, Math.floor(fj));
      const H = (p: number, q: number) => relief.height[q * relief.cols + p];
      const h = lerp(lerp(H(i0, j0), H(i0 + 1, j0), fi - i0), lerp(H(i0, j0 + 1), H(i0 + 1, j0 + 1), fi - i0), fj - j0);
      const x = r * Math.sin(a), w = r * Math.cos(a), top = (EYE - w) * roughSkyline(x / (EYE - w));
      const y = Math.min(h, top);
      pos.push(...this.place(x, j < ny ? y : -300, w)); // hàng cuối cắm xuống đất để không hở chân
      uv.push(u, v);
      alt.push(y + LAKE);
      if (i < nx && j < ny) { const k = j * (nx + 1) + i; idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
    }
    const g = buffer({ position: [pos, 3], uv: [uv, 2], aAlt: [alt, 1] }, idx);
    const mat = new THREE.ShaderMaterial({
      fog: false, side: THREE.DoubleSide,
      uniforms: { ...this.sky.uniforms(), ...this.uni, ...this.tint, tRelief: { value: relief.map } },
      vertexShader: 'attribute float aAlt; varying vec2 vUv; varying float vAlt; void main(){ vUv=uv; vAlt=aAlt; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vAlt;
        uniform sampler2D tRelief; uniform vec3 uMid,uLow,uSnowLit,uSnowDim,uRockLit,uRockDim,uWoodLit,uWoodDim,uLeafLit,uLeafDim; uniform float uVeil,uLine,uShift,uGlow;
        ${NOISE} ${AIR} ${SUN}
        void main(){
          vec4 T=texture2D(tRelief,vUv); vec2 s=(mix(T.rg,texture2D(tRelief,vUv,3.5).rg,.45)*2.-1.)*1.6; float g=T.a; // trộn khối lớn với nếp nhỏ
          float a=(vUv.x*2.-1.)*${FAN.toFixed(4)}, r=${R_MAX.toFixed(1)}*pow(vUv.y,1.7);
          // Nắng: so với một mặt dốc trung bình quay về phía người ngắm, nên lúc nào cũng có mặt sáng và mặt tối
          vec3 L=sunward(.62);
          vec3 N=normalize(vec3(s.x*1.7,1.,s.y*1.35)), M=normalize(vec3(0.,1.,.62));
          float q=dot(N,L)-dot(M,L);
          float lit=smoothstep(-.26,.2,q);
          float thin=1.-smoothstep(.35,1.1,fwidth(a*420.)+fwidth(r*.012));
          float fine=(n2(vec2(a*420.,r*.012))-.5)*thin, blot=n2(vec2(a*60.,r*.0035))-.5;
          lit*=mix(1.,smoothstep(uLine-900.,uLine+700.,vAlt+blot*300.),step(1.,uLine)*.75);

          float snowM=(T.b*2.-1.)*500.-uShift+fine*120.;
          float px=fwidth(snowM)+14.; float snow=smoothstep(-px,px,snowM);
          float tree=2420.+300.*(.5-g)+blot*300.+fine*120.+smoothstep(.1,1.1,a)*90.-vAlt;
          float wood=smoothstep(-30.,40.,tree), larch=smoothstep(330.,-20.,tree+blot*200.);
          float low=smoothstep(1720.,1380.,vAlt+blot*260.);

          vec3 rockL=mix(uRockLit,uRockLit*vec3(1.16,.9,.86),smoothstep(.0,.35,blot));
          vec3 rock=mix(uRockDim,rockL,lit)*(1.+fine*.16);
          float speck=(n2(vec2(a*r*.028,r*.02))-.5)*thin;
          vec3 woodC=mix(mix(uWoodDim,uWoodLit,lit),mix(uLeafDim,uLeafLit,lit),low);
          woodC=mix(woodC,mix(uRockDim,uRockLit,lit*.7),larch*(1.-low)*.55)*(1.+speck*.3);
          woodC=mix(woodC,mix(uLeafDim,uLeafLit,lit)*1.12,low*smoothstep(.12,.3,blot)*.6);
          vec3 c=mix(rock,woodC,wood);
          vec3 snowC=mix(uSnowDim,uSnowLit,.055+lit*.88)*(1.+fine*.05);
          c=mix(c,snowC,snow);
          c*=1.-g*(1.-lit)*.12;

          float haze=uVeil+(1.-uVeil)*(.92*smoothstep(1560.,930.,vAlt)+.4*smoothstep(2350.,1250.,vAlt)*(1.-smoothstep(1560.,930.,vAlt)));
          c=mix(c,mix(mix(uLow,uMid,.8),air(),smoothstep(1950.,1150.,vAlt)),clamp(haze,0.,1.)); // lưng núi ngả màu trời, chân núi tan vào chân trời ấm
          // Trạm 5 đường Subaru (2305 m), vài ngọn đèn ấm về đêm
          vec2 w=vec2((a-.115)*r,(r-3130.)*.4)/22.; float dot5=smoothstep(.62,.2,length(vec2(fract(w.x)-.5,w.y)))*step(abs(w.x),7.)*step(.5,h2(vec2(floor(w.x),5.)));
          c+=dot5*vec3(1.5,.9,.42)*uGlow;
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    return backdrop(g, mat, -7);
  }

  /** Hướng nhìn θ (radian, dương = phải) và chiều sâu z → toạ độ trong cảnh. */
  private polar(theta: number, z: number, elev: number): [number, number, number] {
    const d = z / Math.max(Math.cos(theta), 0.5);
    return [Math.sin(theta) * d, Math.tan(elev * DEG) * d * (this.o.scale / ZOOM), -Math.cos(theta) * d];
  }

  /** Bờ bên kia lồi lõm: lệch bao nhiêu mét so với `shore` ở góc `d` độ. */
  private bank(d: number) {
    return ((noise2(d * 0.16, 11) - 0.5) * 70 * (this.o.shore / 900) + (noise2(d * 0.7, 12) - 0.5) * 14) * smooth(178, 150, Math.abs(d));
  }

  /** Rừng ven hồ và hai lớp đồi lót giữa mặt hồ và chân núi; hai đầu dâng lên thành núi Tenjō (trái) và Ashiwada (phải). */
  private foothills() {
    const { shore, distance, lite } = this.o, back = distance * 0.47, tree = 0.6, lake = this.o.foot === 'lake';
    const at = (f: number) => lerp(shore, back, f);
    const side = (d: number) => 6.6 * smooth(41, 66, d) * (0.8 + 0.35 * noise2(d * 0.12, 4)) + 5 * smooth(-42, -62, d) * (0.8 + 0.4 * noise2(d * 0.14, 9));
    /** Hai đầu vòng gặp nhau sau lưng ở cùng một độ cao. */
    const close = (d: number, v: number, end: number) => lerp(v, end, smooth(140, 178, Math.abs(d)));
    const front = (d: number) => close(d, 0.28 + 0.34 * noise2(d * 0.13 + 7, 1), 0.45);
    const near = (d: number) => close(d, 0.5 + 1.5 * smooth(0.3, 0.95, noise2(d * 0.075 + 20.4, 2)) + 0.3 * noise2(d * 0.33, 3) + side(d) * 0.55, 3.6);
    const far = (d: number) => close(d, 1.25 + 1.75 * smooth(0.25, 0.95, noise2(d * 0.058 + 3, 7)) + 0.26 * noise2(d * 0.27 + 3, 5) + side(d), 7.6);
    interface Row { f: number; e: (d: number) => number; /** Cỡ ngọn cây ở viền. */ jag?: number; air: number; land?: number; dz?: number }
    const hills: Row[] = [
      { f: 0.2, e: (d) => near(d) * 0.35, air: 0.7 }, { f: 0.3, e: (d) => near(d) * 0.75, air: 0.46 }, { f: 0.38, e: near, jag: 0.34, air: 0.36 },
      { f: 0.5, e: (d) => far(d) * 0.4, air: 0.86 }, { f: 0.7, e: (d) => far(d) * 0.74, air: 0.7 }, { f: 0.9, e: far, jag: 0.17, air: 0.56 }, { f: 1.18, e: (d) => far(d) * 0.4, air: 0.95 },
    ];
    const rows: Row[] = lake ? [
      { f: 0, dz: -5, e: () => -0.16, air: 0.05, land: 1 }, { f: 0, dz: 3, e: () => 0.05, air: 0.05, land: 1 }, { f: 0, dz: 11, e: () => 0.1, air: 0.05, land: 1 }, { f: 0, dz: 14, e: () => 0.1, air: 0.14 },
      { f: 0, dz: 18, e: front, jag: tree, air: 0.2 }, { f: 0, dz: 60, e: (d) => front(d) + 0.24, jag: tree * 0.8, air: 0.25 }, ...hills,
    ] : [{ f: 0, e: () => -4, air: 0.7 }, ...hills];
    // Phía trước chia cột dày cho từng ngọn cây; vòng sau lưng chia thưa, chỉ để khép kín chân trời
    const wide = 98, dense = lite ? 480 : 1080, sparse = 44, gap = (2 * wide) / dense, angles: number[] = [];
    for (let i = 0; i < sparse; i++) angles.push(lerp(-180, -wide, i / sparse));
    for (let i = 0; i <= dense; i++) angles.push(-wide + i * gap);
    for (let i = 1; i <= sparse; i++) angles.push(lerp(wide, 180, i / sparse));
    const pos: number[] = [], t: number[] = [], nor: number[] = [], idx: number[] = [], w = angles.length;
    rows.forEach((row, j) => {
      for (let i = 0; i < w; i++) {
        const ahead = Math.abs(angles[i]) < wide - 0.01, d = angles[i] + (row.jag && ahead ? (noise2(i * 0.77, j * 3.1) - 0.5) * 1.1 * gap : 0), th = d * DEG;
        const size = row.jag ? row.jag * (0.3 + 0.75 * noise2(Math.floor(i / 2) * 0.83 + j * 31, j * 5) + 0.45 * noise2(i * 0.045, j)) : 0;
        const e = row.e(d) + (!row.jag ? 0 : !ahead ? size * 0.75 : i % 2 ? size : size * 0.5), z = at(row.f) + (row.dz ?? 0) * (shore / 900);
        pos.push(...this.polar(th, z + (lake && row.f === 0 ? this.bank(d) : 0), e));
        t.push(d / gap / 2 + 400, e * 3.3 + j * 0.13, row.air, row.land ?? 0);
        const slope = (row.e(d + 1.5) - row.e(d - 1.5)) / 3;
        nor.push(-slope * 1.6, 1, 0.6);
        if (j < rows.length - 1 && i < w - 1) { const k = j * w + i; idx.push(k, k + 1, k + w, k + 1, k + w + 1, k + w); }
      }
    });
    const g = buffer({ position: [pos, 3], normal: [nor, 3], aT: [t, 4] }, idx);
    const mat = new THREE.ShaderMaterial({
      fog: false, side: THREE.DoubleSide, uniforms: { ...this.sky.uniforms(), ...this.uni, ...this.tint },
      vertexShader: 'attribute vec4 aT; varying vec4 vT; varying vec3 vN; void main(){ vT=aT; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec4 vT; varying vec3 vN; uniform vec3 uMid,uLow,uSun,uShoreLit,uShoreDim,uLeafLit,uLeafDim; uniform float uNight;
        ${NOISE} ${SUN}
        void main(){
          vec3 L=sunward(.6);
          float hill=smoothstep(-.35,.5,dot(normalize(vN),L)-dot(normalize(vec3(0.,1.,.6)),L)+.1);
          // Rừng lá kim xếp lớp: mỗi cây một chóp, cây dưới che cây trên
          float lod=(1.-smoothstep(.16,.5,fwidth(vT.x)))*(1.-smoothstep(.3,.75,vT.z)*.6);
          vec2 p=vT.xy; float base=floor(p.y), tone=.5, rim=0., pink=0., gap=1.;
          for(int k=1;k>=0;k--){
            float row=base-float(k); float u=p.x+mod(row,2.)*.5, id=floor(u); float hs=h2(vec2(id,row)); u=fract(u)-.5; float kind=h2(vec2(id+3.7,row*1.7)), oak=step(.62-.5*n2(vec2(p.x*.05,3.)),kind); // lá rộng và anh đào núi tán tròn, xen lá kim nhọn
            float tt=(p.y-row)/(1.35+hs*.5-oak*.25), dome=max(tt*1.5-.5,0.); float hw=mix(.62*(1.-tt),.64*sqrt(max(1.-dome*dome,0.)),oak);
            if(gap>.5&&abs(u)<hw){ gap=0.; rim=clamp(u/max(hw,.05),-1.,1.); tone=.25+.6*tt+(hs-.5)*.5; pink=step(.985-.05*n2(vec2(p.x*.09,p.y*.12+7.)),kind); }
          }
          tone=mix(.56,tone,lod); rim*=lod; gap*=lod; pink*=lod;
          // Sống đồi chạy xiên xuống: một bên hứng nắng, một bên tối
          vec2 f=vec2(p.x*.055+p.y*.085,p.y*.05+vT.w); float spur=(n2(f)-n2(f+vec2(.3,0.)))+.5*(n2(f*2.7)-n2(f*2.7+vec2(.3,0.)));
          float lit=clamp(tone*.75+rim*L.x*.38+(hill-.5)*.7-spur*sign(L.x)*1.5*smoothstep(.15,.4,vT.z)-gap*.4,0.,1.);
          float patchy=n2(vec2(p.x*.06,p.y*.5));
          vec3 lo=mix(uShoreDim,uLeafDim,vT.z*.8), hi=mix(uShoreLit,uLeafLit,vT.z*.8); hi=mix(hi,hi*vec3(1.22,1.12,.8),smoothstep(.55,.8,patchy)*(1.-uNight));
          vec3 c=mix(lo,hi,lit);
          vec3 bloom=mix(vec3(.92,.66,.72),vec3(1.,.86,.88),lit)*mix(vec3(1.),uMid*.9,uNight); c=mix(c,bloom,pink*(1.-smoothstep(.2,.6,vT.z))*(1.-gap)*.85);
          vec3 sand=mix(vec3(.55,.48,.4),vec3(.4,.42,.3),smoothstep(.35,.65,n2(vec2(p.x*.35,2.))))*mix(vec3(1.),uLow*.5,uNight)*mix(vec3(1.),uSun,.4); c=mix(c,sand,smoothstep(.4,.6,vT.w));
          c=mix(c,mix(uLow,uMid,.68),vT.z);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    return backdrop(g, mat, -6);
  }

  /** Làng và khách sạn ven hồ: những đốm nhà nhỏ, đêm đến cửa sổ và đèn bờ kè in vệt sáng xuống nước. */
  private village() {
    const { shore } = this.o, k = shore / 900, r = rng(2305), pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    const quad = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, c: THREE.Color, kind: number, bright = 1) => {
      const n = pos.length / 3;
      for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(o.x + a.x * w * s + b.x * h * t, o.y + a.y * w * s + b.y * h * t, o.z + a.z * w * s + b.z * h * t); col.push(c.r * bright, c.g * bright, c.b * bright); uv.push(w * s / k, h * t / k, kind); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    const up = new THREE.Vector3(0, 1, 0), walls = ['#ece3d2', '#d9cab2', '#c9bba6', '#e8dccb', '#b9a58c'], roofs = ['#5a6472', '#4c5663', '#7a5b50', '#6b7480'];
    /** [từ góc, tới góc, số nhà, nhà cao nhất] */
    for (const [a0, a1, n, tall] of [[-53, -36, 26, 19], [-33, -24, 9, 9], [-17, -9, 8, 8], [7, 11, 5, 7], [19, 30, 17, 14], [38, 50, 9, 8]]) for (let i = 0; i < n; i++) {
      const th = lerp(a0, a1, (r() + r()) / 2) * DEG, hotel = tall > 10 && i % 5 === 0, w = (hotel ? 14 + r() * 14 : 5.5 + r() * 4.5) * k, h = (hotel ? 8 + r() * (tall - 8) : 3.2 + r() * 2.2) * k, dp = 8 * k;
      const p = this.polar(th, shore + this.bank(th / DEG) + (11 + r() * 6) * k, 0.03 + r() * 0.07);
      const yaw = -th + (r() - 0.5) * 0.7, ax = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), az = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const wall = new THREE.Color(walls[Math.floor(r() * walls.length)]), roof = new THREE.Color(roofs[Math.floor(r() * roofs.length)]);
      const o = new THREE.Vector3(...p).addScaledVector(ax, -w / 2).addScaledVector(az, dp);
      quad(o, ax, up, w, h, wall, 1);
      quad(o.clone().addScaledVector(az, -dp), az, up, dp, h, wall, 0, 0.8);
      quad(o.clone().addScaledVector(ax, w), az.clone().negate(), up, dp, h, wall, 0, 0.8);
      const slope = new THREE.Vector3().copy(az).multiplyScalar(-1).addScaledVector(up, hotel ? 0.05 : 0.7).normalize();
      quad(o.clone().addScaledVector(up, h).addScaledVector(az, 0.7 * k).addScaledVector(ax, -0.7 * k), ax, slope, w + 1.4 * k, hotel ? dp : dp * 0.75, roof, 0);
    }
    // Đèn dọc bờ kè
    const lamp = new THREE.Color('#ffc27a');
    for (let d = -54; d < 52; d += 1.1 + r() * 1.5) {
      if (noise2(d * 0.21, 40) < 0.36) continue;
      const p = this.polar(d * DEG, shore + this.bank(d) - k, 0.19 + r() * 0.05);
      quad(new THREE.Vector3(...p), new THREE.Vector3(Math.cos(d * DEG), 0, Math.sin(d * DEG)), up, 1.5 * k, 1.5 * k, lamp, 2);
    }
    const g = buffer({ position: [pos, 3], color: [col, 3], aUv: [uv, 3] }, idx);
    const mat = new THREE.ShaderMaterial({
      fog: false, side: THREE.DoubleSide, vertexColors: true, uniforms: { ...this.sky.uniforms(), ...this.uni },
      vertexShader: 'attribute vec3 aUv; varying vec3 vC,vU; void main(){ vC=color; vU=aUv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vC,vU; uniform vec3 uMid,uLow,uSun; uniform float uNight,uGlow; ${NOISE} ${AIR}
        void main(){
          if(vU.z>1.5&&uGlow<.15) discard;
          vec3 c=vC*mix(mix(vec3(.95),uSun,.45),uMid*.55+.03,uNight);
          vec2 q=vU.xy/vec2(2.4,3.1), f=fract(q); float win=step(.18,f.x)*step(f.x,.82)*step(.28,f.y)*step(f.y,.78)*step(.5,vU.z);
          float on=step(.55,h2(floor(q)+floor(vC.xy*90.)));
          c=mix(c,c*vec3(.5,.56,.66),win*.8); c+=win*on*vec3(1.5,.86,.38)*uGlow;
          c=mix(c,air(),.3);
          if(vU.z>1.5) c=vC*3.2*uGlow;
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    return backdrop(g, mat, -6);
  }

  /** 霞 các dải sương ngang đầu tròn, trôi rất chậm ngang lưng núi. */
  private kasumi() {
    /** [góc giữa, nửa dài (độ), cao (độ), nửa dày (độ), chiều sâu 0..1 giữa bờ hồ và chân núi, đậm] */
    const bands = [
      [-19, 16, 3.75, 0.5, 1, 0.62], [-5, 15, 2.95, 0.62, 1, 0.75], [17, 17, 3.35, 0.6, 1, 0.7], [30, 12, 4.2, 0.4, 1, 0.45], [-27, 11, 4.9, 0.42, 1, 0.42], [-34, 15, 2.75, 0.7, 1, 0.75], [9, 15, 2.35, 0.6, 1, 0.8], [44, 15, 2.7, 0.7, 1, 0.75],
      [-13, 13, 1.25, 0.42, 0.42, 0.5], [20, 15, 1.3, 0.42, 0.42, 0.5], [-40, 13, 1.4, 0.45, 0.42, 0.45],
    ];
    const pos: number[] = [], uv: number[] = [], info: number[] = [], idx: number[] = [];
    bands.forEach(([mid, half, e, thick, depth, alpha], b) => {
      const z = lerp(this.o.shore, this.o.distance * 0.475, depth), n = 10, L = half / thick;
      for (let i = 0; i <= n; i++) for (const v of [-1, 1]) {
        const s = (i / n) * 2 - 1, th = (mid + s * half) * DEG;
        pos.push(Math.tan(th) * z, (Math.tan((e + v * thick) * DEG) * z * this.o.scale) / ZOOM / Math.cos(th), -z);
        uv.push(s * L, v);
        info.push(L, alpha, b * 1.7);
        if (i < n && v < 0) { const k = pos.length / 3 - 1; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
    });
    const g = buffer({ position: [pos, 3], uv: [uv, 2], aInfo: [info, 3] }, idx);
    const mat = new THREE.ShaderMaterial({
      fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.sky.uniforms(), ...this.uni, uStep: { value: this.o.distance * 0.045 } },
      vertexShader: 'attribute vec3 aInfo; uniform float uTime,uStep; varying vec2 vUv; varying vec3 vI; void main(){ vUv=uv; vI=aInfo; vec3 p=position; p.x+=sin(uTime*.013+aInfo.z*2.3)*uStep; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vI; uniform vec3 uMid,uLow,uSun; uniform float uTime,uNight,uMist; ${NOISE} ${AIR}
        void main(){
          // Vệt cọ: đáy gọn, mặt trên tan dần, hai đầu thon lại
          float x=vUv.x/vI.x, end=sqrt(max(1.-pow(abs(x),2.6),0.));
          float wob=n2(vec2(vUv.x*.22+vI.z*9.-uTime*.012,vI.z))*.7+n2(vec2(vUv.x*.7+uTime*.01,vI.z+4.))*.3;
          float h=end*(.35+.75*wob), y=(vUv.y+.55)/max(h,.02);
          float a=smoothstep(-.42,-.1,y)*(1.-smoothstep(-.1,1.35,y))*smoothstep(0.,.35,end)*vI.y*uMist*(1.-uNight*.4);
          vec3 c=mix(air(),mix(vec3(1.),uSun,.35),.42*(1.-uNight)+.05);
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`,
    });
    return backdrop(g, mat, -1);
  }

  /** 笠雲 mây nón đội trên đỉnh: hình thấu kính đứng yên, chỉ có gió chạy qua bên trong. */
  private kasagumo() {
    const na = 72, nr = 22, wide = 1750, pos: number[] = [], nor: number[] = [], info: number[] = [], idx: number[] = [];
    /** Mặt cắt như chiếc nón: hai tầng vồng ở trên, vành mỏng rủ xuống, lòng lõm ôm lấy đỉnh. */
    const profile = (t: number): Pair => {
      const top = t < 0.55, s = Math.sin((top ? t / 0.55 : (1 - t) / 0.45) * Math.PI * 0.5), bulge = (w: number, p: number) => Math.pow(Math.max(0, 1 - (s / w) ** 2), p);
      return [wide * s, -400 + (top ? 450 * bulge(1, 0.66) + 200 * bulge(0.66, 0.9) : 450 * bulge(1, 1.1))];
    };
    for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) {
      const t = j / nr, a = (i / na) * Math.PI * 2, [q, y] = profile(t), [q0, y0] = profile(Math.max(0, t - 0.01)), [q1, y1] = profile(Math.min(1, t + 0.01));
      const x = q * Math.cos(a) * (Math.cos(a) < 0 ? 1.3 : 0.98) - 150, w = q * Math.sin(a) * 0.72, n = new THREE.Vector3(-(y1 - y0) * Math.cos(a), q1 - q0, -(y1 - y0) * Math.sin(a)).normalize();
      const Y = 2944 + y;
      pos.push(...this.place(x, Y, w));
      nor.push(n.x, n.y, n.z);
      const view = new THREE.Vector3(-x, -Y, EYE - w).normalize();
      info.push(Math.abs(n.dot(view)), x / 1000, y / 300, q / wide);
      if (j < nr && i < na) { const k = j * (na + 1) + i; idx.push(k, k + na + 1, k + 1, k + 1, k + na + 1, k + na + 2); }
    }
    const g = buffer({ position: [pos, 3], normal: [nor, 3], aInfo: [info, 4] }, idx);
    const mat = new THREE.ShaderMaterial({
      fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.sky.uniforms(), ...this.uni, uSnowLit: this.tint.uSnowLit, uSnowDim: this.tint.uSnowDim },
      vertexShader: 'attribute vec4 aInfo; varying vec4 vI; varying vec3 vN; void main(){ vI=aInfo; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec4 vI; varying vec3 vN; uniform vec3 uMid,uSnowLit,uSnowDim; uniform float uTime,uCap; ${NOISE} ${SUN}
        void main(){
          vec3 L=sunward(1.), N=normalize(vN);
          float wisp=n2(vec2(vI.x*1.1+uTime*.02,vI.w*2.+vI.z))*.6+n2(vec2(vI.x*3.1+uTime*.035,vI.w*4.+vI.z*2.))*.4;
          float lit=smoothstep(-.45,.85,dot(N,L)*.8+N.y*.25+(wisp-.5)*.4);
          vec3 c=mix(mix(uSnowDim,uMid,.3),uSnowLit*1.05,lit);
          float a=smoothstep(.02,.42,vI.r+(wisp-.5)*.1)*(1.-smoothstep(.8,1.,vI.w+(wisp-.5)*.3))*.95*uCap;
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`,
    });
    return backdrop(g, mat, -2);
  }
}
