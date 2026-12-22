import * as THREE from 'three';
import type { Look } from '../../characters/avatar';
import { clamp, lerp, noise2, rng, smooth } from '../../core/math';
import { noMirror, Water } from '../../render/water';
import { Crowd, gazers } from '../crowd';
import { Kit } from '../kit';
import { MountFuji } from '../landmarks/fuji';
import { pagoda } from '../landmarks/pagoda';
import { Flora, inRect, pathMesh, terrain, type TreeSpot } from '../nature';
import * as P from '../props';
import { Region, type Cue, type NpcPlace } from '../region';
import type { SkyOptions } from '../sky';
import * as T from '../temple-kit';
import { Train } from '../train';
import { LampPool, Orchard, fallenPetals, petalled, type BloomSpot } from './temple-bloom';
import * as L from './temple-layout';
import { Birds, sandoMesh } from './temple-life';
import { Detail } from './temple-lod';
import * as D from './temple-props';
import { farGround, valley } from './temple-valley';

/** Nắng xiên từ hai bên: người lên chùa (nhìn -Z) và người trên đài ngắm (nhìn +Z) đều được chiếu sáng. */
const SKY: SkyOptions = {
  fuji: null, ridges: [], fog: [170, 1050], shadow: 44,
  moods: [
    { top: '#6aa3d6', mid: '#bfdcec', low: '#ffe3d6', sun: '#ffe4c2', dir: [0.86, 0.52, -0.16], cloud: 0.45, ambPower: 1.8 },
    { dir: [0.5, 1, 0.16], cloud: 0.55 },
    { top: '#33519c', mid: '#b79cc0', low: '#ffcf98', sun: '#ffb880', sunPower: 2.6, amb: '#c3c6ec', ground: '#9c7f7e', dir: [-0.9, 0.34, 0.2], ambPower: 1.55, hill: '#6a6594', cloud: 0.5 },
    { dir: [-0.36, 0.39, -0.86], cloud: 0.35 },
  ],
};
const LOOKS: Record<string, Look> = {
  shokei: { skin: '#eec7a2', hair: 'short', hairColor: '#cda98a', outfit: 'hakama', color: '#4a4650', accent: '#c98a35', scale: 1.06 },
  kiku: { skin: '#f0cfae', hair: 'bun', hairColor: '#c9c6c2', outfit: 'yukata', color: '#6f8f7a', accent: '#b5533f', apron: '#f6efe0', scale: 0.94 },
};
/** Mắt người ngắm trên đài: gốc của bố cục cuối cùng. */
const EYE: [number, number, number] = [-27.4, L.DECK + 1.72, L.PLATE.z1 + 0.6];

/** 桜寺 Sakuradera: từ ga nhỏ qua cổng, sân chùa, thềm đá hoa anh đào lên tháp và đài ngắm núi Phú Sĩ. */
export default class Temple extends Region {
  readonly npcs: NpcPlace[] = [
    { id: 'shokei', x: -36.6, z: -153.4, face: -0.25, look: LOOKS.shokei },
    { id: 'kiku', x: -3.5, z: 51.6, face: 1.2, look: LOOKS.kiku },
  ];
  private fuji: MountFuji;
  private train = new Train(L.PLATFORM.rail, { cars: 2, band: '#d9708f', body: '#f7efe2', y: 0.2, run: 230 });
  private bell!: T.BellTower;
  private jizo: T.JizoRow[] = [];
  private stair!: T.Stair;
  private skyStair!: T.Stair;
  private floors: T.Floor[] = [];
  private crowd!: Crowd;
  private birds!: Birds;
  private ponds: Water[] = [];
  private lamps: THREE.Vector3[] = [];
  private kits: Kit[] = [];
  private eye = new THREE.Vector3();
  private ringing = 0;
  private tower!: Kit;
  private detail = new Detail();
  private trees: BloomSpot[] = [];

  constructor(lite: boolean) {
    super(lite, SKY);
    this.spawn = { ...L.SPAWN, yaw: 0 };
    this.arrival = 2;
    this.limits = { x0: -60, x1: 40, z0: -204, z1: 86 };
    this.ambience = { wind: 0.9, water: 0.25, birds: 1, insects: 0.7 };
    this.fuji = new MountFuji(this.sky, { distance: 2300, foot: 'plain', turn: Math.PI - 0.02, scale: 1.46, x: EYE[0], y: L.VALLEY, z: EYE[2], lite });
    this.scene.add(this.fuji.group, this.train.group);
    this.buildApproach();
    this.buildCourt();
    this.buildPondside();
    this.buildStair();
    this.buildTerrace();
    this.plant();
    this.buildGround();
    this.buildWater();
    this.buildLife();
    this.compose();
  }

  // ——— Địa hình, va chạm ———
  height(x: number, z: number) { return L.height(x, z); }
  ground(x: number, z: number) {
    const h = Math.max(this.height(x, z), L.deckAt(x, z));
    return this.floors.reduce((m, f) => Math.max(m, f(x, z)), Math.max(h, this.stair?.floor(x, z) ?? h, this.skyStair?.floor(x, z) ?? h));
  }
  area(x: number, z: number) { return L.areaAt(x, z); }
  surface(x: number, z: number) {
    if (L.onBridge(x, z) || L.onMoon(x, z) || inRect(L.PLATE, x, z) || (x > 17 && z < -51 && z > -54)) return 'wood' as const;
    return z > 14 && Math.abs(x) > 4 && z < 64 ? 'grass' as const : 'stone' as const;
  }
  petalRain(p: THREE.Vector3) { return p.z < -194 ? 0.45 : p.z < -62 ? 1 : 0.8; }
  protected confine(_from: { x: number; z: number }, to: { x: number; z: number }) {
    L.keepIn(to);
    if (!L.onMoon(to.x, to.z)) for (let i = 0; i < 4; i++) {
      const d = L.pondEdge(to.x, to.z);
      if (d > 0.55) break;
      const gx = L.pondEdge(to.x + 0.1, to.z) - L.pondEdge(to.x - 0.1, to.z), gz = L.pondEdge(to.x, to.z + 0.1) - L.pondEdge(to.x, to.z - 0.1), l = Math.hypot(gx, gz) || 1;
      to.x += (gx / l) * (0.56 - d); to.z += (gz / l) * (0.56 - d);
    }
  }
  /** Camera không chui vào chiếc đèn lồng lớn và gầm lầu cổng khi người chơi bước qua. */
  cameraRoom(o: THREE.Vector3, dir: THREE.Vector3, want: number) {
    let room = super.cameraRoom(o, dir, want);
    if (o.z < -51.2 && o.z > -53.1 && o.x > 17 && o.x < 34) room = Math.min(room, Math.max(0.6, dir.z < 0 ? (o.z + 55.6) / -dir.z : room)); // hiên vườn đá: lùi vào trong thư viện là cùng
    if (o.y < L.COURT + 3 && Math.abs(o.x) < 7 && Math.abs(o.z) < 11) for (let t = 0.8; t < room; t += 0.3) {
      const x = o.x + dir.x * t, y = o.y + dir.y * t - L.COURT, z = o.z + dir.z * t;
      if (Math.abs(x) < 6 && Math.abs(z) < 3.6 && (y > 4 || (y > 2.55 && Math.hypot(x, z) < 1.4))) room = t - 0.3;
    }
    return room;
  }
  inspect(id: string): Cue | null {
    if (id !== 'tr-kane') return null;
    if (this.bell.beam.swinging) return null;
    this.bell.beam.strike();
    this.ringing = 0.6;
    return 'bonsho';
  }
  private kit(draw: (k: Kit) => void) {
    const k = new Kit();
    draw(k);
    this.addKit(k);
    for (const c of this.colliders) { const a = c.x1 - c.x0, b = c.z1 - c.z0; if (Math.max(a, b) < 1.5 || (Math.min(a, b) < 0.45 && Math.max(a, b) < 3)) c.h = 0; } // vật mảnh chặn người chứ không chặn camera
    for (const l of k.lamps) this.lamps.push(l.p);
    this.kits.push(k);
    return k;
  }

