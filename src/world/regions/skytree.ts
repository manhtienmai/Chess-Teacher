import * as THREE from 'three';
import type { Look } from '../../characters/avatar';
import { clamp, noise2, rng } from '../../core/math';
import { DETAIL_LAYER, quality } from '../../render/quality';
import { Water, noMirror } from '../../render/water';
import { CITY_SKY, StreetKit, cityCarpet, farModel, skytreeCity } from '../city';
import { Crowd } from '../crowd';
import { Kit, glowMaterial } from '../kit';
import { pagodaFar } from '../landmarks/pagoda';
import { SKYTREE_SCHEMES, SKY_MARKS, Skytree, galleriaInterior, temboInterior, type RingDeck } from '../landmarks/skytree';
import { Flora, type TreeSpot } from '../nature';
import { Region, type Cue, type NpcPlace, type V3, type Viewpoint } from '../region';
import { Smoke, type Floor } from '../temple-kit';
import { Traffic } from '../traffic';
import { BAYS, buildAvenue, buildGarden, buildGate, buildHouses, buildNakamise, buildTemple } from './skytree-asakusa';
import { BOAT_CABIN, BOAT_SEAT, yakatabune } from './skytree-boat';
import { Ground, Lamps, lampLitBlossom, lampLitTrunks } from './skytree-ground';
import { FUJI, paintHorizon } from './skytree-horizon';
import { REDS, festoon, paperLanterns, type Paper } from './skytree-lanterns';
import { BASIN, BASIN_Y, BRIDGE, CROSS, GARDEN, HALL, HOZO, KAMI, LANE, PAGODA, PIER_STEPS, PLAZA_Y, POND, RIVER, ROAD_X, SAKASA, SHIDARE, TERRACE_Y, TOWER, WALL, WATER_Y, areaAt, deckY, height, keepIn, onBridge, pondDist } from './skytree-layout';
import { COURT_STANDERS, COURT_WALKS, DECK_GUESTS, PARK_STANDERS, PARK_WALKS, PLAZA_STANDERS, PLAZA_WALKS, STANDERS, WALKS, gulls } from './skytree-life';
import { buildPlaza, plazaTrees, promenadeTrees } from './skytree-plaza';
import { buildBridge, buildEastBank, buildPark, buildPier, buildRailway, farShore, parkTrees, pondShader, riverShader, type Railway } from './skytree-river';
import { SUBWAY_WELL, resetShops } from './skytree-shops';
import { Swap, carve, farSakura, noShadow, plant, shadowOnly, stageMirror, thinShadow } from './skytree-stage';
import { heroBough } from './skytree-trees';

const LOOKS: Record<string, Look> = {
  sendo: { skin: '#dba67e', hair: 'short', hairColor: '#4a4644', outfit: 'hakama', color: '#26407a', accent: '#1f2740', hat: 'hachimaki', scale: 1.08 },
  fumi: { skin: '#f3cfae', hair: 'bun', hairColor: '#5a4a48', outfit: 'yukata', color: '#c8506a', accent: '#f2dfb8', apron: '#fbf4e6' },
};
/** Mỗi kiểu đèn tháp giữ khoảng một phút rưỡi rồi đổi. */
const SCHEME_SECONDS = 95;
/** Tháp dùng bản gọn từ khoảng cách này (m): bên bờ tây hai bản trông như nhau mà nhẹ hơn 150 nghìn tam giác. */
const TOWER_SWAP = 480;
/** Đường thuyền: từ bến tây chui nhịp thứ nhất, vòng lại qua nhịp giữa rồi quay mũi thẳng về phía tháp. */
const SAIL: [number, number][] = [[34, -20.6], [58, -23], [84, -28.5], [106, -30.9], [130, -34], [150, -44], [157, -58], [149, -68], [130, -71], [106, -68.5], [87, -66], [70, -70], [58, -82], [51.6, -97], [48.4, -111]];
/** Chỗ đặt chân khi thuyền cập bờ đông: đầu phố nhỏ, tháp hiện ra giữa hai dãy nhà. */
const EAST_PIER = { x: 51.6, z: -141.6, yaw: 0.05, pitch: -0.24 };
/** Phần đường đã đi khi mũi thuyền vừa ra khỏi gầm cầu lần thứ hai. */
const SAIL_OUT = 0.66;
/** Hoàng hôn nhìn từ đài cao: mặt trời hạ thấp ngay bên phải núi Phú Sĩ. */
const DUSK = 2, LOW_SUN: [number, number, number] = [0.15, 0.115, 0.98];

/** Điểm nhìn cách `from` 200 m theo phương vị (độ, 0 là -Z, dương về +X) và độ ngẩng (độ). */
const aim = (from: V3, bearing: number, pitch: number): V3 => { const b = THREE.MathUtils.degToRad(bearing), p = THREE.MathUtils.degToRad(pitch); return [from[0] + 200 * Math.sin(b) * Math.cos(p), from[1] + 200 * Math.sin(p), from[2] - 200 * Math.cos(b) * Math.cos(p)]; };

