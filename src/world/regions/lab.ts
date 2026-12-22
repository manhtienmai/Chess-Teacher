import * as THREE from 'three';
import { clamp, smooth } from '../../core/math';
import { Kit } from '../kit';
import { Flora, terrain } from '../nature';
import { Region, type Cue } from '../region';
import * as T from '../temple-kit';

/** Dốc thử bậc đá: hai đoạn dốc 26° với một chiếu nghỉ, ở x ≈ -80. */
const HILL = { x: -80, z0: 116, half: 26 };
const slope = (z: number) => { const s = HILL.z0 - z; return 0.5 * (clamp(s, 0, 14) + clamp(s - 17, 0, 16)); };

/** Sân khấu thử nghiệm của bộ kiến trúc chùa, chỉ có ở bản dev. Mỗi món đứng riêng một ô. */
export default class Lab extends Region {
  /** Số tam giác, số mesh và thời gian dựng của từng món. */
  readonly stats: Record<string, string> = {};
  bell!: T.BellTower;
  private jizo!: T.JizoRow;
  private stair!: T.Stair;
  private floors: T.Floor[] = [];

  constructor(lite: boolean) {
    super(lite, { fuji: null, fog: [90, 420], shadow: 30 });
    this.limits = { x0: -300, x1: 400, z0: -300, z1: 300 };
    const underStair = (x: number, z: number) => Math.abs(x - HILL.x) < 1.7 && z < HILL.z0 && z > HILL.z0 - 33;
    this.scene.add(terrain({ height: (x, z) => this.height(x, z) - (underStair(x, z) ? 0.3 : 0), half: 400, seg: 260, warp: 0.6, center: [-20, 60], paint: (_x, _z, c, y) => { if (y > 0.1) c.set('#8fa862'); else c.set('#cfc6b4'); } }));
    // Công trình lớn
    this.show('romon', 0, 0, (k) => T.romon(k).floor);
    this.show('sangedatsumon', 70, 0, (k) => T.sangedatsumon(k).floor);
    this.show('hozomon', 140, 0, (k) => T.hozomon(k).floor);
    this.show('kaminarimon', 210, 0, (k) => T.kaminarimon(k).floor);
    this.show('mainHall', 0, -52, (k) => T.mainHall(k).floor);
    this.show('daiden', 100, -110, (k) => T.daiden(k).floor);
    // Sân chùa
    this.show('bellTower', 0, 100, (k) => { this.bell = T.bellTower(k); });
    let smoke!: THREE.Vector3;
    this.show('incenseBurner', 20, 100, (k) => { smoke = T.incenseBurner(k).smoke; });
    this.scene.add(new T.Smoke([smoke], this.sky.uniforms()).mesh);
    (['dango', 'senbei', 'tea', 'fans', 'masks', 'charms', 'sweets', 'toys'] as const).forEach((s, i) => this.show(`stall ${s}`, 40 + i * 5, 100, (k) => T.stall(k, s)));
    this.show('omikujiRack', 90, 100, (k) => { T.omikujiRack(k); k.at(2.6, 0, 0, 0, () => T.omikujiChest(k)); });
    this.show('stoneLantern', 100, 100, (k) => { T.stoneLantern(k); k.at(2, 0, 0, 0, () => T.stoneLantern(k, 'tachi')); k.at(4, 0, 0, 0, () => T.stoneLantern(k, 'yukimi')); });
    this.show('clayWall 12 m', 120, 100, (k) => { T.clayWall(k, 12); });
    this.show('dryGarden', 150, 100, (k) => { T.dryGarden(k, { walls: [2, 3], veranda: true }); });
    this.show('jizoRow 72', 180, 100, (k) => { this.jizo = T.jizoRow(k); });
    this.show('banners', 200, 100, (k) => { T.banners(k, [0, 1, 2, 3].map((i) => ({ x: i * 1.6, z: 0 })), { text: '南無観世音菩薩' }); });
    this.show('stoneStair', 0, 0, (k) => { this.stair = T.stoneStair(k, { from: [HILL.x, HILL.z0], to: [HILL.x, HILL.z0 - 33], height: (_x, z) => slope(z), markers: [50, 100] }); });
    // Một góc sân chùa để thử bố cục: quầy hàng, cổng, đèn đá, tường đất, điện phía sau
    this.show('approach', 0, 0, (k) => {
      (['dango', 'masks', 'tea', 'charms'] as const).forEach((s, i) => k.at(i % 2 ? 5.4 : -5.4, 0, 13 + (i >> 1) * 6.4, i % 2 ? -Math.PI / 2 : Math.PI / 2, () => T.stall(k, s)));
      for (const e of [-1, 1]) { for (const z of [-9, -15, -21, -27]) k.at(e * 3.4, 0, z, 0, () => T.stoneLantern(k, 'kasuga', { seed: z })); k.at(e * 13.9, 0, 0, 0, () => T.clayWall(k, 14)); }
      T.banners(k, [-1, 1].map((e) => ({ x: e * 3.6 - 0.3, z: 9.6 })), { text: '桜まつり', bg: '#c8506a' });
    });
    const flora = new Flora((x, z) => this.height(x, z));
    flora.sakura([-1, 1].flatMap((e) => [0, 1, 2, 3, 4].map((i) => ({ x: HILL.x + e * (4.6 + (i % 2)), z: HILL.z0 - 3 - i * 6.5, s: 1.1 + (i % 3) * 0.1 }))));
    flora.sakura([[-10.5, 14], [-10, 22], [10.4, 12.5], [10.8, 21], [-14, -10], [15, -12], [-13, -24], [13.5, -26], [-9.5, 30], [9.8, 30]].map(([x, z], i) => ({ x, z, s: 1.15 + (i % 3) * 0.12 })));
    flora.weeping([{ x: 146, z: 90.5, s: 1.15 }]);
    this.scene.add(flora.group);
    this.stop(0, 60);
  }
  private show(name: string, x: number, z: number, draw: (k: Kit) => T.Floor | void) {
    const k = new Kit(), t0 = performance.now();
    k.at(x, 0, z, 0, () => { const f = draw(k); if (f) this.floors.push(T.placeFloor(f, x, 0, z)); });
    const g = this.addKit(k);
    let tris = 0, calls = 0;
    g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; calls++; const n = (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; tris += n * (m instanceof THREE.InstancedMesh ? m.count : 1); });
    this.stats[name] = `${Math.round(tris)} tris, ${calls} calls, ${Math.round(performance.now() - t0)} ms`;
  }
  height(x: number, z: number) { return slope(z) * smooth(HILL.half, HILL.half - 12, Math.abs(x - HILL.x)); }
  ground(x: number, z: number) { return Math.max(this.height(x, z), this.stair.floor(x, z), ...this.floors.map((f) => f(x, z))); }
  area() { return { id: 'lab', ja: '試', kana: 'ため', romaji: 'tame', vi: 'thử' }; }
  inspect(): Cue | null { this.bell.beam.strike(); return 'bonsho'; }
  protected tick(dt: number) { this.bell.beam.update(dt); this.jizo.update(dt); }
}
