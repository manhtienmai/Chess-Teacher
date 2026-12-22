import * as THREE from 'three';
import type { Look } from '../../characters/avatar';
import { noise2, rng } from '../../core/math';
import { DETAIL_LAYER } from '../../render/quality';
import { Water, noMirror } from '../../render/water';
import { CITY_SKY, StreetKit, cityCarpet, farModel, skytreeCity } from '../city';
import { Crowd } from '../crowd';
import { Kit } from '../kit';
import { SKYTREE_SCHEMES, SKY_MARKS, Skytree, galleriaInterior, temboInterior, type RingDeck } from '../landmarks/skytree';
import { Flora, type TreeSpot } from '../nature';
import { Region, type Cue, type NpcPlace } from '../region';
import { Smoke, type Floor } from '../temple-kit';
import { Traffic } from '../traffic';
import { BAYS, buildAvenue, buildGarden, buildGate, buildHouses, buildNakamise, buildTemple } from './skytree-asakusa';
import { Ground, Lamps, lampLitBlossom, lampLitTrunks } from './skytree-ground';
import { BRIDGE, CROSS, GARDEN, HOZO, LANE, PLAZA_Y, POND, RIVER, ROAD_X, SHIDARE, TERRACE_Y, TOWER, WALL, WATER_Y, areaAt, height, keepIn, onBridge, pondDist } from './skytree-layout';
import { DECK_GUESTS, PLAZA_STANDERS, PLAZA_WALKS, STANDERS, WALKS, gulls } from './skytree-life';
import { buildPlaza, plazaTrees } from './skytree-plaza';
import { BOAT_CABIN, BOAT_SEAT, buildBridge, buildEastBank, buildPark, buildPier, buildRailway, calmMirror, distantSakura, farShore, festoon, paperLanterns, parkTrees, riverShader, yakatabune, type Paper, type Railway } from './skytree-river';

const LOOKS: Record<string, Look> = {
  sendo: { skin: '#dba67e', hair: 'short', hairColor: '#4a4644', outfit: 'hakama', color: '#26407a', accent: '#1f2740', hat: 'hachimaki', scale: 1.08 },
  fumi: { skin: '#f3cfae', hair: 'bun', hairColor: '#5a4a48', outfit: 'yukata', color: '#c8506a', accent: '#f2dfb8', apron: '#fbf4e6' },
};
/** Mỗi kiểu đèn tháp giữ khoảng một phút rưỡi rồi đổi. */
const SCHEME_SECONDS = 95;

/** Asakusa, sông Sumida và Tokyo Skytree. */
export default class SkytreeRegion extends Region {
  readonly npcs: NpcPlace[] = [
    { id: 'sendo', x: 38.5, z: -2.6, face: 0.35, look: LOOKS.sendo },
    { id: 'fumi', x: 43.5, z: 60.9, face: 0.3, look: LOOKS.fumi },
  ];
  readonly tower: Skytree;
  private readonly lamps = new Lamps();
  private readonly decks: RingDeck[];
  private readonly floors: Floor[] = [];
  private readonly eye = new THREE.Vector3(0, 2, 60);
  /** Nhóm chỉ vẽ khi camera ở gần: phố Asakusa, quảng trường chân tháp. */
  private readonly asakusa = new THREE.Group();
  private readonly plaza = new THREE.Group();
  /** Đồ nhỏ (hàng hoá, đèn lồng, vườn), bỏ qua khi nhìn từ trên cao. */
  private readonly fine = new THREE.Group();
  /** Bản gọn của hàng cây, chỉ dùng khi nhìn từ trên cao. */
  private readonly above = new THREE.Group();
  /** Hàng hoá trên quầy, đồ trong vườn, cầu và bờ đông: tắt khi đứng ở chỗ chắc chắn bị nhà che khuất. */
  private readonly stalls: THREE.Object3D;
  private readonly yard: THREE.Object3D;
  private readonly across = new THREE.Group();
  private square: THREE.Object3D | null = null;
  private readonly people: Crowd;
  private readonly visitors: Crowd;
  private readonly guests: Crowd;
  private readonly traffic: Traffic;
  private readonly rail: Railway;
  private readonly boats: { g: THREE.Group; z: number; v: number; x: number; ride?: boolean }[] = [];
  private clock = 0;

