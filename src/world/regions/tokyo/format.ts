// Đọc một ô 1 km của thành phố do tools/city/bake.mjs ghi ra. Thứ tự và đơn vị phải khớp từng byte với `bake.mjs`.

export const TILE = 1000, STEP = 20, GRID = TILE / STEP + 1;
/** Chuỗi x, z, x, z… tính bằng mét từ góc tây bắc của ô. */
export type Ring = Float32Array;
/** Loại đường. */
export const ROAD = { motorway: 0, primary: 1, secondary: 2, tertiary: 3, minor: 4, alley: 5, path: 6, street: 7, steps: 8, track: 9 } as const;
/** Loại đất. */
export const LAND = { town: 0, grass: 1, wood: 2, garden: 3, cemetery: 4, pitch: 5, school: 6, farmland: 7, sand: 8, playground: 9, golf: 10, rail: 11, wetland: 12, apron: 13, plaza: 14 } as const;
export const DECK = { motorway: 0, road: 1, rail: 2, foot: 3, mono: 4 } as const;

export interface Road { k: number; one: boolean; ramp: boolean; dirt: boolean; /** Nửa bề rộng lòng đường. */ half: number; /** Vỉa hè mỗi bên. */ walk: number; p: Ring }
export interface Deck { kind: number; up: number; ramp: boolean; half: number; p: Ring; y: Float32Array }
export interface Arm { x: number; z: number; /** Hướng đi ra khỏi ngã tư. */ a: number; half: number; big: boolean }
export interface Poly { h: number; seed: number; rings: Ring[] }
export interface Tile {
  dem: Float32Array;
  water: { still: boolean; rings: Ring[] }[];
  /** Mực nước, lưới 100 m 11×11; null khi ô không có nước. */
  level: Float32Array | null;
  land: { k: number; rings: Ring[] }[];
  roads: Road[]; runway: { half: number; p: Ring }[]; decks: Deck[]; rails: { kind: number; p: Ring }[];
  junctions: { x: number; z: number; arms: Arm[] }[];
  /** Nhà gần vuông vức: tâm, hai cạnh, góc xoay (của cạnh w so với +X, quay về +Z), chiều cao từ mặt đất. */
  n: number; x: Float32Array; z: Float32Array; w: Float32Array; d: Float32Array; a: Float32Array; h: Float32Array; seed: Uint8Array;
  polys: Poly[];
}

class Reader {
  p = 0;
  b: Uint8Array;
  constructor(b: Uint8Array) { this.b = b; }
  u8() { return this.b[this.p++]; }
  u() { let r = 0, m = 1, c; do { c = this.b[this.p++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; }
  i() { const v = this.u(); return v & 1 ? -(v + 1) / 2 : v / 2; }
  line(n: number, q: number): Ring { const o = new Float32Array(n * 2); let x = 0, z = 0; for (let i = 0; i < n; i++) { x += this.i(); z += this.i(); o[i * 2] = x * q; o[i * 2 + 1] = z * q; } return o; }
  list<T>(f: () => T): T[] { const n = this.u(), o: T[] = new Array(n); for (let i = 0; i < n; i++) o[i] = f(); return o; }
}

export function decode(b: Uint8Array): Tile {
  const r = new Reader(b); if (r.u8() !== 1) throw new Error('Ô thành phố khác phiên bản: chạy lại tools/city/bake.mjs');
  const dem = new Float32Array(GRID * GRID); let last = 0;
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const up = j ? Math.round(dem[(j - 1) * GRID + i] * 20) : last, v = up + r.i(); dem[j * GRID + i] = v / 20; last = v; }
  const water = r.list(() => { const still = r.u8() === 1; return { still, rings: r.list(() => r.line(r.u(), 0.25)) }; });
  let level: Float32Array | null = null; if (water.length) { level = new Float32Array(121); let l = 0; for (let i = 0; i < 121; i++) { l += r.i(); level[i] = l / 50; } }
  const land = r.list(() => { const k = r.u8(); return { k, rings: r.list(() => r.line(r.u(), 0.25)) }; });
  const roads = r.list((): Road => { const f = r.u8(), half = r.u8() / 10, walk = r.u8() / 10; return { k: f & 15, one: !!(f & 16), ramp: !!(f & 32), dirt: !!(f & 64), half, walk, p: r.line(r.u(), 0.25) }; });
  const runway = r.list(() => { const half = r.u8(); return { half, p: r.line(r.u(), 0.5) }; });
  const decks = r.list((): Deck => { const f = r.u8(), half = r.u8() / 10, n = r.u(), p = r.line(n, 0.25), y = new Float32Array(n); let v = 0; for (let i = 0; i < n; i++) { v += r.i(); y[i] = v / 20; } return { kind: f & 7, up: (f >> 3) & 7, ramp: !!(f & 64), half, p, y }; });
  const rails = r.list(() => { const kind = r.u8(); return { kind, p: r.line(r.u(), 0.25) }; });
  const junctions = r.list(() => { const [x, z] = r.line(1, 0.25); return { x, z, arms: r.list((): Arm => { const [u, v] = r.line(1, 0.25), a = (r.u8() / 256) * Math.PI * 2, half = r.u8() / 10; return { x: x + u, z: z + v, a, half, big: r.u8() === 1 }; }) }; });
  const n = r.u(), run = (f: (i: number) => number) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = f(i); return o; }; let c = 0;
  const x = run(() => (c += r.i()) / 10); c = 0; const z = run(() => (c += r.i()) / 10), w = run(() => r.u() / 10), d = run(() => r.u() / 10), a = run(() => (r.u8() / 256) * Math.PI), h = run(() => r.u() / 5), seed = new Uint8Array(n); for (let i = 0; i < n; i++) seed[i] = r.u8();
  const polys = r.list((): Poly => ({ h: r.u() / 5, seed: r.u8(), rings: r.list(() => r.line(r.u(), 0.1)) }));
  return { dem, water, level, land, roads, runway, decks, rails, junctions, n, x, z, w, d, a, h, seed, polys };
}

/** Giải nén gzip ngay trong trình duyệt. Tệp để đuôi `.bin` để máy chủ không tự giải nén hộ. */
export async function unzip(url: string): Promise<Uint8Array> {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${r.status} ${url}`);
  return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** Cao độ mặt đất từ lưới 20 m, đúng theo hai tam giác mà lưới được vẽ ra. */
export function terrain(dem: Float32Array, x: number, z: number): number {
  const a = Math.min(GRID - 1.0001, Math.max(0, x / STEP)), b = Math.min(GRID - 1.0001, Math.max(0, z / STEP)), i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j, k = j * GRID + i;
  return s + t <= 1 ? dem[k] + (dem[k + 1] - dem[k]) * s + (dem[k + GRID] - dem[k]) * t : dem[k + GRID + 1] + (dem[k + GRID] - dem[k + GRID + 1]) * (1 - s) + (dem[k + 1] - dem[k + GRID + 1]) * (1 - t);
}
/** Mực nước tại một điểm trong ô. */
export function waterLevel(level: Float32Array, x: number, z: number): number {
  const a = Math.min(9.9999, Math.max(0, x / 100)), b = Math.min(9.9999, Math.max(0, z / 100)), i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j, k = j * 11 + i;
  return (level[k] * (1 - s) + level[k + 1] * s) * (1 - t) + (level[k + 11] * (1 - s) + level[k + 12] * s) * t;
}
