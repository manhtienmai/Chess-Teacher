import * as THREE from 'three';
import type { Decor } from '../core/save';
import { Kit } from './kit';
import { GARDEN } from './regions/town-layout';
import * as P from './props';
import type { Region } from './region';

export interface DecorItem { id: string; ja: string; romaji: string; vi: string; root: string; cost: number; r: number; build: (k: Kit) => void }

/** Danh mục đồ trang trí. Thêm món mới chỉ cần thêm một dòng. */
export const DECOR: DecorItem[] = [
  { id: 'toro', ja: '{灯籠|とうろう}', romaji: 'tōrō', vi: 'đèn đá', root: 'Hán Việt: Đăng lung', cost: 10, r: 0.5, build: P.stoneLantern },
  { id: 'bonsai', ja: '{盆栽|ぼんさい}', romaji: 'bonsai', vi: 'cây cảnh bonsai', root: 'Hán Việt: Bồn tài', cost: 12, r: 0.5, build: P.bonsai },
  { id: 'daruma', ja: 'だるま', romaji: 'daruma', vi: 'búp bê Đạt Ma', root: 'Từ tên Bồ Đề Đạt Ma', cost: 10, r: 0.45, build: P.daruma },
  { id: 'neko', ja: '{招|まね}き{猫|ねこ}', romaji: 'manekineko', vi: 'mèo thần tài', root: 'Nghĩa đen: mèo vẫy gọi', cost: 15, r: 0.5, build: P.manekineko },
  { id: 'chochin', ja: '{提灯|ちょうちん}', romaji: 'chōchin', vi: 'cột đèn lồng', root: 'Hán Việt: Đề đăng', cost: 12, r: 0.25, build: P.lanternPost },
  { id: 'sakura', ja: '{桜|さくら}の{木|き}', romaji: 'sakura no ki', vi: 'cây anh đào', root: 'Hán Việt: Anh, Mộc', cost: 25, r: 0.4, build: P.pottedSakura },
  { id: 'bench', ja: '{縁台|えんだい}', romaji: 'endai', vi: 'ghế trà và ô giấy', root: 'Hán Việt: Duyên đài', cost: 20, r: 0.9, build: (k) => { P.teaBench(k); P.wagasa(k, 1.05, -0.35); k.at(-0.3, 0.5, 0, 0, () => P.teaSet(k)); } },
  { id: 'koinobori', ja: 'こいのぼり', romaji: 'koinobori', vi: 'cờ cá chép', root: '鯉 (cá chép) + のぼり (cờ phướn)', cost: 25, r: 0.3, build: P.koinobori },
  { id: 'torii', ja: '{鳥居|とりい}', romaji: 'torii', vi: 'cổng torii nhỏ', root: 'Hán Việt: Điểu cư', cost: 30, r: 0.0, build: (k) => P.torii(k, 2, 2.3, 0.1) },
];
export const decorById = new Map(DECOR.map((d) => [d.id, d]));

const make = (id: string) => { const k = new Kit(); decorById.get(id)!.build(k); return k.finish(); };

/** Mảnh vườn riêng của người chơi. */
export class Garden {
  private placed: { d: Decor; g: THREE.Group; free: () => void }[] = [];
  private ghost: { item: DecorItem; g: THREE.Group; ring: THREE.Mesh; ry: number; ok: boolean } | null = null;

  constructor(private world: Region, private list: Decor[]) { list.forEach((d) => { if (decorById.has(d.type)) this.spawn(d); }); }

  private spawn(d: Decor) {
    const item = decorById.get(d.type)!, g = make(d.type);
    g.position.set(d.x, 0, d.z); g.rotation.y = d.ry;
    this.world.scene.add(g);
    const free: (() => void)[] = [];
    if (item.r) free.push(this.world.addPost(d.x, d.z, item.r));
    else for (const s of [-1, 1]) free.push(this.world.addPost(d.x + Math.cos(d.ry) * s, d.z - Math.sin(d.ry) * s, 0.15));
    this.placed.push({ d, g, free: () => free.forEach((f) => f()) });
  }

  get placing() { return this.ghost?.item ?? null; }
  start(item: DecorItem) {
    this.cancel();
    const g = make(item.id);
    const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.6, item.r + 0.15), Math.max(0.75, item.r + 0.32), 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2f9e6e', transparent: true, opacity: 0.9 }));
    this.world.scene.add(g, ring);
    this.ghost = { item, g, ring, ry: 0, ok: false };
  }
  rotate() { if (this.ghost) this.ghost.ry += Math.PI / 4; }
  cancel() { if (this.ghost) { this.world.scene.remove(this.ghost.g, this.ghost.ring); this.ghost = null; } }

  /** Món đồ đi theo phía trước mặt nhân vật. */
  update(p: THREE.Vector3, facing: number) {
    const q = this.ghost;
    if (!q) return;
    const m = 0.9, snap = (v: number) => Math.round(v * 4) / 4;
    const x = snap(p.x + Math.sin(facing) * 2.2), z = snap(p.z + Math.cos(facing) * 2.2);
    q.ok = x > GARDEN.x0 + m && x < GARDEN.x1 - m && z > GARDEN.z0 + 3 /* chừa lối vào */ && z < GARDEN.z1 - m && !this.placed.some((o) => Math.hypot(o.d.x - x, o.d.z - z) < 1.15);
    q.g.position.set(x, 0.02, z); q.ring.position.set(x, 0.05, z);
    q.g.rotation.y = q.ry;
    (q.ring.material as THREE.MeshBasicMaterial).color.set(q.ok ? '#1f9d63' : '#d2392a');
  }

  confirm(): DecorItem | null {
    const q = this.ghost;
    if (!q?.ok) return null;
    const d: Decor = { type: q.item.id, x: q.g.position.x, z: q.g.position.z, ry: q.ry };
    this.cancel();
    this.list.push(d);
    this.spawn(d);
    return q.item;
  }

  nearest(p: THREE.Vector3): Decor | null {
    let best: Decor | null = null, bd = 1.7;
    for (const { d } of this.placed) { const l = Math.hypot(d.x - p.x, d.z - p.z); if (l < bd) { bd = l; best = d; } }
    return best;
  }
  remove(d: Decor) {
    const i = this.placed.findIndex((p) => p.d === d);
    if (i < 0) return;
    this.placed[i].free();
    this.world.scene.remove(this.placed[i].g);
    this.placed.splice(i, 1);
    this.list.splice(this.list.indexOf(d), 1);
  }
}
