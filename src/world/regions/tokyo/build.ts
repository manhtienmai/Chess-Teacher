import earcut from 'three/src/extras/lib/earcut.js';
import { DECK, GRID, LAND, STEP, TILE, terrain, waterLevel, type Ring, type Tile } from './format';
import { PAD, borders, fill, stroke, sweep, type Grid } from './raster';

/*
 * Dựng hình cho một ô 1 km. Chạy trong Web Worker, chỉ trả về mảng số để luồng chính gắn thẳng vào GPU.
 * Mức 0 (quanh người chơi): đủ nhà, bóng nắng, vạch đường, cột điện, bờ kè, khối chặn. Mức 1 (xa hơn ~1 km): nhà là khối đơn, mặt đất thô.
 */

/** Kiểu mặt tiền trong shader; 0…11 trùng với `S` của world/city.ts, phần còn lại do material.ts thêm. */
export const ST = { office: 0, mansion: 1, zakkyo: 2, house: 3, glass: 4, prop: 5, tower: 7, deck: 9, plain: 11, track: 12, lane: 13, fence: 14 } as const;
/** Loại nét vẽ trên mặt đường. */
export const MARK = { solid: 0, dash: 1, zebra: 2, iron: 3 } as const;

export interface Geo { pos: Float32Array; nor: Int8Array; col: Uint8Array; uv: Float32Array; dim: Float32Array; nb: Float32Array; idx: Uint32Array }
export interface Many { a: Float32Array; b: Float32Array; c: Float32Array; d: Float32Array }
/** Đồ vật lặp lại, xếp theo 16 mảnh 250 m: `at[k]…at[k+1]` là phần của mảnh k. */
export interface Scatter { v: Float32Array; at: Uint32Array }
export interface Marks { pos: Float32Array; m: Float32Array; col: Uint8Array; idx: Uint32Array }
/** Khối chặn của một ô: lưới 16 m, mỗi ô lưới là danh sách hình; hình là hộp xoay, cạnh tường hoặc đoạn mặt cầu. */
export interface Block { from: Uint32Array; list: Uint32Array; kind: Uint8Array; v: Float32Array }
export interface Payload {
  i: number; j: number; lod: 0 | 1; dem: Float32Array; level: Float32Array | null; n: number;
  mask: Uint8Array; kind: Uint8Array; shade: Uint8Array | null; shadeN: number;
  boxes: Many; homes: Many; solid: Geo; trees: Scatter;
  marks: Marks | null; poles: Scatter | null; lamps: Scatter | null; signals: Scatter | null; wires: Scatter | null;
  tall: Uint8Array | null; block: Block | null;
  /** Cầu đi bộ được: mỗi đoạn [ax, az, bx, bz, nửa bề rộng]. Có ở cả ô xa, để tìm đường. */
  spans: Float32Array;
}
export interface BuildOptions { lod: 0 | 1; lite: boolean; /** Hướng nắng của bốn buổi. */ suns: readonly (readonly [number, number, number])[]; /** Vùng đã có bản dựng tay, toạ độ cảnh. */ clear: readonly Ring[] }

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), rgb = (h: string): RGB => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255)) as RGB;
type RGB = [number, number, number];
const palette = (s: string) => s.split(' ').map(rgb);
const WALLS: Record<number, RGB[]> = {
  [ST.office]: palette('#cdd0cf #ddd8cc #bfc4c6 #e6e2d8 #a8adae #c9bda9 #8f9698'), [ST.mansion]: palette('#ddd0bd #c9a58a #e7e0d3 #b98f78 #d8d5cd #a99a8b #efe8db #d9c7b0'),
  [ST.zakkyo]: palette('#d9cdbb #c4b9aa #e8dfcf #b3a596 #cfd2d0 #b9a48f'), [ST.house]: palette('#ece4d5 #d9cfbf #c7b9a4 #f2eee4 #b8a894 #dcd3c8 #cbc4bb'), [ST.glass]: palette('#8f9ba5 #7e8c96 #a3acb2 #6f7f8c'), [ST.tower]: palette('#d9d5cc #c8bfb2 #e4e0d8 #b9aea2'), [ST.prop]: palette('#c9cdcf #bcc4c6 #d8d6cf #b4b9ab #9fb0b8'),
};
const TILES = palette('#5b626b #6f6a66 #7b5a4c #4f5a68 #84786c #5f5550 #46505c #6d7480'), CONCRETE = rgb('#b9b5ac'), KERB = rgb('#a9a59b'), STONE = rgb('#8f8779'), BALLAST = rgb('#7d746a');
const frac = (v: number) => v - Math.floor(v), hash = (a: number, b: number) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

/** Mảng số tự nới. */
class Grow { b: Float32Array; n = 0; constructor(k = 1024) { this.b = new Float32Array(k); } push(...v: number[]) { if (this.n + v.length > this.b.length) { const c = new Float32Array(Math.max(this.b.length * 2, this.n + v.length)); c.set(this.b); this.b = c; } for (const x of v) this.b[this.n++] = x; } done() { return this.b.slice(0, this.n); } }
class Solid {
  pos = new Grow(); nor = new Grow(); col = new Grow(); uv = new Grow(); dim = new Grow(); nb = new Grow(); idx: number[] = [];
  v(x: number, y: number, z: number, n: readonly number[], c: RGB, u: number, w: number, dim: readonly number[], nb: readonly number[]) { this.pos.push(x, y, z); this.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); this.col.push(c[0] * 255, c[1] * 255, c[2] * 255, 255); this.uv.push(u, w); this.dim.push(dim[0], dim[1], dim[2], dim[3]); this.nb.push(nb[0], nb[1]); return this.pos.n / 3 - 1; }
  /** Bức tường từ a tới b, mặt ngoài ở bên phải hướng đi (nhìn từ trên xuống, +Z hướng về mình). `foot`: độ sâu chôn dưới gốc đo cửa sổ. */
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, foot: number, c: RGB, style: number, seed: number, across: number, face: number, y0b = y0, y1b = y1) {
    const l = Math.hypot(bx - ax, bz - az); if (l < 0.05) return; const n = [(bz - az) / l, 0, -(bx - ax) / l], h = y1 - y0 - foot, d = [l, h, seed, style], nb = [across, face], a = this.v(ax, y0, az, n, c, -l / 2, -foot, d, nb); this.v(bx, y0b, bz, n, c, l / 2, -foot, d, nb); this.v(ax, y1, az, n, c, -l / 2, h, d, nb); this.v(bx, y1b, bz, n, c, l / 2, h, d, nb); this.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  done(): Geo { return { pos: this.pos.done(), nor: Int8Array.from(this.nor.done()), col: Uint8Array.from(this.col.done()), uv: this.uv.done(), dim: this.dim.done(), nb: this.nb.done(), idx: Uint32Array.from(this.idx) }; }
}
class Rows { a = new Grow(); b = new Grow(); c = new Grow(); d = new Grow(); done(): Many { return { a: this.a.done(), b: this.b.done(), c: this.c.done(), d: this.d.done() }; } }
class Chunks { k: Grow[] = Array.from({ length: 16 }, () => new Grow(64)); constructor(readonly size: number) {} add(x: number, z: number, ...v: number[]) { this.k[Math.min(3, Math.max(0, Math.floor(z / 250))) * 4 + Math.min(3, Math.max(0, Math.floor(x / 250)))].push(...v); } done(): Scatter { const at = new Uint32Array(17); let n = 0; this.k.forEach((g, i) => { at[i] = n / this.size; n += g.n; }); at[16] = n / this.size; const v = new Float32Array(n); let o = 0; for (const g of this.k) { v.set(g.b.subarray(0, g.n), o); o += g.n; } return { v, at }; } }

