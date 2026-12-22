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
import { Region, type Cue, type NpcPlace, type V3 } from '../region';
import type { SkyOptions } from '../sky';
import * as T from '../temple-kit';
import { Train } from '../train';
import { Orchard, type BloomSpot } from './temple-bloom';
import { cascade, petalRafts } from './temple-pond';
import { Reveal, followSlope, underEaves, underGate } from './temple-camera';
import { LampPool, courtMap, fallenPetals, flagstones, kerbs, petalled, ribbons, type Court } from './temple-ground';
import * as L from './temple-layout';
import { Birds, Gust, sandoMesh } from './temple-life';
import { Detail } from './temple-lod';
import * as D from './temple-props';
import { BOX, farGround, mist, valley } from './temple-valley';

/** Nắng xiên từ hai bên: người lên chùa (nhìn -Z) và người trên đài ngắm (nhìn +Z) đều được chiếu sáng. */
const SKY: SkyOptions = {
  fuji: null, ridges: [], fog: [170, 1050], shadow: 44,
  moods: [
    { top: '#6aa3d6', mid: '#bfdcec', low: '#ffe3d6', sun: '#ffe4c2', dir: [0.86, 0.52, -0.16], cloud: 0.45, ambPower: 1.8 },
    { dir: [0.5, 1, 0.16], cloud: 0.55 },
    { top: '#33519c', mid: '#b79cc0', low: '#ffcf98', sun: '#ffb880', sunPower: 2.6, amb: '#c3c6ec', ground: '#9c7f7e', dir: [-0.9, 0.34, 0.2], ambPower: 1.55, hill: '#6a6594', cloud: 0.5 },
    { dir: [-0.36, 0.39, -0.86], cloud: 0.12 },
  ],
};
const LOOKS: Record<string, Look> = {
  shokei: { skin: '#eec7a2', hair: 'short', hairColor: '#cda98a', outfit: 'hakama', color: '#4a4650', accent: '#c98a35', scale: 1.06 },
  kiku: { skin: '#f0cfae', hair: 'bun', hairColor: '#c9c6c2', outfit: 'yukata', color: '#6f8f7a', accent: '#b5533f', apron: '#f6efe0', scale: 0.94 },
  minami: { skin: '#f3cdaa', hair: 'bob', hairColor: '#5a3a2c', outfit: 'hoodie', color: '#e7b65a', accent: '#4a5f78', scale: 1 },
};
/** Mắt người ngắm trên đài: gốc của bố cục cuối cùng, và điểm máy nhìn vào. */
const EYE: V3 = [-27.4, L.DECK + 1.72, L.PLATE.z1 + 0.6], VISTA: V3 = [-52, 47.4, -90];
/** Ống kính của các điểm ngắm đặt thấp: không trồng bụi cây sát trước mặt. */
const LENSES: [number, number][] = [[-21, -37], [30, -51.6], [0.4, 36], [L.STAIR.x, L.RESTS[2] + 1], [L.STAIR.x, L.RESTS[1] - 2], [-33.8, -156.4]];
/** Anh đào trong sân, mỗi gốc một đảo rêu: [x, z, cỡ]. */
const COURT_TREES: [number, number, number][] = [[-9.8, -4.6, 0.92], [-25.4, -5.2, 1.1], [-28.6, -12.6, 1.12], [-28.4, -23.4, 1.15], [21.4, -5, 1.05], [28.4, -8.2, 1.02], [-20.4, -26.6, 0.95]];
const YARD_TREES: [number, number, number][] = [[-51.4, -153.6, 0.95], [-51.6, -163.6, 1], [-50, -172.6, 0.9], [-41, -173.4, 0.72], [-32.6, -173.4, 0.74], [-24.4, -152.8, 0.74]];

/** 桜寺 Sakuradera: từ ga nhỏ qua cổng, sân chùa, thềm đá hoa anh đào lên tháp và đài ngắm núi Phú Sĩ. */
export default class Temple extends Region {
  readonly npcs: NpcPlace[] = [
    { id: 'shokei', x: -36.6, z: -153.4, face: -0.25, look: LOOKS.shokei },
    { id: 'kiku', x: -3.5, z: 51.6, face: 1.2, look: LOOKS.kiku },
    { id: 'minami', x: -31.3, z: -195.7, face: 0.7, look: LOOKS.minami },
  ];
  private fuji: MountFuji;
  private train = new Train(L.PLATFORM.rail, { cars: 2, band: '#d9708f', body: '#f7efe2', y: 0.2, run: 230 });
  private bell!: T.BellTower;
  private jizo: T.JizoRow[] = [];
  private stair!: T.Stair;
  private skyStair!: T.Stair;
  private floors: T.Floor[] = [];
  /** Khách dưới sân chùa, và khách trên thềm đá, sân tháp, đài ngắm. */
  private below!: Crowd;
  private above!: Crowd;
  private reveal = new Reveal(EYE, VISTA);
  private gust = new Gust(140, new THREE.Box3(new THREE.Vector3(-74, 44, -196), new THREE.Vector3(6, 60, -168)));
  /** Camera đang đi theo sau người chơi (không phải điểm ngắm, phim, trò chuyện). */
  private follow = false;
  private framed = false;
  private you = new THREE.Vector3();
  private still = false;
  private birds!: Birds;
  private ponds: Water[] = [];
  private lamps: THREE.Vector3[] = [];
  private kits: Kit[] = [];
  private eye = new THREE.Vector3();
  private tower!: Kit;
  private detail = new Detail();
  private trees: BloomSpot[] = [];
  /** Bản đồ khoảng cách của ba mặt sân; nằm trong uniform nên phải tự giải phóng. */
  private maps: THREE.Texture[] = [];

