import * as THREE from 'three';
import { Kit, glowMaterial, shared, solidMaterial } from '../../kit';
import type { Scatter } from './build';
import { many } from './city';
import { TILE } from './format';
import { TREE_NEAR, type Materials } from './material';
import type { TileView } from './tile';

/*
 * Đồ vật nhỏ quanh người chơi: cột điện và dây, đèn đường, đèn tín hiệu, cây nhiều tán.
 * Mỗi loại là một mesh instancing duy nhất, xếp lại khi người chơi đi được một quãng, nên cả phố chỉ tốn vài lệnh vẽ.
 */
type Name = 'poles' | 'lamps' | 'signals';
const RADIUS: Record<Name, number> = { poles: 230, lamps: 320, signals: 320 }, MOVE = 30, TREE_R = 210, WIRE_R = 190;

const parts = (build: (k: Kit) => void): THREE.BufferGeometry[] => { const k = new Kit(); build(k); const g = k.finish(), out: THREE.BufferGeometry[] = []; g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.userData.lit = m.material === glowMaterial; out.push(m.geometry); } }); return out; };
const MODEL: Record<Name, () => THREE.BufferGeometry[]> = {
  // 電柱: cột bê tông, hai xà ngang, máy biến áp, đai sọc vàng đen chống va
  poles: () => parts((k) => { k.cyl('#a5a199', 0.11, 0.17, 10.2, 0, 0, 0, 8); for (const [y, w] of [[8.86, 2], [9.5, 1.5]]) k.box('#8b8a86', w, 0.09, 0.09, 0, y, 0); k.box('#8b8a86', 0.5, 0.08, 0.08, 0, 7.36, 0); k.cyl('#c9cdca', 0.24, 0.24, 0.72, 0.42, 7.75, 0, 8); for (const x of [-0.8, 0.8]) k.cyl('#e9e6dd', 0.04, 0.05, 0.14, x, 8.93, 0, 6); k.cyl('#e2b534', 0.178, 0.182, 0.62, 0, 0.75, 0, 8); k.cyl('#38352f', 0.18, 0.184, 0.14, 0, 0.98, 0, 8); }),
  lamps: () => parts((k) => { k.cyl('#7d8387', 0.11, 0.14, 0.9, 0, 0, 0, 8); k.cyl('#7d8387', 0.05, 0.085, 6.9, 0, 0.9, 0, 6); k.rod('#7d8387', 0.045, [0, 7.7, 0], [0, 8.1, 0.9], 5); k.rod('#7d8387', 0.045, [0, 8.1, 0.9], [0, 8.15, 1.7], 5); k.box('#7d8387', 0.28, 0.09, 0.74, 0, 8.13, 1.9); k.lit('#ffe9c4', 0.22, 0.04, 0.6, 0, 8.09, 1.9); }),
  signals: () => parts((k) => { k.cyl('#c9ccc8', 0.08, 0.11, 5.9, 0, 0, 0, 8); k.rod('#c9ccc8', 0.05, [0, 5.55, 0], [-2.6, 5.72, 0], 5); k.box('#d9d9d4', 1.25, 0.45, 0.2, -2.7, 5.35, 0); k.box('#2f3338', 1.17, 0.38, 0.02, -2.7, 5.385, 0.1); for (const [x, c] of [[-3.09, '#2fd3a4'], [-2.7, '#6b5a28'], [-2.31, '#5e2420']] as const) k.put(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 10), c, x, 5.575, 0.115, Math.PI / 2, 0, 0, 1, 1, 1, c === '#2fd3a4'); k.box('#e9e8e2', 0.32, 0.5, 0.16, 0, 2.6, 0.18); }),
};