const signed = (r: Ring) => { let s = 0; for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) s += r[k] * r[i + 1] - r[i] * r[k + 1]; return s / 2; };
export const within = (r: Ring, x: number, z: number) => { let o = false; for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) if (r[i + 1] > z !== r[k + 1] > z && x < ((r[k] - r[i]) * (z - r[i + 1])) / (r[k + 1] - r[i + 1]) + r[i]) o = !o; return o; };
const corners = (x: number, z: number, w: number, d: number, a: number): Ring => { const c = Math.cos(a) / 2, s = Math.sin(a) / 2, o = new Float32Array(8); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => { o[i * 2] = x + c * w * u - s * d * v; o[i * 2 + 1] = z + s * w * u + c * d * v; }); return o; };
/** Đi dọc đường gấp khúc, cứ `step` mét gọi một lần: vị trí, hướng (đơn vị), quãng đã đi. */
function walk(p: Ring, step: number, start: number, f: (x: number, z: number, ux: number, uz: number, s: number, i: number, t: number) => void) { let next = start, s = 0; for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.hypot(dx, dz); if (l < 1e-3) continue; while (next <= s + l) { const t = (next - s) / l; f(p[i - 2] + dx * t, p[i - 1] + dz * t, dx / l, dz / l, next, i / 2 - 1, t); next += step; } s += l; } return s; }
/** Hai mép của dải rộng 2·half chạy theo đường gấp khúc, góc nối vát theo đường phân giác. */
function sides(p: Ring, half: number) { const n = p.length / 2, o: { x: number; z: number; nx: number; nz: number; s: number }[] = []; let s = 0; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let ux = p[b * 2] - p[i * 2], uz = p[b * 2 + 1] - p[i * 2 + 1], vx = p[i * 2] - p[a * 2], vz = p[i * 2 + 1] - p[a * 2 + 1]; const lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1; if (b === i) { ux = vx; uz = vz; } else { ux /= lu; uz /= lu; } if (a === i) { vx = ux; vz = uz; } else { vx /= lv; vz /= lv; } if (b === i) { ux = vx; uz = vz; } let tx = ux + vx, tz = uz + vz; const lt = Math.hypot(tx, tz) || 1; tx /= lt; tz /= lt; const k = half / Math.max(0.5, tx * ux + tz * uz); if (i) s += lv; o.push({ x: p[i * 2], z: p[i * 2 + 1], nx: -tz * k, nz: tx * k, s }); } return o; }

const SOFT = new Set<number>([LAND.grass, LAND.wood, LAND.garden, LAND.cemetery, LAND.pitch, LAND.farmland, LAND.sand, LAND.playground, LAND.golf, LAND.wetland]);

