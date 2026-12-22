import * as THREE from 'three';
import type { Look } from '../../characters/avatar';
import { smooth } from '../../core/math';
import { quality } from '../../render/quality';
import { noMirror, type Water } from '../../render/water';
import { CITY_SKY, StreetKit, bearing, cityCarpet, farSkytree, towerCity, type RoadPlan } from '../city';
import { Crowd, gazers, type CrowdOptions } from '../crowd';
import { Kit, type Collider } from '../kit';
import { Koinobori, TokyoTower, mainDeckInterior, type DeckInterior } from '../landmarks/tokyo-tower';
import { pathMesh, inRect } from '../nature';
import { Region, type Cue, type NpcPlace } from '../region';
import type { SkyOptions } from '../sky';
import { Smoke, type Stair } from '../temple-kit';
import { Track, Traffic, parked } from '../traffic';
import { glen, stream, type GlenDeck } from './tower-glen';
import { PLAZA_Y, glenLand, land, paved, petalMap, strew, wetRoad } from './tower-ground';
import { APRON, AXIS, BRIDGE, GLEN_PATHS, HALL, PATHS, POND, STEPS, STREET, TOWER_AT, areaAt, bridgeY, height, inCourt, inPit, onBridge, onRoad, pathDist, pitY, pondDist, streamDist } from './tower-layout';
import { Pigeons, cloths, flock, lightRiver, pairUp } from './tower-life';
import { FLAGS, GLOWS, PLAZA_HEDGES, PLAZA_PEOPLE, SAKURA, STALLS, WEEPING, inPlaza, paintedPond, park, parkStone, plaza, planting, pond } from './tower-park';
import { footTownShops } from './tower-shops';
import { avenueProps, avenueRow, parkSide, roads, sideStreet, subwayExit, type Roads } from './tower-street';
import { HALL_CURTAINS, MOSS, ROCK_BED, temple, type Temple } from './tower-temple';
import { hedges } from './tower-trees';

/** Chiều tà ở đây là "giờ xanh" sau lúc mặt trời lặn: trời chàm tím, tháp đã lên đèn cam. */
const SKY: SkyOptions = {
  ...CITY_SKY, fog: [160, 1500],
  moods: [
    {}, {},
    { top: '#1f3a7c', mid: '#8468a2', low: '#ffab84', sun: '#ff9d72', sunPower: 1.55, amb: '#b9bae6', ground: '#7d6478', ambPower: 1.5, hill: '#51528c', glow: 0.86, night: 0.2, cloud: 0.55 },
    { top: '#0a1434', mid: '#1c2f66', low: '#4c5794', sunPower: 1.1, ambPower: 1.2 },
  ],
};

const LOOKS: Record<string, Look> = {
  aoi: { skin: '#f6d5bb', hair: 'bob', hairColor: '#2c2024', outfit: 'hoodie', color: '#e0492a', accent: '#24315c', hat: 'cap', scale: 1.02 },
  haruto: { skin: '#f0c8a2', hair: 'short', hairColor: '#4a3428', outfit: 'hoodie', color: '#7fb28a', accent: '#5a4a3c', scale: 1.06 },
};

/** Toạ độ theo phương vị la bàn và khoảng cách tính từ chân tháp. */
const from = (deg: number, dist: number): [number, number] => { const [x, z] = bearing(deg, dist); return [x + TOWER_AT.x, z + TOWER_AT.z]; };
/** Cao tốc trên cao: đường đầu uốn sát chân tháp rồi chạy về phía Skytree, là "dòng sông ánh đèn" nhìn từ đài. */
const EXPRESS: [number, number][][] = [
  [from(133, 1000), from(122, 620), from(106, 400), from(84, 320), from(62, 360), from(51, 540), from(46.4, 860), from(45, 1400), from(45.6, 2500), from(46, 5000)],
  [from(200, 5200), from(193, 3000), from(176, 1300), from(195, 760), from(238, 640), from(276, 720), from(318, 820), from(350, 1500), from(8, 2300), from(26, 3700), from(30, 5200)],
  [from(276, 720), from(277, 1700), from(268, 3200), from(262, 5200)],
];