export class Props {
  readonly group = new THREE.Group();
  private at = new THREE.Vector2(1e9, 1e9); private version = -1;
  private kinds = new Map<Name, { mesh: THREE.InstancedMesh; cap: number }[]>();
  private wires: THREE.LineSegments; private trees: THREE.Mesh | null = null;
  /** Vị trí bóng đèn đang bật, để gắn quầng sáng. */
  private halo: THREE.Points;
  constructor(private m: Materials, private lite: boolean, halo: (lamps: { p: THREE.Vector3; r: number }[]) => THREE.Points) {
    for (const n of Object.keys(RADIUS) as Name[]) this.kinds.set(n, MODEL[n]().map((g) => { const cap = 700, mesh = new THREE.InstancedMesh(g, g.userData.lit ? glowMaterial : solidMaterial, cap); mesh.name = n; mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = !g.userData.lit; mesh.receiveShadow = true; this.group.add(mesh); return { mesh, cap }; }));
    this.wires = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#2d2c2b' })); this.wires.frustumCulled = false; this.wires.name = 'wires'; this.group.add(this.wires);
    this.halo = halo(Array.from({ length: 400 }, () => ({ p: new THREE.Vector3(0, -999, 0), r: 3.2 }))); this.halo.geometry.setDrawRange(0, 0);
  }
  /** Duyệt đồ vật của một loại trong bán kính `r`; toạ độ trả về là toạ độ cảnh. */
  private each(tiles: Iterable<TileView>, pick: (t: TileView) => Scatter | null, size: number, x: number, z: number, r: number, f: (v: Float32Array, k: number, ox: number, oz: number) => void) {
    for (const t of tiles) { const s = t.lod === 0 ? pick(t) : null; if (!s) continue; const ox = t.p.i * TILE, oz = t.p.j * TILE; for (let c = 0; c < 16; c++) { const cx = ox + (c % 4) * 250, cz = oz + Math.floor(c / 4) * 250; if (Math.hypot(Math.max(cx - x, 0, x - cx - 250), Math.max(cz - z, 0, z - cz - 250)) > r) continue; for (let k = s.at[c]; k < s.at[c + 1]; k++) { const o = k * size; if (Math.abs(s.v[o] + ox - x) < r && Math.abs(s.v[o + 2] + oz - z) < r) f(s.v, o, ox, oz); } } }
  }
  update(tiles: Map<string, TileView>, version: number, x: number, z: number) {
    if (version === this.version && Math.hypot(x - this.at.x, z - this.at.y) < MOVE) return; this.version = version; this.at.set(x, z);
    const gx = Math.round(x), gz = Math.round(z), M = new THREE.Matrix4(), k = this.lite ? 0.6 : 1, list = [...tiles.values()]; this.group.position.set(gx, 0, gz);
    const lamps: number[] = [];
    for (const [name, meshes] of this.kinds) {
      let n = 0; const size = name === 'signals' ? 5 : 4; this.each(list, (t) => t.p[name], size, x, z, RADIUS[name] * k, (v, o, ox, oz) => { if (n >= meshes[0].cap) return; M.makeRotationY(v[o + 3]).setPosition(v[o] + ox - gx, v[o + 1], v[o + 2] + oz - gz); for (const q of meshes) q.mesh.setMatrixAt(n, M); n++; if (name === 'lamps' && lamps.length < 1200) lamps.push(v[o] + ox + Math.sin(v[o + 3]) * 1.9, v[o + 1] + 8.05, v[o + 2] + oz + Math.cos(v[o + 3]) * 1.9); });
      for (const q of meshes) { q.mesh.count = n; q.mesh.instanceMatrix.needsUpdate = true; }
    }
    const p = this.halo.geometry.getAttribute('position') as THREE.BufferAttribute; (p.array as Float32Array).set(lamps); p.needsUpdate = true; this.halo.geometry.setDrawRange(0, lamps.length / 3);
    const w: number[] = []; this.each(list, (t) => t.p.wires, 6, x, z, WIRE_R * k, (v, o, ox, oz) => { w.push(v[o] + ox - gx, v[o + 1], v[o + 2] + oz - gz, v[o + 3] + ox - gx, v[o + 4], v[o + 5] + oz - gz); }); this.wires.geometry.dispose(); this.wires.geometry = new THREE.BufferGeometry(); this.wires.geometry.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); this.wires.visible = w.length > 0;
    const R = TREE_R * k, a: number[] = []; this.each(list, (t) => t.p.trees, 6, x, z, R, (v, o, ox, oz) => { const u = v[o] + ox, q = v[o + 2] + oz; if (Math.hypot(u - x, q - z) < R) a.push(u - gx, v[o + 1], q - gz, v[o + 3], v[o + 4], v[o + 5]); });
    this.m.focus.value.set(x, z, R); if (this.trees) { this.trees.removeFromParent(); this.trees.geometry.dispose(); this.trees = null; }
    if (a.length) { const d = new THREE.InstancedInterleavedBuffer(new Float32Array(a), 6), t = this.trees = new THREE.Mesh(many(TREE_NEAR, { iA: new THREE.InterleavedBufferAttribute(d, 4, 0), iB: new THREE.InterleavedBufferAttribute(d, 2, 4) }, a.length / 6, new THREE.Sphere(new THREE.Vector3(), 400)), this.m.tree); t.frustumCulled = false; t.castShadow = true; t.customDepthMaterial = this.depth; t.name = 'trees-near'; this.group.add(t); }
    this.group.updateMatrixWorld(true);
  }
  private depth = (() => { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA; attribute vec2 iB;').replace('#include <begin_vertex>', 'float ta=iB.x*6.283,tc=cos(ta),tk=sin(ta); vec3 transformed=position*iA.w; transformed.xz=vec2(transformed.x*tc+transformed.z*tk,-transformed.x*tk+transformed.z*tc); transformed+=iA.xyz;'); }; return m; })();
}
export { shared };
