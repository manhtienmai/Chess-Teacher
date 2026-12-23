import * as THREE from 'three';
import { FarKit, S, farModel } from '../../city';
import type { Collider } from '../../kit';
import { Skytree } from '../../landmarks/skytree';
import { TokyoTower } from '../../landmarks/tokyo-tower';
import type { Sky } from '../../sky';
import { REACH } from './material';
import { SKYTREE, TOWER } from './stars';

/*
 * Công trình biểu tượng thấy từ khắp thành phố. Hai ngọn tháp dùng lại mô hình của vùng riêng: bản xa luôn có, bản gần chỉ dựng khi người chơi tới sát.
 * Khối nhà cùng chỗ đã được bỏ ra lúc nướng dữ liệu (`TOWERS` trong tools/city/bake.mjs).
 */
interface Tower { x: number; z: number; ry: number; swap: number; far: THREE.Group; near: { group: THREE.Group; update(dt: number, t: number): void } | null; make: () => { group: THREE.Group; update(dt: number, t: number): void }; tick: (dt: number, t: number) => void }


/** Cầu treo Rainbow: nhịp chính 570 m, hai trụ cao 126 m, mặt cầu hai tầng (hai tầng đường lấy từ dữ liệu, xem `HIGH` trong bake.mjs). Trục x dọc cầu, y = 0 là mặt biển. */
function rainbow(f: FarKit) {
  const half = 285, side = 114, up = 52, low = 44.6, top = 126, mid = 61, w = 15.4, white = '#f1f0ea', H = S.plain;
  for (const s of [-1, 1]) {
    for (const z of [-w, w]) { f.box(white, 7.5, top - 2, 5, s * half, 2, z, 0, H); f.box('#c9c6bc', 18, 7, 15, s * half, -4, z, 0, H); }
    for (const [y, t] of [[top - 9, 7], [86, 5], [36, 5]]) f.box(white, 6, t, w * 2, s * half, y, 0, 0, H);
    f.box('#d8d3c8', 34, low - 3, 34, s * (half + side + 8), 0, 0, 0, H); for (let i = 0; i < 5; i++) for (const z of [-w - 3.4, w + 3.4]) f.light('#fff4e0', 11, s * half, 18 + i * 25, z); f.light('#ff2a1c', 5, s * half, top + 3, 0, true, s);
  }
  const cable = (x: number) => { const a = Math.abs(x); return a <= half ? mid + (top - 3 - mid) * (a / half) ** 2 : top - 3 - (top - 3 - up - 3) * ((a - half) / side); }, end = half + side, glow = ['#fff6e6', '#9cf2c6', '#ffb3cc'];
  for (const z of [-w, w]) {
    for (let x = -end; x < end - 1; x += 28.5) f.rod(white, 0.75, [x, cable(x), z], [Math.min(x + 28.5, end), cable(Math.min(x + 28.5, end)), z], false, 0.75, 6);
    for (let x = -end + 14.25; x < end; x += 14.25) { f.rod('#dcdad2', 0.13, [x, up, z], [x, cable(x), z], false, 0.13, 3); if (z > 0) f.light(glow[Math.floor((x + 1e4) / 47.5) % 3], 5, x, cable(x), z); }
    // Giàn thép giữa hai tầng đường
    for (const y of [up - 1.4, low - 1.6]) f.box(white, end * 2, 1.1, 0.8, 0, y, z - Math.sign(z) * 0.6, 0, H); for (let i = 0; i < 56; i++) { const x = -end + (i * end) / 28, s = end / 28, a = i % 2; f.rod(white, 0.35, [x, a ? up - 1 : low - 1, z - Math.sign(z) * 0.6], [x + s, a ? low - 1 : up - 1, z - Math.sign(z) * 0.6], false, 0.35, 4); }
  }
  for (let x = -end; x <= end; x += 19) f.light('#ffcf8a', 3.4, x, up - 5, w);
}
/** Cầu Gate: hai khối giàn thép quay mặt vào nhau, nên người Tokyo gọi là cầu khủng long. */
function gate(f: FarKit) {
  const c = '#e9ecec', deck = 54, w = 11, crest = (x: number) => { const a = Math.abs(Math.abs(x) - 220) / 1; return deck + Math.max(0, 33.5 - a * 0.21); };
  for (const s of [-1, 1]) for (const z of [-w, w]) { f.box('#cfcdc6', 12, deck - 8, 5, s * 220, 0, z, 0, S.plain); f.box('#c9c6bc', 26, 7, 17, s * 220, -4, z, 0, S.plain); f.light('#ff2a1c', 5, s * 220, 90, z, true, s); }
  for (const z of [-w, w]) for (let x = -380; x < 380; x += 20) { const y0 = crest(x), y1 = crest(x + 20); if (y0 > deck + 1 || y1 > deck + 1) f.rod(c, 0.8, [x, y0, z], [x + 20, y1, z], false, 0.8, 4); f.rod(c, 0.7, [x, deck - 7, z], [x + 20, deck - 7, z], false, 0.7, 4); f.rod(c, 0.4, [x, deck - 7, z], [x + 20, y1, z], false, 0.4, 4); if (y1 > deck + 1) f.rod(c, 0.4, [x + 20, deck - 7, z], [x + 20, y1, z], false, 0.4, 4); }
}