  // ——— Ga, cầu, đường vào chùa ———
  private buildApproach() {
    this.kit((k) => { D.station(k); D.streamBridge(k); for (const [x, z] of [[-3.1, 74.2], [3.1, 74.2], [-3.1, 62], [3.1, 62]]) k.at(x, 0, z, 0, () => T.stoneLantern(k, 'tachi', { s: 0.92, seed: x + z })); });
    for (const [x, z] of [[-3.1, 74.2], [3.1, 74.2], [-3.1, 62], [3.1, 62]]) this.addPost(x, z, 0.5);
    this.stop(0, 80.4, 3);
    const rows: [T.StallKind, T.StallKind][] = [['dango', 'fans'], ['tea', 'masks'], ['senbei', 'charms'], ['toys', 'sweets'], ['dango', 'senbei']];
    this.kit((k) => {
      rows.forEach(([a, b], i) => {
        const z = 53.4 - i * 7.4;
        k.at(-5.7, 0, z, Math.PI / 2, () => T.stall(k, a, { seed: i })); k.at(5.7, 0, z - 1.2, -Math.PI / 2, () => T.stall(k, b, { seed: i + 9 }));
      });
      // Góc nghỉ chân: chõng đỏ và ô giấy dưới gốc anh đào
      for (const [x, z, a] of [[-6.6, 16.6, 0.5], [6.8, 57.6, -0.4]]) k.at(x, 0, z, a, () => { P.teaBench(k); P.wagasa(k, 1.2, -0.5); k.at(-0.35, 0.5, 0, 0, () => P.teaSet(k)); });
    });
    this.addPost(-6.6, 16.6, 1); this.addPost(6.8, 57.6, 1);
    this.kit((k) => {
      const poles = [60.5, 50.5, 40.5, 30.5, 20.5];
      for (const s of [-1, 1]) {
        for (const z of poles) { k.cyl('#c04a32', 0.055, 0.075, 4.1, s * 7.9, 0, z, 7); k.ball('#c9a24a', 0.09, s * 7.9, 4.16, z); }
        for (let i = 1; i < poles.length; i++) D.lanternString(k, [s * 7.9, 3.98, poles[i - 1]], [s * 7.9, 3.98, poles[i]], 7);
        for (const z of [59.4, 17.4]) k.at(s * 3.5, 0, z, 0, () => D.bonbori(k, 1.7));
        for (const z of [15.6]) k.at(s * 4.6, 0, z, 0, () => T.stoneLantern(k, 'tachi', { seed: 5 + s }));
      }
      T.banners(k, [-1, 1].flatMap((s) => [46.5, 24.6].map((z) => ({ x: s * 3.75, z }))), { text: '桜まつり', bg: '#c8506a' });
      // Tường đá và bậc lên cổng
      D.stoneWall(k, -34, -L.STEPS.half, L.STEPS.z1, L.COURT, () => -0.1, 1, 1); D.stoneWall(k, L.STEPS.half, 34, L.STEPS.z1, L.COURT, () => -0.1, 1, 2);
      const n = 10, d = (L.STEPS.z0 - L.STEPS.z1) / n, r = rng(9);
      for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) k.box(['#bdb6a7', '#b3ac9d', '#c6bfb0'][Math.floor(r() * 3)], (L.STEPS.half * 2) / 5 - 0.02, (L.COURT * (i + 1)) / n, d + 0.02, -L.STEPS.half + ((j + 0.5) * L.STEPS.half * 2) / 5, 0, L.STEPS.z0 - (i + 0.5) * d);
      D.scatter(k, 260, (q) => { const i = Math.floor(q() * n), side = (q() < 0.5 ? -1 : 1) * (1 - Math.pow(q(), 1.7) * 0.8); return [side * (L.STEPS.half - 0.1), (L.COURT * (i + 1)) / n, L.STEPS.z0 - i * d - (q() < 0.6 ? d - 0.04 - q() * 0.07 : q() * d)]; }, 3);
      for (const s of [-1, 1]) { k.boxr('#a29b8c', 0.42, 0.3, 4.1, s * (L.STEPS.half + 0.2), 0.86, 11.4, 0.394); k.box('#b0a999', 0.5, 0.75, 0.6, s * (L.STEPS.half + 0.2), 0, 13.5); }
    });
    for (const s of [-1, 1]) { this.addPost(s * 4.6, 15.6, 0.5); this.addPost(s * 3.5, 59.4, 0.12); this.addPost(s * 3.5, 17.4, 0.12); for (const z of [60.5, 50.5, 40.5, 30.5, 20.5]) this.addPost(s * 7.9, z, 0.12); this.colliders.push({ x0: s < 0 ? -34 : L.STEPS.half, x1: s < 0 ? -L.STEPS.half : 34, z0: 9.2, z1: 10.2, h: 1.8 }); }
    this.word('tr-dango', -3.9, 54.6, 1.7, 2.4);
    this.word('tr-hanabira', 2.2, 66.6, 1.5, 2.4);
  }

  // ——— Cổng, sân chùa, chính điện, vườn đá ———
  private buildCourt() {
    const { COURT: Y, HALL, BELL, BURNER, GARDEN } = L;
    let gate!: T.Gatehouse, hall!: T.Hall;
    this.kit((k) => {
      k.at(0, Y, 0, 0, () => { gate = T.romon(k, { sandals: true, lite: this.lite }); });
      for (const s of [-1, 1]) k.at(s * 20.2, Y, 0, 0, () => T.clayWall(k, 27, { h: 2.3, ends: [s < 0, s > 0] }));
      for (const s of [-1, 1]) k.at(s * 33.7, Y, -16, Math.PI / 2, () => T.clayWall(k, 32, { h: 2.3 }));
    });
    this.floors.push(T.placeFloor(gate.floor, 0, Y, 0));
    this.word('tr-mon', 3.1, 6.6, 2.2, 2.6);

    this.kit((k) => { k.at(HALL.x, Y, HALL.z, 0, () => { hall = T.mainHall(k, { lite: this.lite }); }); });
    this.floors.push(T.placeFloor(hall.floor, HALL.x, Y, HALL.z));
    this.word('tr-otera', -3.4, -33.8, 2.6, 2.6);
    this.word('tr-yane', 10.6, -35.4, 3, 2.4);

    let smoke!: THREE.Vector3;
    this.kit((k) => {
      k.at(BURNER.x, Y, BURNER.z, 0, () => { smoke = T.incenseBurner(k).smoke; });
      for (const s of [-1, 1]) for (const z of [-7.6, -12.6, -28.6, -33]) k.at(s * 3.3, Y, z, 0, () => T.stoneLantern(k, 'kasuga', { seed: z * s }));
      // Bàn bán hương cạnh lư
      k.at(4.4, Y, -23.4, -0.35, () => { k.box('#8a5a3c', 1.5, 0.8, 0.6); k.box('#b58a62', 1.6, 0.06, 0.7, 0, 0.8, 0); for (let i = 0; i < 7; i++) { k.box(['#6f8a5a', '#8a6a3a', '#9a5a4a'][i % 3], 0.13, 0.1, 0.42, -0.6 + i * 0.2, 0.86, 0); k.box('#f3e6c4', 0.135, 0.04, 0.12, -0.6 + i * 0.2, 0.93, 0); } for (const e of [-1, 1]) k.cyl('#54392b', 0.035, 0.035, 2.1, e * 0.75, 0, -0.25, 6); k.boxr('#b93a27', 1.9, 0.05, 1.1, 0, 2.12, 0, 0.16); k.lantern('#f6d9b0', 0.13, 0.3, 0.55, 1.75, 0.2); });
      k.at(12.4, Y, -8.6, -0.0, () => D.chozuya(k));
      for (const [x, z] of [[-10.4, -24], [20.6, -25.4]]) k.at(x, Y, z, 0, () => D.treeRing(k));
    });
    for (const s of [-1, 1]) for (const z of [-7.6, -12.6, -28.6, -33]) this.addPost(s * 3.3, z, 0.42);
    this.addPost(4.4, -23.4, 0.85); this.addPost(-10.4, -24, 2.1); this.addPost(20.6, -25.4, 2.1);
    this.word('tr-kemuri', -1.9, -19.2, 2.2, 2.2);
    this.word('tr-senko', 3.7, -22.4, 1.5, 1.9);

    this.kit((k) => { k.at(BELL.x, Y, BELL.z, 0, () => { this.bell = T.bellTower(k, { s: 1.1 }); }); });
    this.word('tr-kane', BELL.x + 3.6, BELL.z + 0.2, 2.2, 2.6);

    this.kit((k) => {
      k.at(27.2, Y, -18.4, -Math.PI / 2, () => D.charmOffice(k));
      for (const [i, z] of [-21.4, -23.9, -26.4].entries()) k.at(14 + (i % 2) * 0.5, Y, z, Math.PI / 2, () => T.omikujiRack(k, { w: 2 }));
      k.at(18.4, Y, -13.4, -0.4, () => T.omikujiChest(k));
      for (const [x, z] of [[9, -31], [15.4, -34.2]]) k.at(x, Y, z, 0, () => D.bonbori(k));
    });
    this.addPost(18.4, -13.4, 1); this.addPost(9, -31, 0.12); this.addPost(15.4, -34.2, 0.12);
    this.word('tr-omikuji', 12.8, -24, 1.7, 2.4);

    // Vườn đá: hiên thư viện ở phía bắc, tường đất phía nam, cây anh đào rủ đứng ngoài tường
    this.kit((k) => {
      k.at(GARDEN.x, Y, GARDEN.z, Math.PI, () => { T.dryGarden(k, { w: GARDEN.w, d: GARDEN.d, walls: [1, 2, 3] }); k.at(0, 0, 5.15, 0, () => { T.engawa(k, 16.6, 1.6); }); });
      k.at(GARDEN.x, Y, GARDEN.z - 5.15, 0, () => D.shoin(k, 16.6));
      k.at(15.9, Y, -49.6, 0, () => T.stoneLantern(k, 'yukimi', { seed: 3 }));
      // Nạng gỗ đỡ cành, hàng rào tre quanh gốc cổ thụ và đèn hắt
      const H = L.HERO, ring = (a: number, d: number): [number, number] => [H.x + Math.cos(a) * d, H.z + Math.sin(a) * d];
      for (const a of [0.5, 1.75, 3.0, 4.3, 5.5]) { const [x, z] = ring(a, 1.75), [x1, z1] = ring(a, 1.4); k.rod('#8b7257', 0.07, [x, Y - 0.1, z], [x1, Y + 3.5, z1], 6); k.rod('#8b7257', 0.05, [x1 - 0.5, Y + 3.45, z1], [x1 + 0.5, Y + 3.5, z1], 5); }
      D.bambooFence(k, Array.from({ length: 11 }, (_, i) => ring((i / 10) * 6.283, 2.35)), 0.6);
      D.scatter(k, 150, (q) => [17.6 + q() * 15.6, Y + 0.07, -43.2 - Math.pow(q(), 2) * 6], 5);
      for (let i = 0; i < 6; i++) { const [lx, lz] = ring(i * 1.05 + 0.3, 2.9); k.at(lx, Y, lz, 0, () => { k.cyl('#2b2a2c', 0.13, 0.17, 0.16, 0, 0, 0, 8); k.lit('#ffd9a8', 0.16, 0.03, 0.16, 0, 0.16, 0); }); }
    });
    for (let i = 0; i < 6; i++) this.lamps.push(new THREE.Vector3(18.4 + i * 2.9, Y + 1.5, -52.2)); // ánh đèn hắt qua vách giấy
    const V = Y + 0.45;
    this.floors.push((x, z) => (Math.abs(x - GARDEN.x) < 8.3 && z > -52.95 && z < -51.35 ? V : -Infinity));
    this.colliders.push({ x0: 16.4, x1: 17, z0: -51.3, z1: -42, h: 4 }, { x0: 16.4, x1: 34.6, z0: -42.6, z1: -42, h: 4 });
    this.addPost(L.HERO.x, L.HERO.z, 2.45); this.addPost(15.9, -49.6, 0.5);
    this.word('tr-niwa', 18.6, -52.2, 1.7, 2);
    this.word('tr-suna', 25.4, -52.2, 1.3, 2.2);
    this.word('tr-ishi', 31, -52.2, 1.5, 2.2);
    this.scene.add(new T.Smoke([smoke], this.sky.uniforms(), { wind: [0.3, 0.1] }).mesh);
  }

  // ——— Ao bè hoa ———
  private buildPondside() {
    this.kit((k) => {
      D.pondStones(k);
      k.at(-17.6, L.height(-17.6, -34.6), -34.8, 0, () => T.stoneLantern(k, 'yukimi', { s: 1.15, seed: 8 }));
      k.at(-35.4, L.height(-36.6, -56), -57.4, 0, () => T.stoneLantern(k, 'yukimi', { s: 1.1, seed: 12 }));
      k.at(-24.6, L.COURT, -30.2, 0.1, () => P.teaBench(k)); k.at(-28.4, L.COURT, -30.4, -0.1, () => P.teaBench(k));
      for (const [x, z] of [[-14.2, -36], [-14.6, -50], [-33, -31], [-41.9, -50], [-41.8, -58], [-37.6, -61], [-20.4, -59.4]]) k.at(x, L.height(x, z), z, 0, () => D.bonbori(k, 1.4));
      D.bambooFence(k, [[-15.4, -34.8], [-15.6, -40]]); D.bambooFence(k, [[-39, -40], [-38.9, -48], [-38.4, -56]]);
    });
    this.addPost(-24.6, -30.2, 0.9); this.addPost(-28.4, -30.4, 0.9); this.addPost(-17.6, -34.8, 0.6);
    this.word('tr-kaidan', -38, -63.4, 1.7, 2.6);
  }

  // ——— Thềm đá lên tháp ———
  private buildStair() {
    const S = L.STAIR;
    this.kit((k) => {
      this.stair = T.stoneStair(k, { from: [S.x, S.z0], to: [S.x, S.z1], height: (_x, z) => L.stairHeight(z), w: 3, markers: [100, 200] });
      for (let z = S.z0 - 2.5; z > S.z1; z -= 5.5) { if (L.RESTS.some((r) => Math.abs(z - r) < 2.2)) continue; for (const s of [-1, 1]) { const x = S.x + s * 2.15; k.at(x, L.height(x, z) - 0.05, z, 0, () => D.bonbori(k, 1.35)); } }
      for (const s of [-1, 1]) k.at(S.x + s * 2.5, L.height(S.x + s * 2.5, -65), -65, 0, () => T.stoneLantern(k, 'tachi', { seed: s + 4 }));
    });
    this.kit((k) => {
      const [a, b, c] = L.RESTS, y = (z: number) => L.stairHeight(z);
      k.at(S.x - 4.2, y(a), a, Math.PI / 2, () => { this.jizo.push(T.jizoRow(k, { cols: 8, rows: 2, gap: 0.42, seed: 5 })); });
      k.at(S.x + 4.4, y(a), a, -Math.PI / 2, () => { k.box('#a98663', 2.4, 0.08, 0.5, 0, 0.42, 0); for (const e of [-1, 1]) k.box('#54392b', 0.1, 0.42, 0.42, e, 0, 0); });
      D.lanternPair(k, S.x, y(b), b + 1, 4.1, 3); k.at(S.x + 4.4, y(b), b - 0.8, -Math.PI / 2, () => P.teaBench(k));
      k.at(S.x - 4.2, y(c), c, Math.PI / 2, () => { this.jizo.push(T.jizoRow(k, { cols: 7, rows: 1, gap: 0.5, seed: 9 })); });
      D.lanternPair(k, S.x, y(c), c - 1.3, 3.7, 6);
      for (const r of L.RESTS) for (const s of [-1, 1]) D.fence(k, [S.x + s * 5, r + 1.9], [S.x + s * 5, r - 1.9], y(r), 0.9);
    });
    for (const s of [-1, 1]) { this.addPost(S.x + s * 4.1, L.RESTS[1] + 1, 0.42); this.addPost(S.x + s * 3.7, L.RESTS[2] - 1.3, 0.42); }
    this.addPost(S.x + 4.4, L.RESTS[1] - 0.8, 0.8); this.addPost(S.x + 4.4, L.RESTS[0], 0.8);
  }

  // ——— Tháp năm tầng, đài ngắm ———
  private buildTerrace() {
    const { PAGODA, TERRACE: Y, SKYSTAIR: S } = L;
    this.tower = this.kit((k) => { k.at(PAGODA.x, Y, PAGODA.z, 0, () => pagoda(k, { lite: this.lite })); });
    this.kit((k) => {
      D.terraceEdge(k);
      for (const [x, z] of [[-44.4, -152.2], [-32.8, -152], [-48.6, -157], [-31.4, -157], [-48.6, -169.4], [-31.4, -169.4]]) k.at(x, Y, z, 0, () => T.stoneLantern(k, 'kasuga', { seed: x * z }));
      this.skyStair = T.stoneStair(k, { from: [S.x, S.z0], to: [S.x, S.z1], height: (_x, z) => L.skyStairHeight(z), w: 2.2, rise: 0.17, rail: 'sides', railColor: '#7a5a40' });
      D.viewingDeck(k);
      for (const z of [-166.5, -174, -182, -190]) k.at(S.x + 1.7, L.height(S.x + 1.7, z) - 0.05, z, 0, () => D.bonbori(k, 1.3));
      k.at(-27.4, Y, -154.6, -0.6, () => P.teaBench(k));
    });
    for (const [x, z] of [[-44.4, -152.2], [-32.8, -152], [-48.6, -157], [-31.4, -157], [-48.6, -169.4], [-31.4, -169.4]]) this.addPost(x, z, 0.42);
    this.addPost(-27.4, -154.6, 0.9);
    this.word('tr-tou', -40, -156, 2.4, 2.2);
  }

  // ——— Trồng cây ———
  private plant() {
    const r = rng(2024), trees: BloomSpot[] = [], greens: TreeSpot[] = [], cedars: TreeSpot[] = [], lite = this.lite;
    const add = (x: number, z: number, s: number, o: Partial<BloomSpot> = {}) => trees.push({ x, z, s, ...o });
    // Hai hàng cây ôm lấy đường vào chùa
    for (const [i, z] of [61.4, 54.5, 47.6, 40.4, 33.4, 26.2, 19].entries()) { add(-10 - (i % 2) * 0.7, z, 1.04 + (i % 3) * 0.06); add(10 + ((i + 1) % 2) * 0.7, z - 1.5, 1.06 + ((i + 1) % 3) * 0.06); }
    add(-10.4, 74.6, 1.12); add(9.4, 74, 1.2, { tint: '#ffd0dc' }); add(-16.5, 78, 1); add(17, 77.4, 1.05); add(-15.6, 85, 0.85); add(16, 84.6, 0.9);
    // Trên bờ tường đá, hai bên cổng, trong sân
    for (const [x, z, s] of [[-10.6, 5.4, 0.98], [-18, 5.8, 1.12], [-26, 5.2, 1.1], [10.8, 5.2, 1], [18.4, 5.9, 1.1], [26.6, 5.4, 1.15], [-9.8, -4.6, 0.92], [-25.4, -5.2, 1.1], [-28.6, -12.6, 1.12], [-28.4, -23.4, 1.15], [21.4, -5, 1.05], [28.4, -8.6, 1.1], [29.6, -27.4, 1.1], [-20.4, -26.6, 0.95]] as const) add(x, z, s);
    add(-10.4, -24, 0.84, { y: L.COURT + 0.1 }); add(20.6, -25.4, 0.9, { y: L.COURT + 0.1, tint: '#ffe6ec' });
    add(32, -33.4, 0.85, { tint: '#ffc4d3' });
    // Quanh ao, cành ngả xuống nước
    for (const [x, z, s] of [[-13.6, -39.6, 0.8], [-35.6, -31, 1], [-20.2, -29.4, 0.92], [-44.4, -40, 1.1], [-44.6, -48.4, 1.15], [-43.6, -57, 1], [-15.8, -61.8, 0.95], [-33.4, -65, 0.95], [-21, -65.6, 1]] as const) add(x, z, s);
    // Các đường ngắm phải thông thoáng: [mắt, đích, nửa bề rộng]
    const E = EYE, sights: [number, number, number, number, number, number, number][] = [
      [...E, -11, 13, -48, 5], [...E, 0, 13, -48, 6], [...E, 11, 13, -48, 5], [...E, 0, 9, 0, 5], [...E, 0, 1, 76, 5], [...E, -30, 2, -34, 6], [...E, 30, 2, -20, 6], [...E, 46, -8, 150, 9], [...E, -40, -12, 170, 9], [...E, 90, -12, 250, 14], [...E, -110, -12, 250, 14],
      [...E, L.PAGODA.x, L.TERRACE + 5.4, L.PAGODA.z, 5],
    ];
    const blocksView = (x: number, z: number, top: number, rad: number) => sights.some(([ex, ey, ez, tx, ty, tz, w]) => {
      const dx = tx - ex, dz = tz - ez, t = ((x - ex) * dx + (z - ez) * dz) / (dx * dx + dz * dz);
      return t > 0.02 && t < 1 && Math.hypot(ex + dx * t - x, ez + dz * t - z) < w * Math.min(1, 0.35 + t) + rad && top > ey + (ty - ey) * t;
    });
    // Ngọn tháp là lời hẹn từ lúc xuống tàu: không cây nào, trước hay sau, được che dáng của nó
    const watch: [number, number, number, number][] = [[L.SPAWN.x, 2.6, 83, 5], [0, 2.2, 40, 6], [-1, 3.4, -8, 5], [-22, 2.8, -36, 7.4]];
    const hidesTower = (x: number, z: number, top: number, rad: number) => watch.some(([ex, ey, ez, up]) => {
      const dx = L.PAGODA.x - ex, dz = L.PAGODA.z - ez, D2 = Math.hypot(dx, dz), t = ((x - ex) * dx + (z - ez) * dz) / (D2 * D2), side = Math.abs((x - ex) * dz - (z - ez) * dx) / D2;
      return t > 0.12 && side < 4.6 * t + rad * 0.8 && top > ey + (L.TERRACE + up - ey) * t;
    });
    /** Chọn cỡ cây lớn nhất mà không che tháp. */
    const fit = (x: number, z: number, s: number, least = 0.5) => { while (s > least && hidesTower(x, z, L.height(x, z) + 7.1 * s, 4 * s)) s -= 0.06; return s; };
    // Đường hầm hoa trên thềm đá
    for (let z = -69; z > -147; z -= 5.2) for (const s of [-1, 1]) {
      const rest = L.RESTS.some((q) => Math.abs(z - q) < 4), d = rest ? 8 : 5.5 + r() * 0.7;
      const x = L.STAIR.x + s * d, q = z + s * 1.2;
      add(x, q, fit(x, q, (z < -132 ? 0.86 : 1.06) + r() * 0.14, 0.62));
    }
    // Quanh tháp
    for (const [x, z, s] of [[-52, -153.4, 0.95], [-52.6, -163.6, 1], [-50, -173.2, 0.9], [-41, -173.8, 0.72], [-32.6, -174, 0.74], [-26.4, -170.8, 0.72], [-24.6, -152.6, 0.74]] as const) add(x, z, s);

    // Tiền cảnh của đài ngắm: ngọn cây ngay dưới tầm mắt
    for (const [x, z, s] of [[-46.4, -181, 1], [-39.6, -181.6, 0.98], [-33.2, -181, 0.9], [-28, -184.4, 0.78], [-17.4, -181.5, 1.05], [-11.6, -186, 1.1], [-15.8, -192, 0.8], [-46.6, -189, 0.75]] as const) add(x, z, s, { lit: 0.42 });
    const solid = (x: number, z: number, pad: number) => L.walkDist(x, z) < pad || L.pondEdge(x, z) < 2.2 || this.colliders.some((c) => inRect(c, x, z, pad)) || Math.abs(z - L.streamZ(x)) < 4.6;
    for (let i = 0; i < 16000 && trees.length < (lite ? 260 : 520); i++) {
      const x = -132 + r() * 250, z = -232 + r() * 300, h = L.height(x, z), slope = h > L.COURT + 0.6 || (z > 12 && Math.abs(x) > 15);
      if (!slope || solid(x, z, 4.4) || inRect(L.YARD, x, z, 2) || inRect(L.PLATE, x, z, 1.5)) continue;
      const wild = noise2(x * 0.035 + 2, z * 0.035 + 9), s = 0.85 + r() * 0.4, edge = Math.max(Math.abs(x + 20) - 70, -z - 206, 0), pink = wild > 0.3 + edge * 0.006;
      if ((z > 56 && r() < 0.4) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < (z < -60 && x < 10 ? 4.7 : 5.6)) || greens.some((t) => Math.hypot(t.x - x, t.z - z) < 5)) continue;
      const shut = (top: number, rad: number) => blocksView(x, z, top, rad) || hidesTower(x, z, top, rad);
      if (shut(h + 7 * s, 4 * s)) { if (r() < 0.6 && !shut(h + 3.8, 2.2)) add(x, z, 0.55, { far: true }); continue; }
      if (pink) add(x, z, s, { far: true, tint: r() < 0.08 ? '#f59cb8' : undefined });
      else if (r() < 0.32 && !shut(h + 15, 2)) cedars.push({ x, z, s: 0.75 + r() * 0.35 });
      else if (Math.hypot(x - L.PAGODA.x, z - L.PAGODA.z) > 30) greens.push({ x, z, s: 0.9 + r() * 0.6 });
    }
    // Đèn hắt lên tán cây: cây càng gần đèn càng sáng
    const near = (x: number, z: number) => this.lamps.reduce((s, l) => s + 0.34 * Math.exp(-((l.x - x) ** 2 + (l.z - z) ** 2) / 26), 0);
    for (const t of trees) t.lit = clamp((t.lit ?? 0) + near(t.x, t.z) + 1.0 * Math.exp(-((t.x - L.PAGODA.x) ** 2 + (t.z - L.PAGODA.z) ** 2) / 260) + 0.04, 0.05, 1.15);
    const town = valley(lite);
    this.scene.add(town.group);
    this.glows(town.lamps, '#ffb066', 0.75);
    const f = new Flora((x, z) => this.height(x, z)), orchard = new Orchard((x, z) => this.height(x, z), lite, this.detail, f.leafMaterial().map!);
    orchard.somei([...trees, ...town.blossoms.filter((_, i) => !lite || i % 2).map((b) => ({ ...b, far: true, speck: true, lit: 0.3 }))]);
    orchard.hero({ ...L.HERO, s: 1, tint: '#ffd3de', lit: 1.05, y: L.COURT, ry: 0 }, (_x, z) => (z < -3.2 ? 2.85 : 0));
    this.scene.add(orchard.group);
    for (const t of trees) if (L.walkDist(t.x, t.z) < 1) this.addPost(t.x, t.z, 0.4 * t.s);

    const inCourt = (x: number, z: number) => inRect({ x0: -33, x1: 33, z0: -40, z1: -1 }, x, z);
    // Tuyết tùng làm nền xanh thẫm cho sắc hồng
    for (const [x, z, s] of [[-12, -64, 0.95], [-6, -66, 1.1], [3, -65, 1.0], [10, -67, 1.12], [17, -63, 0.95], [25, -65, 1.05], [33, -62, 1], [38, -50, 0.95], [39, -40, 1.05], [-1, -74, 1.15], [14, -76, 1.1], [-50, -76, 1], [-52, -92, 1.05], [-29, -83, 0.85]] as const) if (!blocksView(x, z, L.height(x, z) + 15 * s, 1.5) && !hidesTower(x, z, L.height(x, z) + 15 * s, 1.5)) cedars.push({ x, z, s });
    orchard.greens([...greens, ...town.greens], cedars);
    f.pine([{ x: -31, z: -50.2, s: 0.55 }, { x: -12.4, z: -52.6, s: 0.8 }, { x: -39, z: -33.6, s: 0.9 }, { x: 35.6, z: -47, s: 1 }, { x: 13.2, z: -57.4, s: 0.8 }]);
    this.addPost(-12.4, -52.6, 0.4); this.addPost(13.2, -57.4, 0.4);
    // Bụi đỗ quyên xén tròn quanh ao và chân thềm, cỏ non
    const bushes: TreeSpot[] = [];
    for (let i = 0; i < 2400 && bushes.length < (lite ? 70 : 150); i++) {
      const x = -48 + r() * 84, z = -148 + r() * 208, p = L.pondEdge(x, z), w = L.walkDist(x, z), d = L.pathDist(x, z);
      if (p < 0.6 || (d < 0.5) || (w > 2.6 && p > 3.4) || (inCourt(x, z) && p > 3) || (w < 0.05 && p > 2.4 && !(z > 15 && Math.abs(x) > 8.6)) || this.colliders.some((c) => inRect(c, x, z, 0.8)) || this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.8) || bushes.some((b) => Math.hypot(b.x - x, b.z - z) < 1.1)) continue;
      bushes.push({ x, z, s: 0.75 + r() * 0.6 });
    }
    // Sườn núi chừa trống cho tầm nhìn lên tháp thì phủ bụi hoa thấp
    const slope: TreeSpot[] = [];
    for (let i = 0; i < 3000 && slope.length < (lite ? 70 : 170); i++) {
      const x = -72 + r() * 96, z = -192 + r() * 122;
      if (L.height(x, z) < 4 || L.walkDist(x, z) < 1.8 || inRect(L.YARD, x, z, 1) || inRect(L.PLATE, x, z, 1) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6) || slope.some((b) => Math.hypot(b.x - x, b.z - z) < 2.1)) continue;
      slope.push({ x, z, s: 1.1 + r() * 1.1 });
    }
    f.bushes(bushes);
    const before = f.group.children.length;
    f.bushes(slope);
    for (const c of f.group.children.slice(before)) c.castShadow = false;
    for (const b of bushes) if (L.walkDist(b.x, b.z) < 0.4) this.addPost(b.x, b.z, 0.45 * b.s);
    f.meadow(lite ? 2600 : 7000, { x0: -56, x1: 36, z0: -150, z1: 80 }, (x, z) => L.pathDist(x, z) < 0.15 || L.pondEdge(x, z) < 0.5 || inCourt(x, z) || (Math.abs(x) < 3.4 && z > 0) || (z > 72 && Math.abs(x) < 13) || Math.abs(z - L.streamZ(x)) < 3 || (Math.abs(x + 40) < 2.4 && z < -64) || L.walkDist(x, z) > 9 || this.colliders.some((c) => inRect(c, x, z, 0.1)) || (z < -30 && x > -15 && x < 15.6), { flowers: 0.2 });
    this.scene.add(f.group);
    this.trees = [...trees, { ...L.HERO, s: 1.35 }];
  }

  // ——— Mặt đất ———
  private buildGround() {
    const C = (h: string) => new THREE.Color(h), grassA = C('#8fae5c'), grassB = C('#a9c069'), wood = C('#6f8f50'), moss = C('#82934f'), gravel = C('#ddd5c6'), earth = C('#c8b596'), bed = C('#7d7a66'), stone = C('#cfc7b7');
    const paint = (x: number, z: number, c: THREE.Color) => {
      const ax = Math.abs(x), n = noise2(x * 0.13, z * 0.13), w = L.walkDist(x, z);
      c.copy(grassA).lerp(grassB, n);
      c.lerp(wood, smooth(2, 9, w) * 0.75);
      if (z < -56) c.lerp(moss, 0.55 * smooth(5, 1, w));
      c.lerp(gravel, smooth(-0.6, -2, z) * smooth(-41, -36, z + (ax > 15 ? 5 : 0)) * smooth(33.4, 32.6, ax)); // sân sỏi trắng
      c.lerp(gravel, smooth(16.6, 15, ax) * smooth(-34, -38, z) * smooth(-62, -59, z) * (x < 0 ? smooth(1.4, 3.4, L.pondEdge(x, z)) * 0.7 : 1));
      if (inRect(L.YARD, x, z, 0.8)) c.copy(gravel);
      c.lerp(earth, smooth(13.5, 11, ax) * smooth(13.4, 14.4, z) * smooth(66, 62, z) * 0.62);
      c.lerp(stone, smooth(21, 18, ax) * smooth(71.6, 73, z) * smooth(96, 92, z) * 0.85);
      c.lerp(earth, 0.5 * smooth(4, 1, Math.abs(z - L.PLATFORM.rail)));
      c.lerp(bed, smooth(3.4, 2.4, Math.abs(z - L.streamZ(x))) + smooth(0.5, -0.6, L.pondEdge(x, z)));
    };
    const under = (x: number, z: number) => this.height(x, z) - (this.stair.covers(x, z, 0.45) || this.skyStair.covers(x, z, 0.4) ? 0.3 : 0) - (z > L.STEPS.z1 - 0.4 && z < L.STEPS.z0 && Math.abs(x) < L.STEPS.half ? 0.6 : 0);
    const pool = new LampPool(this.lamps);
    for (const k of this.kits) { pool.relight(k.group); this.detail.building(k.group, k === this.tower ? 0.0008 : undefined); }
    const petal = fallenPetals(this.trees), worn = (x: number, z: number) => petal(x, z) * (0.4 + 0.6 * smooth(-1.4, 0.4, Math.min(L.pathDist(x, z), z > 14 ? Math.abs(x) - 2.6 : 9))) * (z > 71 && Math.abs(x) < 3 ? 0.6 : 1);
    const raked = (x: number, z: number) => smooth(-0.8, -1.8, z) * smooth(-37, -33, z) * smooth(32.6, 31.6, Math.abs(x)) + (inRect(L.YARD, x, z, -0.6) ? 1 : 0);
    const mat = terrain({ height: () => 0, paint: () => {}, half: 1, seg: 1 }).material as THREE.MeshLambertMaterial;
    // Lưới mịn quanh lối đi, chia dải theo z để loại phần khuất
    const xs: number[] = []; for (let x = -150; x < 130;) { xs.push(x); x += x > -58 && x < 36 ? (this.lite ? 1.6 : 1.1) : 5; } xs.push(130);
    const cuts = [-218, -140, -62, 14, 97], step = this.lite ? 1.7 : 1.25;
    for (let q = 1; q < cuts.length; q++) {
      const nz = Math.ceil((cuts[q] - cuts[q - 1]) / step), pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Color(), n = xs.length;
      for (let j = 0; j <= nz; j++) for (let i = 0; i < n; i++) {
        const x = xs[i], z = lerp(cuts[q - 1], cuts[q], j / nz);
        pos.push(x, under(x, z), z); uv.push(x / 5, z / 5); paint(x, z, c); col.push(c.r, c.g, c.b);
        if (i < n - 1 && j < nz) { const k = j * n + i; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
      this.scene.add(petalled(m, worn, pool, raked));
    }
    // Vùng xa quanh thung lũng
    this.scene.add(terrain({ half: 1000, seg: 84, warp: 0.72, center: [-10, 80], height: (x, z) => this.height(x, z) - (x > -152 && x < 132 && z > -220 && z < 100 ? 4 : 0.5) - (Math.abs(x) < 362 && z > 90 && z < 642 ? 3 : 0), paint: farGround }));
    const paths = pathMesh(L.PATHS, (x, z) => this.height(x, z), ['#a89f90', '#cfc7b8', '#c4bcad', '#d8d1c3', '#bcb4a6', '#cbc3b2']) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
    paths.material.polygonOffsetFactor = 0; paths.material.polygonOffsetUnits = -1; // để vệt đèn của bộ kiến trúc chùa nằm trên mặt đường
    this.scene.add(petalled(paths, worn, pool), petalled(sandoMesh((x, z) => this.height(x, z)), worn, pool));
  }

  // ——— Nước ———
  private buildWater() {
    const R = 17, seg = 46, pos: number[] = [], idx: number[] = [], at = (i: number, j: number) => [L.POND.x - R + (i / seg) * R * 2, L.POND.z - R - 4 + (j / seg) * (R * 2 + 4)];
    const id = new Map<number, number>();
    const vert = (i: number, j: number) => { const k = j * (seg + 1) + i; let v = id.get(k); if (v === undefined) { v = pos.length / 3; const [x, z] = at(i, j); pos.push(x, 0, z); id.set(k, v); } return v; };
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const [x, z] = at(i + 0.5, j + 0.5); if (L.pondEdge(x, z) > 0.75) continue; const a = vert(i, j), b = vert(i, j + 1), c = vert(i + 1, j), d = vert(i + 1, j + 1); idx.push(a, b, c, c, b, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    // Gần ao thì soi bóng thật; từ xa đổi sang mặt nước nhẹ
    for (const mirror of [0.9, 0]) { const w = new Water(g, this.sky.colors, { deep: '#3f6a66', alpha: 0.62, ripple: 0.2, mirror, petals: 0.29, scale: 0.6, flow: [0.035, 0.05] }); w.position.y = L.POND.level; this.ponds.push(w); this.scene.add(w); }
    const n = 90, sp: number[] = [], si: number[] = [];
    for (let i = 0; i <= n; i++) { const x = -150 + (i / n) * 300; for (const s of [-1, 1]) sp.push(x, L.STREAM.level, L.streamZ(x) + s * 3.6); if (i < n) { const k = i * 2; si.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals();
    this.scene.add(new Water(sg, this.sky.colors, { deep: '#56716c', alpha: 0.55, ripple: 0.7, mirror: 0, petals: 0.3, flow: [0.55, 0.02] }));
  }

  // ——— Người, chim ———
  private buildLife() {
    this.crowd = new Crowd({
      seed: 5, lite: this.lite, yukata: 0.62, umbrella: 0.2, backpack: 0.15, height: (x, z) => this.ground(x, z),
      walks: [{ pts: [[0, 60], [0, 52], [0, 43]], w: 4.4, count: 4 }, { pts: [[0, 28], [0, 16.4]], w: 4, count: 4 }, { pts: [[-2.4, -8], [-2, -16], [-3.4, -26], [-10, -29.6], [-16, -30.6]], w: 1.8, count: 3 }],
      standers: [
        { x: 3.7, z: 51.2, face: 1.5, yukata: true }, { x: 3.6, z: 50.1, face: 1.9, yukata: true }, { x: -3.7, z: 30.2, face: -1.6, yukata: true }, { x: -3.6, z: 31.1, face: -1.9, yukata: true }, { x: 3.7, z: 22.4, face: 1.4, yukata: true },
        { x: 1.5, z: 6.4, face: 3, pose: 'photo' }, { x: -1.8, z: -23.4, face: 0.6, yukata: true }, { x: 13, z: -25.6, face: 1.4, yukata: true },
        ...gazers(3, 26.6, -31.4, 1.3, [L.HERO.x, L.HERO.z], 4),
      ],
    });
    this.crowd.block(this);
    this.scene.add(noMirror(this.crowd.group));
    this.birds = new Birds(this.lite ? 10 : 20);
    this.scene.add(this.birds.mesh);
  }

  // ——— Điểm ngắm và cảnh giới thiệu ———
  private compose() {
    const { PAGODA, TERRACE: Y } = L;
    this.view({ id: 'v-tera-mon', ja: '{提灯|ちょうちん}の {門|もん}', romaji: 'Chōchin no mon', vi: 'Cổng chùa và chiếc đèn lồng lớn', x: 0.8, z: 35.4, from: [0.7, 1.55, 38.6], to: [-0.6, 1.8, 33.6], at: [-1.2, 6.6, 0], fov: 46, best: 2, shadow: 46 });
    this.view({ id: 'v-tera-niwa', ja: '{石庭|せきてい}と しだれ{桜|ざくら}', romaji: 'Sekitei to shidarezakura', vi: 'Vườn đá và rèm anh đào rủ', x: 28.4, z: -52.2, from: [30.6, 3.2, -51.6], to: [29.4, 3.15, -51.6], at: [23.8, 5, -39], fov: 60, best: 0, shadow: 34 });
    this.view({ id: 'v-tera-ike', ja: '{花筏|はないかだ}', romaji: 'Hanaikada', vi: 'Bè hoa trôi trên ao', x: -21.4, z: -34.2, from: [-20.8, 2.35, -36.8], to: [-22.6, 2.4, -36.9], at: [-27, 3.4, -62], fov: 54, best: 2, shadow: 60 });
    this.view({ id: 'v-tera-yoru', ja: '{夜桜|よざくら}の {石段|いしだん}', romaji: 'Yozakura no ishidan', vi: 'Thềm đá đêm hoa dưới chân tháp', x: L.STAIR.x + 1, z: L.RESTS[2] + 0.4, from: [L.STAIR.x + 0.7, 30.1, L.RESTS[2] + 1.4], to: [L.STAIR.x - 0.5, 30.3, L.RESTS[2] + 0.2], at: [L.STAIR.x, 41.6, L.PAGODA.z + 8], fov: 51, best: 3, shadow: 44 });
    this.view({ id: 'v-tera-yane', ja: '{五|いつ}つの {屋根|やね}', romaji: 'Itsutsu no yane', vi: 'Năm tầng mái cong', x: PAGODA.x + 7.6, z: PAGODA.z + 7.4, from: [PAGODA.x + 6.6, Y + 1.4, PAGODA.z + 6.4], to: [PAGODA.x + 5.8, Y + 1.5, PAGODA.z + 6.9], at: [PAGODA.x + 2.6, Y + 6.2, PAGODA.z + 2.4], fov: 60, best: 1, shadow: 24 });
    this.view({ id: 'v-tera-fuji', ja: '{富士山|ふじさん}と {五重塔|ごじゅうのとう}', romaji: 'Fujisan to gojū-no-tō', vi: 'Tháp, biển hoa và núi Phú Sĩ', x: -28, z: -195.6, from: EYE, to: [EYE[0] + 1.6, EYE[1] + 0.5, EYE[2] - 0.3], at: [-52, 47.4, -90], fov: 41, best: 0, shadow: 62 });
    this.intro = [
      { from: [30, 34, 118], at: [-10, 14, -40], fov: 48 },
      { from: [2, 7.6, 60], at: [-2, 6.6, 0], fov: 50 },
      { from: [-19, 16, 4], at: [1, 7, -47], fov: 50 },
      { from: [-15, 27, -94], at: [-40, 45, -163], fov: 46 },
      { from: [1.6, 3.2, 84.6], at: [-1.5, 4.8, 50], fov: 50 },
    ];
  }

  update(dt: number, player: THREE.Vector3, focus?: THREE.Vector3, eye?: THREE.Vector3) {
    this.eye.copy(eye ?? player);
    this.detail.update(this.eye);
    // Đang quay lưng về núi Phú Sĩ thì khỏi vẽ núi (tâm bóng đổ luôn nằm phía trước ống kính)
    if (focus) {
      const f = new THREE.Vector2(focus.x - player.x, focus.z - player.z);
      if (Math.abs(f.length() - this.sky.shadowRange * 0.62) > 0.05) f.set(focus.x - this.eye.x, focus.z - this.eye.z);
      const m = new THREE.Vector2(this.fuji.summit.x - this.eye.x, this.fuji.summit.z - this.eye.z);
      this.fuji.group.children[0].visible = f.normalize().dot(m.normalize()) > -0.36;
    }
    super.update(dt, player, focus, eye);
    this.sky.fog.color.copy(this.sky.colors.low).lerp(this.sky.colors.mid, 0.5); // sương ngả xanh để thị trấn tan vào chân đồi
  }
  protected tick(dt: number, t: number, player: THREE.Vector3) {
    this.fuji.update(dt, t);
    this.train.update(dt);
    this.bell.beam.update(this.bell.beam.angle <= 0 && this.ringing > 0 ? dt * 3.4 : dt); this.ringing -= dt; // lấy đà nhanh cho khớp tiếng chuông
    for (const j of this.jizo) j.update(dt);
    const close = Math.hypot(this.eye.x - L.POND.x, this.eye.z - L.POND.z) < 46 && this.eye.y < 30;
    this.ponds[0].visible = close; this.ponds[1].visible = !close;
    this.crowd.group.visible = this.eye.z > -75;
    if (this.crowd.group.visible) this.crowd.update(dt, player);
  }
}
