import * as THREE from 'three';
import { DETAIL_LAYER } from '../../render/quality';
import type { Water } from '../../render/water';
import { solidMaterial } from '../kit';
import { sakuraTree } from '../blossom';
import type { Flora, TreeSpot } from '../nature';

/*
 * Hậu trường của vùng: mọi mẹo giúp một khung hình không vẽ thừa.
 *  - carve: chẻ các khối đã gộp thành ô vuông để phần ngoài khung hình (và ngoài vùng bóng đổ) bị bỏ qua.
 *  - Swap: mỗi ô có bản kỹ và bản gọn, đổi theo khoảng cách; ảnh soi nước luôn dùng bản gọn.
 *  - stageMirror: quyết định lúc nào một mặt nước được soi bóng và ảnh soi cần những gì.
 */

/** Chẻ mọi mesh từ `least` tam giác trở lên theo ô `cell` mét. Phần cách tâm quá `reach` mét gộp vào ô ngoài cùng. */
export function carve(root: THREE.Object3D, cell = 42, least = 5000, reach = 210) {
  const list: THREE.Mesh[] = [];
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(o instanceof THREE.InstancedMesh) && !m.geometry.index && m.geometry.attributes.position.count >= least * 3) list.push(m); });
  for (const m of list) {
    const g = m.geometry, p = g.attributes.position, n = p.count / 3, cells = new Map<string, number[]>(), side = Math.ceil(reach / cell), at = (v: number) => Math.max(-side, Math.min(side, Math.floor(v / cell)));
    for (let t = 0; t < n; t++) {
      const i = t * 3, k = `${at((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3)},${at((p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3)}`;
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(t);
    }
    if (cells.size < 2) continue;
    for (const tris of cells.values()) {
      const part = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) {
        const s = a.itemSize * 3, src = a.array, out = new (src.constructor as new (n: number) => typeof src)(tris.length * s);
        // Các tam giác liền nhau thường cùng ô: chép cả đoạn một lượt
        for (let i = 0; i < tris.length;) { let e = i + 1; while (e < tris.length && tris[e] === tris[e - 1] + 1) e++; out.set(src.subarray(tris[i] * s, (tris[e - 1] + 1) * s), i * s); i = e; }
        part.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize, a.normalized));
      }
      const c = new THREE.Mesh(part, m.material);
      c.name = m.name; c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.renderOrder = m.renderOrder; c.layers.mask = m.layers.mask;
      c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale);
      m.parent!.add(c);
    }
    m.parent!.remove(m); g.dispose();
  }
  return root;
}

/** Bóng của tán lá chỉ cần một phần số lá (lá xếp ngẫu nhiên nên phần đầu danh sách vẫn phủ đều cả tán). */
export function thinShadow(root: THREE.Object3D, share = 0.45, least = 200) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || m.geometry.attributes.position.count < least * 3 || !m.geometry.attributes.uv) return;
    const all = Infinity, part = Math.floor((m.geometry.attributes.position.count * share) / 6) * 6;
    m.onBeforeShadow = () => { m.geometry.setDrawRange(0, part); };
    m.onAfterShadow = () => { m.geometry.setDrawRange(0, all); };
  });
}

const HIDDEN = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
HIDDEN.userData.shared = true;
/** Vật chỉ để đổ bóng: khung hình chính không thấy gì, ảnh soi nước bỏ qua. */
export function shadowOnly<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.material = HIDDEN; m.castShadow = true; m.receiveShadow = false; m.layers.set(DETAIL_LAYER); m.name = 'shadow-only'; });
  return root;
}
/** Tắt đổ bóng cho cả nhóm. */
export function noShadow<T extends THREE.Object3D>(root: T): T { root.traverse((o) => { o.castShadow = false; }); return root; }

interface Pair { near: THREE.Object3D[]; far: THREE.Object3D[]; c: THREE.Vector3; r: number; on: boolean }
/** Các cụm có hai bản: kỹ khi mắt ở gần hơn `at` mét, gọn khi ở xa. */
export class Swap {
  readonly group = new THREE.Group();
  private pairs: Pair[] = [];
  constructor(private at: number) {}
  add(near: THREE.Object3D[], far: THREE.Object3D[], c: THREE.Vector3, r: number) {
    this.pairs.push({ near, far, c, r, on: true });
    for (const o of near) this.group.add(o);
    for (const o of far) { o.visible = false; this.group.add(o); }
  }
  private set(p: Pair, on: boolean) { p.on = on; for (const o of p.near) o.visible = on; for (const o of p.far) o.visible = !on; }
  update(eye: THREE.Vector3) { for (const p of this.pairs) { const d = eye.distanceTo(p.c) - p.r, on = d < this.at + (p.on ? 4 : -4); if (on !== p.on) this.set(p, on); } }
  /** Tạm dùng toàn bản gọn trong lúc vẽ ảnh soi nước; trả về hàm khôi phục. */
  lighten() { const keep = this.pairs.filter((p) => p.on); keep.forEach((p) => this.set(p, false)); return () => keep.forEach((p) => this.set(p, true)); }
}

