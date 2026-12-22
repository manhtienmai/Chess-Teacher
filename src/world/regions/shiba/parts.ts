import type * as THREE from 'three';
import { StreetKit } from '../../city';
import type { Kit } from '../../kit';
import { Soup } from '../../street';

interface Part { k: StreetKit; s: Soup; x: number; z: number; reach: number; group: THREE.Object3D | null; shadow: boolean }
/**
 * Chia cảnh thành ô vuông, mỗi ô một bộ dựng riêng, để camera chỉ phải vẽ những ô ở gần. `reach`: ra xa hơn chừng này mét thì ẩn cả ô.
 * Đồ có biển chữ nên dựng bằng StreetKit riêng cho cả khu, vì mỗi StreetKit có chữ giữ một tấm ảnh lớn.
 */
export class Parts {
  private readonly parts = new Map<string, Part>();
  private readonly loose: { o: THREE.Object3D; x: number; z: number; reach: number; foot: number }[] = [];
  constructor(private readonly cell = 90) {}
  at(x: number, z: number, reach: number, shadow = true): Part {
    const i = Math.floor(x / this.cell), j = Math.floor(z / this.cell), key = `${i},${j},${reach},${shadow}`; let p = this.parts.get(key);
    if (!p) { const k = new StreetKit(); k.oriented = true; this.parts.set(key, p = { k, s: new Soup(), x: (i + 0.5) * this.cell, z: (j + 0.5) * this.cell, reach, group: null, shadow }); }
    return p;
  }
  /** Vật thể rời (mesh riêng) ẩn hiện cùng cách với các ô. */
  /** `foot`: tầm nhìn khi đứng dưới đất, nếu ngắn hơn tầm nhìn từ trên đài. */
  hang(o: THREE.Object3D, x: number, z: number, reach: number, foot = reach) { this.loose.push({ o, x, z, reach, foot }); }
  finish(add: (k: Kit) => THREE.Group) {
    for (const p of this.parts.values()) { p.s.put(p.k); p.group = add(p.k); if (!p.shadow) p.group.traverse((o) => { o.castShadow = false; }); }
  }
  /** `up`: camera ở trên đài, chỉ giữ những ô có tầm nhìn xa. */
  see(eye: THREE.Vector3, up: boolean) { const half = this.cell * 0.7; for (const p of this.parts.values()) if (p.group) p.group.visible = up ? p.reach >= 400 : Math.hypot(eye.x - p.x, eye.z - p.z) < p.reach + half; for (const q of this.loose) q.o.visible = up ? q.reach >= 400 : Math.hypot(eye.x - q.x, eye.z - q.z) < q.foot; }
}