export class Landmarks {
  readonly group = new THREE.Group();
  private towers: Tower[];
  constructor(sky: Sky, private lite: boolean) {
    const tt = new TokyoTower(sky, { detail: 'far', haze: REACH }), st = new Skytree(sky, { detail: 'far', scheme: 'sakura', town: false, plaza: false }); st.haze = [REACH, 0.6];
    this.towers = [
      { ...TOWER, swap: 760, far: tt.group, near: null, tick: (a, b) => tt.update(a, b), make: () => { const m = new TokyoTower(sky, { lite: true, haze: REACH }); m.group.traverse((o) => { o.castShadow = false; }); return m; } },
      { ...SKYTREE, swap: 900, far: st.group, near: null, tick: (a, b) => st.update(a, b), make: () => { const m = new Skytree(sky, { detail: 'near', scheme: 'sakura', town: false, plaza: false, swap: 600 }); m.haze = [REACH, 0.6]; return m; } },
    ];
    for (const t of this.towers) this.put(t.far, t);
    const bridge = (build: (f: FarKit) => void, a: [number, number], b: [number, number]) => { const g = farModel(sky, build, REACH); g.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2); g.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); this.group.add(g); };
    bridge(rainbow, [-1384, 5131], [-596, 5443]); bridge(gate, [4480, 8318], [5070, 7836]);
  }
  private put(g: THREE.Group, t: { x: number; z: number; ry: number }) { g.position.set(t.x, 0, t.z); g.rotation.y = t.ry; this.group.add(g); }
  /** Khối chặn người chơi ở chân hai tháp. */
  solids(): { walls: Collider[]; posts: { x: number; z: number; r: number }[] } {
    const { x, z, ry } = TOWER, c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number, w: number, d: number, top: number): Collider => { const cx = x + u * c + v * s, cz = z - u * s + v * c; return { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, a: ry, h: 19 + top }; };
    return { walls: [at(0, 0, 76, 46, 23), ...[-44, 44].flatMap((u) => [-44, 44].map((v) => at(u, v, 11, 11, 8)))], posts: [{ x: SKYTREE.x, z: SKYTREE.z, r: 13 }, ...[0, 1, 2].map((k) => ({ x: SKYTREE.x + Math.sin((k * Math.PI * 2) / 3) * 31, z: SKYTREE.z + Math.cos((k * Math.PI * 2) / 3) * 31, r: 4.5 }))] };
  }
  update(x: number, z: number, height: (x: number, z: number) => number, dt: number, t: number) {
    for (const w of this.towers) {
      const d = Math.hypot(x - w.x, z - w.z), y = height(w.x, w.z); if (d < w.swap && !w.near && !this.lite) { w.near = w.make(); this.put(w.near.group, w); }
      if (w.near && d > w.swap * 1.8) { w.near.group.removeFromParent(); w.near.group.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); w.near = null; }
      const near = !!w.near && d < w.swap * 1.1; w.far.visible = !near; w.far.position.y = y; if (w.near) { w.near.group.visible = near; w.near.group.position.y = y; if (near) w.near.update(dt, t); } if (!near) w.tick(dt, t);
    }
  }
}