export default class Tower extends Region {
  readonly npcs: NpcPlace[] = [
    { id: 'aoi', x: 57.4, z: -118.6, face: -0.35, look: LOOKS.aoi },
    { id: 'haruto', x: 55.8, z: 119.8, face: -0.5, look: LOOKS.haruto },
  ];
  /** Tháp nhìn từ xa (bớt giằng nhỏ) và bản đủ chi tiết khi tới gần. */
  readonly tower: TokyoTower;
  private readonly close: TokyoTower | null;
  private readonly koi: Koinobori;
  private readonly deck: DeckInterior;
  /** Người ở phố ga, ở chùa và công viên, ở quảng trường; khu nào khuất thì khỏi vẽ. */
  private readonly crowds: { c: Crowd; z0: number; z1: number }[] = [];
  private readonly guests: Crowd;
  private readonly traffic: Traffic;
  private readonly temple: Temple;
  private readonly roads: Roads;
  private readonly stair: Stair;
  private readonly pond: { near: Water; far: Water };
  /** Bóng tháp và cây vẽ sẵn trên mặt ao, chỉ dùng khi mức đồ hoạ không soi bóng thật. */
  private readonly painted: THREE.Group;
  private readonly aloft: (up: boolean) => void;
  private readonly small: THREE.Object3D[] = [];
  /** Vật đổ bóng: chỉ bật khi camera ở trong tầm `r`, vì ở xa hơn bóng quá nhỏ để thấy. */
  private readonly casters: { m: THREE.Object3D; x: number; z: number; r: number }[] = [];
  private readonly petalTex: THREE.Texture;
  private readonly rivers: THREE.Mesh[];
  private readonly pigeons: Pigeons;
  private readonly glenDeck: GlenDeck;
  private readonly eye = new THREE.Vector3();
  /** Tường dài cao cỡ đầu người, đủ để che ống kính. */
  private readonly walls: Collider[];
  private hour = 0;

