import * as THREE from 'three';
import { clamp, damp, rng } from '../core/math';
import { Kit, shared, type Collider } from './kit';
import { BAMBOO, BRIDGE, GARDEN, PADDIES, PATHS, POND, SHRINE, groundAt, height, inRect, onBridge, pathDist, pondDist } from './layout';
import { Flora, Petals, pathMesh, terrain, water, type TreeSpot } from './nature';
import { Sky } from './sky';
import * as B from './buildings';
import * as P from './props';

export interface Spot {
  id: string;
  kind: 'word' | 'npc' | 'garden';
  x: number; y: number; z: number;
  /** Bán kính tương tác. */
  r: number;
}

const R = 0.38; // bán kính thân nhân vật

export class World {
  readonly scene = new THREE.Scene();
  readonly sky = new Sky(this.scene);
  readonly spots: Spot[] = [];
  readonly koiCount = 5;
  readonly petals: Petals;
  private colliders: Collider[] = [];
  private posts: { x: number; z: number; r: number }[] = [];
  private koi: { g: THREE.Group; tail: THREE.Object3D; phase: number; speed: number; rad: number; cx: number; cz: number }[] = [];
  private train = new THREE.Group();
  private trainT = 6;
  private cat = new THREE.Group();
  private glows: THREE.Points | null = null;
  private sparkles: THREE.Points | null = null;
  private sparkleIds: string[] = [];
  readonly fireworks: Fireworks;
  private bell = new THREE.Group();
  private bellSwing = 0;

  constructor(lite: boolean) {
    this.scene.add(terrain(), pathMesh(PATHS), water(this.sky.colors));
    this.buildTown();
    this.buildFlora(lite);
    this.buildKoi();
    this.buildTrain();
    this.petals = new Petals(lite ? 180 : 420);
    this.scene.add(this.petals.mesh);
    this.fireworks = new Fireworks(this.scene);
  }

  private word(id: string, x: number, z: number, y = 1.6, r = 3) {
    this.spots.push({ id, kind: 'word', x, y: groundAt(x, z) + y, z, r });
  }