/** Màn hình dọc (điện thoại cầm đứng). */
const upright = () => innerWidth < innerHeight;
/** Hai hướng nhìn cho một điểm ngắm, đọc lại mỗi khung hình nên xoay máy là đổi theo. `wide`, `tall`: hướng nhìn từ một vị trí camera. */
const framed = (v: Omit<Viewpoint, 'at' | 'atTo'> & { to: V3 }, wide: (p: V3) => V3, tall: (p: V3) => V3): Viewpoint => Object.defineProperties({ ...v } as Viewpoint, { at: { get: () => (upright() ? tall : wide)(v.from) }, atTo: { get: () => (upright() ? tall : wide)(v.to) } });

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
  /** Cây hai bản (kỹ khi ở gần, gọn khi ở xa và trong ảnh soi nước), chia theo khu: phố chùa, hai bờ sông, chân tháp. Đèn lồng giấy cũng vậy. */
  private readonly trees: { town: Swap; bank: Swap; foot: Swap };
  private lanterns!: Swap;
  /** Hàng cây xa hai bên sông, chỉ có bản gọn. */
  private rows!: THREE.Group;
  private readonly cityNear: THREE.Object3D[] = [];
  /** Hàng hoá trên quầy, đồ trong vườn, cầu và bờ đông: tắt khi đứng ở chỗ chắc chắn bị nhà che khuất. */
  private readonly stalls: THREE.Object3D;
  private readonly yard: THREE.Object3D;
  private readonly lane: THREE.Object3D;
  /** Các khối phố khác, bật tắt riêng trong ảnh soi nước và khi bị che. */
  private readonly blocks: Record<'ave' | 'gate' | 'houses' | 'park', THREE.Object3D>;
  private readonly across = new THREE.Group();
  /** Đám đông chia theo khu, khu nào khuất thì nghỉ. (x, z), r: tâm và bán kính của khu. */
  private readonly people: { crowd: Crowd; x: number; z: number; r: number }[] = [];
  private readonly visitors: Crowd;
  private readonly guests: Crowd;
  private readonly traffic: Traffic;
  private readonly rail: Railway;
  private readonly boats: { g: THREE.Group; z: number; v: number; x: number }[] = [];
  /** Chiếc thuyền thả neo trước điểm ngắm bờ bắc, chỉ đong đưa quanh chỗ đậu. */
  private moored!: THREE.Group;
  /** Bóng tháp vẽ sẵn trên hồ vườn, thay cho ảnh soi thật khi đồ hoạ ở mức Nhẹ. */
  private painted!: THREE.Group;
  /** Khối chặn camera dưới ba lồng đèn khổng lồ (tâm x, bán kính, độ cao đáy) và dưới mái bạt Nakamise. */
  private readonly hung: { v: { y0: number }; x: number; r: number; y: number }[] = [];
  private readonly awnings: { y0: number }[] = [];
  /** Chuyến thuyền: đã đi được bao nhiêu phần đường (null khi thuyền đậu ở bến). */
  private sail: number | null = null;
  private readonly wake: THREE.Vector3[] = [];
  private readonly lightMaps: Ground[] = [];
  private readonly duskDir = [0.12, 0.27, 0.95] as [number, number, number];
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
    // Vừa ra khỏi ga: màn hình ngang đứng gần cổng, màn hình dọc lùi về cửa ga để cổng và tháp cùng lọt khung
    this.spawn = upright() ? { x: 93.2, z: 97, yaw: 0.3, pitch: -0.32 } : { x: 92.6, z: 83.5, yaw: 0.22, pitch: -0.18 };
    resetShops();
    this.arrival = 3;
    this.limits = { x0: -120, x1: 104, z0: -560, z1: 144 };
    this.ambience = { wind: 0.5, water: 0.7, city: 0.7, birds: 0.3 };
    S.add(this.asakusa, this.plaza); this.asakusa.add(this.fine);
    const reach = lite ? 30 : 58; this.trees = { town: new Swap(reach), bank: new Swap(reach), foot: new Swap(reach) };
    for (const t of Object.values(this.trees)) S.add(t.group);

    // ——— Tháp, thành phố ———
    this.tower = new Skytree(this.sky, { detail: 'near', scheme: 'sakura', swap: lite ? 330 : TOWER_SWAP, bollard: (x, z) => !(x < -28 && z > 33) && !(x > 26 && z > 32) });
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
    buildPlaza(square, L, papers, lite);
    this.garlands(lane, papers);
    for (const z of [BRIDGE.z0 + 0.6, BRIDGE.z1 - 0.6]) this.addPost(BRIDGE.x - BRIDGE.half - 0.2, z, 0.9); // hai trụ đá đầu cầu phía lối đi bộ
    // Camera chui dưới ba lồng đèn khổng lồ (Kaminarimon, Hōzōmon, hiên chánh điện) và dưới mái bạt hai dãy Nakamise
    for (const [x, q, y, y1] of [[KAMI.x, 1.65, 2.35, 6.4], [HOZO.x + 1.72, 1.35, 2.4, 6.3], [HALL.x + 17.4, 1.3, 4.35, 7.9]]) this.hung.push({ v: this.veil(x - q, x + q, y, y1, LANE.z - q, LANE.z + q), x, r: q, y });
    for (const [a, b] of LANE.runs) for (const s of [-1, 1]) { const z = LANE.z + s * (LANE.half - 0.5); this.awnings.push(this.veil(a, b, 1.8, 2.65, z - 0.55, z + 0.55)); }
    // Đèn có sẵn trong các món đồ cũng góp sáng cho mặt đất và vật quanh đó
    for (const k of [ave, gate, temple, garden, houses, park, east]) for (const l of k.lamps) L.add(l.p.x, l.p.y, l.p.z, Math.min(7, 2.4 + l.r * 1.1), k === temple || k === gate ? 0.5 : 0.9);
    const high: Kit['lamps'] = []; // đèn treo cao quá đầu: chỉ lấy quầng sáng, không bắt camera lách qua
    const put = (k: Kit, name: string) => { for (let i = k.lamps.length; i--;) if (k.lamps[i].p.y > 3.6) high.push(...k.lamps.splice(i, 1)); const g = this.addKit(k); g.name = name; L.bake(g); g.traverse((o) => { if ((o as THREE.Mesh).material === glowMaterial) o.castShadow = false; }); return carve(g, lite ? 70 : 44); };
    this.stalls = noShadow(noMirror(put(goods, 'goods'))); this.yard = put(garden, 'garden'); this.fine.add(this.stalls, this.yard);
    this.lane = noMirror(put(lane, 'lane'));
    this.blocks = { ave: put(ave, 'ave'), gate: put(gate, 'gate'), houses: put(houses, 'houses'), park: put(park, 'park') };
    this.asakusa.add(this.lane, put(temple, 'temple'), ...Object.values(this.blocks));
    this.across.add(put(bridge, 'bridge'), put(east, 'east')); S.add(this.across); this.plaza.add(put(square, 'square'));
    this.glows(high);
    // Tháp năm tầng: bản kỹ không đổ bóng, bóng do bản gọn vô hình đảm nhận
    L.bake(parts.pagoda); this.asakusa.add(noShadow(parts.pagoda));
    const shade = new Kit(); shade.at(PAGODA.x, 0, PAGODA.z, 0, () => pagodaFar(shade), PAGODA.s); this.asakusa.add(shadowOnly(shade.finish()));
    this.fine.add(new Smoke([parts.smoke], this.sky.uniforms(), { wind: [0.3, 0.12] }).mesh);
    this.across.add(this.rail.group);
    this.lanterns = paperLanterns(papers); S.add(this.lanterns.group);
    S.add(farModel(this.sky, farShore, 4000));
    this.asakusa.add(this.glows(L.halos, '#ff9e52', 0.55));

    // ——— Cây, mặt đất, nước ———
    const trees = this.buildFlora(lite);
    this.buildGround(trees);
    this.buildBoats(lite);
    this.buildWater(parts.pagoda);
    if (!lite) S.add(gulls(this.sky, 16));

    // ——— Người và xe ———
    const h = (x: number, z: number) => this.lift(x, z);
    for (const [walks, standers, x, z, r, seed] of [[WALKS, STANDERS, 55, 62, 78, 5], [PARK_WALKS, PARK_STANDERS, 0, -8, 105, 6], [COURT_WALKS, COURT_STANDERS, -58, 64, 74, 7]] as const) {
      const crowd = new Crowd({ walks: [...walks], standers: [...standers], height: h, seed, lite, yukata: 0.3, umbrella: 0.05 });
      crowd.block(this); this.asakusa.add(noMirror(crowd.group)); this.people.push({ crowd, x, z, r });
    }
    this.visitors = new Crowd({ walks: PLAZA_WALKS, standers: PLAZA_STANDERS, height: h, seed: 9, lite, yukata: 0.12, umbrella: 0.04 });
    this.visitors.block(this); this.plaza.add(noMirror(this.visitors.group));
    const mid = (ROAD_X[0] + ROAD_X[1]) / 2;
    this.traffic = new Traffic([
      { pts: [[mid - 2.5, 176], [mid - 2.5, 60], [mid - 2.5, -70], [mid - 2.5, -326]], closed: false, count: 11, speed: 9, round: 0.1 },
      { pts: [[mid + 2.5, -326], [mid + 2.5, -70], [mid + 2.5, 60], [mid + 2.5, 176]], closed: false, count: 11, speed: 9, round: 0.1 },
    ], { height: h, seed: 4, lite });
    S.add(noMirror(this.traffic.group));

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
  /** Khi ngồi thuyền, nền của camera là mặt nước: không tính mặt cầu và bờ phía trên đầu. */
  ground(x: number, z: number) { return this.sail !== null ? WATER_Y + 0.1 : this.decks?.[this.level - 1]?.floorAt(x, z) ?? this.lift(x, z); }
  area(x: number, z: number) { return areaAt(x, z, this.level); }
  cameraMax() { return this.level ? 4.6 : 14; }
  cameraRoom(o: THREE.Vector3, d: THREE.Vector3, want: number) { this.easeVeils(o, d, want); return this.decks[this.level - 1]?.cameraRoom(o, d, want) ?? this.boatRoom(o, d, want) ?? super.cameraRoom(o, d, want); }
  /** Camera mới chớm vào rìa đèn lồng hay mái bạt thì nới đáy khối chặn lên, để nó hạ xuống và nâng lên từ từ chứ không giật. */
  private easeVeils(o: THREE.Vector3, d: THREE.Vector3, want: number) {
    const x = o.x + d.x * want, z = o.z + d.z * want, flat = Math.hypot(d.x, d.z) || 1, deep = clamp((Math.max(Math.abs(o.z - LANE.z), Math.abs(z - LANE.z)) - LANE.half + 1.35) / 0.45, 0, 1);
    for (const v of this.awnings) v.y0 = 3.2 - 1.4 * deep;
    for (const h of this.hung) h.v.y0 = h.y + 1.6 * clamp((((h.x - x) * d.x + (LANE.z - z) * d.z) / flat - h.r * 0.65) / (h.r * 0.35 + 0.3), 0, 1);
  }
  /** Khi đi thuyền: camera dừng trước vách khoang, dưới vòm cầu và trước tường kè thay vì chui vào trong. */
  private boatRoom(o: THREE.Vector3, d: THREE.Vector3, want: number): number | null {
    const b = this.sail === null ? null : this.rides.get('r-yakata')?.object;
    if (!b) return null;
    const c = BOAT_CABIN, p = new THREE.Vector3(), n = 28;
    // Hạ thấp camera và ngước điểm nhìn lên (càng lùi xa càng ngước nhiều), để đài tháp và bóng tháp cùng lọt vào khung
    d.y -= 0.16;
    const from = o.clone(), tilt = (room: number) => { o.y += Math.max(0, room - 1.6) * 0.25; return room; };
    for (let i = 1; i <= n; i++) {
      p.copy(from).addScaledVector(d, (want * i) / n);
      const arch = Math.abs(p.x - BRIDGE.x) < BRIDGE.half + 0.8 && p.y > deckY(p.z) - 2, kerb = p.z > RIVER.z1 - 0.5 || p.z < RIVER.z0 + 0.5;
      b.worldToLocal(p);
      if (arch || (kerb && i > 6) || (Math.abs(p.x) < c.x && p.y < c.y && p.z > c.z0 && p.z < c.z1)) return tilt(Math.max(0.7, (want * (i - 1)) / n));
    }
    return tilt(want);
  }
  surface(x: number, z: number) { return this.level === 0 && z < -11 && z > -18 && x < 60 ? 'wood' as const : 'stone' as const; }
  petalRain() { return this.level || this.eye.y > 120 ? 0 : 1; }
  onLevel(l: number) {
    // Rời thuyền: hết đi thuyền ngay, để chỗ đặt chân được tính theo mặt bờ chứ không theo mặt nước
    if (this.sail !== null) { this.sail = null; this.rides.get('r-yakata')!.end = { ...EAST_PIER }; }
    this.decks?.forEach((d, i) => { d.group.visible = l === i + 1; }); this.sky.moods[DUSK].dir = l ? LOW_SUN : this.duskDir;
  }
  protected confine(from: { x: number; z: number }, to: { x: number; z: number }) {
    if (this.level) { this.decks[this.level - 1]?.confine(to); return; }
    keepIn(from, to);
  }
  inspect(id: string): Cue | null { return id === 'yakatabune' ? 'horn' : id === 'hikari' ? 'chime' : id === 'inoru' ? 'bell' : null; }
  dispose() { this.lightMaps.forEach((g) => g.dispose()); super.dispose(); }

  private inGarden(p: THREE.Vector3) { return p.y < 5 && p.x > GARDEN.x0 - 2 && p.x < GARDEN.x1 + 2 && p.z > GARDEN.z0 + 2 && p.z < GARDEN.z1 + 4; }

  private buildCity(lite: boolean) {
    const E = (x0: number, x1: number, z0: number, z1: number, kind: 'empty' | 'plaza' = 'empty') => ({ kind, shape: { x0, x1, z0, z1 } }), { x, z } = TOWER;
    const city = cityCarpet(this.sky, skytreeCity({
      rot: 90, at: [x, z], center: [30, -230], y: -0.35, lite, haze: 5600, lod: [400, 800, 2300, 5300],
      river: [[-5500, -300], [-3200, -60], [-1600, 40], [-1000, -50], [-700, -68.5], [0, -68.5], [700, -68.5], [1100, -10], [1700, 300], [2600, 760], [4200, 1200], [6500, 1700], [11000, 2600]],
      zones: [E(-112, 150, -8, 146), E(-143, -105, -8, 92), E(76, 150, 140, 198), E(-690, 690, -150, 12), E(26, 236, -212, -146), E(-124, -72, -208, -146), E(x - 200, x + 254, z - 94, z + 112), E(5, 61, -452, -206), E(8, 32, -212, -146), E(99, 113, -330, -206), E(-133, -115, -532, -146, 'plaza')],
      rim: { hills: [128, 246], fuji: { bearing: FUJI.bearing - 90, deg: FUJI.deg } },
      express: [[[-2600, 420], [-1700, 330], [-900, 260], [-420, 330], [200, 420], [900, 380], [1500, 640], [2600, 1300]], [[1500, 640], [1800, -500], [1500, -1500], [900, -2900]]],
    }));
    paintHorizon(city.group, FUJI.bearing - 90);
    // Ảnh soi nước chỉ cần dãy nhà gần sông
    city.group.traverse((o) => { if (/^city-(far|trees|houses|rim)/.test(o.name)) o.layers.set(DETAIL_LAYER); if (o.name === 'city-near') this.cityNear.push(o); });
    this.scene.add(city.group);
  }

  /** Cây anh đào ven sông, trong vườn, quanh tháp; hàng cây xa chạy dọc hai bờ sông. */
  private buildFlora(lite: boolean): TreeSpot[] {
    const near = new Flora((x, z) => this.lift(x, z)), wild = new Flora(height), far = new Flora(height), r = rng(27);
    lampLitBlossom(near, '#ff9c86', 0.62); lampLitBlossom(near, '#ff9c92', 0.7, 1.7); lampLitBlossom(wild, '#ff9c86', 0.3); lampLitBlossom(far, '#ff9c86', 0.34);
    const row = parkTrees();
    const town: TreeSpot[] = [
      { x: 98.4, z: 77.2, s: 0.95 }, { x: 98.4, z: 101, s: 0.95 },
      // Trước Hōzōmon và trong sân chùa
      { x: -13.4, z: 74.6, s: 1.05 }, { x: -46, z: 45.4, s: 1.15 }, { x: -73.6, z: 44.6, s: 1.2 }, { x: -66.5, z: 86.5, s: 1.25 }, { x: -57, z: 88.4, s: 1.1 },
      // Vườn Denbōin
      { x: -6, z: 93, s: 1.35 }, { x: -12, z: 106, s: 1.2 }, { x: -10.8, z: 129, s: 1.4 }, { x: 4, z: 137, s: 1.25 }, { x: 38, z: 90, s: 1.3 }, { x: 45, z: 125.6, s: 1.3 }, { x: 38.6, z: 137.5, s: 1.35 }, { x: 28.8, z: 84.6, s: 1.0 },
      // Hai ngõ ra sông
      { x: 26.6, z: 31.6, s: 0.95 }, { x: -12, z: 31, s: 1.0 }, { x: -30, z: 34, s: 1.2 }, { x: -29.4, z: 46.5, s: 1.1 },
    ];
    const east: TreeSpot[] = [37.6, 65, 73, 82, 91].map((x, i) => ({ x, z: -147.8 - (i % 2) * 0.6, s: 1.2 + (i % 3) * 0.1 })).concat([123, 131.6, 140.4, 149.4, 157].map((x, i) => ({ x, z: -151.6 - (i % 2) * 2, s: 1.2 + (i % 3) * 0.12 }))), around = [...this.tower.treeSpots.map((t) => ({ x: t.x + TOWER.x, z: t.z + TOWER.z, s: t.s })), ...plazaTrees()];
    for (const [spots, swap] of [[town, this.trees.town], [[...row, ...east], this.trees.bank], [around, this.trees.foot]] as const) plant(near, swap, (f) => near.sakura([...spots], { far: f }));
    near.weeping([{ x: 27.8, z: 128.6, s: 0.92 }, { x: 24, z: 88.4, s: 0.95 }, { ...SHIDARE, s: 1.05, y: 0.4 }]);
    for (const s of [...row, ...town, ...east, ...around]) this.addPost(s.x, s.z, 0.4 * s.s);

    // Vườn thông, bụi cây, và rừng nhỏ sau chùa: anh đào xen tuyết tùng, chừa hai khe nhìn thẳng tới tháp
    wild.pine([{ x: 2.4, z: 105.6, s: 0.75 }, { x: -6, z: 116, s: 1.0 }, { x: 35.5, z: 97, s: 1.05 }, { x: 41, z: 116, s: 0.95 }, { x: -12.6, z: 96.6, s: 1.1 }, { x: 8.4, z: 91, s: 0.8 }]);
    const bushes: TreeSpot[] = [];
    for (let i = 0; i < 74; i++) { const a = (i / 74) * 6.283 + r() * 0.05, q = 1.32 + r() * 0.22, px = POND.x + Math.cos(a) * POND.rx * q, pz = POND.z + Math.sin(a) * POND.rz * q; if (px < GARDEN.x0 + 1.4 || px > 42 || pz < GARDEN.z0 + 1.2 || pz > GARDEN.z1 - 1.2 || (Math.abs(px - CROSS.x) < 5 && pz < 96) || (pz > 126 && px > 8 && px < 26) || r() < 0.3) continue; bushes.push({ x: px, z: pz, s: 0.9 + r() * 0.7 }); }
    for (let x = -110; x < 72; x += 1.9) if (!(x > -30 && x < -8) && !(x > 10 && x < 30)) bushes.push({ x: x + r() * 0.6, z: 13.8 + r() * 0.3, s: 0.8 + r() * 0.4 });
    wild.bushes(bushes);
    const grove: TreeSpot[] = [], sight = (x: number, z: number) => [[-65, 64], [-84, 50]].some(([ex, ez]) => Math.abs(x - (ex + ((ez - z) / (ez - TOWER.z)) * (TOWER.x - ex))) < 8);
    const add = (x0: number, x1: number, z0: number, z1: number, n: number, gapM: number) => { for (let i = 0, m = 0; i < n * 12 && m < n; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (sight(x, z) || grove.some((s) => Math.hypot(s.x - x, s.z - z) < gapM)) continue; grove.push({ x, z, s: 1.1 + r() * 0.5 }); m++; } };
    add(-108, -52, 23, 41, 16, 5.2); add(-92, -58, 90, 122, 14, 5); add(-18, 66, 144.5, 150, 14, 5.4); add(-108, -20, 124, 149, 18, 6); add(118, 146, -4, 16, 8, 4.8);
    const pick = (k: number) => grove.filter((_, i) => i % 7 === k || i % 7 === k + 3);
    plant(wild, this.trees.town, (f) => wild.sakura([...pick(0), ...pick(1)], { far: f }));
    wild.pine(pick(2).map((t) => ({ ...t, s: t.s * 1.25 }))); plant(wild, this.trees.town, (f) => wild.broadleaf(grove.filter((_, i) => i % 7 === 6).map((t) => ({ ...t, s: t.s * 1.15 })), { far: f }));
    for (const [x, z] of [[27.8, 128.6], [24, 88.4], [-6, 116], [35.5, 97], [41, 116], [-12.6, 96.6], [8.4, 91]]) this.addPost(x, z, 0.42);
    this.addPost(SHIDARE.x, SHIDARE.z, 2.1);
    // Cành hoa đặt tay cho hai điểm ngắm bên sông
    const twigs = new THREE.Group(); twigs.add(heroBough([[72.6, 5.0, -4.2], [73.7, 5.35, -6.1], [75.0, 5.2, -7.9], [76.2, 4.7, -9.3]], near.leafMaterial(), { seed: 5, cards: 420, twigs: 15, from: 0.05 }));
    twigs.add(heroBough([[-83.6, 6.2, -1.6], [-82.6, 7, -1.3], [-81.4, 7.6, -1], [-79.6, 7.8, -0.9], [-77.6, 7.1, -1.2], [-76.2, 5.8, -1.7], [-75.5, 4.6, -2.1]], near.leafMaterial(), { seed: 8, r0: 0.13, cards: 640, twigs: 20, from: 0.2, droop: 0.05 }));
    lampLitTrunks(twigs); this.asakusa.add(noMirror(noShadow(twigs)));

    for (const g of [near.group, wild.group]) { lampLitTrunks(g); thinShadow(g); this.asakusa.add(g); }
    for (const t of Object.values(this.trees)) { lampLitTrunks(t.group); thinShadow(t.group); }

    // Hàng cây xa: hai bờ sông, thượng và hạ nguồn; lối đi từ bờ sông tới quảng trường tháp
    const dist: TreeSpot[] = promenadeTrees(), step = lite ? 15 : 9.4;
    for (let x = -640; x < 640; x += step) {
      if (x < -132 || (x > 120 && x < 320) || x > 342) dist.push({ x: x + r() * 2, z: 2 + r() * 3, s: 1.3 + r() * 0.35 });
      if ((x < 10 && x > -114) || x < -136 || (x > 160 && x < 320) || x > 342) dist.push({ x: x + r() * 2, z: -137 - r() * 3, s: 1.3 + r() * 0.35 });
    }
    for (let i = 0; i < 22; i++) for (const s of [-1, 1]) dist.push({ x: TOWER.x + s * (18 + i * 7.6), z: TOWER.z + 114 + r() * 5, s: 1.35 + r() * 0.4 });
    this.rows = farSakura(dist, far.leafMaterial(), height); lampLitTrunks(this.rows); this.scene.add(this.rows);
    return [...row, ...town, ...east, ...dist, { x: 90, z: 70, s: 1.3 }, { x: 84, z: 90, s: 1.2 }, { ...SHIDARE, s: 1.5 }, { x: 27.8, z: 128.6, s: 1.3 }, { x: 24, z: 88.4, s: 1.1 }, { x: 14, z: 135, s: 1.2 }, { x: 4, z: 131, s: 1 }];
  }

  private buildGround(trees: TreeSpot[]) {
    const g = new Ground({ x0: -172, x1: 252, z0: -216, z1: 206 }), W = WALL.west, E = WALL.east, { x0, x1, z0, z1 } = GARDEN, stone = '#b9b1a2', warm = '#b8a08a', lawn = '#8fae62';
    // Bờ tây
    g.rect('block', -118, 158, W, 152, '#a39b8e'); g.rect('block', -150, -118, W, 98, '#a39b8e'); g.rect('block', 70, 158, 150, 204, '#a39b8e'); g.rect('grass', -108, -40, 90, 152, '#7f9a58'); g.rect('grass', -20, 68, 142, 152, '#7f9a58'); g.rect('grass', -110, -31, 21, 42, '#88a25c');
    g.rect('grass', -700, -152, W, 16, lawn); g.rect('grass', 158, 700, W, 16, lawn);
    g.rect('slab', 70, 100.9, 10, 118, '#d6cab4'); g.rect(null, 88.5 - SUBWAY_WELL.half, 88.5 + SUBWAY_WELL.half, 99.4 - SUBWAY_WELL.z1, 99.4 - SUBWAY_WELL.z0); g.rect('slab', 70, 100, 60.4, 67.6, '#aea596'); g.rect('concrete', 78, 100, 60.1, 60.4, '#8f887c'); g.rect('concrete', 78, 100, 67.6, 67.9, '#8f887c'); g.rect('slab', 70, 78.2, 58, 70, '#a8a196'); g.rect('concrete', 100.6, 101, 10, 204, '#d5cfc2'); g.rect('concrete', 111, 111.4, 10, 204, '#d5cfc2'); g.rect('block', 111.4, 117, 10, 204, stone);
    g.rect('asphalt', ROAD_X[0], ROAD_X[1], 10, 204, '#5c5e64', -0.12);
    g.rect('slab', -28, 70, LANE.z - 4.5, LANE.z + 4.5, '#b7afa2'); g.rect('concrete', -28, 70, LANE.z - 0.24, LANE.z + 0.24, '#8f887c');
    g.rect('slab', -28, -12, 48, 80, '#b7afa2');
    g.rect('slab', CROSS.x - CROSS.half, CROSS.x + CROSS.half, 14, 82, '#b3aa9b'); g.rect('slab', -27.6, -13.4, 14, 54, '#b3aa9b');
    g.rect('gravel', -82, -28, 42, 92, '#cfc5b1'); g.rect('slab', PAGODA.x - 16, PAGODA.x + 15, 88, PAGODA.z + 15.4, '#bdb5a7'); g.rect('slab', -82, HOZO.x, 58.5, 69.5, '#bdb5a7'); g.rect('slab', -60, -52, 58, 70, '#a8a196');
    g.rect('brick', -112, 100.9, 14.8, 22, warm); g.rect('brick', -112, 100.9, 0.2, 7, '#c2a58f'); g.rect('grass', -118, 95, W, 0.2, lawn); g.rect('grass', -118, 95, 7, 14.8, lawn);
    for (const [a, b] of [[-29, -10], [12, 29], [70, 101]]) g.rect('brick', a, b, W, 14.8, '#c2a58f');
    g.rect('block', -152, -118, W, 22, '#9a958b');
    g.rect(null, x0, x1, z0, z1);
    g.rect(null, 95.6, 116.4, -5, 10);
    // Thềm sông hai bờ
    g.rect('concrete', -700, 700, RIVER.z1, W, '#b3ada0', TERRACE_Y); g.rect('concrete', -700, 700, E, RIVER.z0, '#b3ada0', TERRACE_Y);
    // Bờ đông
    g.rect('grass', -700, 700, -152, E, lawn); g.rect('block', 22, 240, -216, -150, '#a39b8e'); g.rect('block', -128, -68, -214, -150, '#a39b8e'); g.rect('brick', 34, 101, -149, E, warm); g.rect('slab', 41.6, 58.4, -216, -149, '#b3aa9b'); g.rect('block', 6, 22, -216, -150, '#a39b8e'); g.rect('grass', 2, 64, -460, -216, lawn); g.rect('block', 43, 57, -460, -216, '#b9ab9d'); g.rect('brick', TOWER.x - 5, TOWER.x + 5, -460, -149, '#d8b8ac'); g.rect('brick', TOWER.x, 50, -224, -216, '#d8b8ac');
    g.rect('block', 88, 124, -149, E, stone); g.rect('block', 96, 116, -336, -216, '#a39b8e'); g.rect('asphalt', ROAD_X[0], ROAD_X[1], -336, -146.8, '#5c5e64', -0.12); g.rect(null, 95.6, 116.4, -146.8, E);
    // Mặt cầu
    const deck = (a: number, b: number, k: 'slab' | 'asphalt', c: string, dy = 0) => g.patch({ x0: a, x1: b, z0: BRIDGE.z0, z1: BRIDGE.z1 }, b - a, (x, z) => height((a + b) / 2 + (x - (a + b) / 2) * 0.98, Math.min(BRIDGE.z1 - 0.01, Math.max(BRIDGE.z0 + 0.01, z))) + dy, () => [k, new THREE.Color(c)], 2.4);
    deck(BRIDGE.x - BRIDGE.half, ROAD_X[0], 'slab', '#b7ab9d', 0.012); deck(ROAD_X[1], BRIDGE.x + BRIDGE.half, 'slab', '#b7ab9d', 0.012); deck(ROAD_X[0], ROAD_X[1], 'asphalt', '#5c5e64', 0.012);
    // Vườn: rêu, lối sỏi vòng quanh hồ, lòng hồ; mép bùn là một dải uốn theo bờ, phủ lên chỗ các ô lưới gặp nhau
    const moss = new THREE.Color('#86a156'), moss2 = new THREE.Color('#9bb065'), mud = new THREE.Color('#5d5b46');
    g.patch({ x0, x1, z0, z1 }, 1.15, height, (x, z) => {
      if (pondDist(x, z) < 0.92) return ['gravel', mud];
      return ['grass', moss.clone().lerp(moss2, noise2(x * 0.2, z * 0.2))];
    });
    const loop = (a: number, f: number): [number, number] => { const ux = Math.cos(a) * POND.rx, uz = Math.sin(a) * POND.rz, q = f / pondDist(POND.x + ux, POND.z + uz); return [POND.x + ux * q, POND.z + uz * q]; };
    const bank = (a: number, f: number) => loop(a, f > 0.97 ? f + 0.012 * Math.sin(a * 9 + 1) + 0.008 * Math.sin(a * 23) : f), rim = [0.86, 0.9, 0.94, 0.975, 1.0];
    for (let i = 0; i < 4; i++) g.ring(bank, rim[i], rim[i + 1], (x, z) => height(x, z) + 0.03, 'gravel', mud, 170);
    g.ring(loop, 1.1, 1.24, 0.03, 'gravel', '#d3c8b1'); g.ring(loop, 1.24, 1.256, 0.05, 'concrete', '#8f8b80'); g.ring(loop, 1.084, 1.1, 0.05, 'concrete', '#8f8b80');
    g.mat('gravel', CROSS.x - 2.4, CROSS.x + 2.4, z0 - 0.2, 88.6, 0.034, '#d3c8b1'); g.mat('gravel', 41.5, 44, 100.6, 107.4, 0.034, '#d3c8b1');
    for (const t of trees) g.petals(t.x, t.z, 6.4 * t.s, 0.8);
    for (const x of BAYS) g.petals(x + 1, LANE.z + 3, 3.4, 0.2);
    for (const l of this.lamps.list) if (l.z > -220) g.glow(l, l.z < W && l.z > RIVER.z1 ? TERRACE_Y : Math.max(-0.2, onBridge(l.x, l.z) ? height(l.x, l.z) : 0));
    this.scene.add(g.build());
    this.lightMaps.push(g);

    const q = new Ground({ x0: TOWER.x - 90, x1: TOWER.x + 90, z0: TOWER.z - 60, z1: TOWER.z + 116 });
    q.rect('block', TOWER.x - 204, TOWER.x + 262, TOWER.z - 98, TOWER.z + 118, '#b0a99c', PLAZA_Y); q.rect('slab', TOWER.x - 70, TOWER.x + 70, TOWER.z + 40, TOWER.z + 112, '#c9c3b6', PLAZA_Y); for (const e of [-1, 1]) { const a = TOWER.x + e * 25, b = TOWER.x + e * 69; q.rect('grass', Math.min(a, b), Math.max(a, b), TOWER.z + 62, TOWER.z + 112, '#8fae62', PLAZA_Y); }
    for (let i = 0; i < 5; i++) q.rect('concrete', TOWER.x - 25, TOWER.x + 25, TOWER.z + 61.6 + i * 8.6, TOWER.z + 62.4 + i * 8.6, '#a79f92', PLAZA_Y);
    q.rect('brick', TOWER.x - 5, TOWER.x + 5, TOWER.z + 40, TOWER.z + 118, '#d8b8ac', PLAZA_Y);
    for (const t of plazaTrees()) q.petals(t.x, t.z, 6.4, 0.6);
    for (const l of this.lamps.list) if (l.z < -400) q.glow(l, PLAZA_Y);
    this.scene.add(q.build());
    this.lightMaps.push(q);
  }

  /** Ba mặt nước: sông, hồ vườn, bể ở chân tháp. Mỗi lúc chỉ một mặt soi bóng, tuỳ camera đứng ở đâu. */
  private buildWater(pagoda: THREE.LOD) {
    const { reach } = RIVER, mid = (RIVER.z0 + RIVER.z1) / 2, box = (x0: number, x1: number, y: number, z0: number, z1: number) => new THREE.Box3(new THREE.Vector3(x0, y - 0.1, z0), new THREE.Vector3(x1, y + 0.1, z1));
    const swaps = [...Object.values(this.trees), this.lanterns], tower = this.tower.lod!, far = (c: THREE.Camera) => c.position;
    const w = new Water(new THREE.PlaneGeometry(reach * 2, RIVER.z1 - RIVER.z0).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#3d6c78', alpha: 0.86, ripple: 0.42, mirror: 0.9, petals: 0.34, scale: 0.6, flow: [0.32, 0.03] });
    w.material.fragmentShader = riverShader(w.material.fragmentShader);
    w.position.set(0, WATER_Y, mid);
    this.scene.add(w);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(reach * 2, RIVER.z1 - RIVER.z0 + 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#3b4a4a' }));
    bed.position.set(0, WATER_Y - 1.4, mid); bed.layers.set(DETAIL_LAYER); this.scene.add(bed);
    // Hồ vườn: mặt gương lặng
    const shape = new THREE.Shape();
    for (let i = 0; i <= 90; i++) { const a = (i / 90) * Math.PI * 2, ux = Math.cos(a) * POND.rx, uz = Math.sin(a) * POND.rz, f = 1.03 / pondDist(POND.x + ux, POND.z + uz); if (i) shape.lineTo(ux * f, -uz * f); else shape.moveTo(ux * f, -uz * f); }
    const pond = new Water(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#2c4f48', alpha: 0.7, ripple: 0.1, mirror: 1, petals: 0.1, scale: 0.8, flow: [0.02, 0.015] });
    pond.material.fragmentShader = pondShader(pond.material.fragmentShader);
    pond.position.set(POND.x, POND.y, POND.z);
    this.asakusa.add(pond, this.painted = this.tower.reflection(POND.y));
    // Bể ở quảng trường tháp
    const b = BASIN, pool = new Water(new THREE.PlaneGeometry(b.x1 - b.x0, b.z1 - b.z0).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#33545c', alpha: 0.8, ripple: 0.12, mirror: 1, petals: 0.16, scale: 0.7, flow: [0.03, 0.01] });
    pool.material.fragmentShader = pondShader(pool.material.fragmentShader);
    pool.position.set((b.x0 + b.x1) / 2, BASIN_Y, (b.z0 + b.z1) / 2);
    this.plaza.add(pool);
    // Đứng trong phố Nakamise hay Kaminarimon-dōri thì sông chỉ là một vệt mỏng sau hàng cây: không cần soi
    stageMirror(w, { on: (c) => !this.inGarden(c.position) && far(c).y < 90 && far(c).z > -260 && (far(c).z < 44 || far(c).y > 7), box: box(-420, 420, WATER_Y, RIVER.z0, RIVER.z1), swaps, lods: [tower, pagoda], hide: () => [this.yard, this.stalls, this.lane, this.blocks.gate, this.blocks.ave, ...(this.lite || this.eye.z < -90 ? [this.blocks.houses] : [])] });
    stageMirror(pond, { on: (c) => this.inGarden(c.position), box: box(POND.x - POND.rx * 1.1, POND.x + POND.rx * 1.1, POND.y, POND.z - POND.rz * 1.1, POND.z + POND.rz * 1.1), swaps, lods: [tower, pagoda], hide: () => [...this.cityNear, this.lane] });
    stageMirror(pool, { on: (c) => far(c).z < -400 && far(c).y < 40, box: box(b.x0, b.x1, BASIN_Y, b.z0, b.z1), swaps, lods: [tower], hide: () => this.cityNear });
  }

  /** Yakatabune xuôi ngược trên sông; một chiếc đậu ở bến chờ khách. */
  private buildBoats(lite: boolean) {
    const names = ['花見丸', '川風', '夜桜'], made = names.map((n) => { const k = new StreetKit(), L = new Lamps(); yakatabune(k, L, n); const g = k.finish(); L.bake(g); return g; });
    const spots: [number, number, number, number][] = [[-52, -36, 1.8, 1], [-190, -104, -1.7, 2], [-330, -36, 1.8, 2], [96, -104, -1.7, 1], [228, -36, 1.8, 0], [330, -104, -1.7, 2]];
    for (const [x, z, v, i] of lite ? spots.slice(0, 3) : spots) { const g = made[i].clone(); this.scene.add(g); this.boats.push({ g, x, z, v }); }
    this.moored = made[2].clone(); this.scene.add(this.moored);
    const ride = made[0]; ride.position.set(SAIL[0][0], WATER_Y, SAIL[0][1]); ride.rotation.y = Math.PI / 2; this.scene.add(ride);
    const curve = new THREE.CatmullRomCurve3(SAIL.map(([x, z]) => new THREE.Vector3(x, WATER_Y, z)), false, 'centripetal'), g = curve.getTangentAt(0);
    this.wake.push(...curve.getSpacedPoints(80));
    // Camera giữ nguyên hướng nhìn về tháp suốt chuyến: lúc đầu ngắm ngang mạn thuyền, đoạn cuối tháp ở ngay trước mũi
    this.ride({ id: 'r-yakata', ja: '{屋形船|やかたぶね}に {乗|の}る', romaji: 'Yakatabune ni noru', vi: 'Đi thuyền sang bờ đông', object: ride, curve, seconds: 56, seat: BOAT_SEAT, end: { ...EAST_PIER }, yaw: 0.16 - Math.atan2(-g.x, -g.z), dist: 5.2 }, PIER_STEPS.x, -14.6, 2.6);
  }
  /** Theo dõi chuyến thuyền: chưa được nửa đường mà xuống thì quay lại bến cũ; ra khỏi gầm cầu thì tháp đổi màu. */
  private watchRide() {
    const r = this.rides.get('r-yakata')!, p = r.object.position, was = this.sail;
    if (p.distanceToSquared(this.wake[0]) < 1e-4) { if (was !== null) { this.sail = null; r.end = { ...EAST_PIER }; } return; }
    let best = 0, d = Infinity;
    this.wake.forEach((q, i) => { const e = q.distanceToSquared(p); if (e < d) { d = e; best = i; } });
    this.sail = best / 80;
    r.end = this.sail < 0.5 ? { x: PIER_STEPS.x, z: -14.6, yaw: 0, pitch: 0.08 } : { ...EAST_PIER };
    const out = SAIL_OUT;
    if (was === null) this.tower.setScheme('iki'); else if (was < out && this.sail >= out) { this.tower.scheme = 'sakura'; this.tower.runLight(); this.clock = 0; }
  }

  /** Cành hoa và dây đèn vắt ngang phố Nakamise. */
  private garlands(k: StreetKit, papers: Paper[]) {
    for (let z = 22; z < 96; z += 9.2) { const x = 99.7; k.cyl('#5a3a34', 0.05, 0.065, 4.1, x, 0, z, 6); k.block(0.14, 0.14, x, z, 3); if (z < 90) { festoon(k, papers, [x, 4, z], [x, 4, z + 9.2], this.lite ? 3 : 5, 0.36); this.lamps.add(x, 3.2, z + 4.6, 7.4, 1.4, '#ff9d6e'); } }
    for (const z of [27.2, 45.6]) { festoon(k, papers, [79.2, 5.6, z], [99.7, 5.6, z], this.lite ? 5 : 9, 1.1, 1.15); for (const x of [79.2, 99.7]) { k.cyl('#5a3a34', 0.05, 0.08, 5.7, x, 0, z, 6); k.block(0.16, 0.16, x, z, 3); } this.lamps.add(89.4, 4.4, z, 13, 1.5, '#ff9d6e'); }
    BAYS.forEach((x, i) => { if (i % 2 === 0) festoon(k, papers, [x - LANE.bay / 2, 5.0, LANE.z - LANE.half - 0.2], [x - LANE.bay / 2, 5.0, LANE.z + LANE.half + 0.2], 5, 0.5, 0.9, REDS); });
  }

  // ——— Điểm tương tác ———
  private buildSpots() {
    this.stop(89.4, 96.4, 3);
    const T = this.decks[0], G = this.decks[1], sw = T.entries[2], nw = T.entries[3], foot = G.entries[0], tip = G.entries[1];
    this.gate({ id: 'g-tower', ja: '{塔|とう}まで {歩|ある}く', romaji: 'Tō made aruku', vi: 'Đi bộ tới chân tháp', to: { x: TOWER.x, z: TOWER.z + 99, yaw: 0, pitch: -0.24 }, say: { ja: '{少|すこ}し {歩|ある}きます。', romaji: 'Sukoshi arukimasu.', vi: 'Đi bộ một đoạn ngắn.' }, seconds: 2.6, foot: true }, 50, -169.4);
    this.gate({ id: 'g-river', ja: '{川|かわ}へ {戻|もど}る', romaji: 'Kawa e modoru', vi: 'Quay lại bờ sông', to: { x: 50, z: -165, yaw: Math.PI }, say: { ja: '{川|かわ}へ {戻|もど}ります。', romaji: 'Kawa e modorimasu.', vi: 'Quay lại bờ sông.' }, seconds: 2.6, foot: true }, TOWER.x + 3.6, TOWER.z + 100.4);
    const up = { ja: '{上|うえ}へ まいります。', romaji: 'Ue e mairimasu.', vi: 'Thang máy đi lên.' }, down = { ja: '{下|した}へ まいります。', romaji: 'Shita e mairimasu.', vi: 'Thang máy đi xuống.' };
    this.gate({ id: 'g-up', ja: 'エレベーターに {乗|の}る', romaji: 'Erebētā ni noru', vi: 'Lên đài ngắm cảnh 350 m', to: sw, say: up, seconds: 4 }, TOWER.x, TOWER.z + 20.6, 3);
    this.gate({ id: 'g-down', ja: '{下|した}へ {行|い}く', romaji: 'Shita e iku', vi: 'Xuống mặt đất', to: { x: TOWER.x, z: TOWER.z + 24, yaw: Math.PI, pitch: 0.06 }, say: down, seconds: 4 }, sw.x, sw.z, 2, 1);
    this.gate({ id: 'g-kairo', ja: '{天望回廊|てんぼうかいろう}へ', romaji: 'Tenbō Kairō e', vi: 'Lên hành lang kính 450 m', to: foot, say: up, seconds: 3.4 }, nw.x, nw.z, 2, 1);
    this.gate({ id: 'g-deck', ja: '{下|した}の {階|かい}へ', romaji: 'Shita no kai e', vi: 'Xuống đài 350 m', to: nw, say: down, seconds: 3.4 }, tip.x, tip.z, 2, 2);
    this.gate({ id: 'g-deck2', ja: '{下|した}の {階|かい}へ', romaji: 'Shita no kai e', vi: 'Xuống đài 350 m', to: nw, say: down, seconds: 3.4 }, foot.x, foot.z, 2, 2);

    this.view({ id: 'v-raimon', ja: '{雷門|かみなりもん}の {大提灯|おおぢょうちん}', romaji: 'Kaminarimon no ōjōchin', vi: 'Dưới chiếc đèn lồng khổng lồ', x: 81.4, z: 64, from: [80.4, 1.5, 64.7], to: [79.2, 1.45, 64.2], at: [72, 4.5, 63.7], atTo: [71, 4.7, 63.8], fov: 64, best: 3, shadow: 40 });
    this.view(framed({ id: 'v-hondo', ja: '{本堂|ほんどう}から {見|み}た {五重塔|ごじゅうのとう}', romaji: 'Hondō kara mita gojū no tō', vi: 'Từ thềm chánh điện nhìn ra tháp năm tầng', x: HALL.x + 15.6, z: 61, from: [HALL.x + 17, 3.9, 55.6], to: [HALL.x + 18, 3.8, 56.6], fov: 64, best: 2, shadow: 60 }, (p) => aim(p, 124, 9.2), (p) => aim(p, 120.5, 9)));
    this.view({ id: 'v-sakasa', ja: '{池|いけ}の {逆|さか}さスカイツリー', romaji: 'Ike no sakasa Sukaitsurī', vi: 'Tháp soi bóng ngược dưới ao', x: SAKASA.x, z: 128.2, from: [SAKASA.x + 0.6, 1.15, 125.6], to: [SAKASA.x - 0.3, 1.1, 125.3], at: [SAKASA.x + 0.6, 1.15, 60], atTo: [SAKASA.x - 0.3, 1.1, 60], fov: 91, best: 0, shadow: 60 });
    // Màn hình ngang: tháp ở một phần ba bên phải, gốc cây ở mép trái; màn hình dọc nhìn thẳng vào tháp
    this.view(framed({ id: 'v-tunnel', ja: '{桜|さくら}と {屋形船|やかたぶね}', romaji: 'Sakura to yakatabune', vi: 'Đường hoa bên sông và thuyền đèn', x: -77.4, z: 2.4, from: [-79.9, 2.62, 2.5], to: [-79, 2.55, 2.1], fov: 75, best: 3, shadow: 60 }, (p) => aim(p, -11, 19.5), (p) => aim(p, 7, 20)));
    this.view(framed({ id: 'v-azuma', ja: '{赤|あか}い {橋|はし}と {白|しろ}い {塔|とう}', romaji: 'Akai hashi to shiroi tō', vi: 'Cầu đỏ, ngọn lửa vàng và tháp trắng', x: 78.4, z: -1.6, from: [79, 2, -3], to: [80.6, 1.9, -3.2], fov: 64, best: 2, shadow: 60 }, (p) => aim(p, 13.2, 20.2), (p) => aim(p, 6, 17)));
    this.view({ id: 'v-foot', ja: '{塔|とう}の {足|あし}もと', romaji: 'Tō no ashimoto', vi: 'Ngước nhìn từ chân tháp', x: TOWER.x + 14, z: TOWER.z + 48, from: [TOWER.x + 15, 1.7, TOWER.z + 60], to: [TOWER.x + 11, 1.6, TOWER.z + 55], at: [TOWER.x + 1, 56, TOWER.z + 10], fov: 80, best: 3, shadow: 80 });
    // Đứng giữa một nhịp cửa sổ (tâm nhịp ở phương vị 2,5° lẻ) để thanh khung chỉ viền hai mép ảnh
    const w = T.spot(257.5, 21.4), eye = T.at(257.4, 23.72, 2.1), eye2 = T.at(257.6, 23.76, 2.05), far = (b: number): [number, number, number] => { const p = T.at(b, 400); return [p[0], eye[1] - 96, p[2]]; };
    this.view({ id: 'v-fuji', ja: '{東京|とうきょう}と {富士山|ふじさん}', romaji: 'Tōkyō to Fujisan', vi: 'Thành phố, dòng sông và núi Phú Sĩ', x: w.x, z: w.z, level: 1, from: eye, to: eye2, at: far(255.5), atTo: far(257.5), fov: 47, best: 2 });

    this.word('chizu', 82.4, 96.2, 2.3, 2.2); this.word('kaminari', 79.6, 68.2, 2.6, 2.4); this.word('kaze', 79.6, 59.8, 2.6, 2.4);
    this.word('mise', 8.3, 66.9, 2.4, 2.6); this.word('okashi', 40.2, 61.1, 1.7, 2.0); this.word('hanami', 50.2, 9.4, 1.3, 2.8);
    this.word('kawa', -19, -3.6, 1.5, 2.8); this.word('yakatabune', 28.4, -14.8, 2.2, 2.4); this.word('hikari', 98.6, -40, 2.4, 2.8);
    this.word('shashin', TOWER.x - 14.4, TOWER.z + 78.4, 2.4, 2.8); this.word('ue', TOWER.x + 5.4, TOWER.z + 22.6, 2.4, 2.2);
    const shita = T.spot(270, 17.4), machi = T.spot(296, 21.6), saka = G.spot(20, 19.2);
    this.word('inoru', HALL.x + 14.1, 66.6, 1.9, 2.6);
    this.word('shita', shita.x, shita.z, 0.6, 2.4, 1); this.word('machi', machi.x, machi.z, 1.7, 2.6, 1); this.word('saka', saka.x, saka.z, 1.6, 2.8, 2);

    // Bốn cảnh lướt đều giữ trọn mũi tháp trong khung, cảnh cuối trùng với góc nhìn khi vừa đặt chân tới ga
    this.intro = [
      { from: [-72, 44, 172], at: aim([-72, 44, 172], -4, 10.5), fov: 62 }, { from: [6, 25, 122], at: aim([6, 25, 122], 5, 13.5), fov: 62 }, { from: [31, 20, 60], at: aim([31, 20, 60], 4, 16.5), fov: 62 },
      { from: [86, 13, 22], at: aim([86, 13, 22], -1, 19), fov: 62 }, ...(upright() ? [{ from: [95.1, 0.6, 103.1] as V3, at: aim([95.1, 0.6, 103.1], -17.2, 27), fov: 52 }] : [{ from: [94, 0.6, 89.7] as V3, at: aim([94, 0.6, 89.7], -12.6, 18.6), fov: 52 }]),
    ];
  }

  update(dt: number, player: THREE.Vector3, focus: THREE.Vector3 = player, eye: THREE.Vector3 = player) { this.eye.copy(eye); super.update(dt, player, focus, eye); }

  protected tick(dt: number, t: number, player: THREE.Vector3) {
    const e = this.eye, high = e.y > 200, west = e.z > -330, near = (x: number, z: number, r: number) => Math.hypot(e.x - x, e.z - z) < r;
    this.watchRide();
    this.asakusa.visible = west || high; this.fine.visible = west && !high; this.plaza.visible = !west || high;
    const garden = this.inGarden(e), street = e.y < 8 && e.x > 76; // sau tường vườn hay dãy nhà thì phần kia của khu phố khuất hẳn
    this.across.visible = !garden; this.yard.visible = !street && e.z > 20; this.lane.visible = high || e.z > 18; this.blocks.park.visible = !garden;
    if (garden !== !!this.blocks.ave.userData.dim) { this.blocks.ave.userData.dim = garden; this.blocks.ave.traverse((o) => { if ((o as THREE.Mesh).material !== glowMaterial) o.castShadow = !garden; }); } // bóng nhà ngoài phố không với tới vườn
    this.painted.visible = garden && !quality.mirror;
    this.stalls.visible = !garden && e.z > 40 && !(e.y < 8 && e.x > 78 && e.z > 76);
    // Từ trong vườn, tường và dãy nhà che hết cây ven sông; từ quảng trường tháp thì cả bờ tây chỉ còn hàng cây xa
    this.trees.town.group.visible = west || high; this.trees.bank.group.visible = high || (west && !garden); this.trees.foot.group.visible = !west || high; this.rows.visible = !garden; this.lanterns.group.visible = !high && !garden;
    for (const s of [...Object.values(this.trees), this.lanterns]) s.update(e);
    for (const { crowd, x, z, r } of this.people) {
      const g = crowd.group;
      g.visible = west && !high && near(x, z, r + 45) && !(garden && x > -10);
      if (!g.visible) continue;
      crowd.update(dt, player); for (const m of g.children) m.castShadow = near(x, z, r + 8);
    }
    this.visitors.group.visible = !west && !high;
    if (high) { this.decks[0].group.visible = this.level === 1 || (e.y > 330 && e.y < 365); this.decks[1].group.visible = this.level === 2 || (e.y > 436 && e.y < 460); }
    // Trong đài 350 m chỉ thấy thân tháp qua ô sàn kính: dùng bản gọn
    this.tower.lod!.levels[1].distance = e.y > 340 && e.y < 362 && near(TOWER.x, TOWER.z, 26) ? 200 : this.lite ? 330 : TOWER_SWAP;
    this.guests.group.visible = this.decks[0].group.visible;
    if (this.guests.group.visible) this.guests.update(dt, this.level === 1 ? player : undefined);
    this.clock += dt * this.sky.colors.night.value;
    if (this.sail === null || this.sail >= SAIL_OUT) this.tower.scheme = SKYTREE_SCHEMES[(Math.floor(this.clock / SCHEME_SECONDS) + 3) % 4];
    this.tower.update(dt, t);
    this.rail.update(dt); this.tower.glowColor(this.rail.tint).multiplyScalar(0.55);
    if (this.visitors.group.visible) this.visitors.update(dt, player);
    this.traffic.update(dt, this.level ? undefined : player);
    const ride = this.rides.get('r-yakata')!.object;
    ride.rotation.z = Math.sin(t * 0.9) * 0.012;
    this.moored.position.set(-72 + Math.sin(t * 0.05) * 5, WATER_Y + Math.sin(t * 0.8) * 0.05, -31); this.moored.rotation.set(0, Math.PI / 2 - 0.16 + Math.sin(t * 0.07) * 0.05, Math.sin(t * 0.9) * 0.014);
    for (const [i, b] of this.boats.entries()) {
      // Nhường đường cho thuyền chở người chơi
      const ahead = (ride.position.x - b.x) * Math.sign(b.v), wait = this.sail !== null && ahead > -10 && ahead < 34 && Math.abs(ride.position.z - b.z) < 24 ? 0.12 : 1;
      b.x += b.v * wait * dt; if (Math.abs(b.x) > 420) b.x = -Math.sign(b.v) * 420;
      b.g.position.set(b.x, WATER_Y + Math.sin(t * 0.8 + i * 2) * 0.05, b.z + Math.sin(b.x * 0.02 + i) * 1.6);
      b.g.rotation.set(0, (b.v > 0 ? 1 : -1) * Math.PI / 2 - Math.cos(b.x * 0.02 + i) * 0.03 * Math.sign(b.v), Math.sin(t * 0.9 + i) * 0.014);
    }
  }
}
