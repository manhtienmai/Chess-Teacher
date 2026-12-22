import * as THREE from 'three';
import { Region } from '../region';
import { Kit } from '../kit';
import { Flora, terrain } from '../nature';
import { noise2 } from '../../core/math';
import { brackets, hipRoof, koran, pagoda, pagodaFar, pagodaFloor, purlinY } from '../landmarks/pagoda';

/** Sân khấu thử cho tháp năm tầng, sẽ được thay bằng cảnh chùa thật. */
export default class Temple extends Region {
  constructor(lite: boolean) {
    super(lite, { fog: [90, 420] });
    this.spawn = { x: 0, z: 16, yaw: 0 };
    let k = new Kit();
    pagoda(k);
    this.addKit(k);
    const k2 = new Kit(); pagodaFar(k2); k2.group.position.set(26, 0, -4); this.addKit(k2);
    k = new Kit();
    k.at(-26, 0, -6, 0, () => {
      // cổng hai tầng: mái váy + nhập mẫu, đuôi cá
      const w = 10.8, d = 5.6, H = 1.25, reach = 0.95;
      for (const x of [-w / 2, -2.1, 2.1, w / 2]) for (const z of [-d / 2, 0, d / 2]) k.cyl('#c04a32', 0.2, 0.22, 4.1, x, 0, z, 10);
      k.at(0, 4.1, 0, 0, () => brackets(k, { w, d, h: 5.6 + purlinY(14.6, w, reach, H) - 4.1, reach, front: [-2.1, 2.1], side: [0], heft: H, light: 2 }));
      k.at(0, 5.6, 0, 0, () => hipRoof(k, { w: 14.6, d: 9.4, rise: 1.5, body: [w, d], inner: [9.6, 4.4], reach, heft: H, light: 2 }));
      k.at(0, 7.1, 0, 0, () => koran(k, { w: 10.8, d: 5.6, h: 0.6, heft: 1.3, light: 1 }));
      k.box('#efe6d6', 9.6, 1.6, 4.4, 0, 6.9, 0);
      k.at(0, 8.5, 0, 0, () => brackets(k, { w: 9.6, d: 4.4, h: 9.9 + purlinY(14, 9.6, reach, H) - 8.5, reach, front: [-1.9, 1.9], side: [], heft: H, light: 2 }));
      k.at(0, 9.9, 0, 0, () => hipRoof(k, { w: 14, d: 8.8, rise: 3.6, body: [9.6, 4.4], ridge: 9.4, reach, heft: H, light: 2, finial: 'shibi' }));
    });
    k.at(-26, 0, 12, 0.5, () => {
      const w = 5, d = 3;
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl('#7a5a40', 0.12, 0.14, 2.6, (x * w) / 2, 0, (z * d) / 2, 8);
      k.at(0, 3.1, 0, 0, () => hipRoof(k, { w: w + 3, d: d + 3, rise: 1.9, body: [w, d], reach: 0.3, light: 1.5 }));
    });
    this.addKit(k);
    const c1 = new THREE.Color('#d8cfbd'), c2 = new THREE.Color('#8fae6a');
    this.scene.add(terrain({ height: () => 0, paint: (x, z, c) => c.copy(c1).lerp(c2, Math.min(1, Math.max(0, (Math.hypot(x, z) - 17 + noise2(x * 0.3, z * 0.3) * 4) / 3))) }));
    const f = new Flora(() => 0);
    f.sakura([[-9.5, 6.5, 0.95], [-11, -5, 1.15], [10.5, -8, 1.2], [12, 8, 0.9], [-7, -13, 1.2], [4, -15, 1.1], [16, 0, 1.1], [-15, 1, 1]].map(([x, z, s]) => ({ x, z, s })));
    this.scene.add(f.group);
    this.stop(0, 14);
  }
  height() { return 0; }
  ground(x: number, z: number) { return pagodaFloor(x, z); }
  area() { return { id: 'temple', ja: '桜寺', kana: 'さくらでら', romaji: 'Sakuradera', vi: '' }; }
}