  private buildTown() {
    const k = new Kit();
    const west = Math.PI / 2, east = -Math.PI / 2;

    // ——— Phố chính ———
    k.at(-7.7, 0, 36, west, () => B.machiya(k, { w: 9, d: 6.4, wall: '#f3e6cc', noren: { text: 'ラーメン', bg: '#c8321f' }, sign: { text: 'らーめん けんじ' }, banner: { text: 'ラーメン', bg: '#c8321f' }, lanterns: '#e6492f' }));
    k.at(-7.7, 0, 21.5, west, () => B.machiya(k, { w: 8.4, d: 6.4, tile: ['#4f6a5c', '#435b4f'], noren: { text: 'お茶', bg: '#3f6f4d' }, sign: { text: '茶房みどり', bg: '#dfe6c8' }, lanterns: '#fff0c9' }));
    k.at(8.2, 0, 36.4, east, () => B.konbini(k));
    k.at(7.7, 0, 20.5, east, () => B.machiya(k, { w: 8.4, d: 6.4, wall: '#efe0d4', tile: ['#6b4a57', '#5c3f4b'], noren: { text: '花', bg: '#8b4a78' }, sign: { text: '花屋はなこ', bg: '#f4dbe2' }, lanterns: '#ffd2dc' }));
    k.at(-7.9, 0, -1.5, west, () => B.machiya(k, { w: 8, d: 6, tall: true, noren: { text: '湯', bg: '#2f5597' }, sign: { text: '桜の湯' }, tile: ['#46536a', '#3a4559'], lanterns: '#fff0c9' }));
    k.at(8.4, 0, -4.5, east, () => B.machiya(k, { w: 7.4, d: 6, tall: false, wall: '#efe5d2', noren: { text: '傘', bg: '#35568f' }, sign: { text: '和傘屋' }, tile: ['#59627a', '#4b5369'] }));
    B.powerLines(k, k.group);
    k.at(3.75, 0, 29.6, east, () => { P.vending(k, '#d8432c', 'つめたい'); k.block(1.2, 0.9, 0, 0, 2); });
    k.at(3.75, 0, 28.3, east, () => { P.vending(k, '#2f6fb5', 'あたたかい'); k.block(1.2, 0.9, 0, 0, 2); });
    k.at(-3.35, 0, 43.6, west, () => P.postbox(k));
    k.at(-3.3, 0, 28.7, 0, () => P.lanternPost(k));
    k.at(-3.3, 0, 14.6, 0, () => P.lanternPost(k));
    k.at(3.4, 0, 14.6, Math.PI, () => P.lanternPost(k));
    k.at(3.4, 0, 6.2, Math.PI, () => P.lanternPost(k));
    k.at(-3.3, 0, 6.2, 0, () => P.lanternPost(k));
    // Hoa bày trước tiệm hoa
    const r = rng(8);
    for (let i = 0; i < 9; i++) {
      const z = 21.6 + (i % 5) * 0.62, x = 3.55 + Math.floor(i / 5) * 0.5, c = ['#e94f6b', '#f7c948', '#ffffff', '#b78bdc', '#f49ab4'][i % 5];
      k.cyl('#9a6a48', 0.17, 0.13, 0.3, x, 0, z, 8);
      for (let j = 0; j < 7; j++) k.ball(j % 3 ? c : '#5f9a55', 0.075, x + (r() - 0.5) * 0.28, 0.4 + r() * 0.17, z + (r() - 0.5) * 0.28);
    }
    this.posts.push({ x: 3.8, z: 22.9, r: 1.0 }, { x: -3.35, z: 43.6, r: 0.4 });
    this.word('ramen', -4.0, 33.7, 2.1, 3);
    this.word('ocha', -4.0, 19.4, 2.1, 3);
    this.word('konbini', 3.9, 38.2, 2.3, 3);
    this.word('hana', 3.7, 22.8, 1.1, 2.4);
    this.word('jihanki', 3.4, 28.9, 1.9, 2.4);
    this.word('posuto', -3.35, 43.6, 1.7, 2.2);
    this.word('chochin', -2.8, 14.6, 2.3, 2.4);

    // ——— Nhà ga ———
    B.station(k); B.rails(k);
    this.word('eki', -3.2, 55.4, 2.4, 3.2);
    this.word('densha', 0, 65.4, 1.8, 3.4);

    // ——— Nhà và vườn ———
    k.at(-35, 0, 3, 0, () => B.home(k));
    B.gardenFence(k);
    this.word('ie', -33, 7.2, 1.9, 3);
    this.word('jitensha', -30.7, 7.7, 1.2, 2.2);
    this.word('neko', -37.3, 8.0, 1.0, 2.2);
    this.spots.push({ id: 'garden', kind: 'garden', x: (GARDEN.x0 + GARDEN.x1) / 2, y: 1.6, z: GARDEN.z0 + 1.6, r: 2.4 });
    k.at(-29.5, 0, 12.2, 0, () => P.lanternPost(k));

    // ——— Ruộng lúa ———
    for (const p of PADDIES) {
      const w = p.x1 - p.x0, d = p.z1 - p.z0, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
      for (const s of [-1, 1]) { k.box('#93835f', w + 1, 0.24, 0.5, cx, -0.02, cz + (s * d) / 2); k.box('#93835f', 0.5, 0.24, d + 0.6, cx + (s * w) / 2, -0.02, cz); }
      k.block(w, d, cx, cz, 0.6);
    }
    k.at(-28, 0.1, 42, Math.PI * 0.03, () => P.kakashi(k));
    this.word('tanbo', -40, 44.3, 1.1, 3.4);
    this.word('kakashi', -28, 43.6, 1.9, 3.2);

    // ——— Công viên hoa anh đào ———
    k.at(31, 0, 45.5, 0.4, () => P.picnic(k));
    k.at(22.5, 0, 50.5, Math.PI * 0.85, () => P.teaBench(k));
    k.at(38, 0, 32.6, 0.2, () => P.teaBench(k));
    k.at(19.5, 0, 41.6, 0, () => P.stoneLantern(k));
    this.word('sakura', 26, 43.6, 1.9, 3.2);

    // ——— Ao và cầu ———
    B.bridge(k); B.pondEdge(k, rng(31));
    this.posts.push({ x: BRIDGE.x0, z: BRIDGE.z - 1.6, r: 0.25 }, { x: BRIDGE.x0, z: BRIDGE.z + 1.6, r: 0.25 }, { x: BRIDGE.x1, z: BRIDGE.z - 1.6, r: 0.25 }, { x: BRIDGE.x1, z: BRIDGE.z + 1.6, r: 0.25 });
    k.at(18.2, 0, -8.4, 0, () => P.stoneLantern(k)); k.at(50.2, 0, -8.2, 0, () => P.stoneLantern(k)); k.at(21, 0, 11, 0, () => P.stoneLantern(k));
    k.at(57.5, 0, 7.5, -Math.PI / 2, () => { P.teaBench(k); P.wagasa(k, 1.35, -0.3); k.at(-0.3, 0.5, 0, 0, () => P.teaSet(k)); k.block(1.9, 0.9, 0, 0, 0.8); });
    this.word('hashi', 21.4, -4, 1.9, 2.6);
    this.word('ike', 22.6, 5.6, 1.0, 2.6);
    this.word('koi', 34, -4, 1.4, 3.2);
    this.word('kasa', 56.6, 8.4, 2.0, 2.8);

    // ——— Rừng tre ———
    k.at(-44, height(-44, -27), -27, 0.5, () => { P.jizo(k, 1.25); k.at(0.85, 0, 0.1, -0.1, () => P.jizo(k, 0.8)); k.at(-0.75, 0, 0.15, 0.15, () => P.jizo(k, 0.7)); });
    for (const [x, z] of [[-21, -14.2], [-28.5, -24.3], [-39, -28.6]]) { k.at(x, height(x, z), z, 0, () => P.stoneLantern(k)); this.posts.push({ x, z, r: 0.5 }); }
    this.posts.push({ x: -44, z: -27, r: 1.1 });
    this.word('take', -33, -26.6, 1.7, 2.6);
    this.word('jizo', -43.6, -26, 1.6, 2.8);

    // ——— Đường torii lên đền ———
    k.at(0, 0, -13.2, 0, () => P.torii(k, 5.2, 5.4, 0.25));
    this.posts.push({ x: -2.6, z: -13.2, r: 0.4 }, { x: 2.6, z: -13.2, r: 0.4 });
    for (let z = -16; z > -40.4; z -= 0.9) k.box(Math.round(z / 0.9) % 2 ? '#c2bfb5' : '#b5b2a8', 4.6, 0.6, 0.92, 0, height(0, z - 0.45) - 0.57, z - 0.45);
    for (let i = 0; i < 13; i++) { const z = -17.6 - i * 1.75; k.at(0, height(0, z) - 0.05, z, 0, () => P.torii(k, 3.5, 3.5, 0.15)); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -19 - i * 6; k.at(s * 3.6, height(s * 3.6, z), z, 0, () => P.stoneLantern(k)); }
    this.word('torii', 1.7, -12.2, 2.3, 3);

    // ——— Đền Inari ———
    k.at(SHRINE.x, height(0, -59), SHRINE.z, 0, () => B.shrine(k));
    const Y = height(0, -45);
    for (const s of [-1, 1]) {
      k.at(s * 4.4, Y, -45.6, -s * 0.25, () => { P.fox(k, s); });
      this.posts.push({ x: s * 4.4, z: -45.6, r: 0.75 });
      for (const z of [-49.5, -52.4]) { k.at(s * 5.2, Y, z, 0, () => P.stoneLantern(k)); this.posts.push({ x: s * 5.2, z, r: 0.5 }); }
    }
    k.at(9.4, Y, -47.2, -0.7, () => P.emaRack(k)); this.posts.push({ x: 9.4, z: -47.2, r: 1.0 });
    k.at(-9.4, Y, -47.6, 0.5, () => P.temizuya(k)); this.posts.push({ x: -9.4, z: -47.6, r: 1.35 });
    k.box('#a4794f', 0.12, 1.0, 6, 13.2, Y, -56); for (const z of [-58.8, -56, -53.2]) k.box('#8d6b43', 0.16, 1.15, 0.16, 13.2, Y, z);
    k.at(11.6, Y, -56, -Math.PI / 2, () => P.teaBench(k));
    this.word('jinja', -2.9, -51.2, 2.2, 2.4);
    this.word('suzu', 0, -53.9, 2.2, 1.9);
    this.word('kitsune', 4.0, -44.4, 1.9, 2.4);
    this.word('ema', 8.6, -46.2, 1.6, 2.4);
    this.word('mizu', -8.5, -46.0, 1.4, 2.6);
    this.word('fujisan', 11.8, -61.5, 1.9, 3.4);

    this.scene.add(k.finish());
    this.colliders.push(...k.colliders);
    this.buildGlows(k.lamps);

    // Chuông đền, tách riêng để đung đưa được
    const b = new Kit();
    b.ball('#e0ad3d', 0.27, 0, -0.35, 0, 1, 1, 1, 2);
    b.box('#5c4312', 0.34, 0.03, 0.05, 0, -0.52, 0.24);
    b.rod('#d8432c', 0.055, [0, -0.6, 0], [0, -2.35, 0.1]); b.rod('#f4efe2', 0.05, [0.07, -0.6, 0], [0.07, -2.3, 0.1]);
    b.ball('#d8432c', 0.1, 0.02, -2.4, 0.1);
    this.bell.add(b.finish());
    this.bell.position.set(0, Y + 3.72, -53.9);
    this.scene.add(this.bell);

    const c = new Kit();
    P.cat(c);
    this.cat.add(c.finish());
    this.cat.position.set(-37.3, 0.42, 6.9);
    this.scene.add(this.cat);
  }

