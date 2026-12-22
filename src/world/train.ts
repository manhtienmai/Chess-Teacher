import * as THREE from 'three';
import { clamp } from '../core/math';
import { Kit } from './kit';

/** Tàu một toa chạy dọc trục x, ghé ga ở x = `stopX` rồi rời đi. */
export class Train {
  readonly group = new THREE.Group();
  private t = 6;

  constructor(z: number, private o: { y?: number; stopX?: number; run?: number; band?: string; body?: string; cars?: number } = {}) {
    const { band = '#cf3f2c', body = '#f4e6c6', cars = 1 } = o;
    for (let c = 0; c < cars; c++) {
      const g = Train.car(band, body);
      g.position.x = (c - (cars - 1) / 2) * 15.5;
      this.group.add(g);
    }
    this.group.position.set(-(o.run ?? 170), o.y ?? 0.18, z);
  }

  private static car(band: string, body: string) {
    const k = new Kit(), cream = body, red = band;
    k.box('#33343c', 14, 0.5, 2.1, 0, 0.35, 0);
    k.box(red, 15, 1.25, 2.5, 0, 0.75, 0);
    k.box(cream, 15, 1.35, 2.5, 0, 2.0, 0);
    k.box(red, 15.04, 0.14, 2.54, 0, 2.02, 0);
    k.box('#8b9096', 15.2, 0.25, 2.3, 0, 3.35, 0); k.box('#7a8087', 13, 0.2, 1.5, 0, 3.58, 0);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++) if (i !== 2 && i !== 6) k.lit('#dff1f7', 1.05, 0.8, 0.04, -6 + i * 1.5, 2.3, s * 1.26);
      for (const x of [-3, 3]) { k.box('#e9d9b4', 1.1, 2.1, 0.05, x, 0.95, s * 1.26); k.lit('#dff1f7', 0.36, 0.95, 0.05, x - 0.25, 1.95, s * 1.28); k.lit('#dff1f7', 0.36, 0.95, 0.05, x + 0.25, 1.95, s * 1.28); }
      k.lit('#dff1f7', 0.05, 0.85, 0.85, s * 7.51, 2.25, -0.55); k.lit('#dff1f7', 0.05, 0.85, 0.85, s * 7.51, 2.25, 0.55);
      k.lit('#fff3c0', 0.06, 0.24, 0.24, s * 7.52, 1.2, -0.8); k.lit('#fff3c0', 0.06, 0.24, 0.24, s * 7.52, 1.2, 0.8);
      for (const x of [-5.2, -3.9, 3.9, 5.2]) k.put(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 14), '#22242b', x, 0.4, s * 0.72, Math.PI / 2);
    }
    return k.finish();
  }

  /** Một vòng 44 giây: vào ga, dừng 10 giây, rời ga. */
  update(dt: number) {
    this.t = (this.t + dt) % 44;
    const q = this.t, run = this.o.run ?? 170, inn = clamp(q / 12, 0, 1), out = clamp((q - 22) / 12, 0, 1);
    this.group.position.x = (this.o.stopX ?? 0) + (q < 22 ? -run * Math.pow(1 - inn, 2.2) : run * Math.pow(out, 2.2));
    this.group.visible = q < 34;
  }
}