  constructor(lite: boolean) {
    super(lite, {
      ...CITY_SKY, fog: [170, 1900], shadow: 46,
      moods: [
        { top: '#5b9ad0', mid: '#b9dcec', low: '#ffe3d0', dir: [0.72, 0.52, 0.46] },
        { top: '#2a74bd', mid: '#7dbde2', low: '#dbeff2' },
        { top: '#2f3f88', mid: '#c27d98', low: '#ffb58c', sun: '#ffa060', sunPower: 2.5, amb: '#c3b2e0', ground: '#96705f', ambPower: 1.6, dir: [0.12, 0.27, 0.95], glow: 0.7 },
        { top: '#0a1230', mid: '#1a2a5e', low: '#46558e', amb: '#7288cf', ambPower: 1.05 },
      ],
    });
    const S = this.scene, L = this.lamps;
    this.spawn = { x: 92.6, z: 83.5, yaw: 0.47 };
    this.arrival = 3;
    this.limits = { x0: -120, x1: 104, z0: -560, z1: 144 };
    this.ambience = { wind: 0.5, water: 0.7, city: 0.7, birds: 0.3 };
    S.add(this.asakusa, this.plaza); this.asakusa.add(this.fine, this.above);

    // ——— Tháp, thành phố ———
    this.tower = new Skytree(this.sky, { detail: 'near', scheme: 'sakura', swap: lite ? 420 : 606 });
    this.tower.group.position.set(TOWER.x, 0, TOWER.z);
    this.tower.haze = [2400, 0.55];
    S.add(this.tower.group);
    this.colliders.push(...this.tower.blocks());
    for (const p of this.tower.posts()) this.addPost(p.x, p.z, p.r);
    this.buildCity(lite);

    // ——— Đi bộ: phố, chùa, bờ sông ———
    const papers: Paper[] = [], ave = new StreetKit(), lane = new StreetKit(), goods = new Kit(), gate = new Kit(), temple = new Kit(), garden = new StreetKit(), houses = new StreetKit(), park = new StreetKit(), bridge = new StreetKit(), east = new StreetKit(), square = new StreetKit();
    buildAvenue(ave, L);
    this.floors.push(buildGate(gate, lite));
    buildNakamise(lane, goods, L, lite);
    const parts = buildTemple(temple, L, lite);
    this.floors.push(...parts.floors);
    buildGarden(garden, L);
    buildHouses(houses, L);
    buildPark(park, L, papers, lite); buildPier(park, L);
    buildBridge(bridge, L);
    this.rail = buildRailway(L, bridge);
    buildEastBank(east, L);
    buildPlaza(square, L);
    this.garlands(lane, papers);
    // Đèn có sẵn trong các món đồ cũng góp sáng cho mặt đất và vật quanh đó
    for (const k of [ave, gate, temple, garden, houses, park, east]) for (const l of k.lamps) L.add(l.p.x, l.p.y, l.p.z, Math.min(7, 2.4 + l.r * 1.1), k === temple || k === gate ? 0.5 : 0.9);
    const put = (k: Kit) => { const g = this.addKit(k); L.bake(g); return g; };
    this.stalls = noMirror(put(goods)); this.yard = put(garden); this.fine.add(this.stalls, this.yard);
    for (const k of [ave, lane, gate, temple, houses, park]) { const g = put(k); this.asakusa.add(g); if (k === lane) noMirror(g); }
    this.across.add(put(bridge), put(east)); S.add(this.across); this.plaza.add(put(square));
    L.bake(parts.pagoda); this.asakusa.add(parts.pagoda); this.fine.add(new Smoke([parts.smoke], this.sky.uniforms(), { wind: [0.3, 0.12] }).mesh);
    this.across.add(this.rail.group);
    this.fine.add(paperLanterns(papers));
    S.add(farModel(this.sky, farShore, 4000));
    this.asakusa.add(this.glows(L.halos, '#ff9e52', 0.55));

    // ——— Cây, mặt đất, nước ———
    const trees = this.buildFlora(lite);
    this.buildGround(trees);
    this.buildWater();
    this.buildBoats(lite);
    if (!lite) S.add(gulls(this.sky, 16));

    // ——— Người và xe ———
    const h = (x: number, z: number) => this.lift(x, z);
    this.people = new Crowd({ walks: WALKS, standers: STANDERS, height: h, seed: 5, lite, yukata: 0.3, umbrella: 0.05 });
    this.people.block(this); this.asakusa.add(this.people.group);
    this.visitors = new Crowd({ walks: PLAZA_WALKS, standers: PLAZA_STANDERS, height: h, seed: 9, lite, yukata: 0.12, umbrella: 0.04 });
    this.visitors.block(this); this.plaza.add(this.visitors.group);
    const mid = (ROAD_X[0] + ROAD_X[1]) / 2;
    this.traffic = new Traffic([
      { pts: [[mid - 2.5, 176], [mid - 2.5, 60], [mid - 2.5, -70], [mid - 2.5, -326]], closed: false, count: 11, speed: 9, round: 0.1 },
      { pts: [[mid + 2.5, -326], [mid + 2.5, -70], [mid + 2.5, 60], [mid + 2.5, 176]], closed: false, count: 11, speed: 9, round: 0.1 },
    ], { height: h, seed: 4, lite });
    S.add(this.traffic.group);

    // ——— Trong đài quan sát ———
    const marks = SKY_MARKS.map((m) => (m.ja === '浅草寺' ? { ...m, bearing: 281 } : m.ja === '上野' ? { ...m, bearing: 291 } : m)), at = { x: TOWER.x, z: TOWER.z, north: -Math.PI / 2, marks };
    this.decks = [temboInterior(this.sky, at), galleriaInterior(this.sky, at)];
    for (const d of this.decks) { S.add(d.group); d.group.visible = false; this.colliders.push(...d.colliders); for (const p of d.posts) this.addPost(p.x, p.z, p.r, p.level); }

    const T = this.decks[0];
    this.guests = new Crowd({ standers: DECK_GUESTS.map(([b, r, pose]) => { const p = T.spot(b, r); return { x: p.x, z: p.z, face: p.yaw + Math.PI, pose }; }), height: (x, z) => T.floorAt(x, z), seed: 15, lite, yukata: 0.2, umbrella: 0 });
    this.guests.block(this, 1); S.add(this.guests.group);

    this.buildSpots();
  }

