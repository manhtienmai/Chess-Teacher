import * as THREE from 'three';
import { noise2, rng } from '../../core/math';
import { Koinobori, TokyoTower, mainDeckInterior, type DeckInterior } from '../landmarks/tokyo-tower';
import { Flora, terrain, type TreeSpot } from '../nature';
import { Region } from '../region';

/** Sân khấu thử cho Tháp Tokyo: quảng trường, vài hàng cây và thành phố khối. */
export default class Tower extends Region {
  readonly tower: TokyoTower;
  readonly far: TokyoTower;
  readonly koi: Koinobori;
  readonly deck: DeckInterior;
  constructor(lite: boolean) {
    super(lite, { fuji: null, fog: [250, 1900], ridges: [[1500, 60, 0.75]] });
    this.tower = new TokyoTower(this.sky, { lite });
    this.far = new TokyoTower(this.sky, { detail: 'far' });
    this.koi = new Koinobori(this.sky);
    this.deck = mainDeckInterior(this.sky);
    this.far.group.visible = false;
    this.scene.add(this.tower.group, this.far.group, this.koi.group, this.deck.group);
    this.colliders.push(...this.tower.solids(), ...this.deck.colliders);
    for (const p of this.koi.posts) this.addPost(p.x, p.z, p.r);
    this.scene.add(terrain({ height: () => 0, half: 1700, seg: 150, warp: 0.86, paint: (x, z, c) => {
      const plaza = Math.abs(x) < 62 && Math.abs(z) < 80;
      c.set(plaza ? ((Math.floor(x / 3) + Math.floor(z / 3)) % 2 ? '#cfc4b2' : '#c7bba8') : noise2(x * 0.02, z * 0.02) > 0.5 ? '#8fa65b' : '#a3a49c');
    } }));
    const f = new Flora(() => 0), r = rng(6), trees: TreeSpot[] = [];
    for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = 78 + r() * 90; trees.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, s: 1.3 + r() * 0.5 }); }
    f.sakura(trees.filter((t) => Math.abs(t.x) > 14 || t.z < 0));
    this.scene.add(f.group);
    const n = 2600, city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial(), n), m = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const a = r() * 6.28, d = 520 + Math.pow(r(), 0.7) * 1100, h = 12 + Math.pow(r(), 4) * 150; m.makeScale(14 + r() * 26, h, 14 + r() * 26).setPosition(Math.cos(a) * d, 0, Math.sin(a) * d); city.setMatrixAt(i, m); city.setColorAt(i, c.set(['#d9d2c6', '#b9bcc2', '#e6dfd0', '#a9b2ba', '#cdb9a5'][i % 5])); }
    city.frustumCulled = false; city.name = 'city';
    this.scene.add(city);
    this.limits = { x0: -140, x1: 140, z0: -140, z1: 140 };
    this.spawn = { x: 0, z: 74, yaw: 0 };
    this.stop(20, 78);
  }
  override onLevel(level: number) { this.deck.group.visible = level === 1; }
  height() { return 0; }
  override ground(x: number, z: number) { void x; void z; return this.level === 1 ? this.deck.floor : 0; }
  area() { return { id: 'tower', ja: '東京タワー', kana: 'とうきょうタワー', romaji: 'Tōkyō Tawā', vi: 'Tháp Tokyo' }; }
  protected override tick(dt: number, t: number) { this.tower.update(dt, t); this.far.update(dt, t); }
}