  constructor(lite: boolean) {
    super(lite, SKY);
    this.spawn = { ...L.SPAWN, yaw: 0, pitch: 0.07 };
    this.arrival = 2;
    this.limits = { x0: -60, x1: 40, z0: -204, z1: 86 };
    this.ambience = { wind: 0.9, water: 0.25, birds: 1, insects: 0.7, chime: 0 };
    this.fuji = new MountFuji(this.sky, { distance: 2300, foot: 'plain', turn: Math.PI - 0.02, scale: 1.46, x: EYE[0], y: L.VALLEY, z: EYE[2], lite });
    // Anh đào núi trên rừng xa hiện thành những đốm tròn trắng: ở đây tắt đi, rừng chỉ còn lá
    this.fuji.group.traverse((o) => { const m = (o as THREE.Mesh).material; if (m instanceof THREE.ShaderMaterial) m.fragmentShader = m.fragmentShader.replace(/pink=step\([^;]*;/, 'pink=0.;'); });
    this.scene.add(this.fuji.group, this.train.group, mist(this.sky.uniforms(), EYE, L.VALLEY), this.gust.mesh);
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
  sidestep(o: THREE.Vector3, dir: THREE.Vector3, room: number, was = 0) {
    if (this.follow) this.reveal.aim(dir, room);
    return super.sidestep(o, dir, room, was);
  }
  /** Camera đi theo uốn theo địa thế: xem temple-camera. */
  cameraRoom(o: THREE.Vector3, dir: THREE.Vector3, want: number) {
    // Khi trò chuyện, máy ngắm vào điểm giữa hai người chứ không vào người chơi đang đứng yên
    if (this.follow && !(this.still && Math.hypot(o.x - this.you.x, o.z - this.you.z) > 0.3)) {
      this.framed = true;
      const staged = this.reveal.frame(o, dir, want);
      if (staged !== null) return staged;
      const eaves = underEaves(o, dir, want);
      if (eaves !== null) return eaves;
      followSlope(o, dir, want);
      underGate(o, dir, want);
    }
    let room = super.cameraRoom(o, dir, want);
    if (o.y < L.COURT + 3 && Math.abs(o.x) < 7 && Math.abs(o.z) < 11) for (let t = 0.8; t < room; t += 0.3) { // gầm lầu cổng
      const x = o.x + dir.x * t, y = o.y + dir.y * t - L.COURT, z = o.z + dir.z * t;
      if (Math.abs(x) < 6 && Math.abs(z) < 3.6 && y > 4) room = t - 0.3;
    }
    return room;
  }
  /** Gióng chuông: tiếng ngân phát ra đúng lúc chày chạm chuông, không phải lúc bấm nút. */
  inspect(id: string): Cue | null {
    if (id === 'tr-kane') this.bell.beam.strike();
    return null;
  }
  private kit(draw: (k: Kit) => void) {
    const k = new Kit();
    draw(k);
    this.addKit(k);
    for (const c of this.colliders) { // vật mảnh chặn người chứ không chặn camera; riêng cột cao thì giữ nguyên để camera lách qua
      const a = c.x1 - c.x0, b = c.z1 - c.z0, big = Math.max(a, b), pillar = big < 0.9 && c.h > this.height((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2) + 1.7;
      if (!pillar && (big < 1.5 || (Math.min(a, b) < 0.45 && big < 3))) c.h = 0;
    }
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
    const stalls: [number, number, number][] = [], nooks = [[-6.6, 16.6, 0.5], [6.8, 57.6, -0.4]];
    const lane = this.kit((k) => {
      rows.forEach(([a, b], i) => {
        const z = 53.4 - i * 7.4;
        k.at(-5.7, 0, z, Math.PI / 2, () => T.stall(k, a, { seed: i })); k.at(5.7, 0, z - 1.2, -Math.PI / 2, () => T.stall(k, b, { seed: i + 9 }));
        stalls.push([-5.7, z, Math.PI / 2], [5.7, z - 1.2, -Math.PI / 2]);
      });
      // Góc nghỉ chân: chõng đỏ và ô giấy dưới gốc anh đào
      for (const [x, z, a] of nooks) k.at(x, 0, z, a, () => { P.teaBench(k); P.wagasa(k, 1.2, -0.5); k.at(-0.35, 0.5, 0, 0, () => P.teaSet(k)); });
    });
    D.clearNoren(lane.group, stalls);
    for (const [x, z, a] of nooks) {
      const c = Math.cos(a), s = Math.sin(a), X = x + 1.2 * c - 0.5 * s, Z = z - 1.2 * s - 0.5 * c;
      this.addPost(x, z, 1); this.veil(X - 1.35, X + 1.35, 2.1, 2.75, Z - 1.35, Z + 1.35); // vành ô giấy: camera cúi xuống chui qua
    }
    for (const e of [-0.75, 0, 0.75]) this.addPost(L.MAPBOARD.x + e * Math.cos(L.MAPBOARD.ry), L.MAPBOARD.z - e * Math.sin(L.MAPBOARD.ry), 0.22);
    this.veil(L.MAPBOARD.x - 0.95, L.MAPBOARD.x + 0.95, 0.5, 2.5, L.MAPBOARD.z - 0.7, L.MAPBOARD.z + 0.7);
    // Cờ hội hoa đứng ở khe giữa hai quầy, không chen vào mái bạt
    const flags = [[-1, 49.7], [1, 48.5], [-1, 27.5], [1, 26.3]].map(([q, z]) => ({ x: q * 3.55, z, dir: q as 1 | -1 }));
    for (const f of flags) this.addPost(f.x, f.z, 0.14);
    this.kit((k) => {
      const poles = [60.5, 50.5, 40.5, 30.5, 20.5];
      for (const s of [-1, 1]) {
        for (const z of poles) { k.cyl('#c04a32', 0.055, 0.075, 4.1, s * 7.9, 0, z, 7); k.ball('#c9a24a', 0.09, s * 7.9, 4.16, z); }
        for (let i = 1; i < poles.length; i++) D.lanternString(k, [s * 7.9, 3.98, poles[i - 1]], [s * 7.9, 3.98, poles[i]], 7);
        for (const z of [59.4, 17.4]) k.at(s * 3.5, 0, z, 0, () => D.bonbori(k, 1.7));
        for (const z of [15.6]) k.at(s * 4.6, 0, z, 0, () => T.stoneLantern(k, 'tachi', { seed: 5 + s }));
      }
      this.scene.add(D.nobori(k, flags, '桜まつり'));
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
      k.at(0, Y, 0, 0, () => { gate = T.romon(k, { sandals: true, lite: this.lite, lantern: { dia: 1.5, h: 1.75, text: '桜寺', back: '桜寺' } }); });
      for (const s of [-1, 1]) k.at(s * 20.2, Y, 0, 0, () => D.wall(k, 27, { h: 2.3, ends: [s < 0, s > 0] }));
      for (const s of [-1, 1]) k.at(s * 33.7, Y, -16, Math.PI / 2, () => D.wall(k, 32, { h: 2.3 }));
    });
    this.floors.push(T.placeFloor(gate.floor, 0, Y, 0));
    this.word('tr-mon', 3.1, 6.6, 2.2, 2.6);

    D.calmAltar(this.kit((k) => { k.at(HALL.x, Y, HALL.z, 0, () => { hall = T.mainHall(k, { lite: this.lite }); }); }).group);
    D.candlelit(this.kit((k) => D.altar(k)).group);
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
    // Mái lư hương, mái bể rửa tay, mái bàn bán hương: camera cúi xuống dưới xà ngang
    this.veil(BURNER.x - 1.85, BURNER.x + 1.85, Y + 2.05, Y + 4, BURNER.z - 1.85, BURNER.z + 1.85); this.veil(9.9, 14.9, Y + 1.95, Y + 4.1, -10.7, -6.5); this.veil(3.4, 5.4, Y + 2, Y + 2.3, -24.2, -22.6);
    this.addPost(4.4, -23.4, 0.85); this.addPost(-10.4, -24, 2.1); this.addPost(20.6, -25.4, 2.1);
    this.word('tr-kemuri', -1.9, -19.2, 2.2, 2.2);
    this.word('tr-senko', 3.7, -22.4, 1.5, 1.9);

    this.kit((k) => { k.at(BELL.x, Y, BELL.z, 0, () => { this.bell = T.bellTower(k, { s: 1.1 }); }); });
    this.bell.beam.onHit = () => this.play('bonsho');
    this.word('tr-kane', BELL.x + 3.6, BELL.z + 0.2, 2.2, 2.6);

    this.kit((k) => {
      k.at(27.2, Y, -18.4, -Math.PI / 2, () => D.charmOffice(k));
      for (const [i, z] of [-21.4, -23.9, -26.4].entries()) k.at(14 + (i % 2) * 0.5, Y, z, Math.PI / 2, () => T.omikujiRack(k, { w: 2 }));
      k.at(18.4, Y, -13.4, -0.4, () => T.omikujiChest(k));
      for (const [x, z] of [[9, -31], [15.4, -34.2]]) k.at(x, Y, z, 0, () => D.bonbori(k));
    });
    for (const [i, z] of [-21.4, -23.9, -26.4].entries()) this.veil(13.6 + (i % 2) * 0.5, 14.4 + (i % 2) * 0.5, Y + 0.5, Y + 2, z - 1.3, z + 1.3); // giá quẻ xăm: dừng máy phía trước
    this.addPost(18.4, -13.4, 1); this.addPost(9, -31, 0.12); this.addPost(15.4, -34.2, 0.12);
    this.word('tr-omikuji', 12.8, -24, 1.7, 2.4);

    // Vườn đá: hiên thư viện ở phía bắc, tường đất phía nam, cây anh đào rủ đứng ngoài tường
    this.kit((k) => {
      k.at(GARDEN.x, Y, GARDEN.z, Math.PI, () => { T.dryGarden(k, { w: GARDEN.w, d: GARDEN.d, walls: [1, 2, 3] }); for (const [x, z, ry, l] of [[0, -5.06, 0, 17.58], [-9.06, 0, 1, 9.58], [9.06, 0, 1, 9.58]]) k.at(x, 0, z, (ry * Math.PI) / 2, () => D.capFill(k, l, 1.95)); k.at(0, 0, 5.15, 0, () => { T.engawa(k, 16.6, 1.6); }); });
      k.at(GARDEN.x, Y, GARDEN.z - 5.15, 0, () => D.shoin(k, 16.6));
      k.at(15.9, Y, -49.6, 0, () => T.stoneLantern(k, 'yukimi', { seed: 3 }));
      // Nạng gỗ đỡ cành, hàng rào tre quanh gốc cổ thụ và đèn hắt
      const H = L.HERO, ring = (a: number, d: number): [number, number] => [H.x + Math.cos(a) * d, H.z + Math.sin(a) * d];
      D.heroProps(k);
      D.bambooFence(k, Array.from({ length: 11 }, (_, i) => ring((i / 10) * 6.283, 2.35)), 0.6);
      // Vầng cánh hoa rụng thành hình lưỡi liềm dưới chân tường, thưa dần ra giữa sân sỏi
      D.scatter(k, this.lite ? 420 : 1300, (q) => { const u = q() * 2 - 1, d = Math.pow(q(), 2.2) * (2.7 - 1.7 * u * u); return [21.4 + u * 6.4 + q() * 0.4, Y + 0.068, -43.05 - d - 0.35 * u * u]; }, 5, 1.5, ['#f3a9bd', '#f7c0ce', '#ee9ab1']);
      for (let i = 0; i < 6; i++) { const [lx, lz] = ring(i * 1.05 + 0.3, 2.9); k.at(lx, Y, lz, 0, () => { k.cyl('#2b2a2c', 0.13, 0.17, 0.16, 0, 0, 0, 8); k.lit('#ffd9a8', 0.16, 0.03, 0.16, 0, 0.16, 0); }); }
    });
    for (let i = 0; i < 6; i++) this.lamps.push(new THREE.Vector3(18.4 + i * 2.9, Y + 1.5, -52.2)); // ánh đèn hắt qua vách giấy
    const V = Y + 0.45;
    this.floors.push((x, z) => (Math.abs(x - GARDEN.x) < 8.3 && z > -52.95 && z < -51.35 ? V : -Infinity));
    this.colliders.push({ x0: 16.1, x1: 16.7, z0: -51.3, z1: -42, h: 4 }, { x0: 34.2, x1: 34.8, z0: -51.3, z1: -42, h: 4 }, { x0: 16.1, x1: 34.8, z0: -42.3, z1: -41.6, h: 4 });
    this.addPost(L.HERO.x, L.HERO.z, 2.45); this.addPost(15.9, -49.6, 0.5); this.addPost(17.3, -51.43, 0.1); // cây cổ thụ, đèn đá, cột góc hiên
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
      for (const [x, z] of [[-14.2, -36], [-14.6, -50], [-33, -31], [-42.2, -50], [-43.4, -56.4], [-36.4, -59.6], [-20.4, -59.4]]) k.at(x, L.height(x, z), z, 0, () => D.bonbori(k, 1.4));
      D.bambooFence(k, [[-15.4, -35.4], [-15.6, -40]]); D.bambooFence(k, [[-39, -40], [-38.9, -48], [-38.4, -56]]);
    });
    this.addPost(-24.6, -30.2, 0.9); this.addPost(-28.4, -30.4, 0.9); this.addPost(-17.6, -34.8, 0.6);
    this.word('tr-kaidan', -38, -63.4, 1.7, 2.6);
  }

  // ——— Thềm đá lên tháp ———
  private buildStair() {
    const S = L.STAIR;
    this.kit((k) => {
      this.stair = T.stoneStair(k, { from: [S.x, S.z0], to: [S.x, S.z1], height: (_x, z) => L.stairHeight(z), w: 3, markers: [100, 200] });
      // Cánh hoa gió dồn vào chân đá bó và góc bậc
      D.scatter(k, this.lite ? 360 : 1100, (q) => { const n = 1 + Math.floor(q() * this.stair.count), p = this.stair.at(Math.min(n, this.stair.count)), e = (q() < 0.5 ? -1 : 1) * (1.44 - Math.pow(q(), 2.2) * 1.2); return [p.x + e, p.y + 0.002, p.z + 0.12 - Math.pow(q(), 1.6) * 0.22]; }, 12, 1.1);
      for (let z = S.z0 - 2.5; z > S.z1; z -= 5.5) { if (L.RESTS.some((r) => Math.abs(z - r) < 2.2)) continue; for (const s of [-1, 1]) { const x = S.x + s * 2.7; k.at(x, L.height(x, z) - 0.05, z, 0, () => D.bonbori(k, 1.5)); } }
      for (const s of [-1, 1]) k.at(S.x + s * 2.45, L.COURT + 0.05, -65, 0, () => T.stoneLantern(k, 'tachi', { seed: s + 4 }));
      k.at(S.x - 4.1, L.COURT, -62.6, 0.32, () => D.stairPillar(k));
      const near = L.PATHS.filter((p) => p !== L.FORECOURT); // viền trước sân lát, chừa chỗ hai lối đi nối vào
      for (let x = S.x - 3.2; x < S.x + 3.2; x += 0.92) if (!near.some((p) => p.pts.some(([a, b]) => Math.hypot(a - x - 0.46, b + 60.3) < p.w * 0.62))) k.box('#bdb7a9', 0.9, 0.2, 0.17, x + 0.46, L.COURT - 0.08, -60.2);
    });
    this.addPost(S.x - 4.1, -62.6, 0.5); for (const s of [-1, 1]) this.addPost(S.x + s * 2.45, -65, 0.5);
    this.kit((k) => {
      const [a, b, c] = L.RESTS, y = (z: number) => L.stairHeight(z);
      k.at(S.x - 4.2, y(a), a, Math.PI / 2, () => { this.jizo.push(T.jizoRow(k, { cols: 8, rows: 2, gap: 0.42, seed: 5 })); });
      k.at(S.x + 4.4, y(a), a, -Math.PI / 2, () => { k.box('#a98663', 2.4, 0.08, 0.5, 0, 0.42, 0); for (const e of [-1, 1]) k.box('#54392b', 0.1, 0.42, 0.42, e, 0, 0); });
      D.lanternPair(k, S.x, y(b), b + 1, 4.1, 3); k.at(S.x + 4.4, y(b), b - 0.8, -Math.PI / 2, () => P.teaBench(k));
      k.at(S.x - 4.2, y(c), c, Math.PI / 2, () => { this.jizo.push(T.jizoRow(k, { cols: 7, rows: 1, gap: 0.5, seed: 9 })); });
      D.lanternPair(k, S.x, y(c), c - 1.3, 3.7, 6);
      k.at(S.x + 2.75, y(a), a - 1.45, 0.5, () => D.lookBack(k)); k.at(S.x - 2.75, y(b), b - 1.5, -0.4, () => D.lookBack(k));
      for (const r of L.RESTS) for (const s of [-1, 1]) D.fence(k, [S.x + s * 5, r + 1.9], [S.x + s * 5, r - 1.9], y(r), 0.9);
    });
    for (const s of [-1, 1]) { this.addPost(S.x + s * 4.1, L.RESTS[1] + 1, 0.42); this.addPost(S.x + s * 3.7, L.RESTS[2] - 1.3, 0.42); }
    this.addPost(S.x + 2.75, L.RESTS[0] - 1.45, 0.3); this.addPost(S.x - 2.75, L.RESTS[1] - 1.5, 0.3);
    this.addPost(S.x + 4.4, L.RESTS[1] - 0.8, 0.8); this.addPost(S.x + 4.4, L.RESTS[0], 0.8);
  }

  // ——— Tháp năm tầng, đài ngắm ———
  private buildTerrace() {
    const { PAGODA, TERRACE: Y, SKYSTAIR: S } = L;
    const LAMPS = [[-46.2, -151.8], [-30.4, -151.6], [-48.6, -157], [-31.4, -158.4], [-48.6, -169.4], [-31.4, -169.4]];
    this.tower = this.kit((k) => { k.at(PAGODA.x, Y, PAGODA.z, 0, () => pagoda(k, { lite: this.lite })); });
    this.kit((k) => {
      D.terraceEdge(k); D.bankWall(k);
      for (const [x, z] of LAMPS) k.at(x, Y, z, 0, () => T.stoneLantern(k, 'kasuga', { seed: x * z }));
      this.skyStair = T.stoneStair(k, { from: [S.x, S.z0], to: [S.x, S.z1], height: (_x, z) => L.skyStairHeight(z), w: 2.2, rise: 0.17, rail: 'sides', railColor: '#7a5a40' });
    });
    const deck = this.kit((k) => {
      D.viewingDeck(k);
      for (const x of [-39, -34, -29, -24]) k.at(x, L.DECK + L.PLATE.step * 2, L.PLATE.z0 + 0.4, 0, () => D.bonbori(k, 1.25));
      for (const [x, z] of [[L.PLATE.x0 + 0.5, L.PLATE.z1 - 0.5], [L.PLATE.x0 + 0.5, L.PLATE.tier[0] + 0.4], [L.PLATE.x1 - 0.5, L.PLATE.tier[0] + 0.4]]) k.at(x, L.DECK, z, 0, () => D.bonbori(k, 1.3));
      k.at(-33.9, L.DECK, L.PLATE.z1 - 0.62, Math.PI, () => D.panorama(k));
      k.at(-30.5, L.DECK, L.PLATE.z1 - 0.95, 0.12, () => D.tripod(k)); k.at(-29.7, L.DECK, L.PLATE.z1 - 0.7, 0.5, () => D.cameraBag(k));
      // Hoa dồn vào chân lan can và khe giữa các tầng sàn
      const B = L.PLATE;
      D.scatter(k, this.lite ? 220 : 520, (q) => { const i = Math.floor(q() * 3), top = [B.z1, ...B.tier][i], end = [...B.tier, B.z0][i], v = Math.pow(q(), 2.4); return [B.x0 + 0.3 + q() * (B.x1 - B.x0 - 0.6), L.DECK + i * B.step + 0.002, q() < 0.5 ? end + 0.12 + v * (top - end - 0.3) : top - 0.14 - v * (top - end - 0.3)]; }, 9);
      for (const z of [-166.5, -174, -182, -190]) k.at(S.x + 1.7, L.height(S.x + 1.7, z) - 0.05, z, 0, () => D.bonbori(k, 1.3));
    });
    D.lamplit(deck.group, deck.lamps.map((l) => l.p));
    this.kit((k) => k.at(-27.4, Y, -154.6, -0.6, () => P.teaBench(k)));
    this.addPost(-33.9, L.PLATE.z1 - 0.62, 0.7); this.addPost(-30.5, L.PLATE.z1 - 0.95, 0.35);
    for (const [x, z] of LAMPS) this.addPost(x, z, 0.42);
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
    for (const [x, z, s] of [[-10.6, 5.4, 0.98], [-18, 5.8, 1.12], [-26, 5.2, 1.1], [10.8, 5.2, 1], [18.4, 5.9, 1.1], [26.6, 5.4, 0.95], ...COURT_TREES]) add(x, z, s);
    add(-10.4, -24, 0.84, { y: L.COURT + 0.1 }); add(20.6, -25.4, 0.88, { y: L.COURT + 0.1, tint: '#ffe8ee' });
    // Quanh ao, cành ngả xuống nước
    for (const [x, z, s] of [[-13.6, -39.6, 0.8], [-35.6, -31, 1], [-20.2, -29.4, 0.92], [-44.4, -40, 1.1], [-44.6, -48.4, 1.15], [-43.6, -57, 1], [-15.8, -61.8, 0.95], [-33.4, -65, 0.95], [-21, -65.6, 1]] as const) add(x, z, s);
    // Các đường ngắm phải thông thoáng: [mắt, đích, nửa bề rộng]
    const E = EYE, sights: [number, number, number, number, number, number, number][] = [
      [...E, -11, 13, -48, 5], [...E, 0, 13, -48, 6], [...E, 11, 13, -48, 5], [...E, 0, 9, 0, 5], [...E, 0, 1, 76, 5], [...E, -30, 2, -34, 6], [...E, 30, 2, -20, 6], [...E, 46, -8, 150, 9], [...E, -40, -12, 170, 9], [...E, 90, -12, 250, 14], [...E, -110, -12, 250, 14], [...E, -190, -10, 240, 16], [...E, -300, -10, 260, 20],
      [...E, L.PAGODA.x, L.TERRACE + 5.4, L.PAGODA.z, 5],
      [30.6, 3.2, -51.6, 27.4, 13.6, 78, 9], // từ hiên vườn đá: chỏm tuyết Phú Sĩ mượn làm cảnh trên bờ tường
    ];
    const blocksView = (x: number, z: number, top: number, rad: number) => sights.some(([ex, ey, ez, tx, ty, tz, w]) => {
      const dx = tx - ex, dz = tz - ez, t = ((x - ex) * dx + (z - ez) * dz) / (dx * dx + dz * dz);
      return t > 0.02 && t < 1 && Math.hypot(ex + dx * t - x, ez + dz * t - z) < w * Math.min(1, 0.35 + t) + rad && top > ey + (ty - ey) * t;
    });
    // Ngọn tháp là lời hẹn từ lúc xuống tàu: không cây nào, trước hay sau, được che dáng của nó
    const watch: [number, number, number, number][] = [[L.SPAWN.x, 2.6, 83, 8.6], [0, 2.2, 40, 9], [-1, 3.4, -8, 8.6], [-22, 2.8, -36, 10]];
    const hidesTower = (x: number, z: number, top: number, rad: number) => watch.some(([ex, ey, ez, up]) => {
      const dx = L.PAGODA.x - ex, dz = L.PAGODA.z - ez, D2 = Math.hypot(dx, dz), t = ((x - ex) * dx + (z - ez) * dz) / (D2 * D2), side = Math.abs((x - ex) * dz - (z - ez) * dx) / D2;
      return t > 0.12 && side < 4.6 * t + rad * 0.8 && top > ey + (L.TERRACE + up - ey) * t;
    });
    // Vòm hoa trên thềm đá: thân cao, bụng tán cách mặt bậc hơn 5 m; giữa hai hàng cây chừa một khe trời cho ngọn tháp
    for (let z = -70.5; z > -147; z -= 5.4) for (const s of [-1, 1]) {
      const rest = L.RESTS.some((q) => Math.abs(z - q) < 3.6), q = z + s * 1.4, step = L.stairHeight(q);
      for (const [size, more, clear] of [[1.14, 0, 5.4], [1.02, 0.6, 5], [0.92, 1.2, 4.6], [0.84, 2, 4.2], [0.72, 2.6, 2.4], [0.62, 3.2, 0]]) {
        const d = (rest ? 8.2 : 6.1) + 1.9 * smooth(-100, -146, z) + more + r() * 0.5, x = L.STAIR.x + s * d, g = L.height(x, q), lift = Math.max(0.3, step + clear - g - 2.3 * size);
        if (hidesTower(x, q, g + 6.6 * size + lift, 3.6 * size) || blocksView(x, q, g + 6.6 * size + lift, 3 * size)) continue;
        add(x, q, size + r() * 0.08, { lift });
        break;
      }
    }
    for (const [x, z, s] of YARD_TREES) add(x, z, s);

    // Tiền cảnh của đài ngắm: ngọn cây ngay dưới tầm mắt
    for (const [x, z, s] of [[-46.4, -181, 1], [-39.6, -181.6, 0.98], [-33.2, -181, 0.9], [-28, -184.4, 0.78], [-17.4, -181.5, 1.05], [-11.6, -186, 1.1], [-15.8, -192, 0.8], [-46.6, -189, 0.75]] as const) add(x, z, s, { lit: 0.42 });
    const solid = (x: number, z: number, pad: number) => L.walkDist(x, z) < pad || L.pondEdge(x, z) < 2.2 || this.colliders.some((c) => inRect(c, x, z, pad)) || Math.abs(z - L.streamZ(x)) < 4.6;
    for (let i = 0; i < 20000 && trees.length < (lite ? 360 : 640); i++) {
      const core = i < 2600, x = core ? -92 + r() * 124 : -176 + r() * 294, z = core ? -206 + r() * 146 : -232 + r() * 300, h = L.height(x, z), slope = h > L.COURT + 0.6 || Math.abs(x) > 37 || (z > 12 && Math.abs(x) > 15);
      if (!slope || solid(x, z, 4.4) || inRect(L.YARD, x, z, 2) || inRect(L.PLATE, x, z, 1.5)) continue;
      const wild = noise2(x * 0.035 + 2, z * 0.035 + 9), s = 0.85 + r() * 0.4, edge = Math.max(Math.abs(x + 20) - 70, -z - 206, 0), pink = wild > 0.3 + edge * 0.006 - 0.14 * smooth(-46, -74, x) * smooth(-30, -80, z);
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
    this.scene.add(noMirror(town.group));
    this.glows(town.lamps, '#ffb066', 0.75);
    const orchard = new Orchard((x, z) => this.height(x, z), lite, this.detail);
    orchard.somei([...trees, ...town.blossoms.filter((_, i) => !lite || i % 2).map((b) => ({ ...b, far: true, speck: true, lit: 0.3 }))]);
    orchard.hero({ ...L.HERO, s: 1, tint: '#ffdde6', lit: 1.0, y: L.COURT, ry: 0 }, (_x, z) => (z < -3.0 ? 2.9 : 0));
    this.scene.add(orchard.group);
    for (const t of trees) if (L.walkDist(t.x, t.z) < 1) this.addPost(t.x, t.z, 0.42 * t.s);

    const inCourt = (x: number, z: number) => inRect({ x0: -33, x1: 33, z0: -40, z1: -1 }, x, z);
    // Tuyết tùng làm nền xanh thẫm cho sắc hồng
    for (const [x, z, s] of [[-12, -64, 0.95], [-6, -66, 1.1], [3, -65, 1.0], [10, -67, 1.12], [17, -63, 0.95], [25, -65, 1.05], [33, -62, 1], [38, -50, 0.95], [39, -40, 1.05], [-1, -74, 1.15], [14, -76, 1.1], [-50, -76, 1], [-52, -92, 1.05], [-29, -83, 0.85]] as const) if (!blocksView(x, z, L.height(x, z) + 15 * s, 1.5) && !hidesTower(x, z, L.height(x, z) + 15 * s, 1.5)) cedars.push({ x, z, s });
    orchard.greens([...greens, ...town.greens], cedars);
    const f = new Flora((x, z) => this.height(x, z));
    orchard.pines([{ x: -31.1, z: -49.8, s: 0.6, y: L.POND.level + 0.55 }, { x: -12.4, z: -52.6, s: 0.8 }, { x: -39, z: -33.6, s: 0.9 }, { x: 35.6, z: -47, s: 1 }, { x: 13.2, z: -57.4, s: 0.8 }]);
    this.addPost(-12.4, -52.6, 0.4); this.addPost(13.2, -57.4, 0.4);
    // Bụi đỗ quyên xén tròn quanh ao và chân thềm, cỏ non
    const clear = (x: number, z: number, pad: number) => LENSES.every(([a, b]) => Math.hypot(a - x, b - z) > pad) && !(z < -61 && Math.abs(x - L.STAIR.x) < 3.7);
    const bushes: TreeSpot[] = [];
    for (let i = 0; i < 2400 && bushes.length < (lite ? 70 : 150); i++) {
      const x = -48 + r() * 84, z = -148 + r() * 208, p = L.pondEdge(x, z), w = L.walkDist(x, z), d = L.pathDist(x, z);
      if (!clear(x, z, 4.6) || p < 0.8 || (d < 0.7) || (w > 2.6 && p > 3.4) || (inCourt(x, z) && p > 3) || (w < 0.05 && p > 2.4 && !(z > 15 && Math.abs(x) > 8.6)) || this.colliders.some((c) => inRect(c, x, z, 0.8)) || this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.8) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.1) || bushes.some((b) => Math.hypot(b.x - x, b.z - z) < 1.15)) continue;
      bushes.push({ x, z, s: 0.75 + r() * 0.55 });
    }
    // Sườn núi chừa trống cho tầm nhìn lên tháp thì phủ bụi hoa thấp; triền đất cạnh bậc lên đài ngắm trồng kín đỗ quyên
    const slope: (TreeSpot & { pink?: boolean })[] = [];
    for (let z = -166.4; z > -179; z -= 1.15) for (const x of [-25.7, -24.8]) if (L.wallTop(z) - L.TERRACE > 0.7) slope.push({ x: x + r() * 0.3, z: z + r() * 0.4, s: 0.62 + r() * 0.22, pink: noise2(x + z * 0.4, z * 0.3) > 0.3 });
    for (let i = 0; i < 3000 && slope.length < (lite ? 84 : 200); i++) {
      const x = -72 + r() * 96, z = -192 + r() * 122;
      if (!clear(x, z, 5) || L.height(x, z) < 4 || L.walkDist(x, z) < 1.8 || inRect(L.YARD, x, z, 1) || inRect(L.PLATE, x, z, 1) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.2) || slope.some((b) => Math.hypot(b.x - x, b.z - z) < 2.1)) continue;
      slope.push({ x, z, s: 1.05 + r() * 0.8 });
    }
    // Đỗ quyên trồng thành vạt hai bên thềm đá, dày hơn ở phía không có cây lớn
    for (let z = -69; z > -147; z -= 1.25) for (const [d, keep] of [[4.1, 0.74], [5.5, 0.6], [7, 0.5], [8.6, 0.45]]) for (const q of [-1, 1]) {
      const x = L.STAIR.x + q * (d + r() * 0.5), w = z + r() * 0.6;
      if (r() > keep * (q > 0 ? 1.15 : 0.7) * smooth(0.28, 0.55, noise2(x * 0.16 + 3, w * 0.09)) || L.RESTS.some((t) => Math.abs(w - t) < 2.9) || trees.some((t) => Math.hypot(t.x - x, t.z - w) < 1.3) || slope.some((b) => Math.hypot(b.x - x, b.z - w) < 1.05)) continue;
      slope.push({ x, z: w, s: 0.72 + r() * 0.4 });
    }
    // Dưới gốc cây trong sân: một hai bụi thấp trên đảo rêu
    const isles = COURT_TREES.flatMap(([x, z, s]) => [0, 1].map((i) => ({ x: x + Math.cos(x + i * 2.3) * 1.25, z: z + Math.sin(x + i * 2.3) * 1.25, s: 0.5 * s + 0.1 * i })));
    orchard.shrubs([...bushes, ...isles], true);
    orchard.shrubs(slope, false);
    for (const b of [...bushes, ...isles]) if (L.walkDist(b.x, b.z) < 0.4) this.addPost(b.x, b.z, 0.5 * b.s);
    f.meadow(lite ? 2600 : 7600, { x0: -56, x1: 36, z0: -150, z1: 80 }, (x, z) => inCourt(x, z) || (Math.abs(x) < 5.6 && z > 0) || (z > 71 && Math.abs(x) < 19.6) || (z < -30 && x > -15 && x < 15.6) || (Math.abs(x + 40) < 2.4 && z < -64) || Math.abs(z - L.streamZ(x)) < 3 || L.pondEdge(x, z) < 0.5 || L.walkDist(x, z) > 9 || L.pathDist(x, z) < 0.15 || this.colliders.some((c) => inRect(c, x, z, 0.1)), { flowers: 0 });
    const wild: BloomSpot[] = [];
    for (let i = 0; i < 2600 && wild.length < (lite ? 110 : 260); i++) {
      const x = -56 + r() * 92, z = -148 + r() * 226;
      if (noise2(x * 0.11 + 9, z * 0.11) < 0.5 || inCourt(x, z) || (Math.abs(x) < 5.8 && z > 0) || (z > 71 && Math.abs(x) < 19.6) || (z < -30 && x > -15 && x < 15.6) || (Math.abs(x + 40) < 3 && z < -64) || Math.abs(z - L.streamZ(x)) < 4 || L.pondEdge(x, z) < 0.9 || L.walkDist(x, z) > 7 || L.pathDist(x, z) < 0.4 || this.colliders.some((c) => inRect(c, x, z, 0.2))) continue;
      wild.push({ x, z, s: 0.9 + r() * 0.6, tint: ['#ffffff', '#ffe27a', '#d8c2f5', '#ffd0dd'][Math.floor(noise2(x * 0.07, z * 0.07 + 40) * 3.99)] });
    }
    orchard.wildflowers(wild);
    this.scene.add(f.group);
    this.trees = [...trees, { ...L.HERO, s: 1.35 }];
  }

  // ——— Mặt đất ———
  private buildGround() {
    const C = (h: string) => new THREE.Color(h), grassA = C('#84a35c'), grassB = C('#9cb668'), wood = C('#6f8f50'), moss = C('#82934f'), earth = C('#c8b596'), verge = C('#a8c878'), bed = C('#7d7a66'), stone = C('#cfc7b7');
    const paint = (x: number, z: number, c: THREE.Color) => {
      const ax = Math.abs(x), n = noise2(x * 0.13, z * 0.13), w = L.walkDist(x, z);
      c.copy(grassA).lerp(grassB, n);
      c.lerp(wood, smooth(2, 9, w) * 0.75);
      if (z < -56) c.lerp(moss, 0.55 * smooth(5, 1, w));
      c.lerp(earth, smooth(13.5, 11, ax) * smooth(13.4, 14.4, z) * smooth(66, 62, z) * 0.62);
      c.lerp(stone, smooth(21, 18, ax) * smooth(71.6, 73, z) * smooth(96, 92, z) * 0.85);
      c.lerp(earth, 0.5 * smooth(4, 1, Math.abs(z - L.PLATFORM.rail)));
      c.lerp(verge, smooth(91.5, 97, z));
      c.lerp(bed, smooth(3.4, 2.4, Math.abs(z - L.streamZ(x))) + smooth(0.5, -0.6, L.pondEdge(x, z)));
    };
    const under = (x: number, z: number) => this.height(x, z) - (this.stair.covers(x, z, 0.45) || this.skyStair.covers(x, z, 0.4) ? 0.3 : 0) - (z > L.STEPS.z1 - 0.4 && z < L.STEPS.z0 && Math.abs(x) < L.STEPS.half ? 0.6 : 0);
    const pool = new LampPool(this.lamps);
    for (const k of this.kits) { pool.relight(k.group); this.detail.building(k.group, k === this.tower ? 0.0008 : undefined); }
    const petal = fallenPetals(this.trees), worn = (x: number, z: number) => { const p = petal(x, z); return p && p * (0.4 + 0.6 * smooth(-1.4, 0.4, Math.min(L.pathDist(x, z), z > 14 ? Math.abs(x) - 2.6 : 9))) * (z > 71 && Math.abs(x) < 3 ? 0.6 : 1); };
    // Sỏi trắng phủ sân chính, quanh điện và sân tháp
    const { HALL, YARD: Q, BANK } = L, lanes = ribbons(L.PATHS), here = (z0: number, z1: number) => lanes.filter((b) => b.box.z1 > z0 && b.box.z0 < z1);
    const isle = ([x, z, s]: [number, number, number]) => [{ x, z, r: 1.7 * s }, { x: x + Math.cos(x) * 1.2, z: z + Math.sin(x) * 1.2, r: 1.15 * s }];
    const court = courtMap({
      rect: { x0: -34, x1: 34, z0: -61.8, z1: -0.1 }, paths: here(-62, 0), cell: this.lite ? 0.28 : 0.15, walls: { x0: -33.4, x1: 33.4, z0: -90, z1: -0.35 }, moss: COURT_TREES.flatMap(isle), drip: [HALL.x, HALL.z, 11.7, 10.2],
      gravel: (x, z) => {
        const ax = Math.abs(x), west = x < -13 && z < -31;
        if (ax > 33.5) return 0;
        const shore = x < 0 && z < -30 ? smooth(1.2, 2.2, L.pondEdge(x, z)) : 1;
        return Math.max(smooth(-36.2, -34.8, z + (ax > 15 ? 0 : 6)), ax < 15.8 ? smooth(15.8, 14.8, ax) * shore : 0) * smooth(33.5, 33.3, ax) * (west ? shore * smooth(-37, -34.5, z) : 1);
      },
      solids: [...[-7.6, -12.6, -28.6, -33].flatMap((z) => [-3.3, 3.3].map((x) => ({ x, z, r: 0.5 }))), { x: -10.4, z: -24, r: 2.4 }, { x: 20.6, z: -25.4, r: 2.4 }, { x: L.HERO.x, z: L.HERO.z, r: 2.5 }, { x0: 10.2, x1: 14.6, z0: -10.3, z1: -6.9 }, { x0: 24.9, x1: 29.6, z0: -21.9, z1: -14.9 }, { x0: L.BELL.x - 2.75, x1: L.BELL.x + 2.75, z0: L.BELL.z - 2.75, z1: L.BELL.z + 2.75 }, { x0: 13.6, x1: 14.9, z0: -27.6, z1: -20.2 }, { x0: -9, x1: 9, z0: -56, z1: -40.5 }, { x0: 16, x1: 34.8, z0: -57, z1: -41.7 }],
    });
    const yard = courtMap({
      rect: { x0: Q.x0, x1: Q.x1, z0: Q.z0, z1: Q.z1 }, paths: here(-176, -150), cell: this.lite ? 0.28 : 0.15, moss: YARD_TREES.flatMap(isle),
      gravel: (x, z) => (x > BANK.x - 0.1 && z < -163.6 ? 0 : z < Q.z0 + 0.6 + 0.4 * noise2(x * 0.7, 3) ? 0 : 1),
      solids: [{ x0: L.PAGODA.x - 4.3, x1: L.PAGODA.x + 4.3, z0: L.PAGODA.z - 4.3, z1: L.PAGODA.z + 4.3 }, { x0: BANK.x, x1: BANK.x + 3, z0: -181, z1: BANK.z1 }, ...[[-46.2, -151.8], [-30.4, -151.6], [-48.6, -157], [-31.4, -158.4], [-48.6, -169.4], [-31.4, -169.4]].map(([x, z]) => ({ x, z, r: 0.5 }))],
    });
    // Quảng trường ga và dải sỏi hai bên đường vào chùa
    const sando = ribbons([{ w: 6.4, pts: [[0, 80.3], [0, 72.7]] }, { w: 6.4, pts: [[0, 63.3], [0, 13.4]] }]);
    const lane = courtMap({
      rect: { x0: -21, x1: 21, z0: 13.6, z1: 81.4 }, paths: sando, cell: this.lite ? 0.3 : 0.18, moss: [],
      gravel: (x, z) => { const ax = Math.abs(x), n = noise2(x * 0.5 + 2, z * 0.5); return z > 71 ? smooth(L.streamZ(x) + 3.9, L.streamZ(x) + 4.9, z) * smooth(19.6, 18, ax + n * 2.4) : z < 62.9 ? smooth(5.4, 4.6, ax + n * 1.4 - 0.4) * smooth(63, 62, z) : 0; },
      solids: [...[74.2, 62].flatMap((z) => [-3.1, 3.1].map((x) => ({ x, z, r: 0.75 }))), { x: L.MAPBOARD.x, z: L.MAPBOARD.z, r: 1 }],
    });
    this.maps = [court.map, yard.map, lane.map];
    const edging = new Kit();
    kerbs(edging, [...lanes.filter((b) => b.box.z0 < -0.5), ...sando], (x, z) => this.height(x, z), (x, z) => !(z < -65.7 && z > -150.6) && !this.stair.covers(x, z, 0.3) && !this.skyStair.covers(x, z, 0.2) && L.pagodaPad(x, z) > 0.15 && L.deckAt(x, z) < -99 && !this.colliders.some((c) => inRect(c, x, z, 0.05)));
    this.scene.add(edging.finish());
    const mat = terrain({ height: () => 0, paint: () => {}, half: 1, seg: 1 }).material as THREE.MeshLambertMaterial;
    // Lưới mịn quanh lối đi, chia dải theo z để loại phần khuất; hai cột kề chân tường giữ đất cho mép tường đứng
    const xs: number[] = []; for (let x = -150; x < 130;) { xs.push(x); x += x > -58 && x < 36 ? (this.lite ? 1.6 : 1.1) : 5; } xs.push(130, BANK.x + 0.4, BANK.x + 0.54); xs.sort((a, b) => a - b);
    const cuts = [-218, -140, -62, 14, 97], floors: (Court | undefined)[] = [yard, undefined, court, lane], step = this.lite ? 1.7 : 1.25;
    for (let q = 1; q < cuts.length; q++) {
      const nz = Math.ceil((cuts[q] - cuts[q - 1]) / step), pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Color(), n = xs.length;
      for (let j = 0; j <= nz; j++) for (let i = 0; i < n; i++) {
        const x = xs[i], z = lerp(cuts[q - 1], cuts[q], j / nz);
        pos.push(x, under(x, z), z); uv.push(x / 5, z / 5); paint(x, z, c); col.push(c.r, c.g, c.b);
        if (i < n - 1 && j < nz) { const k = j * n + i; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat.clone()); m.receiveShadow = true;
      this.scene.add(petalled(m, worn, pool, { court: floors[q - 1], grass: true }));
    }
    // Vùng xa quanh thung lũng
    this.scene.add(terrain({ half: 1000, seg: 84, warp: 0.72, center: [-10, 80], height: (x, z) => this.height(x, z) - (x > -152 && x < 132 && z > -220 && z < 100 ? 4 + 12 * smooth(0, 24, Math.min(x + 152, 132 - x, z + 220, 100 - z)) : 0.5) - (x > BOX.x0 - 4 && x < BOX.x1 + 4 && z > 90 && z < BOX.z1 + 2 ? 3 : 0), paint: farGround }));
    const paths = pathMesh(L.PATHS, (x, z) => this.height(x, z)) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
    paths.material.map!.dispose(); paths.material.map = flagstones(['#c6beae', '#b9b1a1', '#d0c9ba', '#aea696', '#c0b6a4', '#b4ad9f']);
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
    for (const mirror of [0.9, 0]) { const w = new Water(g, this.sky.colors, { deep: '#3f6a66', alpha: 0.62, ripple: 0.2, mirror, scale: 0.6, flow: [0.035, 0.05] }); w.position.y = L.POND.level; this.ponds.push(w); this.scene.add(w); }
    const rafts = petalRafts(g, this.sky.uniforms()); rafts.position.y = L.POND.level + 0.014; this.scene.add(rafts, cascade(this.sky.uniforms()));
    const n = 90, sp: number[] = [], si: number[] = [];
    for (let i = 0; i <= n; i++) { const x = -150 + (i / n) * 300; for (const s of [-1, 1]) sp.push(x, L.STREAM.level, L.streamZ(x) + s * 3.6); if (i < n) { const k = i * 2; si.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals();
    this.scene.add(new Water(sg, this.sky.colors, { deep: '#56716c', alpha: 0.55, ripple: 0.7, mirror: 0, petals: 0.3, flow: [0.55, 0.02] }));
  }

  // ——— Người, chim ———
  private buildLife() {
    const height = (x: number, z: number) => this.ground(x, z), { lite } = this, [a, b, c] = L.RESTS, S = L.STAIR, P = L.PLATE;
    this.below = new Crowd({
      seed: 5, lite, yukata: 0.62, umbrella: 0.2, backpack: 0.15, height,
      walks: [{ pts: [[0, 60], [0, 52], [0, 43]], w: 4.4, count: 4 }, { pts: [[0, 28], [0, 16.4]], w: 4, count: 4 }, { pts: [[-2.4, -8], [-2, -16], [-3.4, -26], [-10, -29.6], [-16, -30.6]], w: 1.8, count: 3 }],
      standers: [
        { x: 3.1, z: 52, face: 1.5, yukata: true }, { x: 3.0, z: 50.9, face: 1.9, yukata: true }, { x: -3.1, z: 31, face: -1.6, yukata: true }, { x: -3.0, z: 31.9, face: -1.9, yukata: true }, { x: 3.1, z: 22.6, face: 1.4, yukata: true },
        { x: -4.4, z: 7.2, face: 2.6, pose: 'photo' }, { x: -1.8, z: -23.4, face: 0.6, yukata: true }, { x: 13, z: -25.6, face: 1.4, yukata: true },
        ...gazers(3, 26.6, -31.4, 1.3, [L.HERO.x, L.HERO.z], 4),
      ],
    });
    // Lên cao vẫn có người: nghỉ chân trên thềm, chắp tay trước tượng Jizō, ngước nhìn tháp, và cả đài ngắm cùng quay ra núi Phú Sĩ
    this.above = new Crowd({
      seed: 14, lite, yukata: 0.5, umbrella: 0, backpack: 0.2, height,
      walks: [{ pts: [[S.x - 0.8, S.z0 - 3], [S.x - 0.8, b], [S.x - 0.8, S.z1 - 1.4]], w: 0.4, count: 2 }],
      standers: [
        { x: P.x0 + 2.4, z: P.z1 - 0.85, face: 0.1, pose: 'photo', yukata: true }, { x: P.x0 + 3.2, z: P.z1 - 0.95, face: -0.2, pose: 'point', yukata: true },
        { x: P.x0 + 5.2, z: P.z1 - 0.8, face: 0.05, pose: 'look', yukata: false, child: true }, { x: P.x0 + 5.9, z: P.z1 - 1.0, face: -0.1, yukata: true },
        { x: -38.4, z: P.tier[1] + 0.56, face: 0.08, pose: 'sit', lift: 0.05, yukata: true }, { x: -30.6, z: P.tier[1] + 0.56, face: -0.12, pose: 'sit', lift: 0.05, yukata: false },
        { x: S.x + 4.36, z: a + 0.4, face: -Math.PI / 2, pose: 'sit', lift: 0.08, yukata: false }, { x: S.x - 2.9, z: b + 0.9, face: 0.1, pose: 'photo', yukata: false }, { x: S.x - 3.6, z: b + 0.7, face: -0.05, pose: 'look', yukata: true }, { x: S.x - 2.9, z: c + 0.2, face: -Math.PI / 2, yukata: true },
        { x: -45, z: -155.4, face: 2.6, pose: 'look', yukata: true }, { x: -44.2, z: -154.9, face: 2.5, pose: 'photo', yukata: false },
      ],
    });
    for (const v of [this.below, this.above]) { v.block(this); this.scene.add(noMirror(v.group)); }
    this.birds = new Birds(lite ? 10 : 20);
    this.scene.add(this.birds.mesh);
  }

  // ——— Điểm ngắm và cảnh giới thiệu ———
  private compose() {
    const { PAGODA, TERRACE: Y } = L;
    this.view({ id: 'v-tera-mon', ja: '{提灯|ちょうちん}の {門|もん}', romaji: 'Chōchin no mon', vi: 'Cổng chùa và chiếc đèn lồng lớn', x: 0.8, z: 35.4, from: [1.5, 1.55, 38.6], to: [0.5, 1.8, 33.6], at: [-0.9, 6.6, 0], fov: 46, best: 2, shadow: 46 });
    this.view({ id: 'v-tera-niwa', ja: '{石庭|せきてい}と しだれ{桜|ざくら}', romaji: 'Sekitei to shidarezakura', vi: 'Vườn đá và rèm anh đào rủ', x: 28.4, z: -52.2, from: [30.6, 3.2, -51.6], to: [29.4, 3.15, -51.6], at: [23.8, 5, -39], fov: 60, best: 0, shadow: 34 });
    this.view({ id: 'v-tera-ike', ja: '{花筏|はないかだ}', romaji: 'Hanaikada', vi: 'Bè hoa trôi trên ao', x: -21.4, z: -34.2, from: [-20.8, 2.35, -36.8], to: [-22.6, 2.4, -36.9], at: [-27, 3.4, -62], fov: 54, best: 2, shadow: 60 });
    this.view({ id: 'v-tera-yoru', ja: '{夜桜|よざくら}の {石段|いしだん}', romaji: 'Yozakura no ishidan', vi: 'Thềm đá đêm hoa dưới chân tháp', x: L.STAIR.x + 1, z: L.RESTS[2] + 0.4, from: [L.STAIR.x + 0.7, 30.1, L.RESTS[2] + 1.4], to: [L.STAIR.x - 0.5, 30.3, L.RESTS[2] + 0.2], at: [L.STAIR.x, 41.6, L.PAGODA.z + 8], fov: 51, best: 3, shadow: 44 });
    this.view({ id: 'v-tera-kaeri', ja: '{石段|いしだん}から {見|み}る {富士|ふじ}', romaji: 'Ishidan kara miru Fuji', vi: 'Ngoảnh lại trên thềm đá', x: L.STAIR.x + 1, z: L.RESTS[1] + 0.9, from: [L.STAIR.x + 1.7, L.stairHeight(L.RESTS[1]) + 3.7, L.RESTS[1] - 5.2], to: [L.STAIR.x + 0.9, L.stairHeight(L.RESTS[1]) + 3.9, L.RESTS[1] - 5.2], at: [L.STAIR.x + 2.4, L.stairHeight(L.RESTS[1]) + 5.4, L.RESTS[1] + 34], fov: 46, best: 2, shadow: 48 });
    this.view({ id: 'v-tera-yane', ja: '{五|いつ}つの {屋根|やね}', romaji: 'Itsutsu no yane', vi: 'Năm tầng mái cong', x: PAGODA.x + 7.6, z: PAGODA.z + 7.4, from: [PAGODA.x + 6.6, Y + 1.4, PAGODA.z + 6.4], to: [PAGODA.x + 5.8, Y + 1.5, PAGODA.z + 6.9], at: [PAGODA.x + 2.6, Y + 6.2, PAGODA.z + 2.4], fov: 60, best: 1, shadow: 24 });
    this.view({ id: 'v-tera-fuji', ja: '{富士山|ふじさん}と {五重塔|ごじゅうのとう}', romaji: 'Fujisan to gojū-no-tō', vi: 'Tháp, biển hoa và núi Phú Sĩ', x: -28, z: -195.6, from: EYE, to: [EYE[0] + 1.6, EYE[1] + 0.5, EYE[2] - 0.3], at: VISTA, fov: 41, best: 0, shadow: 62 });
    // Mở đầu bằng phần thưởng (tháp, hoa, Phú Sĩ), lượn qua mái chùa rồi hạ xuống đúng khung hình lúc bước khỏi tàu
    this.intro = [
      { from: [-21, 57.6, -204.5], at: [-47, 48, -108], fov: 46 },
      { from: [EYE[0], EYE[1] + 0.9, EYE[2] + 1.2], at: [-51, 47.6, -90], fov: 41 },
      { from: [-9, 50, -112], at: [-6, 14, 20], fov: 48 },
      { from: [31, 24, -8], at: [-3, 6, -10], fov: 48 },
      { from: [7.4, 10.5, 47], at: [-1.6, 7, 0], fov: 50 },
      { from: [1.6, 3.2, 84.6], at: [-1.5, 4.8, 50], fov: 50 },
    ];
  }

  dispose() { for (const m of this.maps) m.dispose(); super.dispose(); }
  update(dt: number, player: THREE.Vector3, focus?: THREE.Vector3, eye?: THREE.Vector3) {
    this.eye.copy(eye ?? player);
    this.detail.update(this.eye);
    this.follow = false;
    if (focus) {
      // Khi máy đi theo người chơi, tâm bóng đổ cách nhân vật đúng 0,62 tầm bóng; ở điểm ngắm và phim thì tính từ ống kính
      const f = new THREE.Vector2(focus.x - player.x, focus.z - player.z);
      this.follow = Math.abs(f.length() - this.sky.shadowRange * 0.62) < 0.05;
      if (!this.follow) f.set(focus.x - this.eye.x, focus.z - this.eye.z);
      const m = new THREE.Vector2(this.fuji.summit.x - this.eye.x, this.fuji.summit.z - this.eye.z);
      this.fuji.group.children[0].visible = f.normalize().dot(m.normalize()) > -0.36; // quay lưng về núi thì khỏi vẽ núi
    }
    this.still = this.you.distanceToSquared(player) < 1e-6;
    this.you.copy(player);
    super.update(dt, player, focus, eye);
    this.sky.fog.color.copy(this.sky.colors.low).lerp(this.sky.colors.mid, 0.5); // sương ngả xanh để thị trấn tan vào chân đồi
  }
  protected tick(dt: number, t: number, player: THREE.Vector3) {
    this.fuji.update(dt, t);
    this.train.update(dt);
    this.bell.beam.update(dt * 1.4);
    for (const j of this.jizo) j.update(dt);
    const close = Math.hypot(this.eye.x - L.POND.x, this.eye.z - L.POND.z) < 46 && this.eye.y < 30;
    this.ponds[0].visible = close; this.ponds[1].visible = !close;
    for (const [v, on] of [[this.below, this.eye.z > -75], [this.above, this.eye.z < -56]] as const) { v.group.visible = on; if (on) v.update(dt, player); }
    this.reveal.step(dt, player, this.framed);
    this.framed = false;
    this.gust.mesh.visible = this.eye.z < -110;
    this.gust.amount.value = 0.22 + 0.78 * this.reveal.amount;
    // Chuông gió: nghe rõ dưới tháp, thoảng dưới mái chính điện
    this.ambience.chime = Math.max(smooth(26, 8, Math.hypot(player.x - L.PAGODA.x, player.z - L.PAGODA.z)) * smooth(20, 34, player.y), 0.4 * smooth(22, 11, Math.hypot(player.x - L.HALL.x, player.z - L.HALL.z)));
  }
}
