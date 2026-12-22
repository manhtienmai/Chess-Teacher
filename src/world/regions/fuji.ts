import * as THREE from 'three';
import { Water } from '../../render/water';
import { FUJI_SKY, MountFuji, type MountFujiOptions } from '../landmarks/fuji';
import { Flora } from '../nature';
import { Region } from '../region';

/** Sân khấu thử cho núi Phú Sĩ: sẽ được thay bằng cảnh thật. */
export default class Fuji extends Region {
  fuji: MountFuji;
  private water: Water;
  private land: THREE.Mesh;
  constructor(lite: boolean) {
    super(lite, FUJI_SKY);
    this.fuji = new MountFuji(this.sky, { lite });
    this.scene.add(this.fuji.group);
    this.water = new Water(new THREE.PlaneGeometry(6000, 1200).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#2c5f78', alpha: 0.75, ripple: 0.16, mirror: 0.92, scale: 0.75, flow: [0.04, 0.02] });
    this.water.position.set(0, 0, -606);
    this.scene.add(this.water);
    this.land = new THREE.Mesh(new THREE.PlaneGeometry(4000, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7d9a62' }));
    this.land.position.set(0, 0.6, 194);
    this.scene.add(this.land);
    const flora = new Flora(() => 0.6);
    flora.sakura([{ x: -7.5, z: -2, s: 1.25 }, { x: 9, z: -1, s: 1.1 }, { x: -14, z: 3, s: 1 }, { x: 16, z: 4, s: 1.2 }]);
    this.scene.add(flora.group);
    this.stop(0, 4);
  }
  /** Đổi cấu hình khi chụp thử. */
  swap(o: MountFujiOptions) {
    this.scene.remove(this.fuji.group);
    this.fuji = new MountFuji(this.sky, o);
    this.scene.add(this.fuji.group);
    this.water.visible = o.foot !== 'plain';
    this.land.position.z = o.foot === 'plain' ? -200 : 194;
    this.land.scale.z = o.foot === 'plain' ? 3 : 1;
  }
  height() { return 0.6; }
  protected tick(dt: number, t: number) { this.fuji.update(dt, t); }
  area() { return { id: 'fuji', ja: '河口湖', kana: 'かわぐちこ', romaji: 'Kawaguchiko', vi: '' }; }
}
