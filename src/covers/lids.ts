import * as THREE from 'three';
import type { Region, Spot } from '../world/region';
import { coverById } from './data';

/** Bán kính nắp trong game. Nắp thật phổ biến nhất rộng 60 cm; đây là cỡ 90 cm dùng cho hố ga lớn, để nhìn rõ từ tầm mắt người chơi. */
const R = 0.46, WAKE = 55, SLEEP = 90, SHOW = 160;
interface Lid { spot: Spot; lift: number; mesh: THREE.Group; plate: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; state: 0 | 1 | 2 }
const disc = new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2), collar = new THREE.RingGeometry(R * 0.985, R + 0.15, 40, 1).rotateX(-Math.PI / 2); disc.userData.shared = collar.userData.shared = true;

/** Các nắp cống sưu tập của một vùng. Hình chỉ vẽ khi người chơi tới gần, đi xa thì trả lại bộ nhớ. */
export class Lids {
  readonly group = new THREE.Group();
  private list: Lid[] = [];
  private beat = 0;
  private rim: THREE.MeshStandardMaterial | null = null;
  constructor(private region: Region) { this.group.name = 'covers'; }
  add(spot: Spot, yaw: number, lift = 0) {
    if (!this.list.length) this.region.scene.add(this.group);
    // Đẩy nắp về phía camera trong bộ đệm chiều sâu để không nhấp nháy với mặt đường
    const flat = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 }; this.rim ??= new THREE.MeshStandardMaterial({ color: '#8d8b85', roughness: 0.95, ...flat });
    const plate = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ color: '#4a4e55', roughness: 0.5, metalness: 0.15, ...flat })), ring = new THREE.Mesh(collar, this.rim), mesh = new THREE.Group(); plate.receiveShadow = ring.receiveShadow = true; plate.rotation.y = yaw; plate.renderOrder = ring.renderOrder = 5; mesh.add(plate, ring); mesh.visible = false; this.group.add(mesh);
    const l: Lid = { spot, lift, mesh, plate, state: 0 }; this.list.push(l); this.seat(l);
  }
  /** Đặt nắp nằm sát mặt đất, nghiêng theo dốc. */
  private seat(l: Lid) {
    const { x, z } = l.spot, h = (a: number, b: number) => this.region.height(x + a, z + b), y = h(0, 0), n = new THREE.Vector3(h(-R, 0) - h(R, 0), R * 2, h(0, -R) - h(0, R)).normalize();
    l.mesh.position.set(x, y + l.lift + 0.012, z); l.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); l.spot.y = y + 0.9;
  }
  update(p: THREE.Vector3) {
    if (this.beat++ % 20) return;
    for (const l of this.list) {
      const d = Math.hypot(l.spot.x - p.x, l.spot.z - p.z); l.mesh.visible = d < SHOW; if (l.mesh.visible) this.seat(l);
      if (d < WAKE && l.state === 0) void this.paint(l); else if (d > SLEEP && l.state === 2) { l.plate.material.map?.dispose(); l.plate.material.map = null; l.plate.material.color.set('#4a4e55'); l.plate.material.needsUpdate = true; l.state = 0; }
    }
  }
  private async paint(l: Lid) {
    l.state = 1; const v = coverById[l.spot.id]; if (!v) { console.warn('Nắp cống chưa có thiết kế:', l.spot.id); return; }
    const { soft, glyphs } = await import('./draw'); await glyphs([v]); const c = await soft(v, 512); if (!c) { l.state = 0; return; }
    const t = new THREE.CanvasTexture(c), m = l.plate.material; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.map = t; m.color.set('#ffffff'); m.needsUpdate = true; l.state = 2;
  }
}