  constructor(lite: boolean) {
    super(lite, SKY);
    const add = (k: Kit) => this.addKit(k), { x: X, y: Y, z: Z } = TOWER_AT;
    this.limits = { x0: -43.9, x1: 109.4, z0: -128, z1: 235 };
    this.spawn = { x: 51.4, z: 228.6, yaw: 0, pitch: -0.2 }; // vừa ra khỏi ga là ngước lên thấy trọn ngọn tháp
    this.arrival = 2;
    this.ambience = { wind: 0.6, city: 0.7, birds: 0.35 };

    // ——— Thành phố tới chân trời ———
    this.scene.add(cityCarpet(this.sky, towerCity({
      rot: 0, at: [X, Z], y: -0.14, lod: [290, 700, 1900, 4600], lite,
      zones: [
        { kind: 'empty', shape: { x0: -60, x1: 126, z0: -230, z1: 182 } }, { kind: 'empty', shape: { x0: 120, x1: 148, z0: -66, z1: 160 } }, { kind: 'empty', shape: { x0: 28, x1: 76, z0: 180, z1: 257 } },
        { kind: 'park', shape: { x0: -150, x1: -58, z0: -60, z1: 150 } }, { kind: 'park', shape: { x0: -70, x1: 130, z0: -300, z1: -222 } },
      ],
      express: EXPRESS, landmarks: [{ x: from(46, 5230)[0], z: from(46, 5230)[1], r: 46, build: (f) => farSkytree(f, 1.06) }], // Skytree vẽ lớn hơn thật một chút để làm đích của dòng sông ánh đèn
    })).group);
    this.rivers = EXPRESS.slice(0, 2).map((pts) => lightRiver(pts, 15.2)); this.scene.add(...this.rivers);

    // ——— Tháp ———
    this.tower = new TokyoTower(this.sky, { lite: true });
    this.close = lite ? null : new TokyoTower(this.sky);
    this.tower.group.traverse((o) => { o.castShadow = lite; });
    for (const t of [this.tower, this.close]) if (t) { t.group.position.set(X, Y, Z); this.scene.add(t.group); }
    this.koi = new Koinobori(this.sky, { each: lite ? 18 : 37, wind: 0.2 });
    noMirror(this.koi.group).position.set(X, Y, Z);
    this.deck = mainDeckInterior(this.sky, { x: X, y: Y, z: Z, level: 1 });
    this.scene.add(this.koi.group, this.deck.group);
    this.colliders.push(...this.tower.solids(X, Y, Z), ...this.deck.colliders);
    for (const p of this.koi.posts) this.addPost(X + p.x, Z + p.z, p.r);

    // ——— Đường phố ———
    const south = new StreetKit(), north = new StreetKit(); this.roads = roads(south, north, lite); avenueProps(south); subwayExit(south);
    for (const k of [south, north]) for (const m of add(k).children) m.castShadow = false;
    const street = new StreetKit(); sideStreet(street); noMirror(add(street)); // khuất hẳn sau rặng cây, mặt ao không soi tới
    for (const part of ['west', 'east'] as const) { const k = new StreetKit(); avenueRow(k, part); noMirror(add(k)); }
    for (const half of ['south', 'north'] as const) { const k = new StreetKit(); parkSide(k, half); for (const m of noMirror(add(k)).children) m.castShadow = false; }

    // ——— Chùa, công viên, quảng trường ———
    this.temple = temple(this.scene, this.sky, add, lite);
    const props = new StreetKit(), picnic = park(props); add(props);
    const stone = new Kit(); this.stair = parkStone(stone).stair; add(stone);
    const square = new StreetKit(); plaza(square); add(square);
    // Camera hạ xuống dưới mái bạt của quầy hàng, và dừng trước mái đình lư hương
    for (const [x, z] of STALLS) this.veil(x - 2.1, x + 2.1, Y + 1.95, Y + 3.3, z + 1.3, z + 2.5);
    this.veil(-1.35, 1.35, 0, 2.6, 91.65, 94.35); this.veil(-1.75, 1.75, 2.6, 3.9, 91.25, 94.75);
    const shops = new StreetKit(); footTownShops(shops); add(shops);
    const ravine = new StreetKit(); this.glenDeck = glen(ravine).deck; noMirror(add(ravine)); this.scene.add(stream(this.sky));
    this.scene.add(cloths(FLAGS, this.sky), cloths(HALL_CURTAINS, this.sky), hedges(PLAZA_HEDGES, () => TOWER_AT.y + 0.34, this.sky));
    this.scene.add(new Smoke([18, 22.3].map((x) => ({ x: x + 0.7, y: TOWER_AT.y + 1.25, z: -90.4 })).map((p) => new THREE.Vector3(p.x, p.y, p.z)), this.sky.uniforms(), { puffs: 12, height: 1.9, width: 0.7, alpha: 0.42 }).mesh);
    this.pigeons = new Pigeons([[-4.5, 97.5, 9, 2.6], [10.5, 99, 8, 2.8], [2, 106.5, 6, 2.2], [-12.5, 84.5, 5, 2]]); this.scene.add(noMirror(this.pigeons.mesh));
    const petals = this.petalTex = petalMap([...SAKURA, ...WEEPING], GLOWS, MOSS), sprinkle = (m: THREE.Mesh, o = {}) => strew(m, petals, this.sky, o);
    this.scene.add(
      sprinkle(land(), { rake: ROCK_BED, gravel: true }), sprinkle(glenLand()), sprinkle(pathMesh([{ w: APRON.x1 - APRON.x0, pts: [[AXIS, APRON.z1], [AXIS, APRON.z0]] }, ...PATHS, ...GLEN_PATHS], height)),
      sprinkle(paved('temple', [{ x0: -3.4, x1: 3.4, z0: 84.2, z1: 135.4, y: 0.06 }, { x0: -26.5, x1: 26.5, z0: 72, z1: 84.2, y: 0.05 }, { x0: -8, x1: 8, z0: 87, z1: 99, y: 0.055 }, { x0: -45.5, x1: 38.6, z0: 146.8, z1: 152, y: 0.06 }], 5.2)),
      sprinkle(paved('plaza', [{ x0: -5.4, x1: 109.4, z0: -128, z1: -74.38, y: PLAZA_Y }, { x0: 45, x1: 59, z0: -61.7, z1: -54.3, y: PLAZA_Y - 0.13 }], 7.2)),
    );
    this.scene.add(wetRoad({ x0: AXIS - 2.8, x1: AXIS + 2.8, z0: 164.6, z1: 236 }, 0.075, TOWER_AT));
    this.pond = pond(this.sky); this.scene.add(this.pond.near, this.pond.far);
    this.walls = this.colliders.filter((c) => !c.level && c.h > 1.9 && c.h < 6 && Math.min(c.x1 - c.x0, c.z1 - c.z0) < 0.8 && Math.max(c.x1 - c.x0, c.z1 - c.z0) > 6);
    const solid = this.colliders.filter((c) => !c.level && c.z0 < 152 && c.x0 < 140 && c.x1 > -62);
    const planted = planting(this.scene, this.sky, (x, z, pad) => solid.some((c) => inRect(c, x, z, pad)), lite);
    this.posts.push(...planted.posts);
    this.small.push(planted.tufts); this.aloft = planted.aloft; this.scene.add(this.painted = paintedPond(this.tower, planted.trees));
    this.scene.add(flock([2, 34, 40], lite ? 7 : 13, 34), flock([AXIS, 12, -10], 6, 22, '#efe9dd'));

    // ——— Người và xe ———
    const at = (x: number, z: number) => this.surfaceAt(x, z), R = this.roads, c0 = R.avenue.crossings[0], n0 = R.north.crossings[0], c1 = R.avenue.crossings[1];
    /** Sang đường theo vòng khép kín: đi một bên vạch, về bên kia, nên chỉ chờ đèn ở mép vỉa hè chứ không bao giờ đứng lại giữa đường. */
    const cross = (c: RoadPlan['crossings'][number], count: number) => {
      const [ax, az] = c.a, [bx, bz] = c.b, l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, P = (t: number, s: number): [number, number] => [ax + dx * t - dz * s, az + dz * t + dx * s];
      return { pts: [P(-0.1, -1.05), P(l * 0.33, -1.05), P(l * 0.67, -1.05), P(l + 0.1, -1.05), P(l + 1.1, -0.5), P(l + 1.1, 0.5), P(l + 0.1, 1.05), P(l * 0.67, 1.05), P(l * 0.33, 1.05), P(-0.1, 1.05), P(-1.1, 0.5), P(-1.1, -0.5)], w: 1.7, count, closed: true, waits: [{ at: P(0.1, -1.05), group: 0 as const }, { at: P(l - 0.1, 1.05), group: 0 as const }] };
    };
    this.traffic = new Traffic(R.routes, { height: at, seed: 4, lite });
    const taxis = [{ x: 78.4, z: -76.3, ry: Math.PI / 2 }, { x: 83.8, z: -76.3, ry: Math.PI / 2 }, { x: 89.2, z: -76.3, ry: Math.PI / 2, paint: '#f2c200' }], waiting = { x: 50.35, z: 189.6, ry: Math.PI };
    for (const m of this.traffic.group.children) m.castShadow = false; // xe đã có sẵn bóng dưới gầm
    this.scene.add(noMirror(this.traffic.group), parked('taxi', [...taxis.map((t) => ({ ...t, y: PLAZA_Y })), { ...waiting, y: 0.04 }]));
    for (const t of taxis) this.colliders.push({ x0: t.x - 2.25, x1: t.x + 2.25, z0: t.z - 0.9, z1: t.z + 0.9, h: PLAZA_Y + 1.7 });
    this.colliders.push({ x0: waiting.x - 0.9, x1: waiting.x + 0.9, z0: waiting.z - 2.25, z1: waiting.z + 2.25, h: 1.7 });
    const people = (z0: number, z1: number, o: Partial<CrowdOptions>) => {
      const c = new Crowd({ height: at, lite, seed: 3 + this.crowds.length, ...o }); c.block(this); this.scene.add(noMirror(c.group)); this.crowds.push({ c, z0, z1 });
      pairUp(c, 1.5, (o.walks ?? []).map((w) => (w.closed ? 1 : w.w ?? 2.2))); (o.walks ?? []).forEach((w, i) => { // hai nhóm chờ ở hai đầu vạch, xếp hàng trên vỉa hè
        if (!w.closed) return; const half = new Track(w.pts, true, 0.5).len / 2;
        c.people.filter((b) => b.walk === i).forEach((b, n) => { b.dir = 1; b.v0 = 1.45 + (n % 3) * 0.08; b.reach *= 0.35; b.s = (n % 2 ? half : half * 2) - 0.5 - Math.floor(n / 2) * 1.05; });
      });
    };
    people(100, 260, { walks: [{ pts: R.street.walks[0], w: 1.3, count: 8 }, { pts: R.street.walks[1], w: 1.3, count: 8 }, { pts: R.avenue.walks[0], w: 1.8, count: 9 }, { pts: R.avenue.walks[1], w: 1.8, count: 7 }, cross(c0, 3), cross(c1, 4)], standers: gazers(3, 47.4, 171.2, 0.9, [X, Z], 8) });
    people(-58, 184, {
      walks: [{ pts: [[2.6, 128], [2.6, 100], [5, 93], [2.8, 85], [2.4, 79]], w: 1.6, count: 4 }, { pts: [[39.6, 103], [39.6, 40], [34, 20]], w: 2, count: 6 }],
      standers: [...picnic, ...gazers(3, 57.2, 138, 2, [X, Z], 2), ...gazers(4, 8.5, 111, 2.4, [X, Z], 4), ...gazers(2, 34.4, 5.4, 1.2, [X, Z], 6)],
    });
    people(-140, 24, { walks: [{ pts: [[52, -76], [52, -100], [48, -118]], w: 3.4, count: 7 }, cross(n0, 4), { pts: [[-9, -97.8], [-20.6, -98], [-29.4, -98], [-34.6, -96], [-37.2, -90], [-37.5, -78]], w: 1.1, count: 3 }], standers: PLAZA_PEOPLE });
    const w0 = this.deck.spots.binoculars[0], F = this.deck.floor;
    this.guests = new Crowd({
      height: () => F, lite, seed: 12, umbrella: 0,
      standers: [[X - 11, Z - 4.4, 'look'], [X - 10.9, Z - 5.4, 'photo'], [X + 11, Z + 3.4, 'photo'], [X + 10.9, Z - 4.4, 'look'], [X + 4.4, Z + 11.2, 'point'], [X + 3.4, Z + 11.3, 'stand'], [X - 3.6, Z - 11.2, 'photo'], [X + 6.2, Z - 11.1, 'look'], [w0[0] + 0.9, w0[1] - 0.3, 'stand']].map(([x, z, pose]) => ({ x: x as number, z: z as number, face: Math.abs((x as number) - X) > Math.abs((z as number) - Z) ? Math.sign((x as number) - X) * 1.57 : (z as number) > Z ? 0 : Math.PI, pose: pose as 'look' })),
    });
    this.guests.block(this, 1);
    this.scene.add(this.guests.group);

    this.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh || !m.castShadow || m.name.startsWith('traffic') || m.name.startsWith('crowd')) return;
      const b = m instanceof THREE.InstancedMesh ? m.boundingSphere : (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      if (!b || b.radius <= 0) return;
      const c = b.center.clone().applyMatrix4((m.updateWorldMatrix(true, false), m.matrixWorld)); this.casters.push({ m, x: c.x, z: c.z, r: Math.min(b.radius, 60) + (this.temple.group.getObjectById(m.id) ? 40 : 28) });
    });
    this.temple.bell.beam.onHit = () => this.play('bonsho');
    this.register();
    this.see(new THREE.Vector3(this.spawn.x, 2, this.spawn.z));
  }

  private register() {
    const { x: X, z: Z } = TOWER_AT, D = this.deck.spots, F = this.deck.floor;
    this.stop(AXIS, 234, 3.2);
    this.gate({ id: 'g-up', ja: 'エレベーターに {乗|の}る', romaji: 'Erebētā ni noru', vi: 'Lên đài quan sát', say: { ja: '{上|うえ}へ まいります。', romaji: 'Ue e mairimasu.', vi: 'Thang máy đi lên ạ.' }, to: this.deck.spawn, seconds: 4 }, AXIS, Z + this.tower.entrance[2], 2.2);
    this.gate({ id: 'g-down', ja: '{下|した}へ {降|お}りる', romaji: 'Shita e oriru', vi: 'Xuống mặt đất', say: { ja: '{下|した}へ まいります。', romaji: 'Shita e mairimasu.', vi: 'Thang máy đi xuống ạ.' }, to: { x: AXIS, z: Z + this.tower.entrance[2] + 3, yaw: Math.PI }, seconds: 4 }, D.lift[0], D.lift[1], 2.2, 1);

    this.view({ id: 'v-street', ja: '{通|とお}りの {先|さき}の タワー', romaji: 'Tōri no saki no tawā', vi: 'Tháp ở cuối phố', x: 53.6, z: 200.5, from: [53.5, 1.5, 200], to: [53.1, 1.75, 196], at: [52.4, 47, 20], fov: 62, best: 3, shadow: 52 });
    this.view({ id: 'v-temple', ja: '{古|ふる}い お{寺|てら}、{新|あたら}しい タワー', romaji: 'Furui otera, atarashii tawā', vi: 'Chùa cổ và tháp mới', x: -4.6, z: 126.2, from: [-4.2, 1.6, 127.6], to: [-3.4, 1.9, 125.8], at: [2.6, 32.4, 50], fov: 63, best: 2, shadow: 44 });
    this.view({ id: 'v-jizo', ja: '{風車|かざぐるま}と お{地蔵|じぞう}さん', romaji: 'Kazaguruma to Ojizō-san', vi: 'Chong chóng và tượng Địa Tạng', x: -35.4, z: 36.4, from: [-36.5, 1.0, 36.8], to: [-36.3, 1.1, 34], at: [-33.4, 15.4, 0], fov: 71, best: 0, shadow: 46 });
    this.view({ id: 'v-tunnel', ja: '{桜|さくら}の トンネル', romaji: 'Sakura no tonneru', vi: 'Hầm hoa dẫn tới tháp', x: 39.6, z: 108.6, from: [39.2, 1.35, 113.4], to: [39.4, 1.6, 111], at: [41.9, 22, 60], fov: 66, best: 2, shadow: 56 });
    this.view({ id: 'v-lawn', ja: '{芝生|しばふ}から {見|み}る タワー', romaji: 'Shibafu kara miru tawā', vi: 'Trọn ngọn tháp nhìn từ bãi cỏ bên ao', x: 39.6, z: 20.2, from: [39.6, 1.7, 20.6], to: [40.2, 1.8, 19], at: [45.8, 42, -56], fov: 77, best: 2, shadow: 56 });
    this.view({ id: 'v-pond', ja: '{池|いけ}に {映|うつ}る タワー', romaji: 'Ike ni utsuru tawā', vi: 'Tháp soi bóng xuống ao', x: 43.6, z: 2.2, from: [43.6, 0.62, 0.4], to: [46.2, 0.74, 0.2], at: [47.6, 26, -60], fov: 84, best: 3, shadow: 56 });
    this.view({ id: 'v-exit', ja: '{階段|かいだん}の {上|うえ}の タワー', romaji: 'Kaidan no ue no tawā', vi: 'Tháp ở đầu cầu thang ga', x: AXIS, z: 141.4, from: [AXIS, -1.78, 142.6], to: [AXIS, -1.6, 141.4], at: [AXIS, 4.2, 132], fov: 72, best: 2, shadow: 40 });
    this.view({ id: 'v-koi', ja: '{三百三十三匹|さんびゃくさんじゅうさんびき}の {鯉|こい}のぼり', romaji: 'Sanbyaku sanjūsan-biki no koinobori', vi: '333 cờ cá chép dưới chân tháp', x: 41.4, z: -89.2, from: [34.6, 10.4, -88], to: [36.4, 10.2, -90], at: [54, 21, -128], fov: 74, best: 1, shadow: 70 });
    this.view({ id: 'v-momiji', ja: 'もみじ{谷|だに}の {流|なが}れ', romaji: 'Momiji-dani no nagare', vi: 'Khe phong dưới chân tháp', x: -34.6, z: -94.4, from: [-34.6, 4.3, -91.4], to: [-34.2, 4.3, -92.4], at: [-12, 18.4, -110.6], fov: 78, best: 1, shadow: 50 });
    this.view({ id: 'v-fuji', ja: '{展望台|てんぼうだい}から {見|み}る {富士山|ふじさん}', romaji: 'Tenbōdai kara miru Fujisan', vi: 'Núi Phú Sĩ ở chân trời phía tây', x: X - 11.1, z: Z + 3.4, level: 1, from: [X - 14.4, F + 1.7, Z + 0.6], to: [X - 14.4, F + 1.8, Z + 2.4], at: [X - 109, F - 0.6, Z + 34], fov: 31, best: 2 });
    this.view({ id: 'v-below', ja: '{空|そら}から {見|み}る お{寺|てら}', romaji: 'Sora kara miru otera', vi: 'Chùa và hàng hoa nhìn từ trên cao', x: X - 2.8, z: Z + 11.2, level: 1, from: [X - 7, F + 1.8, Z + 14.6], to: [X - 4, F + 1.8, Z + 14.6], at: [X - 40, F - 98, Z + 290], fov: 47, best: 2 });
    this.view({ id: 'v-deck', ja: '{光|ひかり}の {川|かわ}', romaji: 'Hikari no kawa', vi: 'Dòng sông ánh đèn chảy về phía Skytree', x: X + 4, z: Z - 11, level: 1, from: [X + 5, F + 1.8, Z - 14.6], to: [X + 8, F + 1.8, Z - 14.6], at: [X + 97, F - 20, Z - 102], fov: 50, best: 3 });
    const [fx, fz] = D.floorWindows[1];
    this.view({ id: 'v-floor', ja: '{足|あし}の {下|した}の {窓|まど}', romaji: 'Ashi no shita no mado', vi: 'Nhìn thẳng xuống qua ô kính dưới sàn', x: fx - 2.6, z: fz + 1.2, level: 1, from: [fx, F + 1.1, fz - 0.05], to: [fx, F + 0.9, fz], at: [fx, F - 100, fz + 13], fov: 50, best: 1 });

    // Phim mở đầu: ngước từ ngọn tháp xuống, lướt sát mặt ao, qua sân chùa rồi dừng đúng khung hình đầu tiên của người chơi
    this.intro = [
      { from: [52, 20, 118], at: [52, 128, -150], fov: 66 },
      { from: [45, 3.4, 26], at: [48, 58, -150], fov: 66 },
      { from: [7, 11.5, 112], at: [22, 40, -60], fov: 60 },
      { from: [50.4, 30, 190], at: [52, 74, -150], fov: 54 },
      { from: [51.4, 1.1, 235.4], at: [51.4, 3.7, 228.6], fov: 52 },
    ];

    this.word('tk-takushi', 48.9, 188.6, 1.5, 2.6);
    this.word('tk-shingo', 45.6, 166.3, 2.5, 2.8);
    this.word('tk-basutei', 70, 153.4, 2.2, 2.6);
    this.word('tk-omamori', -31.4, 108.8, 2, 2.6);
    this.word('tk-oto', 19.3, 116.4, 1.9, 2.8);
    this.word('tk-kazaguruma', -36.7, 27.6, 1.2, 2.6);
    this.word('tk-deguchi', 53.9, 130.8, 2, 2.6);
    this.word('tk-bento', 66.6, 73.4, 1.2, 2.6);
    this.word('tk-tawa', 53.4, 108, 2.2, 3);
    this.word('tk-momiji', -28.6, -94.6, 1.9, 2.8);
    this.word('tk-koinobori', 48.6, -98.4, 2.6, 3);
    this.word('tk-omiyage', 62.4, -125.4, 2.0, 2.4);
    this.word('tk-erebeta', 48.4, -122.2, 1.9, 2.2);
    this.word('tk-tenbodai', X, Z + 10.4, 1.7, 2.4, 1);
    this.word('tk-mado', D.floorWindows[0][0], D.floorWindows[0][1], 0.9, 2.2, 1);
    this.word('tk-biru', X - 10.8, Z - 3.4, 1.7, 2.4, 1);
  }

  height(x: number, z: number) { return height(x, z); }
  /** Độ cao đặt chân ở dưới đất, không phụ thuộc người chơi đang ở tầng nào (xe và người đi bộ cũng dùng). */
  private surfaceAt(x: number, z: number): number {
    const r = this.roads?.lift(x, z); if (r !== null && r !== undefined) return r;
    if (inPit(x, z)) return pitY(z);
    if (inPlaza(x, z)) return PLAZA_Y;
    let h = height(x, z);
    if (onBridge(x, z)) h = Math.max(h, bridgeY(x));
    const g = this.glenDeck; if (g && x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1) return g.y;
    if (Math.abs(x - STEPS.x) < STEPS.w / 2 && z < STEPS.z0 && z > STEPS.z1 && this.stair) h = Math.max(0, this.stair.floor(x, z));
    if (Math.abs(x) < 26 && z > 20 && z < 152) for (const f of this.temple?.floors ?? []) h = Math.max(h, f(x, z));
    return h;
  }
  override ground(x: number, z: number) { return this.level === 1 ? this.deck.floor : this.surfaceAt(x, z); }
  area(x: number, z: number) { return areaAt(x, z, this.level); }
  override surface(x: number, z: number) {
    if (this.level) return 'wood' as const;
    if (Math.abs(x - HALL.x) < 23 && z > 28 && z < 62) return 'wood' as const;
    return z < 150 && z > -60 && (x > 34 || z < 14) && pathDist(x, z) > 0 && !inRect(APRON, x, z) && !onRoad(x, z) && !inPit(x, z) ? 'grass' as const : 'stone' as const;
  }
  override petalRain(p: THREE.Vector3) { return this.level ? 0 : p.z > 168 ? 0.22 : p.z < -74 ? 0.5 : 1; }

  protected override confine(_from: { x: number; z: number }, to: { x: number; z: number }) {
    if (this.level) return;
    this.traffic.push(to);
    const p = pondDist(to.x, to.z);
    if (p < 1.14) { const k = 1.14 / Math.max(p, 0.05); to.x = POND.x + (to.x - POND.x) * k; to.z = POND.z + (to.z - POND.z) * k; }
    // Bờ suối trong khe phong: chỉ qua được bằng cầu đá
    if (streamDist(to.x, to.z) < 2.35) {
      if (onBridge(to.x, to.z, 0.35)) to.z = Math.min(Math.max(to.z, BRIDGE.z - BRIDGE.w / 2 + 0.5), BRIDGE.z + BRIDGE.w / 2 - 0.5);
      else for (let i = 0; i < 3; i++) { const e = 0.1, d = streamDist(to.x, to.z); if (d >= 2.35) break; const gx = streamDist(to.x + e, to.z) - streamDist(to.x - e, to.z), gz = streamDist(to.x, to.z + e) - streamDist(to.x, to.z - e), l = Math.hypot(gx, gz) || 1; to.x += (gx / l) * (2.36 - d); to.z += (gz / l) * (2.36 - d); }
    }
    if (to.z > STREET.z0 + 0.3) to.x = Math.min(Math.max(to.x, AXIS - 5.4), AXIS + 5.4);
  }

  /** Trong hầm thang, giữ camera nằm trong lòng hầm để ngước lên vẫn thấy tháp giữa hai vách. */
  override cameraRoom(origin: THREE.Vector3, dir: THREE.Vector3, want: number) {
    // Đi sát dãy quầy hàng: nghiêng camera ra phía quảng trường, để mái bạt và lồng đèn chỉ còn là viền khung hình
    const row = this.level ? 0 : smooth(-86.8, -88.4, origin.z) * smooth(13.4, 16, origin.x) * smooth(35.4, 32.8, origin.x);
    if (row > 0 && dir.z > -0.5) { const flat = Math.hypot(dir.x, dir.z), z = dir.z + 0.34 * row * Math.abs(dir.x), k = flat / Math.hypot(dir.x, z); dir.x *= k; dir.z = z * k; }
    const room = super.cameraRoom(origin, dir, want);
    if (this.level || !this.walls) return room;
    if (!inPit(origin.x, origin.z)) {
      // Đi xuống bậc thềm: mặt thềm sau lưng cao hơn chân người chơi, nên nâng camera lên theo để vẫn thấy trọn dáng người
      const feet = origin.y - 1.45, rise = this.surfaceAt(origin.x + dir.x * room, origin.z + dir.z * room) - feet;
      if (rise > 0.35 && feet > -0.5) { dir.y = Math.max(dir.y, (rise + 0.1) / room + 0.1); return room; }
      // Tường sân chùa thấp hơn đầu người một chút: camera dừng trước tường, hoặc nhấc lên nhìn qua mái tường khi quá chật
      for (let d = 0.5; d < room; d += 0.25) {
        const x = origin.x + dir.x * d, z = origin.z + dir.z * d, w = this.walls.find((c) => inRect(c, x, z, 0.25) && origin.y + dir.y * d < c.h + 0.2);
        if (!w) continue; if (d > 2.6) return d - 0.35; dir.y = Math.max(dir.y, (w.h + 0.5 - origin.y) / d); return Math.min(room, 4.6);
      }
      return room;
    }
    if (origin.y > 0.4) return room;
    for (let d = 0.6; d < room; d += 0.2) { const y = origin.y + dir.y * d; if (y < 1.2 && !inPit(origin.x + dir.x * d, origin.z + dir.z * d, -0.22)) return Math.max(0.6, d - 0.2); }
    return room;
  }

  override inspect(id: string): Cue | null {
    if (id === 'tk-oto') { this.temple.bell.beam.strike(); return null; } // tiếng chuông vang đúng lúc chày chạm, xem onHit
    if (id === 'tk-tawa') { this.ring(); return 'chime'; }
    if (id === 'tk-takushi') return 'horn';
    return null;
  }

  /** Vương miện trên hai đài sáng trắng tinh. */
  private ring() { this.tower.chime(16); this.close?.chime(16); }

  override update(dt: number, player: THREE.Vector3, focus: THREE.Vector3 = player, eye: THREE.Vector3 = player) { this.eye.copy(eye); this.see(eye); super.update(dt, player, focus, eye); }
  /** Ẩn những gì mắt không thể thấy từ chỗ camera: trong phòng khi ở dưới đất, cỏ và người khi ở trên cao. */
  private see(eye: THREE.Vector3) {
    const pit = eye.y < 0.4 && inPit(eye.x, eye.z); // dưới hầm thang chỉ còn thấy trời và tháp
    for (const q of this.casters) q.m.castShadow = Math.hypot(eye.x - q.x, eye.z - q.z) < q.r && eye.y < 70;
    const up = eye.y > 60, near = (x: number, z: number, d: number) => !up && Math.hypot(eye.x - x, eye.z - z) < d;
    const inside = up && Math.max(Math.abs(eye.x - TOWER_AT.x), Math.abs(eye.z - TOWER_AT.z)) < 13.7; // trong phòng đài quan sát
    this.deck.group.visible = this.guests.group.visible = up;
    for (const q of this.rivers) q.visible = up;
    this.tower.aloft(inside); this.close?.aloft(inside);
    for (const q of this.crowds) q.c.group.visible = (eye.y < 90 || inside && q.z0 < -100) && eye.z > q.z0 && eye.z < q.z1 && !pit;
    const walled = eye.y < 3 && eye.z > 72 && inCourt(eye.x, eye.z); // tường sân chùa che hết cỏ công viên
    for (const o of this.small) o.visible = eye.y < 40 && eye.z < 176 && !pit && !walled;
    this.temple.shy.visible = near(-38, 24, 72);
    const d = Math.hypot(eye.x - TOWER_AT.x, eye.z - TOWER_AT.z), far = !up && d > 142;
    this.koi.group.visible = !up && eye.z < 74 || up && d < 30;
    if (this.close) { this.close.group.visible = !far; this.tower.group.visible = far; }
    this.temple.group.visible = !pit && (eye.z < 184 || eye.y > 12);
    this.pond.near.visible = near(POND.x, POND.z, 52); this.pond.far.visible = !this.pond.near.visible; this.painted.visible = this.pond.near.visible && !quality.mirror;
    this.aloft(up);
  }

  override dispose() { super.dispose(); this.petalTex.dispose(); }

  protected override tick(dt: number, t: number, p: THREE.Vector3) {
    this.tower.update(dt, t); this.close?.update(dt, t);
    this.traffic.update(dt, this.level ? undefined : p);
    for (const q of this.crowds) if (q.c.group.visible) q.c.update(dt, p);
    if (this.guests.group.visible) this.guests.update(dt, p);
    this.pigeons.mesh.visible = this.eye.y < 30 && this.eye.z > 60 && this.eye.z < 150; if (this.pigeons.mesh.visible) this.pigeons.update(p, this.sky);
    if (this.temple.shy.visible) this.temple.jizo.update(dt, 1);
    this.temple.bell.beam.update(dt);
    // Cứ bốn phút, vương miện trên hai đài sáng trắng báo giờ
    const h = Math.floor(t / 240); if (h !== this.hour) { this.hour = h; this.ring(); if (this.sky.period > 1) this.play('chime'); }
  }
}
