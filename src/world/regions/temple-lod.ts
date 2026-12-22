import * as THREE from 'three';

/*
 * Ba trăm nghìn tam giác của cổng, điện, tháp chỉ đáng vẽ khi đứng gần. Xếp tam giác từ to tới nhỏ một lần,
 * rồi mỗi khung hình chỉ vẽ phần đầu danh sách: những mảnh nhỏ hơn một điểm ảnh thì bỏ qua.
 * Bóng đổ cũng chỉ cần các mảng lớn.
 */
interface Item {
  mesh: THREE.Mesh;
  /** Cỡ tam giác, giảm dần (mét). Rỗng với cây: thẻ hoa rải ngẫu nhiên nên cắt theo tỉ lệ. */ size: Float32Array | null;
  /** Số đỉnh đầy đủ; số đỉnh luôn phải vẽ (thân cây); điểm cuối của thẻ hoa, sau đó là cành con chỉ vẽ khi ở gần. */ all: number; keep: number; cards: number;
  /** Mảnh nhỏ hơn `fine` × khoảng cách thì bỏ. */ fine: number;
  now: number; shade: number; /** Số đỉnh cho ảnh soi nước: gợn nước làm nhoè hết chi tiết. */ mirror: number; cast: boolean;
}
/** Ảnh soi nước chỉ thấy lớp 0, camera chính thấy thêm lớp chi tiết. */
const mirrored = (c: THREE.Camera) => c.layers.mask === 1;

/** Số phần tử lớn hơn `v` trong dãy giảm dần. */
function above(a: Float32Array, v: number) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] > v) lo = m + 1; else hi = m; } return lo; }

export class Detail {
  private items: Item[] = [];
  private c = new THREE.Vector3();

  private hook(it: Item) {
    const g = it.mesh.geometry;
    it.mesh.onBeforeShadow = () => { g.setDrawRange(0, Math.min(it.now, it.shade)); };
    it.mesh.onAfterShadow = () => { g.setDrawRange(0, it.now); };
    it.mesh.onBeforeRender = (_r, _s, camera) => { g.setDrawRange(0, mirrored(camera) ? it.mirror : it.now); };
    this.items.push(it);
  }

  /** Công trình: mọi mesh tĩnh trên 900 tam giác trong nhóm. */
  building(group: THREE.Object3D, fine = 0.0021, shadow = 0.2) {
    group.traverse((o) => {
      const m = o as THREE.Mesh, g = m.geometry;
      if (!m.isMesh || o instanceof THREE.InstancedMesh || !(m.material as THREE.MeshLambertMaterial).isMeshLambertMaterial || !g?.attributes.normal) return;
      const p = g.attributes.position, ix = g.index, n = (ix ? ix.count : p.count) / 3;
      if (n < 900) return;
      // Xếp theo rổ kích cỡ (mỗi rổ lệch 2%): tuyến tính, nhanh hơn hẳn so sánh từng cặp
      const P = p.array, bins = 640, bin = new Uint16Array(n), count = new Uint32Array(bins + 1), order = new Uint32Array(n), size = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const u = (ix ? ix.getX(i * 3) : i * 3) * 3, v = (ix ? ix.getX(i * 3 + 1) : i * 3 + 1) * 3, w = (ix ? ix.getX(i * 3 + 2) : i * 3 + 2) * 3;
        const ax = P[v] - P[u], ay = P[v + 1] - P[u + 1], az = P[v + 2] - P[u + 2], bx = P[w] - P[u], by = P[w + 1] - P[u + 1], bz = P[w + 2] - P[u + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const area = Math.sqrt(Math.sqrt(nx * nx + ny * ny + nz * nz)), k = Math.min(bins - 1, Math.max(0, Math.round((4 - Math.log(area + 1e-5)) * 40)));
        size[i] = Math.exp(4 - k / 40); bin[i] = k; count[k + 1]++;
      }
      for (let k = 0; k < bins; k++) count[k + 1] += count[k];
      for (let i = 0; i < n; i++) order[count[bin[i]]++] = i;
      if (ix) { const next = new Uint32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) next[i * 3 + k] = ix.getX(order[i] * 3 + k); g.setIndex(new THREE.BufferAttribute(next, 1)); } else for (const [name, at2] of Object.entries(g.attributes)) {
        const w = at2.itemSize * 3, src = at2.array as Float32Array, dst = new (src.constructor as Float32ArrayConstructor)(src.length);
        for (let i = 0, o = 0; i < n; i++) for (let q = order[i] * w, e = q + w; q < e;) dst[o++] = src[q++];
        g.setAttribute(name, new THREE.BufferAttribute(dst, at2.itemSize, at2.normalized));
      }
      const sorted = Float32Array.from(order, (t) => size[t]);
      g.computeBoundingSphere();
      this.hook({ mesh: m, size: sorted, all: n * 3, fine, keep: 0, cards: 0, mirror: n * 3, now: n * 3, shade: above(sorted, shadow) * 3, cast: m.castShadow });
    });
  }
  /** Cây: `wood` là số đỉnh thân cành nằm ở đầu, tới `cards` là thẻ hoa theo thứ tự ngẫu nhiên, còn lại là cành con. */
  tree(mesh: THREE.InstancedMesh, { wood, cards }: { wood: number; cards: number }, shadow = 0.3) {
    const all = mesh.geometry.attributes.position.count;
    this.hook({ mesh, size: null, all, keep: wood, cards, fine: 0, now: all, mirror: all, shade: wood + Math.floor(((cards - wood) * shadow) / 6) * 6, cast: mesh.castShadow });
  }

  update(eye: THREE.Vector3) {
    for (const it of this.items) {
      const s = it.mesh instanceof THREE.InstancedMesh ? it.mesh.boundingSphere! : it.mesh.geometry.boundingSphere!, d = Math.max(0, this.c.copy(s.center).applyMatrix4(it.mesh.matrixWorld).distanceTo(eye) - s.radius);
      const part = (k: number) => it.keep + Math.floor(((it.cards - it.keep) * k) / 6) * 6, near = 1.12 - d / 90;
      const n = it.size ? above(it.size, d * it.fine) * 3 : near >= 0.9 ? it.all : part(Math.max(0.38, near));
      it.mirror = Math.min(n, it.size ? above(it.size, Math.max(0.22, d * 0.0048)) * 3 : part(0.32));
      it.mesh.castShadow = it.cast && d < 62;
      if (n !== it.now) { it.now = n; it.mesh.geometry.setDrawRange(0, n); }
    }
  }
}