  // ——— Địa hình và di chuyển ———
  height(x: number, z: number) { return height(x, z); }
  private lift(x: number, z: number) { let y = height(x, z); for (const f of this.floors) y = Math.max(y, f(x, z)); return y; }
  ground(x: number, z: number) { return this.decks?.[this.level - 1]?.floorAt(x, z) ?? this.lift(x, z); }
  area(x: number, z: number) { return areaAt(x, z, this.level); }
  cameraMax() { return this.level ? 4.6 : 14; }
  cameraRoom(o: THREE.Vector3, d: THREE.Vector3, want: number) { return this.decks[this.level - 1]?.cameraRoom(o, d, want) ?? this.boatRoom(o, d, want) ?? super.cameraRoom(o, d, want); }
  /** Khi đi thuyền: camera dừng trước vách khoang thay vì chui vào trong. */
  private boatRoom(o: THREE.Vector3, d: THREE.Vector3, want: number): number | null {
    const b = this.rides.get('r-yakata')?.object, seat = b?.localToWorld(new THREE.Vector3(...BOAT_SEAT));
    if (!b || !seat || Math.hypot(seat.x - o.x, seat.z - o.z) > 0.6) return null;
    const c = BOAT_CABIN, p = new THREE.Vector3();
    for (let i = 1; i <= 24; i++) { b.worldToLocal(p.copy(o).addScaledVector(d, (want * i) / 24)); if (Math.abs(p.x) < c.x && p.y < c.y && p.z > c.z0 && p.z < c.z1) return Math.max(0.7, (want * (i - 1)) / 24); }
    return want;
  }
  surface(x: number, z: number) { return this.level === 0 && z < -11 && z > -18 && x < 60 ? 'wood' as const : 'stone' as const; }
  petalRain() { return this.level || this.eye.y > 120 ? 0 : 1; }
  onLevel(l: number) { this.decks?.forEach((d, i) => { d.group.visible = l === i + 1; }); }
  protected confine(from: { x: number; z: number }, to: { x: number; z: number }) {
    if (this.level) { this.decks[this.level - 1]?.confine(to); return; }
    keepIn(from, to);
  }
  inspect(id: string): Cue | null { return id === 'yakatabune' ? 'horn' : id === 'hikari' ? 'chime' : null; }

  private inGarden(p: THREE.Vector3) { return p.y < 5 && p.x > GARDEN.x0 - 2 && p.x < GARDEN.x1 + 2 && p.z > GARDEN.z0 + 2 && p.z < GARDEN.z1 + 4; }

  private buildCity(lite: boolean) {
    const E = (x0: number, x1: number, z0: number, z1: number, kind: 'empty' | 'plaza' = 'empty') => ({ kind, shape: { x0, x1, z0, z1 } }), { x, z } = TOWER;
    const city = cityCarpet(this.sky, skytreeCity({
      rot: 90, at: [x, z], center: [30, -230], y: -0.35, lite, haze: 5600, lod: [400, 800, 2300, 5300],
      river: [[-5500, -300], [-3200, -60], [-1600, 40], [-1000, -50], [-700, -68.5], [0, -68.5], [700, -68.5], [1100, -10], [1700, 300], [2600, 760], [4200, 1200], [6500, 1700], [11000, 2600]],
      zones: [E(-112, 150, -8, 146), E(-143, -105, -8, 92), E(76, 150, 140, 198), E(-690, 690, -150, 12), E(26, 236, -210, -146), E(-124, -72, -208, -146), E(x - 200, x + 254, z - 94, z + 112), E(39, 61, -452, -206), E(99, 113, -330, -206), E(-133, -115, -532, -146, 'plaza')],
      express: [[[-2600, 420], [-1700, 330], [-900, 260], [-420, 330], [200, 420], [900, 380], [1500, 640], [2600, 1300]], [[1500, 640], [1800, -500], [1500, -1500], [900, -2900]]],
    }));
    this.scene.add(city.group);
  }