  private buildFlora(lite: boolean) {
    const f = new Flora();
    const sakura: TreeSpot[] = [
      // Hai hàng anh đào dọc phố
      { x: -5.4, z: 48.6, s: 1.1 }, { x: 5.8, z: 48.2, s: 1.05 }, { x: -6.3, z: 28.9, s: 1.05 }, { x: 7.0, z: 28.7, s: 0.95 }, { x: -5.6, z: 13.6, s: 1.1 }, { x: 6.1, z: 13.8, s: 1.1 },
      { x: 5.9, z: 4.2, s: 1.0 }, { x: -5.8, z: -8.6, s: 1.1 }, { x: 6.2, z: -11.6, s: 1.15 }, { x: -6.6, z: -14.2, s: 1.0 }, { x: 8.6, z: -17, s: 1.1 }, { x: -9.4, z: -18, s: 1.0 },
      // Công viên
      { x: 26, z: 47, s: 1.55 }, { x: 34.5, z: 49.5, s: 1.3 }, { x: 40, z: 43, s: 1.25 }, { x: 19, z: 53.5, s: 1.2 }, { x: 44.5, z: 51.5, s: 1.3 }, { x: 24.5, z: 34, s: 1.15 }, { x: 35, z: 30, s: 1.2 }, { x: 46, z: 31, s: 1.25 }, { x: 16.5, z: 37, s: 1.1 }, { x: 52, z: 40, s: 1.3 }, { x: 29, z: 56, s: 1.2 },
      // Quanh ao
      { x: 20, z: 14.5, s: 1.2 }, { x: 30, z: 16.5, s: 1.25 }, { x: 42, z: 15, s: 1.2 }, { x: 52, z: -14, s: 1.25 }, { x: 40, z: -24, s: 1.3 }, { x: 27, z: -23.5, s: 1.2 }, { x: 17, z: -15, s: 1.15 }, { x: 60.5, z: 1, s: 1.1 },
      // Nhà, đền
      { x: -25, z: 4, s: 1.15 }, { x: -44.5, z: 6.4, s: 1.15 }, { x: -11.8, z: -54, s: 1.1 }, { x: -12.2, z: -66, s: 1.2 }, { x: 12.3, z: -42, s: 1.05 }, { x: -12.6, z: -41, s: 1.05 }, { x: -19, z: 28, s: 1.2 }, { x: -58, z: 28, s: 1.2 },
    ];
    f.sakura(sakura);
    for (const s of sakura) this.posts.push({ x: s.x, z: s.z, r: 0.42 * s.s });

    const pines: TreeSpot[] = [{ x: 48, z: 8, s: 1.1 }, { x: 22, z: -17, s: 1.05 }, { x: 47, z: -19, s: 1.2 }, { x: -9.5, z: -70, s: 1.4 }, { x: -4, z: -71.5, s: 1.3 }, { x: -13, z: -48, s: 1.1 }, { x: -48, z: 0, s: 1.2 }, { x: 13.4, z: -49, s: 0.9 }, { x: -27.5, z: -1, s: 1.0 }];
    f.pine(pines);
    for (const s of pines) this.posts.push({ x: s.x, z: s.z, r: 0.35 * s.s });

    const r = rng(77), wood: TreeSpot[] = [];
    const blocked = (x: number, z: number) =>
      pathDist(x, z) < 1.2 || pondDist(x, z) < 1.25 || this.colliders.some((c) => inRect(c, x, z, 1.2)) || PADDIES.some((p) => inRect(p, x, z, 1.5)) || inRect(GARDEN, x, z, 1.5);
    for (let i = 0; i < 2600 && wood.length < (lite ? 150 : 260); i++) {
      const x = (r() - 0.5) * 230, z = -118 + r() * 176;
      const rim = Math.max(Math.abs(x) - 60, -z - 73);
      if (z < -58 && x > 3 && x < 44) continue; // chừa tầm nhìn ra núi Phú Sĩ
      const slope = Math.abs(x) > 15 && z < -34 && z > -76 && Math.abs(x) < 60;
      if ((rim < 1 && !slope) || blocked(x, z)) continue;
      if (Math.hypot((x - BAMBOO.x) / BAMBOO.rx, (z - BAMBOO.z) / BAMBOO.rz) < 1.15) continue;
      if (wood.some((s) => Math.hypot(s.x - x, s.z - z) < 3)) continue;
      wood.push({ x, z, s: 1.0 + r() * 0.8, tint: r() < 0.16 ? '#fbc0d0' : undefined });
    }
    f.broadleaf(wood);
    for (const s of wood) this.posts.push({ x: s.x, z: s.z, r: 0.35 });

    const bushes: TreeSpot[] = [];
    for (let i = 0; i < 900 && bushes.length < 90; i++) {
      const x = (r() - 0.5) * 118, z = -72 + r() * 128, d = pathDist(x, z);
      if (d < 0.6 || d > 3.4 || pondDist(x, z) < 1.15 || inRect(GARDEN, x, z, 1) || this.colliders.some((c) => inRect(c, x, z, 0.7)) || PADDIES.some((p) => inRect(p, x, z, 1)) || (Math.abs(x) < 12 && z < -38) || this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 2.2)) continue;
      bushes.push({ x, z, s: 0.8 + r() * 0.6 });
    }
    f.bushes(bushes);
    for (const s of f.bamboo()) this.posts.push({ x: s.x, z: s.z, r: 0.12 });
    f.rice();
    f.meadow(lite ? 4200 : 11000, (x, z) =>
      pathDist(x, z) < 0.12 || pondDist(x, z) < 1.1 || this.colliders.some((c) => inRect(c, x, z, 0.1)) || PADDIES.some((p) => inRect(p, x, z, 0.4)) ||
      (Math.abs(x) < 12.5 && z < -40 && z > -72) || (Math.abs(x) < 2.5 && z < -13 && z > -42) || (z > 59 && Math.abs(x) < 15));
    this.scene.add(f.group);
  }

  private buildKoi() {
    const looks: [string, string][] = [['#f4f1ea', '#e8572f'], ['#ef7a35', '#f7f2e8'], ['#f7f2e8', '#e8572f'], ['#f2b53d', '#ffffff'], ['#f4f1ea', '#33343c']];
    looks.slice(0, this.koiCount).forEach(([a, b], i) => {
      const k = new Kit(), g = new THREE.Group();
      k.ball(a, 0.3, 0, 0, 0, 0.62, 0.5, 1.9, 2);
      k.ball(b, 0.2, 0.02, 0.07, 0.2, 0.75, 0.45, 1.1, 2); k.ball(b, 0.17, -0.02, 0.06, -0.28, 0.75, 0.45, 1, 2);
      for (const s of [-1, 1]) k.boxr(a, 0.26, 0.02, 0.15, s * 0.23, -0.02, 0.22, 0, s * 0.5, s * -0.2);
      g.add(k.finish());
      const t = new Kit();
      t.boxr(b, 0.03, 0.24, 0.36, 0, 0, -0.17, 0, 0, 0.9); t.boxr(a, 0.03, 0.24, 0.36, 0, 0, -0.17, 0, 0, -0.9);
      const tail = t.finish();
      tail.position.z = -0.52;
      g.add(tail);
      g.scale.setScalar(1.35);
      this.scene.add(g);
      this.koi.push({ g, tail, phase: (i / this.koiCount) * 6.28, speed: 0.2 + i * 0.022, rad: 2.6 + (i % 3) * 1.25, cx: 28.4 + (i % 2) * 1.2, cz: 0.6 + (i % 3) * 0.6 });
    });
  }

  private buildTrain() {
    const k = new Kit(), cream = '#f4e6c6', red = '#cf3f2c';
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
    this.train.add(k.finish());
    this.train.position.set(-160, 0.18, 69.6);
    this.scene.add(this.train);
  }

  private pointTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  /** Quầng sáng ấm quanh đèn lồng ban đêm. */
  private buildGlows(lamps: { p: THREE.Vector3; r: number }[]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => l.p.toArray()), 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(lamps.map((l) => l.r), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMap: { value: this.pointTexture() }, uGlow: shared.glow, uScale: { value: 900 } },
      vertexShader: 'attribute float aSize; uniform float uScale; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=min(aSize*uScale/-v.z,520.); gl_Position=projectionMatrix*v; gl_Position.z-=.004*gl_Position.w; }',
      fragmentShader: 'uniform sampler2D uMap; uniform float uGlow; void main(){ float a=texture2D(uMap,gl_PointCoord).a; gl_FragColor=vec4(vec3(1.,.62,.28)*a*uGlow*.62,1.); }',
    });
    this.glows = new THREE.Points(g, mat);
    this.glows.frustumCulled = false;
    this.scene.add(this.glows);
  }

  /** Đốm sáng nhỏ báo hiệu từ chưa khám phá. */
  setUndiscovered(ids: string[]) {
    if (this.sparkles) { this.scene.remove(this.sparkles); this.sparkles.geometry.dispose(); }
    this.sparkleIds = ids;
    const list = this.spots.filter((s) => ids.includes(s.id));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((s) => [s.x, s.y + 0.25, s.z]), 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: shared.time },
      vertexShader: 'uniform float uTime; varying float vP; void main(){ vec3 p=position; vP=position.x*3.+position.z; p.y+=sin(uTime*2.+vP)*.1; vec4 v=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp(300./-v.z,7.,60.); gl_Position=projectionMatrix*v; }',
      fragmentShader: `uniform float uTime; varying float vP; void main(){ vec2 p=gl_PointCoord*2.-1.; float a=atan(p.y,p.x)+uTime*.5, r=length(p);
        float petal=.5+.32*abs(cos(a*2.5)); float s=smoothstep(petal+.06,petal-.02,r); float core=smoothstep(.2,.14,r); if(s<.05) discard;
        gl_FragColor=vec4(mix(vec3(1.,.45,.58),vec3(1.,.93,.6),core),s);
        #include <colorspace_fragment>
        }`,
    });
    this.sparkles = new THREE.Points(g, mat);
    this.sparkles.frustumCulled = false;
    this.scene.add(this.sparkles);
  }
  isUndiscovered(id: string) { return this.sparkleIds.includes(id); }

  addPost(x: number, z: number, r: number) { const p = { x, z, r }; this.posts.push(p); return () => { this.posts = this.posts.filter((q) => q !== p); }; }

  ringBell() { this.bellSwing = 1; }

  /** Đẩy vị trí mới ra khỏi vật cản. `from` là vị trí trước đó. */
  resolve(from: THREE.Vector3, to: THREE.Vector3) {
    let x = clamp(to.x, -61, 63), z = clamp(to.z, -73, 65.1);
    if (z > 59.2) { if (Math.abs(from.x) > 13.6) z = 59.2; else x = clamp(x, -13.4, 13.4); }
    if (onBridge(from.x, from.z) && x > BRIDGE.x0 + 0.4 && x < BRIDGE.x1 - 0.4) z = clamp(z, BRIDGE.z - BRIDGE.half + 0.15, BRIDGE.z + BRIDGE.half - 0.15);
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders) {
        if (x < c.x0 - R || x > c.x1 + R || z < c.z0 - R || z > c.z1 + R) continue;
        const d = [x - (c.x0 - R), c.x1 + R - x, z - (c.z0 - R), c.z1 + R - z], m = Math.min(...d);
        if (m === d[0]) x = c.x0 - R; else if (m === d[1]) x = c.x1 + R; else if (m === d[2]) z = c.z0 - R; else z = c.z1 + R;
      }
      for (const p of this.posts) {
        const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz), min = p.r + R * 0.8;
        if (l < min && l > 1e-4) { x = p.x + (dx / l) * min; z = p.z + (dz / l) * min; }
      }
      if (!onBridge(x, z)) {
        const p = pondDist(x, z);
        if (p < 1.05) { x = POND.x + (x - POND.x) * (1.05 / p); z = POND.z + (z - POND.z) * (1.05 / p); }
      }
    }
    to.x = x; to.z = z;
  }

  /** Khoảng cách camera tối đa trước khi đâm vào nhà. */
  cameraRoom(origin: THREE.Vector3, dir: THREE.Vector3, want: number): number {
    const steps = 18;
    for (let i = 2; i <= steps; i++) {
      const t = (want * i) / steps, x = origin.x + dir.x * t, y = origin.y + dir.y * t, z = origin.z + dir.z * t;
      if (this.colliders.some((c) => c.h > 2.5 && y < c.h && inRect(c, x, z, 0.35))) return Math.max(1.3, (want * (i - 1)) / steps);
    }
    return want;
  }

  nearest(p: THREE.Vector3): Spot | null {
    let best: Spot | null = null, bd = Infinity;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < s.r && d - (s.kind === 'npc' ? 0.8 : 0) < bd) { bd = d - (s.kind === 'npc' ? 0.8 : 0); best = s; }
    }
    return best;
  }

  update(dt: number, focus: THREE.Vector3) {
    shared.time.value += dt;
    const t = shared.time.value;
    this.sky.update(dt, focus);
    this.petals.update(focus, focus.x < -16 && focus.z < 0 ? 0.25 : 1);
    for (const k of this.koi) {
      k.phase += k.speed * dt;
      const a = k.phase, x = k.cx + Math.cos(a) * k.rad, z = k.cz + Math.sin(a) * k.rad * 1.25;
      const nx = k.cx + Math.cos(a + 0.05) * k.rad, nz = k.cz + Math.sin(a + 0.05) * k.rad * 1.25;
      k.g.position.set(x, POND.level - 0.12 + Math.sin(t + k.phase * 3) * 0.04, z);
      k.g.rotation.y = Math.atan2(nx - x, nz - z) + Math.sin(t * 5 + k.phase) * 0.12;
      k.tail.rotation.y = Math.sin(t * 7 + k.phase) * 0.5;
    }
    // Tàu chạy vào, dừng ở sân ga, rồi rời đi. Một vòng 44 giây.
    this.trainT = (this.trainT + dt) % 44;
    const q = this.trainT, inn = clamp(q / 12, 0, 1), out = clamp((q - 22) / 12, 0, 1);
    this.train.position.x = q < 22 ? -170 * Math.pow(1 - inn, 2.2) : 170 * Math.pow(out, 2.2);
    this.train.visible = q < 34;
    this.cat.rotation.y = 0.3 + Math.sin(t * 0.5) * 0.35;
    this.cat.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
    this.bellSwing *= 1 - damp(0.9, dt);
    this.bell.rotation.z = Math.sin(t * 9) * 0.22 * this.bellSwing;
    this.bell.rotation.x = Math.sin(t * 7) * 0.12 * this.bellSwing;
    this.fireworks.update(dt);
  }
}

