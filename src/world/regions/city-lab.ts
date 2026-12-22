import { CITY_SKY, StreetKit, brickApartment, busStop, cables, cityCarpet, planter, road, skytreeCity, stopMark, streetLamp, streetWall, towerBlock, towerCity, type CityOptions, type RoadPlan } from '../city';
import { Kit } from '../kit';
import { vending } from '../props';
import { Crowd, gazers } from '../crowd';
import { Traffic, parked } from '../traffic';
import { Region } from '../region';

/** Sân khấu thử nghiệm của thành phố Tokyo, chỉ dùng khi phát triển. */
abstract class Stage extends Region {
  constructor(lite: boolean) { super(lite, CITY_SKY); this.limits = { x0: -200, x1: 200, z0: -200, z1: 200 }; this.stop(0, 4); }
  protected carpet(o: CityOptions) {
    const t = performance.now(), city = cityCarpet(this.sky, { ...o, lite: this.lite });
    Object.assign(window, { cityStats: { nha: city.buildings, tamGiac: city.triangles, ms: Math.round(performance.now() - t), ...city.stats } });
    this.scene.add(city.group);
  }
  height() { return 0; }
  area() { return { id: 'lab', ja: '試', kana: 'ため', romaji: 'tame', vi: 'thử' }; }
}
/** Nhìn từ Tháp Tokyo, -Z là hướng bắc. */
export class TowerLab extends Stage { constructor(lite: boolean) { super(lite); this.carpet(towerCity()); } }
/** Nhìn từ Skytree, -Z là hướng tây. */
export class SkytreeLab extends Stage { constructor(lite: boolean) { super(lite); this.carpet(skytreeCity({ rot: 270 })); } }
export default TowerLab;

/** Phố ở tầm đi bộ, thảm thành phố làm phông. */
export class StreetLab extends Stage {
  private plan: RoadPlan | undefined;
  constructor(lite: boolean) {
    super(lite);
    this.limits = { x0: -40, x1: 40, z0: -70, z1: 70 };
    this.carpet(towerCity({ rot: 296, zones: [{ kind: 'empty', shape: { x0: -26, x1: 26, z0: -75, z1: 75 } }] }));
    const k = new StreetKit(), soil = new Kit();
    soil.box('#8c8a84', 60, 0.5, 156, 0, -0.55, 0);
    this.plan = road(k, { len: 150, width: 6.4, walk: [3.2, 3.2], zebra: [8], trees: 0, gaps: [{ z: -22, w: 5, side: 1 }], name: '芝公園', planters: false });
    k.at(-6.55, 0.19, -10, Math.PI / 2, () => streetWall(k, { len: 120, seed: 3, collide: true }));
    k.at(6.55, 0.19, 30, -Math.PI / 2, () => streetWall(k, { len: 62, seed: 5, mix: ['cafe', 'florist', 'izakaya', 'books', 'ramen', 'pharmacy'] }));
    k.at(6.6 + 5.6, 0.19, -10, -Math.PI / 2, () => brickApartment(k, { seed: 2, w: 17 }));
    k.at(6.6 + 7, 0.19, -39, -Math.PI / 2, () => towerBlock(k, { seed: 4, name: '芝ビル' }));
    k.at(6.6 + 0.6, 0, -22, Math.PI / 2, () => stopMark(k, 2.4));
    cables(k, [[-3.75, 66], [-3.75, 36], [-3.75, 13.2], [-3.75, -20], [-3.75, -52]], { y: () => 0.19 });
    k.at(-6.1, 0.19, 24, Math.PI / 2, () => vending(k, '#d8432c', 'つめた〜い')); k.at(3.9, 0.19, 0.4, -Math.PI / 2, () => busStop(k)); k.at(6.1, 0.19, -4, -Math.PI / 2, () => planter(k)); k.at(6.05, 0.19, -52, -Math.PI / 2, () => streetLamp(k, 'post'));
    this.addKit(soil); this.addKit(k);
    const height = (x: number, z: number) => this.ground(x, z), P = this.plan, c = P.crossings[0];
    this.traffic = new Traffic([
      { pts: P.up, closed: false, count: 6, speed: 8, stops: [{ at: c.stopUp, group: 0 }] }, { pts: P.down, closed: false, count: 6, speed: 8, stops: [{ at: c.stopDown, group: 0 }] },
    ], { height, lite });
    this.crowd = new Crowd({ height, lite, walks: [{ pts: P.walks[0], w: 1.5, count: 24 }, { pts: P.walks[1], w: 1.5, count: 20 }, { pts: [c.a, c.b], w: 3, count: 4, waits: [{ at: c.a, group: 0 }, { at: c.b, group: 0 }] }], standers: gazers(5, -4.6, 18, 1.1, [0, -60]) });
    this.scene.add(this.traffic.group, this.crowd.group);
    this.crowd.block(this);
    Object.assign(window, { cityStats: { nguoi: this.crowd.people.length, tamGiac: this.crowd.triangles, xe: this.traffic.cars.length } });
  }
  private traffic: Traffic | undefined; private crowd: Crowd | undefined;
  protected tick(dt: number, _t: number, p: { x: number; z: number }) { this.traffic?.update(dt, p); this.crowd?.update(dt, p); }
  protected confine(_from: { x: number; z: number }, to: { x: number; z: number }) { this.traffic?.push(to); }
  ground(x: number, z: number) { return this.plan?.lift(x, z) ?? 0.19; }
}

/** Bàn xoay soi từng mẫu xe và người. */
export class ModelLab extends Stage {
  constructor(lite: boolean) {
    super(lite);
    const k = new Kit(); k.box('#b9b5ab', 80, 0.5, 60, 0, -0.5, 0); this.addKit(k);
    (['taxi', 'sedan', 'van', 'bicycle', 'bus'] as const).forEach((v, i) => this.scene.add(parked(v, [{ x: -7 + i * 3.4, z: 0, ry: 0.5 }, { x: -7 + i * 3.4, z: -9, ry: 0.5 + Math.PI }])));
    const poses = ['stand', 'photo', 'point', 'look', 'sit'] as const;
    const crowd = new Crowd({ standers: Array.from({ length: 20 }, (_, i) => ({ x: -5 + (i % 10) * 1.1, z: 9 + Math.floor(i / 10) * 1.6, face: 0.2 - (i % 3) * 0.3, pose: poses[i % 5], yukata: i % 3 === 1 })), umbrella: 0.6, walks: [{ pts: [[-6, 6.5], [6, 6.5]], count: 8, w: 1 }] });
    this.crowd = crowd; this.scene.add(crowd.group);
    Object.assign(window, { cityStats: { nguoi: crowd.people.length, tamGiac: crowd.triangles } });
  }
  private crowd: Crowd | undefined;
  protected tick(dt: number) { this.crowd?.update(dt); }
}

/** Bãi cỏ giữa thành phố, soi đường chân trời từ mặt đất. */
export class ParkLab extends Stage {
  constructor(lite: boolean) {
    super(lite);
    this.carpet(towerCity({ rot: 296, zones: [{ kind: 'empty', shape: { x: 0, z: 0, r: 88 } }, { kind: 'park', shape: { x: 0, z: 0, r: 150 } }] }));
    const k = new Kit(); k.cyl('#8fae5c', 100, 100, 0.4, 0, -0.38, 0, 48); this.addKit(k);
  }
}