  /** Cây anh đào ven sông, trong vườn, quanh tháp; hai hàng cây xa chạy dọc bờ sông. */
  private buildFlora(lite: boolean): TreeSpot[] {
    const near = new Flora((x, z) => this.lift(x, z)), far = new Flora(height), square = new Flora(height), r = rng(27);
    lampLitBlossom(near, '#ff9c86', 0.62); lampLitBlossom(near, '#ff9c92', 0.7, 1.7); lampLitBlossom(far, '#ff9c86', 0.34); lampLitBlossom(square, '#ff9fb4', 0.6);
    const row = parkTrees();
    const town: TreeSpot[] = [
      { x: 98.4, z: 54, s: 0.92 }, { x: 98.4, z: 101, s: 0.95 },
      // Trước Hōzōmon và trong sân chùa
      { x: -13.4, z: 74.6, s: 1.05 }, { x: -46, z: 45.4, s: 1.15 }, { x: -70, z: 44.6, s: 1.2 }, { x: -66.5, z: 86.5, s: 1.25 }, { x: -57, z: 88.4, s: 1.1 },
      // Vườn Denbōin
      { x: -6, z: 93, s: 1.35 }, { x: -12, z: 106, s: 1.2 }, { x: -10.8, z: 129, s: 1.4 }, { x: 4, z: 137, s: 1.25 }, { x: 38, z: 90, s: 1.3 }, { x: 45, z: 125.6, s: 1.3 }, { x: 38.6, z: 137.5, s: 1.35 }, { x: 28.8, z: 84.6, s: 1.0 },
      // Hai ngõ ra sông
      { x: 26.6, z: 31.6, s: 0.95 }, { x: -12, z: 31, s: 1.0 }, { x: -30, z: 34, s: 1.2 }, { x: -29.4, z: 46.5, s: 1.1 },
    ];
    near.sakura([...row, ...town]);
    near.weeping([{ x: 27.8, z: 128.6, s: 0.92 }, { x: 24, z: 88.4, s: 0.95 }, { ...SHIDARE, s: 1.05, y: 0.4 }]);
    near.pine([{ x: 2.4, z: 105.6, s: 0.75 }, { x: -6, z: 116, s: 1.0 }, { x: 35.5, z: 97, s: 1.05 }, { x: 41, z: 116, s: 0.95 }, { x: -12.6, z: 96.6, s: 1.1 }, { x: 8.4, z: 91, s: 0.8 }]);
    const bushes: TreeSpot[] = [];
    for (let i = 0; i < 74; i++) { const a = (i / 74) * 6.283 + r() * 0.05, q = 1.32 + r() * 0.22, px = POND.x + Math.cos(a) * POND.rx * q, pz = POND.z + Math.sin(a) * POND.rz * q; if (px < GARDEN.x0 + 1.4 || px > 42 || pz < GARDEN.z0 + 1.2 || pz > GARDEN.z1 - 1.2 || (Math.abs(px - CROSS.x) < 5 && pz < 96) || (pz > 126 && px > 8 && px < 26) || r() < 0.3) continue; bushes.push({ x: px, z: pz, s: 0.9 + r() * 0.7 }); }
    for (let x = -110; x < 72; x += 1.9) if (!(x > -30 && x < -8) && !(x > 10 && x < 30)) bushes.push({ x: x + r() * 0.6, z: 13.8 + r() * 0.3, s: 0.8 + r() * 0.4 });
    near.bushes(bushes);
    // Lùm cây che khu đất trống sau chùa
    const grove: TreeSpot[] = [], add = (x0: number, x1: number, z0: number, z1: number, n: number, gapM: number) => { for (let i = 0, m = 0; i < n * 12 && m < n; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (grove.some((s) => Math.hypot(s.x - x, s.z - z) < gapM)) continue; grove.push({ x, z, s: 1.1 + r() * 0.8, tint: r() < 0.4 ? '#f7c0d0' : undefined }); m++; } };
    add(-108, -52, 23, 41, 22, 4.4); add(-92, -58, 90, 122, 15, 4.6); add(-18, 66, 144.5, 150, 15, 4.8); add(-108, -20, 124, 149, 20, 5.6); add(118, 146, -4, 16, 9, 4.4);
    near.broadleaf(grove);
    for (const s of [...row, ...town]) this.addPost(s.x, s.z, 0.4 * s.s);
    for (const [x, z] of [[27.8, 128.6], [24, 88.4], [-6, 116], [35.5, 97], [41, 116], [-12.6, 96.6], [8.4, 91]]) this.addPost(x, z, 0.42);
    this.addPost(SHIDARE.x, SHIDARE.z, 2.1);
    lampLitTrunks(near.group); this.fine.add(near.group);
    // Hàng cây xa: hai bờ sông, thượng và hạ nguồn
    const dist: TreeSpot[] = [], step = lite ? 15 : 9.4;
    for (let x = -640; x < 640; x += step) {
      if (x < -132 || (x > 120 && x < 320) || x > 342) dist.push({ x: x + r() * 2, z: 2 + r() * 3, s: 1.3 + r() * 0.35 });
      if ((x < 28 && x > -114) || x < -136 || (x > 120 && x < 320) || x > 342) dist.push({ x: x + r() * 2, z: -137 - r() * 3, s: 1.3 + r() * 0.35 });
    }
    for (let z = -182; z > -446; z -= 11) for (const e of [-1, 1]) dist.push({ x: 50 + e * 9.6 + r(), z: z + r() * 2, s: 1.35 + r() * 0.3 });
    const east: TreeSpot[] = [40, 48, 57, 66, 74, 83, 92].map((x, i) => ({ x, z: -147.8 - (i % 2) * 0.6, s: 1.2 + (i % 3) * 0.1 }));
    const rows = distantSakura(dist, far.leafMaterial()); lampLitTrunks(rows); this.scene.add(rows); far.sakura(east); for (const s of east) this.addPost(s.x, s.z, 0.5);
    this.scene.add(far.group);
    this.above.add(distantSakura([...row, ...town], far.leafMaterial()));
    const around = [...this.tower.treeSpots.map((t) => ({ x: t.x + TOWER.x, z: t.z + TOWER.z, s: t.s })), ...plazaTrees()];
    square.sakura(around); for (const s of around) this.addPost(s.x, s.z, 0.42);
    const green: TreeSpot[] = []; for (let i = 0; i < 26; i++) green.push({ x: TOWER.x - 96 + i * 7.6, z: TOWER.z + 112 + r() * 5, s: 1.5 + r() * 0.7, tint: r() < 0.35 ? '#f7c0d0' : undefined });
    square.broadleaf(green); lampLitTrunks(square.group); this.square = square.group; this.plaza.add(square.group); this.above.add(distantSakura([...around, ...green], far.leafMaterial()));
    return [...row, ...town, ...east, ...dist, { x: 90, z: 70, s: 1.3 }, { x: 84, z: 90, s: 1.2 }, { ...SHIDARE, s: 1.5 }, { x: 27.8, z: 128.6, s: 1.3 }, { x: 24, z: 88.4, s: 1.1 }, { x: 14, z: 135, s: 1.2 }, { x: 4, z: 131, s: 1 }];
  }

