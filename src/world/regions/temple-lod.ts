import * as THREE from 'three';

/*
 * Ba trăm nghìn tam giác của cổng, điện, tháp chỉ đáng vẽ khi đứng gần. Xếp tam giác từ to tới nhỏ một lần,
 * rồi mỗi khung hình chỉ vẽ phần đầu danh sách: những mảnh nhỏ hơn một điểm ảnh thì bỏ qua.
 * Bóng đổ cũng chỉ cần các mảng lớn.
 */
interface Item { mesh: THREE.Mesh; /** Cỡ tam giác, giảm dần (mét). Rỗng với cây: thẻ hoa rải ngẫu nhiên nên cắt theo tỉ lệ. */ size: Float32Array | null; /** Số đỉnh đầy đủ, và số đỉnh luôn phải vẽ (thân cây). */ all: number; /** Mảnh nhỏ hơn `fine` × khoảng cách thì bỏ. */ fine: number; keep: number; now: number; shade: number; cast: boolean }

/** Số phần tử lớn hơn `v` trong dãy giảm dần. */
function above(a: Float32Array, v: number) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] > v) lo = m + 1; else hi = m; } return lo; }

export class Detail {
  private items: Item[] = [];
  private c = new THREE.Vector3();

  private hook(it: Item) {
    const g = it.mesh.geometry;
    it.mesh.onBeforeShadow = () => { g.setDrawRange(0, Math.min(it.now, it.shade)); };
    it.mesh.onAfterShadow = () => { g.setDrawRange(0, it.now); };
    this.items.push(it);
  }

  /** Công trình: mọi mesh tĩnh trên 900 tam giác trong nhóm. */
  building(group: THREE.Object3D, fine = 0.0021, shadow = 0.2) {
    group.traverse((o) => {
      const m = o as THREE.Mesh, g = m.geometry;
      if (!m.isMesh || o instanceof THREE.InstancedMesh || !(m.material as THREE.MeshLambertMaterial).isMeshLambertMaterial || !g?.attributes.normal) return;
      const p = g.attributes.position, ix = g.index, n = (ix ? ix.count : p.count) / 3;
      if (n < 900) return;
      const size = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = (i: number) => (ix ? ix.getX(i) : i);
      for (let i = 0; i < n; i++) { a.fromBufferAttribute(p, at(i * 3)); b.fromBufferAttribute(p, at(i * 3 + 1)).sub(a); c.fromBufferAttribute(p, at(i * 3 + 2)).sub(a); size[i] = Math.sqrt(b.cross(c).length()); }
      const order = Uint32Array.from({ length: n }, (_, i) => i).sort((i, j) => size[j] - size[i]);
      if (ix) { const next = new Uint32Array(n * 3); order.forEach((t, i) => { for (let k = 0; k < 3; k++) next[i * 3 + k] = ix.getX(t * 3 + k); }); g.setIndex(new THREE.BufferAttribute(next, 1)); } else for (const [name, at2] of Object.entries(g.attributes)) {
        const w = at2.itemSize * 3, src = at2.array as Float32Array, dst = new (src.constructor as Float32ArrayConstructor)(src.length);
        order.forEach((t, i) => dst.set(src.subarray(t * w, t * w + w), i * w));
        g.setAttribute(name, new THREE.BufferAttribute(dst, at2.itemSize, at2.normalized));
      }
      const sorted = Float32Array.from(order, (t) => size[t]);
      g.computeBoundingSphere();
      this.hook({ mesh: m, size: sorted, all: n * 3, fine, keep: 0, now: n * 3, shade: above(sorted, shadow) * 3, cast: m.castShadow });
    });
  }
  /** Cây: `wood` là số đỉnh thân cành nằm ở đầu; phần còn lại là thẻ hoa theo thứ tự ngẫu nhiên. */
  tree(mesh: THREE.InstancedMesh, wood: number, shadow = 0.3) {
    const g = mesh.geometry, all = g.index ? g.index.count : g.attributes.position.count;
    this.hook({ mesh, size: null, all, fine: 0, keep: wood, now: all, shade: wood + Math.floor(((all - wood) * shadow) / 6) * 6, cast: mesh.castShadow });
  }

  update(eye: THREE.Vector3) {
    for (const it of this.items) {
      const s = it.mesh instanceof THREE.InstancedMesh ? it.mesh.boundingSphere! : it.mesh.geometry.boundingSphere!, d = Math.max(0, this.c.copy(s.center).applyMatrix4(it.mesh.matrixWorld).distanceTo(eye) - s.radius);
      const n = it.size ? above(it.size, d * it.fine) * 3 : it.keep + Math.floor(((it.all - it.keep) * Math.min(1, Math.max(0.42, 1.15 - d / 125))) / 6) * 6;
      it.mesh.castShadow = it.cast && d < 62;
      if (n !== it.now) { it.now = n; it.mesh.geometry.setDrawRange(0, n); }
    }
  }
}