/** Pháo hoa bắn lên phía sau đền. */
export class Fireworks {
  private pts: THREE.Points;
  private n = 6000;
  private vel = new Float32Array(this.n * 3);
  private life = new Float32Array(this.n);
  private head = 0;
  private rockets: { p: THREE.Vector3; vy: number; top: number; c: THREE.Color; type: number }[] = [];
  private timer = 0;
  private left = 0;
  onBoom: (() => void) | null = null;

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    g.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float aLife; varying vec3 vC; varying float vL; void main(){ vC=color; vL=aLife; vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=aLife>0.?clamp(900./-v.z,3.,16.):0.; gl_Position=projectionMatrix*v; }',
      fragmentShader: 'varying vec3 vC; varying float vL; void main(){ float d=length(gl_PointCoord-.5); if(d>.5||vL<=0.) discard; gl_FragColor=vec4(vC*smoothstep(.5,.0,d)*min(1.,vL*1.4)*1.6,1.); }',
    }));
    this.pts.frustumCulled = false;
    scene.add(this.pts);
  }

  start(count: number) { this.left = count; this.timer = 0.6; }
  get running() { return this.left > 0; }

  private emit(p: THREE.Vector3, vx: number, vy: number, vz: number, c: THREE.Color, life: number) {
    const i = this.head = (this.head + 1) % this.n;
    p.toArray(this.pts.geometry.attributes.position.array as Float32Array, i * 3);
    c.toArray(this.pts.geometry.attributes.color.array as Float32Array, i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = life;
  }

  update(dt: number) {
    if (this.left > 0 && (this.timer -= dt) <= 0) {
      this.left--;
      this.timer = 0.3 + Math.random() * 0.65;
      const c = new THREE.Color(['#ff6b57', '#ffd15c', '#7fd0ff', '#ff9ac0', '#9df0a8', '#d9a6ff'][Math.floor(Math.random() * 6)]);
      this.rockets.push({ p: new THREE.Vector3(-55 + Math.random() * 120, 8, -135 - Math.random() * 25), vy: 44 + Math.random() * 10, top: 52 + Math.random() * 40, c, type: Math.floor(Math.random() * 3) });
    }
    this.rockets = this.rockets.filter((r) => {
      r.p.y += r.vy * dt;
      this.emit(r.p, (Math.random() - 0.5) * 2, -4, 0, new THREE.Color('#ffdf9e'), 0.5);
      if (r.p.y < r.top) return true;
      const gold = new THREE.Color('#ffe7ad');
      for (let i = 0; i < 300; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * 6.28, s = Math.sqrt(1 - u * u);
        const v = r.type === 1 ? (i % 2 ? 30 : 16) : r.type === 2 ? 14 + Math.random() * 18 : 27 + Math.random() * 2;
        this.emit(r.p, s * Math.cos(a) * v, u * v, s * Math.sin(a) * v, r.type === 1 && i % 2 === 0 ? gold : r.c, 1.5 + Math.random() * 0.8);
      }
      this.onBoom?.();
      return false;
    });
    const pos = this.pts.geometry.attributes.position.array as Float32Array;
    const drag = Math.exp(-1.15 * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k] *= drag; this.vel[k + 1] = this.vel[k + 1] * drag - 5.2 * dt; this.vel[k + 2] *= drag;
      pos[k] += this.vel[k] * dt; pos[k + 1] += this.vel[k + 1] * dt; pos[k + 2] += this.vel[k + 2] * dt;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.geometry.attributes.color.needsUpdate = true;
    this.pts.geometry.attributes.aLife.needsUpdate = true;
  }
}