  private buildGround(trees: TreeSpot[]) {
    const g = new Ground({ x0: -172, x1: 252, z0: -216, z1: 206 }), W = WALL.west, E = WALL.east, { x0, x1, z0, z1 } = GARDEN, stone = '#b9b1a2', warm = '#b8a08a', lawn = '#8fae62';
    // Bờ tây
    g.rect('block', -118, 158, W, 152, '#a39b8e'); g.rect('block', -150, -118, W, 98, '#a39b8e'); g.rect('block', 70, 158, 150, 204, '#a39b8e'); g.rect('grass', -108, -40, 90, 152, '#7f9a58'); g.rect('grass', -20, 68, 142, 152, '#7f9a58'); g.rect('grass', -110, -31, 21, 42, '#88a25c');
    g.rect('grass', -700, -152, W, 16, lawn); g.rect('grass', 158, 700, W, 16, lawn);
    g.rect('slab', 70, 100.9, 10, 118, '#d6cab4'); g.rect('slab', 70, 100, 60.4, 67.6, '#aea596'); g.rect('concrete', 78, 100, 60.1, 60.4, '#8f887c'); g.rect('concrete', 78, 100, 67.6, 67.9, '#8f887c'); g.rect('slab', 70, 78.2, 58, 70, '#a8a196'); g.rect('concrete', 100.6, 101, 10, 204, '#d5cfc2'); g.rect('concrete', 111, 111.4, 10, 204, '#d5cfc2'); g.rect('block', 111.4, 117, 10, 204, stone);
    g.rect('asphalt', ROAD_X[0], ROAD_X[1], 10, 204, '#5c5e64', -0.12);
    g.rect('slab', -28, 70, LANE.z - 4.5, LANE.z + 4.5, '#b7afa2'); g.rect('concrete', -28, 70, LANE.z - 0.24, LANE.z + 0.24, '#8f887c');
    g.rect('slab', -28, -12, 48, 80, '#b7afa2');
    g.rect('slab', CROSS.x - CROSS.half, CROSS.x + CROSS.half, 14, 82, '#b3aa9b'); g.rect('slab', -27.6, -13.4, 14, 54, '#b3aa9b');
    g.rect('gravel', -82, -28, 42, 92, '#cfc5b1'); g.rect('slab', -82, HOZO.x, 58.5, 69.5, '#bdb5a7'); g.rect('slab', -60, -52, 58, 70, '#a8a196');
    g.rect('brick', -112, 100.9, 14.8, 22, warm); g.rect('brick', -112, 100.9, 0.2, 7, '#c2a58f'); g.rect('grass', -118, 95, W, 0.2, lawn); g.rect('grass', -118, 95, 7, 14.8, lawn);
    for (const [a, b] of [[-29, -10], [12, 29], [70, 101]]) g.rect('brick', a, b, W, 14.8, '#c2a58f');
    g.rect('block', -152, -118, W, 22, '#9a958b');
    g.rect(null, x0, x1, z0, z1);
    g.rect(null, 95.6, 116.4, -5, 10);
    // Thềm sông hai bờ
    g.rect('concrete', -700, 700, RIVER.z1, W, '#b3ada0', TERRACE_Y); g.rect('concrete', -700, 700, E, RIVER.z0, '#b3ada0', TERRACE_Y);
    // Bờ đông
    g.rect('grass', -700, 700, -152, E, lawn); g.rect('block', 22, 240, -216, -150, '#a39b8e'); g.rect('block', -128, -68, -214, -150, '#a39b8e'); g.rect('brick', 34, 101, -149, E, warm); g.rect('slab', 41.6, 58.4, -216, -149, '#b3aa9b'); g.rect('grass', 36, 64, -460, -216, lawn); g.rect('block', 43, 57, -460, -216, '#b9ab9d');
    g.rect('block', 88, 124, -149, E, stone); g.rect('block', 96, 116, -336, -216, '#a39b8e'); g.rect('asphalt', ROAD_X[0], ROAD_X[1], -336, -146.8, '#5c5e64', -0.12); g.rect(null, 95.6, 116.4, -146.8, E);
    // Mặt cầu
    const deck = (a: number, b: number, k: 'slab' | 'asphalt', c: string, dy = 0) => g.patch({ x0: a, x1: b, z0: BRIDGE.z0, z1: BRIDGE.z1 }, b - a, (x, z) => height((a + b) / 2 + (x - (a + b) / 2) * 0.98, Math.min(BRIDGE.z1 - 0.01, Math.max(BRIDGE.z0 + 0.01, z))) + dy, () => [k, new THREE.Color(c)], 2.4);
    deck(BRIDGE.x - BRIDGE.half, ROAD_X[0], 'slab', '#b7ab9d', 0.012); deck(ROAD_X[1], BRIDGE.x + BRIDGE.half, 'slab', '#b7ab9d', 0.012); deck(ROAD_X[0], ROAD_X[1], 'asphalt', '#5c5e64', 0.012);
    // Vườn: rêu, lối sỏi vòng quanh hồ, lòng hồ
    const moss = new THREE.Color('#86a156'), moss2 = new THREE.Color('#9bb065'), mud = new THREE.Color('#5d5b46');
    g.patch({ x0, x1, z0, z1 }, 1.15, height, (x, z) => {
      const p = pondDist(x, z);
      if (p < 1.0) return ['gravel', mud];
return ['grass', moss.clone().lerp(moss2, noise2(x * 0.2, z * 0.2))];
    });
    const loop = (a: number, f: number): [number, number] => { const ux = Math.cos(a) * POND.rx, uz = Math.sin(a) * POND.rz, q = f / pondDist(POND.x + ux, POND.z + uz); return [POND.x + ux * q, POND.z + uz * q]; };
    g.ring(loop, 1.1, 1.24, 0.03, 'gravel', '#d3c8b1'); g.ring(loop, 1.24, 1.256, 0.05, 'concrete', '#8f8b80'); g.ring(loop, 1.084, 1.1, 0.05, 'concrete', '#8f8b80');
    g.mat('gravel', CROSS.x - 2.4, CROSS.x + 2.4, z0 - 0.2, 88.6, 0.034, '#d3c8b1'); g.mat('gravel', 41.5, 44, 100.6, 107.4, 0.034, '#d3c8b1');
    for (const t of trees) g.petals(t.x, t.z, 6.4 * t.s, 0.8);
    for (const x of BAYS) g.petals(x + 1, LANE.z + 3, 3.4, 0.2);
    for (const l of this.lamps.list) if (l.z > -220) g.glow(l, l.z < W && l.z > RIVER.z1 ? TERRACE_Y : Math.max(-0.2, onBridge(l.x, l.z) ? height(l.x, l.z) : 0));
    this.scene.add(g.build());

    const q = new Ground({ x0: TOWER.x - 90, x1: TOWER.x + 90, z0: TOWER.z - 60, z1: TOWER.z + 116 });
    q.rect('block', TOWER.x - 204, TOWER.x + 262, TOWER.z - 98, TOWER.z + 118, '#b0a99c', PLAZA_Y); q.rect('slab', TOWER.x - 70, TOWER.x + 70, TOWER.z + 40, TOWER.z + 112, '#c9c3b6', PLAZA_Y); for (const e of [-1, 1]) { const a = TOWER.x + e * 25, b = TOWER.x + e * 69; q.rect('grass', Math.min(a, b), Math.max(a, b), TOWER.z + 62, TOWER.z + 112, '#8fae62', PLAZA_Y); }
    for (let i = 0; i < 5; i++) q.rect('concrete', TOWER.x - 25, TOWER.x + 25, TOWER.z + 61.6 + i * 8.6, TOWER.z + 62.4 + i * 8.6, '#a79f92', PLAZA_Y);
    q.rect('brick', TOWER.x - 5, TOWER.x + 5, TOWER.z + 40, TOWER.z + 118, '#d8b8ac', PLAZA_Y);
    for (const t of plazaTrees()) q.petals(t.x, t.z, 6.4, 0.6);
    for (const l of this.lamps.list) if (l.z < -400) q.glow(l, PLAZA_Y);
    this.scene.add(q.build());
  }