export function build(t: Tile, I: number, J: number, around: (di: number, dj: number) => Tile | undefined, o: BuildOptions): Payload {
  const near = o.lod === 0, n = near ? (o.lite ? 512 : 1024) : 256, g: Grid = { n, q: 1024 / n, o: -PAD }, R = near ? 8 : 24, X = I * TILE, Z = J * TILE, y = (x: number, z: number) => terrain(t.dem, x, z);
  const cleared = !near ? [] : o.clear.filter((c) => { for (let i = 0; i < c.length; i += 2) if (c[i] > X - 300 && c[i] < X + 1300 && c[i + 1] > Z - 300 && c[i + 1] < Z + 1300) return true; return within(c, X + 500, Z + 500); }), gone = (x: number, z: number) => cleared.length > 0 && cleared.some((c) => within(c, x + X, z + Z));
  // Khu dựng tay (`districts/`) tự lo nhà, cầu, cột trong vòng của nó. Cầu bị bỏ khi quá nửa số điểm nằm trong vòng. Ô xa thì vẫn giữ bản thô.
  const decks = cleared.length ? t.decks.filter((k) => { let c = 0; for (let i = 0; i < k.p.length; i += 2) if (gone(k.p[i], k.p[i + 1])) c++; return c * 4 <= k.p.length; }) : t.decks;

  // ——— Mặt nạ mặt đất: khoảng cách có dấu tới mép lòng đường, mép vỉa hè, bờ nước, mép cây xanh ———
  const N = n * n, road = new Float32Array(N).fill(R), paved = new Float32Array(N).fill(R), shore = new Float32Array(N).fill(R), green = new Float32Array(N).fill(R), wet = new Uint8Array(N), soft = new Uint8Array(N);
  for (const r of t.roads) for (let i = 2; i < r.p.length; i += 2) { const a = r.p[i - 2], b = r.p[i - 1], c = r.p[i], d = r.p[i + 1]; if (r.k <= 5) stroke(road, g, a, b, c, d, r.half, R); if (r.k > 5 || r.walk > 0.4) stroke(paved, g, a, b, c, d, r.half + r.walk, R); }
  for (const r of t.runway) for (let i = 2; i < r.p.length; i += 2) stroke(road, g, r.p[i - 2], r.p[i - 1], r.p[i], r.p[i + 1], r.half, R);
  for (const w of t.water) fill(w.rings, g, (k) => { wet[k] = 1; });
  const bank: number[][] = []; borders(t.water, wet, g, near ? 7 : 40, (a, b, c, d, s, id) => { stroke(shore, g, a, b, c, d, 0, R); if (near) bank.push([a, b, c, d, s, t.water[id].still ? 1 : 0]); });
  const lots = t.land.filter((l) => SOFT.has(l.k)); for (const l of lots) fill(l.rings, g, (k) => { soft[k] = 1; }); borders(lots, soft, g, near ? 12 : 60, (a, b, c, d) => stroke(green, g, a, b, c, d, 0, R));
  const mask = new Uint8Array(N * 4), pack = (v: number) => Math.max(0, Math.min(255, Math.round(128 + (v / R) * 127))); for (let k = 0; k < N; k++) { mask[k * 4] = pack(road[k]); mask[k * 4 + 1] = pack(paved[k]); mask[k * 4 + 2] = pack(wet[k] ? -shore[k] : shore[k]); mask[k * 4 + 3] = pack(soft[k] ? -green[k] : green[k]); }
  const kg: Grid = { n: n / 2, q: g.q * 2, o: -PAD }, kind = new Uint8Array(kg.n * kg.n); for (const l of t.land) fill(l.rings, kg, (k) => { kind[k] = l.k; });
  { const c = kind.slice(), m = kg.n; for (let j = 1; j < m - 1; j++) for (let i = 1; i < m - 1; i++) { const k = j * m + i; if (!c[k]) kind[k] = c[k - 1] || c[k + 1] || c[k - m] || c[k + m]; } }
  const px = (v: number) => Math.min(n - 1, Math.max(0, Math.floor((v + PAD) / g.q))), F = (f: Float32Array, x: number, z: number) => f[px(z) * n + px(x)], isWet = (x: number, z: number) => wet[px(z) * n + px(x)] > 0, what = (x: number, z: number) => kind[Math.min(kg.n - 1, Math.max(0, Math.floor((z + PAD) / kg.q))) * kg.n + Math.min(kg.n - 1, Math.max(0, Math.floor((x + PAD) / kg.q)))];

  // ——— Nhà ———
  const boxes = new Rows(), homes = new Rows(), solid = new Solid(), H = 8, mean = new Float32Array(H * H), cnt = new Float32Array(H * H), hc = (x: number, z: number) => Math.min(H - 1, Math.max(0, Math.floor(z / 125))) * H + Math.min(H - 1, Math.max(0, Math.floor(x / 125)));
  for (let k = 0; k < t.n; k++) { const s = t.w[k] * t.d[k], c = hc(t.x[k], t.z[k]); mean[c] += t.h[k] * s; cnt[c] += s; } for (const p of t.polys) { const s = Math.abs(signed(p.rings[0])), c = hc(p.rings[0][0], p.rings[0][1]); mean[c] += p.h * s; cnt[c] += s; }
  const urban = (x: number, z: number) => { const c = hc(x, z); return cnt[c] ? mean[c] / cnt[c] : 6; };
  const pick = (h: number, s: number, r: number, r2: number, u: number): number => {
    if (h > 68) return s > 1500 ? (r < 0.6 ? ST.glass : ST.office) : r < 0.75 ? ST.tower : ST.glass; if (h > 32) return s > 900 ? (r < 0.65 ? ST.office : ST.mansion) : u > 24 && r < 0.45 ? ST.office : ST.mansion;
    if (s > 1400 && h < 15) return r < 0.7 ? ST.prop : ST.office; if (h > 10.4) return s < 330 && u > 12.5 ? (r < 0.62 ? ST.zakkyo : r2 < 0.5 ? ST.mansion : ST.office) : s > 700 && r < 0.4 ? ST.office : ST.mansion;
    if (s > 420) return r < 0.4 ? ST.prop : r < 0.7 ? ST.office : ST.mansion; if (h < 3.9) return ST.prop; return u > 15 && r < 0.45 ? ST.zakkyo : s > 230 && r < 0.6 ? ST.mansion : ST.house;
  };
  const tint = (style: number, r: number, r2: number): RGB => { const c = WALLS[style][Math.floor(r * WALLS[style].length)], k = 0.9 + r2 * 0.18; return [c[0] * k, c[1] * k, c[2] * k]; };
  const one = (x: number, z: number, w: number, d: number, a: number, h: number, seed: number) => {
    const g0 = y(x, z), r = hash(seed + 1, Math.floor(x)), r2 = hash(Math.floor(z), seed + 3), u = urban(x, z), c = Math.cos(a) / 2, s = Math.sin(a) / 2; let lo = g0; for (const [p, q] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) lo = Math.min(lo, y(x + c * w * p - s * d * q, z + s * w * p + c * d * q)); lo -= 0.25;
    const style = pick(h, w * d, r, r2, u), col = tint(style, frac(r * 7.3), r2), sd = 0.02 + seed / 262, over = Math.min(0.98, (u * 1.05) / 250), foot = g0 - lo;
    if (style === ST.house && h < 12) { let rot = a, W = w, D = d; if (D > W) { [W, D] = [D, W]; rot += Math.PI / 2; } const roof = Math.min(h * 0.34, Math.max(0.9, D * (0.2 + r2 * 0.12))), ridge = r < 0.45 ? W / 2 : Math.max(0, (W - D) / 2 + 0.2), tile = TILES[Math.floor(frac(r * 13.7) * TILES.length)]; homes.a.push(x, lo, z, -rot); homes.b.push(W, h - roof + foot, D, sd); homes.c.push(col[0], col[1], col[2], style + over); homes.d.push(foot, roof, ridge, tile[0], tile[1], tile[2]); return; }
    boxes.a.push(x, lo, z, -a); boxes.b.push(w, h + foot, d, sd); boxes.c.push(col[0], col[1], col[2], style + over); boxes.d.push(foot);
  };
  for (let k = 0; k < t.n; k++) { if (gone(t.x[k], t.z[k]) || (!near && t.w[k] * t.d[k] < 34 && t.h[k] < 8)) continue; one(t.x[k], t.z[k], t.w[k], t.d[k], t.a[k], t.h[k], t.seed[k]); }
  const extrude = (rings: Ring[], h: number, seed: number) => {
    const r0 = rings[0], S = Math.abs(signed(r0)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, lo = 1e9, sum = 0; for (let i = 0; i < r0.length; i += 2) { x0 = Math.min(x0, r0[i]); x1 = Math.max(x1, r0[i]); z0 = Math.min(z0, r0[i + 1]); z1 = Math.max(z1, r0[i + 1]); const v = y(r0[i], r0[i + 1]); lo = Math.min(lo, v); sum += v; }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = hash(seed + 1, Math.floor(cx)), r2 = hash(Math.floor(cz), seed + 3), u = urban(cx, cz), g0 = sum / (r0.length / 2), st0 = pick(h, S, r, r2, u), style = st0 === ST.house && h > 9.5 ? ST.mansion : st0, col = tint(style, frac(r * 7.3), r2), sd = 0.02 + seed / 262, top = g0 + h; lo -= 0.25;
    for (const q of rings) { const dir = signed(q) > 0 === (q === r0) ? 1 : -1; for (let i = 0, k = q.length - 2; i < q.length; k = i, i += 2) { const a = dir > 0 ? k : i, b = dir > 0 ? i : k, l = Math.hypot(q[b] - q[a], q[b + 1] - q[a + 1]); solid.wall(q[a], q[a + 1], q[b], q[b + 1], lo, top, g0 - lo, col, style, sd, Math.min(240, u * 1.05), l > 5.5 ? 0 : 1); } }
    const flat: number[] = [], holes: number[] = []; for (const q of rings) { if (flat.length) holes.push(flat.length / 2); for (const v of q) flat.push(v); } const base = solid.pos.n / 3, dim = [x1 - x0, z1 - z0, sd, style === ST.house ? ST.prop : style], roofC = style === ST.house || style === ST.prop ? TILES[Math.floor(frac(r * 13.7) * TILES.length)] : col; for (let i = 0; i < flat.length; i += 2) solid.v(flat[i], top, flat[i + 1], [0, 1, 0], roofC, flat[i] - cx, flat[i + 1] - cz, dim, [u, 2]); const tri = earcut(flat, holes, 2); for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]], up = (flat[c * 2] - flat[a * 2]) * (flat[b * 2 + 1] - flat[a * 2 + 1]) - (flat[c * 2 + 1] - flat[a * 2 + 1]) * (flat[b * 2] - flat[a * 2]); if (up > 0) solid.idx.push(base + a, base + b, base + c); else solid.idx.push(base + a, base + c, base + b); }
  };
  for (const p of t.polys) {
    const r = p.rings[0], S = Math.abs(signed(r)); let cx = 0, cz = 0; for (let i = 0; i < r.length; i += 2) { cx += r[i]; cz += r[i + 1]; } cx /= r.length / 2; cz /= r.length / 2; if (gone(cx, cz)) continue;
    if (near || S > 700) { extrude(p.rings, p.h, p.seed); continue; } if (S < 34) continue;
    let best = 0, a = 0; for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) { const l = Math.hypot(r[i] - r[k], r[i + 1] - r[k + 1]); if (l > best) { best = l; a = Math.atan2(r[i + 1] - r[k + 1], r[i] - r[k]); } } const c = Math.cos(a), s = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < r.length; i += 2) { const u = r[i] * c + r[i + 1] * s, v = -r[i] * s + r[i + 1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const w = u1 - u0, d = v1 - v0, k = Math.sqrt(S / (w * d)), u = (u0 + u1) / 2, v = (v0 + v1) / 2; one(u * c - v * s, u * s + v * c, w * k, d * k, a, p.h, p.seed);
  }

  // ——— Cầu, cầu cạn, đường ray ———
  const post = (x: number, z: number, w: number, d: number, a: number, y0: number, y1: number, c = CONCRETE) => { boxes.a.push(x, y0, z, -a); boxes.b.push(w, y1 - y0, d, 0.37); boxes.c.push(c[0], c[1], c[2], ST.prop + 0.02); boxes.d.push(0); }, piers: [number, number, number, number, number][] = [];
  for (const k of decks) {
    const e = sides(k.p, k.half), rail = k.kind === DECK.rail, mono = k.kind === DECK.mono, thick = mono ? 1.5 : k.kind === DECK.foot ? 0.6 : 1.5, lip = mono ? 0 : rail ? 0.9 : k.kind === DECK.motorway ? 1.05 : 1, st = k.kind === DECK.motorway ? ST.deck : rail ? ST.track : mono ? ST.prop : ST.lane, c = mono ? KERB : CONCRETE, sd = frac(k.p[0] * 0.37 + k.up * 0.21);
    for (let i = 1; i < e.length; i++) {
      const a = e[i - 1], b = e[i], ya = k.y[i - 1], yb = k.y[i], dir = Math.atan2(b.x - a.x, b.z - a.z), dim = [k.half * 2, 10, sd, st], nb = [dir, 2], up = [0, 1, 0], v = solid.pos.n / 3, w = k.half; if (Math.hypot(b.x - a.x, b.z - a.z) < 0.05) continue;
      solid.v(a.x + a.nx, ya, a.z + a.nz, up, c, -w, a.s, dim, nb); solid.v(a.x - a.nx, ya, a.z - a.nz, up, c, w, a.s, dim, nb); solid.v(b.x + b.nx, yb, b.z + b.nz, up, c, -w, b.s, dim, nb); solid.v(b.x - b.nx, yb, b.z - b.nz, up, c, w, b.s, dim, nb); solid.idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
      solid.wall(b.x + b.nx, b.z + b.nz, a.x + a.nx, a.z + a.nz, yb - thick, yb + lip, 0, c, ST.deck, sd, 0, 0, ya - thick, ya + lip); solid.wall(a.x - a.nx, a.z - a.nz, b.x - b.nx, b.z - b.nz, ya - thick, ya + lip, 0, c, ST.deck, sd, 0, 0, yb - thick, yb + lip);
      if (near) { const f = (w - 0.22) / w; if (lip) { solid.wall(a.x + a.nx * f, a.z + a.nz * f, b.x + b.nx * f, b.z + b.nz * f, ya, ya + lip, 0, c, ST.deck, sd, 0, 0, yb, yb + lip); solid.wall(b.x - b.nx * f, b.z - b.nz * f, a.x - a.nx * f, a.z - a.nz * f, yb, yb + lip, 0, c, ST.deck, sd, 0, 0, ya, ya + lip); } const q = solid.pos.n / 3, dn = [0, -1, 0], pd = [w * 2, 10, sd, ST.prop], pn = [0, 2]; solid.v(a.x + a.nx, ya - thick, a.z + a.nz, dn, c, -w, a.s, pd, pn); solid.v(a.x - a.nx, ya - thick, a.z - a.nz, dn, c, w, a.s, pd, pn); solid.v(b.x + b.nx, yb - thick, b.z + b.nz, dn, c, -w, b.s, pd, pn); solid.v(b.x - b.nx, yb - thick, b.z - b.nz, dn, c, w, b.s, pd, pn); solid.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
    if (k.kind !== DECK.foot) walk(k.p, k.kind === DECK.motorway ? 34 : 22, 8 + hash(k.p[0], k.p[1]) * 6, (x0, z0, ux, uz, _s, i, tt) => {
      const top = k.y[i] + (k.y[i + 1] - k.y[i]) * tt - thick; for (const m of cleared.length ? [0, 5, -5, 9, -9, 13, -13, 17, -17] : [0, 5, -5, 9]) { const x = x0 + ux * m, z = z0 + uz * m, f = y(x, z); if (gone(x, z) || x < 1 || z < 1 || x > TILE - 1 || z > TILE - 1 || top - f < 2.6 || (F(road, x, z) < 1.2 && !isWet(x, z))) continue; const a = Math.atan2(uz, ux), w = mono ? 1 : k.kind === DECK.motorway ? 2.3 : 1.5; post(x, z, w, w, a, f - (isWet(x, z) ? 6 : 0.4), top - 1.1); if (!mono) post(x, z, w * 0.95, k.half * 1.8, a, top - 1.2, top + 0.02); piers.push([x, z, w, a, top]); return; }
    });
  }
  for (const r of t.rails) { if (gone(r.p[0], r.p[1])) continue; const w = r.kind === 1 ? 1.35 : 1.75, e = sides(r.p, w); let prev = -1; const dim = [w * 2, 10, 0.4, ST.track], put = (x: number, z: number, nx: number, nz: number, s: number, dir: number) => { const v = solid.pos.n / 3, up = [0, 1, 0], lift = r.kind === 1 ? 0.03 : 0.14; solid.v(x + nx, y(x + nx, z + nz) + lift, z + nz, up, BALLAST, -w, s, dim, [dir, 2]); solid.v(x - nx, y(x - nx, z - nz) + lift, z - nz, up, BALLAST, w, s, dim, [dir, 2]); if (prev >= 0) solid.idx.push(prev, v, prev + 1, prev + 1, v, v + 1); prev = v; }; for (let i = 0; i < e.length; i++) { const a = e[Math.max(0, i - 1)], b = e[i], L = b.s - a.s, m = i ? Math.max(1, Math.ceil(L / (near ? 9 : 40))) : 1; for (let q = 1; q <= m; q++) { const f = q / m; put(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, a.nx + (b.nx - a.nx) * f, a.nz + (b.nz - a.nz) * f, a.s + L * f, Math.atan2(b.x - a.x, b.z - a.z)); } } }

  // ——— Cây ———
  const trees = new Chunks(6), TREE: Record<number, [number, number]> = { [LAND.wood]: [0.62, 0.06], [LAND.grass]: [0.24, 0.42], [LAND.garden]: [0.4, 0.3], [LAND.cemetery]: [0.12, 0.35], [LAND.golf]: [0.1, 0.1], [LAND.playground]: [0.14, 0.4], [LAND.school]: [0.03, 0.8], [LAND.plaza]: [0.05, 0.3] }, step = (near ? 8.5 : 14) * (o.lite ? 1.25 : 1);
  // Chiều cao nhà quanh từng điểm (mét, tối đa 255), gồm cả nhà của ô bên cạnh lấn sang
  const tall = near ? new Uint8Array(N) : null, tiles: [Tile, number, number][] = []; if (near) for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const q = di || dj ? around(di, dj) : t; if (q) tiles.push([q, di * TILE, dj * TILE]); }
  const reach = (q: Tile, dx: number, dz: number, m: number, f: (rings: Ring[], h: number, x: number, z: number) => void) => { for (let k = 0; k < q.n; k++) { const x = q.x[k] + dx, z = q.z[k] + dz, e = (q.w[k] + q.d[k]) / 2; if (x < -m - e || z < -m - e || x > TILE + m + e || z > TILE + m + e || gone(x, z)) continue; f([corners(q.x[k], q.z[k], q.w[k], q.d[k], q.a[k])], q.h[k], q.x[k], q.z[k]); } for (const p of q.polys) { const r = p.rings[0]; let hit = false; for (let i = 0; i < r.length && !hit; i += 2) hit = r[i] + dx > -m && r[i] + dx < TILE + m && r[i + 1] + dz > -m && r[i + 1] + dz < TILE + m; if (hit && !gone(r[0] + dx, r[1] + dz)) f(p.rings, p.h, r[0], r[1]); } };
  if (tall) for (const [q, dx, dz] of tiles) reach(q, dx, dz, PAD, (rings, h) => { const v = Math.min(255, Math.max(1, Math.round(h))); fill(rings, g, (k) => { if (tall[k] < v) tall[k] = v; }, dx, dz); });
  const free = (x: number, z: number, m: number) => { if (!tall) return true; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (tall[px(z + b * m) * n + px(x + a * m)]) return false; return true; };
  for (let a = 0; a * step < TILE; a++) for (let b = 0; b * step < TILE; b++) { const x = (a + hash(a + X, b + Z)) * step, z = (b + hash(b + Z, a + X + 9)) * step; if (x >= TILE || z >= TILE) continue; const p = TREE[what(x, z)]; if (!p) continue; const r = hash(a * 3 + X, b * 7 + Z); if (r > p[0] * (near ? 1 : 1.6) || F(road, x, z) < 1.4 || F(shore, x, z) < 1.5 || isWet(x, z) || F(paved, x, z) < 0.6 || !free(x, z, 2.2) || gone(x, z)) continue; const s = (what(x, z) === LAND.wood ? 5.4 : 4.2) * (0.75 + hash(b, a + Z) * 0.6) * (near ? 1 : 1.5); trees.add(x, z, x, y(x, z), z, s, hash(a + 5, b + 1), hash(a + Z, b + 77) < p[1] ? 1 : 0); }
  for (const r of t.roads) if (r.k >= 1 && r.k <= 3 && r.walk > 1.4) { const pink = hash(Math.floor(r.p[0] / 200), Math.floor(r.p[1] / 200)) < 0.3 ? 1 : 0; for (const s of [-1, 1]) walk(r.p, (near ? 10 : 20) * (o.lite ? 1.4 : 1), 4, (x0, z0, ux, uz) => { const m = (r.half + 0.85) * s, x = x0 - uz * m, z = z0 + ux * m; if (x < 0 || z < 0 || x >= TILE || z >= TILE || F(road, x, z) < 0.5 || isWet(x, z) || !free(x, z, 1.6) || gone(x, z)) return; trees.add(x, z, x, y(x, z), z, 2.7 + hash(x, z) * 0.9, hash(z, x), pink); }); }

  const out: Payload = { i: I, j: J, lod: o.lod, dem: t.dem, level: t.level, n: t.n + t.polys.length, mask, kind, shade: null, shadeN: 0, boxes: boxes.done(), homes: homes.done(), solid: null as unknown as Geo, trees: trees.done(), marks: null, poles: null, lamps: null, signals: null, wires: null, tall, block: null, spans: new Float32Array(0) };
  { const s = new Grow(64); for (const k of decks) if (k.kind === DECK.road || k.kind === DECK.foot) for (let i = 2; i < k.p.length; i += 2) s.push(k.p[i - 2], k.p[i - 1], k.p[i], k.p[i + 1], k.half); out.spans = s.done(); }
  if (!near) { out.solid = solid.done(); return out; }

  // ——— Bờ nước: kè, gờ đá, lan can ———
  const deckAt = (x: number, z: number, m: number) => decks.some((k) => { if (k.kind !== DECK.road && k.kind !== DECK.foot) return false; for (let i = 2; i < k.p.length; i += 2) { const dx = k.p[i] - k.p[i - 2], dz = k.p[i + 1] - k.p[i - 1], u = Math.max(0, Math.min(1, ((x - k.p[i - 2]) * dx + (z - k.p[i - 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - k.p[i - 2] - dx * u, z - k.p[i - 1] - dz * u) < k.half + m) return true; } return false; });
  if (t.level) for (const [ax, az, bx, bz, s, still] of bank) {
    if (Math.max(ax, bx) < 0 || Math.max(az, bz) < 0 || Math.min(ax, bx) > TILE || Math.min(az, bz) > TILE) continue; const [x0, z0, x1, z1] = s ? [ax, az, bx, bz] : [bx, bz, ax, az], l = Math.hypot(x1 - x0, z1 - z0), nx = (z1 - z0) / l, nz = -(x1 - x0) / l; // nước ở bên trái hướng đi: (nx, nz) hướng vào bờ
    const ya = y(x0 + nx, z0 + nz), yb = y(x1 + nx, z1 + nz), lo = Math.min(waterLevel(t.level, x0, z0), waterLevel(t.level, x1, z1)) - 1.4, c = still ? STONE : KERB, w = still ? 0.45 : 0.4, mouth = deckAt((x0 + x1) / 2, (z0 + z1) / 2, 1) || gone((x0 + x1) / 2, (z0 + z1) / 2), up = mouth ? -0.06 : still ? 0.12 : 0.22, sd = 0.3; // đầu cầu thì không có gờ và lan can chắn ngang
    solid.wall(x1, z1, x0, z0, lo, yb + up, 0, c, ST.prop, sd, 0, 1, lo, ya + up); if (mouth) continue;
    solid.wall(x0 + nx * w, z0 + nz * w, x1 + nx * w, z1 + nz * w, ya - 0.3, ya + up, 0, c, ST.prop, sd, 0, 1, yb - 0.3, yb + up); const v = solid.pos.n / 3, dim = [l, w, sd, ST.prop], u3 = [0, 1, 0]; solid.v(x0, ya + up, z0, u3, c, 0, 0, dim, [0, 2]); solid.v(x1, yb + up, z1, u3, c, l, 0, dim, [0, 2]); solid.v(x0 + nx * w, ya + up, z0 + nz * w, u3, c, 0, w, dim, [0, 2]); solid.v(x1 + nx * w, yb + up, z1 + nz * w, u3, c, l, w, dim, [0, 2]); solid.idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    if (!still) { const f = w * 0.5, G: RGB = [0.32, 0.36, 0.36]; solid.wall(x0 + nx * f, z0 + nz * f, x1 + nx * f, z1 + nz * f, ya + up, ya + up + 0.95, 0, G, ST.fence, sd, 0, 0, yb + up, yb + up + 0.95); solid.wall(x1 + nx * f, z1 + nz * f, x0 + nx * f, z0 + nz * f, yb + up, yb + up + 0.95, 0, G, ST.fence, sd, 0, 0, ya + up, ya + up + 0.95); }
  }
  out.solid = solid.done();

  // ——— Vạch đường, nắp cống gang thường ———
  const mp = new Grow(), mm = new Grow(), mc: number[] = [], mi: number[] = [], WHITE = [225, 225, 218], AMBER = [226, 160, 52], IRON = [70, 68, 64], LIFT = 0.028;
  const tape = (p: Ring, off: number, half: number, kindOf: number, col: number[], s0 = 0) => { const e = sides(p, 1); let prev = -1; const put = (x: number, z: number, nx: number, nz: number, s: number) => { const v = mp.n / 3; for (const h of [off - half, off + half]) { const a = x + nx * h, b = z + nz * h; mp.push(a, y(a, b) + LIFT, b); mm.push(kindOf, h - off, s + s0); mc.push(...col, 255); } if (prev >= 0) mi.push(prev, prev + 1, v, prev + 1, v + 1, v); prev = v; }; for (let i = 0; i < e.length; i++) { const a = e[Math.max(0, i - 1)], b = e[i], L = b.s - a.s, m = i ? Math.max(1, Math.ceil(L / 5)) : 1; for (let q = 1; q <= m; q++) { const f = q / m; put(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, a.nx + (b.nx - a.nx) * f, a.nz + (b.nz - a.nz) * f, a.s + L * f); } } };
  const inner = (r: { p: Ring }) => { const m = Math.floor(r.p.length / 4) * 2; return r.p[m] >= 0 && r.p[m] < TILE && r.p[m + 1] >= 0 && r.p[m + 1] < TILE; };
  /** Bớt hai đầu đường ở ngã tư lớn để vạch tim đường không chạy qua giữa ngã tư. */
  const outside = (x: number, z: number) => !t.junctions.some((q) => Math.hypot(q.x - x, q.z - z) < Math.max(...q.arms.map((a) => Math.hypot(a.x - q.x, a.z - q.z))) + 4);
  const pieces = (p: Ring): Ring[] => { const o2: number[][] = []; let cur: number[] | null = null; const n2 = p.length / 2; for (let i = 1; i < n2; i++) { const ax = p[i * 2 - 2], az = p[i * 2 - 1], bx = p[i * 2], bz = p[i * 2 + 1], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 5)); for (let q = i === 1 ? 0 : 1; q <= m; q++) { const x = ax + ((bx - ax) * q) / m, z = az + ((bz - az) * q) / m; if (outside(x, z)) { if (!cur) o2.push((cur = [])); cur.push(x, z); } else cur = null; } } return o2.filter((q) => q.length > 3).map((q) => new Float32Array(q)); };
  const poles = new Chunks(4), lamps = new Chunks(4), signals = new Chunks(5), wires = new Chunks(3), ok = (x: number, z: number) => x >= 0 && z >= 0 && x < TILE && z < TILE && !isWet(x, z) && !gone(x, z);
  for (const r of t.roads) {
    if (!inner(r) || gone(r.p[0], r.p[1])) continue;
    if (r.k >= 1 && r.k <= 3 && !r.ramp) for (const p of pieces(r.p)) {
      if (!r.one) { tape(p, 0, 0.075, r.k === 3 && r.half < 3.4 ? MARK.dash : MARK.solid, r.half > 5 ? AMBER : WHITE); if (r.half > 6.2) for (const s of [-1, 1]) tape(p, (r.half / 2 + 0.2) * s, 0.075, MARK.dash, WHITE); }
      else { const lanes = Math.max(1, Math.round((r.half * 2) / 3.3)); for (let k = 1; k < lanes; k++) tape(p, -r.half + (r.half * 2 * k) / lanes, 0.075, MARK.dash, WHITE); }
    }
    if (r.k >= 2 && r.k <= 5) walk(r.p, 38, 6 + hash(r.p[0], r.p[1]) * 26, (x0, z0, ux, uz, s) => { const m = (hash(s, r.p[0]) - 0.5) * r.half, x = x0 - uz * m, z = z0 + ux * m; if (!ok(x, z)) return; const v = mp.n / 3, h = 0.33; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = x + ux * a * h - uz * b * h, q = z + uz * a * h + ux * b * h; mp.push(p, y(p, q) + LIFT * 0.6, q); mm.push(MARK.iron, a, b); mc.push(...IRON, 255); } mi.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); });
    if (r.k === 4 && r.half > 1.55) { const s = hash(r.p[1], r.p[0]) < 0.5 ? 1 : -1; let last: number[] | null = null; walk(r.p, 31, 5, (x0, z0, ux, uz) => { const m = (r.half - 0.05) * s, x = x0 - uz * m, z = z0 + ux * m; if (!ok(x, z) || F(road, x, z) < -0.7 || !free(x, z, 0.4)) { last = null; return; } const f = y(x, z); poles.add(x, z, x, f, z, Math.atan2(ux, uz)); if (last && Math.hypot(last[0] - x, last[2] - z) < 48) for (const [h, side] of [[8.9, -0.8], [8.9, 0.8], [7.4, 0.12], [6.5, -0.1]]) { const px1 = last[0] - uz * side, pz1 = last[2] + ux * side, qx = x - uz * side, qz = z + ux * side, y0 = last[1] + h, y1 = f + h; let ax = px1, ay = y0, az = pz1; for (let q = 1; q <= 5; q++) { const e = q / 5, bx = px1 + (qx - px1) * e, by = y0 + (y1 - y0) * e - 4 * e * (1 - e) * 0.55, bz = pz1 + (qz - pz1) * e; wires.add(last[0], last[2], ax, ay, az, bx, by, bz); ax = bx; ay = by; az = bz; } } last = [x, f, z]; }); }
    if (r.k >= 1 && r.k <= 3) for (const s of r.one ? [1] : [1, -1]) walk(r.p, 34, 12 + (s > 0 ? 0 : 17), (x0, z0, ux, uz) => { const m = (r.half + 0.55) * s, x = x0 - uz * m, z = z0 + ux * m; if (!ok(x, z) || F(road, x, z) < 0.2 || !free(x, z, 0.5)) return; lamps.add(x, z, x, y(x, z), z, Math.atan2(uz * s, -ux * s)); });
  }
  for (const q of t.junctions) for (const a of q.arms) {
    if (!ok(a.x, a.z)) continue; const c = Math.cos(a.a), s = Math.sin(a.a), v = mp.n / 3, m = 6; if (F(road, a.x, a.z) > -0.8) continue;
    // Vạch qua đường nằm ngang lòng đường, cách tâm ngã tư đúng bằng mép đường cắt ngang
    for (let k = 0; k <= m; k++) for (const e of [0, 3.6]) { const h = -a.half + 0.35 + ((a.half * 2 - 0.7) * k) / m, x = a.x + c * e - s * h, z = a.z + s * e + c * h; mp.push(x, y(x, z) + LIFT, z); mm.push(MARK.zebra, h, e); mc.push(...WHITE, 255); if (k) { const b = v + k * 2; mi.push(b - 2, b, b - 1, b - 1, b, b + 1); } }
    if (a.big) { const e = 5.6, w = mp.n / 3; for (const [h, f] of [[0.15, 0], [a.half - 0.4, 0], [0.15, 0.42], [a.half - 0.4, 0.42]]) { const x = a.x + c * (e + f) + s * h, z = a.z + s * (e + f) - c * h; mp.push(x, y(x, z) + LIFT, z); mm.push(MARK.solid, 0, 0); mc.push(...WHITE, 255); } mi.push(w, w + 1, w + 2, w + 1, w + 3, w + 2, w, w + 2, w + 1, w + 1, w + 2, w + 3); }
    const m2 = a.half + 0.7, x = a.x + c * 4.6 + s * m2, z = a.z + s * 4.6 - c * m2; if (a.big && ok(x, z) && free(x, z, 0.4)) signals.add(x, z, x, y(x, z), z, Math.atan2(c, s), Math.abs(c) > 0.707 ? 1 : 0);
  }
  out.marks = { pos: mp.done(), m: mm.done(), col: Uint8Array.from(mc), idx: Uint32Array.from(mi) }; out.poles = poles.done(); out.lamps = lamps.done(); out.signals = signals.done(); out.wires = wires.done();

  // ——— Bóng nắng của bốn buổi (kênh thứ tư là độ thoáng: ngõ hẹp tối hơn) ———
  {
    const q = 2, S = 512, M = 80, W = S + M * 2, sg: Grid = { n: W, q, o: -PAD - M * q }, top = new Float32Array(W * W).fill(-1e4), sh = new Float32Array(W * W), shade = new Uint8Array(S * S * 4);
    for (const [a, dx, dz] of tiles) reach(a, dx, dz, M * q, (rings, h, x, z) => { const v = terrain(a.dem, x, z) + h; fill(rings, sg, (k) => { if (top[k] < v) top[k] = v; }, dx, dz); });
    const gy = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) gy[j * S + i] = y(sg.o + (i + M + 0.5) * q, sg.o + (j + M + 0.5) * q);
    for (let c = 0; c < 3; c++) { sweep(top, W, q, o.suns[c], sh); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const d = sh[(j + M) * W + i + M] - gy[j * S + i]; shade[(j * S + i) * 4 + c] = d < -0.4 ? 255 : d > 1.4 ? 0 : 255 * (1 - (d + 0.4) / 1.8); } }
    const occ = new Float32Array(W * W), tmp = new Float32Array(W * W), r = 4; for (let k = 0; k < occ.length; k++) occ[k] = top[k] > -999 ? 1 : 0; for (const [src, dst, st] of [[occ, tmp, 1], [tmp, occ, W]] as const) for (let a = 0; a < W; a++) { const at = (b: number) => (st === 1 ? a * W + b : b * W + a); let s = 0; for (let b = 0; b < r; b++) s += src[at(b)]; for (let b = 0; b < W; b++) { if (b + r < W) s += src[at(b + r)]; if (b - r - 1 >= 0) s -= src[at(b - r - 1)]; dst[at(b)] = s / (2 * r + 1); } }
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) shade[(j * S + i) * 4 + 3] = 255 * (1 - 0.6 * Math.min(1, occ[(j + M) * W + i + M] * 1.15)); out.shade = shade; out.shadeN = S;
  }

  // ——— Khối chặn: hộp xoay (0), cạnh tường (1), mặt cầu đi được (2) ———
  {
    const C = 16, K = 72, o0 = -76, vals = new Grow(), kinds: number[] = [], cells: number[][] = Array.from({ length: K * K }, () => []);
    const put = (kd: number, x0: number, z0: number, x1: number, z1: number, ...v: number[]) => { const id = kinds.length; kinds.push(kd); while (v.length < 8) v.push(0); vals.push(...v); for (let j = Math.max(0, Math.floor((z0 - 0.6 - o0) / C)); j <= Math.min(K - 1, Math.floor((z1 + 0.6 - o0) / C)); j++) for (let i = Math.max(0, Math.floor((x0 - 0.6 - o0) / C)); i <= Math.min(K - 1, Math.floor((x1 + 0.6 - o0) / C)); i++) cells[j * K + i].push(id); };
    const hull = (x: number, z: number, w: number, d: number, a: number, top: number) => { const c = Math.cos(a), s = Math.sin(a), ex = (Math.abs(c) * w + Math.abs(s) * d) / 2, ez = (Math.abs(s) * w + Math.abs(c) * d) / 2; put(0, x - ex, z - ez, x + ex, z + ez, x, z, w / 2, d / 2, c, s, top); };
    for (let k = 0; k < t.n; k++) if (!gone(t.x[k], t.z[k])) hull(t.x[k], t.z[k], t.w[k], t.d[k], t.a[k], y(t.x[k], t.z[k]) + t.h[k]);
    for (const p of t.polys) { if (gone(p.rings[0][0], p.rings[0][1])) continue; const top = y(p.rings[0][0], p.rings[0][1]) + p.h; for (const r of p.rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) put(1, Math.min(r[k], r[i]), Math.min(r[k + 1], r[i + 1]), Math.max(r[k], r[i]), Math.max(r[k + 1], r[i + 1]), r[k], r[k + 1], r[i], r[i + 1], top); }
    for (const [x, z, w, a, top] of piers) hull(x, z, w, w, a, top);
    for (const k of decks) if (k.kind === DECK.road || k.kind === DECK.foot) for (let i = 2; i < k.p.length; i += 2) { const m = k.half; put(2, Math.min(k.p[i - 2], k.p[i]) - m, Math.min(k.p[i - 1], k.p[i + 1]) - m, Math.max(k.p[i - 2], k.p[i]) + m, Math.max(k.p[i - 1], k.p[i + 1]) + m, k.p[i - 2], k.p[i - 1], k.p[i], k.p[i + 1], k.y[i / 2 - 1], k.y[i / 2], m); }
    const from = new Uint32Array(K * K + 1); let c = 0; cells.forEach((l, i) => { from[i] = c; c += l.length; }); from[K * K] = c; const list = new Uint32Array(c); c = 0; for (const l of cells) for (const v of l) list[c++] = v; out.block = { from, list, kind: Uint8Array.from(kinds), v: vals.done() };
  }
  return out;
}

/** Các bộ đệm của một gói, để chuyển quyền sở hữu sang luồng chính thay vì chép. */
export function buffers(p: Payload): Transferable[] { const s = new Set<ArrayBuffer>(), go = (v: unknown): void => { if (ArrayBuffer.isView(v)) s.add(v.buffer as ArrayBuffer); else if (v && typeof v === 'object') Object.values(v).forEach(go); }; go(p); return [...s]; }
export const CELLS = { size: 16, count: 72, origin: -76 };
export { GRID, STEP };
