import * as THREE from 'three';
import { GRID, STEP, TILE, waterLevel } from './format';
import { CELLS, type Geo, type Payload } from './build';
import { BOX_GEO, HOME_GEO, TREE_DOT, TREE_FAR, type Materials } from './material';
import { many } from './city';
import { terrain } from './format';

/** Một ô 1 km đã lên GPU. Giữ lại mảng số để hỏi độ cao, nước, tường, mặt cầu mà không cần tới GPU. */
export class TileView {
  readonly group = new THREE.Group();
  readonly lod: 0 | 1;
  private own: { dispose(): void }[] = [];
  private maskN: number;
  constructor(readonly p: Payload, m: Materials, private aniso: number) {
    this.lod = p.lod; this.maskN = Math.round(Math.sqrt(p.mask.length / 4)); this.group.position.set(p.i * TILE, 0, p.j * TILE); this.group.name = `tile ${p.i}_${p.j}`;
    let lo = 1e9, hi = -1e9; for (const v of p.dem) { if (v < lo) lo = v; if (v > hi) hi = v; } const ball = new THREE.Sphere(new THREE.Vector3(TILE / 2, (lo + hi) / 2 + 20, TILE / 2), 740 + (hi - lo) / 2 + 40), near = p.lod === 0;
    const tex = (d: Uint8Array, n: number, soft: boolean) => { const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, n, n, d.length / n / n === 4 ? THREE.RGBAFormat : THREE.RedFormat); t.magFilter = soft ? THREE.LinearFilter : THREE.NearestFilter; t.minFilter = soft ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter; t.generateMipmaps = soft; t.anisotropy = soft ? this.aniso : 1; t.unpackAlignment = 1; t.needsUpdate = true; this.own.push(t); return { value: t }; };
    const own = { tMask: tex(p.mask, this.maskN, true), tKind: tex(p.kind, Math.sqrt(p.kind.length), false), tShade: p.shade ? tex(p.shade, p.shadeN, true) : { value: null }, uRange: { value: near ? 8 : 24 } };
    const add = (g: THREE.BufferGeometry, mat: THREE.Material, name: string, order = 0, mine = false) => { const o = new THREE.Mesh(g, mat); o.name = name; o.renderOrder = order; o.matrixAutoUpdate = false; g.boundingSphere ??= ball; this.own.push(g); if (mine) this.own.push(mat); this.group.add(o); return o; };
    // Mặt đất vẽ sau nhà để phần bị nhà che khỏi tốn công tô
    const land = add(this.land(near ? 1 : 2), m.ground(own, near), 'ground', 2, true); land.receiveShadow = true;
    if (p.boxes.a.length) add(many(BOX_GEO, { iA: [p.boxes.a, 4], iB: [p.boxes.b, 4], iC: [p.boxes.c, 4], iD: [p.boxes.d, 1] }, p.boxes.a.length / 4, ball), near ? m.box : m.boxFar, 'boxes');
    if (p.homes.a.length) { const d = new THREE.InstancedInterleavedBuffer(p.homes.d, 6); add(many(HOME_GEO, { iA: [p.homes.a, 4], iB: [p.homes.b, 4], iC: [p.homes.c, 4], iD: new THREE.InterleavedBufferAttribute(d, 3, 0), iE: new THREE.InterleavedBufferAttribute(d, 3, 3) }, p.homes.a.length / 4, ball), near ? m.home : m.homeFar, 'homes'); }
    if (p.solid.idx.length) add(solid(p.solid), near ? m.solid : m.solidFar, 'solid');
    if (p.trees.v.length) { const n = p.trees.v.length / 6, d = new THREE.InstancedInterleavedBuffer(p.trees.v, 6); add(many(near ? TREE_FAR : TREE_DOT, { iA: new THREE.InterleavedBufferAttribute(d, 4, 0), iB: new THREE.InterleavedBufferAttribute(d, 2, 4) }, n, ball), near ? m.treeFar : m.tree, 'trees', 1); }
    if (p.level) { const g = this.water(p.level); if (g) add(g, m.water(own), 'water', 3, true); }
    if (p.marks?.idx.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.marks.pos, 3)); g.setAttribute('aM', new THREE.BufferAttribute(p.marks.m, 3)); g.setAttribute('color', new THREE.BufferAttribute(p.marks.col, 4, true)); g.setIndex(new THREE.BufferAttribute(p.marks.idx, 1)); const o = add(g, m.marks(own), 'marks', 4, true); o.receiveShadow = true; }
    this.group.updateMatrixWorld(true);
  }
  /** Lưới địa hình 20 m, có vách rủ quanh mép để không hở khi ô bên cạnh thưa hơn. */
  private land(k: number) {
    const d = this.p.dem, n = (GRID - 1) / k + 1, pos = new Float32Array((n * n + n * 4) * 3), nor = new Float32Array(pos.length), idx: number[] = [], at = (i: number, j: number) => d[Math.min(GRID - 1, Math.max(0, j)) * GRID + Math.min(GRID - 1, Math.max(0, i))]; let c = 0;
    const put = (i: number, j: number, drop: number) => { const a = i * k, b = j * k, nx = at(a - 1, b) - at(a + 1, b), nz = at(a, b - 1) - at(a, b + 1), l = Math.hypot(nx, STEP * 2, nz); pos.set([a * STEP, at(a, b) - drop, b * STEP], c * 3); nor.set([nx / l, (STEP * 2) / l, nz / l], c * 3); return c++; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(i, j, 0); for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) { const q = j * n + i; idx.push(q - n - 1, q - 1, q - n, q - n, q - 1, q); }
    for (const [f, flip] of [[(i: number) => [i, 0], 1], [(i: number) => [i, n - 1], 0], [(i: number) => [0, i], 0], [(i: number) => [n - 1, i], 1]] as [(i: number) => number[], number][]) { let prev = -1, top = -1; for (let i = 0; i < n; i++) { const [a, b] = f(i), t = b * n + a, s = put(a, b, 8); if (prev >= 0) idx.push(...(flip ? [top, t, prev, t, s, prev] : [top, prev, t, t, prev, s])); prev = s; top = t; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
  /** Mặt nước: lưới 100 m theo mực nước; phần trùng với đất bị shader bỏ đi. */
  private water(level: Float32Array) {
    const pos: number[] = [], idx: number[] = [], id = new Map<number, number>(), v = (i: number, j: number) => { const k = j * 11 + i; let q = id.get(k); if (q === undefined) { q = pos.length / 3; pos.push(i * 100, level[k], j * 100); id.set(k, q); } return q; };
    for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) { let any = false; for (let z = 0; z <= 100 && !any; z += 4) for (let x = 0; x <= 100 && !any; x += 4) any = this.field(i * 100 + x, j * 100 + z, 2) < 0; if (!any) continue; const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); idx.push(a, c, b, b, c, d); }
    if (!idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  }
  /** Khoảng cách có dấu (mét, âm là ở trong) tới mép: 0 lòng đường, 1 vỉa hè, 2 nước, 3 cây xanh. Toạ độ trong ô. */
  field(x: number, z: number, channel: 0 | 1 | 2 | 3) { const n = this.maskN, q = 1024 / n, i = Math.min(n - 1, Math.max(0, Math.floor((x + 12) / q))), j = Math.min(n - 1, Math.max(0, Math.floor((z + 12) / q))); return ((this.p.mask[(j * n + i) * 4 + channel] - 128) / 127) * (this.lod === 0 ? 8 : 24); }
  height(x: number, z: number) { return terrain(this.p.dem, x, z); }
  water0(x: number, z: number) { return this.p.level ? waterLevel(this.p.level, x, z) : -99; }
  /** Chiều cao nhà tại một điểm; 0 là trống. */
  tall(x: number, z: number) { const n = this.maskN, q = 1024 / n, i = Math.floor((x + 12) / q), j = Math.floor((z + 12) / q); return this.p.tall && i >= 0 && j >= 0 && i < n && j < n ? this.p.tall[j * n + i] : 0; }
  /** Duyệt các khối chặn gần một điểm: kiểu và vị trí của số đo trong mảng `v`. */
  near(x: number, z: number, f: (kind: number, v: Float32Array, at: number) => void) { const b = this.p.block; if (!b) return; const i = Math.floor((x - CELLS.origin) / CELLS.size), j = Math.floor((z - CELLS.origin) / CELLS.size); if (i < 0 || j < 0 || i >= CELLS.count || j >= CELLS.count) return; const c = j * CELLS.count + i; for (let k = b.from[c]; k < b.from[c + 1]; k++) f(b.kind[b.list[k]], b.v, b.list[k] * 8); }
  dispose() { this.group.removeFromParent(); for (const o of this.own) o.dispose(); this.own = []; }
}
function solid(s: Geo) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(s.col, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(s.uv, 2)); g.setAttribute('aDim', new THREE.BufferAttribute(s.dim, 4)); g.setAttribute('aNb', new THREE.BufferAttribute(s.nb, 2)); g.setIndex(new THREE.BufferAttribute(s.idx, 1)); return g; }