  private buildWater() {
    const { reach } = RIVER, mid = (RIVER.z0 + RIVER.z1) / 2;
    const w = new Water(new THREE.PlaneGeometry(reach * 2, RIVER.z1 - RIVER.z0).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#3d6c78', alpha: 0.86, ripple: 0.42, mirror: 0.9, petals: 0.34, scale: 0.6, flow: [0.32, 0.03] });
    w.material.fragmentShader = riverShader(w.material.fragmentShader);
    w.position.set(0, WATER_Y, mid);
    this.scene.add(w);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(reach * 2, RIVER.z1 - RIVER.z0 + 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#3b4a4a' }));
    bed.position.set(0, WATER_Y - 1.4, mid); bed.layers.set(DETAIL_LAYER); this.scene.add(bed);
    // Hồ vườn: mặt gương lặng, chỉ soi bóng khi camera đứng trong vườn (lúc đó mặt sông thôi soi bóng)
    const shape = new THREE.Shape();
    for (let i = 0; i <= 90; i++) { const a = (i / 90) * Math.PI * 2, ux = Math.cos(a) * POND.rx, uz = Math.sin(a) * POND.rz, f = 1.03 / pondDist(POND.x + ux, POND.z + uz); if (i) shape.lineTo(ux * f, -uz * f); else shape.moveTo(ux * f, -uz * f); }
    const pond = new Water(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#2c4f48', alpha: 0.7, ripple: 0.1, mirror: 1, petals: 0.1, scale: 0.8, flow: [0.02, 0.015] });
    pond.material.fragmentShader = calmMirror(pond.material.fragmentShader);
    pond.position.set(POND.x, POND.y, POND.z);
    this.asakusa.add(pond);
    const inGarden = (c: THREE.Camera) => this.inGarden(c.position);
    const gateBy = (m: Water, on: (c: THREE.Camera) => boolean) => { const draw = m.onBeforeRender; m.onBeforeRender = (...a) => { if (on(a[2])) draw.apply(m, a); else m.material.uniforms.uHas.value = 0; }; };
    gateBy(pond, inGarden);
    gateBy(w, (c) => !inGarden(c) && c.position.y < 90 && c.position.z > -260);
  }

  /** Bốn chiếc yakatabune xuôi ngược; một chiếc đậu ở bến chờ khách. */
  private buildBoats(lite: boolean) {
    const names = ['花見丸', '川風', '夜桜'], made = names.map((n) => { const k = new StreetKit(), L = new Lamps(); yakatabune(k, L, n); const g = k.finish(); L.bake(g); return g; });
    const spots: [number, number, number, number][] = [[-52, -36, 1.8, 1], [-190, -104, -1.7, 2], [-330, -36, 1.8, 2], [90, -104, -1.7, 1], [228, -36, 1.8, 0], [330, -104, -1.7, 2]];
    for (const [x, z, v, i] of lite ? spots.slice(0, 3) : spots) { const g = made[i].clone(); this.scene.add(g); this.boats.push({ g, x, z, v }); }
    const ride = made[0]; ride.position.set(34, WATER_Y, -20.6); ride.rotation.y = Math.PI / 2; this.scene.add(ride); this.boats.push({ g: ride, x: 0, z: 0, v: 0, ride: true });
    const way = [[34, -20.6], [58, -23], [84, -29.5], [106, -31], [130, -34], [152, -46], [158, -64], [146, -79], [126, -73], [106, -68.6], [84, -70], [64, -82], [52, -100], [48, -112]].map(([x, z]) => new THREE.Vector3(x, WATER_Y, z));
    this.ride({ id: 'r-yakata', ja: '{屋形船|やかたぶね}に {乗|の}る', romaji: 'Yakatabune ni noru', vi: 'Đi thuyền sang bờ đông', object: ride, curve: new THREE.CatmullRomCurve3(way, false, 'centripetal'), seconds: 56, seat: BOAT_SEAT, end: { x: 52, z: -136, yaw: 0 }, dist: 6.5 }, 34, -14.6, 2.6);
  }

  /** Cành hoa và dây đèn vắt ngang phố Nakamise. */
  private garlands(k: StreetKit, papers: Paper[]) {
    for (let z = 22; z < 96; z += 9.2) { const x = 99.7; k.cyl('#5a3a34', 0.05, 0.065, 3.5, x, 0, z, 6); k.block(0.14, 0.14, x, z, 3); if (z < 90) { festoon(k, papers, [x, 3.4, z], [x, 3.4, z + 9.2], this.lite ? 3 : 5, 0.36); this.lamps.add(x, 2.8, z + 4.6, 7, 1.2, '#ff9d6e'); } }
    for (const z of [27.2, 45.6]) { festoon(k, papers, [79.2, 5.6, z], [99.7, 5.6, z], this.lite ? 5 : 9, 1.1, 1.15); for (const x of [79.2, 99.7]) { k.cyl('#5a3a34', 0.05, 0.08, 5.7, x, 0, z, 6); k.block(0.16, 0.16, x, z, 3); } this.lamps.add(89.4, 4.4, z, 13, 1.5, '#ff9d6e'); }
    BAYS.forEach((x, i) => { if (i % 2 === 0) festoon(k, papers, [x - LANE.bay / 2, 5.0, LANE.z - LANE.half - 0.2], [x - LANE.bay / 2, 5.0, LANE.z + LANE.half + 0.2], 5, 0.5, 0.9, ['#e0483a', '#ecd2b2']); });
  }

  // ——— Điểm tương tác ———
  private buildSpots() {
    this.stop(89.4, 96.4, 3);
    const T = this.decks[0], G = this.decks[1], sw = T.entries[2], nw = T.entries[3], foot = G.entries[0], tip = G.entries[1];
    this.gate({ id: 'g-tower', ja: '{塔|とう}まで {歩|ある}く', romaji: 'Tō made aruku', vi: 'Đi bộ tới chân tháp', to: { x: TOWER.x, z: TOWER.z + 98, yaw: 0 }, say: { ja: '{少|すこ}し {歩|ある}きます。', romaji: 'Sukoshi arukimasu.', vi: 'Đi bộ một đoạn ngắn.' }, seconds: 2.6 }, 50, -169.4);
    this.gate({ id: 'g-river', ja: '{川|かわ}へ {戻|もど}る', romaji: 'Kawa e modoru', vi: 'Quay lại bờ sông', to: { x: 50, z: -165, yaw: Math.PI }, say: { ja: '{川|かわ}へ {戻|もど}ります。', romaji: 'Kawa e modorimasu.', vi: 'Quay lại bờ sông.' }, seconds: 2.6 }, TOWER.x + 3.6, TOWER.z + 100.4);
    const up = { ja: '{上|うえ}へ まいります。', romaji: 'Ue e mairimasu.', vi: 'Thang máy đi lên.' }, down = { ja: '{下|した}へ まいります。', romaji: 'Shita e mairimasu.', vi: 'Thang máy đi xuống.' };
    this.gate({ id: 'g-up', ja: 'エレベーターに {乗|の}る', romaji: 'Erebētā ni noru', vi: 'Lên đài ngắm cảnh 350 m', to: sw, say: up, seconds: 4 }, TOWER.x, TOWER.z + 20.6, 3);
    this.gate({ id: 'g-down', ja: '{下|した}へ {行|い}く', romaji: 'Shita e iku', vi: 'Xuống mặt đất', to: { x: TOWER.x, z: TOWER.z + 24, yaw: Math.PI }, say: down, seconds: 4 }, sw.x, sw.z, 2, 1);
    this.gate({ id: 'g-kairo', ja: '{天望回廊|てんぼうかいろう}へ', romaji: 'Tenbō Kairō e', vi: 'Lên hành lang kính 450 m', to: foot, say: up, seconds: 3.4 }, nw.x, nw.z, 2, 1);
    this.gate({ id: 'g-deck', ja: '{下|した}の {階|かい}へ', romaji: 'Shita no kai e', vi: 'Xuống đài 350 m', to: nw, say: down, seconds: 3.4 }, tip.x, tip.z, 2, 2);
    this.gate({ id: 'g-deck2', ja: '{下|した}の {階|かい}へ', romaji: 'Shita no kai e', vi: 'Xuống đài 350 m', to: nw, say: down, seconds: 3.4 }, foot.x, foot.z, 2, 2);

    this.view({ id: 'v-raimon', ja: '{雷門|かみなりもん}の {大提灯|おおぢょうちん}', romaji: 'Kaminarimon no ōjōchin', vi: 'Dưới chiếc đèn lồng khổng lồ', x: 81.4, z: 64, from: [80.4, 1.5, 64.7], to: [79.2, 1.45, 64.2], at: [72, 4.5, 63.7], atTo: [71, 4.7, 63.8], fov: 64, best: 3, shadow: 40 });
    this.view({ id: 'v-sakasa', ja: '{池|いけ}の {逆|さか}さスカイツリー', romaji: 'Ike no sakasa Sukaitsurī', vi: 'Tháp lộn ngược trong hồ', x: 21, z: 128.2, from: [23, 1.25, 128.4], to: [21.6, 1.15, 127.6], at: [6, 9.9, 84], fov: 72, best: 0, shadow: 60 });
    this.view({ id: 'v-tunnel', ja: '{桜|さくら}と {屋形船|やかたぶね}', romaji: 'Sakura to yakatabune', vi: 'Đường hoa bên sông và thuyền đèn', x: -76, z: 1.4, from: [-78.4, 1.75, 2.2], to: [-76.2, 1.65, 1.3], at: [-46.9, 19.6, -37.2], atTo: [-44.7, 19, -38.1], fov: 70, best: 3, shadow: 60 });
    this.view({ id: 'v-azuma', ja: '{赤|あか}い {橋|はし}と {白|しろ}い {塔|とう}', romaji: 'Akai hashi to shiroi tō', vi: 'Cầu đỏ, ngọn lửa vàng và tháp trắng', x: 78.4, z: -1.6, from: [77.2, 2, 1.4], to: [79.6, 1.9, 0.4], at: [88.4, 20.4, -47.2], atTo: [91, 20.2, -48], fov: 64, best: 2, shadow: 60 });
    this.view({ id: 'v-foot', ja: '{塔|とう}の {足|あし}もと', romaji: 'Tō no ashimoto', vi: 'Ngước nhìn từ chân tháp', x: TOWER.x + 14, z: TOWER.z + 48, from: [TOWER.x + 15, 1.7, TOWER.z + 60], to: [TOWER.x + 11, 1.6, TOWER.z + 55], at: [TOWER.x + 1, 56, TOWER.z + 10], fov: 80, best: 3, shadow: 80 });
    const w = T.spot(256, 21.4), eye = T.at(257.1, 23.3, 2), eye2 = T.at(258, 23.4, 1.95), far = (b: number): [number, number, number] => { const p = T.at(b, 400); return [p[0], eye[1] - 158, p[2]]; };
    this.view({ id: 'v-fuji', ja: '{東京|とうきょう}と {富士山|ふじさん}', romaji: 'Tōkyō to Fujisan', vi: 'Thành phố, dòng sông và núi Phú Sĩ', x: w.x, z: w.z, level: 1, from: eye, to: eye2, at: far(255), atTo: far(258), fov: 63, best: 2 });

    this.word('chizu', 82.4, 96.2, 2.3, 2.2); this.word('kaminari', 79.6, 68.2, 2.6, 2.4); this.word('kaze', 79.6, 59.8, 2.6, 2.4);
    this.word('mise', 8.3, 66.9, 2.4, 2.6); this.word('okashi', 40.2, 61.1, 1.7, 2.0); this.word('hanami', 50.2, 9.4, 1.3, 2.8);
    this.word('kawa', -19, -3.6, 1.5, 2.8); this.word('yakatabune', 28.4, -14.8, 2.2, 2.4); this.word('hikari', 98.6, -40, 2.4, 2.8);
    this.word('shashin', TOWER.x - 14.4, TOWER.z + 78.4, 2.4, 2.8); this.word('ue', TOWER.x + 5.4, TOWER.z + 22.6, 2.4, 2.2);
    const shita = T.spot(270, 17.4), machi = T.spot(296, 21.6), saka = G.spot(20, 19.2);
    this.word('shita', shita.x, shita.z, 0.6, 2.4, 1); this.word('machi', machi.x, machi.z, 1.7, 2.6, 1); this.word('saka', saka.x, saka.z, 1.6, 2.8, 2);

    this.intro = [
      { from: [-72, 40, 172], at: [10, 60, -200], fov: 58 }, { from: [6, 22, 122], at: [22, 74, -200], fov: 58 }, { from: [30, 9.5, 58], at: [74, 14, -60], fov: 56 },
      { from: [84, 7, 30], at: [40, 90, -200], fov: 60 }, { from: [98, 3.4, 100], at: [80, 9, 52], fov: 56 },
    ];
  }

  update(dt: number, player: THREE.Vector3, focus: THREE.Vector3 = player, eye: THREE.Vector3 = player) { this.eye.copy(eye); super.update(dt, player, focus, eye); }

  protected tick(dt: number, t: number, player: THREE.Vector3) {
    const e = this.eye, high = e.y > 200, west = e.z > -330;
    this.asakusa.visible = west || high; this.fine.visible = west && !high; this.above.visible = high; if (this.square) this.square.visible = !high;
    const garden = this.inGarden(e); this.across.visible = !garden; this.stalls.visible = !garden && !(e.y < 8 && ((e.z < 40 && e.x < -45) || (e.x > 78 && e.z > 76))); this.yard.visible = !(e.y < 8 && e.x > 76); this.plaza.visible = !west || high;
    this.people.group.visible = west && !high; this.visitors.group.visible = !west && !high;
    if (high) { this.decks[0].group.visible = this.level === 1 || (e.y > 330 && e.y < 365); this.decks[1].group.visible = this.level === 2 || (e.y > 436 && e.y < 460); }
    // Trong đài 350 m chỉ thấy thân tháp qua ô sàn kính: dùng bản gọn
    const lod = this.tower.group.children.find((c): c is THREE.LOD => c instanceof THREE.LOD);
    if (lod) lod.levels[1].distance = e.y > 340 && e.y < 362 && Math.hypot(e.x - TOWER.x, e.z - TOWER.z) < 26 ? 200 : this.lite ? 420 : 606;
    this.guests.group.visible = this.decks[0].group.visible;
    if (this.guests.group.visible) this.guests.update(dt, this.level === 1 ? player : undefined);
    this.clock += dt * this.sky.colors.night.value;
    this.tower.scheme = SKYTREE_SCHEMES[(Math.floor(this.clock / SCHEME_SECONDS) + 3) % 4];
    this.tower.update(dt, t);
    this.rail.update(dt); this.tower.glowColor(this.rail.tint).multiplyScalar(0.55);
    if (this.people.group.visible) this.people.update(dt, player);
    if (this.visitors.group.visible) this.visitors.update(dt, player);
    this.traffic.update(dt, this.level ? undefined : player);
    for (const [i, b] of this.boats.entries()) {
      if (b.ride) { b.g.rotation.z = Math.sin(t * 0.9) * 0.012; continue; }
      b.x += b.v * dt; if (Math.abs(b.x) > 420) b.x = -Math.sign(b.v) * 420;
      b.g.position.set(b.x, WATER_Y + Math.sin(t * 0.8 + i * 2) * 0.05, b.z + Math.sin(b.x * 0.02 + i) * 1.6);
      b.g.rotation.set(0, (b.v > 0 ? 1 : -1) * Math.PI / 2 - Math.cos(b.x * 0.02 + i) * 0.03 * Math.sign(b.v), Math.sin(t * 0.9 + i) * 0.014);
    }
  }
}