/** Trồng cây theo ô 44 m với hai mức chi tiết: `draw` trồng cùng một danh sách hai lần, các ô sinh ra theo cùng thứ tự nên ghép cặp được. */
export function plant(flora: Flora, swap: Swap, draw: (far: boolean) => void) {
  const from = flora.group.children.length;
  draw(false);
  const near = flora.group.children.slice(from) as THREE.InstancedMesh[];
  draw(true);
  const far = flora.group.children.slice(from + near.length) as THREE.InstancedMesh[];
  near.forEach((m, i) => { const s = m.boundingSphere!; noShadow(far[i]); swap.add([m], [far[i]], s.center.clone(), s.radius); });
}

/** Cả hàng cây xa: hai dáng cây gọn, gộp theo đoạn bờ sông `cell` mét để ít lệnh vẽ. */
export function farSakura(spots: TreeSpot[], leaves: THREE.Material, height: (x: number, z: number) => number, cell = 160, tints = ['#ffeff2', '#ffe4ea', '#fff4f5', '#ffd9e2']): THREE.Group {
  const g = new THREE.Group(), kinds = [sakuraTree(12, true), sakuraTree(29, true)], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), cells = new Map<string, TreeSpot[]>();
  for (const s of spots) { const k = `${Math.floor(s.x / cell)},${Math.floor((s.z + 68) / cell)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(s); }
  let i = 0;
  for (const list of cells.values()) {
    const { wood, bloom } = kinds[i++ % 2];
    for (const [geo, mat] of [[wood, solidMaterial], [bloom, leaves]] as const) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((s, j) => { m.compose(new THREE.Vector3(s.x, s.y ?? height(s.x, s.z), s.z), q.setFromAxisAngle(up, Math.abs(s.x * 12.9 + s.z * 7.7) % 6.28), new THREE.Vector3(s.s, s.s, s.s)); mesh.setMatrixAt(j, m); if (geo === bloom) mesh.setColorAt(j, new THREE.Color(s.tint ?? tints[Math.abs(Math.round(s.x * 7 + s.z * 13)) % tints.length])); });
      mesh.computeBoundingSphere(); mesh.boundingSphere!.radius += 1.5; g.add(mesh);
    }
  }
  return g;
}

export interface MirrorPlan {
  /** Mặt nước có đáng soi bóng với camera này không. */
  on: (c: THREE.PerspectiveCamera) => boolean;
  /** Vùng nước thật sự nhìn thấy được: ngoài khung hình thì khỏi soi. */
  box: THREE.Box3;
  /** Đồ vật không cần có trong ảnh soi, và đồ vật chỉ xuất hiện trong ảnh soi. */
  hide?: () => THREE.Object3D[]; show?: () => THREE.Object3D[];
  /** Các cụm hai mức và các LOD phải dùng bản gọn. */
  swaps?: Swap[]; lods?: THREE.LOD[];
}
/** Gắn kịch bản soi bóng cho một mặt nước. */
export function stageMirror(water: Water, plan: MirrorPlan) {
  const draw = water.onBeforeRender, frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
  water.onBeforeRender = (...a) => {
    const cam = a[2] as THREE.PerspectiveCamera;
    if (!plan.on(cam) || !frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsBox(plan.box)) { water.material.uniforms.uHas.value = 0; return; }
    const hide = (plan.hide?.() ?? []).filter((o) => o.visible), show = (plan.show?.() ?? []).filter((o) => !o.visible), lods = plan.lods ?? [], far = lods.map((l) => l.levels[1].distance), back = (plan.swaps ?? []).map((s) => s.lighten());
    hide.forEach((o) => { o.visible = false; }); show.forEach((o) => { o.visible = true; }); lods.forEach((l) => { l.levels[1].distance = 0; });
    draw.apply(water, a);
    hide.forEach((o) => { o.visible = true; }); show.forEach((o) => { o.visible = false; }); lods.forEach((l, i) => { l.levels[1].distance = far[i]; }); back.forEach((f) => f());
  };
}

